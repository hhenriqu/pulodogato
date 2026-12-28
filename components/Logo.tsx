import { useId } from "react";
import { cn } from "@/lib/utils";

/**
 * A marca do app: um gato geometrico em pleno salto, em gradiente do azul
 * cobalto (`--primary`) para o esmeralda (`--progress`).
 *
 * As cores saem dos tokens e nao de hex fixo, entao a marca acompanha o tema
 * escuro sozinha. O `id` do gradiente vem de `useId` porque a marca aparece
 * duas vezes na mesma pagina (menu de desktop e gaveta do celular), e dois
 * `<linearGradient>` com o mesmo id fazem o segundo apontar para o primeiro.
 */
export function IconeDoGato({ className }: { className?: string }) {
  const id = useId().replace(/:/g, "");
  const gradiente = `gato-${id}`;

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn("h-9 w-9 shrink-0", className)}
    >
      <defs>
        <linearGradient id={gradiente} x1="4" y1="34" x2="36" y2="6">
          <stop offset="0" stopColor="hsl(var(--primary))" />
          <stop offset="1" stopColor="hsl(var(--progress))" />
        </linearGradient>
      </defs>
      {/* Corpo esticado no salto: patas de tras a esquerda, cabeca a direita. */}
      <path
        d="M4 30 L11 23 L22 21 L29 14 L31 8 L34 12 L37 11 L35 17 L30 21 L24 27 L16 28 L9 34"
        stroke={`url(#${gradiente})`}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* O rabo, em arco, fecha o movimento. */}
      <path
        d="M11 23 C7 19 6 14 9 10"
        stroke={`url(#${gradiente})`}
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Marca + nome + subtitulo, como no topo do menu lateral. */
export function Logo({ className }: { className?: string }) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <IconeDoGato />
      <div className="leading-tight">
        <p className="text-[17px] font-extrabold tracking-tight text-foreground">
          pulo do gato<span className="text-primary">.</span>
        </p>
        <p className="text-xs text-muted-foreground">inteligência financeira</p>
      </div>
    </div>
  );
}
