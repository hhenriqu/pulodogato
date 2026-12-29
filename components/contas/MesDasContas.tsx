"use client";

// ---------------------------------------------------------------------------
// O MES DAS CONTAS (comparacao com o Minhas Financas)
// ---------------------------------------------------------------------------
// A tabela da tela Contas do Minhas Financas: por conta e para o mes escolhido,
// saldo inicial, receitas, despesas, transferencias recebidas e enviadas, saldo
// realizado e previsto. A regra esta em lib/saldo-por-conta.ts; este componente
// so busca e desenha.
//
// SO ONLINE: a rota le lancamentos e agenda, e o catalogo do aparelho nao tem
// nenhum dos dois. Sem rede a tabela nao aparece -- uma tabela de zeros seria o
// zero confiante de lib/offline-leitura.ts.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Superficie } from "@/components/ds/Superficie";
import { cn } from "@/lib/utils";
import type { FinancialAccount } from "@/types/financial";
import type { MesDaConta } from "@/lib/saldo-por-conta";
import { formatarValor } from "@/lib/dinheiro";
import { today } from "@/lib/recurrence";

const NOMES_DOS_MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function andarMes(mes: string, passo: number): string {
  const ano = Number(mes.slice(0, 4));
  const indice = Number(mes.slice(5, 7)) - 1 + passo;
  const novoAno = ano + Math.floor(indice / 12);
  const novoMes = ((indice % 12) + 12) % 12;
  return `${novoAno}-${String(novoMes + 1).padStart(2, "0")}`;
}

function nomeDoMes(mes: string): string {
  return `${NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1]} de ${mes.slice(0, 4)}`;
}

const COLUNAS: { chave: keyof Omit<MesDaConta, "conta_id">; rotulo: string }[] = [
  { chave: "saldo_inicial", rotulo: "Saldo inicial" },
  { chave: "receitas", rotulo: "Receitas" },
  { chave: "despesas", rotulo: "Despesas" },
  { chave: "transf_credito", rotulo: "Transf. créd." },
  { chave: "transf_debito", rotulo: "Transf. déb." },
  { chave: "saldo", rotulo: "Saldo" },
  { chave: "previsto", rotulo: "Previsto" },
];

export function MesDasContas({ contas }: { contas: FinancialAccount[] }) {
  const [mes, setMes] = useState(() => today().slice(0, 7));
  const [linhas, setLinhas] = useState<MesDaConta[] | null>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let vivo = true;
    setLinhas(null);
    setFalhou(false);
    void (async () => {
      try {
        const resposta = await fetch(`/api/financial-accounts/mes?mes=${mes}`);
        const dados = await resposta.json();
        if (!vivo) return;
        if (!resposta.ok || !Array.isArray(dados.contas)) {
          setFalhou(true);
          return;
        }
        setLinhas(dados.contas as MesDaConta[]);
      } catch (erro) {
        console.error(erro);
        if (vivo) setFalhou(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [mes]);

  // So as contas que estao na tela (o recorte vale aqui tambem), na ordem dela.
  const daTela = useMemo(() => {
    if (!linhas) return [];
    const porId = new Map(linhas.map((l) => [l.conta_id, l]));
    return contas
      .map((conta) => ({ conta, linha: porId.get(conta.id) }))
      .filter(
        (x): x is { conta: FinancialAccount; linha: MesDaConta } =>
          x.linha !== undefined
      );
  }, [contas, linhas]);

  // O total soma so as contas em real que somam nos totais: somar dolar com
  // real daria um numero que nao e de moeda nenhuma.
  const total = useMemo(() => {
    const soma: Record<string, number> = {};
    let alguma = false;
    for (const { conta, linha } of daTela) {
      if (conta.include_in_total === false) continue;
      if ((conta.currency ?? "BRL") !== "BRL") continue;
      alguma = true;
      for (const { chave } of COLUNAS) {
        soma[chave] = (soma[chave] ?? 0) + Math.round(linha[chave] * 100);
      }
    }
    if (!alguma) return null;
    const emReais: Record<string, number> = {};
    for (const { chave } of COLUNAS) emReais[chave] = (soma[chave] ?? 0) / 100 || 0;
    return emReais;
  }, [daTela]);

  const corDoValor = (chave: string, valor: number) =>
    (chave === "saldo" || chave === "previsto" || chave === "saldo_inicial") &&
    valor < 0
      ? "text-destructive"
      : "";

  const celula = (chave: string, valor: number, moeda: string) => (
    <span
      className={cn(
        "tabular-nums",
        corDoValor(chave, valor) ||
          (chave === "receitas" && valor > 0
            ? "text-success"
            : chave === "saldo" || chave === "previsto"
              ? "font-semibold text-foreground"
              : "text-muted-foreground")
      )}
    >
      {formatarValor(valor, moeda)}
    </span>
  );

  return (
    <Superficie className="overflow-hidden">
      <header className="flex flex-wrap items-start justify-between gap-3 px-4 pb-4 pt-5 sm:px-6">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-foreground">
            Mês das contas
          </h2>
          <p className="text-xs text-muted-foreground">
            Receitas e despesas incluem as previstas do mês. Saldo é o
            realizado até hoje; Previsto é como o mês termina.
          </p>
        </div>
        <div className="flex h-9 items-center rounded-xl border bg-card">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            aria-label="Mês anterior"
            onClick={() => setMes((m) => andarMes(m, -1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[9rem] text-center text-sm font-medium">
            {nomeDoMes(mes)}
          </span>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-lg"
            aria-label="Próximo mês"
            onClick={() => setMes((m) => andarMes(m, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </header>
      {falhou ? (
        <p className="px-4 pb-5 text-sm text-destructive sm:px-6">
          Não foi possível calcular o mês das contas.
        </p>
      ) : linhas === null ? (
        <p className="flex items-center gap-2 px-4 pb-5 text-sm text-muted-foreground sm:px-6">
          <Loader2 className="h-4 w-4 animate-spin" />
          Calculando o mês…
        </p>
      ) : daTela.length === 0 ? (
        <p className="px-4 pb-5 text-sm text-muted-foreground sm:px-6">
          Nenhuma conta nesta tela.
        </p>
      ) : (
        <>
          {/* TABELA a partir de lg; abaixo, cada conta vira um cartao de
              duas linhas -- sem rolagem lateral no celular. */}
          <div className="hidden lg:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-y border-divisoria bg-faixa/60 text-[11px] uppercase tracking-wide text-muted-foreground">
                  <th className="py-2.5 pl-6 pr-3 text-left font-semibold">
                    Conta
                  </th>
                  {COLUNAS.map((c) => (
                    <th
                      key={c.chave}
                      className="py-2.5 pl-3 text-right font-semibold last:pr-6"
                    >
                      {c.rotulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {daTela.map(({ conta, linha }) => (
                  <tr
                    key={conta.id}
                    className="border-b border-divisoria transition-colors hover:bg-faixa/70"
                  >
                    <td className="py-3 pl-6 pr-3 font-medium text-foreground">
                      <span className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: conta.color_hex }}
                        />
                        {conta.name}
                      </span>
                    </td>
                    {COLUNAS.map((c) => (
                      <td key={c.chave} className="py-3 pl-3 text-right last:pr-6">
                        {celula(c.chave, linha[c.chave], conta.currency ?? "BRL")}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
              {total && (
                <tfoot>
                  <tr className="bg-faixa/60 font-semibold">
                    <td className="py-3 pl-6 pr-3">Total</td>
                    {COLUNAS.map((c) => (
                      <td key={c.chave} className="py-3 pl-3 text-right last:pr-6">
                        {celula(c.chave, total[c.chave], "BRL")}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <ul className="border-t border-divisoria lg:hidden">
            {daTela.map(({ conta, linha }) => (
              <li
                key={conta.id}
                className="border-b border-divisoria px-4 py-3 last:border-b-0 sm:px-6"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                    <span
                      aria-hidden="true"
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: conta.color_hex }}
                    />
                    <span className="truncate">{conta.name}</span>
                  </span>
                  {celula("saldo", linha.saldo, conta.currency ?? "BRL")}
                </div>
                <dl className="mt-1 grid grid-cols-2 gap-x-4 gap-y-0.5 text-xs text-muted-foreground sm:grid-cols-3">
                  {COLUNAS.filter((c) => c.chave !== "saldo").map((c) => (
                    <div key={c.chave} className="flex justify-between gap-2">
                      <dt>{c.rotulo}</dt>
                      <dd>
                        {celula(c.chave, linha[c.chave], conta.currency ?? "BRL")}
                      </dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
            {total && (
              <li className="flex items-center justify-between gap-3 bg-faixa/60 px-4 py-3 text-sm font-semibold sm:px-6">
                <span>Total · saldo</span>
                {celula("saldo", total.saldo, "BRL")}
              </li>
            )}
          </ul>
        </>
      )}
    </Superficie>
  );
}
