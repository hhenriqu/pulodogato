// =====================================================
// PULODOGATO - quem me paga a conta "A receber do grupo" (07/11/2026)
// =====================================================
// O caso de producao: o fechamento de 01/11 do grupo Casa deixou a Lara com
// "A receber do grupo" de R$ 71,68, a Luciana devendo R$ 123,59 e o Igor a
// receber R$ 51,91. A aba Receitas da Lara nao dizia de quem vinha o Pix nem
// tinha onde confirmar que ele chegou. `recebimentosDoMembro` e o espelho de
// `transferenciasDoMembro`: os pares do acerto em que EU recebo.
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

const { recebimentosDoMembro, transferenciasDoMembro, textoDoRecebimento } =
  await import("../.tmp-recebimentos-do-grupo/despesas-do-grupo.js");
const { paresDoAcerto } = await import(
  "../.tmp-recebimentos-do-grupo/acerto-do-fechamento.js"
);

const LARA = "22222222-2222-4222-8222-222222222222";
const LUCIANA = "33333333-3333-4333-8333-333333333333";
const IGOR = "11111111-1111-4111-8111-111111111111";

// As contas do fechamento em aberto, como `contas_em_aberto_do_grupo` devolve.
const conta = (user_id, tipo, valor) => ({
  closing_id: "f-2026-11-01",
  period_end: "2026-11-01",
  user_id,
  tipo,
  valor,
  quitado: 0,
  aberto: valor,
});
const CONTAS = [
  conta(LARA, "income", 71.68),
  conta(IGOR, "income", 51.91),
  conta(LUCIANA, "expense", 123.59),
];

const NOMES = new Map([
  [LUCIANA, "Luciana"],
  [IGOR, "Igor"],
]);

test("a Lara recebe R$ 71,68 da Luciana -- e so isso", () => {
  const pares = paresDoAcerto(CONTAS);
  const daLara = recebimentosDoMembro(pares, LARA, NOMES);
  assert.deepEqual(daLara, [
    { de_user_id: LUCIANA, para_user_id: LARA, nome: "Luciana", valor: 71.68 },
  ]);
  assert.equal(textoDoRecebimento(daLara[0]), "Luciana te paga R$ 71,68");
});

test("quem deve nao tem recebimento, e quem recebe nao tem transferencia", () => {
  const pares = paresDoAcerto(CONTAS);
  assert.deepEqual(recebimentosDoMembro(pares, LUCIANA, NOMES), []);
  assert.deepEqual(transferenciasDoMembro(pares, LARA, NOMES), []);
});

test("os recebimentos somam a conta a receber de cada credor", () => {
  const pares = paresDoAcerto(CONTAS);
  const soma = (id) =>
    recebimentosDoMembro(pares, id, NOMES).reduce((s, r) => s + Math.round(r.valor * 100), 0) / 100;
  assert.equal(soma(LARA), 71.68);
  assert.equal(soma(IGOR), 51.91);
});

test("sem nome legivel, a frase nao fica sem sujeito", () => {
  const pares = paresDoAcerto(CONTAS);
  const [r] = recebimentosDoMembro(pares, LARA, new Map());
  assert.equal(r.nome, null);
  assert.match(textoDoRecebimento(r), /^Outro membro do grupo te paga/);
});
