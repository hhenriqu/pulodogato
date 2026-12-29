"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, X } from "lucide-react";

/**
 * A FAIXA DE CONTAS VENCIDAS, no topo da Visao Geral (redesenho de 12/2026).
 *
 * Era um cartao vermelho alto no meio do painel. Agora e uma tira fina, creme,
 * clicavel inteira, que so existe quando HA conta vencida -- quem chama decide
 * isso (`quantas > 0`), e este componente nao desenha nada com zero.
 *
 * O "X" DISPENSA NA SESSAO, e nao para sempre: a conta continua vencida, e
 * esconder o aviso ate o fim dos tempos seria apagar a informacao. A chave
 * inclui a contagem e o total, entao uma conta nova vencendo traz a faixa de
 * volta mesmo dentro da mesma sessao.
 */
export function FaixaDeVencidas({
  quantas,
  total,
  aReceber,
  moeda,
  noPeriodo,
}: {
  quantas: number;
  total: number;
  /** Receita vencida (dinheiro que devem A VOCE). Fica fora do alerta. */
  aReceber: number;
  moeda: (valor: number) => string;
  /**
   * O periodo do painel, por extenso ("dezembro de 2026"). A faixa conta so as
   * vencidas DO PERIODO, e Contas Previstas lista as de todos os meses: sem o
   * rotulo, "2 contas vencidas" aqui e "Vencidas (5)" la se liam como numeros
   * que nao batem (avaliacao de UX, 12/2026).
   */
  noPeriodo?: string;
}) {
  const chave = `faixa-vencidas:${quantas}:${total.toFixed(2)}`;
  const [dispensada, setDispensada] = useState(false);

  useEffect(() => {
    try {
      setDispensada(sessionStorage.getItem(chave) === "1");
    } catch {
      // Sem sessionStorage (aba privada antiga): a faixa so aparece.
    }
  }, [chave]);

  if (quantas <= 0 || dispensada) return null;

  const dispensar = () => {
    setDispensada(true);
    try {
      sessionStorage.setItem(chave, "1");
    } catch {
      // idem
    }
  };

  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl border border-alerta-borda bg-alerta px-4 py-2.5 text-sm text-alerta-foreground"
    >
      <Link
        href="/dashboard/bills"
        className="flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-0.5 hover:underline"
      >
        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="font-semibold">
          {quantas} {quantas === 1 ? "conta vencida" : "contas vencidas"}
          {noPeriodo ? ` em ${noPeriodo}` : ""}
        </span>
        <span>({moeda(total)} em atraso)</span>
        {aReceber > 0 && (
          <span className="opacity-80">
            · {moeda(aReceber)} a receber, vencido
          </span>
        )}
        <span className="inline-flex items-center gap-1 font-semibold">
          · Resolver agora
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </span>
      </Link>
      <button
        type="button"
        onClick={dispensar}
        aria-label="Dispensar aviso de contas vencidas nesta sessão"
        className="flex h-9 w-9 -mr-1.5 shrink-0 items-center justify-center rounded-full hover:bg-alerta-borda/60"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}
