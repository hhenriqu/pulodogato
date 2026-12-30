// GET    /api/pessoas/[id]  -- a pessoa, os meses com o saldo e os lancamentos
// PATCH  /api/pessoas/[id]  -- { nome?, ativa?, usuario_id? }
// DELETE /api/pessoas/[id]  -- apaga a pessoa, o razao e as contas do mes
//
// (091, RN026.) Apagar leva o historico junto: a tela pede confirmacao e
// oferece "arquivar" (ativa = false), que tira a pessoa dos seletores e guarda
// tudo.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  mesesDaPessoa,
  nomeDaPessoa,
  saldoEmAberto,
  type LancamentoDaPessoa,
} from "@/lib/pessoas";
import {
  UUID,
  respostaSemMigration,
  semAsTabelasDePessoas,
} from "@/lib/services/pessoas-na-rota";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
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

    const { data: pessoa, error } = await supabase
      .from("pessoas")
      .select("id, nome, usuario_id, ativa, created_at")
      .eq("id", params.id)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      throw error;
    }
    if (!pessoa) {
      return NextResponse.json({ error: "Pessoa não encontrada" }, { status: 404 });
    }

    const { data: lancamentos, error: erroDoRazao } = await supabase
      .from("pessoa_lancamentos")
      .select("id, pessoa_id, tipo, competencia, data, descricao, valor, percentual, transaction_id")
      .eq("pessoa_id", params.id)
      .eq("owner_id", user.id);
    if (erroDoRazao) throw erroDoRazao;

    const meses = mesesDaPessoa((lancamentos ?? []) as LancamentoDaPessoa[]);

    let nomeDaConta: string | null = null;
    if (pessoa.usuario_id) {
      const { data: perfil } = await supabase
        .from("profiles")
        .select("full_name, nickname")
        .eq("id", pessoa.usuario_id)
        .maybeSingle();
      nomeDaConta = perfil?.full_name || perfil?.nickname || null;
    }

    // As conexoes aceitas: e com elas que a pessoa pode ser vinculada (o banco
    // tambem aceita quem divide grupo ativo, conferido la -- PDG91).
    const { data: pares } = await supabase
      .from("user_connections")
      .select(
        "requester_id, requested_id, requester:profiles!user_connections_requester_id_fkey(id, full_name, nickname), requested:profiles!user_connections_requested_id_fkey(id, full_name, nickname)"
      )
      .or(`requester_id.eq.${user.id},requested_id.eq.${user.id}`)
      .eq("status", "accepted");
    type Perfil = { id: string; full_name: string | null; nickname: string | null } | null;
    const conexoes = (pares ?? [])
      .map((par) => {
        const outro = (par.requester_id === user.id ? par.requested : par.requester) as unknown as Perfil;
        return outro ? { id: outro.id, nome: outro.full_name || outro.nickname || "Conexão" } : null;
      })
      .filter(Boolean);

    return NextResponse.json({
      conexoes,
      pessoa: { ...pessoa, nome_da_conta: nomeDaConta },
      meses,
      saldo: saldoEmAberto(meses),
    });
  } catch (error) {
    console.error("Erro ao ler a pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function PATCH(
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
    const mudancas: Record<string, unknown> = {};
    if ("nome" in body) {
      const nome = nomeDaPessoa(body.nome);
      if ("erro" in nome) return NextResponse.json({ error: nome.erro }, { status: 400 });
      mudancas.nome = nome.nome;
    }
    if ("ativa" in body) mudancas.ativa = body.ativa !== false;
    if ("usuario_id" in body) {
      const usuarioId = body.usuario_id ? String(body.usuario_id) : null;
      if (usuarioId && !UUID.test(usuarioId)) {
        return NextResponse.json({ error: "Conta inválida" }, { status: 400 });
      }
      mudancas.usuario_id = usuarioId;
    }
    if (Object.keys(mudancas).length === 0) {
      return NextResponse.json({ error: "Nada para mudar" }, { status: 400 });
    }

    const { data, error } = await supabase
      .from("pessoas")
      .update(mudancas)
      .eq("id", params.id)
      .eq("owner_id", user.id)
      .select("id, nome, usuario_id, ativa, created_at")
      .maybeSingle();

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
    if (!data) {
      return NextResponse.json({ error: "Pessoa não encontrada" }, { status: 404 });
    }

    return NextResponse.json({ pessoa: data });
  } catch (error) {
    console.error("Erro ao mudar a pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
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

    // Os lancamentos de acerto sao dinheiro que passou na minha conta: eles
    // ficam (o razao sai, o lancamento nao). Sem a pessoa eles so deixam de
    // abater saldo nenhum -- e nao ha mais saldo.
    const { error } = await supabase
      .from("pessoas")
      .delete()
      .eq("id", params.id)
      .eq("owner_id", user.id);
    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      throw error;
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro ao apagar a pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
