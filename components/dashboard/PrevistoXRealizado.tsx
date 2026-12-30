"use client";

// -----------------------------------------------------------------------------
// O BLOCO "PREVISTO x REALIZADO" DO PAINEL (HMO-186)
// -----------------------------------------------------------------------------
// Duas linhas -- entradas e despesas -- cada uma com o que o periodo PREVIA e
// o que de fato ACONTECEU, mais a diferenca entre os dois. (O Resultado saiu
// daqui em 05/11/2026 e foi para os cartoes principais do painel.)
//
// Componente burro, igual ao SeletorDePeriodo: a aritmetica toda (somar a
// agenda, calcular a diferenca, escalar as barras, decidir em que linha "mais"
// e melhor) mora em lib/previsto-x-realizado.ts, onde o teste alcanca sem
// montar React. O que sobra aqui e marcacao.
//
// AS BARRAS SAO DUAS, NAO UMA DE PROGRESSO
// -----------------------------------------
// A tentacao era usar o <Progress> que o painel ja tem, com realizado sobre
// previsto. Nao serve: progresso satura em 100%, e o caso interessante e
// justamente o estouro -- gastar o dobro do previsto e ver a mesma barra cheia
// de quem gastou exatamente o previsto. Duas barras na mesma escala mostram a
// razao entre os numeros em qualquer direcao, inclusive negativa.
//
// O QUE ESTE BLOCO NAO PODE DEIXAR O USUARIO CONCLUIR
// ---------------------------------------------------
// Que a diferenca em despesas e "estouro de plano". As duas colunas nao cobrem
// o mesmo universo: o previsto e a AGENDA (aluguel, escola, salario) e o
// realizado e tudo (agenda + supermercado + posto + lanche de terca). Para a
// maioria das pessoas despesa realizada vai passar da prevista quase todo mes,
// e isso e normal. Dai a nota de rodape e a contagem de linhas da agenda: sem
// elas o bloco produz um numero plausivel e uma conclusao falsa -- que e o pior
// defeito que uma tela de dinheiro pode ter, porque nao levanta suspeita.
//
// E dai, tambem, o estado `semPrevisao`: com a agenda vazia o bloco NAO mostra
// "previsto R$ 0,00". Zero contra R$ 4.000 realizados se le como "R$ 4.000
// acima do previsto", quando o que houve foi ausencia de previsao.
// -----------------------------------------------------------------------------

import {
  BarraFina,
  CartaoDoPainel,
  Chip,
  LinkDoRodape,
} from "@/components/dashboard/CartaoDoPainel";
import {
  compararPrevistoRealizado,
  type PrevistoDoPeriodo,
  type RealizadoDoPeriodo,
} from "@/lib/previsto-x-realizado";

import { Dica } from "@/components/ui/dica";
const moeda = (valor: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);

/**
 * A diferenca com sinal explicito.
 *
 * `+`/`−` escritos a mao em vez de `signDisplay: "always"` do Intl porque o
 * sinal do Intl cola no simbolo da moeda (`+R$ 100,00`) e porque o zero
 * merece palavra, nao sinal: "igual ao previsto" e uma informacao, "+ R$ 0,00"
 * e um enigma.
 */
function Diferenca({
  valor,
  maiorEMelhor,
}: {
  valor: number;
  maiorEMelhor: boolean;
}) {
  if (valor === 0) {
    return (
      <span className="text-muted-foreground">Igual ao previsto</span>
    );
  }

  // Quem e "bom" depende da linha: entrada acima do previsto e boa, despesa
  // acima do previsto nao e. A decisao vem da lib, nao de um ternario aqui.
  const bom = maiorEMelhor ? valor > 0 : valor < 0;

  // Em PALAVRAS, e nao "+"/"−" (avaliacao de UX, 12/2026): a linha de
  // despesas dizia "Diferença: −R$ 270,62" em verde ao lado do chip
  // "+R$ 270,62 economizados" -- o mesmo dinheiro com dois sinais.
  return (
    <span className={bom ? "text-success" : "text-destructive"}>
      {moeda(Math.abs(valor))} {valor > 0 ? "acima" : "abaixo"} do previsto
    </span>
  );
}

interface Props {
  previsto: PrevistoDoPeriodo;
  realizado: RealizadoDoPeriodo;
  /** O periodo em uma palavra, como o resto do painel o nomeia. */
  rotulo: string;
  /**
   * A rota nao conseguiu ler a direcao das linhas da agenda. Sem ela toda linha
   * cairia em despesa, e o resultado previsto ficaria negativo no valor do
   * salario -- um numero plausivel que ninguem calculou.
   */
  indisponivel?: boolean;
}

export function PrevistoXRealizado({
  previsto,
  realizado,
  rotulo,
  indisponivel = false,
}: Props) {
  const comparacao = compararPrevistoRealizado(previsto, realizado);
  const { semPrevisao } = comparacao;
  // A linha "Resultado" saiu deste bloco em 05/11/2026: o Resultado do mes
  // mora nos cartoes principais do painel, logo acima, com o realizado e o
  // esperado. Repeti-lo aqui seria o mesmo numero em dois lugares da tela. A
  // lib continua devolvendo as tres linhas (ela tem suite propria); quem
  // escolhe o que este bloco desenha e ele.
  const linhas = comparacao.linhas.filter(
    (linha) => linha.chave !== "resultado"
  );

  // A nota que impede a leitura errada mora na dica do titulo, e so quando ha
  // comparacao na tela: sem ela a diferenca em despesas se le como estouro de
  // orcamento, e o que ela mede na maioria dos meses e apenas o gasto que
  // ninguem agenda.
  const comComparacao = !indisponivel && !semPrevisao;
  // O cabecalho do cartao, no padrao da Visao Geral (redesenho de 12/2026):
  // titulo pequeno, a `Dica` ao lado, o periodo como subtitulo.
  const dica = comComparacao && (
    <Dica rotulo="De onde vem o previsto">
      O previsto vem da agenda —{" "}
      {previsto.quantidade === 1
        ? "1 conta ou receita"
        : `${previsto.quantidade} contas e receitas`}{" "}
      com vencimento em {rotulo}. Gasto que não está na agenda (mercado,
      combustível, compras do dia) aparece só no realizado, então despesa
      realizada acima da prevista é o normal.
    </Dica>
  );

  if (indisponivel) {
    return (
      <CartaoDoPainel titulo="Previsto x Realizado" tom="tracejado">
        <p className="-mt-2 mb-3 text-xs text-muted-foreground first-letter:uppercase">
          {rotulo}
        </p>
        <p className="text-sm text-muted-foreground">
          Não foi possível ler se cada conta prevista é entrada ou saída, e sem
          isso o resultado previsto sairia errado. Os números do realizado
          continuam nos outros blocos.
        </p>
      </CartaoDoPainel>
    );
  }

  if (semPrevisao) {
    return (
      <CartaoDoPainel
        titulo="Previsto x Realizado"
        tom="tracejado"
        rodape={
          <LinkDoRodape href="/dashboard/recurrences">
            Cadastrar o que é fixo
          </LinkDoRodape>
        }
      >
        {/* So a PRIMEIRA letra em maiuscula, pelo CSS: `capitalize` punha
            maiuscula em toda palavra ("Setembro De 2026"). */}
        <p className="-mt-2 mb-3 text-xs text-muted-foreground first-letter:uppercase">
          {rotulo}
        </p>
        <p className="text-sm text-muted-foreground">
          Não havia nada previsto em {rotulo} — nenhuma conta ou receita na
          agenda. No período entraram{" "}
          <span className="font-medium text-foreground">{moeda(realizado.entradas)}</span> e
          saíram{" "}
          <span className="font-medium text-foreground">{moeda(realizado.despesas)}</span>,
          mas não há previsão para comparar com eles.
        </p>
      </CartaoDoPainel>
    );
  }

  // As despesas dizem se SOBROU: previsto menos realizado. Positivo e
  // economia; negativo e o quanto passou do previsto -- o chip diz qual.
  const despesas = linhas.find((l) => l.chave === "despesas");
  const economia = despesas ? -despesas.diferenca : 0;

  return (
    <CartaoDoPainel
      titulo="Previsto x Realizado"
      extra={dica}
      rodape={
        <LinkDoRodape href="/dashboard/bills">
          Ver a agenda do período
        </LinkDoRodape>
      }
    >
      <p className="-mt-2 mb-4 text-xs text-muted-foreground first-letter:uppercase">
        {rotulo}
      </p>
      {/* O cabecalho da grade, so para leitor de tela: visualmente cada fila
          diz "R$ realizado de R$ previsto", e quem ouve precisa saber qual
          numero e qual coluna. A ordem e a das colunas de cada fila. */}
      <div className="sr-only">
        <span>Linha</span> <span>Previsto</span> <span>Realizado</span>{" "}
        <span>Diferença</span>
      </div>
      <div className="space-y-4">
        {linhas.map((linha) => {
          const ehEntrada = linha.chave === "entradas";
          // A barra e o realizado SOBRE o previsto (cheia = bateu o previsto).
          // Sem previsto, cheia se houve realizado: nao ha meta para dividir.
          const fracao =
            linha.previsto > 0
              ? linha.realizado / linha.previsto
              : linha.realizado > 0
                ? 1
                : 0;
          return (
            <div key={linha.chave} className="space-y-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm">
                <span className="text-foreground/90">
                  {ehEntrada ? "Entradas (Receitas)" : "Saídas (Despesas)"}
                </span>
                {/* Os rotulos `sr-only` ficam colados no valor: "Realizado
                    R$ X de Previsto R$ Y" para quem ouve. */}
                <span className="text-muted-foreground">
                  <span className="sr-only">Realizado </span>
                  <span className="font-semibold text-foreground">
                    {moeda(linha.realizado)}
                  </span>{" "}
                  de <span className="sr-only">Previsto </span>
                  {moeda(linha.previsto)}
                </span>
              </div>
              {/* Cores DIFERENTES por linha: esmeralda para o que entra,
                  cobalto para o que sai. Duas barras iguais nao diziam qual
                  era qual sem ler o rotulo. */}
              <BarraFina
                valor={fracao}
                cor={ehEntrada ? "bg-progress" : "bg-primary"}
                rotulo={
                  ehEntrada
                    ? "O que entrou, sobre o previsto"
                    : "O que saiu, sobre o previsto"
                }
              />
              <p className="text-right text-xs text-muted-foreground">
                <Diferenca
                  valor={linha.diferenca}
                  maiorEMelhor={linha.maiorEMelhor}
                />
              </p>
            </div>
          );
        })}
      </div>
      {despesas && economia !== 0 && (
        <div className="mt-4">
          <Chip tom={economia > 0 ? "positivo" : "alerta"}>
            {economia > 0
              ? `+${moeda(economia)} economizados`
              : `${moeda(-economia)} acima do previsto`}
          </Chip>
        </div>
      )}
    </CartaoDoPainel>
  );
}
