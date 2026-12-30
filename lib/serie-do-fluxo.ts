/**
 * A CURVA DO "FLUXO DO MÊS" (reformulacao 12/2026).
 *
 * Entra a lista de lancamentos do relatorio (lib/relatorio-de-lancamentos.ts)
 * e sai, dia a dia, o ACUMULADO de entradas e de saidas do periodo. Ate hoje a
 * curva e o realizado; de hoje em diante ela segue com o que esta previsto
 * (linhas `pendente`), desenhada tracejada pela tela.
 *
 * So entram linhas com `soma = true` -- a mesma regra que fecha os totais do
 * relatorio. Puro e sem `Date` no fuso local: datas 'AAAA-MM-DD'.
 */
export interface LinhaDoFluxo {
  tipo: "income" | "expense";
  valor: number;
  data: string;
  soma: boolean;
  origem?: "efetivada" | "pendente";
}

export interface PontoDoFluxo {
  dia: string;
  /** Rotulo curto do eixo ("1", "15"). */
  rotulo: string;
  entradas: number | null;
  saidas: number | null;
  entradasProjetadas: number | null;
  saidasProjetadas: number | null;
}

function paraDia(iso: string): number {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(a, m - 1, d) / 86400000;
}

function deDia(n: number): string {
  return new Date(n * 86400000).toISOString().slice(0, 10);
}

const arred = (v: number) => Math.round(v * 100) / 100;

export function serieDoFluxo(
  linhas: readonly LinhaDoFluxo[],
  de: string,
  ate: string,
  hoje: string
): PontoDoFluxo[] {
  const ini = paraDia(de);
  const fim = paraDia(ate);
  if (!(fim >= ini) || fim - ini > 400) return [];
  const corte = Math.min(Math.max(paraDia(hoje), ini - 1), fim);

  const porDia = new Map<number, { e: number; s: number }>();
  for (const l of linhas) {
    if (!l.soma || !Number.isFinite(l.valor)) continue;
    const d = paraDia(l.data);
    if (d < ini || d > fim) continue;
    // Pendente com data passada (vencida) entra no dia de hoje: e o que ainda
    // vai sair, e nao pode reescrever o passado realizado.
    const dia = l.origem === "pendente" && d <= corte ? Math.max(corte, ini) : d;
    const atual = porDia.get(dia) ?? { e: 0, s: 0 };
    const v = Math.abs(l.valor);
    if (l.tipo === "income") atual.e += v;
    else atual.s += v;
    porDia.set(dia, atual);
  }

  const pontos: PontoDoFluxo[] = [];
  let e = 0;
  let s = 0;
  for (let d = ini; d <= fim; d++) {
    const mov = porDia.get(d);
    if (mov) {
      e += mov.e;
      s += mov.s;
    }
    const passado = d <= corte;
    const ehHoje = d === corte;
    pontos.push({
      dia: deDia(d),
      rotulo: String(Number(deDia(d).slice(8, 10))),
      entradas: passado ? arred(e) : null,
      saidas: passado ? arred(s) : null,
      // O ponto de hoje esta nas DUAS series: e o que emenda o tracejado.
      entradasProjetadas: !passado || ehHoje ? arred(e) : null,
      saidasProjetadas: !passado || ehHoje ? arred(s) : null,
    });
  }
  return pontos;
}

/** Teto "redondo" do eixo Y a partir do maior valor (nunca escala fixa). */
export function tetoDoEixo(maximo: number): number {
  if (!(maximo > 0)) return 100;
  const potencia = 10 ** Math.floor(Math.log10(maximo));
  for (const passo of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]) {
    const teto = passo * potencia;
    if (teto >= maximo * 1.05) return teto;
  }
  return 10 * potencia;
}

/** "R$ 3 mil", "R$ 1,5 mil", "R$ 800" -- para eixo de grafico. */
export function moedaCompacta(valor: number): string {
  const abs = Math.abs(valor);
  const sinal = valor < 0 ? "-" : "";
  if (abs >= 1_000_000)
    return `${sinal}R$ ${(abs / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (abs >= 1000)
    return `${sinal}R$ ${(abs / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return `${sinal}R$ ${Math.round(abs)}`;
}
