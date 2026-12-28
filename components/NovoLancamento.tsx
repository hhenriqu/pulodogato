"use client";

import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { ArrowRightLeft, Plus, TrendingDown, TrendingUp } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useOrigemDaTela } from "@/lib/hooks/useOrigemDaTela";
import { comOrigem } from "@/lib/retorno-do-lancamento";
import { ROTA_DA_TRANSFERENCIA } from "@/lib/transferencia";
import { cn } from "@/lib/utils";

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
 */
const TIPOS = [
  {
    id: "despesa",
    rotulo: "Despesa",
    Icone: TrendingDown,
    rota: "/dashboard/movimentacoes/despesa",
    frase:
      "Um gasto: compra no débito, no cartão (à vista ou parcelada), boleto ou Pix.",
  },
  {
    id: "receita",
    rotulo: "Receita",
    Icone: TrendingUp,
    rota: "/dashboard/movimentacoes/receita",
    frase: "Dinheiro que entrou: salário, reembolso, venda, rendimento.",
  },
  {
    id: "transferencia",
    rotulo: "Transferência",
    Icone: ArrowRightLeft,
    rota: ROTA_DA_TRANSFERENCIA,
    frase:
      "Dinheiro que muda de conta sua para outra conta sua — não é gasto nem receita.",
  },
] as const;

type TipoDoLancamento = (typeof TIPOS)[number]["id"];

export function NovoLancamento({ className }: { className?: string }) {
  const [aberto, setAberto] = useState(false);
  const [tipo, setTipo] = useState<TipoDoLancamento>("despesa");
  const origem = useOrigemDaTela();
  const escolhido = TIPOS.find((t) => t.id === tipo) ?? TIPOS[0];

  return (
    <>
      <Button
        onClick={() => setAberto(true)}
        className={cn("h-9 gap-1.5", className)}
      >
        <Plus className="h-4 w-4" aria-hidden="true" />
        Novo lançamento
      </Button>

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Novo lançamento</DialogTitle>
            <DialogDescription>O que você quer lançar?</DialogDescription>
          </DialogHeader>

          <div
            role="tablist"
            aria-label="Tipo de lançamento"
            className="grid grid-cols-3 gap-1 rounded-xl bg-muted p-1"
          >
            {TIPOS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tipo === t.id}
                onClick={() => setTipo(t.id)}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-[10px] px-2 py-2 text-sm font-medium transition-colors",
                  tipo === t.id
                    ? "bg-card text-primary shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <t.Icone className="h-4 w-4" aria-hidden="true" />
                {t.rotulo}
              </button>
            ))}
          </div>

          <p role="tabpanel" className="text-sm text-muted-foreground">
            {escolhido.frase}
          </p>

          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setAberto(false)}>
              Cancelar
            </Button>
            <Button asChild>
              <Link
                href={comOrigem(escolhido.rota, origem) as Route}
                onClick={() => setAberto(false)}
              >
                Lançar {escolhido.rotulo.toLowerCase()}
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
