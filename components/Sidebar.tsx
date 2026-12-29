"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import type { Route } from "next";
import { usePathname, useSearchParams } from "next/navigation";
import { createClient } from "@/utils/supabase/client";
import { useSubscription } from "@/lib/hooks/useSubscription";
import { getPlanName } from "@/types/subscription";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import {
  ID_MENU_MOBILE,
  MobileMenuClose,
} from "@/components/MobileMenuChrome";
// O array dos itens e o filtro por plano moraram aqui dentro ate a HMO-284; o
// cabecalho daquele arquivo explica por que sairam. O item renderizado abaixo e
// o MESMO objeto dessa lista -- o submenu nao tem lista propria.
import {
  EntradaDoMenu,
  GrupoDeMenu,
  NavigationItem,
  ehGrupo,
  filtrarMenuAgrupado,
  grupoAberto,
  itemAtivoDoMenu,
  menuAgrupado,
  navigation,
} from "@/components/navegacao-do-menu";
import { propsSemPuxao } from "@/lib/puxar-para-atualizar";
import { cn } from "@/lib/utils";
import { User as UserType } from "@supabase/supabase-js";
import { ChevronDown, LogOut, Lock, Crown } from "lucide-react";

/** O que o cartao de perfil do rodape mostra: tudo do proprio usuario. */
interface PerfilDoRodape {
  nome: string;
  avatar: string | null;
}

/** As iniciais do nome, para o avatar sem foto ("Helio Moraes" -> "HM"). */
function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (primeira + ultima).toUpperCase();
}

interface SidebarProps {
  isMobileMenuOpen?: boolean;
  setIsMobileMenuOpen?: (open: boolean) => void;
}

export default function Sidebar({
  isMobileMenuOpen: externalMobileMenuOpen,
  setIsMobileMenuOpen: externalSetIsMobileMenuOpen,
}: SidebarProps = {}) {
  const [internalMobileMenuOpen, setInternalMobileMenuOpen] = useState(false);
  const [user, setUser] = useState<UserType | null>(null);
  // O nome e a foto do RODAPE vem do perfil do proprio usuario (`profiles`),
  // com o metadado do cadastro e o e-mail como recuo -- nunca um nome fixo.
  const [perfil, setPerfil] = useState<PerfilDoRodape | null>(null);

  // Use external state if provided, otherwise use internal state
  const isMobileMenuOpen = externalMobileMenuOpen ?? internalMobileMenuOpen;
  const setIsMobileMenuOpen =
    externalSetIsMobileMenuOpen ?? setInternalMobileMenuOpen;
  const pathname = usePathname();
  // A QUERY STRING, e nao so o caminho (HMO-423): "Contas de Investimento" e
  // `/dashboard/contas?tipo=investment`, a mesma rota de "Contas". Sem ler a
  // query, os dois itens acendem juntos em qualquer uma das duas telas.
  //
  // E por isso que o `<Sidebar />` vive dentro de um `<Suspense>` no layout do
  // painel. Aquela fronteira NAO e exigida hoje (medido: o `next build` passa
  // sem ela, porque o layout nao renderiza nada enquanto a autenticacao
  // carrega); o comentario de la diz por que ela fica.
  const busca = useSearchParams().toString();
  const { hasFeature, subscription, isPremium } = useSubscription(user);
  // QUAIS GRUPOS O USUARIO ABRIU OU FECHOU A MAO, por nome. O que NAO esta
  // aqui nao e "fechado": e "ainda nao mexi", e ai quem decide e a tela atual
  // (ver `grupoAberto`). Comecar com tudo fechado e um objeto vazio e nao uma
  // lista -- nao ha estado inicial a inventar, e o menu nao precisa de efeito
  // nenhum para se abrir no grupo certo depois de navegar.
  const [gruposMexidos, setGruposMexidos] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    // `createClient()` dentro de quem usa, e nao no corpo do componente: assim
    // o efeito nao ganha `supabase` como dependencia. Satisfazer a dependencia
    // sem isto so e seguro porque `utils/supabase/client.ts` reaproveita um
    // cliente por aba -- e esse e um detalhe de OUTRO arquivo, que este efeito
    // nao deveria ter que conhecer para nao entrar em laco.
    const getUser = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      setUser(user);
      if (!user) return;

      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const doCadastro =
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.name === "string" && meta.name) ||
        user.email?.split("@")[0] ||
        "";
      const avatarDoCadastro =
        typeof meta.avatar_url === "string" ? meta.avatar_url : null;
      setPerfil({ nome: doCadastro, avatar: avatarDoCadastro });

      // O perfil do app vence o metadado do cadastro: e ali que a pessoa troca
      // nome e foto (/dashboard/profile). Falhar aqui nao apaga o que ja esta
      // na tela -- o rodape fica com o nome do cadastro.
      const { data } = await supabase
        .from("profiles")
        .select("full_name, nickname, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (data) {
        setPerfil({
          nome: data.nickname || data.full_name || doCadastro,
          avatar: data.avatar_url || avatarDoCadastro,
        });
      }
    };
    getUser();
  }, []);

  const handleLogout = async () => {
    await createClient().auth.signOut();
    window.location.href = "/login";
  };

  // Função para verificar se item é premium mas usuário não tem acesso
  const isPremiumButNoAccess = (item: NavigationItem): boolean => {
    if (!item.isPremium && !item.requiredFeature) return false;

    // Se tem feature requerida, verificar se o usuário tem acesso
    if (item.requiredFeature) {
      return !hasFeature(item.requiredFeature);
    }

    // Se é premium mas usuário não é premium
    return !!(item.isPremium && !isPremium);
  };

  // As 8 entradas de primeiro nivel de `menuAgrupado` -- duas telas soltas e
  // seis grupos que abrem submenu, com as 29 telas dentro -- passadas pelo
  // filtro de plano (`filtrarMenuAgrupado` aplica `podeVerItem` item por item e
  // descarta o grupo que ficou vazio).
  const planoDoUsuario = subscription?.plan;
  const entradasDoMenu: readonly EntradaDoMenu[] =
    filtrarMenuAgrupado(menuAgrupado, planoDoUsuario);

  // O ITEM ATIVO E UM SO, e ele e o MAIS ESPECIFICO -- `itemAtivoDoMenu` tem a
  // regra e o porque. Calculado UMA vez para o menu inteiro: a decisao depende
  // de todos os `href` juntos (quem ganha de quem), e nao e coisa que cada
  // linha possa responder sozinha olhando so o proprio `href`.
  const hrefAtivo = itemAtivoDoMenu(
    navigation.map((item) => item.href),
    pathname,
    busca
  );

  // ABERTO OU FECHADO e regra PURA, e ela mora em `grupoAberto` (o cabecalho
  // dela tem o porque de cada metade). Aqui fica so a fiacao: o mapa do
  // `useState` e o item ativo entram, e o booleano sai.
  const estaAberto = (grupo: GrupoDeMenu) =>
    grupoAberto(grupo, gruposMexidos, hrefAtivo);

  // O `!grupoAberto(...)` le o mapa que o React entrega ao atualizador, e nao o
  // `gruposMexidos` fechado nesta renderizacao: dois cliques no mesmo quadro
  // (ou em dois grupos diferentes) leriam um mapa velho e um deles se perderia.
  const alternarGrupo = (grupo: GrupoDeMenu) =>
    setGruposMexidos((mexidos) => ({
      ...mexidos,
      [grupo.nome]: !grupoAberto(grupo, mexidos, hrefAtivo),
    }));

  /**
   * UMA LINHA DE TELA, de primeiro nivel ou de dentro de submenu.
   *
   * Esta funcao existe porque o markup do item estava ESCRITO DUAS VEZES neste
   * arquivo (uma no menu de desktop, uma na gaveta do celular) e o submenu
   * acrescentaria uma terceira e uma quarta copia. Duas copias do selo premium
   * e do cadeado divergem na primeira vez que alguem mexer numa delas -- e o
   * celular e o lado que ninguem olha.
   *
   * `recuado` e a unica diferenca entre o item solto e o item de dentro do
   * grupo: ele ganha recuo para a esquerda alinhar com o rotulo do grupo.
   */
  const linhaDoItem = (
    item: NavigationItem,
    { recuado = false, aoClicar }: { recuado?: boolean; aoClicar?: () => void }
  ) => {
    const ativo = item.href === hrefAtivo;
    const semAcesso = isPremiumButNoAccess(item);

    return (
      <Link
        key={item.href}
        href={item.href as Route}
        onClick={aoClicar}
        aria-current={ativo ? "page" : undefined}
        className={cn(
          // O ATIVO E UMA PILL SUAVE, igual em toda linha (redesenho de
          // 12/2026): fundo `primary-soft`, texto e icone `primary`, sem borda.
          // Reformulacao 12/2026: o item ativo e uma pilula BRANCA com sombra
          // leve e texto cobalto -- sem borda grossa em volta. Dentro de um
          // grupo, o item ativo fica so em cobalto, com o fio a esquerda.
          ativo && !recuado
            ? "bg-card text-primary font-semibold shadow-sm"
            : ativo && recuado
              ? "text-primary font-semibold"
              : "text-foreground/75 hover:bg-card/70 hover:text-foreground",
          "group flex items-center py-2 text-sm font-medium rounded-xl transition-colors",
          recuado ? "ml-[22px] border-l border-border pl-4 pr-3 text-[13px] rounded-l-none" : "px-3"
        )}
      >
        <item.icon
          className={cn(
            ativo ? "text-primary" : "text-muted-foreground group-hover:text-foreground",
            recuado ? "hidden" : "mr-3 h-[18px] w-[18px]",
            "flex-shrink-0"
          )}
          aria-hidden="true"
        />
        <span className={cn("flex-1", semAcesso && "text-muted-foreground")}>
          {item.name}
        </span>
        <div className="flex items-center gap-1 ml-auto">
          {item.isPremium && (
            <Crown
              className={cn(
                "h-3 w-3",
                semAcesso ? "text-muted-foreground" : "text-warning"
              )}
            />
          )}
          {semAcesso && <Lock className="h-3 w-3 text-muted-foreground" />}
        </div>
      </Link>
    );
  };

  /**
   * O MENU INTEIRO: as entradas de primeiro nivel, com os submenus abertos.
   *
   * O rotulo do grupo e um `<button>`, nao um link: ele nao navega (o grupo nao
   * tem `href` -- ver `GrupoDeMenu`), e por isso tambem nao recebe marcacao de
   * ativo. Quem diz "a tela que voce esta vendo esta aqui dentro" e o item
   * marcado la dentro, com o grupo aberto.
   *
   * O submenu FECHADO nao e renderizado -- nao e `hidden`, nao existe no DOM. Um
   * `hidden` deixaria os 29 links no HTML, e o leitor de tela anunciaria um menu
   * de 29 itens para quem ve 8 (`hidden-no-html-nao-some-do-texto`).
   */
  const menuRenderizado = (aoNavegar?: () => void) =>
    entradasDoMenu.map((entrada) => {
      if (!ehGrupo(entrada)) {
        return linhaDoItem(entrada, { aoClicar: aoNavegar });
      }

      const aberto = estaAberto(entrada);
      const idDoSubmenu = `submenu-${entrada.nome}`;
      // O grupo que contem a tela aberta ganha a mesma pilula branca do item
      // ativo -- e o que o mockup mostra em "Movimentações" > "Finanças
      // Pessoais". Continua sendo um botao (abre/fecha), nao um link.
      const contemAtivo = entrada.itens.some((i) => i.href === hrefAtivo);

      return (
        <div key={entrada.nome}>
          <button
            type="button"
            onClick={() => alternarGrupo(entrada)}
            aria-expanded={aberto}
            aria-controls={idDoSubmenu}
            className={cn(
              "group flex w-full items-center px-3 py-2 text-sm font-medium rounded-xl transition-colors",
              contemAtivo
                ? "bg-card text-primary font-semibold shadow-sm"
                : "text-foreground/75 hover:bg-card/70 hover:text-foreground"
            )}
          >
            <entrada.icon
              className={cn(
                "mr-3 flex-shrink-0 h-[18px] w-[18px]",
                contemAtivo
                  ? "text-primary"
                  : "text-muted-foreground group-hover:text-foreground"
              )}
              aria-hidden="true"
            />
            <span className="flex-1 text-left">{entrada.nome}</span>
            <ChevronDown
              className={cn(
                "h-4 w-4 flex-shrink-0 text-muted-foreground transition-transform",
                aberto && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>
          {aberto && (
            <div id={idDoSubmenu} className="mt-0.5 mb-1 space-y-0.5">
              {entrada.itens.map((item) =>
                linhaDoItem(item, { recuado: true, aoClicar: aoNavegar })
              )}
            </div>
          )}
        </div>
      );
    });

  /**
   * O RODAPE DO MENU: cartao de perfil (avatar, nome, plano) e o "Sair".
   *
   * O plano mora SO aqui desde o redesenho de 12/2026 -- o selo "Gratuito"
   * aparecia debaixo do logo E no cabecalho das telas, duas vezes por tela.
   * Nome e foto sao os do proprio usuario (`perfil`); enquanto o perfil nao
   * chega, o cartao mostra so o plano, e nunca um nome de exemplo.
   */
  const rodape = (
    <div className="flex-shrink-0 space-y-1 px-3 pb-3 pt-3 border-t border-border/70">
      <Link
        href={"/dashboard/profile" as Route}
        onClick={() => setIsMobileMenuOpen(false)}
        className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-card/70"
      >
        {perfil?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={perfil.avatar}
            alt=""
            className="h-9 w-9 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary"
          >
            {perfil ? iniciais(perfil.nome) : ""}
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-semibold text-foreground">
            {perfil?.nome || "Meu perfil"}
          </span>
          {subscription?.plan && (
            <span className="block truncate text-xs text-muted-foreground">
              Plano {getPlanName(subscription.plan)}
            </span>
          )}
        </span>
      </Link>
      <button
        onClick={handleLogout}
        className="group flex w-full items-center px-3 py-2 text-sm font-medium text-muted-foreground rounded-xl hover:bg-card/70 hover:text-foreground transition-colors"
      >
        <LogOut className="mr-3 h-[18px] w-[18px] text-muted-foreground group-hover:text-foreground" />
        Sair
      </button>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      {/* 216px de largura (reformulacao 12/2026); o `lg:pl-[216px]` do
          layout do painel e a outra ponta deste numero. */}
      {/* Reformulacao 12/2026: 216px, integrado ao canvas -- sem fundo branco
          nem borda separando o menu do conteudo. */}
      <div className="hidden lg:flex lg:w-[216px] lg:flex-col lg:fixed lg:inset-y-0 pl-safe">
        <div className="flex flex-col flex-grow pt-[calc(1.5rem_+_var(--safe-top))] pb-[var(--safe-bottom)] bg-background overflow-y-auto">
          <div className="flex flex-col flex-shrink-0 px-4">
            <Logo />
          </div>

          {/* O MESMO menu da gaveta do celular, pelo mesmo `menuRenderizado`
              (HMO-423). O markup do item era copiado aqui e la, e o submenu
              dobraria as copias para quatro. */}
          <nav className="mt-8 flex-1 px-2.5 space-y-0.5">{menuRenderizado()}</nav>

          {rodape}
        </div>
      </div>

      {/* Mobile Sidebar */}
      <div
        // Puxar para atualizar nao vale aqui dentro (HMO-206). Rolar a lista
        // de itens abaixo era lido como puxao no topo da pagina -- a pagina
        // atras da gaveta esta sempre em scroll 0 -- e recarregava o app no
        // meio da navegacao.
        //
        // O marcador vai na raiz que contem o VEU e o painel, e nao so na
        // lista que rola: o X, o rodape com "Sair" e o proprio veu ficam fora
        // dela, e numa tela alta a lista pode nem transbordar.
        //
        // Com o menu fechado isto nao desliga nada: o `pointer-events-none`
        // abaixo tira esta subarvore inteira do teste de toque, entao ela nem
        // aparece no caminho do gesto.
        {...propsSemPuxao()}
        className={cn(
          "lg:hidden fixed inset-0 flex z-50",
          isMobileMenuOpen ? "pointer-events-auto" : "pointer-events-none"
        )}
      >
        <div
          className={cn(
            // Veu do menu mobile: escurece o conteudo atras nos dois temas,
            // entao e preto com opacidade em vez de token.
            "fixed inset-0 bg-black/60 transition-opacity",
            isMobileMenuOpen ? "opacity-100" : "opacity-0"
          )}
          onClick={() => setIsMobileMenuOpen(false)}
        />

        {/* "Mais" do dock abre o menu como FOLHA DE BAIXO (reformulacao
            12/2026), com todos os grupos e o "Sair". */}
        <div
          id={ID_MENU_MOBILE}
          role="dialog"
          aria-modal="true"
          aria-label="Menu"
          className={cn(
            "absolute inset-x-0 bottom-0 flex h-[min(85dvh,760px)] w-full flex-col rounded-t-3xl bg-card shadow-elevada transition-transform duration-300 px-safe",
            isMobileMenuOpen ? "translate-y-0" : "translate-y-full"
          )}
        >
          <span aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-border" />
          {/*
            O X mora DENTRO do painel (ver components/MobileMenuChrome.tsx). Ele
            ficava fora, empurrado para depois da borda direita por margem
            negativa, e reaparecia sobre o hamburguer do header sempre que a
            gaveta fechava -- a HMO-161.
          */}
          <MobileMenuClose
            aberto={isMobileMenuOpen}
            onClose={() => setIsMobileMenuOpen(false)}
          />

          {/* O recorte do topo entra somado aos 1.25rem: a gaveta e `fixed
              inset-0`, entao ela tambem comeca em y=0, debaixo do relogio do
              iPhone -- o "PulodoGato" do menu saia no mesmo lugar em que saia
              o do header (HMO-185). O de baixo afasta o botao "Sair" da barra
              de gesto. */}
          <div className="flex-1 h-0 min-h-0 pt-3 pb-2 overflow-y-auto overscroll-contain">
            <div className="flex flex-shrink-0 items-center justify-between gap-2 px-5 pr-16">
              <Logo />
              {/* O tema mora aqui no celular: o cabecalho fixo ficou so com
                  olho, sino e avatar. */}
              <ThemeToggle className="h-9 w-9 rounded-full border bg-card" />
            </div>

            {/* Aqui o clique no ITEM fecha a gaveta, e o clique no ROTULO do
                grupo NAO: abrir submenu nao e navegar, e fechar a gaveta no
                primeiro clique faria o submenu abrir atras do veu -- o usuario
                tocaria no grupo e a gaveta sumiria sem ele ter ido a lugar
                nenhum. Quem sabe dessa diferenca e o `menuRenderizado`: ele
                passa o `aoNavegar` so para a linha de tela. */}
            <nav className="mt-5 px-3 space-y-0.5">
              {menuRenderizado(() => setIsMobileMenuOpen(false))}
            </nav>
          </div>

          <div className="pb-[var(--safe-bottom)]">{rodape}</div>
        </div>
      </div>
    </>
  );
}
