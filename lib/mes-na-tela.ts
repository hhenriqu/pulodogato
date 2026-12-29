/**
 * O NOME DO MES NA TELA -- um lugar so (reformulacao 12/2026).
 *
 * O app mostrava "Dezembro De 2026" onde alguem capitalizou palavra por
 * palavra. A regra pt-BR e: mes minusculo no meio da frase ("em dezembro de
 * 2026") e so a PRIMEIRA letra maiuscula quando o rotulo abre a linha
 * ("Dezembro de 2026"). As duas formas saem daqui.
 *
 * Puro, sem `Date` no fuso local: 'AAAA-MM' entra, texto sai.
 */

export const MESES = [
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
] as const;

export const MESES_CURTOS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
] as const;

function partes(valor: string): [number, number] | null {
  const [ano, mes] = valor.slice(0, 7).split("-").map(Number);
  if (!ano || !mes || mes < 1 || mes > 12) return null;
  return [ano, mes];
}

/** "dezembro de 2026" (meio de frase). */
export function rotuloDoMes(valor: string): string {
  const p = partes(valor);
  if (!p) return valor;
  return `${MESES[p[1] - 1]} de ${p[0]}`;
}

/** "Dezembro de 2026" (abre a linha) ou "Dezembro 2026" quando `curto`. */
export function rotuloDoMesCapitalizado(valor: string, curto = false): string {
  const p = partes(valor);
  if (!p) return valor;
  const nome = MESES[p[1] - 1];
  const capital = nome.charAt(0).toUpperCase() + nome.slice(1);
  return curto ? `${capital} ${p[0]}` : `${capital} de ${p[0]}`;
}

/** Primeira letra maiuscula, o resto intacto ("dezembro de 2026" -> "Dezembro de 2026"). */
export function capitalizarInicio(texto: string): string {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
}

/** Soma meses a 'AAAA-MM'. */
export function somarMeses(valor: string, meses: number): string {
  const p = partes(valor);
  if (!p) return valor;
  const total = p[0] * 12 + (p[1] - 1) + meses;
  const ano = Math.floor(total / 12);
  const mes = (total % 12) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

/** "01 nov 2026" a partir de 'AAAA-MM-DD'. */
export function dataCurtaPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.slice(0, 10).split("-").map(Number);
  if (!ano || !mes || !dia) return iso;
  return `${String(dia).padStart(2, "0")} ${MESES_CURTOS[mes - 1]} ${ano}`;
}

/** "15/12" a partir de 'AAAA-MM-DD'. */
export function diaEMesCurto(iso: string): string {
  const [, mes, dia] = iso.slice(0, 10).split("-");
  return mes && dia ? `${dia}/${mes}` : iso;
}
