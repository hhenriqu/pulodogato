// ---------------------------------------------------------------------------
// O VINCULO ENTRE A CONTA PREVISTA E UM LANCAMENTO QUE JA EXISTE
// ---------------------------------------------------------------------------
// O sintoma, medido em producao em 22/10/2026: o Helio lancou Aluguel,
// Condominio e IPTU do grupo Casa A MAO no dia 09/10, e as tres contas
// previstas das mesmas despesas continuaram `pending`. O dashboard somou as
// duas pontas -- o realizado (o lancamento) e o previsto (a conta) -- e a Lais
// viu R$ 406,73 de despesa onde o certo era R$ 237,81.
//
// A causa e que `POST /api/scheduled-transactions/{id}/pay` era a UNICA ponte
// entre previsto e realizado, e ela CRIA um lancamento novo. Quem lancou antes
// nao tinha como dizer "isto aqui ja e o pagamento daquela conta".
//
// Este modulo e a regra das duas perguntas que a ponte nova faz, e e puro de
// proposito -- a rota e o formulario so leem e gravam:
//
//   1. `problemaDoVinculo`: ESTE lancamento pode quitar ESTA prevista? E a
//      validacao do clique explicito, com a janela larga (`JANELA_DO_VINCULO`).
//   2. `previstaCorresponde`: este lancamento PARECE o pagamento daquela
//      prevista? E a regra da SUGESTAO, estreita (valor +-1%, vencimento +-7
//      dias, mesma categoria ou mesma descricao normalizada). Ela so serve para
//      perguntar -- nada e vinculado sem a pessoa confirmar.
//
//   3. `apelidoReconhece` / `apelidoParaAprender` (090): o nome com que a conta
//      fixa chega do banco ("Pix Tiago..." e o Aluguel), guardado na regra.
//      Entra na sugestao como uma terceira prova, ao lado de categoria e
//      descricao, e e aprendido na fusao (lib/services/fusao-com-a-prevista.ts).
//
// As duas moram juntas porque a segunda tem de ser um SUBCONJUNTO da primeira:
// sugerir um par que o clique "Sim" recusaria seria pior do que nao sugerir.
// `test-vinculo-da-prevista.mjs` prende isso.
// ---------------------------------------------------------------------------

import { ehFatura } from "@/lib/chave-da-fatura";
import { diasEntre, normalizeMerchant } from "@/lib/recurrence-detector";

// A chave do MyBank (`PREFIXO_DA_CHAVE_DO_MYBANK`, lib/emprestimo-do-mybank.ts)
// repetida em literal: importar de la puxaria o modulo inteiro do MyBank, com
// os aliases `@/`, para dentro de uma regra que so precisa do prefixo.
const PREFIXO_DO_MYBANK = "mybank:";

/**
 * A distancia maxima, em dias, entre o vencimento e a data do lancamento para o
 * vinculo EXPLICITO. Um mes para cada lado: cobre a conta paga adiantada no fim
 * do mes anterior e a paga com atraso, e recusa o lancamento de outro mes que
 * caiu no seletor por engano (o aluguel de setembro quitando o de outubro).
 */
export const JANELA_DO_VINCULO = 31;

/** A janela da SUGESTAO: estreita, porque ela pergunta sem a pessoa pedir. */
export const JANELA_DA_SUGESTAO = 7;

/** A tolerancia de valor da sugestao: 1% do valor previsto. */
export const TOLERANCIA_DA_SUGESTAO = 0.01;

/**
 * A tolerancia de valor quando a prevista e reconhecida PELO NOME QUE O BANCO
 * USA (o apelido da conta fixa, 090): 25% do previsto. O nome e a prova forte;
 * o valor so recusa o absurdo. O condominio previsto em R$ 295 chegou como
 * R$ 325 (10% a mais) e o IPTU de R$ 185,41 como R$ 183,22 -- os dois tem de
 * ser reconhecidos, e o 1% da sugestao comum recusaria o primeiro.
 */
export const TOLERANCIA_DO_APELIDO = 0.25;

/**
 * VALOR IGUAL AO CENTAVO E A MESMA DATA (Helio, 17/12/2026: "no geral mesma
 * data e mesmo valor tem grandes chances de ser a mesma despesa ou receita").
 * Sem nome nem categoria em comum, o par ainda e SUGERIDO quando o valor bate
 * exatamente e o lancamento caiu ate 1 dia do vencimento. Continua sendo so a
 * pergunta: nada e fundido sem a pessoa confirmar.
 */
export const JANELA_DO_VALOR_EXATO = 1;

/**
 * O apelido mais curto que reconhece alguma coisa, depois de normalizado. Um
 * apelido "pix" ou "ted" casaria com metade do extrato.
 */
export const TAMANHO_MINIMO_DO_APELIDO = 4;

/** O que a regra le da conta prevista. `direction` e o da view (027). */
export interface PrevistaParaVinculo {
  id: string;
  user_id: string;
  status: string;
  amount: number | string;
  due_date: string;
  direction: string | null;
  category_id?: string | null;
  description?: string | null;
  notes?: string | null;
  /**
   * Os nomes com que esta conta fixa chega do banco ou do conector
   * (`recurring_rules.aliases`, 090): "Pix Tiago Donizete de Moraes" para o
   * Aluguel. Vazio ou ausente na prevista avulsa, que nao tem regra.
   */
  apelidos?: readonly string[] | null;
}

/** O que a regra le do lancamento. */
export interface LancamentoParaVinculo {
  id: string;
  user_id: string;
  amount: number | string;
  transaction_date: string;
  transaction_type: string | null;
  category_id?: string | null;
  description?: string | null;
}

export type ProblemaDoVinculo =
  | "prevista_nao_pendente"
  | "prevista_de_transferencia"
  | "lancamento_de_outro"
  | "lancamento_de_transferencia"
  | "direcao_diferente"
  | "ja_vinculado"
  | "fora_da_janela";

/**
 * A direcao do lancamento: `transaction_type`, e o sinal so quando ele falta.
 *
 * O sinal e o fallback e nao a regra porque a HMO-181 consertou exatamente o
 * contrario -- lancamento cujo tipo saia do sinal. Mas linha antiga sem
 * `transaction_type` existe, e recusar o vinculo dela por "direcao diferente"
 * seria um erro sem explicacao.
 */
export function direcaoDoLancamento(
  l: Pick<LancamentoParaVinculo, "amount" | "transaction_type">
): "income" | "expense" | "transfer" {
  if (l.transaction_type === "income" || l.transaction_type === "expense") {
    return l.transaction_type;
  }
  if (l.transaction_type === "transfer") return "transfer";
  return Number(l.amount) > 0 ? "income" : "expense";
}

/**
 * A direcao da prevista: a coluna `direction` da view, com o mesmo `expense`
 * final da precedencia da 027. Nao refaz o COALESCE -- so cobre a linha que
 * chegou sem a coluna.
 */
export function direcaoDaPrevista(
  p: Pick<PrevistaParaVinculo, "direction">
): string {
  return p.direction ?? "expense";
}

/**
 * Fatura de cartao e transferencia prevista ficam FORA do vinculo.
 *
 * As duas tem DUAS pernas e a baixa delas aponta para a perna de saida, com o
 * estorno procurando a outra pelo elo (`/pay`, HMO-149/172). Vincular a um
 * lancamento solto deixaria a prevista "paga" sem a perna que o estorno espera,
 * e a divida do cartao sem quitar. Para elas o caminho continua sendo o `/pay`.
 */
function previstaDeTransferencia(p: PrevistaParaVinculo): boolean {
  if (direcaoDaPrevista(p) === "transfer") return true;
  return ehFatura(p.notes) || (p.notes ?? "").startsWith(PREFIXO_DO_MYBANK);
}

/**
 * ESTE lancamento pode quitar ESTA prevista? `null` quando pode.
 *
 * `vinculadoA` e o id da prevista que ja aponta para este lancamento, ou
 * `null`. Vem da rota, que e quem le o banco.
 *
 * A ordem das perguntas e a ordem das mensagens que fazem sentido: estado da
 * prevista primeiro (nada mais importa se ela ja foi paga), dono depois, e as
 * comparacoes de conteudo por ultimo.
 */
export function problemaDoVinculo(params: {
  prevista: PrevistaParaVinculo;
  lancamento: LancamentoParaVinculo;
  vinculadoA: string | null;
}): ProblemaDoVinculo | null {
  const { prevista, lancamento, vinculadoA } = params;

  if (prevista.status !== "pending") return "prevista_nao_pendente";
  if (previstaDeTransferencia(prevista)) return "prevista_de_transferencia";

  // O MESMO DONO. A prevista de grupo e uma linha so, do dono dela, e o
  // realizado de grupo sai do lancamento pelo trigger (`group_share_entries`,
  // 033). Vincular ao lancamento de OUTRO membro faria a prevista do Helio
  // ficar paga com o dinheiro da Lais -- e o estorno (apagar o lancamento)
  // dependeria de uma pessoa que nao e dona da prevista.
  if (lancamento.user_id !== prevista.user_id) return "lancamento_de_outro";

  const direcao = direcaoDoLancamento(lancamento);
  if (direcao === "transfer") return "lancamento_de_transferencia";
  if (direcao !== direcaoDaPrevista(prevista)) return "direcao_diferente";

  if (vinculadoA && vinculadoA !== prevista.id) return "ja_vinculado";

  const distancia = Math.abs(
    diasEntre(prevista.due_date, lancamento.transaction_date)
  );
  if (!(distancia <= JANELA_DO_VINCULO)) return "fora_da_janela";

  return null;
}

export function mensagemDoVinculo(problema: ProblemaDoVinculo): string {
  switch (problema) {
    case "prevista_nao_pendente":
      return "Esta conta prevista não está em aberto.";
    case "prevista_de_transferencia":
      return "Fatura de cartão e transferência não se vinculam a um lançamento: use o botão de pagar.";
    case "lancamento_de_outro":
      return "O lançamento precisa ser seu, o mesmo dono da conta prevista.";
    case "lancamento_de_transferencia":
      return "Uma transferência não quita uma conta prevista.";
    case "direcao_diferente":
      return "O lançamento e a conta prevista estão em direções diferentes (receita e despesa).";
    case "ja_vinculado":
      return "Este lançamento já quita outra conta prevista.";
    case "fora_da_janela":
      return `O lançamento está a mais de ${JANELA_DO_VINCULO} dias do vencimento.`;
  }
}

// ---------------------------------------------------------------------------
// O APELIDO DA CONTA FIXA (090)
// ---------------------------------------------------------------------------
// O pedido (Helio, 17/12/2026): o Mercado Pago chamou o condominio de
// "Associacao de Proprietarios", o IPTU de "Pref. Braganca Paulista" e o aluguel
// de "Pix Tiago Donizete de Moraes". Nenhum dos tres tem a descricao nem a
// categoria da conta prevista, e o condominio veio R$ 30 acima -- a sugestao
// comum nao reconheceu nenhum e o extrato lancou os tres de novo.
//
// O apelido e o nome com que a conta chega, guardado na REGRA (a conta fixa
// inteira, nao um mes): a fusao aprende sozinha ("Pix Tiago..." passa a ser um
// apelido do Aluguel) e a pessoa pode escrever um a mao. A comparacao e pelo
// nome normalizado (`normalizeMerchant`), por PALAVRAS INTEIRAS: o apelido
// "tiago donizete" reconhece "Pix enviado Tiago Donizete de Moraes", e "ana"
// nao reconhece "banana".

/** A chave com que o apelido e comparado. "" quando nao serve. */
export function chaveDoApelido(nome: string | null | undefined): string {
  const chave = normalizeMerchant(nome ?? "");
  return chave.length >= TAMANHO_MINIMO_DO_APELIDO ? chave : "";
}

/** Algum apelido da prevista aparece, em palavras inteiras, na descricao? */
export function apelidoReconhece(
  apelidos: readonly string[] | null | undefined,
  descricao: string | null | undefined
): boolean {
  if (!apelidos || apelidos.length === 0) return false;
  const alvo = normalizeMerchant(descricao ?? "");
  if (!alvo) return false;
  const emPalavras = ` ${alvo} `;
  return apelidos.some((a) => {
    const chave = chaveDoApelido(a);
    return chave !== "" && emPalavras.includes(` ${chave} `);
  });
}

/**
 * O apelido que a fusao deve guardar na conta fixa, ou `null` quando nao ha o
 * que aprender: a descricao do lancamento ja e o nome da prevista, ja e
 * reconhecida por um apelido, ou e curta demais para reconhecer alguma coisa.
 * Devolve a descricao como a pessoa a viu (aparada), para a tela da conta
 * fixa mostrar "Pix Tiago Donizete de Moraes" e nao a chave normalizada.
 */
export function apelidoParaAprender(
  prevista: Pick<PrevistaParaVinculo, "description" | "apelidos">,
  descricaoDoLancamento: string | null | undefined
): string | null {
  const nome = (descricaoDoLancamento ?? "").trim().replace(/\s+/g, " ");
  const chave = chaveDoApelido(nome);
  if (!chave) return null;
  if (chave === normalizeMerchant(prevista.description ?? "")) return null;
  if (apelidoReconhece(prevista.apelidos, nome)) return null;
  return nome.slice(0, 120);
}

/** Quantos apelidos uma conta fixa guarda; ao passar, sai o mais antigo. */
export const MAXIMO_DE_APELIDOS = 20;

/**
 * A lista de apelidos depois de acrescentar `novo`, sem repetir chave e com
 * no maximo `MAXIMO_DE_APELIDOS` (o mais antigo sai). `null` quando nada muda.
 */
export function apelidosComONovo(
  atuais: readonly string[] | null | undefined,
  novo: string
): string[] | null {
  const chaveNova = chaveDoApelido(novo);
  if (!chaveNova) return null;
  const lista = (atuais ?? []).filter((a) => chaveDoApelido(a) !== "");
  if (lista.some((a) => chaveDoApelido(a) === chaveNova)) return null;
  return [...lista, novo.trim()].slice(-MAXIMO_DE_APELIDOS);
}

/**
 * Limpa a lista que a pessoa digitou na conta fixa: apara, tira vazios, curtos
 * e repetidos (pela chave), e corta no maximo.
 */
export function apelidosLimpos(lista: readonly unknown[]): string[] {
  const vistos = new Set<string>();
  const saida: string[] = [];
  for (const bruto of lista) {
    if (typeof bruto !== "string") continue;
    const nome = bruto.trim().replace(/\s+/g, " ").slice(0, 120);
    const chave = chaveDoApelido(nome);
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    saida.push(nome);
  }
  return saida.slice(-MAXIMO_DE_APELIDOS);
}

/**
 * O lancamento PARECE o pagamento desta prevista? E a regra da sugestao.
 *
 *   - passa em `problemaDoVinculo` (sem vinculo anterior): sugerir o que o
 *     clique "Sim" recusaria e pior do que nao sugerir;
 *   - valor igual com tolerancia de 1% do PREVISTO, em centavos. A conta de luz
 *     que veio R$ 3 maior nao e sugerida -- a pessoa vincula pela agenda;
 *   - vencimento a +-7 dias da data do lancamento;
 *   - mesma categoria OU mesma descricao normalizada. So valor e data juntaria
 *     o condominio de R$ 295 com o mercado de R$ 295 da mesma semana;
 *   - OU um APELIDO da conta fixa na descricao (090). Ai o nome ja e a prova,
 *     e a tolerancia de valor abre para `TOLERANCIA_DO_APELIDO`;
 *   - OU valor igual ao centavo a ate 1 dia do vencimento
 *     (`JANELA_DO_VALOR_EXATO`): o mesmo valor no mesmo dia quase sempre e a
 *     mesma conta.
 */
export function previstaCorresponde(
  prevista: PrevistaParaVinculo,
  lancamento: LancamentoParaVinculo
): boolean {
  if (problemaDoVinculo({ prevista, lancamento, vinculadoA: null })) {
    return false;
  }

  const peloApelido = apelidoReconhece(prevista.apelidos, lancamento.description);

  const previsto = Math.round(Math.abs(Number(prevista.amount)) * 100);
  const lancado = Math.round(Math.abs(Number(lancamento.amount)) * 100);
  if (!Number.isFinite(previsto) || !Number.isFinite(lancado)) return false;
  const tolerancia = Math.round(
    previsto * (peloApelido ? TOLERANCIA_DO_APELIDO : TOLERANCIA_DA_SUGESTAO)
  );
  if (Math.abs(previsto - lancado) > tolerancia) return false;

  const distancia = Math.abs(
    diasEntre(prevista.due_date, lancamento.transaction_date)
  );
  if (distancia > JANELA_DA_SUGESTAO) return false;

  const mesmaCategoria =
    Boolean(prevista.category_id) &&
    prevista.category_id === lancamento.category_id;

  const chavePrevista = normalizeMerchant(prevista.description ?? "");
  const mesmaDescricao =
    chavePrevista !== "" &&
    chavePrevista === normalizeMerchant(lancamento.description ?? "");

  const valorEDataIguais = previsto === lancado && distancia <= JANELA_DO_VALOR_EXATO;

  return mesmaCategoria || mesmaDescricao || peloApelido || valorEDataIguais;
}

/**
 * As previstas que o lancamento parece pagar, da mais proxima para a mais
 * distante (dias do vencimento, depois diferenca de valor). A tela pergunta
 * pela primeira e oferece as outras.
 */
export function previstasCorrespondentes<P extends PrevistaParaVinculo>(
  previstas: P[],
  lancamento: LancamentoParaVinculo
): P[] {
  const distancia = (p: P) =>
    Math.abs(diasEntre(p.due_date, lancamento.transaction_date));
  const diferenca = (p: P) =>
    Math.abs(Math.abs(Number(p.amount)) - Math.abs(Number(lancamento.amount)));

  return previstas
    .filter((p) => previstaCorresponde(p, lancamento))
    .sort((a, b) => distancia(a) - distancia(b) || diferenca(a) - diferenca(b));
}

/**
 * Os lancamentos que a pessoa pode escolher para uma prevista, no seletor da
 * agenda ("Ja lancei -- vincular"). Todos os que `problemaDoVinculo` aceita;
 * os que a regra da sugestao reconhece vem primeiro e marcados.
 */
export function lancamentosParaEscolher<L extends LancamentoParaVinculo>(
  prevista: PrevistaParaVinculo,
  lancamentos: L[],
  vinculadosAOutra: ReadonlySet<string>
): (L & { sugerido: boolean })[] {
  const distancia = (l: L) =>
    Math.abs(diasEntre(prevista.due_date, l.transaction_date));

  return lancamentos
    .filter(
      (l) =>
        !problemaDoVinculo({
          prevista,
          lancamento: l,
          vinculadoA: vinculadosAOutra.has(l.id) ? "outra" : null,
        })
    )
    .map((l) => ({ ...l, sugerido: previstaCorresponde(prevista, l) }))
    .sort(
      (a, b) =>
        Number(b.sugerido) - Number(a.sugerido) || distancia(a) - distancia(b)
    );
}

/**
 * O lado inverso do seletor (090): as contas previstas que a pessoa pode
 * escolher para FUNDIR com um lancamento que ja existe, a partir da linha do
 * lancamento ("Fundir com conta prevista"). Todas as que `problemaDoVinculo`
 * aceita; as que a sugestao reconhece vem primeiro e marcadas, depois a mais
 * perto da data do lancamento.
 */
export function previstasParaEscolher<P extends PrevistaParaVinculo>(
  lancamento: LancamentoParaVinculo,
  previstas: P[]
): (P & { sugerido: boolean })[] {
  const distancia = (p: P) =>
    Math.abs(diasEntre(p.due_date, lancamento.transaction_date));

  return previstas
    .filter((p) => !problemaDoVinculo({ prevista: p, lancamento, vinculadoA: null }))
    .map((p) => ({ ...p, sugerido: previstaCorresponde(p, lancamento) }))
    .sort(
      (a, b) =>
        Number(b.sugerido) - Number(a.sugerido) || distancia(a) - distancia(b)
    );
}

/**
 * A conta prevista que cada linha do EXTRATO parece pagar (090), uma prevista
 * por linha e uma linha por prevista. O extrato traz o aluguel de dezembro uma
 * vez so; se duas linhas parecessem o mesmo aluguel, a segunda nao pode ganhar
 * a mesma sugestao -- confirmar as duas daria baixa duas vezes.
 *
 * A escolha e gulosa pelo par mais perto (dias, depois diferenca de valor) e
 * com o reconhecimento pelo NOME na frente: um "Pix Tiago..." reconhecido pelo
 * apelido ganha do lancamento que so tem o mesmo valor.
 */
export function previstasDasLinhas<P extends PrevistaParaVinculo>(
  linhas: LancamentoParaVinculo[],
  previstas: P[]
): Map<string, P> {
  const pares: { linha: string; prevista: P; nome: number; dias: number; valor: number }[] = [];
  for (const l of linhas) {
    for (const p of previstas) {
      if (!previstaCorresponde(p, l)) continue;
      pares.push({
        linha: l.id,
        prevista: p,
        nome: apelidoReconhece(p.apelidos, l.description) ? 0 : 1,
        dias: Math.abs(diasEntre(p.due_date, l.transaction_date)),
        valor: Math.abs(Math.abs(Number(p.amount)) - Math.abs(Number(l.amount))),
      });
    }
  }
  pares.sort((a, b) => a.nome - b.nome || a.dias - b.dias || a.valor - b.valor);

  const saida = new Map<string, P>();
  const usadas = new Set<string>();
  for (const par of pares) {
    if (saida.has(par.linha) || usadas.has(par.prevista.id)) continue;
    saida.set(par.linha, par.prevista);
    usadas.add(par.prevista.id);
  }
  return saida;
}

/**
 * A prevista que o CONECTOR pode baixar sozinho ao lancar (090), ou `null`.
 *
 * O conector so cria -- e foi por ele que o condominio, o IPTU e o aluguel de
 * 10/12 entraram em dobro. Aqui ele ganha o direito de dar a baixa, mas so
 * quando nao ha duvida, que e a regra que o Securo tambem segue para ligar uma
 * conta recorrente a uma cobranca sem perguntar:
 *
 *   - UMA prevista corresponde (`previstasCorrespondentes`); duas sao uma
 *     pergunta, nao uma escolha;
 *   - e ela e reconhecida PELO NOME: um apelido da conta fixa, ou a mesma
 *     descricao normalizada. Mesma categoria ou mesmo valor sozinhos ficam
 *     como sugestao, que o conector devolve em texto para a pessoa confirmar.
 */
export function previstaParaBaixaAutomatica<P extends PrevistaParaVinculo>(
  previstas: P[],
  lancamento: LancamentoParaVinculo
): P | null {
  const parecidas = previstasCorrespondentes(previstas, lancamento);
  if (parecidas.length !== 1) return null;
  const [p] = parecidas;
  const chave = normalizeMerchant(lancamento.description ?? "");
  const peloNome =
    apelidoReconhece(p.apelidos, lancamento.description) ||
    (chave !== "" && chave === normalizeMerchant(p.description ?? ""));
  return peloNome ? p : null;
}
