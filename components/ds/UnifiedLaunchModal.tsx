"use client";

import Link from "next/link";
import type { Route } from "next";
import { ArrowLeftRight, ArrowRight, TrendingDown, TrendingUp } from "lucide-react";
import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { SegmentedTabs } from "@/components/ds/SegmentedTabs";
import { CategoryIconBox } from "@/components/ds/CategoryIconBox";
import { ROTA_DA_TRANSFERENCIA } from "@/lib/transferencia";
import { comOrigem } from "@/lib/retorno-do-lancamento";
import { cn } from "@/lib/utils";

/**
 * O "+ NOVO LANÇAMENTO" UNICO (UnifiedLaunchModal, reformulacao 12/2026).
 *
 * Um modal (no celular, folha que sobe de baixo) com as abas Despesa |
 * Receita | Transferência. Os formularios em si continuam sendo as telas de
 * sempre -- `FormularioDeLancamento` e `FormularioDeTransferencia` tem
 * rascunho offline, sugestao de vinculo com conta prevista e retorno para a
 * tela de origem, e duplica-los aqui seria um segundo formulario divergindo
 * no primeiro campo novo. O modal escolhe o tipo e leva ao formulario com a
 * origem, para o "Salvar" voltar para onde a pessoa estava.
 */
export const TIPOS_DE_LANCAMENTO = [
  {
    id: "despesa",
    rotulo: "Despesa",
    Icone: TrendingDown,
    tom: "coral" as const,
    rota: "/dashboard/movimentacoes/despesa",
    frase: "Um gasto: compra no débito, no cartão (à vista ou parcelada), boleto ou Pix.",
    dicas: ["Parcelado no cartão entra na fatura certa", "Divida com a Casa ou um grupo"],
  },
  {
    id: "receita",
    rotulo: "Receita",
    Icone: TrendingUp,
    tom: "verde" as const,
    rota: "/dashboard/movimentacoes/receita",
    frase: "Dinheiro que entrou: salário, reembolso, venda, rendimento.",
    dicas: ["Vincule a conta para entrar no saldo", "Marque como prevista se ainda não caiu"],
  },
  {
    id: "transferencia",
    rotulo: "Transferência",
    Icone: ArrowLeftRight,
    tom: "azul" as const,
    rota: ROTA_DA_TRANSFERENCIA,
    frase: "Dinheiro que muda de uma conta sua para outra sua — não é gasto nem receita.",
    dicas: ["Pagamento de fatura é transferência", "Não mexe no resultado do mês"],
  },
] as const;

export type TipoDeLancamento = (typeof TIPOS_DE_LANCAMENTO)[number]["id"];

export function UnifiedLaunchModal({
  aberto,
  aoMudarAberto,
  tipoInicial = "despesa",
  origem,
}: {
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  tipoInicial?: TipoDeLancamento;
  origem: string | null;
}) {
  const [tipo, setTipo] = useState<TipoDeLancamento>(tipoInicial);
  useEffect(() => {
    if (aberto) setTipo(tipoInicial);
  }, [aberto, tipoInicial]);

  const escolhido =
    TIPOS_DE_LANCAMENTO.find((t) => t.id === tipo) ?? TIPOS_DE_LANCAMENTO[0];

  return (
    <Dialog open={aberto} onOpenChange={aoMudarAberto}>
      <DialogContent
        className={cn(
          "rounded-3xl sm:max-w-md",
          // Folha de baixo no celular.
          "max-sm:bottom-0 max-sm:top-auto max-sm:translate-y-0 max-sm:w-full max-sm:max-w-none max-sm:rounded-b-none max-sm:pb-[calc(1.5rem_+_var(--safe-bottom))] max-sm:data-[state=open]:slide-in-from-bottom-1/2"
        )}
      >
        <DialogHeader>
          <DialogTitle>Novo lançamento</DialogTitle>
          <DialogDescription>O que você quer lançar?</DialogDescription>
        </DialogHeader>

        <SegmentedTabs
          rotulo="Tipo de lançamento"
          className="w-full [&>button]:flex-1 [&>button]:justify-center"
          opcoes={TIPOS_DE_LANCAMENTO.map((t) => ({ valor: t.id, rotulo: t.rotulo }))}
          valor={tipo}
          aoMudar={setTipo}
        />

        <div role="tabpanel" className="space-y-4 pt-1">
          <div className="flex items-start gap-3">
            <CategoryIconBox icone={escolhido.Icone} tom={escolhido.tom} tamanho="lg" />
            <div className="min-w-0">
              <p className="font-semibold text-foreground">{escolhido.rotulo}</p>
              <p className="text-sm text-muted-foreground">{escolhido.frase}</p>
            </div>
          </div>
          <ul className="space-y-1.5 border-t border-divisoria pt-3 text-[13px] text-muted-foreground">
            {escolhido.dicas.map((d) => (
              <li key={d} className="flex items-center gap-2">
                <span aria-hidden="true" className="h-1 w-1 rounded-full bg-muted-foreground" />
                {d}
              </li>
            ))}
          </ul>
          <Link
            href={comOrigem(escolhido.rota, origem) as Route}
            onClick={() => aoMudarAberto(false)}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
          >
            Lançar {escolhido.rotulo.toLowerCase()}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </DialogContent>
    </Dialog>
  );
}
