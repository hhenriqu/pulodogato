"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/utils/supabase/client";

/**
 * Nome e foto do PROPRIO usuario, para o rodape do menu e o avatar do
 * cabecalho do celular. Nunca um nome de exemplo: enquanto o perfil nao
 * chega, `perfil` e null e quem desenha mostra so as iniciais vazias.
 *
 * Saiu de dentro do Sidebar (reformulacao 12/2026) porque o avatar agora
 * aparece tambem no cabecalho do celular.
 */
export interface PerfilDoUsuario {
  nome: string;
  avatar: string | null;
}

export function iniciaisDoNome(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0] ?? "";
  const ultima = partes.length > 1 ? partes[partes.length - 1][0] ?? "" : "";
  return (primeira + ultima).toUpperCase();
}

export function usePerfilDoUsuario(): PerfilDoUsuario | null {
  const [perfil, setPerfil] = useState<PerfilDoUsuario | null>(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user || !vivo) return;
      const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
      const doCadastro =
        (typeof meta.full_name === "string" && meta.full_name) ||
        (typeof meta.name === "string" && meta.name) ||
        user.email?.split("@")[0] ||
        "";
      const avatarDoCadastro =
        typeof meta.avatar_url === "string" ? meta.avatar_url : null;
      setPerfil({ nome: doCadastro, avatar: avatarDoCadastro });

      const { data } = await supabase
        .from("profiles")
        .select("full_name, nickname, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      if (data && vivo) {
        setPerfil({
          nome: data.nickname || data.full_name || doCadastro,
          avatar: data.avatar_url || avatarDoCadastro,
        });
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  return perfil;
}
