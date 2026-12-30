"use client";

import { useEffect, useRef, useState } from "react";
import { CaixaDeDica, TituloDaDica } from "@/components/ds/HoverPopover";

export interface FatiaDaRoscaInterativa {
  id: string;
  nome: string;
  valor: number;
  parte: number;
  cor: string;
}

/**
 * ROSCA FINA SEM LEGENDA LATERAL (reformulacao 12/2026).
 *
 * Nada de lista com nome truncado ao lado: o nome COMPLETO aparece na dica
 * carvao, no hover (desktop) ou no toque (celular), com ponto colorido, % e
 * valor. A fatia ativa cresce um pouco. Toque fora fecha.
 */
export function RoscaInterativa({
  fatias,
  centro,
  legendaDoCentro = "total",
  formatar,
  tamanho = 200,
}: {
  fatias: FatiaDaRoscaInterativa[];
  centro: string;
  legendaDoCentro?: string;
  formatar: (v: number) => string;
  tamanho?: number;
}) {
  const [ativa, setAtiva] = useState<number | null>(null);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (ativa === null) return;
    const fora = (e: PointerEvent) => {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAtiva(null);
    };
    document.addEventListener("pointerdown", fora);
    return () => document.removeEventListener("pointerdown", fora);
  }, [ativa]);

  const r = 42;
  const espessura = 9;
  const c = 50;
  const lacuna = fatias.length > 1 ? 0.012 : 0;
  let acumulado = 0;
  const arcos = fatias.map((f, i) => {
    const inicio = acumulado + lacuna / 2;
    acumulado += f.parte;
    const fim = Math.max(inicio + 0.0001, acumulado - lacuna / 2);
    const meio = (inicio + fim) / 2;
    return { f, i, inicio, fim, meio };
  });

  const ponto = (fracao: number, raio: number) => {
    const ang = fracao * 2 * Math.PI - Math.PI / 2;
    return [c + raio * Math.cos(ang), c + raio * Math.sin(ang)];
  };

  const caminho = (inicio: number, fim: number, raio: number) => {
    if (fim - inicio >= 0.9999) {
      return `M ${c} ${c - raio} A ${raio} ${raio} 0 1 1 ${c - 0.01} ${c - raio}`;
    }
    const [x1, y1] = ponto(inicio, raio);
    const [x2, y2] = ponto(fim, raio);
    const grande = fim - inicio > 0.5 ? 1 : 0;
    return `M ${x1} ${y1} A ${raio} ${raio} 0 ${grande} 1 ${x2} ${y2}`;
  };

  const sel = ativa !== null ? arcos[ativa] : null;
  const [dx, dy] = sel ? ponto(sel.meio, r + 6) : [0, 0];

  return (
    <div
      ref={raiz}
      className="relative mx-auto"
      style={{ width: tamanho, height: tamanho }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setAtiva(null);
      }}
    >
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" role="img" aria-label="Distribuição por categoria">
        <circle cx={c} cy={c} r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth={espessura} />
        {arcos.map(({ f, i, inicio, fim }) => (
          <path
            key={f.id}
            d={caminho(inicio, fim, r)}
            fill="none"
            stroke={f.cor}
            strokeWidth={ativa === i ? espessura + 3 : espessura}
            strokeLinecap="butt"
            className="cursor-pointer transition-[stroke-width] duration-150"
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setAtiva(i);
            }}
            onPointerUp={(e) => {
              if (e.pointerType !== "mouse") setAtiva((a) => (a === i ? null : i));
            }}
            tabIndex={0}
            aria-label={`${f.nome}: ${Math.round(f.parte * 100)}%, ${formatar(f.valor)}`}
            onFocus={() => setAtiva(i)}
            onBlur={() => setAtiva(null)}
          />
        ))}
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-lg font-bold tracking-tight tabular-nums sm:text-xl">{centro}</span>
        <span className="text-xs text-muted-foreground">{legendaDoCentro}</span>
      </div>
      {sel && (
        <div
          role="tooltip"
          className="pointer-events-none absolute z-20"
          style={{
            left: `${dx}%`,
            top: `${dy}%`,
            transform: `translate(${dx >= 50 ? "-10%" : "-90%"}, -110%)`,
          }}
        >
          <CaixaDeDica>
            <TituloDaDica cor={sel.f.cor}>
              {sel.f.nome} · {Math.round(sel.f.parte * 100)}%
            </TituloDaDica>
            <span className="block text-[13px] font-semibold">{formatar(sel.f.valor)}</span>
          </CaixaDeDica>
        </div>
      )}
    </div>
  );
}
