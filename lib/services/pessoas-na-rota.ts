/**
 * O que as rotas de Pessoas (091) repetem: o usuario da sessao e a frase de
 * quando a migration ainda nao foi colada.
 */

import { NextResponse } from "next/server";

/** 42P01 no Postgres; PGRST205 no PostgREST: a tabela `pessoas` nao existe. */
export function semAsTabelasDePessoas(erro: { code?: string; message?: string } | null): boolean {
  if (!erro) return false;
  return erro.code === "42P01" || erro.code === "PGRST205";
}

export function respostaSemMigration(): NextResponse {
  return NextResponse.json(
    {
      error:
        "Pessoas ainda não está ativo neste banco: falta colar a migration 091 no SQL Editor do Supabase.",
    },
    { status: 503 }
  );
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
