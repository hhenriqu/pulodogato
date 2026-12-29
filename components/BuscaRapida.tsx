"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Route } from "next";
import { CornerDownLeft, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { navigation } from "@/components/navegacao-do-menu";
import { cn } from "@/lib/utils";

/**
 * BUSCA RAPIDA (Ctrl+K / Cmd+K): pular para qualquer tela do app.
 *
 * Le a lista PLANA do menu (`navigation`), a mesma que decide o item ativo --
 * nao uma segunda lista de telas. Busca por nome, sem acento e sem caixa.
 */
function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function BuscaRapida({ className }: { className?: string }) {
  const [aberto, setAberto] = useState(false);
  const [termo, setTermo] = useState("");
  const [indice, setIndice] = useState(0);
  const router = useRouter();
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const atalho = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setAberto((a) => !a);
      }
    };
    window.addEventListener("keydown", atalho);
    return () => window.removeEventListener("keydown", atalho);
  }, []);

  useEffect(() => {
    if (aberto) {
      setTermo("");
      setIndice(0);
    }
  }, [aberto]);

  const achados = useMemo(() => {
    const t = normalizar(termo.trim());
    const unicos = navigation.filter(
      (item, i, todos) => todos.findIndex((o) => o.href === item.href) === i
    );
    return t ? unicos.filter((i) => normalizar(i.name).includes(t)) : unicos;
  }, [termo]);

  const ir = (href: string) => {
    setAberto(false);
    router.push(href as Route);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        aria-label="Busca rápida (Ctrl+K)"
        title="Busca rápida (Ctrl+K)"
        className={cn(
          "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-card text-foreground/80 shadow-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          className
        )}
      >
        <Search className="h-[18px] w-[18px]" />
      </button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent
          className="top-[15vh] translate-y-0 gap-0 overflow-hidden rounded-3xl p-0 sm:max-w-lg"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            campo.current?.focus();
          }}
        >
          <DialogTitle className="sr-only">Busca rápida</DialogTitle>
          <DialogDescription className="sr-only">
            Digite o nome de uma tela e tecle Enter para abrir.
          </DialogDescription>
          <div className="flex items-center gap-2 border-b border-divisoria px-4">
            <Search className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <input
              ref={campo}
              value={termo}
              onChange={(e) => {
                setTermo(e.target.value);
                setIndice(0);
              }}
              onKeyDown={(e) => {
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  setIndice((i) => Math.min(i + 1, achados.length - 1));
                } else if (e.key === "ArrowUp") {
                  e.preventDefault();
                  setIndice((i) => Math.max(i - 1, 0));
                } else if (e.key === "Enter" && achados[indice]) {
                  e.preventDefault();
                  ir(achados[indice].href);
                }
              }}
              placeholder="Ir para…"
              aria-label="Buscar tela"
              className="h-12 w-full border-0 bg-transparent px-0 text-sm focus:ring-0"
            />
            <kbd className="hidden rounded-md border px-1.5 py-0.5 text-[10px] text-muted-foreground sm:inline">
              Esc
            </kbd>
          </div>
          <ul role="listbox" className="max-h-[50vh] overflow-y-auto p-2">
            {achados.length === 0 && (
              <li className="px-3 py-6 text-center text-sm text-muted-foreground">
                Nenhuma tela com esse nome.
              </li>
            )}
            {achados.map((item, i) => (
              <li key={item.href} role="option" aria-selected={i === indice}>
                <button
                  type="button"
                  onMouseEnter={() => setIndice(i)}
                  onClick={() => ir(item.href)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm",
                    i === indice ? "bg-primary-soft text-primary" : "text-foreground"
                  )}
                >
                  <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="flex-1">{item.name}</span>
                  {i === indice && <CornerDownLeft className="h-3.5 w-3.5" aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  );
}
