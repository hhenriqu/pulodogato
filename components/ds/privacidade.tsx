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
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * MODO PRIVACIDADE GLOBAL -- o olho do cabecalho (reformulacao 12/2026).
 *
 * Ligado, todo valor em dinheiro vira "R$ •••••". Ha dois caminhos, e os dois
 * sao necessarios:
 *
 *  1. `PrivacyValue`, para o valor que a tela marca explicitamente;
 *  2. `MascaraDeValores`, que cobre os ~400 pontos do app que formatam moeda
 *     com o proprio `Intl` -- sem ela, "100% dos valores" seria uma promessa
 *     dependente de alguem lembrar de trocar cada um.
 *
 * COMO A MASCARA CONVIVE COM O REACT
 * ----------------------------------
 * Ela so troca o `nodeValue` de NOS DE TEXTO e guarda o original num mapa. O
 * React nunca le o texto do DOM para comparar (compara as props), e quando um
 * valor muda ele escreve o texto novo no mesmo no -- o observador ve a
 * mutacao, guarda o novo original e mascara de novo. Desligar devolve o
 * original de cada no. Campos de formulario nao sao nos de texto e ficam fora.
 */

const CHAVE = "pulodogato:privacidade";

interface ContextoDePrivacidade {
  privado: boolean;
  alternar: () => void;
}

const Contexto = createContext<ContextoDePrivacidade>({
  privado: false,
  alternar: () => {},
});

export const MASCARA = "R$ •••••";

/** "R$ 1.234,56", "-R$ 10,00", "+R$ 937,37", "R$ 3 mil", "R$ 1,2 mi". */
const PADRAO_DE_MOEDA =
  /[+\-−]?\s?R\$\s?[+\-−]?\s?\d[\d.]*(?:,\d+)?(?:\s?(?:mil|mi|bi|k))?/g;

export function mascararTexto(texto: string): string {
  return texto.replace(PADRAO_DE_MOEDA, MASCARA);
}

export function ProvedorDePrivacidade({ children }: { children: ReactNode }) {
  const [privado, setPrivado] = useState(false);

  useEffect(() => {
    try {
      setPrivado(window.localStorage.getItem(CHAVE) === "1");
    } catch {
      /* sem localStorage (modo anonimo antigo): fica visivel */
    }
  }, []);

  const alternar = useCallback(() => {
    setPrivado((atual) => {
      const novo = !atual;
      try {
        window.localStorage.setItem(CHAVE, novo ? "1" : "0");
      } catch {
        /* ignora */
      }
      return novo;
    });
  }, []);

  useEffect(() => {
    const raiz = document.documentElement;
    if (privado) raiz.dataset.privado = "1";
    else delete raiz.dataset.privado;
  }, [privado]);

  const valor = useMemo(() => ({ privado, alternar }), [privado, alternar]);
  return (
    <Contexto.Provider value={valor}>
      {children}
      <MascaraDeValores ativa={privado} />
    </Contexto.Provider>
  );
}

export function usePrivacidade() {
  return useContext(Contexto);
}

/** Um valor que respeita o olho global. */
export function PrivacyValue({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { privado } = usePrivacidade();
  return (
    <span data-privacidade="valor" className={cn("tabular-nums", className)}>
      {privado ? MASCARA : children}
    </span>
  );
}

/** O botao circular do olho, para o cabecalho. */
export function BotaoDePrivacidade({ className }: { className?: string }) {
  const { privado, alternar } = usePrivacidade();
  const Icone = privado ? EyeOff : Eye;
  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={privado}
      aria-label={privado ? "Mostrar valores" : "Ocultar valores"}
      title={privado ? "Mostrar valores" : "Ocultar valores"}
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border bg-card text-foreground/80 shadow-sm transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className
      )}
    >
      <Icone className="h-[18px] w-[18px]" />
    </button>
  );
}

const PULAR = new Set(["SCRIPT", "STYLE", "TEXTAREA", "INPUT", "OPTION", "NOSCRIPT"]);

function MascaraDeValores({ ativa }: { ativa: boolean }) {
  useEffect(() => {
    if (!ativa) return;

    const originais = new Map<Text, string>();
    const escritos = new WeakMap<Text, string>();

    const tratar = (no: Text) => {
      const pai = no.parentElement;
      if (!pai || PULAR.has(pai.tagName)) return;
      if (pai.closest("[data-privacidade='mostrar']")) return;
      const atual = no.nodeValue ?? "";
      if (escritos.get(no) === atual) return; // a mutacao foi nossa
      PADRAO_DE_MOEDA.lastIndex = 0;
      if (!PADRAO_DE_MOEDA.test(atual)) {
        originais.delete(no);
        return;
      }
      originais.set(no, atual);
      const mascarado = mascararTexto(atual);
      escritos.set(no, mascarado);
      no.nodeValue = mascarado;
    };

    const varrer = (raiz: Node) => {
      if (raiz.nodeType === Node.TEXT_NODE) {
        tratar(raiz as Text);
        return;
      }
      const andador = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
      let no = andador.nextNode();
      while (no) {
        tratar(no as Text);
        no = andador.nextNode();
      }
    };

    varrer(document.body);

    const observador = new MutationObserver((mutacoes) => {
      for (const m of mutacoes) {
        if (m.type === "characterData") tratar(m.target as Text);
        else m.addedNodes.forEach(varrer);
      }
    });
    observador.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    return () => {
      observador.disconnect();
      originais.forEach((original, no) => {
        if (no.isConnected && escritos.get(no) === no.nodeValue) {
          no.nodeValue = original;
        }
      });
    };
  }, [ativa]);

  return null;
}
