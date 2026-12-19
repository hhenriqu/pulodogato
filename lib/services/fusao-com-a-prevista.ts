/**
 * FUNDIR UM LANCAMENTO COM A CONTA PREVISTA QUE ELE PAGOU
 *
 * O caso (Helio, 17/12/2026): o extrato do Mercado Pago trouxe "Associacao de
 * Proprietarios" R$ 325, "Pref. Braganca Paulista" R$ 183,22 e "Pix Tiago
 * Donizete de Moraes" R$ 2.000 em 10/12. Eram o condominio, o IPTU e o aluguel
 * do grupo Casa, que ja estavam na agenda como contas previstas. Viraram tres
 * lancamentos novos, e cada despesa passou a contar duas vezes.
 *
 * O vinculo de antes (`POST /api/scheduled-transactions/{id}/vincular`) ja
 * dava baixa na prevista apontando para o lancamento, mas deixava o lancamento
 * como estava: nome do banco, categoria "Familia", e SEM o grupo -- a parte da
 * Lais e da Leticia no aluguel sumia. A fusao faz as tres coisas de uma vez:
 *
 *   1. o lancamento fica com o DINHEIRO dele (valor, data, conta) e passa a ter
 *      a IDENTIDADE da prevista (descricao, categoria, subcategoria, grupo e a
 *      data prevista). Trocar o grupo refaz a divisao pelos triggers (024);
 *   2. a prevista vira `paid` apontando para ele, como no vinculo;
 *   3. a conta fixa aprende o nome com que a conta chegou (`aliases`, 090), e a
 *      proxima importacao a reconhece sozinha.
 *
 * O DESFAZER continua sendo o do vinculo: apagar o lancamento devolve a
 * prevista para `pending` (065). O nome e a categoria antigos do lancamento nao
 * voltam -- ele deixa de existir.
 *
 * Sem transacao de banco entre os passos (supabase-js fala PostgREST). A ordem
 * escolhida deixa a falha no meio no estado menos ruim: o lancamento muda
 * primeiro e, se a baixa da prevista falhar, volta ao que era.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/recurrence";
import {
  apelidoParaAprender,
  apelidosComONovo,
  mensagemDoVinculo,
  problemaDoVinculo,
  type LancamentoParaVinculo,
  type PrevistaParaVinculo,
  type ProblemaDoVinculo,
} from "@/lib/vinculo-da-prevista";
import {
  ehContaDoFechamento,
  MENSAGEM_DA_CONTA_DO_FECHAMENTO,
} from "@/lib/conta-do-fechamento";

export const COLUNAS_DA_PREVISTA =
  "id, user_id, status, amount, due_date, direction, category_id, description, notes, recurring_rule_id";

export type PrevistaComRegra = PrevistaParaVinculo & {
  recurring_rule_id?: string | null;
};

/**
 * Acrescenta a cada prevista os apelidos da conta fixa dela. A prevista avulsa
 * (sem regra) fica com a lista vazia. Uma leitura so para todas.
 *
 * NAO LANCA: antes de a 090 ser colada a coluna nao existe e a leitura falha.
 * Ai todo mundo fica sem apelido e o reconhecimento e o de antes.
 */
export async function comApelidos<P extends PrevistaComRegra>(
  supabase: SupabaseClient,
  previstas: P[]
): Promise<P[]> {
  const ids = Array.from(
    new Set(previstas.map((p) => p.recurring_rule_id).filter((id): id is string => Boolean(id)))
  );
  if (ids.length === 0) return previstas.map((p) => ({ ...p, apelidos: [] }));

  const { data, error } = await supabase
    .from("recurring_rules")
    .select("id, aliases")
    .in("id", ids);
  if (error) {
    console.error("Apelidos das contas fixas indisponíveis:", error.message);
    return previstas.map((p) => ({ ...p, apelidos: [] }));
  }
  const porRegra = new Map(
    (data ?? []).map((r: { id: string; aliases: string[] | null }) => [r.id, r.aliases ?? []])
  );
  return previstas.map((p) => ({
    ...p,
    apelidos: p.recurring_rule_id ? porRegra.get(p.recurring_rule_id) ?? [] : [],
  }));
}

/**
 * As contas previstas EM ABERTO do dono, com vencimento a `janela` dias de
 * `data`, ja com os apelidos. E o conjunto que a importacao, o conector e o
 * formulario comparam com um lancamento.
 */
export async function previstasEmAbertoPerto(
  supabase: SupabaseClient,
  userId: string,
  de: string,
  ate: string
): Promise<PrevistaComRegra[]> {
  const { data, error } = await supabase
    .from("scheduled_transactions_effective")
    .select(COLUNAS_DA_PREVISTA)
    .eq("user_id", userId)
    .eq("status", "pending")
    .gte("due_date", de)
    .lte("due_date", ate)
    .returns<PrevistaComRegra[]>();
  if (error) {
    console.error("Erro ao ler as contas previstas em aberto:", error.message);
    return [];
  }
  return comApelidos(supabase, data ?? []);
}

/** O mesmo, numa janela em volta de uma data. */
export function previstasEmAbertoEmVoltaDe(
  supabase: SupabaseClient,
  userId: string,
  data: string,
  janela: number
): Promise<PrevistaComRegra[]> {
  return previstasEmAbertoPerto(supabase, userId, addDays(data, -janela), addDays(data, janela));
}

export interface OpcoesDaFusao {
  /** Trazer descricao, categoria, subcategoria e grupo da prevista. */
  adotarDadosDaPrevista: boolean;
  /** Guardar o nome do lancamento como apelido da conta fixa. */
  lembrarApelido: boolean;
}

export type ResultadoDaFusao =
  | {
      ok: true;
      prevista: Record<string, unknown>;
      transacao: Record<string, unknown>;
      /** O nome que a conta fixa aprendeu, ou `null`. */
      apelidoAprendido: string | null;
      descricaoDaPrevista: string | null;
    }
  | { ok: false; status: number; erro: string; problema?: ProblemaDoVinculo };

interface LancamentoLido extends LancamentoParaVinculo {
  group_id: string | null;
  subcategory_id: string | null;
  expected_date: string | null;
}

/**
 * Funde `transacaoId` com a prevista `previstaId`: a prevista fica paga por ele
 * e, com as opcoes, ele ganha a identidade dela e a conta fixa aprende o nome.
 */
export async function fundirComAPrevista(
  supabase: SupabaseClient,
  userId: string,
  previstaId: string,
  transacaoId: string,
  opcoes: OpcoesDaFusao
): Promise<ResultadoDaFusao> {
  const { data: lida } = await supabase
    .from("scheduled_transactions_effective")
    .select(COLUNAS_DA_PREVISTA)
    .eq("id", previstaId)
    .eq("user_id", userId)
    .maybeSingle<PrevistaComRegra>();

  if (!lida) return { ok: false, status: 404, erro: "Conta prevista não encontrada" };

  // A view nao traz `group_closing_id` nem a subcategoria; a tabela traz. A
  // conta do fechamento do grupo se quita pelo acerto, nao por vinculo (068).
  const { data: origem } = await supabase
    .from("scheduled_transactions")
    .select("group_closing_id, group_id, category_id, subcategory_id, description, due_date")
    .eq("id", previstaId)
    .maybeSingle<{
      group_closing_id: string | null;
      group_id: string | null;
      category_id: string | null;
      subcategory_id: string | null;
      description: string | null;
      due_date: string;
    }>();

  if (!origem) return { ok: false, status: 404, erro: "Conta prevista não encontrada" };
  if (ehContaDoFechamento(origem)) {
    return { ok: false, status: 409, erro: MENSAGEM_DA_CONTA_DO_FECHAMENTO };
  }

  const [prevista] = await comApelidos(supabase, [lida]);

  const { data: lancamento } = await supabase
    .from("financial_transactions")
    .select(
      "id, user_id, amount, transaction_date, transaction_type, category_id, subcategory_id, description, group_id, expected_date"
    )
    .eq("id", transacaoId)
    .maybeSingle<LancamentoLido>();

  if (!lancamento) return { ok: false, status: 404, erro: "Lançamento não encontrado" };

  const { data: outra } = await supabase
    .from("scheduled_transactions")
    .select("id")
    .eq("transaction_id", lancamento.id)
    .limit(1)
    .maybeSingle<{ id: string }>();

  const problema = problemaDoVinculo({
    prevista,
    lancamento,
    vinculadoA: outra?.id ?? null,
  });
  if (problema) {
    return {
      ok: false,
      status: problema === "prevista_nao_pendente" || problema === "ja_vinculado" ? 409 : 400,
      erro: mensagemDoVinculo(problema),
      problema,
    };
  }

  // --- 1. o lancamento ganha a identidade da prevista ----------------------
  // So o que a prevista TEM: sem grupo na prevista, o grupo do lancamento fica.
  const antes = {
    description: lancamento.description,
    category_id: lancamento.category_id,
    subcategory_id: lancamento.subcategory_id,
    group_id: lancamento.group_id,
    expected_date: lancamento.expected_date,
  };
  let transacao: Record<string, unknown> = { ...lancamento };
  let mudouOLancamento = false;

  if (opcoes.adotarDadosDaPrevista) {
    const patch: Record<string, unknown> = {
      expected_date: origem.due_date,
    };
    if (origem.description) patch.description = origem.description;
    if (origem.category_id) {
      patch.category_id = origem.category_id;
      patch.subcategory_id = origem.subcategory_id ?? null;
    }
    if (origem.group_id) {
      patch.group_id = origem.group_id;
      patch.is_shared = true;
    }

    const { data: atualizada, error: erroDoLancamento } = await supabase
      .from("financial_transactions")
      .update(patch)
      .eq("id", lancamento.id)
      .eq("user_id", userId)
      .select()
      .maybeSingle();

    if (erroDoLancamento || !atualizada) {
      console.error("Erro ao trazer os dados da conta prevista:", erroDoLancamento);
      return {
        ok: false,
        status: 500,
        erro:
          erroDoLancamento?.code === "PDG01"
            ? "Este lançamento já tem parte de grupo aprovada e não pode mudar de grupo. Vincule sem trazer os dados da conta prevista."
            : "Não foi possível trazer os dados da conta prevista para o lançamento",
      };
    }
    transacao = atualizada;
    mudouOLancamento = true;
  }

  // --- 2. a prevista fica paga por ele -------------------------------------
  // `.eq("status", "pending")`: outra aba pode ter dado baixa entre a leitura e
  // esta escrita, e o `/pay` teria criado o lancamento dele.
  const { data: paga, error: erroDaBaixa } = await supabase
    .from("scheduled_transactions")
    .update({
      status: "paid",
      paid_date: lancamento.transaction_date,
      transaction_id: lancamento.id,
    })
    .eq("id", prevista.id)
    .eq("user_id", userId)
    .eq("status", "pending")
    .select()
    .maybeSingle();

  if (erroDaBaixa || !paga) {
    if (mudouOLancamento) {
      await supabase
        .from("financial_transactions")
        .update({ ...antes, is_shared: Boolean(antes.group_id) })
        .eq("id", lancamento.id)
        .eq("user_id", userId);
    }
    if (erroDaBaixa) console.error("Erro ao dar baixa na conta prevista:", erroDaBaixa);
    return erroDaBaixa
      ? { ok: false, status: 500, erro: "Não foi possível dar baixa na conta prevista" }
      : { ok: false, status: 409, erro: mensagemDoVinculo("prevista_nao_pendente") };
  }

  // --- 3. a conta fixa aprende o nome --------------------------------------
  // Depois da baixa, e sem desfazer nada se falhar: o pior caso e a proxima
  // importacao nao reconhecer e a pessoa fundir de novo.
  let apelidoAprendido: string | null = null;
  if (opcoes.lembrarApelido && prevista.recurring_rule_id) {
    const novo = apelidoParaAprender(prevista, antes.description);
    const lista = novo ? apelidosComONovo(prevista.apelidos, novo) : null;
    if (novo && lista) {
      const { error: erroDoApelido } = await supabase
        .from("recurring_rules")
        .update({ aliases: lista })
        .eq("id", prevista.recurring_rule_id)
        .eq("user_id", userId);
      if (erroDoApelido) {
        console.error("Conta paga, mas o apelido não foi guardado:", erroDoApelido.message);
      } else {
        apelidoAprendido = novo;
      }
    }
  }

  return {
    ok: true,
    prevista: paga,
    transacao,
    apelidoAprendido,
    descricaoDaPrevista: origem.description,
  };
}

/** A frase de sucesso, a mesma nas tres portas (tela, extrato, conector). */
export function fraseDaFusao(r: Extract<ResultadoDaFusao, { ok: true }>): string {
  const nome = r.descricaoDaPrevista ?? "Conta prevista";
  return r.apelidoAprendido
    ? `${nome} marcada como paga por este lançamento. Da próxima vez, "${r.apelidoAprendido}" já é reconhecido como ${nome}.`
    : `${nome} marcada como paga por este lançamento.`;
}
