/**
 * PESSOAS: DIVIDIR COM QUEM NAO USA O APP (091, RN026) -- a parte pura.
 *
 * A pessoa e um nome na minha lista; o vinculo com uma conta do app e
 * opcional. O razao (`pessoa_lancamentos`) tem quatro tipos, e o saldo do mes
 * -- o que a pessoa me deve -- e a soma com estes sinais:
 *
 *     eu_paguei  +   paguei por ela
 *     paguei     +   eu paguei a ela (acerto)
 *     ela_pagou  -   ela pagou por mim
 *     recebi     -   ela me pagou (acerto)
 *
 * O banco faz a mesma conta em `refazer_conta_do_mes_da_pessoa` para a conta
 * prevista do mes. Esta funcao e a da TELA, e as duas precisam concordar: o
 * teste em scripts/test-pessoas.mjs fixa os mesmos casos do
 * database/tests/091_pessoas_e_a_conta_do_mes_test.sql.
 */

export type TipoDoLancamentoDaPessoa = "eu_paguei" | "ela_pagou" | "recebi" | "paguei";

export const TIPOS_DA_PESSOA: TipoDoLancamentoDaPessoa[] = [
  "eu_paguei",
  "ela_pagou",
  "recebi",
  "paguei",
];

export interface LancamentoDaPessoa {
  id: string;
  pessoa_id: string;
  tipo: TipoDoLancamentoDaPessoa;
  /** AAAA-MM-01 */
  competencia: string;
  data: string;
  descricao: string | null;
  valor: number | string;
  percentual?: number | string | null;
  transaction_id?: string | null;
}

export interface Pessoa {
  id: string;
  nome: string;
  usuario_id: string | null;
  ativa: boolean;
}

export interface MesDaPessoa {
  /** AAAA-MM */
  mes: string;
  /** O que paguei por ela no mes. */
  paguei_por_ela: number;
  /** O que ela pagou por mim no mes. */
  ela_pagou_por_mim: number;
  /** O que ela me pagou de acerto. */
  recebido: number;
  /** O que eu paguei a ela de acerto. */
  pago: number;
  /** Positivo: ela me deve. Negativo: eu devo a ela. */
  saldo: number;
  lancamentos: LancamentoDaPessoa[];
}

const centavos = (v: number) => Math.round(v * 100);
const reais = (c: number) => c / 100;

/** O sinal do tipo no saldo "o que a pessoa me deve". */
export function sinalDoTipo(tipo: TipoDoLancamentoDaPessoa): 1 | -1 {
  return tipo === "eu_paguei" || tipo === "paguei" ? 1 : -1;
}

/** O saldo de um conjunto de lancamentos, ao centavo. */
export function saldoDe(lancamentos: Pick<LancamentoDaPessoa, "tipo" | "valor">[]): number {
  return reais(
    lancamentos.reduce((soma, l) => soma + sinalDoTipo(l.tipo) * centavos(Number(l.valor)), 0)
  );
}

/**
 * Os meses da pessoa, do mais recente ao mais antigo, cada um com os totais
 * por tipo e o saldo. Dentro do mes, os lancamentos pela data, mais novo
 * primeiro.
 */
export function mesesDaPessoa(lancamentos: LancamentoDaPessoa[]): MesDaPessoa[] {
  const porMes = new Map<string, LancamentoDaPessoa[]>();
  for (const l of lancamentos) {
    const mes = String(l.competencia).slice(0, 7);
    const lista = porMes.get(mes) ?? [];
    lista.push(l);
    porMes.set(mes, lista);
  }

  const soma = (lista: LancamentoDaPessoa[], tipo: TipoDoLancamentoDaPessoa) =>
    reais(
      lista
        .filter((l) => l.tipo === tipo)
        .reduce((s, l) => s + centavos(Number(l.valor)), 0)
    );

  return Array.from(porMes.entries())
    .sort(([a], [b]) => (a < b ? 1 : a > b ? -1 : 0))
    .map(([mes, lista]) => ({
      mes,
      paguei_por_ela: soma(lista, "eu_paguei"),
      ela_pagou_por_mim: soma(lista, "ela_pagou"),
      recebido: soma(lista, "recebi"),
      pago: soma(lista, "paguei"),
      saldo: saldoDe(lista),
      lancamentos: [...lista].sort((a, b) =>
        a.data < b.data ? 1 : a.data > b.data ? -1 : 0
      ),
    }));
}

/** O saldo em aberto somando todos os meses. */
export function saldoEmAberto(meses: Pick<MesDaPessoa, "saldo">[]): number {
  return reais(meses.reduce((s, m) => s + centavos(m.saldo), 0));
}

/** O mes mais antigo com saldo, para o acerto cair nele por padrao. */
export function mesMaisAntigoEmAberto(
  meses: Pick<MesDaPessoa, "mes" | "saldo">[],
  sentido: "recebi" | "paguei"
): string | null {
  const abertos = meses
    .filter((m) => (sentido === "recebi" ? m.saldo > 0 : m.saldo < 0))
    .map((m) => m.mes)
    .sort();
  return abertos[0] ?? null;
}

/** A frase do saldo: quem deve a quem. */
export function fraseDoSaldo(nome: string, saldo: number, formatar: (v: number) => string): string {
  if (saldo > 0) return `${nome} te deve ${formatar(saldo)}`;
  if (saldo < 0) return `Você deve ${formatar(-saldo)} a ${nome}`;
  return "Tudo acertado";
}

/** O rotulo de cada tipo na lista. */
export function rotuloDoTipo(tipo: TipoDoLancamentoDaPessoa, nome: string): string {
  switch (tipo) {
    case "eu_paguei":
      return `Você pagou, parte de ${nome}`;
    case "ela_pagou":
      return `${nome} pagou, sua parte`;
    case "recebi":
      return `${nome} te pagou`;
    case "paguei":
      return `Você pagou a ${nome}`;
  }
}

/** Uma parte digitada no formulario: a pessoa e a porcentagem dela. */
export interface ParteDaPessoa {
  pessoaId: string;
  percentual: number;
}

/**
 * O que ha de errado nas partes do formulario, ou null. A soma passa de 100%
 * quando se divide a despesa com mais gente do que ela tem -- a minha parte e
 * o que sobra.
 */
export function problemaDasPartes(partes: ParteDaPessoa[]): string | null {
  const vistas = new Set<string>();
  let soma = 0;
  for (const p of partes) {
    if (!p.pessoaId) return "Escolha a pessoa de cada parte.";
    if (vistas.has(p.pessoaId)) return "A mesma pessoa aparece duas vezes na divisão.";
    vistas.add(p.pessoaId);
    if (!(p.percentual > 0 && p.percentual <= 100)) {
      return "A parte de cada pessoa tem que ser maior que 0% e no máximo 100%.";
    }
    soma += centavos(p.percentual);
  }
  if (soma > 10000) return "As partes das pessoas passam de 100% da despesa.";
  return null;
}

/** Divisao igual entre eu e as pessoas: a parte de cada pessoa, em %. */
export function parteIgual(quantasPessoas: number): number {
  if (quantasPessoas <= 0) return 0;
  return Math.floor((100 / (quantasPessoas + 1)) * 100) / 100;
}

/**
 * O que mudar no razao para as partes do formulario: o que entra, o que muda
 * de porcentagem e o que sai. As linhas gravadas sao as `eu_paguei` com
 * `transaction_id` daquela despesa.
 */
export function mudancasDasPartes(
  gravadas: { id: string; pessoa_id: string; percentual: number | string | null }[],
  desejadas: ParteDaPessoa[]
): {
  inserir: ParteDaPessoa[];
  atualizar: { id: string; percentual: number }[];
  apagar: string[];
} {
  const porPessoa = new Map(desejadas.map((d) => [d.pessoaId, d]));
  const jaGravada = new Set(gravadas.map((g) => g.pessoa_id));
  const atualizar: { id: string; percentual: number }[] = [];
  const apagar: string[] = [];
  for (const g of gravadas) {
    const d = porPessoa.get(g.pessoa_id);
    if (!d) apagar.push(g.id);
    else if (Number(g.percentual) !== d.percentual) atualizar.push({ id: g.id, percentual: d.percentual });
  }
  return {
    inserir: desejadas.filter((d) => !jaGravada.has(d.pessoaId)),
    atualizar,
    apagar,
  };
}

/** O nome digitado, pronto para gravar, ou a frase do problema. */
export function nomeDaPessoa(digitado: unknown): { nome: string } | { erro: string } {
  const nome = typeof digitado === "string" ? digitado.trim() : "";
  if (!nome) return { erro: "Digite o nome da pessoa." };
  if (nome.length > 80) return { erro: "O nome pode ter até 80 letras." };
  return { nome };
}
