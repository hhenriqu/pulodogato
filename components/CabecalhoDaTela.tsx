"use client";

import {
  createContext,
  ReactNode,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { User } from "@supabase/supabase-js";
import { ChevronRight } from "lucide-react";
import { telaDaRota } from "@/components/navegacao-do-menu";
import { NotificationBell } from "@/components/ui/notifications";
import { ThemeToggle } from "@/components/ThemeToggle";
import { NovoLancamento } from "@/components/NovoLancamento";

/**
 * O CABECALHO DE LINHA UNICA DO PAINEL (redesenho de 12/2026).
 *
 * Substitui a faixa fixa vazia que ficava no topo do desktop (so sino e tema,
 * 65px de altura em toda tela). Agora o cabecalho mora DENTRO da area
 * principal, alinhado com o conteudo: titulo a esquerda; controles da tela,
 * sino, tema e o unico "+ Novo lançamento" a direita.
 *
 * DE ONDE VEM O TITULO
 * --------------------
 * Por padrao, da rota: `telaDaRota` usa a mesma regra de item ativo do menu, e
 * o cabecalho mostra a trilha ("Movimentações › Despesas") -- pequena, porque
 * as telas internas ja tem o proprio `<h1>` e um segundo titulo grande seria
 * repetido. Uma tela que quer o titulo GRANDE no cabecalho (a Visão Geral)
 * chama `useTituloDaTela`.
 *
 * O TITULO DA ABA tambem sai daqui. Ele vivia travado em "Pulo do Gato -
 * Investimentos" em toda tela: as paginas do painel sao componentes de cliente
 * e nao podem exportar `metadata`, e o layout raiz so tinha o padrao.
 */

interface TituloPedido {
  titulo: string;
  subtitulo?: string;
}

interface ContextoDoCabecalho {
  pedido: TituloPedido | null;
  pedir: (pedido: TituloPedido | null) => void;
  /** Onde os controles proprios da tela (o seletor de mes) sao desenhados. */
  vaga: HTMLElement | null;
  registrarVaga: (el: HTMLElement | null) => void;
}

const Contexto = createContext<ContextoDoCabecalho | null>(null);

export function ProvedorDoCabecalho({ children }: { children: ReactNode }) {
  const [pedido, pedir] = useState<TituloPedido | null>(null);
  const [vaga, registrarVaga] = useState<HTMLElement | null>(null);
  const valor = useMemo(
    () => ({ pedido, pedir, vaga, registrarVaga }),
    [pedido, vaga]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * Pede o titulo grande no cabecalho enquanto a tela estiver montada. Ao sair,
 * devolve o titulo da rota -- senao a tela seguinte herdaria o da anterior.
 */
export function useTituloDaTela(titulo: string, subtitulo?: string) {
  const ctx = useContext(Contexto);
  const pedir = ctx?.pedir;
  useEffect(() => {
    if (!pedir) return;
    pedir({ titulo, subtitulo });
    return () => pedir(null);
  }, [pedir, titulo, subtitulo]);
}

/**
 * Desenha os filhos na vaga de controles do cabecalho (a direita, antes do
 * sino). Fora do layout do painel -- ou antes de a vaga existir -- desenha no
 * proprio lugar, para o controle nunca sumir.
 */
export function AcoesDoCabecalho({ children }: { children: ReactNode }) {
  const ctx = useContext(Contexto);
  if (!ctx) return <>{children}</>;
  if (!ctx.vaga) return null;
  return createPortal(children, ctx.vaga);
}

export function CabecalhoDaTela({ user }: { user: User | null }) {
  const ctx = useContext(Contexto);
  const caminho = usePathname();
  const busca = useSearchParams().toString();
  const tela = telaDaRota(caminho, busca);
  const pedido = ctx?.pedido ?? null;

  const tituloDaAba = pedido?.titulo ?? tela?.nome ?? null;
  useEffect(() => {
    document.title = tituloDaAba
      ? `${tituloDaAba} · Pulo do Gato`
      : "Pulo do Gato";
  }, [tituloDaAba]);

  return (
    <header className="mb-4 lg:mb-6 flex flex-col gap-3 md:flex-row md:items-center md:justify-between print:hidden">
      <div className="min-w-0">
        {pedido ? (
          <>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
              {pedido.titulo}
            </h1>
            {pedido.subtitulo && (
              <p className="mt-0.5 text-sm text-muted-foreground">
                {pedido.subtitulo}
              </p>
            )}
          </>
        ) : (
          tela && (
            <nav
              aria-label="Você está em"
              className="flex items-center gap-1 text-sm text-muted-foreground"
            >
              {tela.grupo && (
                <>
                  <span>{tela.grupo}</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </>
              )}
              <span className="font-semibold text-foreground">{tela.nome}</span>
            </nav>
          )
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <div ref={ctx?.registrarVaga} className="contents" />
        {/* Sino e tema ja estao na barra fixa do celular; aqui, so no desktop. */}
        <div className="hidden lg:flex items-center gap-2">
          <NotificationBell user={user} />
          <ThemeToggle className="h-9 w-9 border bg-card" />
        </div>
        {/* No celular o "+" mora na barra inferior (components/BarraInferior.tsx);
            aqui ele so ocuparia uma linha inteira no topo de toda tela. */}
        <NovoLancamento className="hidden lg:inline-flex" />
      </div>
    </header>
  );
}
