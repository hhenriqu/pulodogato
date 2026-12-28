import Link from "next/link";
import type { Route } from "next";
import { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A MOLDURA DE UM CARTAO DA VISAO GERAL (redesenho de 12/2026).
 *
 * Todo bloco do bento tem a mesma forma: titulo pequeno em cima (com uma acao
 * opcional a direita, como a `Dica`), o conteudo, e um link azul no rodape
 * ("Ver todas as contas →"). Escrever isso em cada bloco fazia cada um ter um
 * espacamento proprio -- a moldura e o que deixa a grade alinhada.
 *
 * O cartao e `h-full flex-col` e o rodape vai para o fundo (`mt-auto`): numa
 * linha de tres cartoes de alturas de conteudo diferentes, os tres links
 * ficam na mesma linha.
 */
export function CartaoDoPainel({
  titulo,
  extra,
  rodape,
  children,
  className,
  tom = "padrao",
}: {
  titulo: ReactNode;
  /** A direita do titulo: um chip, uma `Dica`. */
  extra?: ReactNode;
  /** Normalmente um `LinkDoRodape`. */
  rodape?: ReactNode;
  children: ReactNode;
  className?: string;
  /** `tracejado` para o cartao que explica por que nao tem numero. */
  tom?: "padrao" | "tracejado";
}) {
  return (
    <section
      className={cn(
        "flex h-full min-w-0 flex-col rounded-2xl border bg-card p-5 text-card-foreground shadow-cartao sm:p-6",
        tom === "tracejado" && "border-dashed shadow-none",
        className
      )}
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-[15px] font-semibold text-foreground">
          {titulo}
        </h2>
        {extra}
      </header>
      <div className="min-w-0 flex-1">{children}</div>
      {rodape && <footer className="mt-auto pt-4">{rodape}</footer>}
    </section>
  );
}

/** O link azul do rodape: "Ver todas as despesas →". */
export function LinkDoRodape({
  href,
  children,
}: {
  href: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href as Route}
      className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:text-primary-hover hover:underline"
    >
      {children}
      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
    </Link>
  );
}

/**
 * Barra de progresso fina, com marcador opcional (o "ritmo ideal").
 *
 * `valor` e `marcador` sao fracoes de 0 a 1; fora disso sao presos na faixa.
 * A cor e um token (`bg-progress`, `bg-primary`...), para o tema escuro valer.
 */
export function BarraFina({
  valor,
  marcador,
  cor = "bg-progress",
  rotulo,
}: {
  valor: number;
  marcador?: number | null;
  cor?: string;
  rotulo: string;
}) {
  const preso = (x: number) =>
    Number.isFinite(x) ? Math.min(1, Math.max(0, x)) : 0;
  return (
    <div
      role="progressbar"
      aria-label={rotulo}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(preso(valor) * 100)}
      className="relative h-2 w-full rounded-full bg-muted"
    >
      <div
        className={cn("h-full rounded-full transition-[width]", cor)}
        style={{ width: `${preso(valor) * 100}%` }}
      />
      {marcador != null && (
        <span
          aria-hidden="true"
          className="absolute -top-1 h-4 w-0.5 rounded-full bg-foreground/70"
          style={{ left: `calc(${preso(marcador) * 100}% - 1px)` }}
        />
      )}
    </div>
  );
}

/** Chip suave: verde (positivo), azul, coral (alerta) ou neutro. */
export function Chip({
  children,
  tom = "positivo",
}: {
  children: ReactNode;
  tom?: "positivo" | "primario" | "alerta" | "neutro";
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold",
        tom === "positivo" && "bg-success-soft text-success",
        tom === "primario" && "bg-primary-soft text-primary",
        tom === "alerta" && "bg-alerta text-alerta-foreground",
        tom === "neutro" && "bg-muted text-muted-foreground"
      )}
    >
      {children}
    </span>
  );
}
