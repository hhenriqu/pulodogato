"use client";

import { useEffect, useId, useState } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, YAxis } from "recharts";

interface MesDaSerie {
  month: string;
  net: number;
}

/** "dez. de 2026", em UTC para o fuso nao trocar o mes. */
function nomeDoMes(isoDoPrimeiroDia: string): string {
  const [ano, mes] = isoDoPrimeiroDia.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(ano, mes - 1, 1)));
}

/** 'AAAA-MM-01' de `meses` antes do mes de `iso`. Aritmetica de string. */
function inicioDoMesAntes(iso: string, meses: number): string {
  const ano = Number(iso.slice(0, 4));
  const mes = Number(iso.slice(5, 7)) - 1 - meses;
  const data = new Date(Date.UTC(ano, mes, 1));
  return `${data.getUTCFullYear()}-${String(data.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

/**
 * A CURVA DO "RESULTADO DO MES": o Resultado dos ultimos meses, em linha.
 *
 * DE ONDE VEM CADA PONTO
 * ----------------------
 * Os meses ANTERIORES saem de /api/reports/cash-flow em grao "mes" -- a mesma
 * rota, o mesmo servico (lib/services/resultado-do-mes.ts) e o mesmo criterio
 * do cartao (fatura paga no mes do vencimento) do numero grande do cartao.
 *
 * O ULTIMO PONTO e o numero grande, recebido pronto (`atual`), e nao o mes
 * corrente da serie: a serie agrega o mes inteiro por data, e o numero do
 * painel para em HOJE (HMO-174) -- com o ponto da serie, a curva terminaria
 * num valor diferente do que esta escrito logo acima dela.
 *
 * Sem resposta, ou com menos de dois pontos, nao desenha nada: uma linha
 * inventada seria pior que nenhuma.
 */
export function SerieDoResultado({
  mes,
  atual,
  moeda,
  meses = 6,
}: {
  /** 'AAAA-MM' do mes do cartao. */
  mes: string;
  atual: number;
  moeda: (valor: number) => string;
  meses?: number;
}) {
  const [anteriores, setAnteriores] = useState<MesDaSerie[] | null>(null);
  const idDoGradiente = `resultado-${useId().replace(/:/g, "")}`;

  useEffect(() => {
    let vivo = true;
    const de = inicioDoMesAntes(`${mes}-01`, meses - 1);
    // O fim e o ultimo dia do mes ANTERIOR: o mes do cartao entra pelo `atual`.
    const fimAnterior = new Date(
      Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)) - 1, 0)
    )
      .toISOString()
      .slice(0, 10);
    fetch(`/api/reports/cash-flow?de=${de}&ate=${fimAnterior}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!vivo) return;
        if (!r.ok || dados.grao !== "mes" || !Array.isArray(dados.months)) {
          setAnteriores(null);
          return;
        }
        setAnteriores(
          (dados.months as MesDaSerie[]).map((m) => ({
            month: String(m.month).slice(0, 7),
            net: Number(m.net ?? 0),
          }))
        );
      })
      .catch(() => {
        if (vivo) setAnteriores(null);
      });
    return () => {
      vivo = false;
    };
  }, [mes, meses]);

  if (!anteriores || anteriores.length === 0) return null;

  const pontos = [...anteriores, { month: mes, net: atual }].map((p) => ({
    ...p,
    rotulo: nomeDoMes(`${p.month}-01`),
  }));

  return (
    <div className="mt-3 h-20 w-full" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={pontos} margin={{ top: 6, right: 6, bottom: 0, left: 6 }}>
          <defs>
            <linearGradient id={`${idDoGradiente}-linha`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="hsl(var(--primary))" />
              <stop offset="100%" stopColor="hsl(var(--progress))" />
            </linearGradient>
            <linearGradient id={`${idDoGradiente}-area`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="hsl(var(--progress))" stopOpacity={0.22} />
              <stop offset="100%" stopColor="hsl(var(--progress))" stopOpacity={0} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Tooltip
            cursor={false}
            formatter={(valor) => [moeda(Number(valor)), "Resultado"]}
            labelFormatter={(_, itens) => {
              const p = itens?.[0]?.payload as { rotulo?: string } | undefined;
              return p?.rotulo ?? "";
            }}
            contentStyle={{
              borderRadius: 10,
              border: "1px solid hsl(var(--border))",
              background: "hsl(var(--popover))",
              color: "hsl(var(--popover-foreground))",
              fontSize: 12,
            }}
          />
          <Area
            type="monotone"
            dataKey="net"
            stroke={`url(#${idDoGradiente}-linha)`}
            strokeWidth={2.5}
            fill={`url(#${idDoGradiente}-area)`}
            isAnimationActive={false}
            dot={false}
            activeDot={{ r: 4, fill: "hsl(var(--progress))", stroke: "hsl(var(--card))" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
