import { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Superficie } from "@/components/ds/Superficie";

export type TomDoKpi = "positivo" | "negativo" | "alerta" | "primario" | "neutro";

export interface Kpi {
  rotulo: ReactNode;
  valor: ReactNode;
  nota?: ReactNode;
  /** Cor do valor. */
  tom?: TomDoKpi;
  /** Ponto colorido antes do rotulo. */
  ponto?: TomDoKpi;
  icone?: ReactNode;
  acao?: ReactNode;
}

const COR_DO_VALOR: Record<TomDoKpi, string> = {
  positivo: "text-success",
  negativo: "text-destructive",
  alerta: "text-atraso-foreground",
  primario: "text-primary",
  neutro: "text-foreground",
};

const COR_DO_PONTO: Record<TomDoKpi, string> = {
  positivo: "bg-progress",
  negativo: "bg-coral",
  alerta: "bg-atraso-foreground",
  primario: "bg-primary",
  neutro: "bg-muted-foreground",
};

/**
 * UM CARD BRANCO, VARIAS METRICAS (KpiDividerStrip).
 *
 * 2 a 4 numeros lado a lado, separados so por divisoria vertical fina -- zero
 * caixas aninhadas. No celular as metricas empilham em duas colunas com a
 * divisoria virando horizontal.
 */
export function KpiDividerStrip({
  itens,
  className,
}: {
  itens: Kpi[];
  className?: string;
}) {
  const colunas =
    itens.length >= 4
      ? "sm:grid-cols-4"
      : itens.length === 3
        ? "sm:grid-cols-3"
        : "sm:grid-cols-2";
  return (
    <Superficie
      className={cn("flex items-stretch px-5 py-5 sm:px-6 sm:py-6", className)}
    >
      <div className={cn("grid w-full grid-cols-1 gap-y-4", colunas)}>
        {itens.map((kpi, i) => (
          <div
            key={i}
            className={cn(
              "flex min-w-0 flex-col justify-center",
              i > 0 &&
                "border-t border-divisoria pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0",
              i > 0 && "sm:ml-0"
            )}
          >
            {kpi.icone && <div className="mb-3">{kpi.icone}</div>}
            <p className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
              {kpi.ponto && (
                <span
                  aria-hidden="true"
                  className={cn("h-2 w-2 rounded-full", COR_DO_PONTO[kpi.ponto])}
                />
              )}
              {kpi.rotulo}
            </p>
            <p
              className={cn(
                "mt-1 whitespace-nowrap text-xl font-bold tracking-tight tabular-nums sm:text-2xl",
                COR_DO_VALOR[kpi.tom ?? "neutro"]
              )}
            >
              {kpi.valor}
            </p>
            {kpi.nota && (
              <p className="mt-1 text-xs text-muted-foreground">{kpi.nota}</p>
            )}
            {kpi.acao && <div className="mt-1.5">{kpi.acao}</div>}
          </div>
        ))}
      </div>
    </Superficie>
  );
}
