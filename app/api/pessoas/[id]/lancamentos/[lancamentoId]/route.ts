// DELETE /api/pessoas/[id]/lancamentos/[lancamentoId]
//
// Tira um lancamento do razao com a pessoa (091). O acerto leva junto o
// dinheiro que ele lancou na minha conta -- apagar so a linha deixaria a
// receita "Lara me pagou" sem abater saldo nenhum. A parte de uma despesa sai
// so do razao: a despesa continua minha, inteira.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  UUID,
  respostaSemMigration,
  semAsTabelasDePessoas,
} from "@/lib/services/pessoas-na-rota";

export const dynamic = "force-dynamic";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: { id: string; lancamentoId: string } }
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
    if (!UUID.test(params.id) || !UUID.test(params.lancamentoId)) {
      return NextResponse.json({ error: "Lançamento não encontrado" }, { status: 404 });
    }

    const { data: linha, error } = await supabase
      .from("pessoa_lancamentos")
      .select("id, tipo, transaction_id")
      .eq("id", params.lancamentoId)
      .eq("pessoa_id", params.id)
      .eq("owner_id", user.id)
      .maybeSingle();
    if (error) {
      if (semAsTabelasDePessoas(error)) return respostaSemMigration();
      throw error;
    }
    if (!linha) {
      return NextResponse.json({ error: "Lançamento não encontrado" }, { status: 404 });
    }

    const ehAcerto = linha.tipo === "recebi" || linha.tipo === "paguei";
    const { error: erroAoApagar } =
      ehAcerto && linha.transaction_id
        ? await supabase
            .from("financial_transactions")
            .delete()
            .eq("id", linha.transaction_id)
            .eq("user_id", user.id)
        : await supabase.from("pessoa_lancamentos").delete().eq("id", linha.id);
    if (erroAoApagar) throw erroAoApagar;

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro ao apagar o lançamento da pessoa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
