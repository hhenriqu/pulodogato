// Testes de lib/vinculo-da-prevista.ts -- a despesa contada duas vezes.
//
// O caso de producao (22/10/2026): Aluguel R$ 2.000, Condominio R$ 295 e IPTU
// R$ 185,41 do grupo Casa lancados a mao em 09/10, com as contas previstas
// vencendo em 10/10 e continuando `pending`. As fixtures abaixo sao esse caso.
//
// O QUE ESTE ARQUIVO PRENDE
// -------------------------
//   1. a regra da SUGESTAO (`previstaCorresponde`): valor +-1%, vencimento +-7
//      dias, mesma categoria ou descricao normalizada -- e cada borda;
//   2. a regra do VINCULO explicito (`problemaDoVinculo`): mesmo dono, mesma
//      direcao, sem outro vinculo, ate um mes do vencimento, e fatura/
//      transferencia fora;
//   3. a sugestao e SUBCONJUNTO do vinculo: nunca sugerir um par que o "Sim"
//      recusaria;
//   4. a ordem da sugestao e do seletor.

import test from "node:test";
import assert from "node:assert/strict";

const {
  JANELA_DO_VINCULO,
  apelidoParaAprender,
  apelidoReconhece,
  apelidosComONovo,
  apelidosLimpos,
  previstaParaBaixaAutomatica,
  previstasDasLinhas,
  previstasParaEscolher,
  direcaoDoLancamento,
  lancamentosParaEscolher,
  mensagemDoVinculo,
  previstaCorresponde,
  previstasCorrespondentes,
  problemaDoVinculo,
} = await import("../.tmp-vinculo-da-prevista/vinculo-da-prevista.js");

const HELIO = "2a1107d1-81fe-45d3-bd16-ed5dad884285";
const LAIS = "241dda5c-22c6-44f6-91e8-69d5e1fea3a2";
const MORADIA = "cat-moradia";

const aluguelPrevisto = {
  id: "7b2f5b47",
  user_id: HELIO,
  status: "pending",
  amount: "2000.00",
  due_date: "2026-10-10",
  direction: "expense",
  category_id: MORADIA,
  description: "Aluguel",
  notes: null,
};

const aluguelLancado = {
  id: "c1697eb6",
  user_id: HELIO,
  amount: "-2000.00",
  transaction_date: "2026-10-09",
  transaction_type: "expense",
  category_id: MORADIA,
  description: "Aluguel",
};

const semVinculo = { vinculadoA: null };

// ---------------------------------------------------------------------------
// 1. A regra da sugestao
// ---------------------------------------------------------------------------

test("o caso de producao: o aluguel lancado em 09/10 corresponde a prevista de 10/10", () => {
  assert.equal(previstaCorresponde(aluguelPrevisto, aluguelLancado), true);
});

test("valor dentro de 1% corresponde; fora, nao", () => {
  // 1% de 2000,00 = 20,00
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, amount: "-2020.00" }),
    true
  );
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, amount: "-1980.00" }),
    true
  );
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, amount: "-2020.01" }),
    false
  );
});

test("a tolerancia e em centavos: o IPTU de R$ 185,41 nao arredonda para cima", () => {
  const iptu = { ...aluguelPrevisto, id: "55250038", amount: "185.41", description: "IPTU" };
  const lancado = { ...aluguelLancado, id: "61c58297", amount: "-185.41", description: "IPTU" };
  assert.equal(previstaCorresponde(iptu, lancado), true);
  // 1% de 185,41 = 1,85 (centavos inteiros); 187,27 passa do limite.
  assert.equal(previstaCorresponde(iptu, { ...lancado, amount: "-187.26" }), true);
  assert.equal(previstaCorresponde(iptu, { ...lancado, amount: "-187.27" }), false);
});

test("vencimento a 7 dias corresponde; a 8, nao", () => {
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, transaction_date: "2026-10-03" }),
    true
  );
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, transaction_date: "2026-10-17" }),
    true
  );
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, transaction_date: "2026-10-02" }),
    false
  );
});

test("mesma categoria com descricao diferente corresponde", () => {
  assert.equal(
    previstaCorresponde(aluguelPrevisto, { ...aluguelLancado, description: "Pix imobiliaria" }),
    true
  );
});

test("descricao normalizada igual com categoria diferente corresponde", () => {
  assert.equal(
    previstaCorresponde(aluguelPrevisto, {
      ...aluguelLancado,
      category_id: "outra",
      description: "  ALUGUEL ",
    }),
    true
  );
});

test("so valor e data NAO bastam: o mercado de R$ 295 nao e o condominio", () => {
  const condominio = {
    ...aluguelPrevisto,
    id: "b68b44a3",
    amount: "295.00",
    description: "Condominio",
  };
  const mercado = {
    ...aluguelLancado,
    id: "m1",
    amount: "-295.00",
    category_id: "cat-mercado",
    description: "Supermercado",
  };
  // A 4 dias do vencimento: valor igual sozinho nao basta.
  assert.equal(
    previstaCorresponde(condominio, { ...mercado, transaction_date: "2026-10-06" }),
    false
  );
});

test("valor igual ao centavo a ate 1 dia do vencimento corresponde (Helio, 17/12)", () => {
  const condominio = { ...aluguelPrevisto, id: "b68b44a3", amount: "295.00", description: "Condominio" };
  const pix = { ...aluguelLancado, id: "m1", amount: "-295.00", category_id: "outra", description: "Pix Fulano" };
  assert.equal(previstaCorresponde(condominio, { ...pix, transaction_date: "2026-10-10" }), true);
  assert.equal(previstaCorresponde(condominio, { ...pix, transaction_date: "2026-10-11" }), true);
  assert.equal(previstaCorresponde(condominio, { ...pix, transaction_date: "2026-10-12" }), false);
  // um centavo de diferenca ja nao e "o mesmo valor"
  assert.equal(
    previstaCorresponde(condominio, { ...pix, transaction_date: "2026-10-10", amount: "-295.01" }),
    false
  );
});

test("prevista sem categoria e sem descricao nao casa por vazio", () => {
  // A 4 dias do vencimento, para a regra do valor exato (ate 1 dia) nao entrar.
  const vazia = { ...aluguelPrevisto, category_id: null, description: "" };
  assert.equal(
    previstaCorresponde(vazia, {
      ...aluguelLancado,
      category_id: null,
      description: "",
      transaction_date: "2026-10-06",
    }),
    false
  );
});

// ---------------------------------------------------------------------------
// 2. A regra do vinculo explicito
// ---------------------------------------------------------------------------

test("o vinculo do caso de producao e aceito", () => {
  assert.equal(
    problemaDoVinculo({ prevista: aluguelPrevisto, lancamento: aluguelLancado, ...semVinculo }),
    null
  );
});

test("lancamento de OUTRO membro do grupo e recusado", () => {
  assert.equal(
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: { ...aluguelLancado, user_id: LAIS },
      ...semVinculo,
    }),
    "lancamento_de_outro"
  );
});

test("prevista que nao esta pendente e recusada", () => {
  for (const status of ["paid", "skipped", "cancelled"]) {
    assert.equal(
      problemaDoVinculo({
        prevista: { ...aluguelPrevisto, status },
        lancamento: aluguelLancado,
        ...semVinculo,
      }),
      "prevista_nao_pendente",
      status
    );
  }
});

test("direcao diferente e recusada: receita nao quita conta a pagar", () => {
  assert.equal(
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: { ...aluguelLancado, amount: "2000.00", transaction_type: "income" },
      ...semVinculo,
    }),
    "direcao_diferente"
  );
});

test("lancamento ja vinculado a OUTRA prevista e recusado; a mesma, nao", () => {
  assert.equal(
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: aluguelLancado,
      vinculadoA: "outra-prevista",
    }),
    "ja_vinculado"
  );
  // A prevista ja paga cai antes, em `prevista_nao_pendente`. Aqui so importa
  // que o proprio id nao conta como "outra".
  assert.equal(
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: aluguelLancado,
      vinculadoA: aluguelPrevisto.id,
    }),
    null
  );
});

test("a janela do vinculo explicito e de um mes para cada lado", () => {
  assert.equal(JANELA_DO_VINCULO, 31);
  const em = (data) =>
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: { ...aluguelLancado, transaction_date: data },
      ...semVinculo,
    });
  assert.equal(em("2026-09-09"), null); // 31 dias antes
  assert.equal(em("2026-11-10"), null); // 31 dias depois
  assert.equal(em("2026-09-08"), "fora_da_janela");
  assert.equal(em("2026-11-11"), "fora_da_janela");
});

test("fatura de cartao, parcela do MyBank e transferencia prevista ficam fora", () => {
  const casos = [
    { ...aluguelPrevisto, notes: "fatura:2026-10-01:0b8e7c1e-0000-0000-0000-000000000001" },
    { ...aluguelPrevisto, notes: "mybank:0b8e7c1e-0000-0000-0000-000000000002" },
    { ...aluguelPrevisto, direction: "transfer" },
  ];
  for (const prevista of casos) {
    assert.equal(
      problemaDoVinculo({ prevista, lancamento: aluguelLancado, ...semVinculo }),
      "prevista_de_transferencia",
      prevista.notes ?? prevista.direction
    );
  }
});

test("lancamento de transferencia nao quita prevista", () => {
  assert.equal(
    problemaDoVinculo({
      prevista: aluguelPrevisto,
      lancamento: { ...aluguelLancado, transaction_type: "transfer" },
      ...semVinculo,
    }),
    "lancamento_de_transferencia"
  );
});

test("a direcao do lancamento sem transaction_type sai do sinal", () => {
  assert.equal(direcaoDoLancamento({ amount: "-10", transaction_type: null }), "expense");
  assert.equal(direcaoDoLancamento({ amount: "10", transaction_type: null }), "income");
  // O tipo gravado manda sobre o sinal.
  assert.equal(direcaoDoLancamento({ amount: "10", transaction_type: "expense" }), "expense");
});

test("todo problema tem mensagem", () => {
  for (const p of [
    "prevista_nao_pendente",
    "prevista_de_transferencia",
    "lancamento_de_outro",
    "lancamento_de_transferencia",
    "direcao_diferente",
    "ja_vinculado",
    "fora_da_janela",
  ]) {
    assert.ok(mensagemDoVinculo(p).length > 10, p);
  }
});

// ---------------------------------------------------------------------------
// 3. A sugestao e subconjunto do vinculo
// ---------------------------------------------------------------------------

test("nada que a sugestao reconhece e recusado pelo vinculo", () => {
  const variacoes = [];
  for (const user_id of [HELIO, LAIS]) {
    for (const transaction_type of ["expense", "income", "transfer", null]) {
      for (const transaction_date of ["2026-10-01", "2026-10-09", "2026-10-17", "2026-11-30"]) {
        for (const amount of ["-2000.00", "2000.00", "-2010.00", "-2500.00"]) {
          variacoes.push({ ...aluguelLancado, user_id, transaction_type, transaction_date, amount });
        }
      }
    }
  }
  const previstas = [
    aluguelPrevisto,
    { ...aluguelPrevisto, status: "paid" },
    { ...aluguelPrevisto, direction: "income" },
    { ...aluguelPrevisto, notes: "mybank:abc" },
  ];
  let sugeridos = 0;
  for (const prevista of previstas) {
    for (const lancamento of variacoes) {
      if (previstaCorresponde(prevista, lancamento)) {
        sugeridos += 1;
        assert.equal(
          problemaDoVinculo({ prevista, lancamento, vinculadoA: null }),
          null,
          JSON.stringify({ prevista, lancamento })
        );
      }
    }
  }
  // Controle positivo: a varredura sugeriu alguma coisa, entao a assercao de
  // dentro do laco rodou.
  assert.ok(sugeridos > 0);
});

// ---------------------------------------------------------------------------
// 4. A ordem
// ---------------------------------------------------------------------------

test("as tres previstas de outubro, para um lancamento so, voltam so a dele", () => {
  const previstas = [
    aluguelPrevisto,
    { ...aluguelPrevisto, id: "b68b44a3", amount: "295.00", description: "Condominio", category_id: "cat-condominio" },
    { ...aluguelPrevisto, id: "55250038", amount: "185.41", description: "IPTU", category_id: "cat-iptu" },
  ];
  const condominio = {
    ...aluguelLancado,
    id: "6ea5f19e",
    amount: "-295.00",
    description: "Condominio",
    category_id: "cat-condominio",
  };
  assert.deepEqual(
    previstasCorrespondentes(previstas, condominio).map((p) => p.id),
    ["b68b44a3"]
  );
});

test("duas previstas parecidas: a de vencimento mais perto vem primeiro", () => {
  const setembro = { ...aluguelPrevisto, id: "set", due_date: "2026-10-03" };
  const outubro = { ...aluguelPrevisto, id: "out", due_date: "2026-10-10" };
  assert.deepEqual(
    previstasCorrespondentes([setembro, outubro], aluguelLancado).map((p) => p.id),
    ["out", "set"]
  );
});

test("o seletor da agenda: sugeridos primeiro, recusados fora, ja vinculados fora", () => {
  const lancamentos = [
    { ...aluguelLancado, id: "longe", transaction_date: "2026-10-30", description: "Outra coisa", category_id: "x" },
    aluguelLancado,
    { ...aluguelLancado, id: "receita", amount: "2000.00", transaction_type: "income" },
    { ...aluguelLancado, id: "ja-usado" },
  ];
  const lista = lancamentosParaEscolher(aluguelPrevisto, lancamentos, new Set(["ja-usado"]));
  assert.deepEqual(
    lista.map((l) => [l.id, l.sugerido]),
    [
      ["c1697eb6", true],
      ["longe", false],
    ]
  );
});

// ---------------------------------------------------------------------------
// 5. Os apelidos da conta fixa (090) -- o caso de 10/12/2026
// ---------------------------------------------------------------------------
// O Mercado Pago trouxe "Associacao de Proprietarios" R$ 325, "Pref. Braganca
// Paulista" R$ 183,22 e "Pix Tiago Donizete de Moraes" R$ 2.000, com categoria
// Moradia/Familia, para o condominio (R$ 295), o IPTU (R$ 185,41) e o aluguel.

const FAMILIA = "cat-familia";
const dezembro = (p) => ({ ...p, due_date: "2026-12-10" });
const aluguelDez = dezembro({ ...aluguelPrevisto, id: "alu-12" });
const condominioDez = dezembro({ ...aluguelPrevisto, id: "con-12", amount: "295.00", description: "Condomínio" });
const iptuDez = dezembro({ ...aluguelPrevisto, id: "ipt-12", amount: "185.41", description: "IPTU", category_id: "cat-impostos" });

const pixTiago = {
  id: "pix", user_id: HELIO, amount: "-2000.00", transaction_date: "2026-12-10",
  transaction_type: "expense", category_id: FAMILIA, description: "Pix Tiago Donizete de Moraes",
};
const associacao = {
  ...pixTiago, id: "assoc", amount: "-325.00", category_id: "cat-outros", description: "Associação de Proprietários",
};
const prefeitura = {
  ...pixTiago, id: "pref", amount: "-183.22", category_id: "cat-outros", description: "Pref. Bragança Paulista",
};

test("sem apelido, o condominio de R$ 325 e o IPTU de R$ 183,22 nao sao reconhecidos", () => {
  assert.equal(previstaCorresponde(condominioDez, associacao), false);
  assert.equal(previstaCorresponde(iptuDez, prefeitura), false);
});

test("com apelido, os tres sao reconhecidos, mesmo com o valor diferente", () => {
  assert.equal(
    previstaCorresponde({ ...condominioDez, apelidos: ["Associação de Proprietários"] }, associacao),
    true
  );
  assert.equal(
    previstaCorresponde({ ...iptuDez, apelidos: ["Pref. Bragança Paulista"] }, prefeitura),
    true
  );
  assert.equal(
    previstaCorresponde({ ...aluguelDez, category_id: MORADIA, apelidos: ["Tiago Donizete"] }, pixTiago),
    true
  );
});

test("o apelido reconhece por palavras inteiras, sem acento e sem caixa", () => {
  assert.equal(apelidoReconhece(["Tiago Donizete"], "PIX ENVIADO TIAGO DONIZETE DE MORAES"), true);
  assert.equal(apelidoReconhece(["Pref Braganca Paulista"], "Pref. Bragança Paulista"), true);
  assert.equal(apelidoReconhece(["Tiago"], "Santiago Imoveis"), false);
  // curto demais nao reconhece nada
  assert.equal(apelidoReconhece(["pix"], "pix qualquer coisa"), false);
  assert.equal(apelidoReconhece([], "Pix Tiago"), false);
  assert.equal(apelidoReconhece(null, "Pix Tiago"), false);
});

test("o apelido abre a tolerancia de valor para 25%, nao mais", () => {
  const condominio = { ...condominioDez, apelidos: ["Associação de Proprietários"] };
  // 25% de 295,00 = 73,75
  assert.equal(previstaCorresponde(condominio, { ...associacao, amount: "-368.75" }), true);
  assert.equal(previstaCorresponde(condominio, { ...associacao, amount: "-368.76" }), false);
});

test("o apelido nao vence a direcao nem a janela", () => {
  const condominio = { ...condominioDez, apelidos: ["Associação de Proprietários"] };
  assert.equal(
    previstaCorresponde(condominio, { ...associacao, amount: "325.00", transaction_type: "income" }),
    false
  );
  assert.equal(
    previstaCorresponde(condominio, { ...associacao, transaction_date: "2026-12-18" }),
    false
  );
});

test("a fusao aprende o nome do banco, e so quando ele e novo", () => {
  assert.equal(apelidoParaAprender(aluguelDez, "Pix Tiago Donizete de Moraes"), "Pix Tiago Donizete de Moraes");
  // ja e o nome da prevista
  assert.equal(apelidoParaAprender(aluguelDez, " ALUGUEL "), null);
  // ja reconhecido por um apelido
  assert.equal(
    apelidoParaAprender({ ...aluguelDez, apelidos: ["Tiago Donizete"] }, "Pix Tiago Donizete de Moraes"),
    null
  );
  // curto demais
  assert.equal(apelidoParaAprender(aluguelDez, "Pix"), null);
});

test("a lista de apelidos nao repete chave e guarda no maximo 20", () => {
  assert.deepEqual(apelidosComONovo(["Tiago Donizete"], "Associação"), ["Tiago Donizete", "Associação"]);
  assert.equal(apelidosComONovo(["Associacao"], "ASSOCIAÇÃO"), null);
  const vinte = Array.from({ length: 20 }, (_, i) => `Nome numero ${String.fromCharCode(97 + i)}x`);
  const nova = apelidosComONovo(vinte, "Mais um nome");
  assert.equal(nova.length, 20);
  assert.equal(nova[19], "Mais um nome");
  assert.equal(nova[0], vinte[1]);
});

test("apelidosLimpos apara, tira vazio, curto, repetido e o que nao e texto", () => {
  assert.deepEqual(
    apelidosLimpos(["  Pix  Tiago ", "", "pix", "PIX TIAGO", 42, "Associação"]),
    ["Pix Tiago", "Associação"]
  );
});

test("o seletor da linha do lancamento traz as previstas aceitas, reconhecidas primeiro", () => {
  const condominio = { ...condominioDez, apelidos: ["Associação de Proprietários"] };
  const outraConta = { ...condominioDez, id: "luz", description: "Luz", category_id: "cat-luz", due_date: "2026-12-05" };
  const deOutro = { ...condominioDez, id: "lais", user_id: LAIS };
  const lista = previstasParaEscolher(associacao, [outraConta, condominio, deOutro]);
  assert.deepEqual(lista.map((p) => p.id), ["con-12", "luz"]);
  assert.equal(lista[0].sugerido, true);
  assert.equal(lista[1].sugerido, false);
});

test("no extrato, cada linha ganha no maximo uma prevista e cada prevista uma linha", () => {
  const condominio = { ...condominioDez, apelidos: ["Associação de Proprietários"] };
  const aluguel = { ...aluguelDez, apelidos: ["Tiago Donizete"] };
  const iptu = { ...iptuDez, apelidos: ["Pref. Bragança Paulista"] };
  const porLinha = previstasDasLinhas([pixTiago, associacao, prefeitura], [aluguel, condominio, iptu]);
  assert.equal(porLinha.get("pix").id, "alu-12");
  assert.equal(porLinha.get("assoc").id, "con-12");
  assert.equal(porLinha.get("pref").id, "ipt-12");

  // Dois Pix de R$ 2.000 no mesmo dia: so um leva o aluguel, e o reconhecido
  // pelo nome ganha do que so tem o mesmo valor.
  const outroPix = { ...pixTiago, id: "pix2", description: "Pix Fulano", category_id: "cat-x" };
  const dois = previstasDasLinhas([outroPix, pixTiago], [aluguel]);
  assert.equal(dois.get("pix").id, "alu-12");
  assert.equal(dois.has("pix2"), false);
});

test("o conector so baixa sozinho a prevista unica e reconhecida pelo nome", () => {
  const aluguel = { ...aluguelDez, apelidos: ["Tiago Donizete"] };
  assert.equal(previstaParaBaixaAutomatica([aluguel], pixTiago).id, "alu-12");
  // sem apelido: so o valor e a data batem -- vira pergunta, nao baixa
  assert.equal(previstaParaBaixaAutomatica([aluguelDez], pixTiago), null);
  // mesma descricao tambem e prova de nome
  assert.equal(
    previstaParaBaixaAutomatica([aluguelDez], { ...pixTiago, description: "Aluguel" }).id,
    "alu-12"
  );
  // duas previstas reconhecidas: pergunta
  const outra = { ...aluguel, id: "alu-12b" };
  assert.equal(previstaParaBaixaAutomatica([aluguel, outra], pixTiago), null);
});
