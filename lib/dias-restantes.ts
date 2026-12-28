/**
 * QUANTOS DIAS FALTAM -- a conta UNICA do app (redesenho de 12/2026).
 *
 * Havia tres contas soltas para a mesma pergunta: `diasRestantesNoMes`
 * (lib/safe-to-spend.ts), `diasQueFaltam` e a contagem de dentro de
 * `estimativaVariavel` (lib/realizado-e-previsao.ts). A Visao Geral mostrava
 * "4 dias" num cartao e "3 dias" no outro, no mesmo dia, e nenhuma das frases
 * dizia que uma contava HOJE e a outra comecava AMANHA.
 *
 * A diferenca de criterio e legitima -- a verba diaria divide pelos dias que
 * restam CONTANDO hoje, e a estimativa de gasto variavel comeca AMANHA porque
 * o gasto de hoje ja esta no Realizado --, mas ela passa a morar num lugar so,
 * com nome, e a tela diz qual das duas esta usando (`rotuloDosDias`).
 *
 * Aritmetica de calendario em UTC sobre 'AAAA-MM-DD', sem `new Date(iso)` no
 * fuso local: `new Date('2026-09-24')` nasce em UTC e, em Sao Paulo, `getDate()`
 * sobre ela devolve 23.
 */

function paraDiaUtc(iso: string): number {
  const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
  return Date.UTC(ano, mes - 1, dia) / 86400000;
}

/** Dias de `de` ate `ate`, contando os dois. 0 se `ate` vem antes de `de`. */
export function diasInclusivos(de: string, ate: string): number {
  return Math.max(0, paraDiaUtc(ate) - paraDiaUtc(de) + 1);
}

/**
 * Dias que faltam ate `ate`.
 *
 *  - `"hoje"` (padrao): conta o dia de hoje. Nunca menos que 1 -- e divisor
 *    de verba diaria (armadilha 6 de lib/safe-to-spend.ts).
 *  - `"amanha"`: comeca no dia seguinte; pode ser 0 no ultimo dia.
 */
export function diasRestantes(
  hoje: string,
  ate: string,
  aPartirDe: "hoje" | "amanha" = "hoje"
): number {
  if (aPartirDe === "amanha") {
    return Math.max(0, diasInclusivos(hoje, ate) - 1);
  }
  return Math.max(1, diasInclusivos(hoje, ate));
}

/** "1 dia" / "4 dias". */
export function rotuloDosDias(dias: number): string {
  return `${dias} ${dias === 1 ? "dia" : "dias"}`;
}
