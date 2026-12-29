"use client";

import { ReactNode, useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Superficie, CabecalhoDaSuperficie } from "@/components/ds/Superficie";
import { SegmentedTabs } from "@/components/ds/SegmentedTabs";
import { CaixaDeDica } from "@/components/ds/HoverPopover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { NumeroIndisponivel } from "@/components/SemRede";
import {
  moedaCompacta,
  serieDoFluxo,
  tetoDoEixo,
  type LinhaDoFluxo,
} from "@/lib/serie-do-fluxo";
import { MESES_CURTOS, somarMeses } from "@/lib/mes-na-tela";
import { cn } from "@/lib/utils";

/**
 * "FLUXO DO MÊS" (reformulacao 12/2026): entradas e saidas acumuladas em
 * curva suave, ate hoje solida e dali ao fim do periodo tracejada (o que esta
 * previsto). O eixo Y acompanha a escala real dos dados (`tetoDoEixo`).
 *
 * Os NUMEROS do rodape nao saem desta curva: chegam prontos do painel (a
 * mesma resposta de /api/reports/cash-flow que os outros cartoes leem). A
 * curva e a forma; o total e um so.
 *
 * Diário | Mensal: o mensal sao os ultimos 6 meses do mesmo cash-flow.
 * Pagamento | Competência: em qual data cada lancamento cai -- a do
 * pagamento (efetivacao/vencimento) ou a da compra (lancamento).
 */
const COR_ENTRADA = "hsl(var(--progress))";
const COR_SAIDA = "hsl(var(--coral))";

type Modo = "diario" | "mensal";
type Base = "pagamento" | "competencia";

interface PontoMensal {
  rotulo: string;
  entradas: number;
  saidas: number;
}

async function lerLinhas(busca: Record<string, string>): Promise<LinhaDoFluxo[]> {
  const r = await fetch(`/api/reports/lancamentos?${new URLSearchParams(busca)}`);
  const d = await r.json();
  if (!r.ok || !Array.isArray(d.linhas)) throw new Error("relatorio indisponivel");
  return d.linhas as LinhaDoFluxo[];
}

export function FluxoDoMes({
  de,
  ate,
  hoje,
  rodape,
  acaoDoRodape,
  moeda,
}: {
  de: string;
  ate: string;
  hoje: string;
  rodape: { rotulo: string; valor: number | null; tom: "entrada" | "saida" | "saldo" }[];
  acaoDoRodape?: ReactNode;
  moeda: (v: number) => string;
}) {
  const [modo, setModo] = useState<Modo>("diario");
  const [base, setBase] = useState<Base>("pagamento");
  const [linhas, setLinhas] = useState<LinhaDoFluxo[] | null>(null);
  const [mensal, setMensal] = useState<PontoMensal[] | null>(null);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    if (modo !== "diario") return;
    let vivo = true;
    setErro(false);
    const pedidos =
      base === "competencia"
        ? [lerLinhas({ de, ate, referencia: "lancamento", situacao: "todas" })]
        : [
            lerLinhas({ de, ate, referencia: "efetivacao", situacao: "efetivadas" }),
            lerLinhas({ de, ate, referencia: "vencimento", situacao: "pendentes" }),
          ];
    Promise.all(pedidos)
      .then((partes) => vivo && setLinhas(partes.flat()))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [de, ate, base, modo]);

  useEffect(() => {
    if (modo !== "mensal") return;
    let vivo = true;
    setErro(false);
    const ultimo = ate.slice(0, 7);
    const meses = Array.from({ length: 6 }, (_, i) => somarMeses(ultimo, i - 5));
    Promise.all(
      meses.map(async (m) => {
        const [a, mm] = m.split("-").map(Number);
        const fim = new Date(Date.UTC(a, mm, 0)).toISOString().slice(0, 10);
        const r = await fetch(`/api/reports/cash-flow?de=${m}-01&ate=${fim}`);
        const d = await r.json();
        if (!r.ok) throw new Error("cash-flow indisponivel");
        return {
          rotulo: MESES_CURTOS[mm - 1],
          entradas: Number(d.summary?.total_income ?? 0),
          saidas: Number(d.summary?.total_expense ?? 0),
        };
      })
    )
      .then((pontos) => vivo && setMensal(pontos))
      .catch(() => vivo && setErro(true));
    return () => {
      vivo = false;
    };
  }, [ate, modo]);

  const pontos = useMemo(
    () => (linhas ? serieDoFluxo(linhas, de, ate, hoje) : []),
    [linhas, de, ate, hoje]
  );

  const dados = useMemo(
    () => (modo === "diario" ? pontos : mensal ?? []),
    [modo, pontos, mensal]
  );
  const maximo = useMemo(() => {
    let m = 0;
    for (const p of dados as unknown as Record<string, unknown>[]) {
      for (const k of ["entradas", "saidas", "entradasProjetadas", "saidasProjetadas"]) {
        const v = p[k];
        if (typeof v === "number" && v > m) m = v;
      }
    }
    return m;
  }, [dados]);
  const teto = tetoDoEixo(maximo);
  const hojeNoPeriodo = hoje >= de && hoje <= ate;
  const rotuloDeHoje = String(Number(hoje.slice(8, 10)));

  return (
    <Superficie className="flex h-full flex-col">
      <div className="px-5 pt-5 sm:px-6 sm:pt-6">
        <CabecalhoDaSuperficie
          titulo="Fluxo do mês"
          acao={
            <>
              <SegmentedTabs
                tamanho="sm"
                rotulo="Escala do fluxo"
                opcoes={[
                  { valor: "diario", rotulo: "Diário" },
                  { valor: "mensal", rotulo: "Mensal" },
                ]}
                valor={modo}
                aoMudar={(v) => setModo(v as Modo)}
              />
              {modo === "diario" && (
                <Select value={base} onValueChange={(v) => setBase(v as Base)}>
                  <SelectTrigger
                    aria-label="Data considerada"
                    className="hidden h-8 w-[8.5rem] rounded-lg bg-card text-xs font-medium sm:flex"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pagamento">Pagamento</SelectItem>
                    <SelectItem value="competencia">Competência</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </>
          }
        />
      </div>

      <div className="relative mt-2 h-[180px] px-2 sm:h-[200px] sm:px-4">
        {erro ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            <NumeroIndisponivel />
          </div>
        ) : dados.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
            {linhas || mensal ? "Sem movimento no período." : "Carregando…"}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={dados} margin={{ top: 18, right: 12, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="fluxo-entrada" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COR_ENTRADA} stopOpacity={0.18} />
                  <stop offset="100%" stopColor={COR_ENTRADA} stopOpacity={0} />
                </linearGradient>
                <linearGradient id="fluxo-saida" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={COR_SAIDA} stopOpacity={0.14} />
                  <stop offset="100%" stopColor={COR_SAIDA} stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="hsl(var(--divisoria))" />
              <XAxis
                dataKey="rotulo"
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                interval={modo === "diario" ? "preserveStartEnd" : 0}
                minTickGap={18}
              />
              <YAxis
                domain={[0, teto]}
                tickCount={4}
                width={74}
                tickLine={false}
                axisLine={false}
                tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }}
                tickFormatter={(v: number) => moedaCompacta(v)}
                className="max-sm:hidden"
                hide={typeof window !== "undefined" && window.innerWidth < 640}
              />
              <Tooltip
                cursor={{ stroke: "hsl(var(--border))" }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as Record<string, number | null>;
                  const ent = p.entradas ?? p.entradasProjetadas ?? 0;
                  const sai = p.saidas ?? p.saidasProjetadas ?? 0;
                  return (
                    <CaixaDeDica>
                      <span className="block text-[11px] font-normal opacity-80">
                        {modo === "diario" ? `Dia ${label}` : label}
                        {p.entradas === null ? " · previsto" : ""}
                      </span>
                      <span className="block">Entradas {moeda(ent)}</span>
                      <span className="block">Saídas {moeda(sai)}</span>
                    </CaixaDeDica>
                  );
                }}
              />
              {modo === "diario" && hojeNoPeriodo && (
                <ReferenceLine
                  x={rotuloDeHoje}
                  stroke="hsl(var(--muted-foreground))"
                  strokeDasharray="3 3"
                  label={{
                    value: "Hoje",
                    position: "top",
                    fontSize: 11,
                    fill: "hsl(var(--muted-foreground))",
                  }}
                />
              )}
              <Area
                type="monotone"
                dataKey="entradas"
                stroke={COR_ENTRADA}
                strokeWidth={2}
                fill="url(#fluxo-entrada)"
                isAnimationActive={false}
                connectNulls={false}
                activeDot={{ r: 4 }}
                dot={false}
              />
              <Area
                type="monotone"
                dataKey="saidas"
                stroke={COR_SAIDA}
                strokeWidth={2}
                fill="url(#fluxo-saida)"
                isAnimationActive={false}
                connectNulls={false}
                activeDot={{ r: 4 }}
                dot={false}
              />
              {modo === "diario" && (
                <>
                  <Area
                    type="monotone"
                    dataKey="entradasProjetadas"
                    stroke={COR_ENTRADA}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="url(#fluxo-entrada)"
                    fillOpacity={0.5}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={false}
                  />
                  <Area
                    type="monotone"
                    dataKey="saidasProjetadas"
                    stroke={COR_SAIDA}
                    strokeWidth={2}
                    strokeDasharray="4 4"
                    fill="url(#fluxo-saida)"
                    fillOpacity={0.5}
                    isAnimationActive={false}
                    dot={false}
                    activeDot={false}
                  />
                </>
              )}
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>

      <div className="mt-auto border-t border-divisoria bg-faixa/60 px-5 py-4 sm:px-6">
        <div className="grid grid-flow-col auto-cols-fr">
          {rodape.map((item, i) => (
            <div
              key={item.rotulo}
              className={cn(
                "min-w-0",
                i > 0 && "border-l border-divisoria pl-4",
                // "Saldo em conta" so no desktop (mockup do celular: 2 colunas).
                item.tom === "saldo" && "max-sm:hidden"
              )}
            >
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-2 w-2 rounded-full",
                    item.tom === "entrada" && "bg-progress",
                    item.tom === "saida" && "bg-coral",
                    item.tom === "saldo" &&
                      (item.valor !== null && item.valor < 0 ? "bg-destructive" : "bg-primary")
                  )}
                />
                {item.rotulo}
              </p>
              <p
                className={cn(
                  "mt-0.5 truncate text-[15px] font-semibold tabular-nums sm:text-base",
                  item.tom === "saldo" && item.valor !== null && item.valor < 0 && "text-destructive"
                )}
              >
                {item.valor === null ? <NumeroIndisponivel /> : moeda(item.valor)}
              </p>
            </div>
          ))}
        </div>
        {acaoDoRodape && <div className="mt-3 text-xs text-muted-foreground">{acaoDoRodape}</div>}
      </div>
    </Superficie>
  );
}
