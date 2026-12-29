"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { rotuloDoMesCapitalizado, somarMeses } from "@/lib/mes-na-tela";

/**
 * "< Dezembro de 2026 >" -- o seletor de mes em pilula dos cabecalhos.
 * `valor` e 'AAAA-MM'. O rotulo sai sempre de `rotuloDoMesCapitalizado`, que
 * e o unico lugar que capitaliza ("Dezembro de 2026", nunca "Dezembro De").
 */
export function SeletorDeMesPilula({
  valor,
  aoMudar,
  curto = false,
  className,
  tamanho = "md",
}: {
  valor: string;
  aoMudar: (valor: string) => void;
  /** "Dezembro 2026", sem o "de" (cabecalho do celular). */
  curto?: boolean;
  className?: string;
  tamanho?: "sm" | "md";
}) {
  const rotulo = rotuloDoMesCapitalizado(valor, curto);
  return (
    <div
      role="group"
      aria-label="Mês"
      className={cn(
        "inline-flex items-center rounded-full border bg-card shadow-sm",
        tamanho === "sm" ? "h-7" : "h-9",
        className
      )}
    >
      <button
        type="button"
        aria-label="Mês anterior"
        onClick={() => aoMudar(somarMeses(valor, -1))}
        className={cn(
          "flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tamanho === "sm" ? "h-7 w-7" : "h-9 w-9"
        )}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <span
        aria-live="polite"
        className={cn(
          "whitespace-nowrap text-center font-semibold tabular-nums text-foreground",
          tamanho === "sm" ? "text-xs" : "text-sm"
        )}
      >
        {rotulo}
      </span>
      <button
        type="button"
        aria-label="Próximo mês"
        onClick={() => aoMudar(somarMeses(valor, 1))}
        className={cn(
          "flex items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          tamanho === "sm" ? "h-7 w-7" : "h-9 w-9"
        )}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </div>
  );
}
