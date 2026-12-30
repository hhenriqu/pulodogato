// GET  /api/pessoas  -- a minha lista, com o saldo em aberto de cada pessoa
// POST /api/pessoas  -- { nome, usuario_id? }: cadastra uma pessoa
//
// A pessoa e so um nome (091, RN026). O vinculo com uma conta do app e
// opcional; o banco aceita so quem ja e conexao aceita ou divide um grupo ativo
// comigo (PDG91).

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { nomeDaPessoa, saldoDe, type LancamentoDaPessoa } from "@/lib/pessoas";
import {
  UUID,
  respostaSemMigration,
  semAsTabelasDePessoas,
} from "@/lib/services/pessoas-na-rota";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const { data: pessoas, error } = await supabase
      .from("pessoas")
      .select("id, nome, usuario_id, ativa, created_at")
      .eq("owner_id", user.id)
      .order("nome");
    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      throw error;
    }

    const { data: lancamentos, error: erroDoRazao } = await supabase
      .from("pessoa_lancamentos")
      .select("pessoa_id, tipo, valor")
      .eq("owner_id", user.id);
    if (erroDoRazao) throw erroDoRazao;

    const porPessoa = new Map<string, Pick<LancamentoDaPessoa, "tipo" | "valor">[]>();
    for (const l of lancamentos ?? []) {
      const lista = porPessoa.get(l.pessoa_id) ?? [];
      lista.push(l as Pick<LancamentoDaPessoa, "tipo" | "valor">);
      porPessoa.set(l.pessoa_id, lista);
    }

    // O nome de quem esta vinculado, para a lista dizer "vinculada a ...".
    const vinculados = (pessoas ?? []).map((p) => p.usuario_id).filter(Boolean) as string[];
    const nomes = new Map<string, string>();
    if (vinculados.length > 0) {
      const { data: perfis } = await supabase
        .from("profiles")
        .select("id, full_name, nickname")
        .in("id", vinculados);
      for (const perfil of perfis ?? []) {
        nomes.set(perfil.id, perfil.full_name || perfil.nickname || "");
      }
    }

    return NextResponse.json({
      pessoas: (pessoas ?? []).map((p) => ({
        ...p,
        nome_da_conta: p.usuario_id ? nomes.get(p.usuario_id) || null : null,
        saldo: saldoDe(porPessoa.get(p.id) ?? []),
      })),
    });
  } catch (error) {
    console.error("Erro ao listar pessoas:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const nome = nomeDaPessoa(body.nome);
    if ("erro" in nome) return NextResponse.json({ error: nome.erro }, { status: 400 });

    const usuarioId = body.usuario_id ? String(body.usuario_id) : null;
    if (usuarioId && !UUID.test(usuarioId)) {
      return NextResponse.json({ error: "Conta inválida" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("pessoas")
      .insert({ owner_id: user.id, nome: nome.nome, usuario_id: usuarioId })
      .select("id, nome, usuario_id, ativa, created_at")
      .single();

    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "Já existe uma pessoa com esse nome (ou essa conta) na sua lista." },
          { status: 409 }
        );
      }
      if (error.code === "PDG91") {
        return NextResponse.json(
          { error: "Só dá para vincular quem já é sua conexão ou divide um grupo com você." },
          { status: 400 }
        );
      }
      throw error;
    }

    return NextResponse.json({ pessoa: { ...data, saldo: 0 } }, { status: 201 });
  } catch (error) {
    console.error("Erro ao cadastrar pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
