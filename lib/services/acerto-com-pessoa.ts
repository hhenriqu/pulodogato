/**
 * O ACERTO COM UMA PESSOA (091, RN026.4): "Lais me pagou R$ 500" ou "eu paguei
 * R$ 60 a Lais".
 *
 * Duas escritas, nesta ordem:
 *
 *   1. o lancamento do dinheiro na MINHA conta (receita no `recebi`, despesa no
 *      `paguei`), nas categorias reservadas da 070 ("Recebimento de pessoa",
 *      "Pagamento a pessoa");
 *   2. a linha do razao apontando para ele, no mes escolhido. O trigger da 091
 *      refaz a conta prevista do mes: ela diminui ou sai.
 *
 * Se a segunda falha, a primeira e desfeita -- o pior caso e "nao acertou", que
 * a pessoa ve e refaz, nunca dinheiro lancado sem abater do saldo. Apagar o
 * lancamento depois desfaz o acerto (CASCADE da 091), e a conta do mes volta.
 *
 * Usado pela tela Pessoas (`POST /api/pessoas/[id]/acerto`) e pelo "Receber"
 * ou "Pagar" da agenda na conta do mes (`/api/scheduled-transactions/[id]/pay`),
 * que nao pode dar a baixa comum: a linha marcada como paga ficaria para tras e
 * a proxima despesa do mes criaria outra.
 */

import { getServiceId } from "@/lib/services/scheduled";

export const CATEGORIA_RECEBIMENTO_DE_PESSOA = "6c2e165e-a0ef-4a1a-90fb-c607b4e872e0";
export const CATEGORIA_PAGAMENTO_A_PESSOA = "546f8740-14f1-42bd-a202-870f0f444874";

export const MENSAGEM_DA_CONTA_DO_MES_DA_PESSOA =
  "Esta conta é o saldo do mês com a pessoa: ela muda pelos lançamentos em Pessoas e se acerta lá (ou pelo Receber/Pagar da agenda).";

/** A conta prevista e a conta do mes de uma pessoa? */
export function ehContaDoMesDaPessoa(
  conta: { pessoa_id?: string | null } | null | undefined
): boolean {
  return Boolean(conta?.pessoa_id);
}

export interface PedidoDeAcerto {
  pessoaId: string;
  sentido: "recebi" | "paguei";
  valor: number;
  /** AAAA-MM-DD, o dia em que o dinheiro passou. */
  data: string;
  /** AAAA-MM: o mes que o acerto abate. */
  mes: string;
  contaId: string | null;
  descricao?: string | null;
}

export type ResultadoDoAcerto =
  | { ok: true; transacao: { id: string }; lancamentoId: string }
  | { ok: false; status: number; erro: string };

export function problemaDoAcerto(p: Partial<PedidoDeAcerto>): string | null {
  if (p.sentido !== "recebi" && p.sentido !== "paguei") return "Diga se você recebeu ou pagou.";
  if (!(typeof p.valor === "number" && Number.isFinite(p.valor) && p.valor > 0)) {
    return "O valor tem que ser maior que zero.";
  }
  if (!p.data || !/^\d{4}-\d{2}-\d{2}$/.test(p.data)) return "Data inválida.";
  if (!p.mes || !/^\d{4}-\d{2}$/.test(p.mes)) return "Escolha o mês que este acerto quita.";
  if (!p.contaId) return "Escolha a conta em que o dinheiro entrou ou saiu.";
  return null;
}

export async function registrarAcertoComPessoa(
  // O tipo do cliente do supabase-js so aparece na assinatura de createClient.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any,
  userId: string,
  pedido: PedidoDeAcerto
): Promise<ResultadoDoAcerto> {
  const problema = problemaDoAcerto(pedido);
  if (problema) return { ok: false, status: 400, erro: problema };

  const { data: pessoa } = await supabase
    .from("pessoas")
    .select("id, nome")
    .eq("id", pedido.pessoaId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (!pessoa) return { ok: false, status: 404, erro: "Pessoa não encontrada." };

  const { data: conta } = await supabase
    .from("financial_accounts")
    .select("id")
    .eq("id", pedido.contaId)
    .eq("user_id", userId)
    .maybeSingle();
  if (!conta) return { ok: false, status: 400, erro: "Conta não encontrada." };

  const serviceId = await getServiceId(supabase);
  if (!serviceId) return { ok: false, status: 500, erro: "Serviço de finanças não encontrado." };

  const recebi = pedido.sentido === "recebi";
  const valor = Math.round(pedido.valor * 100) / 100;
  const descricao =
    pedido.descricao?.trim() ||
    (recebi ? `${pessoa.nome} me pagou` : `Pagamento a ${pessoa.nome}`);

  const { data: transacao, error: erroDoLancamento } = await supabase
    .from("financial_transactions")
    .insert({
      user_id: userId,
      service_id: serviceId,
      account_id: pedido.contaId,
      category_id: recebi ? CATEGORIA_RECEBIMENTO_DE_PESSOA : CATEGORIA_PAGAMENTO_A_PESSOA,
      description: descricao,
      amount: recebi ? valor : -valor,
      transaction_date: pedido.data,
      transaction_type: recebi ? "income" : "expense",
      currency: "BRL",
      exchange_rate: 1,
    })
    .select("id")
    .single();

  if (erroDoLancamento || !transacao) {
    console.error("Acerto com pessoa: o lançamento falhou", erroDoLancamento);
    return { ok: false, status: 500, erro: "Não foi possível lançar o dinheiro do acerto." };
  }

  const { data: linha, error: erroDaLinha } = await supabase
    .from("pessoa_lancamentos")
    .insert({
      owner_id: userId,
      pessoa_id: pedido.pessoaId,
      tipo: pedido.sentido,
      competencia: `${pedido.mes}-01`,
      data: pedido.data,
      descricao,
      valor,
      transaction_id: transacao.id,
    })
    .select("id")
    .single();

  if (erroDaLinha || !linha) {
    await supabase.from("financial_transactions").delete().eq("id", transacao.id);
    console.error("Acerto com pessoa: o razão recusou, lançamento desfeito", erroDaLinha);
    return { ok: false, status: 500, erro: "Não foi possível registrar o acerto." };
  }

  return { ok: true, transacao, lancamentoId: linha.id };
}
