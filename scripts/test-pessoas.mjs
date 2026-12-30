#!/usr/bin/env node
// =====================================================
// PULODOGATO - pessoas fora do app (091, RN026), a parte pura
// =====================================================
// A regra de banco (a parte segue a despesa, a conta do mes, a trava e a RLS)
// esta em database/tests/091_pessoas_e_a_conta_do_mes_test.sql. Aqui: o saldo
// que a tela mostra -- que tem que bater com a conta do mes que o banco gera --,
// os meses, o mes do acerto, as partes do formulario e o nome.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  fraseDoSaldo,
  mesMaisAntigoEmAberto,
  mesesDaPessoa,
  mudancasDasPartes,
  nomeDaPessoa,
  parteIgual,
  problemaDasPartes,
  saldoDe,
  saldoEmAberto,
} from "../.tmp-pessoas/pessoas.js";

const l = (id, tipo, competencia, data, valor) => ({
  id,
  pessoa_id: "lara",
  tipo,
  competencia,
  data,
  descricao: id,
  valor,
});

test("o saldo e o mesmo da conta do mes do banco (091 teste, passos 1 a 4)", () => {
  const dezembro = [
    l("aluguel", "eu_paguei", "2026-12-01", "2026-12-10", "1000.00"),
    l("mercado", "ela_pagou", "2026-12-01", "2026-12-12", "150.00"),
  ];
  assert.equal(saldoDe(dezembro), 850);
  assert.equal(saldoDe([...dezembro, l("pix", "recebi", "2026-12-01", "2026-12-20", 850)]), 0);
  assert.equal(saldoDe([l("farmacia", "ela_pagou", "2027-01-01", "2027-01-03", 100)]), -100);
  assert.equal(saldoDe([l("pix", "paguei", "2027-01-01", "2027-01-04", 100)]), 100);
});

test("o saldo soma em centavos, sem sobra de ponto flutuante", () => {
  const lista = [
    l("a", "eu_paguei", "2026-12-01", "2026-12-01", 0.1),
    l("b", "eu_paguei", "2026-12-01", "2026-12-01", 0.2),
  ];
  assert.equal(saldoDe(lista), 0.3);
});

test("os meses vem do mais recente, com os totais de cada tipo", () => {
  const meses = mesesDaPessoa([
    l("aluguel", "eu_paguei", "2026-12-01", "2026-12-10", 1000),
    l("farmacia", "ela_pagou", "2027-01-01", "2027-01-03", 100),
    l("mercado", "ela_pagou", "2026-12-01", "2026-12-12", 150),
    l("pix", "recebi", "2026-12-01", "2026-12-20", 500),
  ]);
  assert.deepEqual(
    meses.map((m) => [m.mes, m.paguei_por_ela, m.ela_pagou_por_mim, m.recebido, m.pago, m.saldo]),
    [
      ["2027-01", 0, 100, 0, 0, -100],
      ["2026-12", 1000, 150, 500, 0, 350],
    ]
  );
  assert.deepEqual(
    meses[1].lancamentos.map((x) => x.id),
    ["pix", "mercado", "aluguel"],
    "dentro do mes, o mais novo primeiro"
  );
  assert.equal(saldoEmAberto(meses), 250);
});

test("o acerto cai no mes mais antigo em aberto do lado certo", () => {
  const meses = [
    { mes: "2027-01", saldo: -100 },
    { mes: "2026-12", saldo: 350 },
    { mes: "2026-11", saldo: 0 },
    { mes: "2026-10", saldo: 20 },
  ];
  assert.equal(mesMaisAntigoEmAberto(meses, "recebi"), "2026-10");
  assert.equal(mesMaisAntigoEmAberto(meses, "paguei"), "2027-01");
  assert.equal(mesMaisAntigoEmAberto([{ mes: "2026-12", saldo: 0 }], "recebi"), null);
});

test("a frase diz quem deve a quem", () => {
  const f = (v) => `R$ ${v.toFixed(2)}`;
  assert.equal(fraseDoSaldo("Lara", 850, f), "Lara te deve R$ 850.00");
  assert.equal(fraseDoSaldo("Lara", -100, f), "Você deve R$ 100.00 a Lara");
  assert.equal(fraseDoSaldo("Lara", 0, f), "Tudo acertado");
});

test("as partes do formulario", () => {
  assert.equal(problemaDasPartes([{ pessoaId: "lara", percentual: 40 }]), null);
  assert.equal(
    problemaDasPartes([
      { pessoaId: "lara", percentual: 33.33 },
      { pessoaId: "luciana", percentual: 33.33 },
    ]),
    null
  );
  assert.match(problemaDasPartes([{ pessoaId: "", percentual: 40 }]), /Escolha a pessoa/);
  assert.match(
    problemaDasPartes([
      { pessoaId: "lara", percentual: 40 },
      { pessoaId: "lara", percentual: 10 },
    ]),
    /duas vezes/
  );
  assert.match(problemaDasPartes([{ pessoaId: "lara", percentual: 0 }]), /maior que 0%/);
  assert.match(
    problemaDasPartes([
      { pessoaId: "lara", percentual: 60 },
      { pessoaId: "luciana", percentual: 50 },
    ]),
    /passam de 100%/
  );
  // 100% e valido: a despesa e toda dela (paguei por ela).
  assert.equal(problemaDasPartes([{ pessoaId: "lara", percentual: 100 }]), null);
});

test("parte igual conta comigo na divisao", () => {
  assert.equal(parteIgual(1), 50);
  assert.equal(parteIgual(2), 33.33);
  assert.equal(parteIgual(0), 0);
});

test("o que muda no razao ao editar a despesa", () => {
  const gravadas = [
    { id: "p1", pessoa_id: "lara", percentual: "40.00" },
    { id: "p2", pessoa_id: "luciana", percentual: "30.00" },
  ];
  const m = mudancasDasPartes(gravadas, [
    { pessoaId: "lara", percentual: 40 },
    { pessoaId: "joao", percentual: 10 },
  ]);
  assert.deepEqual(m.inserir, [{ pessoaId: "joao", percentual: 10 }]);
  assert.deepEqual(m.atualizar, []);
  assert.deepEqual(m.apagar, ["p2"]);

  const m2 = mudancasDasPartes(gravadas, [
    { pessoaId: "lara", percentual: 50 },
    { pessoaId: "luciana", percentual: 30 },
  ]);
  assert.deepEqual(m2.atualizar, [{ id: "p1", percentual: 50 }]);
  assert.deepEqual(m2.inserir, []);
  assert.deepEqual(m2.apagar, []);
});

test("o nome da pessoa", () => {
  assert.deepEqual(nomeDaPessoa("  Lara "), { nome: "Lara" });
  assert.ok("erro" in nomeDaPessoa("   "));
  assert.ok("erro" in nomeDaPessoa(null));
  assert.ok("erro" in nomeDaPessoa("x".repeat(81)));
});
