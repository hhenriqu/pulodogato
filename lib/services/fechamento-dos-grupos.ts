/**
 * O FECHAMENTO DO GRUPO POR PERIODO: a metade que le e grava (RN018, fase 2).
 *
 * A aritmetica e de lib/fechamento-por-periodo.ts, sem I/O. Este arquivo faz as
 * consultas, traduz as linhas e chama `registrar_fechamento_do_grupo` (067).
 *
 * Dois chamadores, com dois clientes:
 *
 *   * a rota GET .../fechamento-do-periodo, com o cliente do usuario: a previa
 *     do periodo aberto, pela RLS de membro;
 *   * o cron app/api/cron/group-closings, com a service_role: o fechamento de
 *     verdade, de todos os grupos que fecham hoje.
 *
 * A LEITURA E A MESMA NOS DOIS, DE PROPOSITO
 * ------------------------------------------
 * A previa que o membro ve e o fechamento que o cron grava tem de ser a mesma
 * conta. Uma funcao so le "o que ainda nao fechou" para os dois; se cada
 * chamador tivesse a sua, a tela mostraria R$ 100 e o fechamento geraria
 * R$ 120 no primeiro filtro que divergisse.
 *
 * DUAS CONSULTAS EM VEZ DE UM EMBED
 * ---------------------------------
 * Igual a rota do fechamento mensal: `financial_transactions` tem `group_id` E e
 * alvo de `group_transactions.transaction_id`, e embed com dois caminhos
 * responde PGRST201. Ler os ids primeiro nao tem ambiguidade.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { valorDoFechamento } from "@/lib/fechamento-do-grupo";
import { divisaoDoPeriodo, type DivisaoDoPeriodo } from "@/lib/divisao-configurada";
import {
  dobrarResponsaveis,
  fecharPeriodo,
  partesDosSemConta,
  periodoParaFechar,
  type ParteDoSemConta,
  type SemContaComPeso,
  type AcertoDoPeriodo,
  type DespesaDoPeriodo,
  type FechamentoDoPeriodo,
  type MembroDoPeriodo,
  type Periodo,
} from "@/lib/fechamento-por-periodo";

/** O que ainda nao entrou em fechamento nenhum. */
export interface OQueNaoFechou {
  despesas: DespesaDoPeriodo[];
  acertos: AcertoDoPeriodo[];
}

/**
 * As despesas realizadas e os acertos do grupo que ainda nao entraram em
 * fechamento nenhum. Do acerto, so o que sobrou da baixa da 068.
 *
 * "Nao entrou" e lido de `group_closing_items`, e nao de uma data: a despesa de
 * data antiga lancada depois do fechamento dela tem de entrar no proximo
 * (RN018.3), e so a marca de "ja fechada" sabe isso.
 */
export async function lerOQueNaoFechou(
  client: SupabaseClient,
  groupId: string
): Promise<OQueNaoFechou> {
  const { data: fechados, error: erroFechados } = await client
    .from("group_closing_items")
    .select("transaction_id, settlement_id")
    .eq("group_id", groupId);
  if (erroFechados) throw new Error(`group_closing_items: ${erroFechados.message}`);

  const despesaFechada = new Set<string>();
  const acertoFechado = new Set<string>();
  for (const f of fechados ?? []) {
    if (f.transaction_id) despesaFechada.add(f.transaction_id);
    if (f.settlement_id) acertoFechado.add(f.settlement_id);
  }

  const { data: vinculos, error: erroVinculos } = await client
    .from("group_transactions")
    .select("transaction_id")
    .eq("group_id", groupId);
  if (erroVinculos) throw new Error(`group_transactions: ${erroVinculos.message}`);

  const ids = Array.from(
    new Set(
      (vinculos ?? [])
        .map((v) => v.transaction_id as string | null)
        .filter((id): id is string => Boolean(id) && !despesaFechada.has(id as string))
    )
  );

  const { data: transacoes, error: erroTransacoes } = ids.length
    ? await client
        .from("financial_transactions")
        .select("id, description, amount, exchange_rate, transaction_date, user_id, transaction_type")
        .in("id", ids)
    : { data: [], error: null };
  if (erroTransacoes) throw new Error(`financial_transactions: ${erroTransacoes.message}`);

  const despesas: DespesaDoPeriodo[] = (transacoes ?? [])
    // `transaction_type` NULL e comum em linha antiga; o sinal ainda diz a
    // direcao, como em `linhaDoRealizado`. Receita e transferencia de grupo nao
    // sao conta do grupo.
    .filter(
      (t) =>
        (t.transaction_type ?? ((Number(t.amount) || 0) < 0 ? "expense" : "income")) ===
        "expense"
    )
    .map((t) => ({
      transaction_id: t.id,
      pagador_user_id: t.user_id,
      valor: valorDoFechamento(t.amount, t.exchange_rate),
      data: t.transaction_date,
      descricao: t.description ?? null,
    }));

  const { data: liquidacoes, error: erroLiquidacoes } = await client
    .from("group_settlements")
    .select("id, from_user_id, to_user_id, amount, exchange_rate, settled_on")
    .eq("group_id", groupId);
  if (erroLiquidacoes) throw new Error(`group_settlements: ${erroLiquidacoes.message}`);

  // A BAIXA DA 068 (RN019). O acerto que quitou conta gerada ja virou dinheiro
  // daquele fechamento; o que entra aqui e so a SOBRA. A baixa e do mesmo
  // valor dos dois lados, entao basta somar o lado de quem pagou. Levar o
  // valor cheio contaria duas vezes -- e o banco recusaria o fechamento
  // (`group_closing_items_confere_acerto`).
  const { data: baixas, error: erroBaixas } = await client
    .from("group_settlement_allocations")
    .select("settlement_id, user_id, amount")
    .eq("group_id", groupId);
  if (erroBaixas) throw new Error(`group_settlement_allocations: ${erroBaixas.message}`);

  const pagadorDoAcerto = new Map<string, string>();
  for (const s of liquidacoes ?? []) pagadorDoAcerto.set(s.id, s.from_user_id);

  const baixaEmCentavos = new Map<string, number>();
  for (const b of baixas ?? []) {
    if (pagadorDoAcerto.get(b.settlement_id) !== b.user_id) continue;
    baixaEmCentavos.set(
      b.settlement_id,
      (baixaEmCentavos.get(b.settlement_id) ?? 0) + Math.round(Number(b.amount) * 100)
    );
  }

  const acertos: AcertoDoPeriodo[] = (liquidacoes ?? [])
    .filter((s) => !acertoFechado.has(s.id))
    .map((s) => ({
      settlement_id: s.id,
      de_user_id: s.from_user_id,
      para_user_id: s.to_user_id,
      valor:
        (Math.round(valorDoFechamento(s.amount, s.exchange_rate) * 100) -
          (baixaEmCentavos.get(s.id) ?? 0)) /
        100,
      data: s.settled_on,
    }))
    // O acerto que a baixa consumiu inteiro nao sobra para fechamento nenhum.
    .filter((a) => a.valor > 0);

  return { despesas, acertos };
}

/**
 * Os membros ATIVOS, na ordem estavel, com o peso que a configuracao do grupo
 * da a cada um. A mesma ordem e o mesmo `divisaoDoPeriodo` da rota do
 * fechamento mensal: o centavo que sobra na divisao igual vai para o mesmo
 * membro nas duas telas.
 */
export async function lerMembrosComPeso(
  client: SupabaseClient,
  groupId: string
): Promise<{
  membros: MembroDoPeriodo[];
  divisao: DivisaoDoPeriodo;
  /** Antes de dobrar: so quem tem conta, com o proprio peso. */
  membrosSemDobrar: MembroDoPeriodo[];
  /** Os participantes sem conta que dividem e tem responsavel (092). */
  semConta: SemContaComPeso[];
}> {
  // `*` e nao a lista: `responsavel_user_id` e `pessoa_id` sao da 092, e o
  // deploy chega antes da colagem. Sem as colunas, ninguem tem responsavel e o
  // fechamento fica como era.
  const { data: membrosCrus, error: erroMembros } = await client
    .from("group_members")
    .select("*")
    .eq("group_id", groupId)
    .eq("status", "active")
    .order("joined_at", { ascending: true })
    .order("user_id", { ascending: true });
  if (erroMembros) throw new Error(`group_members: ${erroMembros.message}`);

  type Linha = {
    id: string;
    user_id: string | null;
    percentage: unknown;
    participa_da_divisao?: boolean | null;
    responsavel_user_id?: string | null;
    pessoa_id?: string | null;
  };
  const linhas = (membrosCrus ?? []) as Linha[];
  const ativos = linhas.filter((m) => m.user_id);
  const idsComConta = new Set(ativos.map((m) => m.user_id as string));
  // O participante sem conta entra no rateio so com responsavel ativo no
  // grupo (092). O dependente (participa_da_divisao falso, 079) nao entra.
  const semContaCrus = linhas.filter(
    (m) =>
      !m.user_id &&
      m.participa_da_divisao !== false &&
      m.responsavel_user_id &&
      idsComConta.has(m.responsavel_user_id)
  );

  const { data: grupo } = await client
    .from("expense_groups")
    .select("default_split_type")
    .eq("id", groupId)
    .maybeSingle();

  const todos = [
    ...ativos.map((m) => ({ user_id: m.user_id as string, percentage: m.percentage })),
    ...semContaCrus.map((m) => ({ user_id: `sem-conta:${m.id}`, percentage: m.percentage })),
  ];
  const divisaoDeTodos = divisaoDoPeriodo(grupo?.default_split_type, todos);
  const membrosSemDobrar: MembroDoPeriodo[] = ativos.map((m, i) => ({
    user_id: m.user_id as string,
    peso: divisaoDeTodos.pesos[i].peso,
  }));
  const semConta: SemContaComPeso[] = semContaCrus.map((m, i) => ({
    chave: `sem-conta:${m.id}`,
    responsavel_user_id: m.responsavel_user_id as string,
    pessoa_id: m.pessoa_id ?? null,
    peso: divisaoDeTodos.pesos[ativos.length + i].peso,
  }));
  const membros = dobrarResponsaveis(membrosSemDobrar, semConta);

  return {
    membros,
    // A divisao que a tela mostra e a que o fechamento usa: por quem tem conta,
    // com o peso de quem nao tem somado ao responsavel.
    divisao: { ...divisaoDeTodos, pesos: membros.map((m) => ({ user_id: m.user_id, peso: m.peso })) },
    membrosSemDobrar,
    semConta,
  };
}

export async function ultimoFimFechado(
  client: SupabaseClient,
  groupId: string
): Promise<string | null> {
  const { data, error } = await client
    .from("group_closings")
    .select("period_end")
    .eq("group_id", groupId)
    .order("period_end", { ascending: false })
    .limit(1);
  if (error) throw new Error(`group_closings: ${error.message}`);
  return (data?.[0]?.period_end as string | undefined) ?? null;
}

/** A conta do periodo que termina em `fim`, sobre o que ainda nao fechou. */
export async function calcularPeriodo(
  client: SupabaseClient,
  groupId: string,
  fim: string
): Promise<FechamentoDoPeriodo & { partesSemConta: ParteDoSemConta[] }> {
  const [{ despesas, acertos }, { membros, membrosSemDobrar, semConta }] = await Promise.all([
    lerOQueNaoFechou(client, groupId),
    lerMembrosComPeso(client, groupId),
  ]);
  const fechamento = fecharPeriodo({ despesas, acertos, membros, fim });
  return {
    ...fechamento,
    partesSemConta: partesDosSemConta(fechamento.total, membrosSemDobrar, semConta),
  };
}

/**
 * A parte de cada participante sem conta vira, no razao de quem responde por
 * ele, um "eu_paguei" do mes do fechamento (092). Idempotente pelo indice
 * `pessoa_lancamentos_fechamento_key`: o que ja esta gravado nao entra de novo.
 * Uma falha aqui nao desfaz o fechamento -- as contas do grupo ja estao certas;
 * volta como erro para o cron registrar.
 */
async function registrarPartesSemConta(
  admin: SupabaseClient,
  groupId: string,
  closingId: string,
  periodo: Periodo,
  partes: ParteDoSemConta[]
): Promise<void> {
  if (partes.length === 0) return;
  const { data: jaGravadas, error: erroLeitura } = await admin
    .from("pessoa_lancamentos")
    .select("pessoa_id")
    .eq("group_closing_id", closingId);
  if (erroLeitura) throw new Error(`pessoa_lancamentos: ${erroLeitura.message}`);
  const gravadas = new Set((jaGravadas ?? []).map((l) => l.pessoa_id as string));

  const { data: grupo } = await admin
    .from("expense_groups")
    .select("name")
    .eq("id", groupId)
    .maybeSingle();
  const dia = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
  const descricao = `Parte em ${grupo?.name ?? "grupo"} (${dia(periodo.inicio)} a ${dia(periodo.fim)})`;

  const novas = partes
    .filter((p) => !gravadas.has(p.pessoa_id))
    .map((p) => ({
      owner_id: p.responsavel_user_id,
      pessoa_id: p.pessoa_id,
      tipo: "eu_paguei",
      competencia: `${periodo.fim.slice(0, 7)}-01`,
      data: periodo.fim,
      descricao,
      valor: p.valor,
      group_closing_id: closingId,
    }));
  if (novas.length === 0) return;
  const { error } = await admin.from("pessoa_lancamentos").insert(novas);
  if (error) throw new Error(`pessoa_lancamentos (partes sem conta): ${error.message}`);
}

/** O que aconteceu com um grupo numa execucao do cron. */
export type DesfechoDoGrupo =
  | { group_id: string; desfecho: "fora_do_dia" }
  | { group_id: string; desfecho: "fechado"; periodo: Periodo; contas: number; closing_id: string }
  | { group_id: string; desfecho: "ja_fechado"; periodo: Periodo }
  | { group_id: string; desfecho: "sem_membro_ativo"; periodo: Periodo };

/**
 * Fecha o grupo se hoje e dia de fechar.
 *
 * `admin` tem de ser o cliente da service_role: so ele executa
 * `registrar_fechamento_do_grupo`, e so ele le as despesas de TODOS os membros
 * sem depender de quem esta logado. Erro de leitura ou de gravacao sobe como
 * excecao, e o cron registra a falha deste grupo e segue para o proximo.
 */
export async function fecharOGrupo(
  admin: SupabaseClient,
  grupo: { id: string; closing_day: unknown },
  hoje: string
): Promise<DesfechoDoGrupo> {
  const fimAnterior = await ultimoFimFechado(admin, grupo.id);
  const periodo = periodoParaFechar(grupo.closing_day, hoje, fimAnterior);
  if (!periodo) return { group_id: grupo.id, desfecho: "fora_do_dia" };

  const fechamento = await calcularPeriodo(admin, grupo.id, periodo.fim);
  if (!fechamento.fecha) {
    return { group_id: grupo.id, desfecho: "sem_membro_ativo", periodo };
  }

  const { data, error } = await admin.rpc("registrar_fechamento_do_grupo", {
    p_group_id: grupo.id,
    p_period_start: periodo.inicio,
    p_period_end: periodo.fim,
    p_fechamento: {
      total: fechamento.total,
      membros: fechamento.membros,
      itens: fechamento.itens,
      contas: fechamento.contas,
    },
  });
  if (error) throw new Error(`registrar_fechamento_do_grupo: ${error.message}`);

  // NULL e o periodo que outra execucao fechou primeiro: a UNIQUE da 067.
  if (!data) return { group_id: grupo.id, desfecho: "ja_fechado", periodo };

  await registrarPartesSemConta(admin, grupo.id, data as string, periodo, fechamento.partesSemConta);

  return {
    group_id: grupo.id,
    desfecho: "fechado",
    periodo,
    contas: fechamento.contas.length,
    closing_id: data as string,
  };
}
