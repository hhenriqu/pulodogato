import { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TomDaPilula =
  | "atraso"
  | "aviso"
  | "positivo"
  | "primario"
  | "neutro";

const TONS: Record<TomDaPilula, { caixa: string; ponto: string }> = {
  atraso: { caixa: "bg-atraso text-atraso-foreground", ponto: "bg-atraso-foreground" },
  aviso: { caixa: "bg-aviso text-aviso-foreground", ponto: "bg-aviso-foreground" },
  positivo: { caixa: "bg-success-soft text-success", ponto: "bg-progress" },
  primario: { caixa: "bg-primary-soft text-primary", ponto: "bg-primary" },
  neutro: { caixa: "bg-muted text-muted-foreground", ponto: "bg-muted-foreground" },
};

/** Pilula compacta com ponto colorido: "● 58 dias", "● Fechada". */
export function StatusDotPill({
  tom,
  children,
  semPonto = false,
  className,
}: {
  tom: TomDaPilula;
  children: ReactNode;
  semPonto?: boolean;
  className?: string;
}) {
  const t = TONS[tom];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums",
        t.caixa,
        className
      )}
    >
      {!semPonto && (
        <span aria-hidden="true" className={cn("h-1.5 w-1.5 rounded-full", t.ponto)} />
      )}
      {children}
    </span>
  );
}

/** Pilula neutra contornada (origem "Casa", tipo "Despesa"). */
export function PilulaContornada({
  children,
  icone,
  className,
}: {
  children: ReactNode;
  icone?: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground",
        className
      )}
    >
      {icone}
      {children}
    </span>
  );
}

/** O tom do atraso: mais de 7 dias e "atraso" (rosa), ate 7 e "aviso" (ambar). */
export function tomDoAtraso(dias: number): TomDaPilula {
  return dias > 7 ? "atraso" : "aviso";
}
