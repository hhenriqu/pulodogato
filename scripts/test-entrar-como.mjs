#!/usr/bin/env node
// =====================================================
// PULODOGATO - quem o admin pode assumir no "Entrar como"
// =====================================================
// O plano "admin" vale para o app inteiro. O que impede o admin de entrar na
// conta de qualquer usuario e `possoAssumir`: so membro ATIVO, com conta, de
// um grupo onde o admin tambem esta ATIVO. Este teste fixa esse recorte.

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  pessoasQuePossoAssumir,
  possoAssumir,
  lerEntrouComo,
  escreverEntrouComo,
} from "../.tmp-entrar-como/entrar-como.js";

const IGOR = "h";
const membros = [
  { group_id: "casa", user_id: IGOR, status: "active", nome: "Igor", grupo: "Casa" },
  { group_id: "casa", user_id: "lara", status: "active", nome: "Lara", grupo: "Casa" },
  { group_id: "casa", user_id: "luciana", status: "active", nome: "Luciana", grupo: "Casa" },
  { group_id: "casa", user_id: null, status: "active", nome: null, grupo: "Casa" },
  { group_id: "casa", user_id: "saiu", status: "removed", nome: "Saiu", grupo: "Casa" },
  // Grupo de onde o Igor saiu: quem esta la nao entra na lista por ele.
  { group_id: "antigo", user_id: IGOR, status: "removed", nome: "Igor", grupo: "Antigo" },
  { group_id: "antigo", user_id: "ex", status: "active", nome: "Ex", grupo: "Antigo" },
  // Grupo do qual o Igor nunca fez parte.
  { group_id: "outro", user_id: "estranho", status: "active", nome: "Estranho", grupo: "Outro" },
  // A Lara tambem em outro grupo com o Igor: aparece uma vez, com os dois.
  { group_id: "viagem", user_id: IGOR, status: "active", nome: "Igor", grupo: "Viagem" },
  { group_id: "viagem", user_id: "lara", status: "active", nome: "Lara", grupo: "Viagem" },
];

test("lista so os membros ativos, com conta, dos grupos ativos do admin", () => {
  const lista = pessoasQuePossoAssumir(IGOR, membros);
  assert.deepEqual(
    lista.map((p) => p.user_id),
    ["lara", "luciana"]
  );
  assert.deepEqual(lista[0].grupos, ["Casa", "Viagem"]);
});

test("o admin nunca assume a si mesmo", () => {
  assert.equal(possoAssumir(IGOR, IGOR, membros), false);
});

test("membro de grupo em comum pode", () => {
  assert.equal(possoAssumir(IGOR, "luciana", membros), true);
});

test("quem saiu do grupo, grupo de onde o admin saiu e grupo alheio nao podem", () => {
  assert.equal(possoAssumir(IGOR, "saiu", membros), false);
  assert.equal(possoAssumir(IGOR, "ex", membros), false);
  assert.equal(possoAssumir(IGOR, "estranho", membros), false);
  assert.equal(possoAssumir(IGOR, "", membros), false);
});

test("admin sem grupo nao assume ninguem", () => {
  assert.deepEqual(pessoasQuePossoAssumir("ninguem", membros), []);
});

test("o cookie do aviso vai e volta, e estragado vira null", () => {
  assert.deepEqual(lerEntrouComo(escreverEntrouComo("Luciana")), { nome: "Luciana" });
  // Como chega no navegador: o Next codifica uma vez ao gravar.
  const gravado = encodeURIComponent(escreverEntrouComo("Lara Souza"));
  assert.deepEqual(lerEntrouComo(gravado), { nome: "Lara Souza" });
  // O valor real visto em producao com a primeira versao (codificado duas vezes).
  assert.deepEqual(
    lerEntrouComo("%257B%2522nome%2522%253A%2522Lara%2520Souza%2522%257D"),
    { nome: "Lara Souza" }
  );
  assert.equal(lerEntrouComo("%E0%A4%A"), null);
  assert.equal(lerEntrouComo("%7Bquebrado"), null);
  assert.equal(lerEntrouComo(undefined), null);
  assert.equal(lerEntrouComo(escreverEntrouComo("  ")), null);
});
