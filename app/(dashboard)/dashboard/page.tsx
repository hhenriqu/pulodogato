"use client";

// -----------------------------------------------------------------------------
// A TELA INICIAL MOSTRAVA A CARTEIRA DE OUTRA PESSOA
// -----------------------------------------------------------------------------
// Ate a HMO-124 este arquivo montava `mockSummary` e `mockPortfolio` em cima de
// um `// TODO: Implementar chamadas para API` e renderizava tudo como se fosse
// real: R$ 55.000 de carteira, R$ 1.200 de dividendos, 100 acoes da PETR4 e um
// grafico de performance com meses de 2024 escritos no codigo. Era a PRIMEIRA
// tela depois do login -- toda pessoa que entrasse no app via o patrimonio de
// ninguem, com dois digitos de rentabilidade, e nao havia nada na tela dizendo
// que aquilo era exemplo.
//
// O conserto nao e "ligar as APIs do portfolio": elas leem `transactions`,
// `dividends` e `assets`, tabelas de um produto de investimentos que nunca
// existiu neste banco. O conserto e a tela inicial mostrar o dinheiro que o
// app de fato administra -- contas, o mes corrente, o que vence e as metas --
// usando as rotas que as fases 1 a 5 construiram.
//
// Nenhum numero aqui e calculado nesta tela: todos vem das mesmas rotas que
// alimentam as telas de detalhe. Recalcular localmente criaria uma segunda
// versao da mesma conta, e as duas telas passariam a discordar.
//
// -----------------------------------------------------------------------------
// O PAINEL PASSOU A TER UM PERIODO (HMO-173)
// -----------------------------------------------------------------------------
// Ate aqui a tela nao tinha eixo de tempo: cada rota decidia sozinha de que mes
// estava falando, e o mes "corrente" era calculado com
// `new Date().toISOString()`, que e UTC. Em America/Sao_Paulo, das 21:00 as
// 23:59 do ultimo dia do mes esse valor ja era o mes SEGUINTE -- e como o
// resumo de contas previstas chega com varios meses, o `find` ACHAVA outubro e
// o tile "a vencer neste mes" mostrava as contas de outubro no dia 30 de
// setembro. Agora existe um `periodo` so, ele nasce de `today()` (fuso de Sao
// Paulo) e desce para todo bloco.
//
// A REGRA QUE VALE PARA CADA BLOCO
// ---------------------------------
// Ou ele honra o periodo, ou ele DIZ na tela que nao tem eixo de tempo. Nao ha
// terceira opcao, e a razao e especifica: `financial_accounts.current_balance`
// e o saldo de HOJE, nao existe versao dele para julho. Navegar para julho e
// continuar exibindo o mesmo numero debaixo do rotulo "julho" seria uma
// afirmacao falsa sobre o dinheiro do usuario -- do tipo que nao da erro, nao
// fica vazia e nao levanta suspeita.
//
// Por isso:
//   * resumo de entrada/saida e contas previstas -> passam o periodo adiante
//   * saldo em conta -> o saldo fora do cartao no fim do periodo, ou hoje se
//     o fim ainda nao chegou, reconstruido dos lancamentos
//     (lib/saldo-em-conta.ts); o rotulo diz qual dos dois
//   * custo fixo mensal -> e uma definicao do presente, rotulado como tal
//   * "quanto posso gastar" e metas -> falam do mes corrente por definicao;
//     fora dele, somem e explicam por que sumiram
// -----------------------------------------------------------------------------

import { ReactNode, Suspense, useCallback, useEffect, useState } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Wallet,
  CalendarClock,
  ChevronDown,
  Plus,
  FileUp,
  Settings,
} from "lucide-react";
import {
  layoutPadrao,
  normalizarLayout,
  secoesVisiveis,
} from "@/lib/dashboard-layout";
import { today } from "@/lib/recurrence";
import {
  contemHoje,
  ehPeriodoCorrente,
  lerPeriodo,
  periodoParaQuery,
  rotaDaTelaDoLado,
  rotuloDoPeriodo,
  somarPrevistas,
  type Periodo,
} from "@/lib/periodo-do-painel";
import {
  rotuloDoSaldoEmConta,
  type SaldoEmConta,
} from "@/lib/saldo-em-conta";
import { SeletorDePeriodo } from "@/components/dashboard/SeletorDePeriodo";
import {
  AcoesDoCabecalho,
  JuntoAoTitulo,
  MesNoCabecalho,
  SubtituloDoCabecalho,
  useTituloDaTela,
} from "@/components/CabecalhoDaTela";
import {
  BarraDoHero,
  HeroCobaltCard,
  MetricasDoHero,
  SeloDoHero,
} from "@/components/ds/HeroCobaltCard";
import { FluxoDoMes } from "@/components/dashboard/FluxoDoMes";
import { RodapeDoPainel } from "@/components/dashboard/RodapeDoPainel";
import { VencidasCompacto } from "@/components/dashboard/VencidasCompacto";
import { primeiraMaiuscula } from "@/lib/utils";
import {
  BarraFina,
  CartaoDoPainel,
} from "@/components/dashboard/CartaoDoPainel";
import { ContasEFaturas } from "@/components/dashboard/ContasEFaturas";
import { diasInclusivos, diasRestantes, rotuloDosDias } from "@/lib/dias-restantes";
import { NumeroIndisponivel } from "@/components/SemRede";
import { PrevistoXRealizado } from "@/components/dashboard/PrevistoXRealizado";
import { MapaDeCalor } from "@/components/dashboard/MapaDeCalor";
import { DespesasPorCategoria } from "@/components/dashboard/DespesasPorCategoria";
import { Superficie } from "@/components/ds/Superficie";
import { cn } from "@/lib/utils";
import { ComposicaoDosCartoes } from "@/components/cartoes/ComposicaoDosCartoes";
import { mesCorrenteDaFatura, rotuloDaFatura } from "@/lib/fatura-do-cartao";
import { UltimasDespesas } from "@/components/dashboard/UltimasDespesas";
import { SaldoDoMes } from "@/components/dashboard/SaldoDoMes";
import {
  somarMesesPrevistos,
  type PrevistoDoPeriodo,
} from "@/lib/previsto-x-realizado";
import {
  estimativaVariavel,
  janelaDaPrevisao,
  janelaDoRealizado,
  montarPainel,
  sobraDoMes,
  diasQueFaltam,
  type LadosDoPeriodo,
} from "@/lib/realizado-e-previsao";
import {
  LinhaDeGastoVariavel,
  TileRealizadoEPrevisao,
} from "@/components/dashboard/RealizadoEPrevisao";
import { LEGENDA_DO_CARTAO } from "@/lib/criterio-do-cartao";
import {
  LEGENDA_DO_CUSTO_REALIZADO,
  LEGENDA_DO_LIQUIDO,
} from "@/lib/legenda-do-bruto-e-do-liquido";
import { PagamentosParaLancar } from "@/components/pagamentos/PagamentosParaLancar";

import { Dica } from "@/components/ui/dica";
const moeda = (valor: number) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(valor);

// 'AAAA-MM-DD' -> 'DD/MM'. Fatiando a string, sem passar por Date: um
// `new Date('2026-09-30')` nasce em UTC e, no fuso de Sao Paulo, imprimiria 29.
const diaEMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

interface Conta {
  id: string;
  name: string;
  account_type: string;
  current_balance: number | string;
  /** A rota devolve a linha inteira; estes dois decidem se a conta soma. */
  include_in_total?: boolean | null;
  currency?: string | null;
}

interface ResumoFluxo {
  total_income: number;
  total_expense: number;
  net: number;
}

interface ResumoMesPrevisto {
  month: string;
  /** A vencer que vai SAIR da conta -- e o que o bloco "A vencer" anuncia. */
  total_pending_expense: number;
  count_pending_expense: number;
  /** A vencer que vai ENTRAR. Mora no mesmo bloco, em outra linha. */
  total_pending_income: number;
  count_pending_income: number;
  total_overdue_expense: number;
  count_overdue_expense: number;
  total_overdue_income: number;
  count_overdue_income: number;
  fixed_monthly_cost: number;
}

interface PossoGastar {
  ate: string;
  diasRestantes: number;
  disponivel: number;
  /**
   * O que sobrou dos meses anteriores (armadilha 11 de lib/safe-to-spend.ts).
   * Sai do `livre`: sem isso o cartao mostrava "saldo do comeco + Resultado do
   * mes", o dobro do Resultado para quem comecou o mes com valor parecido.
   */
  guardado: number;
  /** Receita pendente de mes passado: fora do `livre` (armadilha 12). */
  receitasDeMesesAnteriores: number;
  receitasPrevistas: number;
  compromissos: number;
  compromissosVencidos: number;
  dividaDeCartao: number;
  /**
   * O que os cartoes so cobram DEPOIS do fim do mes (HMO-290).
   *
   * Nao entra no `livre` -- esta aqui para ficar ao lado dele. Ver a armadilha
   * 10 em lib/safe-to-spend.ts: trocar a regua sem mostrar o resto transforma
   * um numero conservador num numero otimista sem a pessoa saber.
   */
  dividaDiferida: number;
  reservaDeMetas: number;
  livre: number;
  porDia: number;
  cartoes: { id: string; name: string; divida: number; diferida: number }[];
  metas: {
    id: string;
    title: string;
    alvoMensal: number;
    aportado: number;
    reserva: number;
    derivado: boolean;
  }[];
}

interface Meta {
  id: string;
  title: string;
  target_amount: number | string;
  saved: number | string;
  progress_ratio: number | string;
  status: string;
}

// `useSearchParams` obriga a um limite de Suspense: sem ele o `next build`
// para com "useSearchParams() should be wrapped in a suspense boundary".
export default function DashboardPage() {
  return (
    <Suspense fallback={<Girando />}>
      <PainelCompleto />
    </Suspense>
  );
}

function Girando() {
  return (
    <div className="flex items-center justify-center min-h-[400px]">
      <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
    </div>
  );
}

/**
 * O painel -- os blocos todos, as oito requisicoes, o seletor de periodo.
 *
 * NAO LEVA `export`, e isso nao e escolha de estilo: arquivo de pagina do App
 * Router so pode exportar `default` e as chaves que o Next conhece
 * (`metadata`, `generateMetadata`, `dynamic`...). Um `export function` a mais
 * aqui REPROVA o `next build` com
 *
 *     Type error: Page "app/(dashboard)/dashboard/page.tsx" does not match the
 *     required types of a Next.js Page. "PainelCompleto" is not a valid Page
 *     export field.
 *
 * e esse erro NAO aparece no `npm run type-check` -- a validacao mora nos tipos
 * que o `next build` gera em `.next/types`. A pagina acima e o unico chamador e
 * vive neste mesmo modulo, entao exportar nao serviria para nada.
 */
function PainelCompleto() {
  const router = useRouter();
  const searchParams = useSearchParams();

  // O fuso de Sao Paulo, uma vez so, para a tela inteira concordar sobre que
  // dia e hoje. `today()` e o mesmo helper que bills, budgets e goals usam.
  const hoje = today();

  // ---------------------------------------------------------------------
  // A FONTE DA VERDADE DO PERIODO E A URL
  // ---------------------------------------------------------------------
  // Nao e `useState`. Tres coisas quebram com estado local: recarregar a
  // pagina volta para o mes corrente, mandar o link para alguem manda o mes de
  // quem abrir, e o botao voltar do navegador sai do painel em vez de desfazer
  // a navegacao de periodo.
  //
  // `push` e nao `replace`: com replace, o historico nao ganha entrada e
  // voltar NAO anda entre periodos -- que e justamente um dos comportamentos
  // pedidos. Na primeira carga, sem parametro nenhum, nada e escrito na URL:
  // /dashboard continua sendo /dashboard, e voltar dali sai do painel como
  // sempre saiu.
  const periodo = lerPeriodo(
    searchParams.get("de"),
    searchParams.get("ate"),
    hoje
  );

  // O titulo grande do cabecalho do layout (components/CabecalhoDaTela.tsx).
  // Chamado antes de qualquer `return` antecipado, como todo hook. A frase
  // muda com o periodo: "onde o seu dinheiro esta HOJE" e falso num mes que ja
  // acabou.
  // O titulo VISIVEL e o seletor "< Dezembro de 2026 >" (JuntoAoTitulo, mais
  // abaixo); "Início" e o da aba e o do leitor de tela.
  useTituloDaTela("Início", undefined, {
    tituloProprio: true,
    ocultarNoCelular: true,
  });

  const irPara = useCallback(
    (novo: Periodo) => {
      router.push(`/dashboard?${periodoParaQuery(novo)}`);
    },
    [router]
  );

  const [carregando, setCarregando] = useState(true);
  // Trocando de periodo, com os numeros do periodo anterior ainda na tela.
  const [atualizando, setAtualizando] = useState(false);
  const [contas, setContas] = useState<Conta[]>([]);
  const [fluxo, setFluxo] = useState<ResumoFluxo | null>(null);
  const [previstas, setPrevistas] = useState<ResumoMesPrevisto | null>(null);
  // O previsto do periodo, separado em entradas e despesas (HMO-186). Vem da
  // MESMA resposta que `previstas` -- nao e uma segunda chamada: a direcao de
  // cada linha da agenda e um campo novo do resumo, e pedir de novo criaria
  // duas versoes do mesmo numero na mesma tela.
  const [previsto, setPrevisto] = useState<PrevistoDoPeriodo | null>(null);
  // A rota nao conseguiu dizer se cada linha da agenda entra ou sai. O bloco
  // escreve "indisponivel" em vez de mostrar tudo como despesa -- que e o que
  // um `?? "expense"` calado faria, com o resultado previsto negativo no valor
  // do salario.
  const [previstoIndisponivel, setPrevistoIndisponivel] = useState(false);
  // ---------------------------------------------------------------------
  // A PREVISAO DO PERIODO (HMO-174)
  // ---------------------------------------------------------------------
  // "Quanto ainda vou gastar e ainda vou receber ate o fim do periodo." Vem de
  // /api/dashboard/previsao, que monta a linha do tempo pelo
  // lib/cash-flow-forecast.ts e soma os dias dentro do periodo -- e por isso a
  // cobranca que existe como conta prevista E como recorrencia detectada conta
  // UMA vez. Um `SUM` novo aqui cobraria a Netflix duas vezes.
  const [previsaoDoPeriodo, setPrevisaoDoPeriodo] =
    useState<LadosDoPeriodo | null>(null);
  // A MEDIANA de gasto variavel, com a procedencia dela: quantos meses
  // fechados a sustentam. Sem base o bloco diz isso em vez de desenhar zero --
  // zero se le como "voce nao gasta nada", e o que houve foi ausencia de
  // historico. A multiplicacao pelos dias que faltam e feita na tela, pela
  // mesma funcao pura que tem teste, porque o valor que vale ali e o que o
  // usuario digitou no campo.
  const [baseDoVariavel, setBaseDoVariavel] = useState<{
    porDia: number;
    temBase: boolean;
    mesesBase: number;
  } | null>(null);
  // As assinaturas detectadas nao puderam ser lidas: a Previsao fica menor que
  // a verdade, que e o pior lado do erro aqui. O tile avisa.
  const [previsaoIncompleta, setPrevisaoIncompleta] = useState(false);
  // O valor por dia que o usuario digitou. `null` = ninguem mexeu, e vale a
  // mediana que a rota calculou. Nao e persistido de proposito: e um "e se",
  // nao uma configuracao -- a mesma escolha que a tela de fluxo de caixa faz.
  const [gastoDiario, setGastoDiario] = useState<number | null>(null);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [possoGastar, setPossoGastar] = useState<PossoGastar | null>(null);
  // O saldo em conta do periodo (lib/saldo-em-conta.ts): o dinheiro fora do
  // cartao no comeco e no fim, com o que entrou e saiu entre os dois. `null` =
  // a rota nao respondeu, e o tile diz "indisponivel" em vez de zero.
  const [saldoEmConta, setSaldoEmConta] = useState<SaldoEmConta | null>(null);
  // A rota nao conseguiu ler as metas -- e o caso, por exemplo, da janela entre
  // o merge do codigo e a migration 018 rodar no banco de producao. O tile
  // escreve "indisponivel" em vez de R$ 0,00: zero seria uma afirmacao sobre o
  // dinheiro do usuario que ninguem conferiu.
  const [reservaIndisponivel, setReservaIndisponivel] = useState(false);
  // A ordem e a visibilidade dos blocos, escolhidas em /dashboard/settings.
  // Comeca no padrao -- TUDO visivel -- e so muda se a rota responder. Um
  // erro de rede aqui nao pode esconder bloco nenhum: a tela inicial mostrando
  // menos do que deveria e indistinguivel de "o app perdeu os meus dados".
  const [ordem, setOrdem] = useState<string[]>(() =>
    secoesVisiveis(layoutPadrao())
  );

  // Recarrega a cada mudanca de periodo. As duas datas na lista de dependencias
  // em vez do objeto: `lerPeriodo` devolve um objeto novo a cada render, e o
  // efeito dispararia para sempre.
  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo.de, periodo.ate]);

  const carregar = async () => {
    // Trocar de periodo NAO volta para o giro de tela cheia: o painel inteiro
    // piscando a cada clique na seta torna a navegacao desagradavel de usar.
    // Mas os numeros da tela ainda sao os do periodo anterior ate a resposta
    // chegar, e deixa-los nitidos debaixo do rotulo novo e -- por alguns
    // instantes -- exatamente o erro que esta issue existe para corrigir:
    // numero de um periodo com o nome de outro. Dai o estado intermediario.
    setAtualizando(true);
    const query = periodoParaQuery(periodo);
    // O periodo ja acabou? Entao "quanto posso gastar" nao tem o que
    // responder: ele fala do que sobra ate o fim do MES CORRENTE. Nem se
    // pergunta.
    const periodoTemHoje = contemHoje(periodo, hoje);
    // A fatia do periodo em que algo pode JA ter acontecido. `null` em periodo
    // inteiramente futuro -- e ai nao ha realizado nenhum para pedir.
    const janelaRealizado = janelaDoRealizado(periodo, hoje);

    try {
      // Em paralelo de proposito: em serie, a tela inicial esperaria a soma
      // dos tempos de resposta de todas as rotas antes de mostrar qualquer
      // coisa.
      const [
        rContas,
        rFluxo,
        rPrevistas,
        rPrevisao,
        rMetas,
        rPossoGastar,
        rLayout,
        rSaldoEmConta,
      ] = await Promise.all([
        fetch("/api/financial-accounts"),
        // O REALIZADO PARA EM HOJE, e e por isso que a janela nao e `query`
        // (HMO-174). `monthly_cash_flow` agrega o mes todo por
        // `transaction_date` sem comparar com hoje, e a materializacao de
        // recorrencia cria transacao com data FUTURA dentro do mes corrente --
        // ela entrava em "ja gastei" antes de acontecer, e saia tambem da
        // previsao. Periodo inteiramente futuro nao tem realizado, e ai a
        // chamada nem acontece: com `ate` antes de `de` a rota responde 400.
        //
        // O CARTAO CONTA PELA FATURA PAGA, NO MES DO VENCIMENTO (fase 6)
        //
        // A rota ja aplica a regra a todo relatorio pessoal: a compra sai do
        // Realizado e o que entra e a fatura paga, pelo total dela. A fatura
        // aberta inteira entra no Previsto por
        // `/api/scheduled-transactions/summary` (HMO-227), e o cartao fica num
        // lado so do "Realizado + Previsao = Total esperado". A regra esta em
        // lib/realizado-do-caixa.ts.
        //
        // `faturaAte` E O FIM DO PERIODO, e nao o de hoje. A fatura paga que
        // vence depois de hoje ja saiu do Previsto quando foi paga; recortada
        // pelo `ate` de hoje, ela sumiria dos dois lados ate vencer. Ver o
        // cabecalho de app/api/reports/cash-flow/route.ts.
        janelaRealizado
          ? fetch(
              `/api/reports/cash-flow?de=${janelaRealizado.de}&ate=${janelaRealizado.ate}&faturaAte=${periodo.ate}`
            )
          : null,
        fetch(`/api/scheduled-transactions/summary?${query}`),
        fetch(`/api/dashboard/previsao?${query}`),
        fetch("/api/goals?status=active"),
        periodoTemHoje ? fetch("/api/safe-to-spend") : null,
        fetch("/api/settings/dashboard"),
        fetch(`/api/dashboard/saldo-em-conta?${query}`),
      ]);

      if (rContas.ok) {
        const d = await rContas.json();
        setContas(d.accounts ?? []);
      }

      if (rFluxo?.ok) {
        const d = await rFluxo.json();
        setFluxo(d.summary ?? null);
      } else if (!janelaRealizado) {
        // Periodo inteiramente futuro. Zerar e obrigatorio, nao higiene: sem
        // isto, quem navega de setembro para novembro continua vendo o
        // realizado de setembro debaixo de uma tela que diz novembro.
        setFluxo(null);
      }

      if (rPrevisao.ok) {
        const d = await rPrevisao.json();
        setPrevisaoDoPeriodo(d.previsao ?? null);
        setBaseDoVariavel(d.variable_spend ?? null);
        setPrevisaoIncompleta(Boolean(d.recorrencias_indisponiveis));
        // Trocar de periodo devolve a media: o valor digitado era um "e se"
        // sobre AQUELE periodo, e arrasta-lo para outro imprimiria uma
        // estimativa que o usuario nao escolheu debaixo de um rotulo novo.
        setGastoDiario(null);
      }

      if (rSaldoEmConta.ok) {
        const d = await rSaldoEmConta.json();
        setSaldoEmConta(d.saldo ?? null);
      } else {
        setSaldoEmConta(null);
      }

      if (rPrevistas.ok) {
        const d = await rPrevistas.json();
        // A rota devolve uma linha POR MES, ja recortada pelo periodo. Somar
        // as linhas e o total do periodo; a versao antiga PROCURAVA a linha do
        // mes corrente calculado em UTC, e nas tres ultimas horas do mes
        // achava a do mes seguinte. Ver lib/periodo-do-painel.ts.
        // `somarPrevistas` devolve `null` quando a resposta nao traz as pernas
        // separadas -- o caso real e uma resposta de antes da HMO-187 servida
        // do cache do PWA, que guarda /api/ por ate 24h. Espalhar zeros ali
        // faria o bloco anunciar "R$ 0,00 a vencer", que e uma afirmacao sobre
        // o dinheiro do usuario que ninguem conferiu; `null` faz o bloco
        // escrever "indisponivel".
        const somadas = somarPrevistas(d.summary ?? []);
        setPrevistas(
          somadas
            ? {
                ...somadas,
                month: periodo.de.slice(0, 7),
                fixed_monthly_cost: Number(d.fixed_monthly_cost ?? 0),
              }
            : null
        );
        // Somar os meses pelo mesmo motivo de `somarPrevistas` acima: a rota
        // devolve uma linha por mes ja recortada pelo periodo, e procurar "o
        // mes" na lista foi o defeito que a HMO-173 corrigiu.
        setPrevisto(somarMesesPrevistos(d.summary ?? []));
        setPrevistoIndisponivel(Boolean(d.previsto_indisponivel));
      }

      if (rMetas.ok) {
        const d = await rMetas.json();
        setMetas((d.goals ?? []).slice(0, 3));
      }

      if (rPossoGastar?.ok) {
        const d = await rPossoGastar.json();
        setPossoGastar(d.safe_to_spend ?? null);
        setReservaIndisponivel(Boolean(d.reserva_indisponivel));
      } else if (!periodoTemHoje) {
        // Limpar e obrigatorio, nao higiene. Sem isto, quem navega de setembro
        // para julho continua vendo o cartao "quanto ainda posso gastar" com o
        // numero de setembro dentro de uma tela que diz julho em tudo mais.
        setPossoGastar(null);
      }

      if (rLayout.ok) {
        const d = await rLayout.json();
        setOrdem(secoesVisiveis(normalizarLayout(d.layout)));
      }
    } catch (erro) {
      console.error("Erro ao carregar o painel:", erro);
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  };

  if (carregando) return <Girando />;

  // "Voce ainda nao cadastrou nada." As DUAS pernas entram: quem so cadastrou
  // o salario tem agenda, e a tela de boas-vindas em cima disso diria que ele
  // nao cadastrou o que ele acabou de cadastrar.
  const semNada =
    contas.length === 0 &&
    !previstas?.count_pending_expense &&
    !previstas?.count_pending_income &&
    !previstas?.count_overdue_expense &&
    !previstas?.count_overdue_income;

  // O periodo em uma palavra, para os rotulos dos tiles. "neste mês" so quando
  // o periodo E um mes; nos outros casos o rotulo nomeia o periodo inteiro,
  // porque "neste mês" sobre uma janela de tres meses e simplesmente falso.
  const rotulo = rotuloDoPeriodo(periodo);
  const temHoje = contemHoje(periodo, hoje);

  // O titulo e a nota do tile de saldo saem da lib, nao de um ternario aqui:
  // a regra deles -- o rotulo diz se o numero e do fim do periodo ou de hoje --
  // e conferida por teste (scripts/test-saldo-em-conta.mjs).
  const rotuloSaldo = rotuloDoSaldoEmConta({
    de: periodo.de,
    ate: periodo.ate,
    hoje,
    nomeDoPeriodo: rotulo,
  });

  // ------------------------------------------------------------------------
  // REALIZADO + PREVISAO = TOTAL ESPERADO (HMO-174)
  // ------------------------------------------------------------------------
  // Nada e recalculado aqui. O realizado sai de /api/reports/cash-flow -- ja
  // recortado em hoje pela janela pedida la em cima -- e a previsao sai de
  // /api/dashboard/previsao, que a deduplica. `montarPainel` so soma as duas
  // parcelas: o total NUNCA e uma terceira consulta, senao no dia em que as
  // fontes discordassem (uma conta a conta paga, a outra nao) o tile mostraria
  // parcelas que nao fecham com o proprio total.
  //
  // Enquanto a previsao nao chega, `previsaoDoPeriodo` e null e o painel soma
  // zero. Isso mostra o realizado como se fosse o total por um instante -- e o
  // preco de nao esconder os tiles a cada troca de periodo. O `atualizando`
  // que ja esmaece o painel cobre essa janela.
  const previsaoParaOTile: LadosDoPeriodo = previsaoDoPeriodo ?? {
    receita: 0,
    despesa: 0,
  };

  const numerosDoPainel = montarPainel(
    {
      receita: fluxo?.total_income ?? 0,
      // Ja POSITIVO da rota: despesa e gravada negativa no banco e o ABS e
      // aplicado la. Um Math.abs aqui seria inofensivo hoje e mentiria no dia
      // em que a rota trocasse de convencao.
      despesa: fluxo?.total_expense ?? 0,
    },
    previsaoParaOTile
  );

  // «QUANTO AINDA POSSO GASTAR» (04/11/2026): a sobra sai dos MESMOS totais
  // dos tiles Receitas e Despesas, do periodo da tela (ver `sobraDoMes`).
  // Enquanto a previsao nao chega, nada: o total ainda seria so o realizado, e
  // o cartao piscaria um numero maior que o real.
  const sobra =
    contemHoje(periodo, hoje) && possoGastar && previsaoDoPeriodo
      ? sobraDoMes({
          receitas: numerosDoPainel.receita.total,
          despesas: numerosDoPainel.despesa.total,
          reservaDeMetas: reservaIndisponivel ? 0 : possoGastar.reservaDeMetas,
          diasRestantes: diasQueFaltam(hoje, periodo.ate),
        })
      : null;

  const janelaPrevisao = janelaDaPrevisao(periodo, hoje);
  const janelaRealizadoDaTela = janelaDoRealizado(periodo, hoje);

  // O Resultado do mes nos cartoes principais. O realizado e o `net` da rota
  // (o servico unico, lib/services/resultado-do-mes.ts); o esperado e a
  // diferenca dos dois totais dos tiles, sem consulta nova.
  const resultadoRealizado = fluxo?.net ?? 0;
  const resultadoEsperado =
    numerosDoPainel.receita.total - numerosDoPainel.despesa.total;
  const tituloDoResultado =
    periodo.modo === "mes" && periodo.de.slice(0, 7) === periodo.ate.slice(0, 7)
      ? "Resultado do mês"
      : "Resultado do período";

  // A estimativa que a LINHA mostra, com o valor do campo quando ele existe.
  // Mesma funcao pura que o teste exercita -- nao ha uma segunda multiplicacao
  // no servidor para discordar desta.
  const variavel = estimativaVariavel(
    gastoDiario ?? baseDoVariavel?.porDia ?? 0,
    janelaPrevisao,
    hoje
  );

  // ------------------------------------------------------------------------
  // O RITMO DO "QUANTO POSSO GASTAR" (redesenho de 12/2026)
  // ------------------------------------------------------------------------
  // A barra do cartao e o quanto das Despesas ja REALIZADAS come do que havia
  // para gastar no mes (Receitas menos a reserva das metas); a marca vertical e
  // quanto do periodo ja passou. Barra antes da marca = gastando mais devagar
  // que o calendario = "No ritmo". Nada aqui e numero novo: sao os mesmos
  // totais dos tiles, divididos.
  const diasDoPeriodo = diasInclusivos(periodo.de, periodo.ate);
  const diasPassados = Math.min(diasDoPeriodo, diasInclusivos(periodo.de, hoje));
  const fracaoDoTempo = diasDoPeriodo > 0 ? diasPassados / diasDoPeriodo : 0;
  const paraGastar = sobra ? sobra.receitas - sobra.reservaDeMetas : 0;
  const fracaoGasta =
    paraGastar > 0
      ? numerosDoPainel.despesa.realizado / paraGastar
      : numerosDoPainel.despesa.realizado > 0
        ? 1
        : 0;
  const statusDoRitmo: { texto: string; tom: "positivo" | "alerta" } | null =
    sobra === null
      ? null
      : sobra.livre < 0
        ? { texto: "No vermelho", tom: "alerta" }
        : // Conta negativa ganha do "No ritmo" (avaliacao de UX, 12/2026):
          // o chip verde ao lado de um saldo em conta vermelho, no cartao
          // vizinho, deixava a pessoa sem saber em qual acreditar. O ritmo do
          // mes pode estar bom e o dinheiro de hoje, nao.
          saldoEmConta !== null && saldoEmConta.saldo_final < 0
          ? { texto: "Conta no negativo", tom: "alerta" }
        : fracaoGasta <= fracaoDoTempo
          ? { texto: "No ritmo", tom: "positivo" }
          : { texto: "Acima do ritmo", tom: "alerta" };


  // ------------------------------------------------------------------------
  // OS BLOCOS CONFIGURAVEIS
  // ------------------------------------------------------------------------
  // Cada bloco e uma entrada deste mapa, com os mesmos ids de
  // SECOES_DO_PAINEL (lib/dashboard-layout.ts): um id que exista no catalogo e
  // nao exista aqui vira um bloco que o usuario liga na configuracao e nunca
  // aparece na tela -- sem erro, sem aviso, apenas ausente.
  //
  // O QUE MUDOU NO REDESENHO DE 12/2026: a POSICAO de cada bloco deixou de
  // vir da ordem configurada. A tela e um bento fixo (ver `grade`, mais
  // abaixo) -- tres linhas de cartoes em vez de doze faixas empilhadas --, e a
  // configuracao continua decidindo O QUE aparece. A ordem configurada vale
  // dentro de "Mais números do período", onde moram os blocos de analise.
  const blocos: Record<string, ReactNode> = {
    // ----------------------------------------------------------------------
    // "FLUXO DO MÊS" (reformulacao 12/2026) -- o antigo cartao do Resultado.
    // ----------------------------------------------------------------------
    // Os numeros do rodape sao `fluxo` (/api/reports/cash-flow, o servico
    // unico do Resultado do mes) e o saldo em conta do periodo
    // (lib/saldo-em-conta.ts). A curva e so a forma -- ver FluxoDoMes.
    resumo: (
      <FluxoDoMes
        de={periodo.de}
        ate={periodo.ate}
        hoje={hoje}
        moeda={moeda}
        rodape={[
          { rotulo: "Entradas", valor: fluxo ? fluxo.total_income : null, tom: "entrada" },
          { rotulo: "Saídas", valor: fluxo ? fluxo.total_expense : null, tom: "saida" },
          {
            rotulo: rotuloSaldo.titulo.replace(/^Saldo em conta.*$/i, "Saldo em conta"),
            valor: saldoEmConta ? saldoEmConta.saldo_final : null,
            tom: "saldo",
          },
        ]}
        acaoDoRodape={
          <span className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1">
              {janelaPrevisao && previsaoDoPeriodo ? (
                <>
                  {tituloDoResultado} esperado:{" "}
                  <span
                    className={`font-semibold ${
                      resultadoEsperado < 0 ? "text-destructive" : "text-foreground"
                    }`}
                  >
                    {moeda(resultadoEsperado)}
                  </span>
                </>
              ) : (
                <>Realizado · {rotulo}</>
              )}
              <Dica rotulo="Como o realizado é contado">
                Receitas menos Despesas já realizadas no período.{" "}
                {LEGENDA_DO_CARTAO.fatura}{" "}
                {LEGENDA_DO_CUSTO_REALIZADO}{" "}
              </Dica>
            </span>
            <Link
              href={rotaDaTelaDoLado("despesa", periodo) as Route}
              className="shrink-0 font-medium text-primary hover:underline"
            >
              Comparar em Despesas
            </Link>
          </span>
        }
      />
    ),

    // ------------------------------------------------------------------
    // Previsto x Realizado (HMO-186) -- mora em "Mais números do período".
    // ------------------------------------------------------------------
    "previsto-x-realizado": previsto && (
      <PrevistoXRealizado
        previsto={previsto}
        realizado={{
          entradas: fluxo?.total_income ?? 0,
          despesas: fluxo?.total_expense ?? 0,
          resultado: fluxo?.net ?? 0,
        }}
        rotulo={rotulo}
        indisponivel={previstoIndisponivel}
      />
    ),

    // ------------------------------------------------------------------
    // O CARD-ANCORA "LIVRE PARA GASTAR" (reformulacao 12/2026)
    // ------------------------------------------------------------------
    // O numero vem inteiro de `sobraDoMes` sobre os MESMOS totais dos tiles
    // Receitas e Despesas, e a reserva das metas de /api/safe-to-spend. Os
    // dias saem de lib/dias-restantes.ts (a conta unica), contando hoje.
    "posso-gastar": !temHoje ? (
      <HeroCobaltCard
        titulo={tituloDoResultado}
        valor={
          fluxo ? (
            `${resultadoRealizado > 0 ? "+" : ""}${moeda(resultadoRealizado)}`
          ) : (
            <NumeroIndisponivel />
          )
        }
        subvalor={`Receitas menos Despesas realizadas · ${rotulo}`}
        rodape={
          <MetricasDoHero
            itens={[
              { rotulo: "Receitas", valor: fluxo ? moeda(fluxo.total_income) : "—" },
              { rotulo: "Despesas", valor: fluxo ? moeda(fluxo.total_expense) : "—" },
            ]}
          />
        }
      >
        <p className="mt-4 text-xs text-hero-foreground/70">
          &quot;Livre para gastar&quot; só existe para um período que inclui hoje.
        </p>
      </HeroCobaltCard>
    ) : (
      sobra &&
      possoGastar && (
        <HeroCobaltCard
          titulo={
            <span className="inline-flex items-center gap-1.5">
              Livre para gastar
              <span className="[&_button]:text-hero-foreground/70">
                <Dica rotulo="O que este número responde">
                  O que sobra até {diaEMes(periodo.ate)}: Receitas menos Despesas
                  {ehPeriodoCorrente(periodo, hoje) ? " do mês" : " do período"}
                  {sobra.reservaDeMetas > 0 ? ", e o que falta nas metas" : ""}.{" "}
                  {LEGENDA_DO_LIQUIDO}{" "}
                  A barra é quanto das Receitas as Despesas já realizadas
                  consumiram.{" "}
                  {possoGastar.metas.length > 0 &&
                    `Metas: ${possoGastar.metas
                      .map((m) => `${m.title} ${moeda(m.reserva)}`)
                      .join(" · ")}.`}
                </Dica>
              </span>
            </span>
          }
          selo={
            <SeloDoHero>
              <span className="hidden sm:inline">
                {sobra.livre > 0 ? `${moeda(sobra.porDia)} / dia` : statusDoRitmo?.texto}
              </span>
              <span className="sm:hidden">
                {rotuloDosDias(sobra.diasRestantes)} restantes
              </span>
            </SeloDoHero>
          }
          valor={
            <span className={sobra.livre < 0 ? "text-coral" : undefined}>
              {moeda(sobra.livre)}
            </span>
          }
          subvalor={
            <span className="sm:hidden">
              {sobra.livre > 0
                ? `${moeda(sobra.porDia)} por dia até ${diaEMes(periodo.ate)}`
                : "As Despesas já passam das Receitas"}
            </span>
          }
          meio={
            <>
              <BarraDoHero
                fracao={fracaoGasta}
                rotulo="Despesas realizadas sobre o que havia para gastar"
              />
              <p className="mt-2 hidden items-center justify-between text-xs text-hero-foreground/70 sm:flex">
                <span>
                  {rotuloDosDias(sobra.diasRestantes)} até {diaEMes(periodo.ate)}
                </span>
                <span className="inline-flex items-center gap-3">
                  Todas as contas
                  <Link
                    href={rotaDaTelaDoLado("despesa", periodo) as Route}
                    className="font-medium text-hero-foreground underline-offset-2 hover:underline"
                  >
                    Abrir Despesas
                  </Link>
                </span>
              </p>
            </>
          }
          rodape={
            <MetricasDoHero
              itens={[
                {
                  rotulo: (
                    <>
                      <span className="hidden sm:inline">Previsto</span>
                      <span className="sm:hidden">Em conta</span>
                    </>
                  ),
                  valor: (
                    <>
                      <span className="hidden sm:inline">
                        {moeda(numerosDoPainel.despesa.total)}
                      </span>
                      <span className="sm:hidden">
                        {saldoEmConta ? moeda(saldoEmConta.saldo_final) : "—"}
                      </span>
                    </>
                  ),
                },
                {
                  rotulo: "Resultado",
                  valor: fluxo
                    ? `${resultadoRealizado > 0 ? "+" : ""}${moeda(resultadoRealizado)}`
                    : "—",
                  tom: resultadoRealizado >= 0 ? "positivo" : "neutro",
                },
              ]}
            />
          }
        />
      )
    ),

    // As contas vencidas NAO sao mais faixa larga (reformulacao 12/2026): no
    // desktop viram uma pilula no subtitulo do cabecalho e no celular uma tira
    // compacta entre o Hero e o Fluxo. So existem com conta vencida.
    vencidas: !!previstas?.count_overdue_expense && (
      <VencidasCompacto
        quantas={previstas.count_overdue_expense}
        total={previstas.total_overdue_expense}
        moeda={moeda}
        variante="tira"
      />
    ),
    // ------------------------------------------------------------------
    // METAS & COMPROMISSOS: "a-vencer" e "metas" num cartao so
    // ------------------------------------------------------------------
    // Os dois continuam blocos separados na configuracao (cada um liga e
    // desliga a sua metade); na tela dividem o mesmo cartao.
    "a-vencer": (
      <div className="space-y-1">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          A vencer · {rotulo}
        </p>
        {/*
          O numero e so o que vai SAIR (HMO-187); o "a receber" fica junto e
          menor. `previstas` nulo NAO vira zero: seria o app afirmando que nao
          ha nada a vencer sobre uma resposta que ninguem conseguiu ler.
        */}
        {previstas ? (
          previstas.count_pending_expense > 0 ? (
            <p className="text-sm">
              <span className="font-semibold">
                {moeda(previstas.total_pending_expense)}
              </span>{" "}
              em {previstas.count_pending_expense}{" "}
              {previstas.count_pending_expense === 1 ? "conta" : "contas"}
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">
              Nenhuma conta a vencer no período.
            </p>
          )
        ) : (
          <p className="text-sm">
            <NumeroIndisponivel />
          </p>
        )}
        {previstas && previstas.count_pending_income > 0 && (
          <p className="text-xs text-muted-foreground">
            A receber: {moeda(previstas.total_pending_income)} (
            {previstas.count_pending_income}{" "}
            {previstas.count_pending_income === 1 ? "entrada" : "entradas"})
          </p>
        )}
        <Link
          href="/dashboard/bills"
          className="inline-block text-xs font-medium text-primary hover:underline"
        >
          Abrir Contas Previstas
        </Link>
      </div>
    ),

    metas: (
      <div className="space-y-3">
        {/* Progresso de meta e acumulado desde o inicio dela, nao um total do
            periodo: fora do mes corrente o cartao diz de quando fala. */}
        {!temHoje && (
          <p className="text-xs text-muted-foreground">
            Progresso acumulado até hoje — não é do período escolhido
          </p>
        )}
        {metas.length > 0 ? (
          metas.slice(0, 2).map((meta) => {
            const pct = Math.min(
              Math.round(Number(meta.progress_ratio ?? 0) * 100),
              100
            );
            return (
              <div key={meta.id} className="space-y-1.5">
                <p className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="truncate font-medium">
                    {meta.title}: {pct}% concluída
                  </span>
                </p>
                <BarraFina
                  valor={pct / 100}
                  cor="bg-primary"
                  rotulo={`Progresso da meta ${meta.title}`}
                />
                <p className="text-xs text-muted-foreground">
                  {moeda(Number(meta.saved ?? 0))} de{" "}
                  {moeda(Number(meta.target_amount ?? 0))}
                </p>
              </div>
            );
          })
        ) : (
          <p className="text-sm text-muted-foreground">
            Nenhuma meta ativa. Uma meta faz o painel separar o aporte do mês
            antes de dizer quanto dá para gastar.
          </p>
        )}
      </div>
    ),

    "mapa-de-calor": (
      <MapaDeCalor de={periodo.de} ate={periodo.ate} rotulo={rotulo} />
    ),

    "saldo-do-mes": (
      <SaldoDoMes
        mes={
          periodo.modo === "mes" && periodo.de.slice(0, 7) === periodo.ate.slice(0, 7)
            ? periodo.de.slice(0, 7)
            : hoje.slice(0, 7)
        }
        contas={contas}
      />
    ),
    "despesas-por-categoria": (
      <DespesasPorCategoria de={periodo.de} ate={periodo.ate} rotulo={rotulo} />
    ),
    "composicao-dos-cartoes": (
      <ComposicaoDosCartoes
        mes={mesCorrenteDaFatura()}
        rotuloDoMes={rotuloDaFatura(mesCorrenteDaFatura())}
        formato="barra"
      />
    ),
    "ultimas-despesas": (
      <UltimasDespesas
        de={periodo.de}
        ate={periodo.ate}
        rotulo={rotulo}
        nomesDasContas={Object.fromEntries(contas.map((c) => [c.id, c.name]))}
      />
    ),

    // ----------------------------------------------------------------
    // MINHAS CONTAS & FATURAS: o saldo em conta + o saldo de cada conta
    // ----------------------------------------------------------------
    // O numero grande e o saldo em conta do periodo (lib/saldo-em-conta.ts):
    // o dinheiro fora do cartao, reconstruido dos lancamentos. A lista e o
    // `current_balance` de HOJE de cada conta -- nao ha versao dela para
    // julho, e o rodape do cartao diz isso fora do periodo corrente.
    contas: (
      <ContasEFaturas
        contas={contas}
        saldoEmConta={saldoEmConta ? saldoEmConta.saldo_final : null}
        tituloDoSaldo={rotuloSaldo.titulo}
        notaDoSaldo={
          saldoEmConta && rotuloSaldo.mostrarMovimento
            ? `${rotuloSaldo.nota.replace(/\.?\s*$/, ".")} Começou com ${moeda(
                saldoEmConta.saldo_inicial
              )} · entrou ${moeda(saldoEmConta.entradas)} · saiu ${moeda(
                saldoEmConta.saidas
              )}.`
            : rotuloSaldo.nota
        }
        notaDaLista={
          temHoje
            ? "Saldo de hoje em cada conta"
            : "Saldo de hoje em cada conta — não é do período escolhido"
        }
        moeda={moeda}
      />
    ),
  };

  // ------------------------------------------------------------------------
  // "MAIS NÚMEROS DO PERÍODO": o que saiu da primeira dobra
  // ------------------------------------------------------------------------
  // Os tiles de Receitas e Despesas (Realizado + Previsão = Total esperado,
  // HMO-174, e desde a HMO-408 os dois sao LINK para a tela do lado), o custo
  // fixo e a linha do gasto variavel. Continuam na pagina -- `<details>`
  // fechado nao tira nada do DOM -- e continuam ligados ao bloco "resumo" da
  // configuracao, de quem sempre foram.
  //
  // OS TRES TOTAIS DE DESPESA DO PAINEL TEM RÓTULO, e e de proposito que nao
  // sao o mesmo numero: o Resultado e o Previsto x Realizado mostram o
  // REALIZADO; o tile abaixo mostra o TOTAL ESPERADO (realizado + previsão,
  // com a fatura aberta); o mapa de calor conta a compra no cartao no dia da
  // compra. Cada um diz qual e na propria linha.
  const comVariavel = Boolean(janelaPrevisao && baseDoVariavel);
  const numerosDoPeriodo = (
    // UMA superficie, quatro celulas separadas por divisorias (redesenho
    // 12/2026): Receitas | Despesas / Custo fixo | Gasto variavel. Caixa
    // dentro de caixa e proibido -- por isso os tiles vem `plano`.
    // `grid-cols-1` explicito e obrigatorio: sem ele o grid nasce numa coluna
    // implicita dimensionada pelo conteudo, e no celular a pagina ganha
    // rolagem horizontal (HMO-181).
    <Superficie className="h-full overflow-hidden">
      <div className="grid h-full grid-cols-1 sm:grid-cols-2">
        {/* Os dois tiles sao a porta da tela cheia do lado deles, com a
            janela da tela junto (`rotaDaTelaDoLado`, a mesma `periodoParaQuery`
            do seletor). O `as Route` e o do `irPara` da tela de movimentacao:
            `experimental.typedRoutes` nao reconhece endereco montado em tempo
            de execucao. */}
        <Link
          href={rotaDaTelaDoLado("receita", periodo) as Route}
          className="block border-b border-divisoria transition-colors hover:bg-faixa/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:border-r"
        >
          <TileRealizadoEPrevisao
            lado="receita"
            numeros={numerosDoPainel.receita}
            rotulo={rotulo}
            periodoEncerrado={janelaPrevisao === null}
            periodoFuturo={janelaRealizadoDaTela === null}
            previsaoIncompleta={previsaoIncompleta}
            plano
          />
        </Link>

        <Link
          href={rotaDaTelaDoLado("despesa", periodo) as Route}
          className="block border-b border-divisoria transition-colors hover:bg-faixa/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <TileRealizadoEPrevisao
            lado="despesa"
            numeros={numerosDoPainel.despesa}
            rotulo={rotulo}
            periodoEncerrado={janelaPrevisao === null}
            periodoFuturo={janelaRealizadoDaTela === null}
            previsaoIncompleta={previsaoIncompleta}
            plano
          />
        </Link>

        {/* Sem eixo de tempo: o custo fixo sai das regras recorrentes ATIVAS,
            uma afirmacao sobre o presente. */}
        <div
          className={cn(
            "p-5 sm:p-6",
            comVariavel
              ? "border-b border-divisoria sm:border-b-0 sm:border-r"
              : "sm:col-span-2"
          )}
        >
          <p className="flex items-center gap-2 text-[15px] font-medium text-foreground">
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
            Custo fixo mensal
          </p>
          <div className="mt-2 text-[28px] font-bold leading-tight tracking-tight tabular-nums">
            {moeda(previstas?.fixed_monthly_cost ?? 0)}
          </div>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {temHoje
              ? "Soma dos gastos fixos cadastrados"
              : "Gastos fixos de hoje — não é do período escolhido"}
          </p>
        </div>

        {/* A LINHA DO GASTO VARIAVEL, de fora dos seis numeros (HMO-145). So
            com janela de previsao: em periodo encerrado nao ha dia pela frente.
            Os dias dela comecam AMANHA (o gasto de hoje ja esta no Realizado),
            e por isso podem ser um a menos que os do "quanto posso gastar" --
            a frase da linha diz isso (lib/dias-restantes.ts). */}
        {janelaPrevisao && baseDoVariavel && (
          <LinhaDeGastoVariavel
            total={variavel.total}
            porDia={variavel.porDia}
            dias={variavel.dias}
            temBase={baseDoVariavel.temBase}
            mesesBase={baseDoVariavel.mesesBase}
            ajustado={gastoDiario !== null}
            onMudar={setGastoDiario}
            onRestaurar={() => setGastoDiario(null)}
            plano
          />
        )}
      </div>
    </Superficie>
  );

  // ------------------------------------------------------------------------
  // A GRADE (bento) -- a posicao de cada bloco na tela
  // ------------------------------------------------------------------------
  const ve = (id: string) => ordem.includes(id) && Boolean(blocos[id]);
  const celulas = (ids: string[]) => ids.filter(ve);

  // Linha 1: Hero (~40%) + Fluxo do mês (~60%). Linha 2: Por categoria (32%),
  // Últimas despesas (40%), Contas & Cartões (28%). O resto (previsto x
  // realizado, a vencer, saldo do mes, composicao, mapa de calor) mora em
  // "Mais números do período".
  const linha1 = celulas(["posso-gastar", "resumo"]);
  const linha2 = celulas(["despesas-por-categoria", "ultimas-despesas", "contas"]);
  const secundarios = ordem.filter(
    (id) =>
      [
        "previsto-x-realizado",
        "a-vencer",
        "saldo-do-mes",
        "composicao-dos-cartoes",
        "mapa-de-calor",
      ].includes(id) && Boolean(blocos[id])
  );
  const vencidasNoCabecalho =
    ve("vencidas") && previstas && previstas.count_overdue_expense > 0;

  return (
    <div className="space-y-5 lg:space-y-6">
      {/* O TITULO DO INICIO E O PROPRIO MES: "< Dezembro de 2026 >", grande,
          com "Faltam N dias · ● X vencidas" embaixo. O menu de periodo
          (Este mês / intervalo / personalizado) fica a direita. Tudo por
          portal no cabecalho do layout; no celular, a pilula de mes vai para o
          cabecalho fixo. O seletor fica fora do mapa `blocos` pelo motivo de
          sempre: e a moldura da tela. */}
      <JuntoAoTitulo>
        <SeletorDePeriodo periodo={periodo} hoje={hoje} aoMudar={irPara} variante="titulo" />
      </JuntoAoTitulo>
      <MesNoCabecalho
        render={(onde) =>
          onde === "celular" ? (
            <SeletorDePeriodo periodo={periodo} hoje={hoje} aoMudar={irPara} variante="pilula" />
          ) : null
        }
      />
      <SubtituloDoCabecalho>
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {temHoje ? (
            <span>Faltam {rotuloDosDias(diasRestantes(hoje, periodo.ate))}</span>
          ) : (
            <span>{primeiraMaiuscula(rotulo)}</span>
          )}
          {vencidasNoCabecalho && (
            <>
              <span aria-hidden="true">·</span>
              <VencidasCompacto
                quantas={previstas!.count_overdue_expense}
                total={previstas!.total_overdue_expense}
                moeda={moeda}
                variante="pilula"
              />
            </>
          )}
        </span>
      </SubtituloDoCabecalho>
      <AcoesDoCabecalho>
        <SeletorDePeriodo periodo={periodo} hoje={hoje} aoMudar={irPara} variante="controles" />
      </AcoesDoCabecalho>

      {/* Pagamento de alguem da familia esperando a confirmacao (081). Some
          sozinho quando nao ha nada. */}
      <PagamentosParaLancar />

      {/* `aria-busy` alem da opacidade: quem usa leitor de tela nao ve o
          esmaecido, e sem isto ouviria os numeros do periodo anterior como se
          fossem a resposta ja pronta para o periodo novo. */}
      <div
        aria-busy={atualizando}
        className={
          atualizando
            ? "space-y-5 lg:space-y-6 opacity-50 transition-opacity"
            : "space-y-5 lg:space-y-6 transition-opacity"
        }
      >
        {semNada && (
          <CartaoDoPainel titulo="Ainda não há nada para mostrar" tom="tracejado">
            <div className="flex flex-col items-center p-4 text-center">
              <Wallet className="h-12 w-12 text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-4 max-w-md">
                Cadastre uma conta e lance o primeiro gasto — ou importe o
                extrato do banco e o app preenche o mês inteiro de uma vez.
              </p>
              <div className="flex gap-2 flex-wrap justify-center">
                <Button asChild>
                  <Link href="/dashboard/movimentacoes/despesa">
                    <Plus className="h-4 w-4 mr-2" />
                    Lançar um gasto
                  </Link>
                </Button>
                <Button variant="outline" asChild>
                  <Link href="/dashboard/statements">
                    <FileUp className="h-4 w-4 mr-2" />
                    Importar extrato
                  </Link>
                </Button>
              </div>
            </div>
          </CartaoDoPainel>
        )}

        {/* Linha 1: ~40/60 no desktop. `grid-cols-1` explicito pelo motivo da
            HMO-181 (sem ele, rolagem horizontal no celular). A tira de
            vencidas do celular fica ENTRE o Hero e o Fluxo. */}
        {(linha1.length > 0 || ve("vencidas")) && (
          <div
            className={`grid grid-cols-1 gap-4 lg:gap-6 ${
              linha1.length === 2 ? "lg:grid-cols-[2fr_3fr]" : ""
            }`}
          >
            {ve("posso-gastar") && <div className="min-w-0">{blocos["posso-gastar"]}</div>}
            {ve("vencidas") && <div className="min-w-0 lg:hidden">{blocos.vencidas}</div>}
            {ve("resumo") && <div className="min-w-0">{blocos.resumo}</div>}
          </div>
        )}

        {/* Linha 2: 32% / 40% / 28% no desktop largo. */}
        {linha2.length > 0 && (
          <div
            className={`grid grid-cols-1 gap-4 lg:gap-6 ${
              linha2.length >= 2 ? "md:grid-cols-2" : ""
            } ${linha2.length === 3 ? "xl:grid-cols-[32fr_40fr_28fr]" : ""}`}
          >
            {linha2.map((id, i) => (
              <div
                key={id}
                className={`min-w-0 ${
                  linha2.length === 3 && i === 2 ? "md:col-span-2 xl:col-span-1" : ""
                }`}
              >
                {blocos[id]}
              </div>
            ))}
          </div>
        )}

        {/* Rodape discreto: Casa/Grupos e Metas, em duas pilulas. */}
        {(ve("metas") || ve("a-vencer")) && (
          <RodapeDoPainel metas={ve("metas") ? metas : []} moeda={moeda} />
        )}

        {/* "Mais números do período": a secao de analise, recolhida. O id
            `mais-numeros` e o destino do "Relatório →" quando ele aponta para
            ca. */}
        {(ve("resumo") || secundarios.length > 0) && (
          <details
            id="mais-numeros"
            className="group rounded-3xl border bg-card shadow-cartao"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-5 py-4 text-[15px] font-semibold sm:px-6 [&::-webkit-details-marker]:hidden">
              <span>
                Mais números do período
                <span className="ml-2 hidden text-xs font-normal text-muted-foreground sm:inline">
                  Saldo das contas, receitas e despesas com previsão, custo fixo,
                  cartões e mapa de calor
                </span>
              </span>
              <ChevronDown
                className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180"
                aria-hidden="true"
              />
            </summary>
            <div className="space-y-5 border-t border-divisoria bg-background/60 p-4 sm:p-6 lg:space-y-6">
              {/* LINHA 1: o saldo das contas (Hero) + os quatro numeros.
                  LINHA 2: composicao dos cartoes + mapa de calor. Depois, o
                  resto na ordem da configuracao. Cada linha so existe com
                  ao menos um bloco ligado, e um bloco sozinho ocupa a linha. */}
              {(ve("resumo") || secundarios.includes("saldo-do-mes")) && (
                <div
                  className={cn(
                    "grid grid-cols-1 gap-4 lg:gap-5",
                    ve("resumo") &&
                      secundarios.includes("saldo-do-mes") &&
                      "xl:grid-cols-[5fr_7fr]"
                  )}
                >
                  {secundarios.includes("saldo-do-mes") && blocos["saldo-do-mes"]}
                  {ve("resumo") && numerosDoPeriodo}
                </div>
              )}
              {(secundarios.includes("composicao-dos-cartoes") ||
                secundarios.includes("mapa-de-calor")) && (
                <div
                  className={cn(
                    "grid grid-cols-1 gap-4 lg:gap-5",
                    secundarios.includes("composicao-dos-cartoes") &&
                      secundarios.includes("mapa-de-calor") &&
                      "xl:grid-cols-2"
                  )}
                >
                  {secundarios
                    .filter(
                      (id) =>
                        id === "composicao-dos-cartoes" || id === "mapa-de-calor"
                    )
                    .map((id) => (
                      <div key={id} className="min-w-0">
                        {blocos[id]}
                      </div>
                    ))}
                </div>
              )}
              {secundarios
                .filter(
                  (id) =>
                    id !== "saldo-do-mes" &&
                    id !== "composicao-dos-cartoes" &&
                    id !== "mapa-de-calor"
                )
                .map((id) => (
                  <div key={id}>
                    {id === "a-vencer" ? (
                      <CartaoDoPainel titulo="A vencer">{blocos[id]}</CartaoDoPainel>
                    ) : (
                      blocos[id]
                    )}
                  </div>
                ))}
            </div>
          </details>
        )}

        {/* Escondeu tudo. A tela inicial em branco e indistinguivel de tela
            quebrada -- o caminho de volta tem que estar aqui. */}
        {ordem.length === 0 && (
          <CartaoDoPainel titulo="Todos os blocos estão ocultos" tom="tracejado">
            <div className="flex flex-col items-center p-4 text-center">
              <Settings className="h-10 w-10 text-muted-foreground mb-4" />
              <p className="text-muted-foreground mb-4 max-w-md">
                O painel está vazio porque nenhum bloco está marcado para
                aparecer. Isso é uma configuração, não um erro.
              </p>
              <Button variant="outline" asChild>
                <Link href="/dashboard/settings">
                  <Settings className="h-4 w-4 mr-2" />
                  Escolher o que mostrar
                </Link>
              </Button>
            </div>
          </CartaoDoPainel>
        )}

        <p className="text-center text-xs text-muted-foreground">
          <Link href="/dashboard/settings" className="hover:text-foreground hover:underline">
            Escolher os blocos do painel
          </Link>
        </p>
      </div>
    </div>
  );
}
