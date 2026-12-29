import { CSSProperties, ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Superficie } from "@/components/ds/Superficie";

/**
 * O PADRAO DE TABELA DO APP (Mercury/Linear/Stripe).
 *
 *   <DataTableShell colunas="32px 1fr 140px 120px">
 *     <DataTableToolbar esquerda={abas} direita={busca} />
 *     <DataTableHead celulas={[...]} />
 *     <DataTableGroup titulo="NOVEMBRO DE 2026" resumo="3 contas · R$ 861,29" />
 *     <DataTableRow>...</DataTableRow>
 *     <DataTableFooter>...</DataTableFooter>
 *   </DataTableShell>
 *
 * As colunas sao UM template de grid (`--colunas`) que o cabecalho e as
 * linhas compartilham -- e isso que alinha tudo. Abaixo de `md` a grade
 * desliga: a linha vira um item compacto de duas linhas, e cada tela decide o
 * que esconde com `hidden md:block`. Nada de rolagem horizontal na pagina.
 */
export function DataTableShell({
  colunas,
  children,
  className,
  "aria-label": ariaLabel,
}: {
  colunas: string;
  children: ReactNode;
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <Superficie
      className={cn("overflow-hidden", className)}
      style={{ "--colunas": colunas } as CSSProperties}
      aria-label={ariaLabel}
    >
      {children}
    </Superficie>
  );
}

export function DataTableToolbar({
  esquerda,
  direita,
  titulo,
  className,
}: {
  esquerda?: ReactNode;
  direita?: ReactNode;
  titulo?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-4 py-4 sm:px-6 md:flex-row md:items-center md:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 flex-col gap-2 md:flex-row md:items-center md:gap-4">
        {titulo}
        {esquerda}
      </div>
      {direita && (
        <div className="flex min-w-0 flex-wrap items-center gap-2">{direita}</div>
      )}
    </div>
  );
}

const GRADE = "md:grid md:[grid-template-columns:var(--colunas)] md:items-center md:gap-x-4";

export interface CelulaDoCabecalho {
  rotulo: ReactNode;
  alinhar?: "esquerda" | "direita" | "centro";
  className?: string;
}

/** Cabecalho de colunas: uppercase 11px, so no desktop. */
export function DataTableHead({ celulas }: { celulas: CelulaDoCabecalho[] }) {
  return (
    <div
      role="row"
      className={cn(
        "hidden border-y border-divisoria bg-faixa px-6 py-2.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground",
        GRADE
      )}
    >
      {celulas.map((c, i) => (
        <div
          key={i}
          role="columnheader"
          className={cn(
            "min-w-0",
            c.alinhar === "direita" && "text-right",
            c.alinhar === "centro" && "text-center",
            c.className
          )}
        >
          {c.rotulo}
        </div>
      ))}
    </div>
  );
}

/** Subcabecalho de grupo (mes, origem): titulo a esquerda, resumo a direita. */
export function DataTableGroup({
  titulo,
  resumo,
}: {
  titulo: ReactNode;
  resumo?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-y border-divisoria bg-faixa px-4 py-2 sm:px-6">
      <span className="text-[11px] font-semibold uppercase tracking-wide text-foreground/80">
        {titulo}
      </span>
      {resumo && (
        <span className="text-xs text-muted-foreground tabular-nums">{resumo}</span>
      )}
    </div>
  );
}

/**
 * Uma linha (~50px). No celular vira um bloco flex de duas linhas; no desktop,
 * a grade das colunas. `group` habilita acoes que so aparecem no hover.
 */
export function DataTableRow({
  children,
  className,
  destaque = false,
  onClick,
}: {
  children: ReactNode;
  className?: string;
  destaque?: boolean;
  onClick?: () => void;
}) {
  return (
    <div
      role="row"
      onClick={onClick}
      className={cn(
        "group relative flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-divisoria px-4 py-3 last:border-b-0 sm:px-6 md:min-h-[52px] md:py-2",
        GRADE,
        "transition-colors hover:bg-faixa/70",
        destaque && "bg-primary-soft/40",
        onClick && "cursor-pointer",
        className
      )}
    >
      {children}
    </div>
  );
}

export function DataTableFooter({
  children,
  acao,
}: {
  children?: ReactNode;
  acao?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 border-t border-divisoria px-4 py-3.5 text-[13px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
      <div className="min-w-0 tabular-nums">{children}</div>
      {acao}
    </div>
  );
}

/** Estado vazio enxuto dentro da tabela. */
export function DataTableEmpty({ children }: { children: ReactNode }) {
  return (
    <div className="px-6 py-10 text-center text-sm text-muted-foreground">
      {children}
    </div>
  );
}
