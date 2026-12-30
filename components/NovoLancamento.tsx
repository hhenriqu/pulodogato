"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrigemDaTela } from "@/lib/hooks/useOrigemDaTela";
import { cn } from "@/lib/utils";
import {
  TIPOS_DE_LANCAMENTO,
  UnifiedLaunchModal,
} from "@/components/ds/UnifiedLaunchModal";

/**
 * O UNICO "+ Novo lançamento" DO APP (redesenho de 12/2026).
 *
 * Eram tres botoes concorrentes no topo de Finanças Pessoais (Nova Receita,
 * Nova Despesa, Transferência) e um quarto na tela inicial. Agora e um botao so,
 * no cabecalho de toda tela, que abre um seletor com tres abas.
 *
 * O SELETOR NAO TEM FORMULARIO PROPRIO, e isso e de proposito: os tres
 * formularios ja existem (`/dashboard/movimentacoes/despesa`, `/receita` e a
 * transferencia), com validacao, rateio, parcelamento e fila offline. Um
 * segundo formulario aqui seria uma segunda versao de cada regra. O seletor
 * escolhe O QUE lancar e leva ao formulario certo, com a tela de origem para o
 * "salvar" voltar aonde a pessoa estava (`comOrigem`).
 *
 * UM TOQUE A MENOS (avaliacao de UX, 12/2026). O seletor era de abas + botao
 * "Lançar despesa": tres toques ate o formulario. Agora cada tipo e um botao
 * grande que ja leva ao formulario. E nas telas de Despesas, Receitas e
 * Transferências -- onde o tipo ja e obvio -- o botao vai direto, sem seletor;
 * isso tambem substitui o segundo botao azul ("Nova Despesa") que aquelas telas
 * tinham ao lado deste.
 *
 * `variante="barra"` e o "+" redondo do meio da barra inferior do celular
 * (components/BarraInferior.tsx); o do cabecalho so aparece do `lg` para cima.
 */
const TIPOS = TIPOS_DE_LANCAMENTO;

type TipoDoLancamento = (typeof TIPOS)[number]["id"];

/** O tipo que a tela atual ja deixa obvio, ou `null` nas demais telas. */
function tipoDaTela(caminho: string): TipoDoLancamento | null {
  if (caminho.startsWith("/dashboard/despesas")) return "despesa";
  if (caminho.startsWith("/dashboard/receitas")) return "receita";
  if (caminho.startsWith("/dashboard/transferencias")) return "transferencia";
  return null;
}

export function NovoLancamento({
  className,
  variante = "botao",
}: {
  className?: string;
  variante?: "botao" | "barra";
}) {
  const [aberto, setAberto] = useState(false);
  const origem = useOrigemDaTela();
  const caminho = usePathname() ?? "";
  const daTela = tipoDaTela(caminho);
  const direto = TIPOS.find((t) => t.id === daTela) ?? null;

  // O rotulo segue a tela ("+ Nova receita" em Receitas), mas o clique abre
  // SEMPRE o mesmo modal unificado -- ja na aba do tipo da tela.
  const rotulo = direto
    ? `Nova ${direto.rotulo.toLowerCase()}`
    : "Novo lançamento";

  return (
    <>
      {variante === "barra" ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className={cn(
            "flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            className
          )}
          aria-label={rotulo}
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30 transition-transform active:scale-95">
            <Plus className="h-6 w-6" aria-hidden="true" />
          </span>
        </button>
      ) : (
        <Button
          onClick={() => setAberto(true)}
          className={cn("h-9 gap-1.5 rounded-xl px-4 shadow-sm", className)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {rotulo}
        </Button>
      )}

      <UnifiedLaunchModal
        aberto={aberto}
        aoMudarAberto={setAberto}
        tipoInicial={daTela ?? "despesa"}
        origem={origem}
      />
    </>
  );
}
