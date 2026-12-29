import Link from "next/link";
import type { Route } from "next";
import { ChevronRight } from "lucide-react";

/**
 * AS CONTAS VENCIDAS, SEM BANNER (reformulacao 12/2026).
 *
 *  - `pilula`: "● 2 vencidas (R$ 57,17)" coral suave, clicavel, no subtitulo
 *    do cabecalho do desktop;
 *  - `tira`: a tira branca compacta do celular, entre o Hero e o Fluxo, com
 *    "Resolver ›".
 * As duas so sao desenhadas com pelo menos uma vencida -- quem chama confere.
 */
export function VencidasCompacto({
  quantas,
  total,
  moeda,
  variante,
}: {
  quantas: number;
  total: number;
  moeda: (v: number) => string;
  variante: "pilula" | "tira";
}) {
  const texto = `${quantas} ${quantas === 1 ? "vencida" : "vencidas"}`;
  if (variante === "pilula") {
    return (
      <Link
        href={"/dashboard/bills" as Route}
        className="inline-flex items-center gap-1.5 rounded-full bg-atraso px-2 py-0.5 text-xs font-medium text-atraso-foreground transition-opacity hover:opacity-80"
      >
        <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-atraso-foreground" />
        {texto} ({moeda(total)})
      </Link>
    );
  }
  return (
    <Link
      href={"/dashboard/bills" as Route}
      className="flex items-center justify-between gap-3 rounded-2xl border bg-card px-4 py-3 text-sm shadow-cartao"
    >
      <span className="flex items-center gap-2 font-medium text-atraso-foreground">
        <span aria-hidden="true" className="h-2 w-2 rounded-full bg-coral" />
        {texto} · {moeda(total)}
      </span>
      <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
        Resolver <ChevronRight className="h-4 w-4" aria-hidden="true" />
      </span>
    </Link>
  );
}
