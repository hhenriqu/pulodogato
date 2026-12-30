"use client";

import Link from "next/link";
import type { Route } from "next";
import { User } from "@supabase/supabase-js";
import { NotificationBell } from "@/components/ui/notifications";
import { IconeDoGato } from "@/components/Logo";
import { BotaoDePrivacidade } from "@/components/ds/privacidade";
import { AvatarDoUsuario } from "@/components/AvatarDoUsuario";
import { VagaDoMesNoCelular } from "@/components/CabecalhoDaTela";
import { usePerfilDoUsuario } from "@/lib/hooks/usePerfilDoUsuario";

interface DashboardHeaderProps {
  user: User | null;
  /** Mantidos por compatibilidade: o menu agora abre pelo "Mais" do dock. */
  isMobileMenuOpen?: boolean;
  setIsMobileMenuOpen?: (open: boolean) => void;
}

export function DashboardHeader({ user }: DashboardHeaderProps) {
  const perfil = usePerfilDoUsuario();
  return (
    <>
      {/*
        Mobile Header.

        `pt-safe px-safe` e o que impede o conteudo da barra de ir parar
        debaixo do relogio do iPhone (HMO-185): a caixa continua ancorada em
        `top-0` -- e tem que continuar, senao aparece uma faixa transparente
        acima dela -- mas o RECHEIO desce a altura do recorte. O fundo pinta a
        area do notch, o botao e o titulo ficam abaixo dela.

        A barra tem `h-16` declarado no lugar do `py-3` de antes. Com `py-3` a
        altura era 24px mais o que estivesse dentro, e "o que estivesse
        dentro" muda: `.device-mobile button` pede 44px de minimo, um icone
        maior mudaria de novo. O espacador do layout precisa saber essa altura
        de antemao, entao ela passa a ser declarada, nao consequencia.
      */}
      {/* REFORMULACAO 12/2026: cabecalho LEVE, direto sobre o canvas -- sem
          bloco solido cobrindo o topo. Gato + seletor de mes a esquerda; olho,
          sino e avatar a direita. O menu completo abre pelo "Mais" do dock. */}
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-background/85 backdrop-blur-md pt-safe px-safe">
        <div className="flex items-center justify-between gap-2 px-4 h-16">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link href={"/dashboard" as Route} aria-label="Início" className="shrink-0">
              <IconeDoGato className="size-9" />
            </Link>
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[15px] font-extrabold tracking-tight text-foreground">
                pulo do gato<span className="text-primary">.</span>
              </p>
              <VagaDoMesNoCelular />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <BotaoDePrivacidade />
            <NotificationBell user={user} />
            <Link
              href={"/dashboard/profile" as Route}
              aria-label="Meu perfil"
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <AvatarDoUsuario perfil={perfil} />
            </Link>
          </div>
        </div>
      </div>

      {/*
        O DESKTOP NAO TEM MAIS BARRA FIXA (redesenho de 12/2026). Ela tinha so
        o sino e o tema, ocupava 65px de toda tela e ficava vazia. Os dois foram
        para o cabecalho de linha unica dentro da area principal
        (components/CabecalhoDaTela.tsx), ao lado do "+ Novo lançamento". Por
        isso o espacador `app-header-offset` do layout agora e `lg:hidden`.
      */}
    </>
  );
}
