"use client";

// ---------------------------------------------------------------------------
// O FORMULARIO DE LANCAMENTO, UM POR TIPO (HMO-165)
// ---------------------------------------------------------------------------
// Este e o container: ele carrega o catalogo, decide como gravar e trata a
// falta de rede. Os campos em si estao em `CamposDeLancamento`, e as regras em
// `lib/lancamento.ts`.
//
// Ele atende as DUAS telas (`/movimentacoes/receita` e `/movimentacoes/despesa`)
// com a prop `tipo`. Duas copias deste arquivo divergiriam na primeira mudanca,
// e a contabilizacao e justamente onde divergir custa dinheiro -- foi assim que
// a transferencia passou a contar duas vezes.
//
// O QUE NAO PODE SE PERDER AQUI (tudo herdado da tela antiga):
//
//   - Despesa fixa NAO e lancamento: vai para `recurring_rules` (005). Gravar
//     tambem uma transacao cobraria o valor duas vezes.
//   - Despesa no cartao e a mesma transacao numa conta `credit_card`: e o
//     `account_type` que faz a compra entrar na fatura (006).
//   - Editar nunca cai em "fixa": transacao gravada e lancamento, nao regra.
//   - `getUser()` devolve `user: null` SEM lancar quando falta rede. Um
//     `if (!user) return` aqui mata o modo offline sem erro nenhum.
//   - Despesa e gravada NEGATIVA (`valorGravado`).
// ---------------------------------------------------------------------------

import { tagsDoTexto, textoDasTags } from "@/lib/tags";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { User } from "@supabase/supabase-js";
import { createClient } from "@/utils/supabase/client";
import { toast } from "sonner";
import { CampoPagoPara } from "@/components/pagamentos/CampoPagoPara";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { SoftFeatureGuard } from "@/components/subscription/SoftFeatureGuard";
import { Trash2, Users } from "lucide-react";
import { CamposDeLancamento } from "@/components/movimentacoes/CamposDeLancamento";
import { DialogoDeAlcance } from "@/components/series/DialogoDeAlcance";
import {
  PerguntaDoVinculo,
  buscarPrevistasCorrespondentes,
  type PrevistaSugerida,
} from "@/components/vinculo/PerguntaDoVinculo";
import {
  movimentoPedidoNaTela,
  novosValoresDasParcelas,
  planejarAlteracaoDeParcelas,
  totalDaCompra,
  type ParcelaParaAlcance,
} from "@/lib/parcelas-edicao";
import type { Alcance } from "@/lib/alcance-na-tela";
import { ModalDeLancamento } from "@/components/movimentacoes/ModalDeLancamento";
import { SalvarEContinuar } from "@/components/movimentacoes/SalvarEContinuar";
import { usePreferenciaDeMoeda } from "@/lib/hooks/usePreferenciaDeMoeda";
import { moedaSugerida } from "@/lib/moeda";
import { cotacaoDigitada, taxaParaGravar } from "@/lib/cambio";
import { avisoDeEdicaoTravada } from "@/lib/grupos";
import { PARAM_DA_CONEXAO, divisaoParaGravar } from "@/lib/conta-da-conexao";
import {
  avisoDaDivisaoPaga,
  mudancasDaDivisao,
  type ParteGravada,
} from "@/lib/conta-da-divisao";
import {
  cartaoDaTela,
  faturaAbertaDoCartao,
  faturaPadraoDoLancamento,
  PARAM_DO_CARTAO,
} from "@/lib/fatura-do-cartao";
import { useOfflineQueue } from "@/lib/hooks/useOfflineQueue";
import {
  mudancasDasPartes,
  problemaDasPartes,
  type ParteDaPessoa,
} from "@/lib/pessoas";
import {
  DivisaoComPessoas,
  type PessoaDoFormulario,
} from "@/components/movimentacoes/DivisaoComPessoas";
import {
  camposDoTipo,
  contaPrevista,
  datasDaTransacao,
  destinoDoLancamento,
  ehNaturezaFixa,
  ehNaturezaNoCartao,
  mesDaFaturaSugerido,
  naturezaDoLugar,
  parcelaDigitada,
  regraDeRecorrencia,
  rotuloDaParcela,
  somaNosTotaisEstaNaTela,
  valoresIniciais,
  validarLancamento,
  valorGravado,
  type BaseDoValorParcelado,
  type CategoriaDeLancamento,
  type ContaDeLancamento,
  type TipoLancamento,
  type ValoresDeLancamento,
} from "@/lib/lancamento";
import type {
  PreferenciaDeCategoria,
  Subcategoria,
} from "@/lib/categorias";
import {
  PARAM_DE_ORIGEM,
  destinoDepoisDeSalvar,
  origemSegura,
  proximoLancamento,
} from "@/lib/retorno-do-lancamento";
import type { ResultadoDeCriacao } from "@/components/movimentacoes/SeletorDeCategoria";
import {
  guardarCatalogo,
  lerCatalogo,
  decidirAbertura,
  type CatalogoDeLancamento,
} from "@/lib/offline-cache";
import {
  classificarFalhaDeAuth,
  lerSessaoLembrada,
} from "@/lib/offline-session";

interface Conexao {
  id: string;
  full_name: string;
  avatar_url?: string;
}

const COPIA = {
  income: {
    titulo: "Nova Receita",
    descricao:
      // "pontual" SAIU do vocabulario da tela (HMO-254): o seletor nao tem mais
      // essa palavra, e uma descricao que a usa manda a pessoa procurar por uma
      // opcao que nao existe. Hoje quem decide e a checkbox "Fixa".
      "Dinheiro que entrou: salário, venda, rendimento, reembolso. Marque \"Fixa\" se ela se repete todo mês.",
    salvar: "Salvar receita",
    salvo: "Receita lançada.",
    atualizado: "Receita atualizada.",
    regraCriada: "Receita fixa criada. Ela aparece em Contas Previstas.",
    erroDaRegra: "Erro ao criar a receita fixa",
    previsaoCriada:
      "Receita prevista. Confirme o recebimento em Contas Previstas.",
    erroDaPrevisao: "Erro ao criar a receita prevista",
  },
  expense: {
    titulo: "Nova Despesa",
    descricao:
      // Ver o comentario gemeo na receita: o seletor pergunta ONDE (conta ou
      // cartao), e "Fixa" / "Parcelar" sao as checkboxes.
      "Dinheiro que saiu. Escolha se foi da conta ou no cartão, e marque \"Fixa\" ou \"Parcelar\" se for o caso.",
    salvar: "Salvar despesa",
    salvo: "Despesa lançada.",
    atualizado: "Despesa atualizada.",
    regraCriada: "Despesa fixa criada. Ela aparece em Contas Previstas.",
    erroDaRegra: "Erro ao criar a despesa fixa",
    previsaoCriada:
      "Despesa prevista. Confirme o pagamento em Contas Previstas.",
    erroDaPrevisao: "Erro ao criar a despesa prevista",
  },
} as const;

export function FormularioDeLancamento({ tipo }: { tipo: TipoLancamento }) {
  const router = useRouter();
  const parametros = useSearchParams();
  /** `?id=` chega do botao de editar da lista de lancamentos. */
  const idParaEditar = parametros.get("id");
  /**
   * `?cartao=` chega de "Lancar gasto neste cartao", em
   * `/dashboard/cartoes/[id]` (HMO-210).
   *
   * O nome NAO e `id`: a tela de origem e uma rota `[id]`, onde o Next consome
   * a chave de mesmo nome ao montar `params`, e `?id=` ja significa "editar
   * este lancamento" aqui -- reusar a chave pediria para editar o lancamento
   * cujo id e o do cartao. A constante mora em `lib/fatura-do-cartao.ts` para o
   * link e o leitor nao poderem divergir.
   */
  const idDoCartaoFixado = parametros.get(PARAM_DO_CARTAO);
  /**
   * `?origem=` chega de quem abriu este modal (HMO-249), e e para onde o X, o
   * Cancelar e o Salvar voltam.
   *
   * Passa por `origemSegura` AQUI, uma vez, e nao em cada uso: `router.push`
   * com o que vier da URL e um redirecionamento aberto, e a peneira num ramo so
   * dos tres deixaria os outros dois abertos.
   */
  const origem = origemSegura(parametros.get(PARAM_DE_ORIGEM));
  /** `?conexao=` chega de "Lançar conta com <pessoa>", na tela da conexao (075). */
  const idDaConexao = parametros.get(PARAM_DA_CONEXAO);

  const [user, setUser] = useState<User | null>(null);
  const [serviceId, setServiceId] = useState("");
  const [categorias, setCategorias] = useState<CategoriaDeLancamento[]>([]);
  // HMO-216. Carregadas junto das categorias, na MESMA resposta: duas
  // requisicoes deixariam a tela com categoria escolhida e seletor de
  // subcategoria ainda vazio -- que se le como "nao tem", nao como "carregando".
  const [subcategorias, setSubcategorias] = useState<Subcategoria[]>([]);
  const [prefsDeCategoria, setPrefsDeCategoria] = useState<
    PreferenciaDeCategoria[]
  >([]);
  const [contas, setContas] = useState<ContaDeLancamento[]>([]);
  // So `id` e `name`: e o que o seletor de grupo mostra, e o que a resposta de
  // `/api/expense-groups` garante. Declarar o grupo inteiro aqui criaria uma
  // segunda verdade sobre a rota para divergir dela depois.
  const [grupos, setGrupos] = useState<{ id: string; name: string }[]>([]);
  const [conexoes, setConexoes] = useState<Conexao[]>([]);
  // DIVIDIR COM PESSOAS (091, RN026): a minha lista, as partes digitadas e,
  // na edicao, as que estao gravadas. `null` nas gravadas = "nao sei o que esta
  // gravado" (a leitura falhou ou a 091 ainda nao foi colada): o Salvar nao
  // mexe nelas.
  const [pessoas, setPessoas] = useState<PessoaDoFormulario[]>([]);
  const [partesDePessoas, setPartesDePessoas] = useState<ParteDaPessoa[]>([]);
  const [partesDePessoasGravadas, setPartesDePessoasGravadas] = useState<
    { id: string; pessoa_id: string; percentual: number | string | null }[] | null
  >(null);
  const [carregando, setCarregando] = useState(true);
  const [salvando, setSalvando] = useState(false);
  /** De quando sao os dados na tela, quando eles vieram do aparelho. */
  const [catalogoDe, setCatalogoDe] = useState<number | null>(null);
  const [valores, setValores] = useState<ValoresDeLancamento>(valoresIniciais);
  const [editando, setEditando] = useState(false);
  /**
   * AS PARTES DA DIVISAO COM PESSOA COMO ESTAO GRAVADAS, NA EDICAO (070)
   *
   * O Salvar grava so a diferenca entre elas e o formulario
   * (`mudancasDaDivisao`). `null` quer dizer "nao sei o que esta gravado": a
   * leitura falhou, e o Salvar deixa a divisao como esta em vez de adivinhar.
   */
  const [divisaoGravada, setDivisaoGravada] = useState<ParteGravada[] | null>(
    []
  );
  /**
   * A SERIE DA PARCELA QUE ESTA ABERTA PARA EDICAO (HMO-357)
   *
   * `null` em tudo que nao e parcela de cartao -- e e isso que mantem o
   * formulario de sempre sem nenhuma pergunta nova.
   *
   * Guarda a colocacao COMO ESTAVA ao abrir (`transaction_date` e
   * `invoice_month_override`), porque e a comparacao com ela que diz se a pessoa
   * MOVEU a parcela. Sem o retrato, "mudou de fatura?" so poderia ser respondido
   * por "o campo esta preenchido", que e verdade em toda compra no cartao e
   * abriria a pergunta do alcance em cada Salvar.
   */
  const [parcelaAberta, setParcelaAberta] = useState<{
    numero: number;
    total: number | null;
    dataGravada: string;
    faturaGravada: string;
    /** Como o campo de valor abriu: em reais, positivo, igual ao estado. */
    valorNaTela: string;
    descricaoGravada: string;
  } | null>(null);
  /**
   * AS PARCELAS DA COMPRA, PARA O DIALOGO MOSTRAR O TOTAL ANTES DO SALVAR
   * (HMO-361)
   *
   * Vem de `GET /api/financial-installments/serie/{id}`, a MESMA leitura que o
   * PATCH usa para decidir o que alterar. Remontar isso aqui pelo supabase-js
   * criaria uma segunda definicao de "quais parcelas esta alteracao alcanca" (o
   * `invoice_month` sai da view, a serie sai do `installment_parent_id`, os
   * meses pagos saem de `scheduled_transactions`), e a previa passaria a
   * prometer um total que a rota nao grava.
   *
   * `null` enquanto nao carregou e em tudo que nao e parcela. O dialogo
   * simplesmente nao mostra a linha do total nesse caso -- um numero chutado
   * ali seria pior do que numero nenhum.
   */
  const [serieDaParcela, setSerieDaParcela] = useState<{
    parcelas: ParcelaParaAlcance[];
    mesesDeFaturaPaga: string[];
  } | null>(null);
  /** O alcance pedido e ainda nao respondido, com o Salvar esperando. */
  const [perguntandoAlcance, setPerguntandoAlcance] = useState(false);
  /**
   * "Isso e o pagamento de <prevista>?" -- o lancamento novo ja gravado e as
   * contas previstas que ele parece pagar. Enquanto nao e `null`, o fim do
   * Salvar (`terminar`) espera a resposta. Ver components/vinculo/.
   */
  const [perguntaDoVinculo, setPerguntaDoVinculo] = useState<{
    transacaoId: string;
    previstas: PrevistaSugerida[];
  } | null>(null);
  /**
   * "Salvar e continuar" (HMO-249): o modal nao fecha depois de gravar.
   *
   * Nasce DESLIGADO, e isso e a decisao conservadora. Ligado por padrao, o
   * comportamento de sempre (salvar fecha a tela) mudaria para todo mundo sem
   * aviso, e quem lanca uma conta so ficaria olhando um formulario aberto sem
   * saber se gravou.
   */
  const [continuar, setContinuar] = useState(false);
  /**
   * Para quem foi esta despesa, quando ela e um pagamento a alguem da familia
   * (081). Fora de `valores` de proposito: nao e coluna do lancamento, e uma
   * linha a mais em `pagamentos_entre_pessoas` criada depois do insert.
   */
  const [pagoPara, setPagoPara] = useState("");
  // Decide se a checkbox de moeda aparece, e qual moeda um lancamento novo ganha.
  const { moeda: preferenciaDeMoeda, carregando: carregandoMoeda } =
    usePreferenciaDeMoeda();

  // A moeda oficial chega DEPOIS do primeiro render (ela vem de `fetch`), e
  // `valoresIniciais()` nao pode conhece-la -- aquele modulo nao importa nada, de
  // proposito. Sem este efeito, quem configurou dolar como moeda principal abre
  // um lancamento novo em REAIS e so descobre ao olhar o simbolo do campo de
  // valor.
  //
  // As tres guardas importam:
  //   - `carregandoMoeda` evita escrever a preferencia padrao (BRL) em cima de
  //     algo antes de saber a de verdade;
  //   - `editando` protege o lancamento que ja existe: a moeda dele veio do
  //     banco e a oficial nao pode sobrepo-la;
  //   - `contaId` vazio limita a correcao ao caso em que nao ha conta escolhida.
  //     Com conta escolhida quem manda e a moeda DELA, e o seletor de conta ja
  //     cuida disso.
  useEffect(() => {
    if (carregandoMoeda || editando) return;
    setValores((atual) =>
      atual.moedaSobreposta || atual.contaId
        ? atual
        : { ...atual, moeda: preferenciaDeMoeda.oficial }
    );
  }, [carregandoMoeda, editando, preferenciaDeMoeda.oficial]);

  // ---------------------------------------------------------------------------
  // A FATURA QUE O SELETOR ABRE MARCADA (HMO-281 / HMO-289 / HMO-456)
  // ---------------------------------------------------------------------------
  // O CARTAO ESCOLHIDO ENTRA NA CONTA, e e ele que traz o `closing_day`: a
  // fatura em aberto nao se descobre sem o ciclo do cartao. `cartaoFixado` nao
  // serve aqui -- ele so existe quando a pessoa entrou pela tela de um cartao, e
  // o caso comum e ela escolher no seletor.
  //
  // `find` por `contaId` e nao `cartaoDaTela`: aquele exige `credit_card` para
  // travar a tela, e aqui a conta escolhida pode ser conta corrente -- nesse
  // caso `closing_day` vem `undefined` e `faturaAbertaDoCartao` devolve `null`,
  // que e a resposta certa (o bloco da fatura nem esta na tela).
  const contaEscolhida = useMemo(
    () => contas.find((c) => c.id === valores.contaId) ?? null,
    [contas, valores.contaId]
  );

  // A fatura EM ABERTO daquele cartao, ou `null` enquanto nao houver cartao (ou
  // nao houver fechamento cadastrado). Vai para a tela MARCAR a opcao -- ver
  // `mesDaFaturaEmAberto` em CamposDeLancamento.
  const faturaEmAberto = useMemo(
    () => faturaAbertaDoCartao(valores.data, contaEscolhida?.closing_day),
    [valores.data, contaEscolhida]
  );

  // `useMemo` e NAO uma chamada solta no corpo: a funcao le o relogio quando nao
  // ha fatura em aberto nem periodo na origem, e recalcular a cada render daria
  // um padrao que muda debaixo do dedo da pessoa a meia-noite -- e, antes disso,
  // uma dependencia instavel no efeito abaixo, que passaria a rodar em todo
  // render.
  const faturaPadrao = useMemo(
    () =>
      faturaPadraoDoLancamento({
        origem,
        dataDaCompra: valores.data,
        closingDay: contaEscolhida?.closing_day,
      }),
    [origem, valores.data, contaEscolhida]
  );

  // O PADRAO E ESCRITO NO ESTADO, E NAO SO EXIBIDO
  //
  // `valoresIniciais()` nao pode conhecer este valor (aquele modulo nao importa
  // nada, e o padrao depende da tela de origem) -- a mesma situacao da moeda
  // oficial logo acima. Se o padrao vivesse so no `<select>` como valor
  // exibido, `gravarTransacao` leria `mesDaFatura: ""` e gravaria override NULO:
  // a tela mostraria "novembro de 2026" e a compra cairia na fatura de outubro.
  //
  // AS TRES GUARDAS:
  //   - `natureza !== "card"`: fora da compra no cartao nao ha o que preencher, e
  //     `validarLancamento` RECUSA um mes preenchido ali -- por isso o efeito
  //     APAGA a sugestao quando a natureza sai da compra (`mesDaFaturaSugerido`);
  //   - `editando`: o que esta gravado manda. Sem esta guarda, abrir para editar
  //     uma compra SEM override escreveria o padrao no estado, e o Salvar -- sem
  //     a pessoa tocar em nada -- moveria a compra de fatura;
  //   - `faturaTocada`: a escolha da pessoa manda sobre a sugestao, sempre.
  //
  // A TERCEIRA GUARDA ERA `mesDaFatura === ""` ATE A HMO-456, e a troca e o que
  // faz a sugestao CHEGAR. O seletor aparece junto com a natureza, antes de
  // haver cartao escolhido: o padrao de entao (o mes do calendario) ja estava
  // escrito no estado quando o `closing_day` finalmente chegou, e "so preenche o
  // vazio" deixava a sugestao velha na tela -- a fatura em aberto apareceria
  // somente para quem trocasse de cartao com o campo em branco, que nao e
  // ninguem. O mesmo valia para quem muda a DATA da compra depois.
  //
  // E por isso a guarda nova e um ESTADO proprio, e nao `mesDaFatura !== ""`:
  // sem ele, "a pessoa escolheu novembro" e "a sugestao anterior escreveu
  // novembro" sao indistinguiveis, e o efeito reescreveria a escolha dela a cada
  // troca de cartao ou de data.
  const [faturaTocada, setFaturaTocada] = useState(false);

  useEffect(() => {
    if (editando || faturaTocada) return;
    // Fora da compra a sugestao SAI do estado -- ver `mesDaFaturaSugerido`. Sem
    // isto, marcar "Fixa" no cartao levava o mes sugerido para `card_fixed` e o
    // Salvar era recusado sempre.
    setValores((atual) => {
      const sugerido = mesDaFaturaSugerido(atual.natureza, faturaPadrao);
      return atual.mesDaFatura !== sugerido
        ? { ...atual, mesDaFatura: sugerido }
        : atual;
    });
  }, [editando, faturaTocada, faturaPadrao, valores.natureza]);

  // ---------------------------------------------------------------------------
  // O CARTAO QUE A TELA ANTERIOR JA ESCOLHEU (HMO-210)
  // ---------------------------------------------------------------------------
  // Derivado, e nao estado: um `useState` aqui precisaria de um efeito para se
  // sincronizar com a lista de contas que chega depois, e o quadro entre os dois
  // mostraria o seletor livre de um formulario que e para estar travado.
  //
  // `cartaoDaTela` tambem CONFERE: id que nao e cartao de credito, ou que nao
  // esta na lista da pessoa, nao trava nada -- o formulario abre normal. Travar
  // num cartao que o seletor nao lista deixaria a tela pedindo um campo
  // obrigatorio que ela mesma esconde, e a pessoa sem como sair.
  //
  // Editando nunca trava: o cartao daquele lancamento veio do banco, e a
  // natureza nao se troca em edicao (`camposDoTipo`).
  // `useMemo` para a referencia nao mudar a cada render: ela e dependencia do
  // efeito abaixo, e `find()` devolve um objeto novo toda vez.
  const cartaoFixado = useMemo(
    () => (editando ? null : cartaoDaTela(contas, idDoCartaoFixado)),
    [editando, contas, idDoCartaoFixado]
  );

  // O valor inicial que o cartao fixado impoe. Idempotente de proposito: ele
  // devolve o estado intacto quando ja esta aplicado, senao cada render
  // reescreveria `moeda` em cima de uma troca explicita da pessoa
  // (`moedaSobreposta`) com o campo aberto na tela.
  //
  // `ehNaturezaNoCartao` E NAO `=== "card"` (HMO-254). Com a comparacao crua
  // este efeito DESFAZIA a checkbox "Fixa": marca-la produz `card_fixed`, a
  // condicao de idempotencia passava a ler `false`, e o `else` reescrevia
  // `natureza: "card"` no render seguinte. A checkbox voltava sozinha para
  // desmarcada -- e quem tentasse cadastrar a assinatura do cartao entrando pela
  // tela daquele cartao gravava a compra do mes, sem nada na tela explicando por
  // que o clique nao pegou. O cartao fixado trava o CARTAO, nao a frequencia.
  useEffect(() => {
    if (!cartaoFixado) return;
    setValores((atual) =>
      ehNaturezaNoCartao(atual.natureza) && atual.contaId === cartaoFixado.id
        ? atual
        : {
            ...atual,
            // `naturezaDoLugar` preserva o eixo "fixa" que ja esta no estado: um
            // `natureza: "card"` literal aqui e o mesmo defeito, so que uma
            // linha abaixo.
            natureza: naturezaDoLugar("cartao", ehNaturezaFixa(atual.natureza)),
            contaId: cartaoFixado.id,
            moeda: moedaSugerida({
              daConta: cartaoFixado.currency,
              oficial: preferenciaDeMoeda.oficial,
            }),
          }
    );
  }, [cartaoFixado, preferenciaDeMoeda.oficial]);

  const { online, enfileirar } = useOfflineQueue();
  const supabase = createClient();
  const copia = COPIA[tipo];

  const aoMudar = useCallback((mudanca: Partial<ValoresDeLancamento>) => {
    // QUEM TOCOU NA FATURA PASSA A MANDAR (HMO-456). O seletor de fatura e o
    // UNICO campo com uma sugestao que se recalcula depois do primeiro render
    // (ela depende do cartao e da data, que mudam), entao ele e o unico que
    // precisa saber se a pessoa ja respondeu. `in` e nao `!== undefined`: o
    // `onChange` do `<select>` manda a string vazia quando ela escolhe "pela
    // data da compra", e essa e uma resposta -- sem o `in`, a sugestao
    // sobrescreveria justamente quem pediu para nao ter override.
    if ("mesDaFatura" in mudanca) setFaturaTocada(true);
    setValores((atual) => ({ ...atual, ...mudanca }));
  }, []);

  /**
   * Repoe na tela o que o aparelho guardou da ultima vez que ela carregou com
   * rede. Existe como funcao propria porque ha DOIS caminhos sem rede, e so um
   * deles passa pelo catch.
   */
  const reporCatalogo = (catalogo: CatalogoDeLancamento) => {
    setServiceId(catalogo.serviceId);
    setCategorias(catalogo.categorias as CategoriaDeLancamento[]);
    setContas(catalogo.contas);
    setCatalogoDe(catalogo.guardadoEm);
    toast.message("Sem conexão: dá para lançar, envio quando a rede voltar.");
  };

  const avisarAparelhoVazio = () => {
    toast.error(
      "Sem conexão e sem dados no aparelho. Abra esta tela uma vez com internet."
    );
  };

  useEffect(() => {
    carregar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const carregar = async () => {
    try {
      const { data: dadosDeAuth, error: erroDeAuth } =
        await supabase.auth.getUser();

      if (!dadosDeAuth?.user) {
        // `getUser()` vai na rede, e quando a rede falha o supabase-js NAO
        // lanca: ele devolve `user: null` com o erro ao lado. Um
        // `if (!user) return` aqui sairia ANTES do caminho que sabe repor o
        // catalogo, e a tela terminaria sem categoria, sem conta e sem
        // `serviceId` -- sem nada disso aparecer como erro.
        const abertura = decidirAbertura({
          usuarioConfirmado: null,
          origemDaFalha: classificarFalhaDeAuth(erroDeAuth),
          sessaoLembrada: lerSessaoLembrada(window.localStorage),
          catalogo: lerCatalogo(window.localStorage),
        });

        // O servidor respondeu que a sessao nao vale: quem manda para /login e
        // o layout do dashboard. Nao ha o que repor.
        if (abertura.decisao === "desistir") return;

        if (abertura.usuario) {
          setUser({
            id: abertura.usuario.id,
            email: abertura.usuario.email ?? undefined,
          } as User);
        }

        if (abertura.catalogo) reporCatalogo(abertura.catalogo);
        else avisarAparelhoVazio();

        return;
      }

      const usuario = dadosDeAuth.user;
      setUser(usuario);

      const { data: servico } = await supabase
        .from("financial_services")
        .select("id")
        .eq("name", "personal_finance")
        .single();

      // Guardados em variavel, e nao lidos do estado depois: `setCategorias` so
      // vale no proximo render, e o catalogo e gravado ainda dentro desta
      // funcao -- lendo do estado ele salvaria a lista do carregamento
      // ANTERIOR, e na primeira visita salvaria vazio.
      let categoriasCarregadas: CategoriaDeLancamento[] = [];
      let contasCarregadas: ContaDeLancamento[] = [];

      if (servico) {
        setServiceId(servico.id);

        // ATE A HMO-216 ISTO ERA UM SELECT DIRETO EM `transaction_categories`.
        //
        // Virou rota por uma razao que o select nao tem como atender: o nome
        // que a pessoa VE pode ser o apelido dela (`transaction_category_prefs`),
        // e aplicar isso aqui exigiria uma segunda consulta e uma copia da
        // regra de merge -- a mesma regra que as outras cinco telas que leem
        // esta rota ja recebem pronta. A rota devolve categoria, subcategoria e
        // preferencia numa resposta so, para que o seletor nunca desenhe o nome
        // do catalogo e corrija depois.
        const respostaDeCategorias = await fetch(
          "/api/personal-finance/categories"
        );
        if (respostaDeCategorias.ok) {
          const dados = await respostaDeCategorias.json();
          categoriasCarregadas = (dados.categories ||
            []) as CategoriaDeLancamento[];
          setCategorias(categoriasCarregadas);
          setSubcategorias(dados.subcategories || []);
          setPrefsDeCategoria(dados.prefs || []);
        }
      }

      // `?conjuntas=1`: as contas conjuntas da casa que sao de outro membro
      // tambem aparecem, para lancar nelas (078).
      const respostaDeContas = await fetch("/api/financial-accounts?conjuntas=1");
      const dadosDeContas = await respostaDeContas.json();
      if (respostaDeContas.ok) {
        contasCarregadas = dadosDeContas.accounts || [];
        setContas(contasCarregadas);
      }

      // Grupo e conexao so servem para despesa. Buscar as duas na tela de
      // receita gastaria duas requisicoes para alimentar um bloco que
      // `camposDoTipo` nao mostra.
      if (tipo === "expense") {
        const respostaDeGrupos = await fetch("/api/expense-groups");
        const dadosDeGrupos = await respostaDeGrupos.json();
        if (respostaDeGrupos.ok) setGrupos(dadosDeGrupos.groups || []);

        // As pessoas da minha lista (091). Sem a migration a rota responde
        // 503, e o bloco "Dividir com pessoas" so mostra o convite a cadastrar.
        const respostaDePessoas = await fetch("/api/pessoas").catch(() => null);
        if (respostaDePessoas?.ok) {
          const dadosDePessoas = await respostaDePessoas.json();
          setPessoas(
            ((dadosDePessoas.pessoas || []) as { id: string; nome: string; ativa: boolean }[])
              .filter((p) => p.ativa)
              .map((p) => ({ id: p.id, nome: p.nome }))
          );
        }

        const respostaDeConexoes = await fetch(
          "/api/personal-finance/connections"
        );
        if (respostaDeConexoes.ok) {
          const dadosDeConexoes = await respostaDeConexoes.json();
          const lista: Conexao[] = dadosDeConexoes.connections || [];
          setConexoes(lista);
          // "Lancar conta com <pessoa>", da tela da conexao (075): a divisao
          // ja abre com ela, em 50%. So na criacao, e so se ela e conexao
          // aceita -- um id qualquer na URL nao entra no rateio.
          if (
            idDaConexao &&
            !idParaEditar &&
            lista.some((c) => c.id === idDaConexao)
          ) {
            setValores((atuais) =>
              atuais.rateios.length > 0
                ? atuais
                : {
                    ...atuais,
                    compartilhado: true,
                    rateios: [{ participanteId: idDaConexao, percentual: 50 }],
                  }
            );
          }
        }
      }

      if (idParaEditar) await carregarParaEdicao(idParaEditar, contasCarregadas);

      // Renova o catalogo que vai sustentar o formulario na proxima vez que
      // faltar rede. Fica no fim de proposito: salvar antes gravaria um
      // catalogo pela metade se alguma chamada acima falhasse, e meio catalogo
      // e pior que nenhum -- o formulario abriria com meia lista de categorias,
      // sem nada indicando o que falta.
      if (servico?.id && categoriasCarregadas.length > 0) {
        guardarCatalogo(window.localStorage, {
          serviceId: servico.id,
          categorias: categoriasCarregadas.map((c) => ({
            id: c.id,
            name: c.name,
            is_expense: c.is_expense,
          })),
          contas: contasCarregadas.map((c) => ({
            id: c.id,
            name: c.name,
            // `ContaEmCache.account_type` e obrigatorio. String vazia aqui
            // significa "nao e cartao", que e a leitura certa: quem decide a
            // fatura e a comparacao com "credit_card".
            account_type: c.account_type ?? "",
            // A moeda da conta vai para o cache tambem: offline o formulario
            // ainda precisa sugerir a moeda certa, e sem ela toda conta em dolar
            // voltaria a sugerir real assim que a pessoa perdesse o sinal.
            currency: c.currency ?? "",
            // E o FECHAMENTO, pela mesma razao (HMO-456): sem ele o formulario
            // offline volta a sugerir o mes do calendario, que num cartao que
            // fecha dia 5 e uma fatura ja fechada -- e o lancamento vai para a
            // fila com o override apontando para ela. `?? null` e nao `?? 0`:
            // zero nao e um dia de fechamento, e `faturaAbertaDoCartao` precisa
            // distinguir "nao tem" de um numero.
            closing_day: c.closing_day ?? null,
          })),
          guardadoEm: Date.now(),
        });
        setCatalogoDe(null);
      }
    } catch (erro) {
      console.error("Erro ao carregar o formulário:", erro);
      const catalogo = lerCatalogo(window.localStorage);
      if (catalogo) reporCatalogo(catalogo);
      else avisarAparelhoVazio();
    } finally {
      setCarregando(false);
    }
  };

  /**
   * As parcelas da compra a que esta linha pertence, pela rota que as conhece.
   *
   * Sem `toast` e sem `throw`: ver a chamada em `carregarParaEdicao`. O que se
   * perde quando isto falha e a linha do total no dialogo, nao a edicao.
   */
  const carregarSerieDaParcela = async (parcelaId: string) => {
    try {
      const resposta = await fetch(
        `/api/financial-installments/serie/${parcelaId}`
      );
      if (!resposta.ok) return;
      const dados = await resposta.json();
      if (!Array.isArray(dados?.parcelas)) return;
      setSerieDaParcela({
        parcelas: dados.parcelas as ParcelaParaAlcance[],
        mesesDeFaturaPaga: Array.isArray(dados.meses_de_fatura_paga)
          ? (dados.meses_de_fatura_paga as string[])
          : [],
      });
    } catch (erro) {
      console.error("Não foi possível ler as parcelas desta compra:", erro);
    }
  };

  /** Traz do banco o lancamento que o `?id=` aponta. */
  const carregarParaEdicao = async (
    id: string,
    contasCarregadas: ContaDeLancamento[]
  ) => {
    const { data: linha, error } = await supabase
      .from("financial_transactions")
      .select("*")
      .eq("id", id)
      .single();

    if (error || !linha) {
      // Sem este aviso a tela abriria em branco com cara de "novo
      // lancamento", e o Salvar criaria uma SEGUNDA linha em vez de editar a
      // que a pessoa clicou.
      toast.error("Não encontrei esse lançamento para editar.");
      return;
    }

    const contaDaLinha = contasCarregadas.find(
      (c) => c.id === linha.account_id
    );

    setEditando(true);
    // A SERIE, SE ESTA LINHA FOR UMA PARCELA (HMO-357)
    //
    // `installment_number` e a marca: ela e NULL em toda compra avulsa e vem
    // NOT NULL junto com `installment_total` por CHECK (035) -- nao existe "e
    // parcela mas nao se sabe de quantas". O retrato da colocacao e tirado aqui
    // porque e o unico momento em que o que esta GRAVADO ainda esta na mao: um
    // render depois, `valores` ja e o que a pessoa esta digitando.
    setParcelaAberta(
      linha.installment_number
        ? {
            numero: Number(linha.installment_number),
            total: linha.installment_total
              ? Number(linha.installment_total)
              : null,
            dataGravada: String(linha.transaction_date ?? ""),
            faturaGravada: linha.invoice_month_override
              ? String(linha.invoice_month_override).slice(0, 7)
              : "",
            // As MESMAS expressoes que preenchem `valores` abaixo, de proposito:
            // o aviso compara o campo com o que ele tinha ao abrir, e uma
            // formatacao diferente aqui faria "o valor mudou" ser verdade em
            // todo Salvar.
            valorNaTela: Math.abs(Number(linha.amount)).toString(),
            descricaoGravada: linha.description ?? "",
          }
        : null
    );
    // A SERIE INTEIRA, PARA O TOTAL DA PREVIA (HMO-361)
    //
    // Nao e `await`: o formulario abre com o que ja esta na mao, e esta leitura
    // so e necessaria quando a pessoa mexer no valor e o dialogo abrir. Travar
    // a abertura numa segunda ida ao servidor atrasaria todo clique em "editar"
    // de uma parcela por um numero que a maioria dos cliques nao vai usar.
    //
    // Falha em silencio de proposito: a previa do total desaparece (o dialogo
    // nao mostra a linha quando nao ha numero), e o resto da edicao continua
    // funcionando -- quem grava e a rota, que faz a propria leitura. Um toast de
    // erro aqui acusaria uma falha de algo que a pessoa nao pediu.
    if (linha.installment_number) {
      void carregarSerieDaParcela(id);
    }
    // A DIVISAO COM PESSOA VOLTA PARA O FORMULARIO (070)
    //
    // Antes ela nao voltava: a tela abria com "Dividir" marcado e a lista
    // vazia, e o Salvar apagava as partes -- toda edicao desfazia a divisao,
    // sem aviso. Desde a 070 a parte carrega as contas dos dois lados, e apagar
    // a parte de quem ja pagou e recusado.
    const { data: partes, error: erroDasPartes } = await supabase
      .from("expense_splits")
      .select("id, participant_id, percentage")
      .eq("transaction_id", id);
    if (erroDasPartes) {
      console.error("Erro ao ler a divisão do lançamento:", erroDasPartes);
      toast.error(
        "Não consegui ler a divisão deste lançamento. Ela fica como está ao salvar."
      );
    }
    const partesGravadas: ParteGravada[] | null = erroDasPartes
      ? null
      : partes ?? [];
    setDivisaoGravada(partesGravadas);

    // As partes das pessoas (091) voltam para o formulario, pelo mesmo motivo:
    // sem elas, salvar a edicao apagaria a divisao.
    const { data: partesDePessoasLidas, error: erroDasPessoas } = await supabase
      .from("pessoa_lancamentos")
      .select("id, pessoa_id, percentual")
      .eq("transaction_id", id)
      .eq("tipo", "eu_paguei");
    if (erroDasPessoas) {
      setPartesDePessoasGravadas(null);
      setPartesDePessoas([]);
    } else {
      const lidas = (partesDePessoasLidas ?? []).filter((p) => p.percentual != null);
      setPartesDePessoasGravadas(lidas);
      setPartesDePessoas(
        lidas.map((p) => ({ pessoaId: p.pessoa_id, percentual: Number(p.percentual) }))
      );
    }
    setValores({
      ...valoresIniciais(),
      descricao: linha.description ?? "",
      valor: Math.abs(Number(linha.amount)).toString(),
      categoriaId: linha.category_id ?? "",
      // A subcategoria gravada volta para o campo (HMO-216). Sem esta linha,
      // EDITAR qualquer lancamento o salvaria com `subcategory_id` nulo: a tela
      // abriria com o seletor em branco e o PATCH levaria o branco de volta --
      // perda de dado em cada edicao, sem erro nenhum.
      subcategoriaId: linha.subcategory_id ?? "",
      contaId: linha.account_id ?? "",
      data: linha.transaction_date ?? valoresIniciais().data,
      // A DATA PREVISTA GRAVADA VOLTA PARA O CAMPO (HMO-188)
      //
      // `expected_date` e NULL na maioria das linhas, e nesse caso o campo abre
      // igual a data real -- que e o que `datasDaTransacao` volta a gravar como
      // NULL. Abrir vazio faria o Salvar de uma edicao qualquer parecer estar
      // perdendo informacao; abrir com a data de HOJE gravaria uma previsao que
      // ninguem declarou num lancamento de tres meses atras.
      dataPrevista:
        linha.expected_date ??
        linha.transaction_date ??
        valoresIniciais().dataPrevista,
      // Editar SEMPRE abre confirmado: o que esta gravado em
      // `financial_transactions` e dinheiro que ja andou e que ja esta no saldo
      // da conta. `camposDoTipo` esconde a checkbox na edicao, e
      // `destinoDoLancamento` nunca manda uma edicao para a previsao -- este
      // valor e o terceiro cinto, e o que impede a checkbox de aparecer
      // desmarcada se algum dia ela voltar a ser exibida ali.
      confirmado: true,
      // O FLAG GRAVADO VOLTA PARA A CHECKBOX (HMO-452), E SEM ISTO A EDICAO
      // RELIGA A LINHA NOS TOTAIS
      //
      // `valoresIniciais()` acima da `somaNosTotais: true` -- o default da
      // coluna e o caso comum. Sem esta linha, EDITAR o ajuste que a pessoa
      // tirou dos totais (para corrigir a descricao, a conta, qualquer coisa) o
      // devolveria aos relatorios: o Salvar leva `include_in_total: true` de
      // volta, o toast diz sucesso, o selo some da lista e o total de receitas
      // sobe de novo. Exatamente o modo de falha do `subcategoriaId` trinta
      // linhas acima -- perda de dado em cada edicao, sem erro nenhum --, e
      // aqui ele mexe num TOTAL.
      //
      // `!== false` E NAO `Boolean(...)`: a coluna e anulavel e a linha pode
      // chegar sem a chave (o cache offline nao a guarda, e a 060 deixa NULL nas
      // linhas antigas). NULL e ausente querem dizer "soma" -- a polaridade
      // POSITIVA da coluna existe para que o desconhecido seja o caso comum
      // (`coluna-booleana-anulavel-not-is-false`). Um `Boolean(undefined)` daria
      // `false` e abriria TODA linha antiga com a checkbox marcada, prometendo
      // tirar dos totais o que ja soma.
      somaNosTotais: linha.include_in_total !== false,
      // As duas da 083. Linha sem a chave (cache offline, banco sem a 083)
      // abre sem tag e contando no orcamento -- o default da coluna.
      tags: textoDasTags(linha.tags),
      ignorarNosOrcamentos: linha.ignorar_em_orcamentos === true,
      notas: linha.notes ?? "",
      // Editar nunca cai em "fixa": o que esta gravado e um lancamento, nao uma
      // regra. A regra se edita em Contas Previstas. Aqui so distinguimos se o
      // lancamento saiu de um cartao.
      //
      // O `tipo === "expense"` e o que mantem o seletor coerente: "card" nao
      // esta em `naturezasDoTipo("income")`, e uma receita apontada para um
      // cartao (estorno lancado como entrada, por exemplo) abriria o seletor com
      // um valor que nao e nenhuma das opcoes -- o radix mostra o gatilho VAZIO,
      // como se a tela nao tivesse carregado.
      natureza:
        tipo === "expense" && contaDaLinha?.account_type === "credit_card"
          ? "card"
          : "one_off",
      // A FATURA ESCOLHIDA VOLTA PARA O CAMPO, E O NULO VOLTA COMO VAZIO
      //
      // `invoice_month_override` e NULL na maioria das linhas, e vazio aqui e a
      // leitura certa: quer dizer "esta compra cai pela DATA", que e a primeira
      // opcao do seletor. Preencher com o mes corrente -- ou com `invoice_month`,
      // que vem do COALESCE da 041 e por isso NUNCA e nulo -- faria a tela
      // afirmar uma escolha que ninguem fez, e o Salvar de uma edicao qualquer
      // gravaria um override novo numa compra que nao tinha nenhum, movendo-a de
      // fatura sem ninguem pedir.
      //
      // `slice(0, 7)` porque a coluna e `date` e volta 'AAAA-MM-01'; o seletor
      // fala 'AAAA-MM'.
      mesDaFatura: linha.invoice_month_override
        ? String(linha.invoice_month_override).slice(0, 7)
        : "",
      compartilhado: Boolean(linha.is_shared),
      grupoId: linha.group_id ?? "",
      rateios: (partesGravadas ?? []).map((parte) => ({
        participanteId: parte.participant_id,
        percentual: Number(parte.percentage),
      })),
      // A moeda GRAVADA ganha da moeda atual da conta -- e por isso
      // `doLancamento` vem primeiro. Ler a da conta aqui faria a edicao de uma
      // conta que trocou de moeda reabrir todo lancamento antigo dela na moeda
      // NOVA, e o Salvar (sem mexer em nada) converteria o historico na razao de
      // 1 para 1.
      moeda: moedaSugerida({
        doLancamento: linha.currency,
        daConta: contaDaLinha?.currency,
      }),
      // A checkbox aparece MARCADA quando o lancamento esta numa moeda diferente
      // da que a conta dele sugere. E o unico jeito de a tela nao esconder a
      // informacao: desmarcada, o seletor fica invisivel e a pessoa edita um
      // lancamento em dolar sem nada na tela dizendo que ele e em dolar.
      moedaSobreposta:
        moedaSugerida({ doLancamento: linha.currency }) !==
        moedaSugerida({ daConta: contaDaLinha?.currency }),
      // A COTACAO GRAVADA VOLTA PARA O CAMPO (HMO-182)
      //
      // Sem esta linha o campo abriria vazio numa edicao, `validarLancamento`
      // recusaria o Salvar de um lancamento em dolar que esta correto no banco,
      // e a unica saida da pessoa seria digitar de novo uma cotacao que ela nao
      // tem mais como saber -- a do dia da compra, nao a de hoje.
      //
      // E ela volta como o numero gravado, sem reconsultar a PTAX. Rebuscar aqui
      // reescreveria a cotacao do passado a cada edicao, que e precisamente o que
      // a issue existe para impedir: "usar o cambio de hoje faria o valor do
      // passado mudar sozinho".
      //
      // BRL fica com o campo vazio: `taxaParaGravar` devolve 1 para BRL sem ler
      // este campo, e mostrar "1" num lancamento em reais sugeriria que existe
      // ali uma decisao a tomar.
      cotacao:
        linha.currency && linha.currency !== "BRL" && linha.exchange_rate
          ? String(linha.exchange_rate)
          : "",
    });
  };

  /**
   * Lancamento fixo vira uma regra em `recurring_rules`, nao um lancamento. A
   * rota ja materializa a agenda, entao a conta aparece em Contas Previstas no
   * mesmo instante -- e la que ela e dada como paga/recebida mes a mes.
   *
   * Serve as DUAS telas desde a HMO-170: salario e o caso que motivou a issue.
   * O corpo do pedido sai de `regraDeRecorrencia`, que e quem garante o valor
   * positivo e o `transaction_type` vindo do tipo da tela -- um literal
   * "expense" aqui faria o salario nascer como gasto.
   */
  const criarRegraFixa = async () => {
    const resposta = await fetch("/api/recurring-rules", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // A parte de cada conexao vai junto (075): sem ela a despesa fixa
      // dividida com a Lais virava uma conta so de quem lancou.
      body: JSON.stringify({
        ...regraDeRecorrencia(tipo, valores),
        // Receita nao se divide: o estado do formulario e um objeto so, e uma
        // divisao marcada antes de trocar para receita sobreviveria.
        divisao: tipo === "expense" ? divisaoParaGravar(valores) : [],
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok) {
      toast.error(dados.error || copia.erroDaRegra);
      return false;
    }

    toast.success(copia.regraCriada);
    return true;
  };

  /**
   * O lancamento que ainda nao aconteceu vira uma conta PREVISTA (HMO-188).
   *
   * Vai para `scheduled_transactions` e nao para `financial_transactions`, e a
   * razao nao e organizacao: toda linha de `financial_transactions` mexe no
   * saldo da conta no instante do INSERT (`update_account_balance_trigger`) e
   * entra no realizado de `monthly_cash_flow`, `budget_consumption`,
   * `net_worth` e nos relatorios do 008. Um lancamento nao confirmado gravado
   * ali sairia gastando dinheiro que nao saiu, e cada uma dessas views teria de
   * aprender a ignora-lo -- a esquecida viraria um numero errado e plausivel.
   *
   * O corpo sai de `contaPrevista`, que e quem garante o valor POSITIVO (CHECK
   * da 005) e o `transaction_type` vindo do tipo da tela. Esse segundo e a razao
   * pela qual a migration 027 existe: sem ele a rota de baixa cai no
   * `?? "expense"` e confirmar o recebimento de R$ 7.000 grava -7000.
   */
  const criarContaPrevista = async () => {
    const resposta = await fetch("/api/scheduled-transactions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...contaPrevista(tipo, valores),
        // Receita nao se divide: o estado do formulario e um objeto so, e uma
        // divisao marcada antes de trocar para receita sobreviveria.
        divisao: tipo === "expense" ? divisaoParaGravar(valores) : [],
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok) {
      toast.error(dados.error || copia.erroDaPrevisao);
      return false;
    }

    toast.success(copia.previsaoCriada);
    return true;
  };

  /**
   * Cria a categoria que a pessoa digitou no seletor (HMO-216).
   *
   * As DUAS listas sao atualizadas aqui, e a segunda e a que importa: a rota
   * devolve junto a subcategoria "Outros" que o trigger da 036 acabou de criar.
   * Sem inseri-la em `subcategorias`, o seletor de subcategoria abriria vazio
   * exatamente na categoria que a pessoa acabou de criar -- o unico caso em que
   * ela tem certeza de que acabou de nascer com "Outros".
   *
   * Devolve `{ erro }` em vez de lancar, e sem `toast`: quem mostra a mensagem
   * e o campo de digitar, logo abaixo do nome recusado. Um toast no canto da
   * tela, sobre um campo que continua aberto com o texto errado dentro, e a
   * forma de a pessoa clicar "Criar" de novo.
   */
  const criarCategoria = async (nome: string): Promise<ResultadoDeCriacao> => {
    try {
      const resposta = await fetch("/api/personal-finance/categories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: nome, is_expense: tipo === "expense" }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok || !dados.category?.id) {
        return { erro: dados.error || "Não foi possível criar a categoria." };
      }

      setCategorias((atuais) => [...atuais, dados.category]);
      if (Array.isArray(dados.subcategories) && dados.subcategories.length > 0) {
        setSubcategorias((atuais) => [...atuais, ...dados.subcategories]);
      }
      return { id: dados.category.id as string };
    } catch {
      return { erro: "Sem conexão para criar a categoria agora." };
    }
  };

  const criarSubcategoria = async (
    categoriaId: string,
    nome: string
  ): Promise<ResultadoDeCriacao> => {
    try {
      const resposta = await fetch("/api/personal-finance/subcategories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ category_id: categoriaId, name: nome }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok || !dados.subcategory?.id) {
        return { erro: dados.error || "Não foi possível criar a subcategoria." };
      }

      setSubcategorias((atuais) => [...atuais, dados.subcategory]);
      return { id: dados.subcategory.id as string };
    } catch {
      return { erro: "Sem conexão para criar a subcategoria agora." };
    }
  };

  /**
   * A compra parcelada (HMO-211).
   *
   * O CORPO MANDA O QUE FOI DIGITADO, NAO O RESULTADO DA CONTA
   *
   * Antes isto mandava `total_amount: parseFloat(valorDaParcela) *
   * totalDeParcelas` -- a aritmetica do dinheiro feita no cliente, e o servidor
   * gravava qualquer total que chegasse. Agora vao as quatro respostas da tela
   * (valor, base, N, M) e e a rota que chama `serieDeParcelas`, a MESMA funcao
   * pura que o resumo na tela usa. Uma conta, um dono.
   *
   * `group_split_type` saiu do corpo: quem rateia e o trigger do banco, a partir
   * do `group_id` da linha de `financial_transactions` -- o mesmo motivo pelo
   * qual `gravarTransacao` nao cria `group_expense_splits` a mao.
   */
  const criarParcelas = async () => {
    const resposta = await fetch("/api/financial-installments", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        account_id: valores.contaId || null,
        category_id: valores.categoriaId,
        // A SUBCATEGORIA ESCOLHIDA VAI PARA A SERIE TODA (HMO-218)
        //
        // O seletor de subcategoria aparece no cartao como em qualquer despesa
        // -- `camposDoTipo` nao o esconde na natureza `card` --, entao a pessoa
        // ESCOLHE "Mercado > Feira" e clica em parcelar. Sem este campo no
        // corpo, `gravarTransacao` gravava a escolha e `criarParcelas` a
        // descartava: o mesmo formulario, com o mesmo campo preenchido, levava
        // a subcategoria ou nao dependendo de uma checkbox trinta linhas acima.
        subcategory_id: valores.subcategoriaId || null,
        description: valores.descricao,
        valor: valores.valor,
        base: valores.baseDoValorParcelado,
        // NUMERO, e nao o texto do campo: a rota declara os dois como `number`
        // e faz `Number(...)` neles. Mandar `""` daqui chegaria la como
        // `Number("")`, que e 0 -- um inteiro que passa por `Number.isInteger` e
        // so e recusado tres guardas depois, com a frase generica. A conversao
        // sai da mesma borda que `validarLancamento` usa.
        parcela_atual: parcelaDigitada(valores.parcelaAtual),
        total_parcelas: parcelaDigitada(valores.totalDeParcelas),
        // A data da COMPRA, que e a que `card_invoice_month()` usa para dizer em
        // que fatura a parcela cai. Nao ha campo de data proprio no bloco de
        // parcelamento: ver o comentario em `validarLancamento`.
        vencimento: valores.data,
        // A FATURA ESCOLHIDA, QUE NA SERIE VALE POR DEZ (HMO-289)
        //
        // Aqui ela nao e "o mes de uma linha": a rota a usa como a fatura ANCORA
        // de onde as parcelas 2..M sao contadas. Nao mandar o campo nao erraria
        // so a parcela 1 -- a serie inteira seria contada da fatura da data, com
        // a primeira numa fatura e as nove seguintes a partir de outra.
        //
        // Sempre presente no corpo (vazio vira `null` na rota): um campo que so
        // aparece as vezes e um campo que da para esquecer de mandar.
        mes_da_fatura: valores.mesDaFatura || null,
        group_id: valores.grupoId || null,
        divisao: divisaoParaGravar(valores),
        notes: valores.notas,
        // Moeda e cotacao vao pelo mesmo motivo de `gravarTransacao`: a 026 tem
        // `CHECK ((currency = 'BRL') = (exchange_rate = 1))`, e mandar uma sem a
        // outra faz o banco recusar a serie inteira com 23514.
        currency: valores.moeda,
        exchange_rate:
          taxaParaGravar(valores.moeda, cotacaoDigitada(valores.cotacao)) ?? 1,
      }),
    });

    const dados = await resposta.json();
    if (!resposta.ok) {
      toast.error(dados.error || "Erro ao criar parcelas");
      return false;
    }

    toast.success(dados.message || "Parcelas criadas.");
    return true;
  };

  /**
   * O erro que chegou foi a rede caindo, ou o servidor recusando?
   *
   * Vale para o caso em que `navigator.onLine` mentiu -- ele so e confiavel
   * quando diz que NAO ha rede. Erramos para o lado de guardar: um lancamento a
   * mais na fila custa uma requisicao, e um a menos custa um gasto que nunca
   * foi anotado.
   */
  const ehFalhaDeRede = (erro: unknown) => {
    const e = erro as { message?: string; code?: string; status?: number };
    if (e?.status === 0) return true;
    if (typeof e?.status === "number" && e.status >= 500) return true;
    // As tres mensagens sao dos tres motores de navegador para a MESMA falha:
    // so a do Safari ("Load failed") nao contem a palavra "fetch".
    return /failed to fetch|networkerror|load failed/i.test(e?.message ?? "");
  };

  /**
   * Manda o lancamento para a fila do aparelho. Devolve `false` quando ele NAO
   * pode esperar a rede -- parcelamento, divisao, despesa fixa e edicao
   * escrevem em varias tabelas, e uma fila que acerta metade erra dinheiro em
   * silencio. O motivo de cada recusa esta em `lib/offline-queue.ts`.
   */
  const guardarOffline = async (mensagemDeSucesso: string) => {
    const categoria = categorias.find((c) => c.id === valores.categoriaId);

    const resultado = await enfileirar({
      // Sem isto a fila grava pelo DEFAULT da coluna, e todo lancamento feito
      // offline numa conta em dolar entra como real na sincronizacao.
      moeda: valores.moeda,
      // E a cotacao junto com ela (026/HMO-182). Mandar a moeda sem a cotacao
      // monta `(USD, 1)` na sincronizacao -- o par que o CHECK proibe -- e o item
      // fica `falhou` na fila para sempre, porque nenhum reenvio pode inventar
      // uma cotacao que nao foi digitada. `avaliarLancamento` recusa esse caso
      // ANTES de enfileirar, e e isto que da a ele o que avaliar.
      cotacao: valores.cotacao,
      userId: user?.id ?? "",
      serviceId,
      categoryId: valores.categoriaId,
      accountId: valores.contaId || null,
      descricao: valores.descricao,
      valor: valores.valor,
      tipo,
      categoriaEhDespesa: categoria?.is_expense,
      data: valores.data,
      notas: valores.notas || null,
      parcelado: valores.parcelado,
      compartilhado: valores.compartilhado,
      grupoId: valores.grupoId || null,
      editando,
      // Sem isto a fila gravaria a previsao como TRANSACAO: o dinheiro sairia
      // do saldo hoje por algo que ainda nao aconteceu, e nada na tela diria
      // que o destino mudou -- o aviso seria "guardei no aparelho".
      // `avaliarLancamento` recusa `confirmado: false` com a razao.
      confirmado: valores.confirmado,
      // Vai nos DOIS tipos desde a HMO-170. A fila recusa `fixed` porque regra
      // nao e lancamento; enquanto isto era `tipo === "expense" ? ... :
      // undefined`, a receita fixa passava pela peneira como receita PONTUAL --
      // a fila gravaria uma entrada avulsa, e o salario seria contado de novo
      // quando a ocorrencia do mes fosse baixada. Dinheiro em dobro, sem erro.
      tipoDeDespesa: valores.natureza,
      // Sem isto o lancamento sem rede PERDE A FATURA EM SILENCIO: a fila aceita
      // compra no cartao, o item sincroniza, a linha e aceita, e a compra cai na
      // fatura da DATA. Nenhum erro, nenhum item `falhou`, nada na tela -- o
      // unico dos quatro escritores desta feature cujo defeito nao tem sintoma.
      // Ver `invoice_month_override` em lib/offline-queue.ts.
      mesDaFatura: valores.mesDaFatura,
    });

    if (resultado.estado === "recusado") {
      // Sem rede, este aviso e o fim da linha para este lancamento -- entao ele
      // precisa dizer o que fazer, nao so que deu errado.
      if (!online) toast.error(resultado.mensagem);
      return false;
    }

    toast.success(mensagemDeSucesso);
    return true;
  };

  /**
   * Leva para uma tela interna ja aprovada por `origemSegura`.
   *
   * O `as` existe porque `typedRoutes` tipa o argumento de `router.push` como
   * rota conhecida, e aqui o destino e uma string decidida em tempo de execucao.
   * E o UNICO lugar do arquivo que escapa da tipagem, e ele so recebe o que a
   * peneira aprovou -- por isso ela mora no topo do componente e nao aqui.
   */
  const irPara = (destino: string) => {
    router.push(destino as Parameters<typeof router.push>[0]);
  };

  /**
   * O fim de uma gravacao que deu certo (HMO-249).
   *
   * Dois caminhos, e `destinoDepoisDeSalvar` e quem escolhe:
   *
   *   fechar    volta para a tela de ORIGEM -- de onde a pessoa clicou em "Nova
   *             Despesa" --, com a query dela intacta (o `?de=&ate=` das telas
   *             de movimentacao e o periodo escolhido). Sem origem, cai na lista
   *             de lancamentos, que e o destino fixo que as tres telas usavam
   *             antes desta issue.
   *   continuar fica aqui, com o formulario pronto para a proxima conta.
   *
   * O ramo "continuar" NAO limpa so a tela: ele tambem zera `valor` e
   * `descricao` via `proximoLancamento`, e e isso que impede o segundo clique em
   * Salvar de gravar o mesmo gasto de novo. Ver o cabecalho daquela funcao.
   */
  const terminar = () => {
    const destino = destinoDepoisDeSalvar({
      origem,
      continuar: continuar && !editando,
    });

    if (destino === null) {
      setValores((atual) => proximoLancamento(atual, valoresIniciais()));
      setPartesDePessoas([]);
      return;
    }

    irPara(destino);
  };

  /** O X, o Esc, o clique fora e o Cancelar: sai sem gravar nada. */
  const fecharSemSalvar = () => {
    irPara(destinoDepoisDeSalvar({ origem, continuar: false })!);
  };

  // ---------------------------------------------------------------------------
  // MOVER UMA PARCELA MOVE A SERIE (HMO-357)
  // ---------------------------------------------------------------------------
  // "Quando movo uma parcela, as demais devem mover junto."
  //
  // O Salvar desta tela grava UMA linha (`gravarTransacao`). Numa parcela de
  // cartao isso movia a parcela 3 de 10 e deixava as outras nove onde estavam:
  // duas parcelas na mesma fatura, um mes vazio no fim, e as duas faturas
  // fechando num valor plausivel -- sem erro em lugar nenhum.
  //
  // Entao quando a linha aberta E uma parcela e a colocacao dela muda, o Salvar
  // para e PERGUNTA o alcance (o mesmo dialogo da exclusao, HMO-228). A serie
  // anda por `PATCH /api/financial-installments/serie/{id}`, que e quem sabe o
  // que e uma serie -- um laco de ids aqui ficaria aplicado pela metade quando a
  // conexao cai, e meia serie movida nao tem como ser descoberta depois.
  const destinoDoMovimento = parcelaAberta
    ? movimentoPedidoNaTela({
        dataGravada: parcelaAberta.dataGravada,
        faturaGravada: parcelaAberta.faturaGravada,
        dataNova: valores.data,
        faturaNova: valores.mesDaFatura,
      })
    : null;

  // ---------------------------------------------------------------------------
  // E O VALOR TAMBEM SEGUE O ALCANCE (HMO-361)
  // ---------------------------------------------------------------------------
  // A HMO-357 entregou o MOVIMENTO e deixou valor/descricao de fora: o dialogo
  // avisava que esses dois valiam so para a parcela clicada. Era a outra metade
  // do mesmo defeito -- quem corrige o valor de uma compra de 10x corrigia UMA
  // parcela e as outras nove ficavam com o valor antigo. O total da compra
  // passava a ser um numero que nao existe em lugar nenhum, e as nove faturas
  // seguintes continuavam fechando plausiveis.
  //
  // `valorNaTela` e `descricaoGravada` sao o retrato de como os campos ABRIRAM
  // (ver `parcelaAberta`). Comparar com eles e o que distingue "a pessoa mexeu
  // no valor" de "o campo tem valor", que e verdade em todo Salvar.
  const valorMudou = Boolean(
    parcelaAberta && valores.valor !== parcelaAberta.valorNaTela
  );
  const descricaoMudou = Boolean(
    parcelaAberta && valores.descricao !== parcelaAberta.descricaoGravada
  );

  /**
   * Este Salvar tem alguma coisa que a serie precisa responder?
   *
   * As tres juntas, porque o alcance e UMA pergunta: mover, mudar o valor e
   * mudar a descricao saem do mesmo Salvar e a pessoa responde uma vez.
   */
  const precisaDoAlcance = Boolean(
    parcelaAberta && (destinoDoMovimento || valorMudou || descricaoMudou)
  );

  /**
   * O TOTAL DA COMPRA ANTES E DEPOIS, POR ALCANCE E POR BASE (HMO-361)
   *
   * A tela TEM de mostrar o total recalculado antes do Salvar: em "a partir
   * daquela" as parcelas anteriores ficam com o valor velho, entao o total
   * DEIXA de ser `parcela x M` -- e sem este numero o resumo da compra afirma um
   * total que o banco nao tem.
   *
   * Calculado com as MESMAS funcoes puras que a rota chama, sobre os MESMOS
   * dados (`serieDaParcela` vem do GET da propria rota). Uma aritmetica de
   * previa escrita aqui divergiria da gravacao exatamente onde importa: a sobra
   * dos centavos em base "total" cai na ULTIMA parcela alcancada, e uma previa
   * que divida igual erra por um centavo sem nunca dar erro.
   *
   * `null` quando a conta nao fecha -- um total menor do que as parcelas
   * preservadas ja somam, por exemplo. E o mesmo caso que a rota recusa com 400,
   * e o dialogo esconde a linha em vez de imprimir um numero invalido.
   */
  const totalDaCompraNaTela =
    parcelaAberta && serieDaParcela && valorMudou
      ? {
          antes: totalDaCompra(serieDaParcela.parcelas),
          depois: (alcance: Alcance, base: BaseDoValorParcelado) => {
            // A ancora pelo ID, e nao pelo `installment_number`: a rota planeja
            // sobre a linha de `{id}`, e achar a ancora por outro criterio faria
            // a previa planejar sobre OUTRA parcela se dois numeros
            // coincidissem na serie (nada no banco impede). O id e o que os dois
            // lados tem em comum.
            const ancora = serieDaParcela.parcelas.find(
              (p) => p.id === idParaEditar
            );
            if (!ancora) return null;

            const plano = planejarAlteracaoDeParcelas(
              alcance,
              ancora,
              serieDaParcela.parcelas,
              serieDaParcela.mesesDeFaturaPaga
            );
            const novos = novosValoresDasParcelas({
              base,
              valorDigitado: Number.parseFloat(valores.valor),
              alcancadas: serieDaParcela.parcelas.filter((p) =>
                plano.ids.includes(p.id)
              ),
              preservadas: serieDaParcela.parcelas.filter((p) =>
                plano.preservadas.includes(p.id)
              ),
            });
            return novos ? novos.totalRecalculado : null;
          },
        }
      : undefined;

  /**
   * Aplica este Salvar na serie, no alcance escolhido, e depois grava esta linha.
   *
   * A ORDEM IMPORTA: a rota mede o deslocamento entre a fatura de ORIGEM da
   * ancora e a de destino. Gravar a linha primeiro apagaria a origem -- a rota
   * leria a parcela ja movida, acharia deslocamento zero e devolveria "a fatura
   * desta parcela não mudou" sobre o pedido que acabou de move-la.
   *
   * E ela nao grava nada quando a rota recusa: um 409 de fatura paga com a linha
   * ja gravada deixaria a ancora movida sozinha, que e exatamente o estado que
   * a HMO-357 removeu.
   *
   * QUEM GRAVA A ANCORA, E POR QUE ISSO NAO E DETALHE (HMO-361)
   * -----------------------------------------------------------
   * A rota alcanca a ancora SEMPRE (ela e o primeiro id do plano). Em base
   * "total" o digitado e repartido entre as alcancadas e a SOBRA DOS CENTAVOS
   * CAI NA ULTIMA -- entao a parte da ancora quase nunca e o numero que esta no
   * campo. Se o formulario tambem gravasse `amount` com o digitado, ele
   * sobrescreveria a parte que a rota acabou de calcular, e a compra deixaria de
   * fechar: R$ 100 em 3 parcelas (33,33 + 33,33 + 33,34) passaria a somar
   * R$ 166,67 com a ancora valendo 100.
   *
   * Entao a regra e uma so: **quando a rota leva o campo, o formulario nao o
   * grava.** `gravarTransacao` recebe isso explicitamente, e o resto da linha
   * (categoria, conta, notas, data) continua saindo daqui -- esses campos valem
   * so para a parcela clicada e a rota da serie nem os aceita.
   */
  const aplicarAlcanceEGravar = async (
    alcance: Alcance,
    base: BaseDoValorParcelado
  ) => {
    setSalvando(true);
    try {
      // Em `apenas_esta` a rota nao e chamada: uma parcela so, e o formulario ja
      // grava exatamente essa linha. Passar por la mudaria o rotulo "(N/M)" da
      // descricao sem ninguem pedir, e o resultado e o mesmo.
      const pelaSerie = alcance !== "apenas_esta";
      // O que a rota leva neste pedido. Sao os campos que valem para a SERIE;
      // cada um entra so se a pessoa mexeu nele -- a rota recusa um corpo sem
      // nada para atualizar, e mandar o valor intacto reescreveria as dez
      // parcelas com o numero que ja estava la (e, em base "total", repartiria
      // um total que ninguem digitou).
      const corpoDaSerie = {
        ...(destinoDoMovimento ?? {}),
        ...(valorMudou
          ? { amount: Number.parseFloat(valores.valor), base }
          : {}),
        ...(descricaoMudou ? { description: valores.descricao } : {}),
      };

      const serieLevaOValor = pelaSerie && valorMudou;
      const serieLevaADescricao = pelaSerie && descricaoMudou;

      if (pelaSerie && Object.keys(corpoDaSerie).length > 0) {
        const resposta = await fetch(
          `/api/financial-installments/serie/${idParaEditar}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            // O alcance e o destino vao no CORPO, e o destino e UM so: a rota
            // recusa data e fatura juntas porque sao dois lugares diferentes
            // para a mesma parcela.
            body: JSON.stringify({ alcance, ...corpoDaSerie }),
          }
        );
        const dados = await resposta.json().catch(() => ({}));

        if (!resposta.ok) {
          toast.error(
            dados.error || `A alteração foi recusada (HTTP ${resposta.status}).`
          );
          return;
        }

        if (dados.message) toast.success(dados.message);
      }

      await gravarTransacao({ serieLevaOValor, serieLevaADescricao });
      setPerguntandoAlcance(false);
      terminar();
    } catch (erro) {
      console.error("Erro ao alterar a série de parcelas:", erro);
      toast.error("Erro ao alterar as parcelas desta compra.");
    } finally {
      setSalvando(false);
    }
  };

  const enviar = async (evento: React.FormEvent) => {
    evento.preventDefault();

    if (!user) {
      toast.error("Faça login para lançar.");
      return;
    }

    const categoria = categorias.find((c) => c.id === valores.categoriaId);
    const validacao = validarLancamento(tipo, valores, {
      categoria,
      editando,
    });
    if (!validacao.ok) {
      toast.error(validacao.mensagem);
      return;
    }

    // DIVIDIR COM PESSOAS (091): so na despesa avulsa sem grupo, e as partes
    // das pessoas mais as das conexoes nao passam de 100%.
    if (partesDePessoas.length > 0 && divisaoComPessoasDisponivel) {
      const problema = problemaDasPartes(partesDePessoas);
      if (problema) {
        toast.error(problema);
        return;
      }
      const somaDasPessoas = partesDePessoas.reduce((s, p) => s + p.percentual, 0);
      const somaDasConexoes = valores.compartilhado ? percentualUsado : 0;
      if (somaDasPessoas + somaDasConexoes > 100.0001) {
        toast.error("As partes das pessoas e das conexões passam de 100% da despesa.");
        return;
      }
      if (!online) {
        toast.error("Dividir com pessoas precisa de internet. Tente de novo quando a rede voltar.");
        return;
      }
    }

    setSalvando(true);
    try {
      // Este ramo vem antes do resto de proposito. Offline, a primeira coisa que
      // o caminho normal faz e uma consulta auxiliar -- ou seja, ele falha longe
      // do insert, e o erro que chega nao tem relacao com o lancamento.
      if (!online && !editando) {
        const guardou = await guardarOffline(
          "Sem conexão. Guardei no aparelho e envio quando a rede voltar."
        );
        if (guardou) {
          terminar();
          return;
        }
      }

      // A ESCOLHA DO DESTINO SAI DE `lib/lancamento.ts` (HMO-188)
      //
      // Aqui havia tres `if` em cadeia, e a ordem entre eles E a regra: a
      // previsao tinha de entrar no meio da cadeia, e o lugar errado nao da
      // erro. Antes de `regra`, ela roubaria a despesa fixa e o aluguel de todo
      // mes viraria uma conta unica de outubro -- a pessoa descobriria em
      // novembro. Depois de `parcelas`, a checkbox desmarcada nao faria nada.
      //
      // `destinoDoLancamento` e uma funcao pura, e a ordem esta presa por teste.
      switch (destinoDoLancamento(tipo, valores, editando)) {
        case "regra":
          if (await criarRegraFixa()) terminar();
          return;
        case "parcelas":
          if (await criarParcelas()) terminar();
          return;
        case "previsao":
          if (await criarContaPrevista()) terminar();
          return;
        case "transacao":
          // A PERGUNTA DO ALCANCE VEM ANTES DA GRAVACAO (HMO-357 / HMO-361)
          //
          // E so aqui: alterar uma parcela e uma edicao de linha gravada, e os
          // outros tres destinos criam coisa nova (regra, serie, previsao), onde
          // nao ha serie existente para arrastar. A gravacao continua em
          // `aplicarAlcanceEGravar`, depois da resposta.
          //
          // `precisaDoAlcance` cobre as TRES coisas que a serie responde: mover
          // (HMO-357), o valor e a descricao (HMO-361). Perguntar so no
          // movimento era o que deixava a correcao de valor gravando uma linha
          // so.
          if (precisaDoAlcance) {
            setPerguntandoAlcance(true);
            return;
          }
          {
            const gravada = await gravarTransacao();
            // A PERGUNTA DO VINCULO, so no lancamento NOVO: a edicao nao cria
            // dinheiro, entao nao ha despesa nova para contar duas vezes. Se o
            // lancamento parece pagar uma conta prevista em aberto, o Salvar
            // espera a pessoa dizer sim ou nao -- nunca vincula sozinho.
            if (!editando) {
              const previstas = await buscarPrevistasCorrespondentes(gravada.id);
              if (previstas.length > 0) {
                setPerguntaDoVinculo({ transacaoId: gravada.id, previstas });
                return;
              }
            }
          }
          terminar();
          return;
      }
    } catch (erro) {
      console.error("Erro ao gravar lançamento:", erro);

      // A recusa do banco que tem explicacao (HMO-176): editar uma despesa de
      // grupo cuja parte alguem ja aprovou. Vem ANTES da fila offline de
      // proposito -- guardar no aparelho para reenviar depois so adiaria a
      // mesma recusa, e a pessoa levaria o erro duas vezes.
      const travada = avisoDeEdicaoTravada(erro) ?? avisoDaDivisaoPaga(erro);
      if (travada) {
        toast.error(travada);
        return;
      }

      // O segundo caminho da fila, e o mais traicoeiro: o navegador disse que
      // havia rede e nao havia. Sem este ramo o lancamento morreria aqui com um
      // erro generico, que e a situacao que a fila veio evitar.
      if (!editando && ehFalhaDeRede(erro)) {
        const guardou = await guardarOffline(
          "Sem conexão no meio do envio. Guardei no aparelho."
        );
        if (guardou) {
          terminar();
          return;
        }
      }

      toast.error("Erro ao gravar o lançamento.");
    } finally {
      setSalvando(false);
    }
  };

  /**
   * Grava esta linha.
   *
   * `serieLevaOValor` / `serieLevaADescricao` dizem que a rota da serie JA
   * gravou aquele campo em todas as parcelas alcancadas -- a ancora inclusa --,
   * e que portanto ele NAO deve ser gravado aqui (ver `aplicarAlcanceEGravar`
   * para o que acontece se for). Os dois nascem `false`, entao todo chamador que
   * nao passa nada grava a linha inteira, como sempre.
   */
  const gravarTransacao = async (
    serieJaGravou: {
      serieLevaOValor?: boolean;
      serieLevaADescricao?: boolean;
    } = {}
  ) => {
    const valor = valorGravado(tipo, Number.parseFloat(valores.valor));
    // A MESMA funcao que decide o que esta na tela decide o que vai no corpo --
    // ver `invoice_month_override` abaixo. Ler a natureza crua aqui criaria uma
    // segunda regra para "isto tem fatura?", e as duas divergiriam na primeira
    // natureza nova do enum.
    const campos = camposDoTipo(tipo, valores.natureza, editando, valores.confirmado);
    const temGrupo = Boolean(valores.grupoId);
    const temRateio = valores.compartilhado && valores.rateios.length > 0;

    const linha = {
      category_id: valores.categoriaId,
      // `|| null` e nao a string vazia: a coluna e uuid, e `''` nao e um uuid
      // -- o Postgres responderia 22P02 ("invalid input syntax for type uuid")
      // num lancamento que so nao tem subcategoria, que e legitimo (a FK
      // composta da 036 e MATCH SIMPLE justamente para isso).
      subcategory_id: valores.subcategoriaId || null,
      account_id: valores.contaId || null,
      description: valores.descricao,
      amount: valor,
      transaction_date: valores.data,
      transaction_type: tipo,
      notes: valores.notas,
      is_shared: Boolean(temGrupo || temRateio),
      group_id: temGrupo ? valores.grupoId : null,
      // A moeda vai SEMPRE, inclusive com a checkbox desmarcada e com o recurso
      // desligado nas configuracoes -- nesses casos ela e a moeda da conta (ou a
      // oficial), nunca vazia. Mandar so quando a checkbox esta marcada faria o
      // lancamento de uma conta em dolar ser gravado em reais pelo DEFAULT da
      // coluna, e o relatorio somaria ele no balde errado sem erro nenhum.
      currency: valores.moeda,
      // A COTACAO VAI SEMPRE, PELO MESMO MOTIVO QUE A MOEDA (HMO-182)
      //
      // A 026 pos `CHECK ((currency = 'BRL') = (exchange_rate = 1))` e a coluna
      // nasceu com DEFAULT 1. Mandar a moeda e NAO mandar a cotacao monta a
      // linha (USD, 1) -- exatamente o par que o CHECK proibe -- e o INSERT
      // volta 23514 para TODO lancamento em moeda estrangeira, nao para um caso
      // de borda.
      //
      // `taxaParaGravar` devolve 1 para BRL sem olhar para o campo, e null
      // quando falta cotacao em moeda estrangeira. O null nao chega aqui:
      // `validarLancamento` ja recusou antes, com a frase que diz o que falta.
      // O `?? 1` existe para o tipo -- e se algum dia ele virar o caminho real,
      // o banco recusa a linha, que e melhor do que gravar a viagem em dolar
      // valendo um por um.
      exchange_rate:
        taxaParaGravar(valores.moeda, cotacaoDigitada(valores.cotacao)) ?? 1,
      // AS DUAS DATAS DA 027 (HMO-188)
      //
      // `launch_date` e sempre hoje: e o dia em que a pessoa anotou. A coluna
      // tem DEFAULT CURRENT_DATE, entao mandar aqui nao muda o resultado de um
      // lancamento novo -- muda o de uma EDICAO, onde o DEFAULT nao se aplica e
      // a coluna manteria o valor antigo. Mandar sempre e o que torna as duas
      // situacoes iguais.
      //
      // `expected_date` vem NULL quando a previsao e igual a data real: NULL
      // quer dizer "nao havia previsao separada", e gravar a mesma data nas duas
      // colunas faria todo lancamento AFIRMAR que saiu no dia previsto -- um
      // relatorio de atraso sairia com zero atrasos e cara de verdade.
      ...datasDaTransacao(valores),
      // -------------------------------------------------------------------
      // EM QUAL FATURA ISSO CAI (041, HMO-281 / HMO-289)
      // -------------------------------------------------------------------
      // DENTRO DE `linha`, e nao no ramo do insert, porque `linha` e usada nos
      // DOIS -- `insert({...linha, ...})` e `update(linha)`. E a edicao e metade
      // da feature: trocar a fatura de uma compra ja gravada e o conserto de quem
      // lancou no mes errado. Posto so no insert, o campo gravaria na criacao e
      // seria impossivel de corrigir depois.
      //
      // `null` E NAO `undefined`, e aqui esta a diferenca que importa: o
      // supabase-js OMITE a chave `undefined` do corpo, e coluna omitida num
      // UPDATE fica como esta. Quem tirasse a escolha de uma compra (voltando o
      // seletor para "pela data da compra") veria o toast de sucesso e a compra
      // continuaria na fatura antiga. `null` e o que APAGA o override.
      //
      // `campos.faturaDoLancamento` e o portao, e nao `valores.mesDaFatura`
      // sozinho: o estado e um objeto so, e um 'AAAA-MM' sobrevive a troca de
      // natureza. Sem o portao, a despesa que a pessoa moveu de "Gasto no
      // Cartao" para "Despesa" levaria override para uma linha de conta corrente
      // -- onde `card_invoice_lines` nem olha a coluna, mas o dado fica gravado
      // mentindo para quem o ler depois. (`validarLancamento` ja recusa esse
      // caso antes; este e o cinto.)
      //
      // `-01` porque a 041 tem
      // `CHECK (invoice_month_override = date_trunc('month', ...))`.
      invoice_month_override:
        campos.faturaDoLancamento && valores.mesDaFatura
          ? `${valores.mesDaFatura}-01`
          : null,
      // -------------------------------------------------------------------
      // ESTE LANCAMENTO SOMA NOS TOTAIS? (060, HMO-443 / HMO-452)
      // -------------------------------------------------------------------
      // O PORTAO E `somaNosTotaisEstaNaTela`, A MESMA FUNCAO QUE DECIDE A
      // CHECKBOX, pelo motivo de `invoice_month_override` acima: o estado do
      // formulario e um objeto so, e `somaNosTotais: false` SOBREVIVE a troca de
      // natureza. Quem desmarcasse a checkbox numa despesa e depois a mudasse
      // para "Fixa" ou "Prevista" levaria o `false` para uma tabela que nao tem
      // a coluna -- e esconder a checkbox nao e trava, so deixa de desenhar.
      //
      // DENTRO DE `linha`, e nao no ramo do insert, porque `linha` alimenta os
      // DOIS (`insert({...linha, ...})` e `update(linhaParaEditar)`) e a EDICAO
      // e metade da feature: e por ela que a pessoa traz de volta aos totais o
      // que tirou por engano. Posto so no insert, o flag gravaria na criacao e
      // seria impossivel de desfazer pelo formulario.
      //
      // BOOLEANO LITERAL, SEMPRE PRESENTE, e nao o
      // `...(x === false ? {...} : {})` que o POST da rota usa. Aquele padrao
      // existe para a rota sobreviver a JANELA entre o deploy e a colagem da
      // migration, onde a coluna ainda nao existe. Aqui ele seria um defeito de
      // DINHEIRO: `undefined` e chave OMITIDA no supabase-js, e coluna omitida
      // num UPDATE fica como esta -- desmarcar e remarcar a mesma linha
      // gravaria o `false` e nunca o `true` de volta. O mesmo raciocinio do
      // `null` em `invoice_month_override`.
      //
      // E A JANELA JA ESTA FECHADA, medido: este branch ja nomeia
      // `include_in_total` no `select` de `app/api/movimentacoes/resumo` --
      // sonda pelo PostgREST com controle negativo no cabecalho daquele arquivo
      // --, entao a tela de Despesas inteira ja depende da coluna existir. Um
      // campo condicional aqui nao compraria seguranca nenhuma que aquele
      // `select` nao ja tenha gasto.
      include_in_total: somaNosTotaisEstaNaTela(tipo, valores, editando)
        ? valores.somaNosTotais
        : true,
      // 083: as tags e o "ignorar em orcamentos", pelo MESMO portao e pelo
      // mesmo motivo do `include_in_total` acima -- literais sempre presentes,
      // para a edicao conseguir desfazer.
      tags: somaNosTotaisEstaNaTela(tipo, valores, editando)
        ? tagsDoTexto(valores.tags)
        : [],
      ignorar_em_orcamentos: somaNosTotaisEstaNaTela(tipo, valores, editando)
        ? valores.ignorarNosOrcamentos
        : false,
    };

    let transacao: { id: string };
    // As partes a inserir: todas no lancamento novo; na edicao, so as que
    // entraram (ver a divisao com pessoa abaixo).
    let partesNovas = temRateio && !temGrupo ? valores.rateios : [];

    // OS CAMPOS QUE A ROTA DA SERIE JA GRAVOU SAEM DAQUI (HMO-361)
    //
    // Nao e otimizacao: regravar `amount` com o digitado DESFAZ a reparticao que
    // a rota fez. Em base "total", R$ 100 em 3 parcelas vira 33,33 + 33,33 +
    // 33,34, e a ancora quase nunca vale o numero que esta no campo -- o
    // formulario poria 100 nela e a compra somaria 166,67 sem nenhum erro.
    //
    // `description` sai pelo mesmo motivo menor mas visivel: a rota remonta o
    // rotulo "(N/M)" por parcela, e o campo da tela carrega o da ancora.
    const { amount: _valorDaAncora, description: _descricaoDaAncora, ...semSerie } = linha;
    const linhaParaEditar = {
      ...semSerie,
      ...(serieJaGravou.serieLevaOValor ? {} : { amount: linha.amount }),
      ...(serieJaGravou.serieLevaADescricao
        ? {}
        : { description: linha.description }),
    };

    if (editando && idParaEditar) {
      const { data, error } = await supabase
        .from("financial_transactions")
        .update(linhaParaEditar)
        .eq("id", idParaEditar)
        .eq("user_id", user!.id)
        .select()
        .single();

      if (error) throw error;
      transacao = data;

      // A DIVISAO COM PESSOA: SO O QUE MUDOU (070)
      //
      // Aqui havia um `delete` de todas as partes, sem olhar o erro, e o
      // insert abaixo as recriava. Desde a 070 cada parte carrega as contas
      // dos dois lados: apagar e recriar refaria as contas a cada correcao de
      // descricao, e seria recusado quando um dos lados ja pagou. Com grupo, a
      // divisao com pessoa sai inteira -- o grupo ja diz quem paga.
      if (divisaoGravada) {
        const { inserir, atualizar, apagar } = mudancasDaDivisao(
          divisaoGravada,
          temRateio && !temGrupo ? valores.rateios : []
        );
        if (apagar.length > 0) {
          const { error: erroAoApagar } = await supabase
            .from("expense_splits")
            .delete()
            .in("id", apagar);
          if (erroAoApagar) throw erroAoApagar;
        }
        for (const parte of atualizar) {
          const { error: erroAoAtualizar } = await supabase
            .from("expense_splits")
            .update({ percentage: parte.percentual })
            .eq("id", parte.id);
          if (erroAoAtualizar) throw erroAoAtualizar;
        }
        partesNovas = inserir;
      } else {
        partesNovas = [];
      }
    } else {
      const { data, error } = await supabase
        .from("financial_transactions")
        .insert({ ...linha, user_id: user!.id, service_id: serviceId })
        .select()
        .single();

      if (error) throw error;
      transacao = data;
    }

    // -----------------------------------------------------------------------
    // GRUPO: QUEM DIVIDE E O BANCO, E ESTA TELA DIZIA QUE TINHA FALHADO
    // -----------------------------------------------------------------------
    // Aqui havia um bloco que criava a linha de `group_transactions` e um
    // `group_expense_splits` por membro ativo. Ele NUNCA funcionou, e o modo
    // como falhava e o pior possivel: dizia a coisa errada com confianca.
    //
    // O banco ja faz exatamente isso em AFTER INSERT de
    // `financial_transactions`, quando a linha tem `group_id` e valor negativo
    // -- inclusive o rateio, corrigido pela 007 para nao perder centavos.
    // Quando o `await` do insert acima retorna, a linha de grupo JA EXISTE.
    //
    // E sao DOIS triggers quase identicos fazendo isso, nao um:
    // `trigger_auto_create_group_transaction` e `trigger_sync_transaction_group`
    // (os dois do 001_baseline). Cada um so age se o outro ainda nao agiu, pelo
    // `IF NOT EXISTS` que ambos tem -- desligar um nao muda nada, o que torna
    // "e so remover o trigger" uma conclusao errada e facil de tirar.
    //
    // Entao o insert que vinha aqui batia sempre na constraint
    // `unique_transaction_per_group`, caia no ramo de erro e mostrava
    //
    //     "Lancei a despesa, mas nao consegui dividir no grupo. Confira em Grupos."
    //
    // em TODA despesa de grupo lancada por esta tela. A divisao estava certa e
    // a pessoa era mandada conferir um estrago que nao existia -- ou, pior,
    // lancava a despesa de novo achando que a primeira nao tinha pegado.
    // Reproduzido num Postgres 17 com a cadeia 001->007: um unico insert em
    // `financial_transactions` com `group_id` produz 1 linha de grupo e 1
    // rateio por membro ativo, e o segundo insert e recusado.
    //
    // `app/api/personal-finance/transactions` ja tinha chegado nessa conclusao
    // e se protege consultando antes de inserir. Esta tela grava direto pelo
    // supabase-js, sem passar por la, e por isso nao herdou a protecao.
    //
    // Uma diferenca fica registrada: o trigger exige `amount < 0`, entao uma
    // despesa de valor ZERO nao vira linha de grupo. O bloco antigo criava --
    // um rateio de R$ 0,00 por cabeca, que a view do 008 conta como despesa de
    // gasto zero. Nao vale um caminho de escrita paralelo para sustentar isso.

    // Rateio com conexoes individuais (fora de grupo).
    if (partesNovas.length > 0) {
      const { error } = await supabase.from("expense_splits").insert(
        partesNovas.map((rateio) => ({
          transaction_id: transacao.id,
          participant_id: rateio.participanteId,
          percentage: rateio.percentual,
          amount: Math.abs(valor) * (rateio.percentual / 100),
          status: "pending",
        }))
      );

      if (error) throw error;
    }

    // DIVIDIR COM PESSOAS (091, RN026). A parte de cada pessoa e uma linha
    // `eu_paguei` do razao apontando para esta despesa; o banco tira dela o
    // valor, a data e o mes, e refaz a conta "A receber de <pessoa>" do mes.
    // Com grupo, a divisao com pessoas sai inteira -- quem divide e o grupo.
    if (tipo === "expense") {
      const desejadas = temGrupo ? [] : partesDePessoas;
      const gravadas = editando ? partesDePessoasGravadas : [];
      if (gravadas) {
        const { inserir, atualizar, apagar } = mudancasDasPartes(gravadas, desejadas);
        if (apagar.length > 0) {
          const { error: erro } = await supabase
            .from("pessoa_lancamentos")
            .delete()
            .in("id", apagar);
          if (erro) throw erro;
        }
        for (const parte of atualizar) {
          const { error: erro } = await supabase
            .from("pessoa_lancamentos")
            .update({ percentual: parte.percentual })
            .eq("id", parte.id);
          if (erro) throw erro;
        }
        if (inserir.length > 0) {
          const { error: erro } = await supabase.from("pessoa_lancamentos").insert(
            inserir.map((parte) => ({
              owner_id: user!.id,
              pessoa_id: parte.pessoaId,
              tipo: "eu_paguei",
              transaction_id: transacao.id,
              percentual: parte.percentual,
              // O banco refaz os tres pela despesa (091, SECAO 5); vao aqui
              // so porque as colunas sao NOT NULL.
              valor: Math.max(0.01, Math.round(Math.abs(valor) * parte.percentual) / 100),
              competencia: `${valores.data.slice(0, 7)}-01`,
              data: valores.data,
            }))
          );
          if (erro) {
            // A despesa ja esta gravada: o dinheiro saiu. Avisa e segue.
            console.error("Erro ao dividir com pessoas:", erro);
            toast.error(
              "A despesa foi lançada, mas não consegui dividir com as pessoas. Edite a despesa para tentar de novo."
            );
          }
        }
      }
    }

    // PAGAMENTO PARA ALGUEM DA FAMILIA (081). So no lancamento novo e sem
    // divisao: com grupo ou rateio a despesa ja e de varias pessoas. A falha
    // aqui nao desfaz a despesa -- o dinheiro saiu --, so avisa.
    if (
      !editando &&
      pagoPara &&
      !temGrupo &&
      !temRateio &&
      partesDePessoas.length === 0 &&
      valor < 0
    ) {
      const aviso = await fetch("/api/pagamentos-entre-pessoas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lancamento_id: transacao.id, recebedor_id: pagoPara }),
      }).catch(() => null);
      if (!aviso?.ok) {
        const j = aviso ? await aviso.json().catch(() => ({})) : {};
        toast.error(
          j.error ??
            "A despesa foi lançada, mas não consegui avisar quem recebeu."
        );
      }
    }

    toast.success(editando ? copia.atualizado : copia.salvo);
    return transacao;
  };

  // Dividir com pessoas (091) vale na despesa que vira UM lancamento, sem
  // grupo. A fixa, a prevista e a parcelada ficam para a proxima entrega.
  const divisaoComPessoasDisponivel =
    tipo === "expense" &&
    !valores.grupoId &&
    destinoDoLancamento(tipo, valores, editando) === "transacao";

  const percentualUsado = valores.rateios.reduce(
    (soma, r) => soma + r.percentual,
    0
  );

  const adicionarRateio = (participanteId: string) => {
    if (valores.rateios.find((r) => r.participanteId === participanteId)) return;
    aoMudar({
      rateios: [
        ...valores.rateios,
        {
          participanteId,
          percentual: Math.min(100 - percentualUsado, 50),
        },
      ],
    });
  };

  // O titulo e a descricao do modal. Montados antes do `if (carregando)` porque
  // o modal tambem envolve o estado de carregamento: sem isto, abrir "Nova
  // Despesa" mostraria um disco girando sobre a tela de origem, sem moldura e
  // sem X -- e quem abriu por engano nao teria como sair enquanto o catalogo
  // carrega.
  const tituloDoModal = editando
    ? tipo === "expense"
      ? "Editar despesa"
      : "Editar receita"
    : copia.titulo;

  if (carregando) {
    return (
      <ModalDeLancamento
        titulo={tituloDoModal}
        descricao={copia.descricao}
        aoFechar={fecharSemSalvar}
      >
        <div className="flex items-center justify-center min-h-[200px]">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      </ModalDeLancamento>
    );
  }

  return (
    <>
    <ModalDeLancamento
      titulo={tituloDoModal}
      descricao={copia.descricao}
      aoFechar={fecharSemSalvar}
      aviso={
        catalogoDe !== null ? (
          <p className="text-sm text-warning">
            Sem conexão. As categorias e contas são as de{" "}
            {new Date(catalogoDe).toLocaleString("pt-BR")}.
          </p>
        ) : undefined
      }
    >
      {/*
        O Card perde borda e sombra dentro do modal -- a moldura ja e a do
        `DialogContent`, e duas molduras concentricas com o mesmo raio leem como
        um erro de render. O que ele ainda carrega e o "Campos com * sao
        obrigatorios", que e a unica pista de obrigatoriedade na tela.
      */}
      <Card className="border-0 shadow-none">
        <CardHeader className="px-0 pt-0">
          <CardDescription>Campos com * são obrigatórios.</CardDescription>
        </CardHeader>
        <CardContent className="px-0 pb-0">
          <form onSubmit={enviar} className="space-y-6">
            <CamposDeLancamento
              tipo={tipo}
              valores={valores}
              aoMudar={aoMudar}
              categorias={categorias}
              contas={contas}
              editando={editando}
              prefsDeCategoria={prefsDeCategoria}
              subcategorias={subcategorias}
              // Os dois callbacks sao passados SO quando ha rede. Sem eles o
              // item "Criar nova..." nao aparece -- ver o porque na prop
              // `aoCriarCategoria` de `CamposDeLancamento`: a fila offline sabe
              // guardar um lancamento, nao sabe criar a categoria que ele
              // referencia.
              aoCriarCategoria={catalogoDe === null ? criarCategoria : undefined}
              aoCriarSubcategoria={
                catalogoDe === null ? criarSubcategoria : undefined
              }
              moedaPorLancamento={preferenciaDeMoeda.porLancamento}
              moedaOficial={preferenciaDeMoeda.oficial}
              cartaoFixado={cartaoFixado}
              // O CENTRO da janela de meses do seletor de fatura. Vem de cá
              // porque quem conhece a tela de origem é este componente (ele lê
              // `?origem=`), e `CamposDeLancamento` é de propósito sem URL e sem
              // banco -- é o que permite testá-lo renderizando de verdade.
              mesPadraoDaFatura={faturaPadrao}
              // QUAL DAQUELES MESES ESTA EM ABERTO (HMO-456). Vem de cá pelo
              // mesmo motivo: é o `closing_day` do cartão escolhido que
              // responde, e a conta chega por `fetch`. `undefined` quando não
              // há cartão (ou ele não tem fechamento) -- e aí nenhuma opção
              // ganha o marcador, em vez de a primeira ganhar por descuido.
              mesDaFaturaEmAberto={faturaEmAberto ?? undefined}
              rateio={
                <>
                {!editando &&
                  !valores.grupoId &&
                  partesDePessoas.length === 0 &&
                  !(valores.compartilhado && valores.rateios.length > 0) && (
                    <CampoPagoPara valor={pagoPara} aoMudar={setPagoPara} />
                  )}
                <SoftFeatureGuard feature="expense_groups" user={user}>
                  <div className="space-y-4 p-4 border rounded-lg bg-muted/20">
                    <div className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        id="is_shared"
                        checked={valores.compartilhado || Boolean(valores.grupoId)}
                        onChange={(e) =>
                          aoMudar({
                            compartilhado: e.target.checked,
                            rateios: e.target.checked ? valores.rateios : [],
                            grupoId: e.target.checked ? valores.grupoId : "",
                          })
                        }
                      />
                      <Label htmlFor="is_shared" className="font-medium">
                        Dividir esta despesa
                      </Label>
                    </div>

                    {(valores.compartilhado || Boolean(valores.grupoId)) && (
                      <div className="space-y-4">
                        <div className="space-y-2">
                          <Label>Dividir com grupo</Label>
                          <Select
                            value={valores.grupoId || "none"}
                            onValueChange={(value: string) =>
                              aoMudar({
                                grupoId: value === "none" ? "" : value,
                                // Grupo e rateio individual sao exclusivos: o
                                // grupo ja tem a lista de quem paga.
                                rateios:
                                  value === "none" ? valores.rateios : [],
                              })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue placeholder="Selecione um grupo" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Nenhum grupo</SelectItem>
                              {grupos.map((grupo) => (
                                <SelectItem key={grupo.id} value={grupo.id}>
                                  <div className="flex items-center gap-2">
                                    <Users className="h-4 w-4" />
                                    {grupo.name}
                                  </div>
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>

                        {!valores.grupoId && (
                          <div className="space-y-3">
                            <Label>
                              Divisão com conexões ({percentualUsado}% usado)
                            </Label>

                            {valores.rateios.map((rateio) => {
                              const conexao = conexoes.find(
                                (c) => c.id === rateio.participanteId
                              );
                              return (
                                <div
                                  key={rateio.participanteId}
                                  className="flex flex-wrap items-center gap-3 p-3 border rounded"
                                >
                                  <Avatar className="h-8 w-8">
                                    <AvatarImage src={conexao?.avatar_url} />
                                    <AvatarFallback>
                                      {conexao?.full_name?.charAt(0)}
                                    </AvatarFallback>
                                  </Avatar>
                                  <span className="flex-1">
                                    {conexao?.full_name}
                                  </span>
                                  <Input
                                    type="number"
                                    min="0"
                                    max="100"
                                    value={rateio.percentual}
                                    onChange={(e) =>
                                      aoMudar({
                                        rateios: valores.rateios.map((r) =>
                                          r.participanteId ===
                                          rateio.participanteId
                                            ? {
                                                ...r,
                                                percentual: Number(
                                                  e.target.value
                                                ),
                                              }
                                            : r
                                        ),
                                      })
                                    }
                                    className="w-20"
                                  />
                                  <span>%</span>
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() =>
                                      aoMudar({
                                        rateios: valores.rateios.filter(
                                          (r) =>
                                            r.participanteId !==
                                            rateio.participanteId
                                        ),
                                      })
                                    }
                                  >
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                </div>
                              );
                            })}

                            {percentualUsado < 100 && (
                              <Select onValueChange={adicionarRateio}>
                                <SelectTrigger>
                                  <SelectValue placeholder="Adicionar pessoa" />
                                </SelectTrigger>
                                <SelectContent>
                                  {conexoes
                                    .filter(
                                      (c) =>
                                        !valores.rateios.find(
                                          (r) => r.participanteId === c.id
                                        )
                                    )
                                    .map((conexao) => (
                                      <SelectItem
                                        key={conexao.id}
                                        value={conexao.id}
                                      >
                                        {conexao.full_name}
                                      </SelectItem>
                                    ))}
                                </SelectContent>
                              </Select>
                            )}

                            {valores.rateios.length > 0 &&
                              percentualUsado !== 100 && (
                                <p className="text-sm text-warning">
                                  Restam {100 - percentualUsado}% para
                                  distribuir
                                </p>
                              )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </SoftFeatureGuard>
                {tipo === "expense" && (
                  <DivisaoComPessoas
                    pessoas={pessoas}
                    partes={partesDePessoas}
                    aoMudar={setPartesDePessoas}
                    valorDaDespesa={Math.abs(Number.parseFloat(valores.valor) || 0)}
                    disponivel={divisaoComPessoasDisponivel}
                  />
                )}
                </>
              }
            />

            {/*
              O interruptor vem ANTES dos botoes, e nao depois: ele muda o que o
              botao de Salvar faz, e um controle que modifica a acao tem de estar
              visivel no momento em que se le o botao. Depois dele, a pessoa so o
              descobre quando a tela nao fecha.
            */}
            {!editando && (
              <SalvarEContinuar
                ligado={continuar}
                aoMudar={setContinuar}
                disabled={salvando}
              />
            )}

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={salvando}>
                {editando ? "Atualizar" : copia.salvar}
              </Button>
              {/*
                `button` com `onClick`, e nao `Link`: o destino e o `?origem=`
                lido em tempo de execucao, e `typedRoutes` nao aceita `string`
                em `href`. O caminho de saida e o MESMO do X e do Esc -- um
                Cancelar que fosse para outro lugar que o X seria duas respostas
                para a mesma pergunta.
              */}
              <Button
                type="button"
                variant="outline"
                onClick={fecharSemSalvar}
                disabled={salvando}
              >
                Cancelar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </ModalDeLancamento>

      {/*
        A PERGUNTA DO ALCANCE AO ALTERAR UMA PARCELA (HMO-357 / HMO-361)

        FORA do `ModalDeLancamento`, e nao dentro: o formulario ja vive num
        `Dialog` (a rota E o modal), e um segundo Dialog dentro do
        `DialogContent` do primeiro empilha duas camadas de dismiss -- o Esc e o
        clique fora passam a ter dois donos. Como irmao, o dialogo do alcance e
        uma camada so, e fechar ele nao fecha o formulario por tras.

        O mesmo dialogo da exclusao (HMO-228). As tres ligacoes aqui:

        `movendo` so quando a pessoa MOVEU de fatura, e nao mais fixo: as
        consequencias de mover sao outras frases (mover nao muda o total da
        compra, o que muda e a colocacao), e um Salvar que so corrige o valor
        precisa das frases do valor -- as do movimento nao descreveriam nada do
        que vai acontecer.

        `mudaValor` liga a pergunta "o valor digitado e de cada parcela ou o
        total da compra?", que a rota EXIGE em qualquer alcance que pegue mais
        de uma parcela. Sem ela o pedido volta 400.

        `totalDaCompra` e o total recalculado antes do Salvar. Ele vem de
        `undefined` enquanto a serie nao carregou, e ai o dialogo nao mostra a
        linha -- um numero chutado ali seria pior do que numero nenhum.

        E o `aviso` SAIU: ele dizia "o valor e a descrição que você alterou valem
        só para esta parcela", e desde a HMO-361 isso e falso -- os dois seguem o
        alcance escolhido, como o movimento.
      */}
      {/* Irmao do formulario pelo mesmo motivo do dialogo do alcance, logo
          abaixo: um segundo Dialog dentro do `DialogContent` do primeiro
          empilharia dois donos para o Esc e o clique fora. */}
      <PerguntaDoVinculo
        pergunta={perguntaDoVinculo}
        aoTerminar={() => {
          setPerguntaDoVinculo(null);
          terminar();
        }}
      />

      {parcelaAberta && (
        <DialogoDeAlcance
          aberto={perguntandoAlcance}
          aoFechar={() => setPerguntandoAlcance(false)}
          tipo="parcela"
          acao="alterar"
          movendo={Boolean(destinoDoMovimento)}
          mudaValor={valorMudou}
          ancora={
            rotuloDaParcela(parcelaAberta.numero, parcelaAberta.total) ??
            `parcela ${parcelaAberta.numero}`
          }
          totalDeParcelas={parcelaAberta.total}
          totalDaCompra={totalDaCompraNaTela}
          aoConfirmar={(alcance, base) => aplicarAlcanceEGravar(alcance, base)}
          salvando={salvando}
        />
      )}
    </>
  );
}
