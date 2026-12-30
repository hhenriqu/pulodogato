// =====================================================
// PULODOGATO - o fechamento do grupo por periodo (RN018, fase 2)
// =====================================================
//   npm run test:fechamento-por-periodo
//
// Roda o JS compilado de lib/fechamento-por-periodo.ts e de
// lib/services/fechamento-dos-grupos.ts. O segundo le o banco por um duble do
// Supabase que FILTRA de verdade (scripts/duble-de-supabase.mjs), entao um
// filtro esquecido na consulta aparece aqui como numero errado.
//
// Cada bloco tem o CONTROLE junto: o numero que a conta errada produziria. Sem
// isso, "a Lara paga R$ 100" passaria verde numa conta que nem olhasse o %.
// O npm script roda a suite em America/Sao_Paulo e em UTC: as datas sao string
// e nao podem depender do fuso da maquina.
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";
import { criarDuble } from "./duble-de-supabase.mjs";

const {
  diaDeFechamento,
  ultimoFechamento,
  proximoFechamento,
  periodoQueTerminaEm,
  periodoParaFechar,
  fecharPeriodo,
  dobrarResponsaveis,
  partesDosSemConta,
  TOLERANCIA_DO_CRON,
} = await import("../.tmp-fechamento-por-periodo/fechamento-por-periodo.js");

const { lerOQueNaoFechou, fecharOGrupo } = await import(
  "../.tmp-fechamento-por-periodo/services/fechamento-dos-grupos.js"
);

const IGOR = "11111111-1111-1111-1111-111111111111";
const LARA = "22222222-2222-2222-2222-222222222222";
const LUCIANA = "33333333-3333-3333-3333-333333333333";
const BEL = "44444444-4444-4444-4444-444444444444";
const CASA = "cccccccc-cccc-cccc-cccc-cccccccccccc";
const OUTRO = "dddddddd-dddd-dddd-dddd-dddddddddddd";

const despesa = (id, pagador, valor, data) => ({
  transaction_id: id,
  pagador_user_id: pagador,
  valor,
  data,
  descricao: id,
});

const posicaoDe = (f, id) => f.membros.find((m) => m.user_id === id);
const contaDe = (f, id) => f.contas.find((c) => c.user_id === id);

// O grupo Casa da PRD: 50/30/20 em centesimos de ponto, como a configuracao grava.
const CASA_50_30_20 = [
  { user_id: IGOR, peso: 5000 },
  { user_id: LARA, peso: 3000 },
  { user_id: LUCIANA, peso: 2000 },
];

// -----------------------------------------------------
// O dia de fechamento
// -----------------------------------------------------
test("diaDeFechamento aceita 1..28 inteiro e recusa o resto, sem corrigir", () => {
  assert.equal(diaDeFechamento(1), 1);
  assert.equal(diaDeFechamento(28), 28);
  assert.equal(diaDeFechamento("9"), 9);
  // Controle: um "clamp" para 28 fecharia o dia 31 tres dias antes do pedido.
  assert.equal(diaDeFechamento(31), null);
  assert.equal(diaDeFechamento(29), null);
  assert.equal(diaDeFechamento(0), null);
  assert.equal(diaDeFechamento(9.5), null);
  assert.equal(diaDeFechamento(""), null);
  assert.equal(diaDeFechamento(null), null);
  assert.equal(diaDeFechamento("nove"), null);
});

test("ultimoFechamento: o dia do fechamento ja e 'fechou'", () => {
  assert.equal(ultimoFechamento(9, "2026-10-15"), "2026-10-09");
  assert.equal(ultimoFechamento(9, "2026-10-09"), "2026-10-09");
  assert.equal(ultimoFechamento(9, "2026-10-05"), "2026-09-09");
  // A virada do ano.
  assert.equal(ultimoFechamento(9, "2026-01-05"), "2025-12-09");
});

test("proximoFechamento: o fim do periodo aberto", () => {
  assert.equal(proximoFechamento(9, "2026-10-15"), "2026-11-09");
  assert.equal(proximoFechamento(9, "2026-10-09"), "2026-10-09");
  assert.equal(proximoFechamento(9, "2026-10-01"), "2026-10-09");
  assert.equal(proximoFechamento(28, "2026-12-29"), "2027-01-28");
});

test("periodoQueTerminaEm: comeca no dia seguinte ao fechamento anterior", () => {
  assert.deepEqual(periodoQueTerminaEm("2026-11-09", "2026-10-09"), {
    inicio: "2026-10-10",
    fim: "2026-11-09",
  });
  // Sem fechamento anterior: o periodo "normal", de um mes.
  assert.deepEqual(periodoQueTerminaEm("2026-11-09", null), {
    inicio: "2026-10-10",
    fim: "2026-11-09",
  });
  // Depois de mudar o dia de 9 para 20, o primeiro periodo e curto, e comeca
  // onde o anterior acabou -- nao um mes antes, o que repetiria 10/10 a 09/10.
  assert.deepEqual(periodoQueTerminaEm("2026-10-20", "2026-10-09"), {
    inicio: "2026-10-10",
    fim: "2026-10-20",
  });
});

test("periodoParaFechar: so no dia, com a tolerancia do cron, e depois do ultimo fechado", () => {
  assert.equal(TOLERANCIA_DO_CRON, 2);
  const esperado = { inicio: "2026-10-10", fim: "2026-11-09" };

  assert.deepEqual(periodoParaFechar(9, "2026-11-09", "2026-10-09"), esperado);
  // Execucao perdida: dois dias depois ainda fecha.
  assert.deepEqual(periodoParaFechar(9, "2026-11-11", "2026-10-09"), esperado);
  // Tres dias depois, nao: quem configura o dia 9 no dia 20 nao ganha contas
  // vencidas na hora.
  assert.equal(periodoParaFechar(9, "2026-11-12", "2026-10-09"), null);
  // Ja fechado.
  assert.equal(periodoParaFechar(9, "2026-11-09", "2026-11-09"), null);
  // O grupo que nao fecha.
  assert.equal(periodoParaFechar(null, "2026-11-09", null), null);
  assert.equal(periodoParaFechar(31, "2026-11-09", null), null);
  // Mudou o dia de 9 para 5 no dia 06/10, com o periodo ate 09/10 ja fechado:
  // o "ultimo dia 5" e 05/10, ANTES do ultimo fechado. Fechar de novo contaria
  // de novo o que ja fechou.
  assert.equal(periodoParaFechar(5, "2026-10-06", "2026-10-09"), null);
});

// -----------------------------------------------------
// O fechamento: o exemplo da PRD, numero por numero
// -----------------------------------------------------
test("o exemplo da PRD: 50/30/20, R$ 2.000, Igor recebe 500, Lara paga 100, Luciana 400", () => {
  const f = fecharPeriodo({
    despesas: [
      despesa("aluguel", IGOR, 1000, "2026-10-12"),
      despesa("condominio", IGOR, 500, "2026-11-02"),
      despesa("mercado", LARA, 500, "2026-10-20"),
    ],
    acertos: [],
    membros: CASA_50_30_20,
    fim: "2026-11-09",
  });

  assert.equal(f.total, 2000);
  assert.equal(f.fecha, true);
  assert.deepEqual(f.contas, [
    { user_id: IGOR, tipo: "income", valor: 500 },
    { user_id: LARA, tipo: "expense", valor: 100 },
    { user_id: LUCIANA, tipo: "expense", valor: 400 },
  ]);

  // O Resultado de cada um fecha na responsabilidade: pago - saldo.
  for (const [id, resp] of [[IGOR, 1000], [LARA, 600], [LUCIANA, 400]]) {
    const p = posicaoDe(f, id);
    assert.equal(p.responsabilidade, resp);
    assert.equal(Math.round((p.pago - p.saldo) * 100) / 100, resp);
  }

  // Controle: dividir IGUAL daria a Lara 666,67 de parte e 166,67 a pagar.
  assert.notEqual(contaDe(f, LARA).valor, 166.67);

  // A foto guarda o % que valeu.
  assert.deepEqual(
    f.membros.map((m) => m.percentual),
    [50, 30, 20]
  );
  assert.equal(f.itens.length, 3);
});

test("a soma dos saldos e zero, e a das responsabilidades e o total, em centavos", () => {
  // R$ 100 entre tres iguais: 33,34 + 33,33 + 33,33. Arredondar cada parte por
  // conta propria daria 33,33 x 3 = 99,99 e um centavo sem dono.
  const f = fecharPeriodo({
    despesas: [despesa("luz", IGOR, 100, "2026-10-15")],
    acertos: [],
    membros: [
      { user_id: IGOR, peso: 1 },
      { user_id: LARA, peso: 1 },
      { user_id: LUCIANA, peso: 1 },
    ],
    fim: "2026-11-09",
  });
  const centavos = (v) => Math.round(v * 100);
  assert.equal(
    f.membros.reduce((s, m) => s + centavos(m.responsabilidade), 0),
    10000
  );
  assert.equal(
    f.membros.reduce((s, m) => s + centavos(m.saldo), 0),
    0
  );
  // O centavo que sobra vai para o primeiro da ordem recebida.
  assert.deepEqual(
    f.membros.map((m) => m.responsabilidade),
    [33.34, 33.33, 33.33]
  );
  assert.deepEqual(
    f.membros.map((m) => m.percentual),
    [33.33, 33.33, 33.33]
  );
});

test("entra a despesa ate o fim do periodo, inclusive a de data antiga; fica fora a de depois", () => {
  const f = fecharPeriodo({
    despesas: [
      // lancada depois do fechamento do periodo dela: entra no proximo (RN018.3)
      despesa("atrasada", LARA, 100, "2026-09-25"),
      despesa("no-dia", IGOR, 200, "2026-11-09"),
      // do periodo que vem
      despesa("depois", IGOR, 999, "2026-11-10"),
    ],
    acertos: [],
    membros: CASA_50_30_20,
    fim: "2026-11-09",
  });
  assert.equal(f.total, 300);
  assert.deepEqual(
    f.itens.map((i) => i.transaction_id),
    ["atrasada", "no-dia"]
  );
});

test("despesa de valor zero ou invalido nao vira item", () => {
  const f = fecharPeriodo({
    despesas: [
      despesa("zero", IGOR, 0, "2026-10-15"),
      despesa("sem-data", IGOR, 50, ""),
      despesa("boa", IGOR, 10, "2026-10-15"),
    ],
    acertos: [],
    membros: CASA_50_30_20,
    fim: "2026-11-09",
  });
  assert.deepEqual(
    f.itens.map((i) => i.transaction_id),
    ["boa"]
  );
});

test("o acerto antigo entra: quem ja mandou o Pix nao recebe a divida de novo (RN018.11)", () => {
  const f = fecharPeriodo({
    despesas: [
      despesa("aluguel", IGOR, 1500, "2026-10-12"),
      despesa("mercado", LARA, 500, "2026-10-20"),
    ],
    acertos: [
      { settlement_id: "pix", de_user_id: LARA, para_user_id: IGOR, valor: 100, data: "2026-10-30" },
    ],
    membros: CASA_50_30_20,
    fim: "2026-11-09",
  });
  // A Lara devia 100 e ja mandou 100: sem conta. O Igor tinha 500 a receber
  // e ja recebeu 100.
  assert.equal(contaDe(f, LARA), undefined);
  assert.deepEqual(contaDe(f, IGOR), { user_id: IGOR, tipo: "income", valor: 400 });
  assert.equal(posicaoDe(f, LARA).acertos, 100);
  assert.equal(posicaoDe(f, IGOR).acertos, -100);
  // Controle: ignorar o acerto cobraria R$ 100 da Lara de novo.
  assert.notDeepEqual(contaDe(f, LARA), { user_id: LARA, tipo: "expense", valor: 100 });
  assert.deepEqual(
    f.itens.filter((i) => i.kind === "acerto"),
    [{ kind: "acerto", settlement_id: "pix", from_user_id: LARA, to_user_id: IGOR, amount: 100, item_date: "2026-10-30" }]
  );
});

test("quem saiu do grupo e pagou uma conta sai com A receber, e a parte e so dos ativos", () => {
  const f = fecharPeriodo({
    despesas: [despesa("gas", BEL, 90, "2026-10-15")],
    acertos: [],
    membros: [
      { user_id: IGOR, peso: 1 },
      { user_id: LARA, peso: 1 },
    ],
    fim: "2026-11-09",
  });
  const bel = posicaoDe(f, BEL);
  assert.equal(bel.responsabilidade, 0);
  assert.equal(bel.percentual, 0);
  assert.deepEqual(contaDe(f, BEL), { user_id: BEL, tipo: "income", valor: 90 });
  assert.equal(posicaoDe(f, IGOR).responsabilidade, 45);
  assert.equal(f.fecha, true);
  // Controle: dividir entre os tres daria 30 de parte para a Bel.
  assert.notEqual(posicaoDe(f, IGOR).responsabilidade, 30);
});

test("sem membro ativo, a despesa nao tem quem responda por ela: nao fecha", () => {
  const f = fecharPeriodo({
    despesas: [despesa("gas", BEL, 90, "2026-10-15")],
    acertos: [],
    membros: [],
    fim: "2026-11-09",
  });
  assert.equal(f.fecha, false);
});

test("periodo sem despesa fecha em zero, sem conta nenhuma", () => {
  const f = fecharPeriodo({ despesas: [], acertos: [], membros: CASA_50_30_20, fim: "2026-11-09" });
  assert.equal(f.total, 0);
  assert.equal(f.fecha, true);
  assert.deepEqual(f.contas, []);
});

// -----------------------------------------------------
// A leitura: o que ainda nao fechou
// -----------------------------------------------------
function dubleDaCasa({ rpc, acertosExtras = [], alocacoes = [], membrosExtras = [], pessoaLancamentos, laraSemConta = false } = {}) {
  const d = criarDuble({
    tabelas: {
      group_closing_items: [
        { group_id: CASA, transaction_id: "t-fechada", settlement_id: null },
        { group_id: CASA, transaction_id: null, settlement_id: "s-fechado" },
      ],
      group_transactions: [
        { group_id: CASA, transaction_id: "t-fechada" },
        { group_id: CASA, transaction_id: "t-aberta" },
        { group_id: CASA, transaction_id: "t-receita" },
        { group_id: OUTRO, transaction_id: "t-outro" },
      ],
      financial_transactions: [
        { id: "t-fechada", description: "Aluguel", amount: -1000, exchange_rate: 1, transaction_date: "2026-09-12", user_id: IGOR, transaction_type: "expense" },
        { id: "t-aberta", description: "Mercado", amount: -500, exchange_rate: 1, transaction_date: "2026-10-20", user_id: LARA, transaction_type: "expense" },
        { id: "t-receita", description: "Reembolso", amount: 80, exchange_rate: 1, transaction_date: "2026-10-21", user_id: IGOR, transaction_type: "income" },
        { id: "t-outro", description: "Outro", amount: -50, exchange_rate: 1, transaction_date: "2026-10-15", user_id: BEL, transaction_type: "expense" },
      ],
      group_settlements: [
        { id: "s-fechado", group_id: CASA, from_user_id: LARA, to_user_id: IGOR, amount: 30, exchange_rate: 1, settled_on: "2026-09-30" },
        { id: "s-aberto", group_id: CASA, from_user_id: LUCIANA, to_user_id: IGOR, amount: 40, exchange_rate: 1, settled_on: "2026-10-25" },
        ...acertosExtras,
      ],
      group_settlement_allocations: alocacoes,
      group_members: [
        { group_id: CASA, user_id: IGOR, joined_at: "2026-01-01", percentage: 50, status: "active" },
        ...(laraSemConta
          ? []
          : [{ group_id: CASA, user_id: LARA, joined_at: "2026-01-02", percentage: 30, status: "active" }]),
        { group_id: CASA, user_id: LUCIANA, joined_at: "2026-01-03", percentage: 20, status: "active" },
        ...membrosExtras,
      ],
      expense_groups: [{ id: CASA, name: "Casa", default_split_type: "percentage", closing_day: 9 }],
      ...(pessoaLancamentos ? { pessoa_lancamentos: pessoaLancamentos } : {}),
      group_closings: [{ group_id: CASA, period_end: "2026-10-09" }],
    },
  });
  const chamadas = [];
  d.client.rpc = async (nome, args) => {
    chamadas.push({ nome, args });
    return rpc ? rpc(nome, args) : { data: "novo-fechamento", error: null };
  };
  return { ...d, chamadas };
}

test("lerOQueNaoFechou: so despesa do grupo, ainda nao fechada; so acerto ainda nao fechado", async () => {
  const { client } = dubleDaCasa();
  const r = await lerOQueNaoFechou(client, CASA);
  // Controle: sem a exclusao, o aluguel ja fechado entraria de novo; sem o
  // filtro de tipo, o reembolso viraria despesa; sem o recorte do grupo, a
  // despesa do outro grupo entraria.
  assert.deepEqual(
    r.despesas.map((d) => d.transaction_id),
    ["t-aberta"]
  );
  assert.deepEqual(r.despesas[0], {
    transaction_id: "t-aberta",
    pagador_user_id: LARA,
    valor: 500,
    data: "2026-10-20",
    descricao: "Mercado",
  });
  assert.deepEqual(
    r.acertos.map((a) => a.settlement_id),
    ["s-aberto"]
  );
});

test("lerOQueNaoFechou: do acerto que deu baixa (068), so a sobra entra; o consumido inteiro sai", async () => {
  const { client } = dubleDaCasa({
    acertosExtras: [
      // R$ 300 da Lara ao Igor: R$ 250 quitaram as contas, sobram 50.
      { id: "s-parcial", group_id: CASA, from_user_id: LARA, to_user_id: IGOR, amount: 300, exchange_rate: 1, settled_on: "2026-10-26" },
      // R$ 100 da Luciana a Lara, consumidos inteiros pela baixa.
      { id: "s-baixado", group_id: CASA, from_user_id: LUCIANA, to_user_id: LARA, amount: 100, exchange_rate: 1, settled_on: "2026-10-27" },
      // US$ 10 a 5,20 do Igor a Luciana: R$ 52, R$ 20,01 de baixa, sobram 31,99.
      { id: "s-cambio", group_id: CASA, from_user_id: IGOR, to_user_id: LUCIANA, amount: 10, exchange_rate: 5.2, settled_on: "2026-10-28" },
    ],
    alocacoes: [
      // A baixa e simetrica: o mesmo valor do lado de quem paga e de quem
      // recebe. So o lado do pagador pode ser descontado, senao conta dobrado.
      { group_id: CASA, kind: "acerto", settlement_id: "s-parcial", user_id: LARA, amount: 200 },
      { group_id: CASA, kind: "acerto", settlement_id: "s-parcial", user_id: LARA, amount: "50.00" },
      { group_id: CASA, kind: "acerto", settlement_id: "s-parcial", user_id: IGOR, amount: 250 },
      { group_id: CASA, kind: "acerto", settlement_id: "s-baixado", user_id: LUCIANA, amount: 100 },
      { group_id: CASA, kind: "acerto", settlement_id: "s-baixado", user_id: LARA, amount: 100 },
      { group_id: CASA, kind: "acerto", settlement_id: "s-cambio", user_id: IGOR, amount: 20.01 },
      { group_id: CASA, kind: "acerto", settlement_id: "s-cambio", user_id: LUCIANA, amount: 20.01 },
      // A compensacao do mesmo membro nao tem acerto e nao desconta nada.
      { group_id: CASA, kind: "compensacao", settlement_id: null, user_id: IGOR, amount: 70 },
      // Uma baixa de OUTRO grupo apontando para s-aberto (impossivel no banco,
      // de proposito aqui): sem o recorte do grupo, s-aberto perderia os 40.
      { group_id: OUTRO, kind: "acerto", settlement_id: "s-aberto", user_id: LUCIANA, amount: 40 },
    ],
  });
  const r = await lerOQueNaoFechou(client, CASA);
  // Controles: sem o desconto, s-parcial entraria com 300 e s-baixado com 100
  // (o banco recusaria o fechamento); descontando os dois lados, s-parcial
  // ficaria em -200 e sumiria; sem o filtro de zero, s-baixado entraria com 0;
  // sem o recorte do grupo, s-aberto zeraria e sumiria.
  assert.deepEqual(
    r.acertos.map((a) => [a.settlement_id, a.valor]),
    [
      ["s-aberto", 40],
      ["s-parcial", 50],
      ["s-cambio", 31.99],
    ]
  );
});

// -----------------------------------------------------
// O cron: fecha no dia, uma vez
// -----------------------------------------------------
test("fecharOGrupo no dia: chama a funcao do banco com o periodo e as contas", async () => {
  const { client, chamadas } = dubleDaCasa();
  const r = await fecharOGrupo(client, { id: CASA, closing_day: 9 }, "2026-11-09");

  assert.equal(r.desfecho, "fechado");
  assert.deepEqual(r.periodo, { inicio: "2026-10-10", fim: "2026-11-09" });
  assert.equal(chamadas.length, 1);
  const { nome, args } = chamadas[0];
  assert.equal(nome, "registrar_fechamento_do_grupo");
  assert.equal(args.p_group_id, CASA);
  assert.equal(args.p_period_start, "2026-10-10");
  assert.equal(args.p_period_end, "2026-11-09");
  // R$ 500 de mercado da Lara, 50/30/20, e o Pix de 40 da Luciana ao Igor:
  //   Igor  0 - 40 - 250 = -290   Lara  500 - 150 = +350   Luciana 40 - 100 = -60
  assert.equal(args.p_fechamento.total, 500);
  assert.deepEqual(args.p_fechamento.contas, [
    { user_id: IGOR, tipo: "expense", valor: 290 },
    { user_id: LARA, tipo: "income", valor: 350 },
    { user_id: LUCIANA, tipo: "expense", valor: 60 },
  ]);
});

test("fecharOGrupo fora do dia nao chama o banco", async () => {
  const { client, chamadas } = dubleDaCasa();
  const r = await fecharOGrupo(client, { id: CASA, closing_day: 9 }, "2026-11-20");
  assert.equal(r.desfecho, "fora_do_dia");
  assert.equal(chamadas.length, 0);
});

test("fecharOGrupo: o periodo que outra execucao fechou primeiro volta como ja_fechado", async () => {
  const { client } = dubleDaCasa({ rpc: () => ({ data: null, error: null }) });
  const r = await fecharOGrupo(client, { id: CASA, closing_day: 9 }, "2026-11-09");
  assert.equal(r.desfecho, "ja_fechado");
});

test("fecharOGrupo: a recusa do banco sobe como erro, para o cron registrar", async () => {
  const { client } = dubleDaCasa({
    rpc: () => ({ data: null, error: { message: "Fechamento: as contas nao sao os saldos dos membros" } }),
  });
  await assert.rejects(
    fecharOGrupo(client, { id: CASA, closing_day: 9 }, "2026-11-09"),
    /as contas nao sao os saldos/
  );
});

// -----------------------------------------------------
// O participante sem conta na casa que fecha (092, RN026.7)
// -----------------------------------------------------
test("dobrarResponsaveis: o peso de quem nao tem conta entra no do responsavel", () => {
  const membros = [
    { user_id: IGOR, peso: 5000 },
    { user_id: LUCIANA, peso: 2000 },
  ];
  const semConta = [
    { chave: "sem-conta:m1", responsavel_user_id: IGOR, pessoa_id: "p-lara", peso: 3000 },
    // Responsavel que saiu do grupo: o peso nao vai para ninguem.
    { chave: "sem-conta:m2", responsavel_user_id: BEL, pessoa_id: "p-joao", peso: 1000 },
  ];
  assert.deepEqual(dobrarResponsaveis(membros, semConta), [
    { user_id: IGOR, peso: 8000 },
    { user_id: LUCIANA, peso: 2000 },
  ]);
});

test("partesDosSemConta: o exemplo da 092 -- R$ 2.000 em 50/30/20, a Lara sem conta deve R$ 600", () => {
  const partes = partesDosSemConta(
    2000,
    [
      { user_id: IGOR, peso: 5000 },
      { user_id: LUCIANA, peso: 2000 },
    ],
    [{ chave: "sem-conta:m1", responsavel_user_id: IGOR, pessoa_id: "p-lara", peso: 3000 }]
  );
  assert.deepEqual(partes, [{ pessoa_id: "p-lara", responsavel_user_id: IGOR, valor: 600 }]);

  // E o fechamento, dobrado, fecha em zero com so quem tem conta.
  const f = fecharPeriodo({
    despesas: [{ transaction_id: "t1", pagador_user_id: IGOR, valor: 2000, data: "2026-11-05" }],
    acertos: [],
    membros: [
      { user_id: IGOR, peso: 8000 },
      { user_id: LUCIANA, peso: 2000 },
    ],
    fim: "2026-11-09",
  });
  assert.deepEqual(f.contas, [
    { user_id: IGOR, tipo: "income", valor: 400 },
    { user_id: LUCIANA, tipo: "expense", valor: 400 },
  ]);
});

test("partesDosSemConta: sem pessoa, sem responsavel entre os membros ou sem total, nada", () => {
  const membros = [{ user_id: IGOR, peso: 1 }];
  assert.deepEqual(
    partesDosSemConta(100, membros, [{ chave: "s", responsavel_user_id: IGOR, pessoa_id: null, peso: 1 }]),
    []
  );
  assert.deepEqual(
    partesDosSemConta(100, membros, [{ chave: "s", responsavel_user_id: BEL, pessoa_id: "p", peso: 1 }]),
    []
  );
  assert.deepEqual(
    partesDosSemConta(0, membros, [{ chave: "s", responsavel_user_id: IGOR, pessoa_id: "p", peso: 1 }]),
    []
  );
});

test("fecharOGrupo com a Lara sem conta: o Igor responde por ela, e a parte dela vai para Pessoas", async () => {
  const pessoaLancamentos = [];
  const { client, chamadas } = dubleDaCasa({
    // A Lara com conta sai; entra a Lara sem conta, pela qual o Igor responde.
    laraSemConta: true,
    membrosExtras: [
      { id: "m-lara", group_id: CASA, user_id: null, joined_at: "2026-01-04", percentage: 30, status: "active",
        participa_da_divisao: true, responsavel_user_id: IGOR, pessoa_id: "p-lara" },
    ],
    pessoaLancamentos,
  });
  const r = await fecharOGrupo(client, { id: CASA, closing_day: 9 }, "2026-11-09");
  assert.equal(r.desfecho, "fechado");
  const membrosDaFoto = chamadas[0].args.p_fechamento.membros.map((m) => m.user_id);
  assert.ok(!membrosDaFoto.some((id) => String(id).startsWith("sem-conta:")),
    "quem nao tem conta nao vai para a foto do banco");
  const partes = pessoaLancamentos.filter((l) => l.group_closing_id === "novo-fechamento");
  assert.equal(partes.length, 1);
  assert.equal(partes[0].pessoa_id, "p-lara");
  assert.equal(partes[0].owner_id, IGOR);
  assert.equal(partes[0].tipo, "eu_paguei");
  assert.equal(partes[0].competencia, "2026-11-01");
  assert.equal(partes[0].descricao, "Parte em Casa (10/10 a 09/11)");
  assert.ok(partes[0].valor > 0);
});
