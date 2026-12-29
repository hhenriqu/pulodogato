"use client";

// -----------------------------------------------------------------------------
// OS TRES NUMEROS DA ISSUE: Total, Previsto e Realizado (HMO-246)
// -----------------------------------------------------------------------------
// "Essas telas devem contar apenas com Total, Previsto, Realizado."
//
// ARQUIVO PROPRIO, E ISSO NAO E ORGANIZACAO
// -----------------------------------------
// E o que torna estes tres cartoes TESTAVEIS. `TelaDeMovimentacao.tsx` importa
// `next/navigation` no topo, e `next/navigation` NAO roda no node: ele e
// resolvido pelo runtime do Next (ver o cabecalho de
// scripts/resolve-next-subpaths.mjs). Com os cartoes la dentro, um teste que
// renderizasse a marcacao morreria no import -- e e por isso que este recorte
// mora aqui, sem hook nenhum. Props entram, marcacao sai.
//
// AS DUAS CLASSES DE DEFEITO QUE SO A MARCACAO DENUNCIA
// ----------------------------------------------------
//   1. NUMERO CERTO NO CARTAO ERRADO. `resumoDaTela` tem 34 assercoes e 26
//      mutantes, e TODAS passariam verdes com o JSX imprimindo `previsto` no
//      cartao "Realizado": a aritmetica estaria exata e a tela ignorando ela.
//      Nao quebra build, nao fica vazio, e os dois numeros sao plausiveis. A
//      unica coisa que denuncia e ler o HTML.
//
//   2. O ZERO CONFIANTE. Sem leitura, estes cartoes NAO podem imprimir
//      "R$ 0,00". Numa tela que responde "quanto eu gastei neste mes", um zero
//      sem dado atras nao parece erro -- parece um mes barato. E "nao aparece"
//      e propriedade da marcacao: nenhum teste de funcao pura alcanca.
//
// Ver scripts/test-cartoes-da-tela.mjs.
//
// TRES CARTOES, E SO TRES
// -----------------------
// O que nao e cartao fica escrito em uma linha embaixo do cartao a que
// pertence: o previsto que JA VENCEU e nota do cartao "Previsto". Na tela de
// Despesas um quarto cartao vermelho seria lido como mais uma divida; na de
// Receitas ele diria que o atraso de quem paga voce e divida sua.
// -----------------------------------------------------------------------------

import { CalendarClock, CircleCheck } from "lucide-react";
import {
  BarraDoHero,
  HeroCobaltCard,
  SeloDoHero,
} from "@/components/ds/HeroCobaltCard";
import { CategoryIconBox } from "@/components/ds/CategoryIconBox";
import { Superficie } from "@/components/ds/Superficie";
import { NumeroIndisponivel } from "@/components/SemRede";
import { podeMostrarNumero, type EstadoDaLeitura } from "@/lib/offline-leitura";
import { LEGENDA_DO_BRUTO } from "@/lib/legenda-do-bruto-e-do-liquido";
import { LEGENDA_DO_A_RECEBER_DO_MYBANK } from "@/lib/leituras-do-mybank";
import type {
  ResumoDoCartao,
  TelaDeMovimentacao as TelaDoCatalogo,
} from "@/lib/telas-de-movimentacao";

import { Dica } from "@/components/ui/dica";
const moeda = (valor: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);

export function CartoesDaTela({
  tela,
  cor,
  resumo,
  vencido,
  estado,
}: {
  /** A tela do catalogo: e dela que saem as duas legendas. */
  tela: TelaDoCatalogo;
  /** A classe de cor da tela, em token. Ver `APARENCIA` no container. */
  cor: string;
  /**
   * `null` = nao houve leitura. Nenhum numero pode sair daqui.
   *
   * `ResumoDoCartao` e nao `ResumoDaTela` desde a HMO-364: o reembolso
   * previsto do grupo entra DENTRO de `previsto` na aba Receitas, e sem o campo
   * ao lado nao ha como a tela dizer que ele esta ali -- um valor a mais sem
   * rotulo e indistinguivel de bug.
   *
   * E `ResumoDoCartao` e nao `ResumoComReembolso` desde a HMO-379, pela MESMA
   * razao aplicada a segunda promessa: `a_receber_do_mybank` chegava no corpo
   * da rota desde a HMO-372 e o tipo daqui nao tinha o campo, entao o valor
   * entrava no «Previsto» de Receitas MUDO -- R$ 30,00 em cima de "Nada
   * previsto neste periodo".
   */
  resumo: ResumoDoCartao | null;
  vencido: { total: number; quantidade: number };
  estado: EstadoDaLeitura | null;
}) {
  /**
   * O valor, ou o travessao.
   *
   * A porta unica de todo numero destes cartoes. `podeMostrarNumero` responde
   * "ha dado atras disto" (ver lib/offline-leitura.ts) e `resumo` responde "a
   * resposta trouxe o campo" -- as duas condicoes, porque uma resposta antiga
   * guardada no aparelho pode ser `ok` e nao ter `resumo`.
   */
  const numero = (valor: number | undefined) =>
    podeMostrarNumero(estado) && resumo ? (
      moeda(valor ?? 0)
    ) : (
      <NumeroIndisponivel />
    );

  return (
    /* grid-cols-1 explicito: sem ele o `grid` estoura a largura no celular e a
       pagina ganha scroll horizontal. O Hero e a faixa so ficam lado a lado a
       partir de `xl`: com a sidebar, abaixo disso a faixa de dois numeros
       quebraria o valor no meio. */
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[5fr_7fr]">
      {/* O TOTAL E O HERO DA TELA: previsto + realizado, com a barra do quanto
          ja andou. A contagem mora no selo do canto, desenhado DEPOIS do
          numero (posicao absoluta): quem le em ordem ouve o rotulo e o valor
          juntos. */}
      <HeroCobaltCard
        titulo={`Total em ${tela.titulo.toLowerCase()}`}
        valor={numero(resumo?.total)}
        subvalor="previsto + realizado no período"
        meio={
          podeMostrarNumero(estado) && resumo && resumo.total > 0 ? (
            <BarraDoHero
              fracao={resumo.realizado / resumo.total}
              rotulo="Parte do total que já foi realizada"
            />
          ) : undefined
        }
        rodape={
          resumo && podeMostrarNumero(estado) ? (
            <span className="flex flex-wrap gap-x-4 gap-y-1">
              <span>
                Realizado:{" "}
                <strong className="font-semibold text-hero-foreground">
                  {moeda(resumo.realizado)}
                </strong>
                {resumo.total > 0
                  ? ` (${Math.round((resumo.realizado / resumo.total) * 100)}%)`
                  : ""}
              </span>
              <span>
                Previsto:{" "}
                <strong className="font-semibold text-hero-foreground">
                  {moeda(resumo.previsto)}
                </strong>
              </span>
            </span>
          ) : undefined
        }
      >
        <div className="absolute right-5 top-5 sm:right-6 sm:top-6">
          <SeloDoHero>
            {podeMostrarNumero(estado) && resumo
              ? `${resumo.quantidade} lançamento${resumo.quantidade === 1 ? "" : "s"}`
              : "—"}
          </SeloDoHero>
        </div>
      </HeroCobaltCard>

      {/* PREVISTO E REALIZADO: um card branco, dois numeros, divisoria fina. */}
      <Superficie className="grid grid-cols-1 gap-y-5 p-5 sm:grid-cols-2 sm:p-6">
        <div className="flex min-w-0 flex-wrap content-start items-center gap-x-1 sm:pr-6">
          <div className="mb-4 basis-full">
            <CategoryIconBox icone={CalendarClock} tom="ambar" tamanho="lg" />
          </div>
          <p className="text-[15px] font-medium text-foreground">Previsto no período</p>
          {/* A pergunta que este numero responde (HMO-364, F5): ver o
              comentario mais abaixo, onde a legenda morava. */}
          {tela.tipo === "expense" && (
            <Dica rotulo="O que este número responde">{LEGENDA_DO_BRUTO}</Dica>
          )}
          <p className="mt-1 basis-full text-2xl font-bold tracking-tight text-foreground tabular-nums">
            {numero(resumo?.previsto)}
          </p>
          <p className="basis-full text-xs text-muted-foreground">{tela.oQueOPrevistoE}</p>
          {/*
            O VENCIDO E NOTA, NAO CARTAO. A issue pede tres numeros, e o
            sentido desta linha muda com a tela: em Despesas e divida sua
            atrasada; em Receitas e atraso de quem paga voce. Um quarto cartao
            vermelho diria a mesma coisa nas duas.

            `podeMostrarNumero` tambem aqui, e nao so nos tres: "R$ 400 já
            venceu" dito sobre um cache de ontem e uma divida que pode ja ter
            sido paga.
          */}
          {podeMostrarNumero(estado) && vencido.quantidade > 0 && (
            <p className="basis-full text-xs text-warning">
              {moeda(vencido.total)} em {vencido.quantidade}{" "}
              {vencido.quantidade === 1 ? "linha" : "linhas"} que já
              {vencido.quantidade === 1 ? " venceu" : " venceram"}
            </p>
          )}

          {/*
            O REEMBOLSO DO GRUPO, DITO ONDE ELE ESTA (HMO-364, fase F3).

            O valor JA ESTA dentro do numero acima -- `resumoComReembolsoPrevisto`
            o soma no «Previsto» da aba Receitas. Esta linha existe porque sem
            ela ele seria invisivel: o cartao subiria R$ 300 e nada na tela
            diria de onde vieram, que e o quinto numero sem rotulo da familia
            `despesa-de-grupo-tem-tres-convencoes`.

            E ela diz PREVISTO em voz alta, porque o risco de leitura e o
            contrario: "a receber" num cartao verde se le como dinheiro que ja
            entrou. A Lais pode nao pagar, e a conta do grupo tambem pode nao
            ser paga -- as duas pontas sao promessa, e e por isso que as duas
            estao no previsto e nenhuma no realizado.

            `podeMostrarNumero` tambem aqui, e pelo motivo do vencido logo
            acima: "R$ 300 a receber" dito sobre um cache de ontem pode ja ter
            sido pago.
          */}
          {podeMostrarNumero(estado) && resumo?.reembolso_previsto && (
            <p className="basis-full text-xs text-muted-foreground">
              inclui {moeda(resumo.reembolso_previsto.total)} de reembolso
              previsto de {resumo.reembolso_previsto.quantos}{" "}
              {resumo.reembolso_previsto.quantos === 1 ? "pessoa" : "pessoas"} em{" "}
              {resumo.reembolso_previsto.grupos}{" "}
              {resumo.reembolso_previsto.grupos === 1 ? "grupo" : "grupos"} —
              ainda não recebido
            </p>
          )}

          {/*
            O «A RECEBER» DO MYBANK, DITO ONDE ELE ESTA (HMO-379).

            IRMA EXATA do bloco do reembolso acima, e ela existe pelo defeito
            que a F4 deixou: `resumoComAReceberDoMyBank` soma o valor no
            «Previsto» de Receitas desde a HMO-372, e `a_receber_do_mybank` NAO
            TINHA UM UNICO CONSUMIDOR na UI. Medido em producao com um
            emprestimo de R$ 30,00: o cartao «Total» dizia R$ 30,00 sobre
            "0 lançamento(s)", o cartao «Previsto» dizia R$ 30,00, e o bloco
            "Previsto no período (0)" dizia "Nada previsto neste período." --
            um numero sem nenhuma linha que o explicasse, com o contador ao lado
            dele afirmando zero. Quem olha le "o total esta errado".

            CAMPO PROPRIO, LEGENDA PROPRIA: o valor nao esta dentro de
            `reembolso_previsto` (ver o cabecalho de
            `resumoComAReceberDoMyBank`), e por isso a frase e uma segunda
            linha e nao um texto mais longo na de cima. Quem tem grupo E MyBank
            le as duas, e e assim que "R$ 1.300 a receber" se desmancha em
            R$ 300 do grupo Casa e R$ 1.000 da moto da Lais.

            A SEGUNDA ORACAO sai de `LEGENDA_DO_A_RECEBER_DO_MYBANK`, onde a
            F2 a escreveu e de onde ela nunca saiu: ela diz que o numero NAO
            esta no «Quanto ainda posso gastar», que e o outro cartao que a
            pessoa olha no mesmo minuto. Sem ela, ver R$ 30,00 aqui e nao
            ve-los la se le como "o app perdeu a parcela".

            `podeMostrarNumero` tambem aqui, e pelo motivo do vencido e do
            reembolso: "R$ 30,00 a receber" dito sobre um cache de ontem pode ja
            ter sido pago.

            SO O JURO desde a fase 5 (RN021.3): o principal que volta e
            transferencia, e a frase diz "juros de" para o numero nao ser lido
            como a parcela inteira.
          */}
          {podeMostrarNumero(estado) && resumo?.a_receber_do_mybank && (
            <p className="basis-full text-xs text-muted-foreground">
              inclui juros de {moeda(resumo.a_receber_do_mybank.total)} a receber de{" "}
              {resumo.a_receber_do_mybank.devedores}{" "}
              {resumo.a_receber_do_mybank.devedores === 1
                ? "pessoa"
                : "pessoas"}{" "}
              em {resumo.a_receber_do_mybank.emprestimos}{" "}
              {resumo.a_receber_do_mybank.emprestimos === 1
                ? "empréstimo"
                : "empréstimos"}{" "}
              do MyBank
              <Dica rotulo="Sobre o a receber do MyBank" className="ml-1">
                Esse valor {LEGENDA_DO_A_RECEBER_DO_MYBANK}
              </Dica>
            </p>
          )}

          {/*
            A PERGUNTA QUE ESTE NUMERO RESPONDE (HMO-364, fase F5).

            So na aba Despesas, e ela e entrega e nao enfeite: desde a fase F1b
            este «Previsto» conta a conta de grupo que a pessoa paga INTEIRA, e
            o cartao «Quanto ainda posso gastar» do painel conta so a parte
            dela. Os dois numeros estao certos e vao discordar na mesma
            navegacao. Sem esta linha, o menor dos dois se le como conta
            perdida, e o caminho dessa estranheza termina em alguem
            "consertando" a conta por fora.

            O texto mora em lib/legenda-do-bruto-e-do-liquido.ts junto com o do
            outro lado: editar um e esquecer o outro produz duas legendas que se
            contradizem, que e pior do que nenhuma.
          */}
        </div>

        <div className="flex min-w-0 flex-col border-t border-divisoria pt-5 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
          <div className="mb-4">
            <CategoryIconBox icone={CircleCheck} tom="verde" tamanho="lg" />
          </div>
          <p className="text-[15px] font-medium text-foreground">Realizado no período</p>
          {/* A cor da tela (`cor`) mora aqui: e ela que distingue receita de
              despesa num relance. O Hero e sempre cobalto. */}
          <p className={`mt-1 text-2xl font-bold tracking-tight tabular-nums ${cor}`}>
            {numero(resumo?.realizado)}
          </p>
          <p className="text-xs text-muted-foreground">
            {tela.oQueORealizadoE}
          </p>
        </div>
      </Superficie>
    </div>
  );
}
