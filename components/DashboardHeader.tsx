"use client";

import { User } from "@supabase/supabase-js";
import { NotificationBell } from "@/components/ui/notifications";
import { MobileMenuToggle } from "@/components/MobileMenuChrome";
import { ThemeToggle } from "@/components/ThemeToggle";
import { IconeDoGato } from "@/components/Logo";

interface DashboardHeaderProps {
  user: User | null;
  isMobileMenuOpen: boolean;
  setIsMobileMenuOpen: (open: boolean) => void;
}

export function DashboardHeader({
  user,
  isMobileMenuOpen,
  setIsMobileMenuOpen,
}: DashboardHeaderProps) {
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
      <div className="lg:hidden fixed top-0 left-0 right-0 z-40 bg-card border-b pt-safe px-safe">
        <div className="flex items-center justify-between px-4 h-16">
          <MobileMenuToggle
            aberto={isMobileMenuOpen}
            onToggle={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          />

          <div className="flex items-center gap-2">
            <IconeDoGato className="h-[28px] w-[28px]" />
            <span className="text-base font-extrabold tracking-tight text-foreground">
              pulo do gato<span className="text-primary">.</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <ThemeToggle className="size-9" />
            <NotificationBell user={user} />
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
