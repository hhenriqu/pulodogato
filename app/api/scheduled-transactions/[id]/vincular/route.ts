// GET  /api/scheduled-transactions/{id}/vincular   lancamentos que podem quitar esta prevista
// POST /api/scheduled-transactions/{id}/vincular   { transaction_id } -- quita com um lancamento que JA EXISTE
//
// A outra ponte entre previsto e realizado. O `/pay` CRIA o lancamento; esta
// rota aponta a prevista para um lancamento que a pessoa ja tinha feito a mao
// -- o aluguel lancado no dia 09 cuja conta prevista vencia no dia 10. Sem ela a
// mesma despesa entrava no realizado (o lancamento) e no previsto (a conta
// `pending`), e o dashboard somava as duas.
//
// O QUE A ROTA NAO FAZ
// --------------------
// Nao cria nem altera dinheiro: o lancamento fica como esta (valor, data,
// conta, grupo). A prevista passa a `paid` com `paid_date` = data do
// lancamento, para o "pago em" da agenda dizer o dia em que o dinheiro saiu. O
// valor previsto continua na linha, como no `/pay` com valor diferente.
//
// O DESFAZER e apagar o lancamento: a 065 devolve a prevista para `pending` no
// mesmo DELETE. Antes da 065 ser colada, esse DELETE responde erro de
// constraint -- o vinculo em si funciona sem ela.
//
// A regra de quem pode vincular com quem esta em lib/vinculo-da-prevista.ts.
//
// A FUSAO (090). Com `adotar_dados_da_prevista: true` o lancamento ganha a
// descricao, a categoria e o grupo da prevista (o "Pix Carlos..." importado
// vira o Aluguel do grupo Casa), e com `lembrar_apelido: true` a conta fixa
// guarda o nome dele para a proxima importacao. A escrita mora em
// lib/services/fusao-com-a-prevista.ts, a mesma do extrato e do conector.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { addDays } from "@/lib/recurrence";
import {
  JANELA_DO_VINCULO,
  lancamentosParaEscolher,
  type LancamentoParaVinculo,
} from "@/lib/vinculo-da-prevista";
import {
  COLUNAS_DA_PREVISTA,
  comApelidos,
  fraseDaFusao,
  fundirComAPrevista,
  type PrevistaComRegra,
} from "@/lib/services/fusao-com-a-prevista";
import {
  ehContaDoFechamento,
  MENSAGEM_DA_CONTA_DO_FECHAMENTO,
} from "@/lib/conta-do-fechamento";
import {
  ehContaDoMesDaPessoa,
  MENSAGEM_DA_CONTA_DO_MES_DA_PESSOA,
} from "@/lib/services/acerto-com-pessoa";

const COLUNAS_DO_LANCAMENTO =
  "id, user_id, amount, transaction_date, transaction_type, category_id, description";

export async function GET(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    // Da VIEW e nao da tabela: `direction` e a precedencia da 027 ja resolvida.
    const { data: lida } = await supabase
      .from("scheduled_transactions_effective")
      .select(COLUNAS_DA_PREVISTA)
      .eq("id", params.id)
      .eq("user_id", user.id)
      .maybeSingle<PrevistaComRegra>();

    if (!lida) {
      return NextResponse.json(
        { error: "Conta prevista não encontrada" },
        { status: 404 }
      );
    }

    // A view nao traz `group_closing_id`; a tabela traz. A conta do fechamento
    // do grupo se quita pelo acerto, nao por vinculo (068, RN019).
    const { data: origem } = await supabase
      .from("scheduled_transactions")
      .select("*")
      .eq("id", params.id)
      .maybeSingle<{ group_closing_id: string | null; pessoa_id?: string | null }>();

    // A conta do mes de uma pessoa se acerta em Pessoas (091, RN026): o
    // vinculo a marcaria como paga, e ela e o saldo do mes.
    if (ehContaDoMesDaPessoa(origem)) {
      return NextResponse.json(
        { error: MENSAGEM_DA_CONTA_DO_MES_DA_PESSOA },
        { status: 409 }
      );
    }

    if (ehContaDoFechamento(origem)) {
      return NextResponse.json(
        { error: MENSAGEM_DA_CONTA_DO_FECHAMENTO },
        { status: 409 }
      );
    }

    const [prevista] = await comApelidos(supabase, [lida]);

    const { data: lancamentos, error } = await supabase
      .from("financial_transactions")
      .select(COLUNAS_DO_LANCAMENTO)
      .eq("user_id", user.id)
      .gte("transaction_date", addDays(prevista.due_date, -JANELA_DO_VINCULO))
      .lte("transaction_date", addDays(prevista.due_date, JANELA_DO_VINCULO))
      .order("transaction_date", { ascending: false })
      .limit(200)
      .returns<LancamentoParaVinculo[]>();

    if (error) {
      console.error("Erro ao listar lançamentos para vincular:", error);
      return NextResponse.json(
        { error: "Não foi possível listar os lançamentos" },
        { status: 500 }
      );
    }

    // Os que ja quitam OUTRA prevista saem da lista: um lancamento paga uma
    // conta so.
    const ids = (lancamentos ?? []).map((l) => l.id);
    let vinculados = new Set<string>();
    if (ids.length > 0) {
      const { data: jaVinculadas } = await supabase
        .from("scheduled_transactions")
        .select("id, transaction_id")
        .in("transaction_id", ids)
        .neq("id", prevista.id)
        .returns<{ id: string; transaction_id: string }[]>();
      vinculados = new Set((jaVinculadas ?? []).map((s) => s.transaction_id));
    }

    return NextResponse.json({
      transactions: lancamentosParaEscolher(prevista, lancamentos ?? [], vinculados),
    });
  } catch (error) {
    console.error("Erro ao listar lançamentos para vincular:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const transactionId =
      typeof body.transaction_id === "string" ? body.transaction_id : "";

    if (!transactionId) {
      return NextResponse.json(
        { error: "Informe o lançamento a vincular" },
        { status: 400 }
      );
    }

    // A FUSAO (090): as duas opcoes so valem quando a tela pede. Sem elas a
    // rota faz o vinculo de sempre -- o lancamento fica como esta.
    const r = await fundirComAPrevista(supabase, user.id, params.id, transactionId, {
      adotarDadosDaPrevista: body.adotar_dados_da_prevista === true,
      lembrarApelido: body.lembrar_apelido === true,
    });

    if (!r.ok) {
      return NextResponse.json(
        { error: r.erro, problema: r.problema },
        { status: r.status }
      );
    }

    return NextResponse.json({
      message: fraseDaFusao(r),
      scheduled: r.prevista,
      transaction: r.transacao,
      transaction_id: transactionId,
      alias_learned: r.apelidoAprendido,
    });
  } catch (error) {
    console.error("Erro ao vincular a conta prevista:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
