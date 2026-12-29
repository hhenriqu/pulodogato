"use client";

import {
  createContext,
  ReactNode,
  useCallback,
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
import { BuscaRapida } from "@/components/BuscaRapida";
import { BotaoDePrivacidade } from "@/components/ds/privacidade";
import { cn } from "@/lib/utils";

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
  /** Mostra a trilha ("Planejamento ›") acima do titulo grande. */
  migalha?: boolean;
  /**
   * O titulo visivel vem da tela, por `JuntoAoTitulo` (o Inicio usa o proprio
   * seletor "< Dezembro de 2026 >" como titulo). O `titulo` vira so o da aba
   * e o do leitor de tela.
   */
  tituloProprio?: boolean;
  /** No celular o titulo some (o Inicio abre direto no Hero). */
  ocultarNoCelular?: boolean;
}

/**
 * As VAGAS do cabecalho. Cada uma e um no do DOM onde a tela desenha, por
 * portal, o que e dela:
 *
 *  - `vaga`        a direita, antes dos botoes redondos (Importar, abas...);
 *  - `vagaTitulo`  colada ao titulo ("< Dezembro de 2026 >");
 *  - `vagaMovel`   no cabecalho fixo do celular, sob o nome do app;
 *  - `vagaCta`     o botao primario. Se a tela poe um CTA proprio ("+ Nova
 *                  conta"), o "+ Novo lançamento" padrao sai -- UM botao
 *                  primario por tela.
 */
interface ContextoDoCabecalho {
  pedido: TituloPedido | null;
  pedir: (pedido: TituloPedido | null) => void;
  vaga: HTMLElement | null;
  registrarVaga: (el: HTMLElement | null) => void;
  vagaTitulo: HTMLElement | null;
  registrarVagaTitulo: (el: HTMLElement | null) => void;
  vagaMovel: HTMLElement | null;
  registrarVagaMovel: (el: HTMLElement | null) => void;
  vagaCta: HTMLElement | null;
  registrarVagaCta: (el: HTMLElement | null) => void;
  vagaSubtitulo: HTMLElement | null;
  registrarVagaSubtitulo: (el: HTMLElement | null) => void;
  ctasProprios: number;
  contarCta: (delta: number) => void;
}

const Contexto = createContext<ContextoDoCabecalho | null>(null);

export function ProvedorDoCabecalho({ children }: { children: ReactNode }) {
  const [pedido, pedir] = useState<TituloPedido | null>(null);
  const [vaga, registrarVaga] = useState<HTMLElement | null>(null);
  const [vagaTitulo, registrarVagaTitulo] = useState<HTMLElement | null>(null);
  const [vagaMovel, registrarVagaMovel] = useState<HTMLElement | null>(null);
  const [vagaCta, registrarVagaCta] = useState<HTMLElement | null>(null);
  const [vagaSubtitulo, registrarVagaSubtitulo] = useState<HTMLElement | null>(null);
  const [ctasProprios, setCtas] = useState(0);
  const contarCta = useCallback((delta: number) => setCtas((n) => n + delta), []);
  const valor = useMemo(
    () => ({
      pedido,
      pedir,
      vaga,
      registrarVaga,
      vagaTitulo,
      registrarVagaTitulo,
      vagaMovel,
      registrarVagaMovel,
      vagaCta,
      registrarVagaCta,
      vagaSubtitulo,
      registrarVagaSubtitulo,
      ctasProprios,
      contarCta,
    }),
    [pedido, vaga, vagaTitulo, vagaMovel, vagaCta, vagaSubtitulo, ctasProprios, contarCta]
  );
  return <Contexto.Provider value={valor}>{children}</Contexto.Provider>;
}

/**
 * Pede o titulo grande no cabecalho enquanto a tela estiver montada. Ao sair,
 * devolve o titulo da rota -- senao a tela seguinte herdaria o da anterior.
 *
 * So TEXTO aqui (titulo e subtitulo): um no React mudaria a cada render e o
 * efeito pediria de novo para sempre. Conteudo rico vai por portal --
 * `JuntoAoTitulo` e `SubtituloDoCabecalho`.
 */
export function useTituloDaTela(
  titulo: string,
  subtitulo?: string,
  opcoes: { migalha?: boolean; ocultarNoCelular?: boolean; tituloProprio?: boolean } = {}
) {
  const ctx = useContext(Contexto);
  const pedir = ctx?.pedir;
  const { migalha, ocultarNoCelular, tituloProprio } = opcoes;
  useEffect(() => {
    if (!pedir) return;
    pedir({ titulo, subtitulo, migalha, ocultarNoCelular, tituloProprio });
  }, [pedir, titulo, subtitulo, migalha, ocultarNoCelular, tituloProprio]);
  useEffect(() => {
    if (!pedir) return;
    return () => pedir(null);
  }, [pedir]);
}

function portalPara(
  ctx: ContextoDoCabecalho | null,
  alvo: HTMLElement | null,
  children: ReactNode
) {
  if (!ctx) return <>{children}</>;
  if (!alvo) return null;
  return createPortal(children, alvo);
}

/**
 * Desenha os filhos na vaga de controles do cabecalho (a direita, antes dos
 * botoes redondos). Fora do layout do painel desenha no proprio lugar.
 */
export function AcoesDoCabecalho({ children }: { children: ReactNode }) {
  const ctx = useContext(Contexto);
  return portalPara(ctx, ctx?.vaga ?? null, children);
}

/** Uma linha rica sob o titulo ("Faltam 3 dias · ● 2 vencidas"). */
export function SubtituloDoCabecalho({ children }: { children: ReactNode }) {
  const ctx = useContext(Contexto);
  return portalPara(ctx, ctx?.vagaSubtitulo ?? null, children);
}

/** Colado ao titulo (o seletor de mes inline). */
export function JuntoAoTitulo({ children }: { children: ReactNode }) {
  const ctx = useContext(Contexto);
  return portalPara(ctx, ctx?.vagaTitulo ?? null, children);
}

/**
 * O seletor de mes da tela: ao lado do titulo no desktop e no cabecalho fixo
 * do celular. `render(curto)` e chamado duas vezes -- as duas copias leem o
 * MESMO estado da tela, entao nao divergem.
 */
export function MesNoCabecalho({
  render,
}: {
  render: (onde: "desktop" | "celular") => ReactNode;
}) {
  const ctx = useContext(Contexto);
  if (!ctx) return <>{render("desktop")}</>;
  return (
    <>
      {ctx.vagaTitulo &&
        createPortal(<div className="hidden lg:flex">{render("desktop")}</div>, ctx.vagaTitulo)}
      {ctx.vagaMovel &&
        createPortal(<div className="lg:hidden">{render("celular")}</div>, ctx.vagaMovel)}
    </>
  );
}

/** O botao primario PROPRIO da tela; tira o "+ Novo lançamento" padrao. */
export function CtaDoCabecalho({ children }: { children: ReactNode }) {
  const ctx = useContext(Contexto);
  const contar = ctx?.contarCta;
  useEffect(() => {
    if (!contar) return;
    contar(1);
    return () => contar(-1);
  }, [contar]);
  return portalPara(ctx, ctx?.vagaCta ?? null, children);
}

/** A vaga do mes no cabecalho fixo do celular (components/DashboardHeader.tsx). */
export function VagaDoMesNoCelular() {
  const ctx = useContext(Contexto);
  return <div ref={ctx?.registrarVagaMovel} className="contents" />;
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

  const trilha = tela?.grupo ? (
    <nav
      aria-label="Você está em"
      className="mb-1 flex items-center gap-1 text-[13px] text-muted-foreground"
    >
      <span>{tela.grupo}</span>
      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
    </nav>
  ) : null;

  return (
    <header
      className={cn(
        "mb-5 flex flex-col gap-3 lg:mb-7 lg:flex-row lg:items-start lg:justify-between print:hidden",
        pedido?.ocultarNoCelular && "max-lg:mb-0 max-lg:gap-0"
      )}
    >
      <div className={cn("min-w-0", pedido?.ocultarNoCelular && "max-lg:hidden")}>
        {pedido ? (
          <>
            {pedido.migalha && trilha}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1
                className={cn(
                  "text-2xl font-bold tracking-tight text-foreground lg:text-[28px]",
                  pedido.tituloProprio && "sr-only"
                )}
              >
                {pedido.titulo}
              </h1>
              <div ref={ctx?.registrarVagaTitulo} className="contents" />
            </div>
            {pedido.subtitulo && (
              <p className="mt-1 text-sm text-muted-foreground">
                {pedido.subtitulo}
              </p>
            )}
            <div ref={ctx?.registrarVagaSubtitulo} className="contents" />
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
              <div ref={pedido ? undefined : ctx?.registrarVagaTitulo} className="contents" />
            </nav>
          )
        )}
      </div>

      <div
        className={cn(
          "flex flex-wrap items-center gap-2 lg:justify-end",
          pedido?.ocultarNoCelular && "max-lg:hidden"
        )}
      >
        <div ref={ctx?.registrarVaga} className="contents" />
        {/* Os botoes redondos: no celular eles moram no cabecalho fixo. */}
        <div className="hidden lg:flex items-center gap-2">
          <BuscaRapida />
          <BotaoDePrivacidade />
          <NotificationBell user={user} />
          <ThemeToggle className="h-9 w-9 rounded-full border bg-card shadow-sm" />
        </div>
        <div ref={ctx?.registrarVagaCta} className="contents" />
        {/* No celular o "+" mora no dock (components/BarraInferior.tsx). */}
        {(ctx?.ctasProprios ?? 0) === 0 && (
          <NovoLancamento className="hidden lg:inline-flex" />
        )}
      </div>
    </header>
  );
}
