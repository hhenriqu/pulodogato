// =====================================================
// PULODOGATO - o fechamento do grupo no Resultado do mes (RN016 a RN018, fase 4)
// =====================================================
//   npm run test:fechamento-no-resultado
//
// A 069 troca a leitura no banco: no grupo com dia de fechamento a parte de
// quem nao pagou sai de `group_share_entries`, e a conta do fechamento quitada
// entra pelo `group_closing_entries` -- database/tests/069_resultado_pelo_fechamento_test.sql
// prova isso. O que o banco nao alcanca, e esta suite mede, e a leitura nas
// TELAS, que montam o previsto e parte do realizado em TypeScript:
//
//   1. A TRADUCAO (lib/fechamento-no-resultado.ts): a conta quitada no formato
//      de uma linha realizada, a estimativa no de uma prevista, a conta prevista
//      do grupo que fecha pela parte de cada um, e a lista da Financas Pessoais;
//   2. AS ABAS RECEITAS E DESPESAS (/api/movimentacoes/resumo): a conta do
//      grupo que fecha pela parte (sem "pague a Fulano"), a conta quitada no
//      realizado, a estimativa no previsto e o credito do grupo que fecha fora
//      do reembolso;
//   3. A PREVISAO DO PAINEL e o RELATORIO DE FLUXO DE CAIXA;
//   4. O "PAGUEI MINHA PARTE", que o grupo que fecha recusa.
//
// O exemplo e o da PRD (RN018): grupo Casa, 50/30/20, Igor pagou R$ 1.500 de
// aluguel e Lara R$ 500 de mercado. Cada bloco tem o CONTROLE junto: o mesmo
// caso num grupo SEM dia de fechamento, que tem de seguir a leitura antiga.
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";
import { criarDuble } from "./duble-de-supabase.mjs";

const RAIZ = "../.tmp-fechamento-no-resultado";

const LIB = await import(`${RAIZ}/lib/fechamento-no-resultado.js`);
const GRUPO = await import(`${RAIZ}/lib/despesas-do-grupo.js`);
const { RECUSA_NO_GRUPO_QUE_FECHA } = await import(
  `${RAIZ}/lib/conta-de-grupo-na-agenda.js`
);
const RESUMO = await import(`${RAIZ}/app/api/movimentacoes/resumo/route.js`);
const PREVISAO = await import(`${RAIZ}/app/api/dashboard/previsao/route.js`);
const FLUXO = await import(`${RAIZ}/app/api/reports/cash-flow/route.js`);
const MINHA_BAIXA = await import(
  `${RAIZ}/app/api/scheduled-transactions/[id]/minha-baixa/route.js`
);

const IGOR = "11111111-1111-1111-1111-111111111111";
const LARA = "22222222-2222-2222-2222-222222222222";
const LUCIANA = "33333333-3333-3333-3333-333333333333";
const CASA = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const SERVICO = "ffffffff-0000-0000-0000-000000000001";
const ALUGUEL = "a1a1a1a1-0000-0000-0000-000000000001";
const MERCADO = "a1a1a1a1-0000-0000-0000-000000000002";
const INTERNET = "b2b2b2b2-0000-0000-0000-000000000001";
const LUZ = "b2b2b2b2-0000-0000-0000-000000000002";

// -----------------------------------------------------
// As datas saem do relogio, e por isso sao calculadas AQUI, sem a lib
// -----------------------------------------------------
// A estimativa vence no proximo dia de fechamento a partir de HOJE (decisao
// D3), e as rotas leem `today()`. Calcular o esperado com
// `proximoFechamento` seria conferir a lib com ela mesma; a regra aqui e a da
// PRD em tres linhas: dia 9 deste mes se hoje e ate dia 9, senao dia 9 do
// mes seguinte.
const HOJE = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
}).format(new Date());
const [ANO, MES, DIA] = HOJE.split("-").map(Number);
const DIA_DO_FECHAMENTO = 9;
const doMes = (ano, mes, dia) =>
  `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
const VENCIMENTO =
  DIA <= DIA_DO_FECHAMENTO
    ? doMes(ANO, MES, DIA_DO_FECHAMENTO)
    : MES === 12
      ? doMes(ANO + 1, 1, DIA_DO_FECHAMENTO)
      : doMes(ANO, MES + 1, DIA_DO_FECHAMENTO);
const ultimoDia = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const [VA, VM] = VENCIMENTO.split("-").map(Number);
// O periodo das telas: do primeiro dia deste mes ao ultimo do mes do
// vencimento. Ele contem hoje, o vencimento e as despesas do fixture.
const DE = doMes(ANO, MES, 1);
const ATE = doMes(VA, VM, ultimoDia(VA, VM));
const NO_PERIODO = DE;

// -----------------------------------------------------
// O fixture
// -----------------------------------------------------
function grupo({ fecha = true } = {}) {
  return {
    id: CASA,
    name: "Casa",
    group_code: "CASA01",
    is_active: true,
    default_split_type: "percentage",
    closing_day: fecha ? DIA_DO_FECHAMENTO : null,
  };
}

const MEMBROS = [
  { id: "m1", group_id: CASA, user_id: IGOR, percentage: 50, status: "active", joined_at: "2026-01-01T00:00:00Z" },
  { id: "m2", group_id: CASA, user_id: LARA, percentage: 30, status: "active", joined_at: "2026-01-02T00:00:00Z" },
  { id: "m3", group_id: CASA, user_id: LUCIANA, percentage: 20, status: "active", joined_at: "2026-01-03T00:00:00Z" },
];

const despesa = (id, user_id, valor, descricao) => ({
  id,
  user_id,
  service_id: SERVICO,
  description: descricao,
  amount: -valor,
  exchange_rate: 1,
  currency: "BRL",
  transaction_date: NO_PERIODO,
  transaction_type: "expense",
  counterpart_transaction_id: null,
  notes: null,
  include_in_total: true,
  created_at: `${NO_PERIODO}T12:00:00Z`,
  category: { name: "Casa", is_expense: true },
  account: null,
});

/** A conta prevista do grupo: a Internet de R$ 300 que o Igor lancou. */
const internet = {
  id: INTERNET,
  user_id: IGOR,
  description: "Internet",
  amount: 300,
  due_date: ATE,
  status: "pending",
  my_status: "pending",
  my_effective_status: "pending",
  currency: "BRL",
  direction: "expense",
  notes: null,
  recurring_rule_id: null,
  group_id: CASA,
  category: { name: "Casa" },
  account: null,
};

/**
 * A Luz de R$ 200 que o Igor lancou no grupo e ainda nao pagou, vencendo NO
 * DIA do fechamento: ela e do periodo aberto.
 */
const luz = { ...internet, id: LUZ, description: "Luz", amount: 200, due_date: VENCIMENTO };

/** O mes seguinte ao do vencimento: a tela onde cai o fechamento seguinte. */
const [PA, PM] = VM === 12 ? [VA + 1, 1] : [VA, VM + 1];
const DE_SEGUINTE = doMes(PA, PM, 1);
const ATE_SEGUINTE = doMes(PA, PM, ultimoDia(PA, PM));
const FECHAMENTO_SEGUINTE = doMes(PA, PM, DIA_DO_FECHAMENTO);

/** Uma linha de `group_closing_entries` (069). */
const quitada = (user_id, tipo, valor, extra = {}) => ({
  id: `st-${user_id.slice(0, 4)}-${tipo}`,
  user_id,
  group_id: CASA,
  closing_id: "fech-1",
  transaction_date: NO_PERIODO,
  month: DE,
  category_id:
    tipo === "expense"
      ? LIB.CATEGORIA_DO_PAGAMENTO_AO_GRUPO
      : LIB.CATEGORIA_DO_RECEBIMENTO_DO_GRUPO,
  transaction_type: tipo,
  currency: "BRL",
  amount: valor,
  descricao: tipo === "expense" ? "Pagamento ao grupo Casa" : "A receber do grupo Casa",
  ...extra,
});

function tabelas({ fecha = true, extra = {} } = {}) {
  return {
    financial_services: [{ id: SERVICO, name: "personal_finance" }],
    financial_accounts: [],
    financial_transactions: [
      despesa(ALUGUEL, IGOR, 1500, "Aluguel"),
      despesa(MERCADO, LARA, 500, "Mercado"),
    ],
    expense_groups: [grupo({ fecha })],
    group_members: MEMBROS,
    group_transactions: [
      { group_id: CASA, transaction_id: ALUGUEL },
      { group_id: CASA, transaction_id: MERCADO },
    ],
    group_closings: [],
    group_closing_items: [],
    group_settlements: [],
    group_settlement_allocations: [],
    group_closing_entries: [],
    scheduled_transactions_effective: [internet],
    profiles: [
      { id: IGOR, full_name: "Igor" },
      { id: LARA, full_name: "Lara" },
      { id: LUCIANA, full_name: "Luciana" },
    ],
    mybank_due_entries: [],
    mybank_loans: [],
    mybank_installments: [],
    ...extra,
  };
}

/**
 * Chama um handler com o duble de quem olha. `erros` derruba uma tabela
 * inteira, como o PostgREST faria.
 */
async function chamar(handler, { quem, tabelas: t, erros = {}, url, params, corpo }) {
  const d = criarDuble({ user: { id: quem }, tabelas: t, erros });
  globalThis.__dubleDeSupabase = { sessao: () => d.client, servico: () => d.client };
  try {
    const pedido = url
      ? { url, nextUrl: new URL(url), json: async () => corpo ?? {} }
      : { json: async () => corpo ?? {} };
    const resposta = await handler(pedido, params ? { params } : undefined);
    return { status: resposta.status, corpo: await resposta.json(), d };
  } finally {
    delete globalThis.__dubleDeSupabase;
  }
}

const resumo = (quem, tipo, opcoes = {}) =>
  chamar(RESUMO.GET, {
    quem,
    tabelas: tabelas(opcoes),
    erros: opcoes.erros,
    url: `http://t/api/movimentacoes/resumo?tipo=${tipo}&de=${opcoes.de ?? DE}&ate=${opcoes.ate ?? ATE}`,
  });

// =====================================================
// 1. A traducao
// =====================================================
test("a conta quitada vira linha realizada: sinal do banco, id com prefixo, sem dono", () => {
  const [paga, recebe] = LIB.contasDoFechamentoComoRealizadas([
    quitada(LARA, "expense", "100.00"),
    quitada(IGOR, "income", 500),
  ]);

  assert.equal(paga.amount, -100);
  assert.equal(paga.transaction_type, "expense");
  assert.equal(paga.category.name, "Pagamento a grupo");
  assert.equal(paga.category.is_expense, true);
  assert.ok(paga.id.startsWith(LIB.PREFIXO_DA_CONTA_DO_FECHAMENTO));
  assert.equal(recebe.amount, 500);
  assert.equal(recebe.category.name, "Recebimento de grupo");
  // Sem `user_id`: a ausencia e o que tira os botoes da linha na tela.
  assert.ok(!("user_id" in paga));
  // Controle: um tipo que o fechamento nao gera nao vira linha nenhuma.
  assert.deepEqual(
    LIB.contasDoFechamentoComoRealizadas([quitada(LARA, "transfer", 80)]),
    []
  );
});

test("a estimativa do membro e a conta que o fechamento geraria; saldo zero nao tem", () => {
  const fechamento = {
    contas: [
      { user_id: IGOR, tipo: "income", valor: 500 },
      { user_id: LARA, tipo: "expense", valor: 100 },
    ],
  };
  assert.deepEqual(LIB.estimativaDoMembro(fechamento, IGOR), { tipo: "income", valor: 500 });
  assert.deepEqual(LIB.estimativaDoMembro(fechamento, LARA), { tipo: "expense", valor: 100 });
  assert.equal(LIB.estimativaDoMembro(fechamento, LUCIANA), null);
  assert.equal(
    LIB.estimativaDoMembro({ contas: [{ user_id: LUCIANA, tipo: "expense", valor: 0 }] }, LUCIANA),
    null
  );
});

test("a estimativa vira prevista sem id e sem grupo, com chave propria", () => {
  const [linha] = LIB.estimativasComoPrevistas([
    { group_id: CASA, nome: "Casa", vencimento: "2026-11-09", tipo: "expense", valor: 100 },
  ]);
  assert.equal(linha.id, null);
  // Sem `group_id`: com ele a estimativa passaria pelo rateio e encolheria.
  assert.equal(linha.group_id, null);
  assert.equal(linha.amount, 100);
  assert.equal(linha.direction, "expense");
  // "Despesas do Grupo {nome}", o nome que o Igor pediu (24/10/2026).
  assert.equal(linha.description, "Despesas do Grupo Casa");
  assert.equal(linha.notes, `${LIB.PREFIXO_DA_ESTIMATIVA_DO_FECHAMENTO}${CASA}:2026-11-09`);
  assert.equal(linha.notes, LIB.chaveDaEstimativa({ group_id: CASA, vencimento: "2026-11-09" }));
  assert.equal(
    LIB.descricaoDaEstimativa({ tipo: "income", nome: "Casa" }),
    "A receber do Grupo Casa"
  );
});

test("a conta prevista do grupo que fecha: a minha cheia, a dos outros fora (vai para a estimativa)", () => {
  const { doGrupoQueFecha, demais } = LIB.separarPeloFechamento(
    [internet, { ...internet, id: "avulsa", group_id: null }],
    new Set([CASA])
  );
  assert.deepEqual(doGrupoQueFecha.map((p) => p.id), [INTERNET]);
  assert.deepEqual(demais.map((p) => p.id), ["avulsa"]);

  // "O lancamento no grupo de outubro deveria fechar dia 01 e aparecer pras
  // pessoas em novembro apenas": quem lancou ve a conta cheia no mes dela; os
  // outros nao a veem aqui, e sim na estimativa do fechamento.
  const [doIgor] = LIB.previstasNoGrupoQueFecha(doGrupoQueFecha, IGOR);
  assert.equal(doIgor.amount, 300);
  assert.deepEqual(LIB.previstasNoGrupoQueFecha(doGrupoQueFecha, LARA), []);
  // AUSENTE, e nao nulo: nulo e "deve a alguem que nao consigo ler".
  assert.ok(!("pagar_para" in doIgor));
  // O grupo continua na linha: e ele que poe o selo de grupo na tela.
  assert.equal(doIgor.group_id, CASA);
  // Sem saber quem olha, nada e meu.
  assert.deepEqual(LIB.previstasNoGrupoQueFecha(doGrupoQueFecha, null), []);

  // Controle: grupo fora do conjunto fica com a regra de antes.
  assert.equal(LIB.separarPeloFechamento([internet], new Set()).doGrupoQueFecha.length, 0);
});

test("a lista da Financas Pessoais ganha a conta quitada na ordem da data, sem mexer nas outras", () => {
  const linhas = [
    { kind: "minha", mov: { id: "t3", transaction_date: "2026-10-20" } },
    { kind: "parte", parte: { id: "p1", transactionDate: "2026-10-09" } },
    { kind: "minha", mov: { id: "t2", transaction_date: "2026-10-09" } },
    { kind: "minha", mov: { id: "t1", transaction_date: "2026-10-01" } },
  ];
  const [conta] = LIB.contasDoFechamentoComoRealizadas([
    quitada(LARA, "expense", 100, { transaction_date: "2026-10-09" }),
  ]);
  const juntas = LIB.comAsContasDoFechamento(linhas, [conta]);
  assert.deepEqual(
    juntas.map((l) => (l.kind === "fechamento" ? "F" : l.kind === "parte" ? l.parte.id : l.mov.id)),
    // Estavel: no dia 09 as duas que ja estavam continuam na ordem delas.
    ["t3", "p1", "t2", "F", "t1"]
  );
  // Controle: sem conta, a lista e a mesma.
  assert.deepEqual(LIB.comAsContasDoFechamento(linhas, []), linhas);
});

// =====================================================
// 2. As abas Receitas e Despesas
// =====================================================
const linhaDa = (corpo, id) => corpo.linhas.find((l) => l.id === id);

test("Despesas do Igor: a Internet que ele lancou no grupo que fecha entra cheia", async () => {
  const r = await resumo(IGOR, "expense");
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  assert.equal(linhaDa(r.corpo, INTERNET).valor, 300);

  // Controle: no grupo SEM dia de fechamento, quem fronta ve a conta cheia
  // (a regra do pagador, HMO-364).
  const semFechamento = await resumo(IGOR, "expense", { fecha: false });
  assert.equal(linhaDa(semFechamento.corpo, INTERNET).valor, 300);
});

test("Despesas da Lara: a Internet do Igor nao aparece no mes dela, e ninguem para quem pagar", async () => {
  const r = await resumo(LARA, "expense");
  assert.equal(r.status, 200, JSON.stringify(r.corpo));
  // Ela vence depois do fechamento deste periodo: entra na estimativa do
  // fechamento SEGUINTE, no mes dele (o caso abaixo).
  assert.equal(linhaDa(r.corpo, INTERNET), undefined);
  // No grupo que fecha a parte se paga ao grupo, no fechamento.
  assert.deepEqual(r.corpo.pra_quem_pagar, []);

  // Controle: no grupo sem fechamento, a mesma parte manda pagar o Igor.
  const semFechamento = await resumo(LARA, "expense", { fecha: false });
  assert.equal(linhaDa(semFechamento.corpo, INTERNET).valor, 90);
  assert.equal(semFechamento.corpo.pra_quem_pagar.length, 1);
});

test("a conta do fechamento quitada entra no realizado, sem botao; a de outro membro nao", async () => {
  const extra = {
    group_closing_entries: [
      quitada(LARA, "expense", 100),
      // A do Igor esta na view para a Lara nao a ver: a rota filtra por dono.
      quitada(IGOR, "income", 500),
    ],
  };
  const r = await resumo(LARA, "expense", { extra });
  const conta = r.corpo.linhas.find((l) =>
    l.id.startsWith(LIB.PREFIXO_DA_CONTA_DO_FECHAMENTO)
  );
  assert.ok(conta, "a conta quitada nao apareceu em Despesas");
  assert.equal(conta.valor, 100);
  assert.equal(conta.origem, "realizado");
  assert.equal(conta.posso_editar, false);
  // Mercado 500 + Pagamento ao grupo 100: o realizado da Lara no exemplo.
  assert.equal(r.corpo.resumo.realizado, 600);

  const igor = await resumo(IGOR, "income", { extra });
  const recebe = igor.corpo.linhas.find((l) =>
    l.id.startsWith(LIB.PREFIXO_DA_CONTA_DO_FECHAMENTO)
  );
  assert.equal(recebe.valor, 500);
  assert.equal(igor.corpo.resumo.realizado, 500);

  // Controle: sem a linha na view, o realizado e so o Mercado.
  const sem = await resumo(LARA, "expense");
  assert.equal(sem.corpo.resumo.realizado, 500);
});

test("a view que falta (069 ainda nao colada) segue sem a conta; erro de verdade e 500", async () => {
  const ausente = await resumo(LARA, "expense", {
    erros: { group_closing_entries: { code: "42P01", message: "relation does not exist" } },
  });
  assert.equal(ausente.status, 200);
  assert.equal(ausente.corpo.resumo.realizado, 500);

  const quebrada = await resumo(LARA, "expense", {
    erros: { group_closing_entries: { code: "57014", message: "timeout" } },
  });
  assert.equal(quebrada.status, 500);
});

test("a estimativa do periodo aberto entra no previsto, no dia do fechamento", async () => {
  // Igor pagou 1.500 e deve 1.000: tem 500 a receber.
  const igor = await resumo(IGOR, "income");
  const estimativa = igor.corpo.linhas.find(
    (l) => l.descricao === "A receber do Grupo Casa"
  );
  assert.ok(estimativa, "a estimativa do Igor nao apareceu em Receitas");
  assert.equal(estimativa.valor, 500);
  assert.equal(estimativa.data, VENCIMENTO);
  assert.equal(estimativa.gravada, false);
  assert.equal(igor.corpo.resumo.previsto, 500);

  // Lara pagou 500 e deve 600: 100 a pagar. Luciana: 400 a pagar.
  const lara = await resumo(LARA, "expense");
  const daLara = lara.corpo.linhas.find(
    (l) => l.descricao === "Despesas do Grupo Casa"
  );
  assert.equal(daLara.valor, 100);
  const luciana = await resumo(LUCIANA, "expense");
  assert.equal(
    luciana.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa").valor,
    400
  );

  // Controle: grupo sem dia de fechamento nao tem estimativa.
  const semFechamento = await resumo(IGOR, "income", { fecha: false });
  assert.ok(
    !semFechamento.corpo.linhas.some((l) => l.descricao?.includes("Grupo Casa"))
  );
});

// =====================================================
// 2b. "Despesas do Grupo {nome}" (24/10/2026)
// =====================================================
// "O lancamento no grupo de outubro deveria fechar dia 01 e aparecer pras
// pessoas em novembro apenas. Pode aparecer mas como previsto." E: o total
// "Despesas do Grupo {nome}", o chevron com o detalhe por despesa, e os Pix
// com copia e cola debaixo do "Pagamento ao grupo".
const grupoDa = (corpo, tipo) => corpo.grupos_na_lista.filter((g) => g.tipo === tipo);
const somaDasPartes = (g) =>
  Math.round(g.itens.reduce((s, i) => s + i.minha_parte * 100, 0)) / 100;
const somaDosAbatimentos = (g) =>
  Math.round(g.abatimentos.reduce((s, a) => s + a.valor * 100, 0)) / 100;

test("a conta prevista em aberto entra na estimativa como paga por quem a lancou", async () => {
  const extra = { scheduled_transactions_effective: [internet, luz] };

  // Luciana: 20% de 1.500 + 500 + 200 = 440, e nada pago. A Luz nao aparece
  // solta no mes dela: so dentro da estimativa.
  const luciana = await resumo(LUCIANA, "expense", { extra });
  assert.equal(luciana.status, 200, JSON.stringify(luciana.corpo));
  assert.equal(linhaDa(luciana.corpo, LUZ), undefined);
  const estimativa = luciana.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa");
  assert.equal(estimativa.valor, 440);
  assert.equal(estimativa.data, VENCIMENTO);

  // Lara: 30% de 2.200 = 660, menos os 500 do Mercado = 160.
  const lara = await resumo(LARA, "expense", { extra });
  assert.equal(
    lara.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa").valor,
    160
  );

  // Igor: a Luz e dele, cheia, no mes dela; e a parte dos outros volta como
  // estimativa a receber -- 1.500 + 200 - 1.100 = 600.
  const igor = await resumo(IGOR, "expense", { extra });
  assert.equal(linhaDa(igor.corpo, LUZ).valor, 200);
  const receitas = await resumo(IGOR, "income", { extra });
  assert.equal(
    receitas.corpo.linhas.find((l) => l.descricao === "A receber do Grupo Casa").valor,
    600
  );

  // Controle: sem a Luz, os numeros do exemplo da PRD.
  const sem = await resumo(LUCIANA, "expense");
  assert.equal(sem.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa").valor, 400);
});

test("a estimativa vira a linha do grupo: previsto ate o fechamento, detalhe que soma o total", async () => {
  const extra = { scheduled_transactions_effective: [internet, luz] };
  const lara = await resumo(LARA, "expense", { extra });
  const [g] = grupoDa(lara.corpo, "estimativa");
  assert.ok(g, JSON.stringify(lara.corpo.grupos_na_lista));
  assert.equal(g.nome, "Casa");
  assert.equal(g.group_id, CASA);
  assert.equal(g.fechamento, VENCIMENTO);
  assert.deepEqual(g.linhas, [LIB.chaveDaEstimativa({ group_id: CASA, vencimento: VENCIMENTO })]);
  assert.equal(GRUPO.tituloDoGrupo(g), "Despesas do Grupo Casa");
  assert.match(GRUPO.seloDoGrupo(g), /^previsto até o fechamento de \d\d\/\d\d$/);
  // Sem Pix antes do fechamento: a transferencia so existe depois dele.
  assert.deepEqual(g.transferencias, []);

  // Cada despesa com a parte da Lara, e quem lancou; a Luz marcada prevista.
  const porNome = Object.fromEntries(g.itens.map((i) => [i.descricao, i]));
  assert.equal(porNome.Aluguel.minha_parte, 450);
  assert.equal(porNome.Aluguel.valor_cheio, 1500);
  assert.equal(porNome.Aluguel.nome_de_quem_lancou, "Igor");
  assert.equal(porNome.Mercado.minha_parte, 150);
  assert.equal(porNome.Mercado.nome_de_quem_lancou, "Lara");
  assert.equal(porNome.Luz.minha_parte, 60);
  assert.equal(porNome.Luz.prevista, true);
  assert.equal(porNome.Aluguel.prevista, false);
  assert.deepEqual(g.abatimentos, [{ rotulo: GRUPO.ROTULO_JA_PAGUEI, valor: 500 }]);
  // O detalhe fecha com a linha: 660 - 500 = 160.
  assert.equal(somaDasPartes(g) - somaDosAbatimentos(g), 160);

  // Do lado do Igor, a Luz e conta que ELE lancou: abate separada do que ja pagou.
  const igor = await resumo(IGOR, "income", { extra });
  const [doIgor] = grupoDa(igor.corpo, "estimativa");
  assert.equal(doIgor.direcao, "income");
  assert.deepEqual(doIgor.abatimentos, [
    { rotulo: GRUPO.ROTULO_JA_PAGUEI, valor: 1500 },
    { rotulo: GRUPO.ROTULO_VOU_PAGAR, valor: 200 },
  ]);
  assert.equal(somaDosAbatimentos(doIgor) - somaDasPartes(doIgor), 600);

  // A linha de grupo e apresentacao: os numeros da aba sao os mesmos.
  assert.equal(lara.corpo.resumo.previsto, 160);
});

test("a conta que vence depois do fechamento entra na estimativa do fechamento seguinte, no mes dele", async () => {
  const opcoes = { de: DE_SEGUINTE, ate: ATE_SEGUINTE };
  const lara = await resumo(LARA, "expense", opcoes);
  assert.equal(lara.status, 200, JSON.stringify(lara.corpo));
  const estimativa = lara.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa");
  assert.ok(estimativa, "a Internet nao chegou ao fechamento seguinte");
  // So a Internet (30% de 300): o Aluguel e o Mercado sao do periodo aberto.
  assert.equal(estimativa.valor, 90);
  assert.equal(estimativa.data, FECHAMENTO_SEGUINTE);
  const [g] = grupoDa(lara.corpo, "estimativa");
  assert.deepEqual(
    g.itens.map((i) => [i.descricao, i.minha_parte, i.prevista]),
    [["Internet", 90, true]]
  );

  const igor = await resumo(IGOR, "income", opcoes);
  assert.equal(
    igor.corpo.linhas.find((l) => l.descricao === "A receber do Grupo Casa").valor,
    150
  );

  // Controle: no mes do periodo aberto a Internet nao pesa na estimativa.
  const aberto = await resumo(LARA, "expense");
  assert.equal(
    aberto.corpo.linhas.find((l) => l.descricao === "Despesas do Grupo Casa").valor,
    100
  );
});

test("a conta do fechamento em aberto vira linha de grupo com o detalhe e o Pix a fazer", async () => {
  const FECHAMENTO = "f0f0f0f0-0000-0000-0000-000000000001";
  const CONTA = "c0c0c0c0-0000-0000-0000-000000000001";
  const extra = {
    group_closings: [
      {
        id: FECHAMENTO,
        group_id: CASA,
        period_start: DE,
        period_end: NO_PERIODO,
        total: 2000,
        members: [
          { user_id: IGOR, percentual: 50, pago: 1500, acertos: 0, responsabilidade: 1000, saldo: 500 },
          { user_id: LARA, percentual: 30, pago: 500, acertos: 0, responsabilidade: 600, saldo: -100 },
          { user_id: LUCIANA, percentual: 20, pago: 0, acertos: 0, responsabilidade: 400, saldo: -400 },
        ],
      },
    ],
    group_closing_items: [
      { closing_id: FECHAMENTO, group_id: CASA, kind: "despesa", transaction_id: ALUGUEL, settlement_id: null, from_user_id: IGOR, amount: "1500.00", item_date: NO_PERIODO, description: "Aluguel" },
      { closing_id: FECHAMENTO, group_id: CASA, kind: "despesa", transaction_id: MERCADO, settlement_id: null, from_user_id: LARA, amount: "500.00", item_date: NO_PERIODO, description: "Mercado" },
    ],
    scheduled_transactions: [
      { id: CONTA, user_id: LUCIANA, group_closing_id: FECHAMENTO, status: "pending", transaction_type: "expense", due_date: NO_PERIODO, amount: 400 },
    ],
    scheduled_transactions_effective: [
      internet,
      {
        id: CONTA,
        user_id: LUCIANA,
        description: "Pagamento ao grupo Casa",
        amount: 400,
        due_date: NO_PERIODO,
        status: "pending",
        my_status: "pending",
        my_effective_status: "pending",
        currency: "BRL",
        direction: "expense",
        notes: null,
        recurring_rule_id: null,
        group_id: null,
        category: { name: "Pagamento a grupo" },
        account: null,
      },
    ],
    "rpc:contas_em_aberto_do_grupo": [
      { closing_id: FECHAMENTO, period_end: NO_PERIODO, user_id: IGOR, tipo: "income", valor: "500", quitado: "0", aberto: "500" },
      { closing_id: FECHAMENTO, period_end: NO_PERIODO, user_id: LARA, tipo: "expense", valor: "100", quitado: "0", aberto: "100" },
      { closing_id: FECHAMENTO, period_end: NO_PERIODO, user_id: LUCIANA, tipo: "expense", valor: "400", quitado: "0", aberto: "400" },
    ],
    user_pix_keys: [{ user_id: IGOR, pix_key: "52998224725", pix_key_type: "cpf" }],
  };

  const luciana = await resumo(LUCIANA, "expense", { extra });
  assert.equal(luciana.status, 200, JSON.stringify(luciana.corpo));
  const [g] = grupoDa(luciana.corpo, "conta_do_fechamento");
  assert.ok(g, JSON.stringify(luciana.corpo.grupos_na_lista));
  assert.deepEqual(g.linhas, [CONTA]);
  assert.equal(g.nome, "Casa");
  assert.equal(g.fechamento, NO_PERIODO);
  assert.deepEqual(
    g.itens.map((i) => [i.descricao, i.minha_parte, i.nome_de_quem_lancou]).sort(),
    [["Aluguel", 300, "Igor"], ["Mercado", 100, "Lara"]]
  );
  assert.equal(somaDasPartes(g), linhaDa(luciana.corpo, CONTA).valor);
  // "Transferir 250 reais para Igor" -- aqui, 400.
  assert.deepEqual(g.transferencias, [{ para_user_id: IGOR, nome: "Igor", valor: 400 }]);
  // O espaco depois do "R$" e o NBSP que o Intl poe: a quebra de linha nao
  // separa o simbolo do numero.
  assert.equal(
    GRUPO.textoDaTransferencia(g.transferencias[0]),
    "Transferir R$\u00a0400,00 para Igor"
  );
  assert.deepEqual(luciana.corpo.chaves_pix[IGOR], { chave: "52998224725", tipo: "cpf" });

  // A Lara deve 100 ao mesmo Igor, e o detalhe abate o que ela ja pagou.
  const lara = await resumo(LARA, "expense", {
    extra: {
      ...extra,
      scheduled_transactions: [{ ...extra.scheduled_transactions[0], user_id: LARA, amount: 100 }],
      scheduled_transactions_effective: [
        internet,
        { ...extra.scheduled_transactions_effective[1], user_id: LARA, amount: 100 },
      ],
    },
  });
  const [daLara] = grupoDa(lara.corpo, "conta_do_fechamento");
  assert.deepEqual(daLara.transferencias, [{ para_user_id: IGOR, nome: "Igor", valor: 100 }]);
  assert.equal(somaDasPartes(daLara) - somaDosAbatimentos(daLara), 100);

  // Controle: os numeros da aba nao mudam com a linha de grupo.
  assert.equal(luciana.corpo.resumo.previsto, 400);
});

test("no grupo sem fechamento as contas dos outros viram uma linha por grupo, com o Pix de quem frontou", async () => {
  const extra = {
    scheduled_transactions_effective: [internet, { ...luz, due_date: ATE }],
    user_pix_keys: [{ user_id: IGOR, pix_key: "igor@exemplo.com", pix_key_type: "email" }],
  };
  const lara = await resumo(LARA, "expense", { fecha: false, extra });
  assert.equal(lara.status, 200, JSON.stringify(lara.corpo));
  const [g] = grupoDa(lara.corpo, "sem_fechamento");
  assert.ok(g, JSON.stringify(lara.corpo.grupos_na_lista));
  assert.equal(g.nome, "Casa");
  assert.equal(g.fechamento, null);
  assert.deepEqual([...g.linhas].sort(), [INTERNET, LUZ].sort());
  assert.deepEqual(
    g.itens.map((i) => [i.descricao, i.valor_cheio, i.minha_parte, i.nome_de_quem_lancou]).sort(),
    [["Internet", 300, 90, "Igor"], ["Luz", 200, 60, "Igor"]]
  );
  // As linhas continuam na lista, pela parte: a linha do grupo so as agrupa.
  assert.equal(linhaDa(lara.corpo, INTERNET).valor, 90);
  assert.equal(linhaDa(lara.corpo, LUZ).valor, 60);
  // O Pix de quem frontou, para o painel "Pra quem pagar".
  assert.deepEqual(lara.corpo.chaves_pix[IGOR], { chave: "igor@exemplo.com", tipo: "email" });

  // Controle: a conta que EU lancei nao e linha de grupo.
  const igor = await resumo(IGOR, "expense", { fecha: false, extra });
  assert.deepEqual(igor.corpo.grupos_na_lista, []);
});

test("o grupo que fecha sai do reembolso previsto de Receitas; o que nao fecha continua", async () => {
  // O Igor fronta a Internet: na regra do pagador os outros lhe devem a parte
  // deles, como reembolso. No grupo que fecha isso vem da estimativa.
  const comFechamento = await resumo(IGOR, "income");
  assert.equal(comFechamento.corpo.quem_me_paga?.linhas?.length ?? 0, 0);

  const semFechamento = await resumo(IGOR, "income", { fecha: false });
  assert.ok(
    semFechamento.corpo.quem_me_paga.linhas.length > 0,
    "controle: no grupo sem fechamento o credito tem de aparecer"
  );
});

// =====================================================
// 3. A previsao do painel e o fluxo de caixa
// =====================================================
test("a Previsao do painel soma a estimativa, e so a do grupo que fecha", async () => {
  const url = `http://t/api/dashboard/previsao?de=${DE}&ate=${ATE}`;
  const com = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: tabelas(), url });
  const sem = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: tabelas({ fecha: false }), url });
  assert.equal(com.status, 200, JSON.stringify(com.corpo));
  assert.equal(sem.status, 200, JSON.stringify(sem.corpo));
  assert.equal(com.corpo.previsao.receita - sem.corpo.previsao.receita, 500);
});

test("a Previsao segue a regra da aba: a conta minha cheia, a parte dos outros pela estimativa", async () => {
  const url = `http://t/api/dashboard/previsao?de=${DE}&ate=${ATE}`;
  const comLuz = (fecha) => tabelas({ fecha, extra: { scheduled_transactions_effective: [internet, luz] } });
  const igorCom = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: comLuz(true), url });
  const igorSem = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: tabelas(), url });
  assert.equal(igorCom.status, 200, JSON.stringify(igorCom.corpo));
  // A Luz que o Igor lancou entra cheia (200), e a parte dos outros (100)
  // volta como estimativa a receber.
  assert.equal(igorCom.corpo.previsao.despesa - igorSem.corpo.previsao.despesa, 200);
  assert.equal(igorCom.corpo.previsao.receita - igorSem.corpo.previsao.receita, 100);

  // A Lara nao conta a Luz do Igor pela parte: so pela estimativa (60).
  const laraCom = await chamar(PREVISAO.GET, { quem: LARA, tabelas: comLuz(true), url });
  const laraSem = await chamar(PREVISAO.GET, { quem: LARA, tabelas: tabelas(), url });
  assert.equal(laraCom.corpo.previsao.despesa - laraSem.corpo.previsao.despesa, 60);

  // Controle: no grupo sem fechamento, a Luz entra pela parte do Igor (100).
  const semFechaCom = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: comLuz(false), url });
  const semFechaSem = await chamar(PREVISAO.GET, { quem: IGOR, tabelas: tabelas({ fecha: false }), url });
  assert.equal(semFechaCom.corpo.previsao.despesa - semFechaSem.corpo.previsao.despesa, 100);
});

test("o relatorio de fluxo de caixa soma a conta quitada no intervalo", async () => {
  // `faturaAte` depois de `ate` leva o periodo de meses inteiros ao ramo de
  // intervalo, que e o que soma `group_closing_entries` no JavaScript (o ramo
  // de mes le as views, e o duble nao tem view). E a porta do painel quando o
  // Realizado dele para antes do fim do periodo; ate a fase 6 era
  // `cartao=fatura`.
  const faturaAte = VM === 12 ? doMes(VA + 1, 1, 1) : doMes(VA, VM + 1, 1);
  const url = `http://t/api/reports/cash-flow?de=${DE}&ate=${ATE}&faturaAte=${faturaAte}`;
  const extra = { group_closing_entries: [quitada(LARA, "expense", 100)] };
  const com = await chamar(FLUXO.GET, { quem: LARA, tabelas: tabelas({ extra }), url });
  const sem = await chamar(FLUXO.GET, { quem: LARA, tabelas: tabelas(), url });
  assert.equal(com.status, 200, JSON.stringify(com.corpo));
  assert.equal(com.corpo.summary.total_expense - sem.corpo.summary.total_expense, 100);
});

// =====================================================
// 4. "Paguei minha parte"
// =====================================================
test("o aviso de 'paguei minha parte' e recusado no grupo que fecha, e passa no que nao fecha", async () => {
  const conta = { id: INTERNET, user_id: IGOR, group_id: CASA };
  const com = await chamar(MINHA_BAIXA.POST, {
    quem: LARA,
    tabelas: { scheduled_transactions: [conta], expense_groups: [grupo()], group_bill_payments: [] },
    params: { id: INTERNET },
  });
  assert.equal(com.status, 409);
  assert.equal(com.corpo.error, RECUSA_NO_GRUPO_QUE_FECHA);
  assert.deepEqual(com.d.escritas, []);

  const sem = await chamar(MINHA_BAIXA.POST, {
    quem: LARA,
    tabelas: {
      scheduled_transactions: [conta],
      expense_groups: [grupo({ fecha: false })],
      group_bill_payments: [],
    },
    params: { id: INTERNET },
  });
  assert.equal(sem.status, 200, JSON.stringify(sem.corpo));
  assert.ok(sem.d.escritas.some((e) => e.tabela === "group_bill_payments"));
});
