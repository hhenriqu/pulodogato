// GET /api/scheduled-transactions/correspondentes?transaction_id=<uuid>
//
// "Isso e o pagamento de <prevista>?" -- as contas previstas que um lancamento
// recem-gravado PARECE pagar. O formulario de lancamento chama depois do
// Salvar e, se vier alguma, pergunta. Esta rota so LE: o vinculo so acontece
// no `POST /api/scheduled-transactions/{id}/vincular`, com a pessoa clicando
// "Sim". Nunca vincular sem confirmacao e a regra, e ela fica mais facil de
// manter com a leitura e a escrita em rotas diferentes.
//
// A regra da correspondencia (valor +-1%, vencimento +-7 dias, mesma categoria
// ou descricao) e `previstasCorrespondentes`, em lib/vinculo-da-prevista.ts.
// Aqui a consulta ja recorta a janela de vencimento e o dono, para nao trazer a
// agenda inteira por um lancamento.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  JANELA_DA_SUGESTAO,
  JANELA_DO_VINCULO,
  previstasCorrespondentes,
  previstasParaEscolher,
  type LancamentoParaVinculo,
} from "@/lib/vinculo-da-prevista";
import { previstasEmAbertoEmVoltaDe } from "@/lib/services/fusao-com-a-prevista";

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const parametros = new URL(request.url).searchParams;
    const transactionId = parametros.get("transaction_id");
    // `todas=1` (090): o seletor da linha do lancamento ("Fundir com conta
    // prevista") quer TODAS as previstas que o vinculo aceita, ate um mes da
    // data, com as reconhecidas marcadas -- nao so as que a sugestao acha.
    const todas = parametros.get("todas") === "1";
    if (!transactionId) {
      return NextResponse.json(
        { error: "Informe o lançamento" },
        { status: 400 }
      );
    }

    const { data: lancamento } = await supabase
      .from("financial_transactions")
      .select(
        "id, user_id, amount, transaction_date, transaction_type, category_id, description"
      )
      .eq("id", transactionId)
      .eq("user_id", user.id)
      .maybeSingle<LancamentoParaVinculo>();

    if (!lancamento) {
      return NextResponse.json(
        { error: "Lançamento não encontrado" },
        { status: 404 }
      );
    }

    // Um lancamento que ja quita uma prevista nao e sugerido de novo.
    const { data: jaVinculada } = await supabase
      .from("scheduled_transactions")
      .select("id")
      .eq("transaction_id", lancamento.id)
      .limit(1)
      .maybeSingle();

    if (jaVinculada) {
      return NextResponse.json({ scheduled: [], already_linked: true });
    }

    // Com os apelidos da conta fixa (090): o "Pix Carlos..." que ja foi fundido
    // uma vez com o Aluguel e reconhecido pelo nome.
    const previstas = await previstasEmAbertoEmVoltaDe(
      supabase,
      user.id,
      lancamento.transaction_date,
      todas ? JANELA_DO_VINCULO : JANELA_DA_SUGESTAO
    );

    if (todas) {
      return NextResponse.json({
        scheduled: previstasParaEscolher(lancamento, previstas),
      });
    }

    return NextResponse.json({
      scheduled: previstasCorrespondentes(previstas ?? [], lancamento),
    });
  } catch (error) {
    console.error("Erro ao procurar a prevista correspondente:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
