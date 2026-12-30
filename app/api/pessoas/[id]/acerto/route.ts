// POST /api/pessoas/[id]/acerto
// { sentido: "recebi" | "paguei", valor, data, mes: "AAAA-MM", conta_id, descricao? }
//
// "Lara me pagou R$ 500": a receita entra na minha conta e abate o saldo do mes
// escolhido (091, RN026.4). Ver lib/services/acerto-com-pessoa.ts.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { registrarAcertoComPessoa } from "@/lib/services/acerto-com-pessoa";
import { UUID } from "@/lib/services/pessoas-na-rota";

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
    const resultado = await registrarAcertoComPessoa(supabase, user.id, {
      pessoaId: params.id,
      sentido: body.sentido,
      valor: Number(body.valor),
      data: String(body.data ?? ""),
      mes: String(body.mes ?? ""),
      contaId: body.conta_id ? String(body.conta_id) : null,
      descricao: typeof body.descricao === "string" ? body.descricao : null,
    });

    if (!resultado.ok) {
      return NextResponse.json({ error: resultado.erro }, { status: resultado.status });
    }
    return NextResponse.json(
      { transaction: resultado.transacao, lancamento_id: resultado.lancamentoId },
      { status: 201 }
    );
  } catch (error) {
    console.error("Erro no acerto com a pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
