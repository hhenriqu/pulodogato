// POST /api/pessoas/[id]/lancamentos
//
// Um lancamento a mao no razao com a pessoa (091, RN026.3), sem dinheiro na
// minha conta:
//   * { tipo: "ela_pagou", valor, data, descricao } -- "a Lais pagou o mercado,
//     R$ 150 sao meus": eu devo a ela, e abate do que ela me deve;
//   * { tipo: "eu_paguei", valor, data, descricao } -- o que ela me deve e nao
//     esta num lancamento meu (o ingresso que paguei em dinheiro).
// O dinheiro que passa de verdade entre nos e o acerto (`/acerto`), e a parte
// de uma despesa minha nasce no formulario de lancamento.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  UUID,
  respostaSemMigration,
  semAsTabelasDePessoas,
} from "@/lib/services/pessoas-na-rota";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }
    if (!UUID.test(params.id)) {
      return NextResponse.json({ error: "Pessoa não encontrada" }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const tipo = body.tipo;
    if (tipo !== "ela_pagou" && tipo !== "eu_paguei") {
      return NextResponse.json({ error: "Diga quem pagou." }, { status: 400 });
    }
    const valor = Math.round(Number(body.valor) * 100) / 100;
    if (!(valor > 0)) {
      return NextResponse.json({ error: "O valor tem que ser maior que zero." }, { status: 400 });
    }
    const data = String(body.data ?? "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
      return NextResponse.json({ error: "Data inválida." }, { status: 400 });
    }
    const descricao = typeof body.descricao === "string" ? body.descricao.trim().slice(0, 200) : "";
    if (!descricao) {
      return NextResponse.json({ error: "Diga o que foi." }, { status: 400 });
    }

    const { data: linha, error } = await supabase
      .from("pessoa_lancamentos")
      .insert({
        owner_id: user.id,
        pessoa_id: params.id,
        tipo,
        competencia: `${data.slice(0, 7)}-01`,
        data,
        descricao,
        valor,
      })
      .select("id, pessoa_id, tipo, competencia, data, descricao, valor, percentual, transaction_id")
      .single();

    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      if (error.code === "42501") {
        return NextResponse.json({ error: "Pessoa não encontrada" }, { status: 404 });
      }
      throw error;
    }

    return NextResponse.json({ lancamento: linha }, { status: 201 });
  } catch (error) {
    console.error("Erro ao lançar com a pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
