"use client";

import {
  ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";

/**
 * A CAIXA DO TOOLTIP: fundo carvao (`bg-dica`), texto branco, `rounded-xl`.
 * Sozinha ela e so a aparencia -- serve tambem de conteudo para o tooltip do
 * Recharts e do mapa de calor, que posicionam por conta propria.
 */
export function CaixaDeDica({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none whitespace-nowrap rounded-xl bg-dica px-2.5 py-1.5 text-xs font-medium text-dica-foreground shadow-dica tabular-nums",
        className
      )}
    >
      {children}
    </div>
  );
}

/** Linha "● Nome · 35%" de cima de uma CaixaDeDica. */
export function TituloDaDica({
  cor,
  children,
}: {
  cor?: string;
  children: ReactNode;
}) {
  return (
    <span className="flex items-center gap-1.5 text-[11px] font-normal text-dica-foreground/80">
      {cor && (
        <span
          aria-hidden="true"
          className="h-2 w-2 rounded-full"
          style={{ background: cor }}
        />
      )}
      {children}
    </span>
  );
}

type Posicao = "topo" | "direita" | "dentro-direita";

/**
 * HOVER NO DESKTOP, TOQUE NO CELULAR.
 *
 * No ponteiro fino o conteudo aparece no hover/foco; no toque, o primeiro
 * toque abre e um toque fora fecha. `dentro-direita` desenha a dica DENTRO do
 * espaco da propria linha, centrada na vertical -- e o que impede a dica de
 * "Últimas despesas" de cobrir a linha de baixo.
 */
export function HoverPopover({
  conteudo,
  children,
  posicao = "topo",
  className,
  desativado = false,
}: {
  conteudo: ReactNode;
  children: ReactNode;
  posicao?: Posicao;
  className?: string;
  desativado?: boolean;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);
  const id = useId();

  const fecharFora = useCallback((e: PointerEvent) => {
    if (raiz.current && !raiz.current.contains(e.target as Node)) {
      setAberto(false);
    }
  }, []);

  useEffect(() => {
    if (!aberto) return;
    document.addEventListener("pointerdown", fecharFora);
    return () => document.removeEventListener("pointerdown", fecharFora);
  }, [aberto, fecharFora]);

  return (
    <div
      ref={raiz}
      className={cn("relative", className)}
      aria-describedby={aberto ? id : undefined}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setAberto(true);
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setAberto(false);
      }}
      onPointerUp={(e) => {
        if (e.pointerType !== "mouse") setAberto((a) => !a);
      }}
      onFocus={() => setAberto(true)}
      onBlur={() => setAberto(false)}
    >
      {children}
      {aberto && !desativado && (
        <div
          id={id}
          role="tooltip"
          className={cn(
            "absolute z-30",
            posicao === "topo" &&
              "bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2",
            posicao === "direita" &&
              "left-[calc(100%+8px)] top-1/2 -translate-y-1/2",
            posicao === "dentro-direita" &&
              "right-2 top-1/2 -translate-y-1/2"
          )}
        >
          <CaixaDeDica>{conteudo}</CaixaDeDica>
        </div>
      )}
    </div>
  );
}
