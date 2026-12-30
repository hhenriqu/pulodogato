"use client";

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ArrowRight, Plus, Target, Users } from "lucide-react";
import { rotuloDoResumo, type ResumoDeGrupos } from "@/lib/grupos";

/**
 * O RODAPE DISCRETO DO INICIO (reformulacao 12/2026): duas pilulas.
 *
 *  - Casa/Grupos: o liquido de /api/expense-groups/my-balance -- a MESMA
 *    rota que o cartao "Grupos" de Finanças Pessoais le. Dois numeros de
 *    "quanto eu devo aos grupos" vindos de rotas diferentes eram a divergencia
 *    apontada na auditoria; aqui so ha uma fonte.
 *  - Metas: quantas ativas e o progresso da primeira, ou o convite a criar.
 */
interface MetaDoRodape {
  id: string;
  title: string;
  progress_ratio: number | string;
}

export function RodapeDoPainel({
  metas,
  moeda,
}: {
  metas: readonly MetaDoRodape[];
  moeda: (v: number) => string;
}) {
  const [grupos, setGrupos] = useState<ResumoDeGrupos | null>(null);

  useEffect(() => {
    let vivo = true;
    fetch("/api/expense-groups/my-balance")
      .then(async (r) => {
        if (!r.ok) return;
        const d = await r.json();
        if (vivo && d?.resumo) setGrupos(d.resumo as ResumoDeGrupos);
      })
      .catch(() => {
        /* rodape secundario: sem grupos, a pilula fica no estado neutro */
      });
    return () => {
      vivo = false;
    };
  }, []);

  const rotulo = grupos ? rotuloDoResumo(grupos) : null;
  const unicoGrupo = grupos?.grupos.length === 1 ? grupos.grupos[0].nome : null;
  const textoDoGrupo = !grupos
    ? "Casa & Grupos"
    : rotulo!.estado === "devo"
      ? `você deve ${moeda(rotulo!.valor)}`
      : rotulo!.estado === "recebo"
        ? `a receber ${moeda(rotulo!.valor)}`
        : "tudo em dia";

  const primeira = metas[0];
  const pct = primeira
    ? Math.min(100, Math.round(Number(primeira.progress_ratio ?? 0) * 100))
    : 0;

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:gap-5">
      <div className="flex min-w-0 items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-cartao">
        <Users className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">{unicoGrupo ?? "Casa & Grupos"}</span>
          <span className="text-muted-foreground"> · {textoDoGrupo}</span>
        </p>
        <Link
          href={"/dashboard/expense-groups" as Route}
          className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-primary hover:underline"
        >
          Ver acerto <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>
      <div className="flex min-w-0 items-center gap-3 rounded-2xl border bg-card px-4 py-3 shadow-cartao">
        <Target className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">Metas</span>
          <span className="text-muted-foreground">
            {" · "}
            {primeira
              ? `${primeira.title}: ${pct}%${metas.length > 1 ? ` (+${metas.length - 1})` : ""}`
              : "nenhuma ativa ainda"}
          </span>
        </p>
        <Link
          href={"/dashboard/goals" as Route}
          className="inline-flex shrink-0 items-center gap-1 rounded-xl border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Criar meta
        </Link>
      </div>
    </div>
  );
}
