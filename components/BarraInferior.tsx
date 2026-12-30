"use client";

import Link from "next/link";
import type { Route } from "next";
import { usePathname, useSearchParams } from "next/navigation";
import { CreditCard, Home, MoreHorizontal, ReceiptText } from "lucide-react";
import { NovoLancamento } from "@/components/NovoLancamento";
import { itemAtivoDoMenu } from "@/components/navegacao-do-menu";
import { ID_MENU_MOBILE } from "@/components/MobileMenuChrome";
import { cn } from "@/lib/utils";

/**
 * A BARRA INFERIOR DO CELULAR (avaliacao de UX, 12/2026).
 *
 * Antes, no celular, toda tela pedia tres toques: abrir a gaveta, abrir o
 * grupo (os sete chegam recolhidos) e tocar na tela. E o "+ Novo lançamento"
 * ocupava uma linha inteira no topo de cada pagina.
 *
 * A barra traz os destinos do dia a dia ao alcance do polegar -- Início,
 * Lançamentos e Contas -- e o "+" no meio. "Menu" abre a MESMA gaveta de
 * sempre, entao nenhuma tela sumiu: a barra e atalho, nao um segundo menu.
 *
 * So abaixo do `lg`, o mesmo corte do menu lateral (components/Sidebar.tsx).
 * A altura (`--barra-inferior`) e somada ao respiro de baixo do `<main>` em
 * app/(dashboard)/layout.tsx, para o ultimo botao de cada tela nao ficar por
 * baixo dela.
 */
const DESTINOS = [
  { href: "/dashboard", rotulo: "Início", Icone: Home },
  {
    href: "/dashboard/personal-finance",
    rotulo: "Extrato",
    Icone: ReceiptText,
  },
  { href: "/dashboard/cartoes", rotulo: "Cartões", Icone: CreditCard },
] as const;

/**
 * REFORMULACAO 12/2026: o dock virou uma PILULA FLUTUANTE (`rounded-full`),
 * branca e elevada, acima do recorte de baixo do iPhone. Cinco itens:
 * Início | Extrato | + | Cartões | Mais. Nao ha FAB solto cobrindo cards: o
 * "+" e o botao circular do meio do proprio dock. "Mais" abre a folha com o
 * menu inteiro (components/Sidebar.tsx), entao nenhuma tela sumiu.
 */
export function BarraInferior({ aoAbrirMenu }: { aoAbrirMenu: () => void }) {
  const caminho = usePathname() ?? "";
  const busca = useSearchParams().toString();
  // "Início" e prefixo de toda rota do painel; `itemAtivoDoMenu` escolhe o
  // mais especifico, e so acende Início quando a tela e a propria Visão Geral.
  const ativo = itemAtivoDoMenu(
    DESTINOS.map((d) => d.href),
    caminho,
    busca
  );
  const acesoInicio = caminho === "/dashboard";

  const item = (d: (typeof DESTINOS)[number]) => {
    const aceso = d.href === "/dashboard" ? acesoInicio : ativo === d.href;
    return (
      <Link
        key={d.href}
        href={d.href as Route}
        aria-current={aceso ? "page" : undefined}
        className={cn(
          "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium transition-colors",
          aceso ? "bg-primary-soft text-primary" : "text-muted-foreground"
        )}
      >
        <d.Icone className="h-5 w-5" aria-hidden="true" />
        <span className="truncate">{d.rotulo}</span>
      </Link>
    );
  };

  return (
    <nav
      aria-label="Navegação principal"
      className="lg:hidden print:hidden fixed inset-x-0 bottom-0 z-40 px-3 pb-[calc(0.5rem_+_var(--safe-bottom))] pointer-events-none"
    >
      <div className="pointer-events-auto mx-auto flex h-16 max-w-md items-stretch gap-1 rounded-full border bg-card/95 p-1.5 shadow-elevada backdrop-blur">
        {item(DESTINOS[0])}
        {item(DESTINOS[1])}
        <div className="flex flex-1 items-center justify-center">
          <NovoLancamento variante="barra" />
        </div>
        {item(DESTINOS[2])}
        <button
          type="button"
          onClick={aoAbrirMenu}
          aria-controls={ID_MENU_MOBILE}
          aria-haspopup="dialog"
          className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-full py-1.5 text-[11px] font-medium text-muted-foreground"
        >
          <MoreHorizontal className="h-5 w-5" aria-hidden="true" />
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
