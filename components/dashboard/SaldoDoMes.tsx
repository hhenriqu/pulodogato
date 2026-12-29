"use client";

// ---------------------------------------------------------------------------
// O SALDO DO MES EM TRES PASSOS -- a faixa do topo do Resumo do Minhas Financas
// ---------------------------------------------------------------------------
// Inicial -> Atual -> Previsto, somados das contas que entram no total. Os
// numeros sao os da linha Total da tabela "Mes das contas" (tela Contas): a
// mesma rota, /api/financial-accounts/mes, e a soma de lib/widgets-do-painel.ts.
//
// O MES E UM SO. A rota responde por mes, entao o widget mostra o mes do
// periodo quando o periodo e um mes, e o mes corrente nos outros casos -- e o
// rotulo diz qual, para o numero nunca ficar debaixo de um periodo que nao e o
// dele.
// ---------------------------------------------------------------------------

import Link from "next/link";
import type { Route } from "next";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { HeroCobaltCard } from "@/components/ds/HeroCobaltCard";
import { NumeroIndisponivel } from "@/components/SemRede";
import { formatarValor } from "@/lib/dinheiro";
import {
  saldoDoMes,
  type ContaQueSoma,
  type LinhaDoMesDaConta,
  type SaldoDoMes as Saldo,
} from "@/lib/widgets-do-painel";

const NOMES_DOS_MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

function nomeDoMes(mes: string): string {
  return `${NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
}

export function SaldoDoMes({
  mes,
  contas,
}: {
  /** 'AAAA-MM'. */
  mes: string;
  contas: readonly ContaQueSoma[];
}) {
  const [estado, setEstado] = useState<"carregando" | "pronto" | "erro">(
    "carregando"
  );
  const [linhas, setLinhas] = useState<LinhaDoMesDaConta[]>([]);

  useEffect(() => {
    let vivo = true;
    setEstado("carregando");
    fetch(`/api/financial-accounts/mes?mes=${mes}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!vivo) return;
        if (!r.ok || !Array.isArray(dados.contas)) {
          setEstado("erro");
          return;
        }
        setLinhas(dados.contas as LinhaDoMesDaConta[]);
        setEstado("pronto");
      })
      .catch((erro) => {
        console.error(erro);
        if (vivo) setEstado("erro");
      });
    return () => {
      vivo = false;
    };
  }, [mes]);

  const saldo = estado === "pronto" ? saldoDoMes(linhas, contas) : null;

  // Sem conta que some, o widget nao tem o que dizer -- e nao diz zero.
  if (estado === "pronto" && saldo === null) return null;

  return (
    <HeroCobaltCard
      titulo="Saldo das contas"
      selo={
        <Link
          href={"/dashboard/contas" as Route}
          className="inline-flex items-center gap-1 text-[13px] font-medium text-hero-foreground/85 hover:text-hero-foreground hover:underline"
        >
          Ver contas
          <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      }
      valor={
        estado === "carregando" ? (
          <span className="text-base font-normal text-hero-foreground/75">
            Carregando…
          </span>
        ) : estado === "erro" || saldo === null ? (
          <NumeroIndisponivel />
        ) : (
          formatarValor(saldo.atual, "BRL")
        )
      }
      meio={
        estado === "pronto" && saldo !== null ? (
          <PassosDoSaldo saldo={saldo} />
        ) : undefined
      }
      rodape={<span className="first-letter:uppercase">{nomeDoMes(mes)}</span>}
    />
  );
}

/**
 * Os tres numeros na trilha Inicial -> Atual -> Previsto, com os pontos
 * ligados por uma linha (redesenho 12/2026): props entram, marcacao sai.
 */
export function PassosDoSaldo({ saldo }: { saldo: Saldo }) {
  const passos: { rotulo: string; valor: number }[] = [
    { rotulo: "Inicial", valor: saldo.inicial },
    { rotulo: "Atual", valor: saldo.atual },
    { rotulo: "Previsto", valor: saldo.previsto },
  ];
  return (
    <div>
      <div aria-hidden="true" className="relative mx-1 mb-3 flex items-center justify-between">
        <span className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-hero-foreground/25" />
        {passos.map((p) => (
          <span
            key={p.rotulo}
            className="relative h-2.5 w-2.5 rounded-full bg-hero-foreground/80 ring-4 ring-hero-de/40"
          />
        ))}
      </div>
      <ol className="grid grid-cols-3 gap-2">
        {passos.map((p, i) => (
          <li
            key={p.rotulo}
            className={`min-w-0 ${i === 1 ? "text-center" : i === 2 ? "text-right" : ""}`}
          >
            <p className="text-xs text-hero-foreground/70">{p.rotulo}</p>
            <p className="truncate text-sm font-semibold tabular-nums text-hero-foreground">
              {formatarValor(p.valor, "BRL")}
            </p>
          </li>
        ))}
      </ol>
    </div>
  );
}
