"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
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
  const direto = TIPOS.find((t) => t.id === tipoDaTela(caminho)) ?? null;

  const rotulo = direto
    ? `Nova ${direto.rotulo.toLowerCase()}`
    : "Novo lançamento";

  const conteudoDoBotao =
    variante === "barra" ? (
      <>
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg shadow-primary/30">
          <Plus className="h-6 w-6" aria-hidden="true" />
        </span>
        <span className="sr-only">{rotulo}</span>
      </>
    ) : (
      <>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {rotulo}
      </>
    );

  const classeDaBarra =
    "flex -mt-5 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-ring";

  if (direto) {
    const href = comOrigem(direto.rota, origem) as Route;
    return variante === "barra" ? (
      <Link href={href} className={cn(classeDaBarra, className)} aria-label={rotulo}>
        {conteudoDoBotao}
      </Link>
    ) : (
      <Button asChild className={cn("h-9 gap-1.5", className)}>
        <Link href={href}>{conteudoDoBotao}</Link>
      </Button>
    );
  }

  return (
    <>
      {variante === "barra" ? (
        <button
          type="button"
          onClick={() => setAberto(true)}
          className={cn(classeDaBarra, className)}
          aria-label={rotulo}
        >
          {conteudoDoBotao}
        </button>
      ) : (
        <Button
          onClick={() => setAberto(true)}
          className={cn("h-9 gap-1.5", className)}
        >
          {conteudoDoBotao}
        </Button>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle>Novo lançamento</DialogTitle>
            <DialogDescription>O que você quer lançar?</DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            {TIPOS.map((t) => (
              <Link
                key={t.id}
                href={comOrigem(t.rota, origem) as Route}
                onClick={() => setAberto(false)}
                className="flex items-start gap-3 rounded-xl border bg-card p-3 text-left transition-colors hover:border-primary hover:bg-primary/5 focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full",
                    t.id === "despesa" && "bg-destructive/10 text-destructive",
                    t.id === "receita" && "bg-success/10 text-success",
                    t.id === "transferencia" && "bg-info/10 text-info"
                  )}
                >
                  <t.Icone className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block font-semibold text-foreground">
                    {t.rotulo}
                  </span>
                  <span className="block text-sm text-muted-foreground">
                    {t.frase}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
