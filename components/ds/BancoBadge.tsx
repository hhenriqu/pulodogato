import { cn } from "@/lib/utils";

/**
 * O SELO VISUAL DO BANCO DO CARTAO: C6 preto, Nubank roxo, e um fallback
 * coerente (iniciais sobre cobalto) para os demais. Le o nome do cartao e do
 * banco que vieram do cadastro -- nada aqui e dado de exemplo.
 */
export function corDoBanco(...nomes: (string | null | undefined)[]): {
  fundo: string;
  barra: string;
  rotulo: string;
} | null {
  const texto = nomes.filter(Boolean).join(" ").toLowerCase();
  if (/nubank|\bnu\b/.test(texto))
    return { fundo: "bg-banco-nubank", barra: "bg-banco-nubank", rotulo: "nu" };
  if (/\bc6\b/.test(texto))
    return { fundo: "bg-banco-c6", barra: "bg-banco-c6", rotulo: "C6" };
  return null;
}

function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[1][0]).toUpperCase();
}

export function BancoBadge({
  nome,
  banco,
  tamanho = "md",
  className,
}: {
  nome: string;
  banco?: string | null;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
}) {
  const cor = corDoBanco(nome, banco);
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center font-extrabold tracking-tight text-hero-foreground",
        tamanho === "sm" && "h-7 w-7 rounded-lg text-[11px]",
        tamanho === "md" && "h-8 w-8 rounded-lg text-xs",
        tamanho === "lg" && "h-11 w-11 rounded-xl text-base",
        cor ? cor.fundo : "bg-primary",
        className
      )}
    >
      {cor ? cor.rotulo : iniciais(nome)}
    </span>
  );
}
