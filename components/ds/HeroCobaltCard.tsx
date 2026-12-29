import { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * O CARD-ANCORA (Hero) -- UM POR TELA.
 *
 * Gradiente cobalto (`bg-hero`, de `--hero-de` a `--hero-ate`), texto branco e
 * uma marca d'agua geometrica no canto superior direito: dois arcos, o
 * desenho do salto do gato. A marca e `aria-hidden` e `pointer-events-none`;
 * ela nao pode competir com o numero.
 *
 * Os slots seguem os mockups: `titulo` e `selo` na primeira linha, o `valor`
 * grande, um `meio` livre (barra, trajetoria) e o `rodape` depois de uma
 * divisoria translucida.
 */
export function HeroCobaltCard({
  titulo,
  selo,
  valor,
  subvalor,
  meio,
  rodape,
  className,
  children,
}: {
  titulo: ReactNode;
  selo?: ReactNode;
  valor?: ReactNode;
  subvalor?: ReactNode;
  meio?: ReactNode;
  rodape?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section
      className={cn(
        "relative isolate flex h-full min-w-0 flex-col overflow-hidden rounded-3xl bg-hero p-5 text-hero-foreground shadow-elevada sm:p-6",
        className
      )}
    >
      <MarcaDagua />
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <h2 className="text-[15px] font-medium text-hero-foreground/90 sm:text-base">
          {titulo}
        </h2>
        {selo}
      </header>
      {valor !== undefined && (
        <div className="mt-3 break-words text-[32px] font-bold leading-tight tracking-tight tabular-nums sm:text-[38px]">
          {valor}
        </div>
      )}
      {subvalor && (
        <p className="mt-1 text-[13px] text-hero-foreground/75 tabular-nums">
          {subvalor}
        </p>
      )}
      {meio && <div className="mt-4">{meio}</div>}
      {children}
      {rodape && (
        <>
          <div aria-hidden="true" className="min-h-5 flex-1" />
          <footer className="border-t border-hero-foreground/15 pt-4 text-[13px] text-hero-foreground/75 tabular-nums">
            {rodape}
          </footer>
        </>
      )}
    </section>
  );
}

/** Pilula translucida do canto do Hero ("R$ 271,26 / dia"). */
export function SeloDoHero({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-hero-foreground/20 bg-hero-foreground/10 px-2.5 py-1 text-xs font-medium text-hero-foreground/90 tabular-nums">
      {children}
    </span>
  );
}

/** Duas ou tres metricas no rodape do Hero, com divisoria vertical. */
export function MetricasDoHero({
  itens,
}: {
  itens: { rotulo: ReactNode; valor: ReactNode; tom?: "positivo" | "neutro" }[];
}) {
  return (
    <div className="grid grid-flow-col auto-cols-fr">
      {itens.map((item, i) => (
        <div
          key={i}
          className={cn(
            "min-w-0",
            i > 0 && "border-l border-hero-foreground/15 pl-4"
          )}
        >
          <p className="text-xs text-hero-foreground/70">{item.rotulo}</p>
          <p
            className={cn(
              "mt-0.5 truncate text-base font-semibold tabular-nums sm:text-[17px]",
              item.tom === "positivo" ? "text-progress" : "text-hero-foreground"
            )}
          >
            {item.valor}
          </p>
        </div>
      ))}
    </div>
  );
}

/** Barra fina esmeralda sobre o trilho translucido do Hero. */
export function BarraDoHero({ fracao, rotulo }: { fracao: number; rotulo: string }) {
  const preso = Number.isFinite(fracao) ? Math.min(1, Math.max(0, fracao)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(preso * 100)}
      className="h-2 w-full overflow-hidden rounded-full bg-hero-foreground/15"
    >
      <div
        className="h-full rounded-full bg-progress transition-[width]"
        style={{ width: `${preso * 100}%` }}
      />
    </div>
  );
}

/** Os arcos do salto, em traco branco quase transparente. */
function MarcaDagua() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 200"
      fill="none"
      className="pointer-events-none absolute -right-10 -top-14 -z-10 h-52 w-52 text-hero-foreground opacity-[0.09]"
    >
      <circle cx="120" cy="80" r="70" stroke="currentColor" strokeWidth="22" />
      <path
        d="M10 190 C 50 110, 120 60, 196 70"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
