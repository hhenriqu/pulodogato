"use client";

import { ReactNode, useRef } from "react";
import { cn } from "@/lib/utils";

export interface OpcaoSegmentada<T extends string> {
  valor: T;
  rotulo: ReactNode;
  /** Contagem entre parenteses: "Vencidas (5)". */
  contagem?: number;
  /** Ponto colorido antes do rotulo (ex.: coral nas vencidas). */
  ponto?: "coral" | "primario" | "positivo";
  href?: string;
}

/**
 * ABAS SEGMENTADAS: trilha cinza arredondada, aba ativa branca e elevada.
 *
 * Teclado: setas andam entre as abas (padrao `tablist` do WAI-ARIA). Quem usa
 * como navegacao entre rotas passa `aoMudar` que faz o `router.push`.
 */
export function SegmentedTabs<T extends string>({
  opcoes,
  valor,
  aoMudar,
  tamanho = "md",
  rotulo,
  className,
}: {
  opcoes: OpcaoSegmentada<T>[];
  valor: T;
  aoMudar: (valor: T) => void;
  tamanho?: "sm" | "md";
  rotulo?: string;
  className?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const indice = Math.max(
    0,
    opcoes.findIndex((o) => o.valor === valor)
  );

  const mover = (delta: number) => {
    const proximo = (indice + delta + opcoes.length) % opcoes.length;
    aoMudar(opcoes[proximo].valor);
    refs.current[proximo]?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={rotulo}
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-xl bg-muted p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
      onKeyDown={(e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          mover(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          mover(-1);
        }
      }}
    >
      {opcoes.map((o, i) => {
        const ativa = o.valor === valor;
        return (
          <button
            key={o.valor}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            aria-selected={ativa}
            tabIndex={ativa ? 0 : -1}
            onClick={() => aoMudar(o.valor)}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              tamanho === "sm" ? "h-7 px-2.5 text-xs" : "h-8 px-3 text-[13px]",
              ativa
                ? "bg-card text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            {o.ponto && (
              <span
                aria-hidden="true"
                className={cn(
                  "h-1.5 w-1.5 rounded-full",
                  o.ponto === "coral" && "bg-coral",
                  o.ponto === "primario" && "bg-primary",
                  o.ponto === "positivo" && "bg-progress"
                )}
              />
            )}
            {o.rotulo}
            {o.contagem !== undefined && (
              <span className="tabular-nums">({o.contagem})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}
