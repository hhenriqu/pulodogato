"use client";

import { cn } from "@/lib/utils";
import { iniciaisDoNome, PerfilDoUsuario } from "@/lib/hooks/usePerfilDoUsuario";

/** Avatar circular: a foto do perfil, ou as iniciais do nome real. */
export function AvatarDoUsuario({
  perfil,
  className,
}: {
  perfil: PerfilDoUsuario | null;
  className?: string;
}) {
  if (perfil?.avatar) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={perfil.avatar}
        alt=""
        className={cn("h-9 w-9 shrink-0 rounded-full object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-xs font-bold text-primary",
        className
      )}
    >
      {perfil ? iniciaisDoNome(perfil.nome) : ""}
    </span>
  );
}
