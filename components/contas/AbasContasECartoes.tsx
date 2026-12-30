import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * "Contas | Cartões" ao lado do titulo (redesenho de 12/2026): as duas telas
 * sao rotas proprias, e as abas sao links -- o mesmo desenho do
 * SegmentedTabs (components/ds), sem estado.
 */
export function AbasContasECartoes({ ativa }: { ativa: "contas" | "cartoes" }) {
  const abas = [
    { chave: "contas", rotulo: "Contas", href: "/dashboard/contas" },
    { chave: "cartoes", rotulo: "Cartões", href: "/dashboard/cartoes" },
  ] as const;
  return (
    <nav
      aria-label="Contas e cartões"
      className="inline-flex items-center gap-0.5 rounded-xl bg-muted p-1"
    >
      {abas.map((aba) => (
        <Link
          key={aba.chave}
          href={aba.href}
          aria-current={aba.chave === ativa ? "page" : undefined}
          className={cn(
            "whitespace-nowrap rounded-lg px-3 py-1 text-[13px] font-medium transition-colors",
            aba.chave === ativa
              ? "bg-card text-primary shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {aba.rotulo}
        </Link>
      ))}
    </nav>
  );
}
