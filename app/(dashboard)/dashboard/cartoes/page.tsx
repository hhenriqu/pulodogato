"use client";

// ---------------------------------------------------------------------------
// CARTOES (HMO-166)
// ---------------------------------------------------------------------------
// A outra metade da tela que era "Contas e Cartões". Aqui esta o que tem
// FATURA: cartao de credito, e so ele. Limite, dia de fechamento e dia de
// vencimento sao campos desta tela e de mais nenhuma.
//
// Cartao de debito nao esta aqui -- ele nao tem fatura, nem limite, nem
// fechamento: o dinheiro sai da conta na hora. Ele se comporta como conta e
// mora em `/dashboard/contas`. A decisao esta em `lib/contas.ts`, numa palavra
// so, e nao repetida por nenhuma tela.
//
// O AVISO QUE ESTA TELA EXISTE PARA DAR
// -------------------------------------
// Um cartao sem fechamento e vencimento nao fecha fatura. O
// `card_invoice_month()` (migration 006) trata toda compra como do proprio mes,
// entao a compra do dia 28 aparece no mes errado e o `/api/card-invoices/close`
// nao tem em que dia se apoiar. Nada nisso da erro: o cadastro salva, a compra
// entra, e o mes fecha torto. Por isso o aviso e uma tarja no cartao, e nao uma
// validacao que bloqueia -- da para cadastrar o cartao antes de saber os dias,
// mas nao da para esquecer que faltam.
//
// ESTA TELA ABRE SEM REDE, com o mesmo pedagio da de Contas: todo total passa
// por `podeMostrarNumero()` e a frase de vazio por `podeAfirmarVazio()`.
//
// DUAS LEITURAS, UM ESTADO (HMO-290)
// ----------------------------------
// "Faturas em aberto" somava `totalDoEscopo(ativas, "cartao")`, que e
// `Σ abs(current_balance)` -- a divida INTEIRA de cada cartao. Uma compra de
// R$ 3.000 em 10x inflava este total em R$ 2.700 no mes da compra. O total
// agora e a soma das FATURAS do mes escolhido, e isso custou duas coisas:
//
//   1. a tela passou a fazer DUAS chamadas (o cadastro, por `useContas`, e as
//      faturas, por `GET /api/card-invoices?month=`). `estadoDaTela` reduz as
//      duas a mais pessimista ANTES de qualquer numero aparecer -- senao o
//      cadastro fresco libera o total de faturas que nao carregaram, e a tela
//      imprime "R$ 0,00" embaixo do nome de cada cartao certo;
//   2. a tela ganhou um SELETOR DE MES. "A fatura do periodo" exige dizer qual
//      periodo, e aqui nao havia periodo nenhum. E o mesmo `<input type=month>`
//      da tela de um cartao, de proposito: duas telas que respondem sobre a
//      mesma fatura escolhem o mes do mesmo jeito.
//
// `lib/contas.ts:totalDoEscopo` NAO foi tocada, e isso e deliberado: quem
// mudou foi o chamador. O teste dela afirma que separar as telas de Contas e
// Cartoes nao move um centavo, e aquela afirmacao continua valendo -- a tela de
// Contas segue somando saldo com sinal, que e o que o rotulo DELA promete.
// Saldo e saldo; so o rotulo que promete fatura trocou de fonte.
//
// O CARTAO FORA DOS TOTAIS (HMO-434)
// ----------------------------------
// Consequencia direta da troca acima: o checkbox "Somar nos totais" (058) e de
// TODA conta e aparece no formulario do cartao, mas o unico recorte da feature
// morava em `totalDoEscopo` -- que esta tela deixou de chamar. O cartao
// desmarcado gravava certo no banco e continuava somando aqui. Quem recorta
// agora e `idsDasContasQueSomam`, no bloco do `useMemo` abaixo, com o MESMO
// criterio (`contasQueSomam`) das outras quatro leituras da feature.
//
// A ESCOLHA FOI A (b): o cartao continua na lista, com a fatura dele inteira e
// um selo "· fora dos totais" no card (ver CartaoDaLista), e o que ele deixa de
// fazer e somar no total do topo. O flag diz quem SOMA, nunca o que o cartao
// cobra -- Opcao A da HMO-455. E porque o numero de cima nao explica a propria
// falta, a tela DIZ EM PALAVRAS que ha cartao fora da soma; sem essa frase o
// total nao fecha com os cards embaixo e a tela se le como defeito.
//
// A fiacao desta pagina nao cabe em suite nenhuma (tres hooks de dados, nao
// renderiza em `react-dom/server`): quem a prova e
// `scripts/check-cartao-fora-dos-totais.mjs`.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { CreditCard, Loader2, Plus, Wallet } from "lucide-react";
import type { CardInvoice, FinancialAccount } from "@/types/financial";
import {
  avisoDosCartoesForaDosTotais,
  faltaFatura,
  idsDasContasQueSomam,
  valoresDaConta,
  valoresIniciais,
  type ValoresDaConta,
} from "@/lib/contas";
import { CamposDaConta } from "@/components/contas/CamposDaConta";
import { ComposicaoDosCartoes } from "@/components/cartoes/ComposicaoDosCartoes";
import { CartaoDaLista } from "@/components/cartoes/CartaoDaLista";
import { ContasArquivadas } from "@/components/contas/ContasArquivadas";
import { useContas } from "@/lib/hooks/useContas";
import { formatarValor } from "@/lib/dinheiro";
import { Label } from "@/components/ui/label";
import {
  estadoDaTela,
  faturaDoCartao,
  mesCorrenteDaFatura,
  rotuloDaFatura,
} from "@/lib/fatura-do-cartao";
import {
  somaDasFaturas,
  somaDasParcelasFuturas,
} from "@/lib/fatura-do-periodo";
import {
  AVISO_ATUALIZAR_FALHOU,
  buscarLeitura,
  comSemCopia,
  ID_DO_AVISO_ATUALIZAR,
  podeAfirmarVazio,
  podeMostrarNumero,
  type EstadoDaLeitura,
} from "@/lib/offline-leitura";
import {
  FaixaDadoDoAparelho,
  NumeroIndisponivel,
  PainelErroDoServidor,
  PainelSemRede,
} from "@/components/SemRede";
import { useEstaOnline } from "@/lib/hooks/useEstaOnline";
import { usePreferenciaDeMoeda } from "@/lib/hooks/usePreferenciaDeMoeda";
import { toast } from "sonner";

import { Dica } from "@/components/ui/dica";
import { SeletorDeMes } from "@/components/ui/seletor-de-mes";
import { CtaDoCabecalho, JuntoAoTitulo, useTituloDaTela } from "@/components/CabecalhoDaTela";
import { HeroCobaltCard, MetricasDoHero } from "@/components/ds/HeroCobaltCard";
import { Superficie } from "@/components/ds/Superficie";
import { AbasContasECartoes } from "@/components/contas/AbasContasECartoes";
import { limiteDoCartao } from "@/lib/limite-do-cartao";
export default function CartoesPage() {
  const {
    ativas,
    arquivadas,
    carregando,
    salvando,
    estado: estadoDasContas,
    guardadoEm,
    carregar: recarregarContas,
    salvar,
    arquivar,
    reativar,
  } = useContas("cartao");

  const [aberto, setAberto] = useState(false);
  const [form, setForm] = useState<ValoresDaConta>(() =>
    valoresIniciais("cartao")
  );
  const online = useEstaOnline();
  // Decide se o seletor de moeda aparece nesta tela, e qual moeda uma conta
  // nova ganha por padrao. Ver lib/hooks/usePreferenciaDeMoeda.
  const { moeda: preferenciaDeMoeda } = usePreferenciaDeMoeda();

  // ---------------------------------------------------------------------
  // A SEGUNDA LEITURA: AS FATURAS DO MES (HMO-290)
  // ---------------------------------------------------------------------
  const [mes, setMes] = useState(() => mesCorrenteDaFatura());
  const [faturas, setFaturas] = useState<CardInvoice[] | null>(null);
  const [estadoDasFaturas, setEstadoDasFaturas] =
    useState<EstadoDaLeitura | null>(null);

  const carregarFaturas = useCallback(
    async (semCopia = false) => {
      // `null` e "ainda nao carregou", e ele apaga o total (`podeMostrarNumero`
      // recusa `null`). No gesto do botao a releitura acontece POR CIMA do que
      // esta na tela: zerar aqui tiraria o numero do aparelho para devolve-lo
      // um segundo depois -- e nao devolveria se a leitura falhasse (HMO-477).
      if (!semCopia) setEstadoDasFaturas(null);

      // SEM `account_id`: aqui se quer a fatura de TODOS os cartoes do mes. A
      // rota devolve uma entrada por cartao ativo, zerada quando o mes nao teve
      // compra -- e por isso um cartao AUSENTE da resposta nao e zero, e um
      // numero que esta tela nao obteve. Ver `lib/fatura-do-periodo`.
      const leitura = await buscarLeitura<{ invoices?: CardInvoice[] }>(
        // `semCopia` so no botao "Atualizar" da faixa -- ver `comSemCopia`. A
        // rota le `account_id` e `month` com `params.get` e mais nada, entao o
        // parametro extra passa ignorado (condicao 1 de `PARAM_SEM_COPIA`).
        comSemCopia(`/api/card-invoices?month=${mes}`, semCopia)
      );

      // Um "Atualizar" que nao trouxe nada nao apaga o que esta na tela: o
      // total volta a ser o travessao e a fatura que uma busca anterior trouxe
      // sai do lugar. `semCopia` garante que nao havia copia para cair, entao
      // isto quer dizer so que a rede nao respondeu AGORA. O aviso leva `id`
      // porque `recarregar` tambem chama o cadastro, e os dois podem falhar no
      // mesmo clique -- ver `ID_DO_AVISO_ATUALIZAR`.
      if (semCopia && !leitura.dados) {
        toast.error(AVISO_ATUALIZAR_FALHOU, { id: ID_DO_AVISO_ATUALIZAR });
        return;
      }

      setEstadoDasFaturas(leitura.estado);
      // So sobrescreve quando houve corpo: zerar no caminho de falha apagaria da
      // tela a fatura que uma busca anterior ja trouxe -- mesma regra do
      // `useContas` e da tela de um cartao.
      if (leitura.dados) setFaturas(leitura.dados.invoices ?? []);
    },
    [mes]
  );

  useEffect(() => {
    // SEM argumento: a primeira carga tem de poder cair na copia do aparelho --
    // ela e a razao de a leitura offline existir.
    carregarFaturas();
  }, [carregarFaturas]);

  // A mais PESSIMISTA das duas. Sem isto o cadastro fresco libera o total de
  // uma leitura de faturas que falhou.
  const estado = estadoDaTela([estadoDasContas, estadoDasFaturas]);

  /**
   * As DUAS leituras da tela, juntas.
   *
   * `semCopia` atravessa as duas de proposito (HMO-477): o botao "Atualizar" da
   * faixa aparece por causa do CADASTRO (`estadoDasContas === "do-aparelho"`),
   * mas quem apertou quer a tela de agora -- e o total vem da fatura. Furar o
   * cache de so uma deixaria metade da tela parada no mesmo momento de antes.
   *
   * As duas se guardam sozinhas contra o "Atualizar" que falha, e o aviso das
   * duas tem o mesmo `id`: um clique, um aviso, mesmo com as duas falhando.
   */
  const recarregar = useCallback(
    (semCopia = false) => {
      recarregarContas(semCopia);
      carregarFaturas(semCopia);
    },
    [recarregarContas, carregarFaturas]
  );

  const rotuloDoMes = rotuloDaFatura(mes);

  // ---------------------------------------------------------------------
  // O CARTAO DESLIGADO SAI DAQUI (HMO-434)
  // ---------------------------------------------------------------------
  // Eram `ativas.map((c) => c.id)` -- TODOS os cartoes ativos. O checkbox
  // "Somar nos totais" (058) aparecia no formulario do cartao, gravava certo
  // no banco, e nao tinha efeito nenhum neste total: o unico recorte da
  // feature morava em `totalDoEscopo`, que esta tela deixou de chamar na
  // HMO-290. Era a pendencia que a HMO-431 registrou de proposito.
  //
  // O CRITERIO NAO E ESCRITO AQUI. `idsDasContasQueSomam` deriva de
  // `contasQueSomam`, o mesmo predicado do "Saldo total" de Contas, do
  // patrimonio, do "posso gastar" e da projecao -- ver o bloco dele em
  // lib/contas.ts. Um `ativas.filter((c) => c.include_in_total !== false)`
  // nesta linha estaria certo hoje e seria a copia que fica para tras.
  //
  // E ISSO MUDA A POLITICA DO `null`, de um jeito que vale dizer em voz alta:
  // `somaDasFaturas` devolve `null` quando falta a fatura de QUALQUER id da
  // lista. Com a lista recortada, o cartao desligado que a resposta nao
  // trouxe deixa de anular o total -- e isso esta certo, porque ele nao
  // contribuiria com centavo nenhum: o total continua sendo ou completo ou
  // `null`, so que "completo" passou a ser "todos os que somam". O que seria
  // ERRADO e o inverso -- somar sobre a lista inteira e descontar depois --,
  // que publicaria uma soma parcial no mes em que a fatura de um cartao
  // desligado faltasse.
  const idsQueSomam = useMemo(() => idsDasContasQueSomam(ativas), [ativas]);

  // `null` quando falta a fatura de qualquer cartao que SOMA: uma soma parcial
  // sob o rotulo "Faturas em aberto" e um numero menor que o certo, plausivel,
  // e sem nada na tela dizendo que falta uma parcela dela.
  const fatura = useMemo(
    () => somaDasFaturas(faturas, idsQueSomam),
    [faturas, idsQueSomam]
  );
  // As parcelas futuras seguem o MESMO recorte, e nao o da lista inteira: elas
  // sao a continuacao deste total ("+ R$ X nos meses seguintes"), impressas
  // logo abaixo dele. Recortar um e nao o outro faria a nota prometer
  // comprometimento de um cartao que o numero de cima nao conta.
  const parcelasFuturas = useMemo(
    () => somaDasParcelasFuturas(faturas, idsQueSomam),
    [faturas, idsQueSomam]
  );

  // A frase que explica a falta no total. `null` quando nenhum cartao esta
  // fora -- ver `avisoDosCartoesForaDosTotais`.
  const avisoForaDosTotais = useMemo(
    () => avisoDosCartoesForaDosTotais(ativas),
    [ativas]
  );

  const semDiasDeFatura = useMemo(
    () => ativas.filter((c) => faltaFatura(c)).length,
    [ativas]
  );

  // O EM ABERTO E O LIMITE SOMADOS do Hero: a mesma conta de cada card
  // (`limiteDoCartao`), so dos cartoes que SOMAM (mesmo recorte do total).
  // `null` sem numero confiavel; o limite fica `null` se algum cartao que soma
  // nao tem limite cadastrado -- uma soma parcial sob "Limite total" seria um
  // numero menor que o certo, sem nada na tela dizendo que falta uma parte.
  const limitesSomados = useMemo(() => {
    if (!podeMostrarNumero(estadoDasContas)) return null;
    const somam = ativas.filter((c) => idsQueSomam.includes(c.id));
    if (somam.length === 0) return null;
    let emAberto = 0;
    let limite: number | null = 0;
    for (const conta of somam) {
      const dele = limiteDoCartao(conta);
      if (!dele) return null;
      emAberto += Math.round(dele.emAberto * 100);
      limite =
        limite !== null && dele.limite !== null
          ? limite + Math.round(dele.limite * 100)
          : null;
    }
    return { emAberto: emAberto / 100, limite: limite === null ? null : limite / 100 };
  }, [ativas, idsQueSomam, estadoDasContas]);

  // As TRES condicoes do numero -- ver o mesmo trio em `CartaoDaLista`.
  const mostraTotal =
    podeMostrarNumero(estado) && rotuloDoMes !== null && fatura !== null;

  function abrirNovo() {
    setForm(valoresIniciais("cartao", preferenciaDeMoeda.oficial));
    setAberto(true);
  }

  function abrirEdicao(conta: FinancialAccount) {
    setForm(valoresDaConta(conta));
    setAberto(true);
  }

  async function enviar(evento: React.FormEvent) {
    evento.preventDefault();
    if (await salvar(form)) {
      setAberto(false);
      setForm(valoresIniciais("cartao"));
    }
  }

  useTituloDaTela("Cartões", undefined, { migalha: true });

  if (carregando) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-info" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Titulo, trilha e "+ Novo cartão" no cabecalho unico; as abas
          Contas | Cartões ao lado do titulo (Contas e cartão de débito
          ficam na outra aba). */}
      <JuntoAoTitulo>
        <AbasContasECartoes ativa="cartoes" />
      </JuntoAoTitulo>
      <CtaDoCabecalho>
        <Button onClick={abrirNovo} disabled={!online} className="rounded-full">
          <Plus className="mr-2 h-4 w-4" />
          {online ? "Novo cartão" : "Novo cartão (precisa de rede)"}
        </Button>
      </CtaDoCabecalho>

      {/* OS PAINEIS DE FALHA OLHAM O CADASTRO, E NAO AS DUAS LEITURAS.
          A distincao e o que mantem a promessa do cabecalho ("esta tela abre
          sem rede"): a LISTA de cartoes vem do cadastro, que o service worker
          guarda. Trocar isto pelo estado combinado derruba a tela inteira para
          "sem conexao" quando so a fatura faltou -- e a fatura de um mes que a
          pessoa nunca abriu online nao esta guardada em lugar nenhum, entao
          mexer no seletor offline apagaria a lista de cartoes da tela.

          Os NUMEROS, esses sim, passam pelo estado combinado (`mostraTotal`):
          quem nao pode afirmar o total e quem nao leu a fatura. */}
      {estadoDasContas === "do-aparelho" && (
        <FaixaDadoDoAparelho
          guardadoEm={guardadoEm}
          soLeitura
          // `() => recarregar(true)` -- O BOTAO QUE FURA O CACHE (HMO-477).
          //
          // Sem o `true` a releitura volta das MESMAS copias do NetworkFirst
          // (sete dias), com a mesma faixa e o mesmo momento: um botao que nao
          // muda nada. E a seta nao e estilo -- a faixa liga a prop direto no
          // `onClick`, e `aoTentarDeNovo={recarregar}` passaria o `MouseEvent`
          // como `semCopia`, que e truthy: as duas leituras furariam o cache em
          // TODA releitura, apagando a leitura offline da tela.
          aoTentarDeNovo={() => recarregar(true)}
        />
      )}

      {estadoDasContas === "sem-rede" ? (
        // SEM `true`, ao contrario da faixa: `sem-rede` significa que nao ha
        // copia no aparelho, entao nao ha cache para furar e a tentativa normal
        // ja vai na rede. A seta continua obrigatoria, pelo `MouseEvent`.
        <PainelSemRede oQue="seus cartões" aoTentarDeNovo={() => recarregar()} />
      ) : estadoDasContas === "erro-do-servidor" ? (
        // SEM `true` pelo motivo de cima: o servidor RESPONDEU (500), e
        // resposta de erro nao vira copia no cache.
        <PainelErroDoServidor
          oQue="seus cartões"
          aoTentarDeNovo={() => recarregar()}
        />
      ) : (
        <>
          {/* LINHA 1: o Hero das faturas (o seletor e o total no mesmo
              bloco -- e o seletor que diz a que mes o total responde) e, ao
              lado, a composicao. */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[5fr_7fr]">
          <HeroCobaltCard
            titulo={
              <span className="flex items-center gap-1.5">
                {rotuloDoMes ? `Faturas de ${rotuloDoMes}` : "Faturas do mês"}
                <span className="[&_button]:text-hero-foreground/70">
                  <Dica rotulo="Sobre as faturas do mês">
                    O que os cartões ativos cobram no mês escolhido. Não entra
                    no saldo: é dívida, não dinheiro que você tem.
                  </Dica>
                </span>
              </span>
            }
            selo={
              <span className="flex items-center gap-2">
                <Label htmlFor="mes-das-faturas" className="sr-only">
                  Mês da fatura
                </Label>
                {/* `type="month"` e nao o campo de data nativo: o que se
                    escolhe aqui e o MES da fatura, e ele e o mesmo controle
                    que a tela de um cartao usa. */}
                <SeletorDeMes
                  id="mes-das-faturas"
                  value={mes}
                  onChange={setMes}
                  className="h-8 rounded-full border-hero-foreground/25 [&_button]:h-7 [&_button]:w-7 [&_button]:rounded-full [&_button]:text-hero-foreground bg-hero-foreground/10 text-xs text-hero-foreground [color-scheme:dark]"
                />
              </span>
            }
            valor={
              mostraTotal ? formatarValor(fatura) : <NumeroIndisponivel />
            }
            subvalor={
              mostraTotal && parcelasFuturas !== null && parcelasFuturas > 0
                ? `+ ${formatarValor(
                    parcelasFuturas
                  )} em parcelas que vencem nos meses seguintes.`
                : undefined
            }
            meio={
              limitesSomados ? (
                <MetricasDoHero
                  itens={[
                    {
                      rotulo: "Em aberto (todos os meses)",
                      valor: formatarValor(limitesSomados.emAberto),
                    },
                    {
                      rotulo: "Limite total",
                      valor:
                        limitesSomados.limite !== null
                          ? formatarValor(limitesSomados.limite)
                          : "—",
                    },
                  ]}
                />
              ) : undefined
            }
            rodape={
              avisoForaDosTotais || semDiasDeFatura > 0 ? (
                <span className="space-y-1">
                  {/* A FRASE DO CARTAO FORA DOS TOTAIS (HMO-434): quem a
                      libera e o cadastro (`estadoDasContas`), nao o estado
                      combinado -- ver o comentario no Git (HMO-434). */}
                  {podeMostrarNumero(estadoDasContas) && avisoForaDosTotais && (
                    <span className="block">{avisoForaDosTotais}</span>
                  )}
                  {/* O contador fala da LISTA de cartoes, nao da fatura: quem
                      o libera e o cadastro. */}
                  {podeMostrarNumero(estadoDasContas) && semDiasDeFatura > 0 && (
                    <span className="block">
                      {semDiasDeFatura === 1
                        ? "1 cartão ainda não fecha fatura: falta o fechamento ou o vencimento."
                        : `${semDiasDeFatura} cartões ainda não fecham fatura: falta o fechamento ou o vencimento.`}
                    </span>
                  )}
                </span>
              ) : (
                <span>
                  {ativas.length}{" "}
                  {ativas.length === 1 ? "cartão ativo" : "cartões ativos"} ·
                  Contas ficam na aba Contas
                </span>
              )
            }
          />

          {/* A COMPOSICAO DOS CARTOES (docs/COMPOSICAO-DA-FATURA.md): o
              MENSAL do mes do seletor, e a chave TOTAL com quanto seria
              preciso para quitar os cartoes hoje. So com cartao cadastrado. */}
          {ativas.length > 0 && (
            <ComposicaoDosCartoes
              mes={mes}
              rotuloDoMes={rotuloDoMes}
              formato="barra"
            />
          )}
          </div>

          {/* "Voce ainda nao tem cartoes" e uma afirmacao sobre o CADASTRO.
              Pedi-la ao estado combinado faria a tela esconder o convite de
              cadastrar porque a leitura de faturas falhou -- e quem nao tem
              cartao nenhum tambem nao tem fatura para ler. */}
          {ativas.length === 0 && podeAfirmarVazio(estadoDasContas) ? (
            <Superficie className="px-6 py-10 text-center">
              <div>
                <CreditCard className="mx-auto mb-3 h-8 w-8 text-muted-foreground" />
                <p className="font-medium text-foreground">
                  Você ainda não tem cartões de crédito
                </p>
                <p className="mb-4 text-sm text-muted-foreground">
                  Cadastre o cartão com o dia do fechamento e o do vencimento
                  para a fatura fechar no mês certo.
                </p>
                <Button onClick={abrirNovo} disabled={!online}>
                  <Plus className="mr-2 h-4 w-4" />
                  Cadastrar o primeiro
                </Button>
              </div>
            </Superficie>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {/* O card inteiro e link para os gastos do cartao. Editar e
                  Arquivar ficam FORA da area clicavel -- ver o cabecalho de
                  CartaoDaLista: dentro dela, arquivar um cartao tambem
                  navegava. */}
              {ativas.map((conta) => (
                <CartaoDaLista
                  key={conta.id}
                  conta={conta}
                  // `faturaDoCartao` casa por `account_id`, nunca `[0]`: ver a
                  // decisao 1 de `lib/fatura-do-cartao.ts`. Com `[0]` a lista
                  // mostraria o total do primeiro cartao embaixo do nome de
                  // todos eles -- valores plausiveis, sem erro nenhum.
                  fatura={faturaDoCartao(faturas, conta.id)}
                  estado={estado}
                  rotuloDoMes={rotuloDoMes}
                  mesDaFatura={mes}
                  aoEditar={abrirEdicao}
                  aoArquivar={arquivar}
                />
              ))}
            </div>
          )}

          <ContasArquivadas contas={arquivadas} aoReativar={reativar} />

          <Superficie className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
              <div className="flex items-center gap-2">
                <Wallet className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">
                  Conta corrente, poupança, dinheiro e cartão de débito ficam na
                  tela de Contas.
                </p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link href="/dashboard/contas">Ir para Contas</Link>
              </Button>
          </Superficie>
        </>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {form.id ? "Editar cartão" : "Novo cartão"}
            </DialogTitle>
          </DialogHeader>

          <form onSubmit={enviar} className="space-y-4">
            <CamposDaConta
              escopo="cartao"
              valores={form}
              aoMudar={setForm}
              editando={Boolean(form.id)}
              mostrarMoeda={preferenciaDeMoeda.porLancamento}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAberto(false)}
              >
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {form.id ? "Salvar" : "Criar cartão"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
