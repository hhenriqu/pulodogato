import { forwardRef, HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * A SUPERFICIE BRANCA PADRAO (reformulacao 12/2026).
 *
 * `rounded-3xl`, borda sutil e a sombra difusa `shadow-cartao`. Todo card do
 * app parte daqui -- e e PROIBIDO aninhar outra caixa com borda dentro dela:
 * agrupamentos internos usam divisorias finas (`border-divisoria`), nao caixas.
 */
export const Superficie = forwardRef<
  HTMLDivElement,
  HTMLAttributes<HTMLDivElement> & { as?: "div" | "section" | "article" }
>(({ className, as: Tag = "section", ...props }, ref) => (
  <Tag
    ref={ref}
    className={cn(
      "min-w-0 rounded-3xl border bg-card text-card-foreground shadow-cartao",
      className
    )}
    {...props}
  />
));
Superficie.displayName = "Superficie";

/** Titulo + acao a direita, no topo de uma Superficie. */
export function CabecalhoDaSuperficie({
  titulo,
  subtitulo,
  acao,
  className,
}: {
  titulo: ReactNode;
  subtitulo?: ReactNode;
  acao?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={cn("flex items-start justify-between gap-3", className)}
    >
      <div className="min-w-0">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-foreground sm:text-base">
          {titulo}
        </h2>
        {subtitulo && (
          <p className="mt-0.5 text-xs text-muted-foreground sm:text-[13px]">
            {subtitulo}
          </p>
        )}
      </div>
      {acao && <div className="flex shrink-0 items-center gap-2">{acao}</div>}
    </header>
  );
}
