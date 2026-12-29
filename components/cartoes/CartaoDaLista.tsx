"use client";

// ---------------------------------------------------------------------------
// UM CARTAO NA LISTA (HMO-210)
// ---------------------------------------------------------------------------
// Extraido de `cartoes/page.tsx` quando o cartao virou link para a tela de
// gastos dele. A extracao existe por uma razao de teste: a afirmacao que
// importa aqui e sobre a ARVORE ("Editar nao esta dentro da area clicavel"), e
// uma pagina com hook de dados nao da para renderizar em `react-dom/server`.
//
// A ARMADILHA QUE ISTO EVITA
// --------------------------
// Editar e Arquivar estavam DENTRO do card. Envolver o card inteiro num link
// deixaria os dois dentro da area clicavel, e `<button>` dentro de `<a>` nao
// so e marcacao invalida: clicar em "Arquivar" dispara o arquivamento E
// navega. A pessoa arquiva o cartao e cai na tela dele.
//
// A saida escolhida foi tirar os botoes de dentro do link, e nao
// `stopPropagation` neles. Duas razoes:
//
//   - `stopPropagation` resolve o clique do mouse e nao resolve o teclado: o
//     link continua sendo o ancestral, e `Enter` sobre o botao ainda navega em
//     parte dos navegadores;
//   - a prova fica barata. "o botao nao esta dentro do <a>" se le do HTML; "o
//     handler chama stopPropagation" exige simular evento, e passa verde se
//     alguem adicionar um terceiro botao sem a chamada.
//
// O NUMERO DESTE CARD MUDOU NA HMO-290
// ------------------------------------
// Ele imprimia `Math.abs(conta.current_balance)` sob o rotulo "Fatura atual".
// Aquilo e a divida INTEIRA do cartao, e nao a fatura: uma compra de R$ 3.000
// em 10x aparecia como "Fatura atual: R$ 3.000" no mes da compra, quando aquele
// mes cobra R$ 300 dela. O numero agora vem da fatura, por
// `lib/fatura-do-periodo`, que le a resposta de `GET /api/card-invoices`.
//
// TRES COISAS VIERAM JUNTO, E NENHUMA E ENFEITE
// ---------------------------------------------
//   1. O ROTULO DIZ O MES. Um numero de fatura exige dizer QUAL fatura -- e
//      esta tela nao tinha periodo nenhum. Sem o mes no rotulo o painel mente
//      no rotulo, e e a mesma razao de `rotuloDaFatura` devolver `null` em vez
//      de "undefined de 2026". Com `rotuloDoMes` nulo o numero nao sai.
//   2. `estado` ENTROU NAS PROPS. A tela passou a fazer DUAS leituras (o
//      cadastro e as faturas) onde fazia uma, e este card abre sem rede. Com a
//      leitura de faturas falhando e o cadastro fresco, o card imprimiria
//      "R$ 0,00" embaixo do nome do cartao certo -- indistinguivel de um mes
//      sem compra nenhuma. Quem junta os dois estados na mais pessimista e o
//      `estadoDaTela`, na pagina.
//   3. A LINHA DAS PARCELAS FUTURAS. Sem ela a troca seria so um numero menor,
//      e os R$ 2.700 das nove parcelas seguintes nao apareceriam em tela de
//      cartao nenhuma.
// ---------------------------------------------------------------------------

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Archive, Pencil } from "lucide-react";
import { Superficie } from "@/components/ds/Superficie";
import { BancoBadge } from "@/components/ds/BancoBadge";
import type { CardInvoice, FinancialAccount } from "@/types/financial";
import { faltaFatura } from "@/lib/contas";
import { formatarValor } from "@/lib/dinheiro";
import { caminhoDoCartao, rotuloDoCiclo } from "@/lib/fatura-do-cartao";
import {
  parcelasFuturasDaFatura,
  totalDaFatura,
} from "@/lib/fatura-do-periodo";
import { podeMostrarNumero, type EstadoDaLeitura } from "@/lib/offline-leitura";
import {
  ROTULO_DA_SITUACAO,
  hojeNoFusoDoCartao,
  limiteDoCartao,
  situacaoDaFaturaDoCartao,
} from "@/lib/limite-do-cartao";
import { NumeroIndisponivel } from "@/components/SemRede";

interface CartaoDaListaProps {
  conta: FinancialAccount;
  /**
   * A fatura DESTE cartao no mes escolhido, ja casada por `account_id` na
   * pagina.
   *
   * `null` e "nao deu para ler", e nao "fatura zerada": a rota devolve uma
   * entrada para todo cartao ativo, zerada quando o mes nao teve compra. Ver o
   * cabecalho de `lib/fatura-do-periodo`.
   */
  fatura: CardInvoice | null;
  /** O estado das DUAS leituras, ja reduzido pelo `estadoDaTela`. */
  estado: EstadoDaLeitura | null;
  /** "outubro de 2026", ou `null` quando o mes nao da para nomear. */
  rotuloDoMes: string | null;
  /** O mes da fatura na tela, 'AAAA-MM'. Decide o selo Aberta/Fechada. */
  mesDaFatura?: string | null;
  aoEditar: (conta: FinancialAccount) => void;
  aoArquivar: (conta: FinancialAccount) => void;
}

export function CartaoDaLista({
  conta,
  fatura,
  estado,
  rotuloDoMes,
  mesDaFatura,
  aoEditar,
  aoArquivar,
}: CartaoDaListaProps) {
  const semDias = faltaFatura(conta);
  const ciclo = rotuloDoCiclo(conta);

  const total = totalDaFatura(fatura);
  const parcelasFuturas = parcelasFuturasDaFatura(fatura, conta.id);

  // Limite, em aberto e disponivel (lib/limite-do-cartao.ts). Le o CADASTRO,
  // e o saldo do cadastro e o de hoje: vale em qualquer mes da tela, e por
  // isso nao passa pelo `rotuloDoMes`. Sem rede, passa pelo `estado`.
  const limite = podeMostrarNumero(estado) ? limiteDoCartao(conta) : null;
  const situacao = situacaoDaFaturaDoCartao(
    mesDaFatura,
    hojeNoFusoDoCartao(),
    conta
  );

  // As TRES condicoes, e cada uma barra um jeito diferente de mentir:
  // `podeMostrarNumero` barra o zero confiante sem rede; `rotuloDoMes` barra o
  // numero sem eixo de tempo; `total !== null` barra o cartao que a resposta
  // nao trouxe.
  const mostraTotal =
    podeMostrarNumero(estado) && rotuloDoMes !== null && total !== null;

  // Cor do selo da situacao: aberta (azul), fechada (coral), demais neutro.
  const tomDaSituacao =
    situacao === "aberta"
      ? "bg-info/10 text-info"
      : situacao === "fechada"
        ? "bg-atraso text-atraso-foreground"
        : "bg-muted text-muted-foreground";

  return (
    <Superficie className="flex flex-col overflow-hidden">
      {/* A area clicavel: tudo que e LEITURA do cartao. Os botoes ficam fora
          (Arquivar dentro do link tambem navegava). */}
      <Link
        href={caminhoDoCartao(conta.id)}
        className="group block flex-1 p-5 transition-colors hover:bg-faixa/60 sm:p-6"
      >
        <div className="flex items-center gap-3">
          <BancoBadge nome={conta.name} banco={conta.bank_name} tamanho="lg" />
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-base font-semibold text-foreground">
              {conta.name}
            </h3>
            <p className="truncate text-xs text-muted-foreground">
              {conta.bank_name || "Cartão de crédito"}
              {conta.last_four_digits
                ? ` · ••${conta.last_four_digits}`
                : ""}
            </p>
          </div>
          {situacao ? (
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ${tomDaSituacao}`}
            >
              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
              {ROTULO_DA_SITUACAO[situacao]}
            </span>
          ) : null}
        </div>

        <div className="mt-5">
          {/* O ROTULO DIZ O MES: esta tela mostra o mes que o seletor
              escolheu, que nem sempre e o corrente.
              "FORA DOS TOTAIS" AO LADO DO ROTULO (HMO-434): o cartao continua
              na lista com a fatura INTEIRA -- o flag diz quem SOMA, nunca o
              que o cartao cobra. `=== false` E NAO `!...` (cache de antes da
              058). O selo nao tem pedagio de estado: le o cadastro. */}
          <p className="text-xs text-muted-foreground">
            {rotuloDoMes ? `Fatura de ${rotuloDoMes}` : "Fatura"}
            {conta.include_in_total === false ? (
              <span className="ml-1 text-warning">· fora dos totais</span>
            ) : null}
          </p>
          <div className="mt-0.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
            <p className="whitespace-nowrap text-[26px] font-bold leading-tight tracking-tight text-foreground tabular-nums">
              {mostraTotal ? (
                formatarValor(total, conta.currency)
              ) : (
                <NumeroIndisponivel />
              )}
            </p>
            <span className="mb-1 shrink-0 text-xs font-semibold text-primary group-hover:underline">
              Ver os gastos deste cartão →
            </span>
          </div>

          {/* AS PARCELAS FUTURAS (HMO-290): secundaria, nao soma com a
              fatura, e so aparece quando nao e zero. */}
          {mostraTotal && parcelasFuturas !== null && parcelasFuturas > 0 && (
            <p className="text-xs text-muted-foreground">
              + {formatarValor(parcelasFuturas, conta.currency)} em parcelas
              futuras
            </p>
          )}
        </div>

        {/* LIMITE, EM ABERTO E DISPONIVEL. Em aberto e a divida inteira do
            cartao, parcelas futuras incluidas; disponivel e o limite menos
            ela. Sem limite cadastrado, so o em aberto. */}
        <div className="mt-4">
          {limite && limite.limite !== null && limite.disponivel !== null ? (
            <div className="space-y-3">
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
                role="progressbar"
                aria-label="Uso do limite"
                aria-valuenow={limite.percentualUsado ?? 0}
                aria-valuemin={0}
                aria-valuemax={100}
              >
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${limite.percentualUsado ?? 0}%` }}
                />
              </div>
              <div className="grid grid-cols-3 gap-2 text-xs">
                <div className="min-w-0">
                  <p className="text-muted-foreground">Limite</p>
                  <p className="truncate font-semibold tabular-nums text-foreground">
                    {formatarValor(limite.limite, conta.currency)}
                  </p>
                </div>
                <div className="min-w-0 border-l border-divisoria pl-3">
                  <p className="text-muted-foreground">Em aberto</p>
                  <p className="truncate font-semibold tabular-nums text-foreground">
                    {formatarValor(limite.emAberto, conta.currency)}
                  </p>
                </div>
                <div className="min-w-0 border-l border-divisoria pl-3">
                  <p className="text-muted-foreground">Disponível</p>
                  <p
                    className={`truncate font-semibold tabular-nums ${
                      limite.disponivel < 0 ? "text-destructive" : "text-success"
                    }`}
                  >
                    {formatarValor(limite.disponivel, conta.currency)}
                  </p>
                </div>
              </div>
            </div>
          ) : limite ? (
            <p className="text-xs text-muted-foreground">
              Em aberto {formatarValor(limite.emAberto, conta.currency)}
            </p>
          ) : conta.credit_limit != null ? (
            <p className="text-xs text-muted-foreground">
              Limite {formatarValor(Number(conta.credit_limit), conta.currency)}
            </p>
          ) : null}
        </div>
      </Link>

      {/* FORA do link, de proposito -- ver o cabecalho do arquivo. */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divisoria px-5 py-3 sm:px-6">
        {semDias || !ciclo ? (
          <span className="inline-flex items-center rounded-full bg-aviso px-2.5 py-0.5 text-[11px] font-semibold text-aviso-foreground">
            Falta fechamento e vencimento
          </span>
        ) : (
          <p className="text-xs text-muted-foreground">{ciclo}</p>
        )}
        <div className="flex gap-1">
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-muted-foreground"
            onClick={() => aoEditar(conta)}
          >
            <Pencil className="mr-1 h-3 w-3" />
            Editar
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 text-muted-foreground"
            onClick={() => aoArquivar(conta)}
          >
            <Archive className="mr-1 h-3 w-3" />
            Arquivar
          </Button>
        </div>
      </div>
    </Superficie>
  );
}
