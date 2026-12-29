"use client";

// Contas previstas e gastos fixos.
//
// A tela responde, em ordem: o que esta vencido, o que vence agora, quanto
// ainda sai este mes. E so depois disso oferece o cadastro -- quem abre esta
// tela quer saber se esqueceu de pagar algo, nao cadastrar.
//
// ESTA TELA ABRE SEM REDE (HMO-145), e aqui a frase errada era a mais cara do
// app inteiro: offline o `Promise.all` abaixo falhava, as listas ficavam
// vazias e a secao "Vencidas" imprimia **"Nada em atraso."** -- o app dizendo
// a alguem com tres boletos vencidos que esta tudo em dia, com um toast que
// some em cinco segundos como unica ressalva.
//
// A leitura agora vem classificada (`lib/offline-leitura.ts`): sem dado, o
// painel de sem-conexao SUBSTITUI os totais e as tres secoes. As frases de
// "nada previsto" exigem resposta do servidor de agora.
//
// A FATURA DO CARTAO APARECE AQUI SEM TER SIDO FECHADA (HMO-227)
// --------------------------------------------------------------
// "Valor total a ser pago no cartao deve aparecer em contas previstas com a
// data de vencimento do cartao." Ela aparecia -- mas so depois de alguem
// clicar "Fechar fatura" em /dashboard/budgets, uma tela que a maioria nunca
// abre. Agora `GET /api/scheduled-transactions` SINTETIZA a fatura aberta a
// cada leitura (ver lib/agenda-do-cartao.ts) e ela entra nas mesmas secoes,
// com o mesmo vencimento.
//
// Essa linha nao existe no banco: `id` e `null`, e e por isso que o tipo desta
// tela e uma UNIAO. Alterar, pular e anexar comprovante precisam de um id e
// portanto nao sao oferecidos nela; "informei que paguei" materializa a fatura
// (chama o `close`) e paga a linha real em seguida -- duas escritas atras de um
// botao so.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { CampoDeValor } from "@/components/ui/campo-de-valor";
import { CampoDeData } from "@/components/ui/campo-de-data";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  Home,
  Landmark,
  Link2,
  Loader2,
  MoreHorizontal,
  Paperclip,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  Search,
  SkipForward,
  type LucideIcon,
} from "lucide-react";
import { CtaDoCabecalho, useTituloDaTela } from "@/components/CabecalhoDaTela";
import { HeroCobaltCard, SeloDoHero } from "@/components/ds/HeroCobaltCard";
import { KpiDividerStrip } from "@/components/ds/KpiDividerStrip";
import { SegmentedTabs } from "@/components/ds/SegmentedTabs";
import {
  DataTableEmpty,
  DataTableFooter,
  DataTableGroup,
  DataTableHead,
  DataTableShell,
  DataTableToolbar,
} from "@/components/ds/DataTableShell";
import { CategoryIconBox } from "@/components/ds/CategoryIconBox";
import {
  PilulaContornada,
  StatusDotPill,
  tomDoAtraso,
} from "@/components/ds/StatusDotPill";
import { Superficie } from "@/components/ds/Superficie";
import { dataCurtaPorExtenso, rotuloDoMesCapitalizado } from "@/lib/mes-na-tela";
import { comAcento } from "@/lib/rotulo-do-sistema";
import type { AlcanceDaEdicao } from "@/lib/recorrencia-edicao";
import {
  consequenciaNaTela,
  frasePreservadas,
  opcoesDeAlcance,
  type Alcance,
} from "@/lib/alcance-na-tela";
import { DialogoDeAlcance } from "@/components/series/DialogoDeAlcance";
import { DialogoDePagamentoDaFatura } from "@/components/fatura/DialogoDePagamentoDaFatura";
import { DialogoDeVincularLancamento } from "@/components/vinculo/DialogoDeVincularLancamento";
import { ApelidosDaContaFixa } from "@/components/vinculo/ApelidosDaContaFixa";
import { Receipts } from "@/components/Receipts";
import { LinhaDaParcelaDoMyBank } from "@/components/mybank/LinhaDaParcelaDoMyBank";
import {
  LINHA_DA_TABELA,
  LinhaDaContaDoGrupo,
  type ContaDeGrupoNaAgenda,
} from "@/components/grupos/LinhaDaContaDoGrupo";
import { ehContaDeGrupoDeOutro } from "@/lib/conta-de-grupo-na-agenda";
import {
  ehParcelaDoMyBank,
  type ParcelaDevidaNaAgenda,
} from "@/lib/leituras-do-mybank";
import { ehFatura } from "@/lib/card-invoice";
import {
  FRASE_DO_PATRIMONIO,
  decisaoDePagamentoDaFatura,
  linhaParaPagarDaAgenda,
} from "@/lib/pagamento-da-fatura";
import {
  ehFaturaPrevista,
  type FaturaPrevista,
  type FaturaSemVencimento,
} from "@/lib/agenda-do-cartao";
import { copiaDaPrevisao, direcaoDaAgenda } from "@/lib/previsto-x-realizado";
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
import { today } from "@/lib/recurrence";
import type {
  RecurringRule,
  ScheduledTransaction,
  TransactionCategory,
  FinancialAccount,
  RecurrenceFrequency,
} from "@/types/financial";

import { Dica } from "@/components/ui/dica";
const FREQUENCIAS: Array<{ valor: RecurrenceFrequency; rotulo: string }> = [
  { valor: "weekly", rotulo: "Semanal" },
  { valor: "biweekly", rotulo: "Quinzenal" },
  { valor: "monthly", rotulo: "Mensal" },
  { valor: "bimonthly", rotulo: "Bimestral" },
  { valor: "quarterly", rotulo: "Trimestral" },
  { valor: "semiannual", rotulo: "Semestral" },
  { valor: "annual", rotulo: "Anual" },
];

const moeda = (valor: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(valor);

// 'YYYY-MM-DD' formatado sem passar por new Date(): a string ISO e lida como
// UTC e, no Brasil, voltaria um dia no fuso local.
const dataCurta = (iso: string) => {
  const [ano, mes, dia] = iso.split("-");
  return `${dia}/${mes}/${ano.slice(2)}`;
};

interface FormGastoFixo {
  description: string;
  amount: string;
  category_id: string;
  account_id: string;
  frequency: RecurrenceFrequency;
  due_day: string;
  // O aluguel dividido com a esposa, a internet da casa. As tabelas do 005 ja
  // tinham group_id e a API ja aceitava; faltava a tela -- sem ela o gasto fixo
  // compartilhado nascia sempre pessoal e os outros membros nunca o viam.
  group_id: string;
}

interface FormContaAvulsa {
  description: string;
  amount: string;
  category_id: string;
  account_id: string;
  due_date: string;
}

/* A DATA DE HOJE E LIDA NO GESTO, NUNCA GUARDADA NO MODULO (HMO-315)
 *
 * Aqui existia uma constante de modulo com a data de hoje. Num componente
 * `"use client"` ela e avaliada UMA vez, quando o navegador avalia o chunk --
 * nao quando a pessoa clica. Numa aba que atravessa a meia-noite ela continua
 * sendo a data de ONTEM, e este app e PWA: aba aberta por dias no celular e o
 * caso normal, nao o raro.
 *
 * Tres dos quatro usos gravavam dinheiro ou data de dinheiro (o `paid_date` da
 * baixa, o `paid_date` da fatura, o vencimento sugerido). No dia 1o a data de
 * ontem cai no MES ANTERIOR: o lancamento troca de mes no fluxo de caixa, no
 * teto da categoria e no "quanto este mes cobra", a baixa responde 200, a data
 * gravada e plausivel e nada na tela acusa. Quem descobre e quem fecha o mes.
 *
 * `today()` de `@/lib/recurrence` e o mesmo helper que as rotas usam, com o
 * fuso `America/Sao_Paulo` EXPLICITO. Nunca `new Date().toISOString()`: as 21h
 * de Sao Paulo o UTC ja esta no dia seguinte e o erro so trocaria de direcao.
 *
 * `scripts/check-data-no-clique.mjs` cobra no CI que nenhuma tela volte a
 * guardar data de modulo, e `scripts/test-data-no-clique.mjs` prova, com o
 * relogio congelado, que a data e a do CLIQUE e nao a da montagem. */

/**
 * Uma linha desta tela: a previsao GRAVADA, a fatura aberta sintetizada, ou a
 * parcela que eu devo no MyBank.
 *
 * A uniao e declarada aqui e nao em `lib/agenda-do-cartao.ts` porque aquele
 * arquivo e compilado por suites com `rootDir: lib` e nao pode importar
 * `@/types/financial` (TS6059). O que importa e que o tipo seja a UNIAO em todo
 * lugar desta tela: com `ScheduledTransaction[]` o `tsc` deixaria `conta.id`
 * passar e as acoes montariam `/api/scheduled-transactions/null/pay`.
 *
 * A PARCELA DO MYBANK ENTROU NA UNIAO NA HMO-386, e nao e arrumacao de tipo: a
 * rota ja a devolvia desde a HMO-372 (leitura 1 de 7) e esta tela a tratava
 * como `ScheduledTransaction` -- com `id: null` passando pelo `tsc` como
 * `string`. Era por isso que ela ganhava as quatro acoes da agenda, todas
 * inuteis e caladas, e que duas delas na mesma secao colidiam na `key` do React
 * (ver `chaveDeAcao`).
 */
type LinhaDaAgendaOuFatura =
  | ScheduledTransaction
  | FaturaPrevista
  | ParcelaDevidaNaAgenda;

/**
 * A chave do estado `agindo` para uma linha da agenda, e a `key` do React.
 *
 * A fatura sintetizada nao tem `id` (HMO-227), e `agindo === conta.id` com os
 * dois `null` deixaria TODA linha sintetizada girando o spinner ao mesmo tempo.
 * A chave canonica em `notes` e unica por cartao+mes e nunca colide com um uuid.
 *
 * A PARCELA DO MYBANK TAMBEM NAO TEM `id` (HMO-386), e sem este galho duas
 * parcelas na mesma secao davam a MESMA key (`null`) -- o React reusaria uma
 * linha no lugar da outra. O id dela mora em `mybank_installment_id`, que e o
 * que `PATCH /api/mybank/installments/[id]` recebe.
 */
const chaveDeAcao = (conta: LinhaDaAgendaOuFatura) =>
  ehFaturaPrevista(conta)
    ? conta.notes
    : ehParcelaDoMyBank(conta)
      ? conta.mybank_installment_id
      : conta.id;

/** As tres abas da tabela: as mesmas tres secoes de antes. */
type AbaDaAgenda = "vencidas" | "semana" | "depois";
type Agrupamento = "mes" | "origem" | "nenhum";

const ROTULO_DO_AGRUPAMENTO: Record<Agrupamento, string> = {
  mes: "Mês",
  origem: "Origem",
  nenhum: "Sem agrupamento",
};

/**
 * DE ONDE A CONTA VEM (coluna ORIGEM). Sai so do que a linha ja traz: o grupo
 * do embed, a fatura (sintetizada ou fechada), a regra recorrente, o MyBank.
 * Nenhum rotulo inventado: a conta sem nada disso e "Avulsa", que e
 * exatamente o que o formulario de cadastro chama de conta avulsa.
 */
function origemDaConta(conta: LinhaDaAgendaOuFatura): {
  chave: string;
  rotulo: string;
  Icone: LucideIcon;
} {
  if (ehParcelaDoMyBank(conta)) {
    return { chave: "mybank", rotulo: conta.selo, Icone: Landmark };
  }
  if (ehFaturaPrevista(conta) || ehFatura(conta.notes)) {
    return { chave: "cartao", rotulo: "Cartão", Icone: CreditCard };
  }
  const grupo = "group" in conta ? conta.group?.name : null;
  if (grupo) return { chave: `grupo:${grupo}`, rotulo: grupo, Icone: Home };
  if (conta.recurring_rule_id) {
    return { chave: "fixo", rotulo: "Gasto fixo", Icone: Repeat };
  }
  return { chave: "avulsa", rotulo: "Avulsa", Icone: Receipt };
}

/**
 * A pilula do prazo. Vencida: "58 dias" com o tom do atraso (rosa acima de 7
 * dias, ambar ate 7 -- `tomDoAtraso`); o "em atraso" fica para o leitor de
 * tela, porque a coluna ja se chama ATRASO.
 */
function PrazoDaConta({ vencida, dias }: { vencida: boolean; dias: number }) {
  const n = Math.abs(dias);
  if (vencida) {
    return (
      <StatusDotPill tom={tomDoAtraso(n)}>
        {n} {n === 1 ? "dia" : "dias"}
        <span className="sr-only"> em atraso</span>
      </StatusDotPill>
    );
  }
  if (dias === 0) return <StatusDotPill tom="aviso">vence hoje</StatusDotPill>;
  return (
    <StatusDotPill tom="neutro" semPonto>
      em {n} {n === 1 ? "dia" : "dias"}
    </StatusDotPill>
  );
}

/** Busca sem acento e sem caixa: "agua" acha "Água". */
const normalizar = (texto: string | null | undefined) =>
  (texto ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export default function BillsPage() {
  // A UNIAO, e nao `ScheduledTransaction[]`: a fatura aberta chega aqui junto
  // das previsoes gravadas, e ela nao tem `id`. Com o tipo largo o `tsc`
  // deixaria `conta.id` passar em todo lugar e as acoes montariam
  // `/api/scheduled-transactions/null/pay`.
  const [scheduled, setScheduled] = useState<LinhaDaAgendaOuFatura[]>([]);
  // Cartoes com fatura aberta e SEM dia de vencimento: eles nao tem linha na
  // agenda porque nao ha data para calcular, e a tela avisa em vez de deixar a
  // fatura desaparecer calada. `null` = a leitura nao trouxe o campo.
  const [semVencimento, setSemVencimento] = useState<
    FaturaSemVencimento[] | null
  >(null);
  // QUEM ESTA OLHANDO (HMO-411). Sem isto a tela nao tem como saber de quem e
  // cada linha, e a conta de grupo que outro membro criou continuaria com os
  // quatro botoes da agenda -- que respondem 404 ou 200-sem-fazer-nada para
  // quem nao e o dono. `null` = a leitura nao trouxe o campo (resposta
  // guardada no aparelho de antes desta feature), e nesse caso a tela volta a
  // ser a de antes: ver o comentario no `setMeuUserId`.
  const [meuUserId, setMeuUserId] = useState<string | null>(null);
  const [rules, setRules] = useState<RecurringRule[]>([]);
  const [categories, setCategories] = useState<TransactionCategory[]>([]);
  const [accounts, setAccounts] = useState<FinancialAccount[]>([]);
  // Grupos de despesa (casa, viagem) -- nao confundir com `grupos` mais
  // abaixo, que agrupa as contas por vencimento.
  const [gruposDespesa, setGruposDespesa] = useState<{ id: string; name: string }[]>([]);
  const [custoFixo, setCustoFixo] = useState(0);
  const [loading, setLoading] = useState(true);
  // De onde veio a agenda -- ela e a tela. Ver `lib/offline-leitura.ts`.
  const [estado, setEstado] = useState<EstadoDaLeitura | null>(null);
  const [guardadoEm, setGuardadoEm] = useState<Date | null>(null);
  const [estadoDoResumo, setEstadoDoResumo] = useState<EstadoDaLeitura | null>(
    null
  );
  const online = useEstaOnline();
  const [agindo, setAgindo] = useState<string | null>(null);
  const [dialogFixo, setDialogFixo] = useState(false);
  const [dialogAvulsa, setDialogAvulsa] = useState(false);
  // Fatura aguardando a escolha da conta pagadora (HMO-149). Pode ser a fatura
  // fechada (linha real) ou a fatura aberta sintetizada (HMO-227) -- nesta, o
  // "Confirmar pagamento" materializa antes de dar baixa.
  const [faturaParaPagar, setFaturaParaPagar] =
    useState<LinhaDaAgendaOuFatura | null>(null);

  // A conta prevista que a pessoa diz que JA LANCOU, aguardando a escolha do
  // lancamento. O "pagar" (`/pay`) criaria OUTRO lancamento e a mesma despesa
  // entraria duas vezes no realizado; o vinculo aponta para o que ja existe.
  const [contaParaVincular, setContaParaVincular] = useState<{
    id: string;
    description: string | null;
  } | null>(null);

  // A ocorrencia em edicao e o alcance escolhido (HMO-170). O alcance volta para
  // "apenas_esta" a cada abertura: ele e a escolha mais conservadora, e herdar a
  // resposta da edicao anterior faria um acerto pontual reajustar a serie sem a
  // pessoa ter pedido de novo.
  const [contaParaEditar, setContaParaEditar] =
    useState<ScheduledTransaction | null>(null);
  const [formEdicao, setFormEdicao] = useState({ description: "", amount: "" });
  const [alcance, setAlcance] = useState<AlcanceDaEdicao>("apenas_esta");
  /**
   * A conta cuja EXCLUSAO esta esperando a pergunta do alcance (HMO-228).
   *
   * Estado proprio, e nao reaproveitar `contaParaEditar`: os dois dialogos
   * podem ser abertos a partir da mesma linha, e um estado so faria o dialogo
   * de apagar herdar o formulario preenchido do de alterar.
   */
  const [contaParaApagar, setContaParaApagar] =
    useState<ScheduledTransaction | null>(null);

  const [formFixo, setFormFixo] = useState<FormGastoFixo>({
    description: "",
    amount: "",
    category_id: "",
    account_id: "",
    frequency: "monthly",
    due_day: "5",
    group_id: "",
  });

  // O inicializador e PREGUICOSO (`() => ...`): passar o objeto direto faria
  // `today()` rodar em todo render, e o estado inicial so vale no primeiro.
  // Mesmo assim, o vencimento sugerido e re-semeado quando o dialogo ABRE (ver
  // `aoAbrirDialogAvulsa`) -- o primeiro render pode ser de dias atras.
  const [formAvulsa, setFormAvulsa] = useState<FormContaAvulsa>(() => ({
    description: "",
    amount: "",
    category_id: "",
    account_id: "",
    due_date: today(),
  }));

  // O vencimento sugerido nasce no gesto de ABRIR, e nao na montagem da tela
  // (HMO-315). Numa aba que ficou aberta a noite inteira, o estado inicial
  // acima e de ontem; abrir o dialogo e o ultimo momento antes de a pessoa ver
  // a data, entao e aqui que ela e lida do relogio.
  const aoAbrirDialogAvulsa = useCallback((aberto: boolean) => {
    if (aberto) setFormAvulsa((atual) => ({ ...atual, due_date: today() }));
    setDialogAvulsa(aberto);
  }, []);

  const carregar = useCallback(async (semCopia = false) => {
    // Seis buscas, e o `Promise.all` de `fetch` cru tinha um efeito que nao
    // se ve lendo o codigo: basta UMA rejeitar para o catch engolir as outras
    // cinco. Sem rede as seis rejeitam, mas online bastava a rede oscilar em
    // qualquer uma delas para a tela inteira abrir vazia.
    //
    // `buscarLeitura` nao rejeita: cada busca volta com o seu proprio estado,
    // e uma nao derruba mais as outras.
    //
    // AS SEIS FURAM O CACHE JUNTAS quando `semCopia` (HMO-477). Nao e zelo: as
    // tres secoes e os dois totais desta tela sao montados cruzando as seis
    // respostas (a agenda com as contas, com as categorias, com os grupos).
    // Furar o cache de so uma entregaria uma tela MISTA -- a agenda de agora
    // explicada por um cadastro de ontem -- que e pior que a copia inteira de
    // ontem, porque nada na tela diz que as partes sao de momentos diferentes.
    //
    // As seis rotas leem a querystring com `params.get` (`status`, `months`) ou
    // nao leem nenhuma, entao o parametro extra passa ignorado nas seis -- e a
    // condicao 1 de `PARAM_SEM_COPIA`, conferida rota por rota.
    //
    // E `comSemCopia` escolhe o separador: tres destas URLs ja tem `?` e tres
    // nao tem, e um `&` colado numa sem `?` viraria outro CAMINHO (404).
    const [agenda, regras, cats, contas, resumo, gruposResp] = await Promise.all([
      buscarLeitura<{
        scheduled?: LinhaDaAgendaOuFatura[];
        cards_without_due_day?: FaturaSemVencimento[];
        /** Quem esta olhando (HMO-411) -- ver o `setMeuUserId` abaixo. */
        meu_user_id?: string;
      }>(comSemCopia("/api/scheduled-transactions?status=open", semCopia)),
      buscarLeitura<{ rules?: RecurringRule[] }>(
        comSemCopia("/api/recurring-rules", semCopia)
      ),
      buscarLeitura<{ categories?: TransactionCategory[] }>(
        comSemCopia("/api/personal-finance/categories", semCopia)
      ),
      buscarLeitura<{ accounts?: FinancialAccount[] }>(
        comSemCopia("/api/financial-accounts", semCopia)
      ),
      buscarLeitura<{ fixed_monthly_cost?: number }>(
        comSemCopia("/api/scheduled-transactions/summary?months=1", semCopia)
      ),
      buscarLeitura<{ groups?: { id: string; name: string }[] }>(
        comSemCopia("/api/expense-groups", semCopia)
      ),
    ]);

    // UM "ATUALIZAR" QUE NAO TROUXE NADA NAO APAGA O QUE ESTA NA TELA.
    //
    // A guarda olha a AGENDA, e nao as seis: e a agenda que governa o `estado`
    // da pagina, e e com `sem-rede` que o painel SUBSTITUI as tres secoes e os
    // dois totais. As outras cinco ja sobrevivem sozinhas a uma leitura sem
    // corpo (`if (x.dados)` em cada uma), entao uma delas falhar sozinha nao
    // apaga nada -- so deixa aquela parte com o dado de antes, que e o que a
    // tela ja fazia.
    //
    // `semCopia` garante que nao havia copia para cair, entao "nao trouxe
    // nada" quer dizer so que a rede nao respondeu AGORA. Limpar aqui puniria
    // quem apertou o botao: as contas previstas que ela ainda podia consultar
    // sairiam da tela, e nao voltam sem recarregar a pagina.
    if (semCopia && !agenda.dados) {
      toast.error(AVISO_ATUALIZAR_FALHOU, { id: ID_DO_AVISO_ATUALIZAR });
      return;
    }

    // A agenda e a tela: e dela que saem as tres secoes e os dois totais. O
    // estado dela e o estado da pagina.
    setEstado(agenda.estado);
    setGuardadoEm(agenda.guardadoEm);
    if (agenda.dados) {
      setScheduled(agenda.dados.scheduled ?? []);
      // `?? null` e nao `?? ""` (HMO-411), e a direcao do erro e o motivo: com
      // `""` a comparacao de dono seria verdadeira para TODA linha, e a tela
      // trocaria os quatro botoes de todo mundo pelo botao unico do membro.
      // `ehContaDeGrupoDeOutro` recusa o vazio por isso -- sem o campo a tela
      // volta a ser a de antes desta feature, que e o erro barato.
      setMeuUserId(agenda.dados.meu_user_id ?? null);
      // `?? null` e nao `?? []`: a resposta guardada no aparelho de antes desta
      // feature nao tem o campo, e `[]` ali afirmaria "nenhum cartao sem
      // vencimento" com base num corpo que nunca respondeu isso.
      setSemVencimento(agenda.dados.cards_without_due_day ?? null);
    }

    if (regras.dados) setRules(regras.dados.rules ?? []);
    if (cats.dados) setCategories(cats.dados.categories ?? []);
    if (contas.dados) setAccounts(contas.dados.accounts ?? []);
    if (gruposResp.dados) setGruposDespesa(gruposResp.dados.groups ?? []);

    // O custo fixo tem estado PROPRIO porque vem de outro endereco: com o
    // cache do aparelho, a agenda pode estar guardada e o resumo nao. Um
    // estado so para a tela inteira mostraria este numero como bom apoiado na
    // resposta de outra busca.
    setEstadoDoResumo(resumo.estado);
    if (resumo.dados) setCustoFixo(resumo.dados.fixed_monthly_cost ?? 0);

    setLoading(false);
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const despesas = useMemo(
    () => categories.filter((categoria) => categoria.is_expense),
    [categories]
  );

  const grupos = useMemo(() => {
    const vencidas: LinhaDaAgendaOuFatura[] = [];
    const semana: LinhaDaAgendaOuFatura[] = [];
    const depois: LinhaDaAgendaOuFatura[] = [];

    for (const conta of scheduled) {
      const dias = conta.days_until_due ?? 0;
      // `my_effective_status` E NAO `effective_status` (HMO-411): aquele e o
      // do DONO. Numa conta de grupo que ele ja pagou ele vale `paid`, e a
      // linha cairia em «esta semana» ou «depois» para quem ainda deve a
      // parte dela -- vencida ha um mes e sem tarja vermelha.
      //
      // O `??` MANTEM A TELA VIVA com a resposta guardada no aparelho de antes
      // desta feature, que nao tem a coluna nova: sem ele toda linha do cache
      // deixaria de ser vencida de uma vez. A fatura sintetizada e a parcela
      // do MyBank trazem os dois campos iguais por construcao.
      const situacao = conta.my_effective_status ?? conta.effective_status;
      if (situacao === "overdue") vencidas.push(conta);
      else if (dias <= 7) semana.push(conta);
      else depois.push(conta);
    }

    return { vencidas, semana, depois };
  }, [scheduled]);

  // Os cabecalhos, separados por direcao (HMO-187).
  //
  // A soma crua de `conta.amount` juntava receita prevista e despesa prevista:
  // `scheduled_transactions.amount` tem CHECK amount > 0, entao o salario
  // previsto entrava em "Total em aberto" com o mesmo sinal do aluguel. Quem
  // cadastra o salario como regra recorrente via o numero inflar, e "Em atraso"
  // pintava de vermelho um salario que so estava esperando confirmacao de
  // recebimento (HMO-188).
  //
  // A direcao sai de `direcaoDaAgenda` sobre `conta.direction`, a coluna que a
  // view ja resolve (027) -- o mesmo caminho que /api/scheduled-transactions/
  // summary usa, para os dois numeros da mesma tela nao discordarem.
  const totais = useMemo(() => {
    const soma = (
      lista: LinhaDaAgendaOuFatura[],
      lado: "income" | "expense"
    ) =>
      lista
        .filter((conta) => direcaoDaAgenda(conta.direction) === lado)
        .reduce((total, conta) => total + Math.abs(Number(conta.amount)), 0);

    const emAberto = [...grupos.vencidas, ...grupos.semana, ...grupos.depois];

    return {
      vencidoAPagar: soma(grupos.vencidas, "expense"),
      vencidoAReceber: soma(grupos.vencidas, "income"),
      aPagar: soma(emAberto, "expense"),
      aReceber: soma(emAberto, "income"),
    };
  }, [grupos]);

  // ---------------------------------------------------------------------
  // A TABELA (padrao de components/ds/DataTableShell)
  //
  // As tres secoes de antes viraram tres ABAS da mesma tabela, com as MESMAS
  // listas (`grupos`): nenhuma conta muda de lugar, so de desenho. Sem aba
  // escolhida, abre na primeira que tem conta -- vencidas primeiro, como a
  // tela sempre respondeu.
  // ---------------------------------------------------------------------
  const [abaEscolhida, setAbaEscolhida] = useState<AbaDaAgenda | null>(null);
  const aba: AbaDaAgenda =
    abaEscolhida ??
    (grupos.vencidas.length > 0
      ? "vencidas"
      : grupos.semana.length > 0
        ? "semana"
        : "depois");
  const [busca, setBusca] = useState("");
  const [agrupamento, setAgrupamento] = useState<Agrupamento>("mes");
  const [anexoAberto, setAnexoAberto] = useState<string | null>(null);
  const [selecionadas, setSelecionadas] = useState<Set<string>>(() => new Set());

  const alternarSelecao = useCallback((chave: string) => {
    setSelecionadas((atual) => {
      const nova = new Set(atual);
      if (nova.has(chave)) nova.delete(chave);
      else nova.add(chave);
      return nova;
    });
  }, []);

  const contasDaAba = useMemo(() => {
    const termo = normalizar(busca.trim());
    const lista = grupos[aba].filter((conta) => {
      if (!termo) return true;
      const categoria =
        "category" in conta && conta.category ? conta.category.name : "";
      return [conta.description, categoria, origemDaConta(conta).rotulo].some(
        (campo) => normalizar(campo).includes(termo)
      );
    });
    // Data crescente: a mais antiga (ou a mais proxima) primeiro. `sort` e
    // estavel, entao contas do mesmo dia mantem a ordem da agenda.
    return [...lista].sort((a, b) => a.due_date.localeCompare(b.due_date));
  }, [grupos, aba, busca]);

  const blocosDaTabela = useMemo(() => {
    if (agrupamento === "nenhum") {
      return [{ chave: "todas", titulo: "", contas: contasDaAba }];
    }
    const blocos = new Map<string, { chave: string; titulo: string; contas: LinhaDaAgendaOuFatura[] }>();
    for (const conta of contasDaAba) {
      const chave =
        agrupamento === "mes"
          ? conta.due_date.slice(0, 7)
          : origemDaConta(conta).chave;
      const titulo =
        agrupamento === "mes"
          ? rotuloDoMesCapitalizado(conta.due_date.slice(0, 7))
          : origemDaConta(conta).rotulo;
      const bloco = blocos.get(chave) ?? { chave, titulo, contas: [] };
      bloco.contas.push(conta);
      blocos.set(chave, bloco);
    }
    return Array.from(blocos.values());
  }, [contasDaAba, agrupamento]);

  /** "3 contas · R$ 861,29" -- a soma e so do que SAI; a receita vai a parte. */
  const resumoDe = (contas: LinhaDaAgendaOuFatura[]) => {
    const sai = contas
      .filter((c) => direcaoDaAgenda(c.direction) === "expense")
      .reduce((t, c) => t + Math.abs(Number(c.amount)), 0);
    const entra = contas
      .filter((c) => direcaoDaAgenda(c.direction) === "income")
      .reduce((t, c) => t + Math.abs(Number(c.amount)), 0);
    const partes = [
      `${contas.length} ${contas.length === 1 ? "conta" : "contas"}`,
      moeda(sai),
    ];
    if (entra > 0) partes.push(`${moeda(entra)} a receber`);
    return partes.join(" · ");
  };

  const marcadas = useMemo(
    () =>
      [...grupos.vencidas, ...grupos.semana, ...grupos.depois].filter((conta) => {
        const chave = chaveDeAcao(conta);
        return chave !== null && selecionadas.has(chave);
      }),
    [grupos, selecionadas]
  );

  // O proximo vencimento que ainda nao venceu, de qualquer aba.
  const proximoVencimento = useMemo(() => {
    const datas = [...grupos.semana, ...grupos.depois]
      .map((conta) => conta.due_date)
      .sort();
    return datas[0] ?? null;
  }, [grupos]);

  const aPagarNaSemana = useMemo(
    () =>
      grupos.semana
        .filter((conta) => direcaoDaAgenda(conta.direction) === "expense")
        .reduce((total, conta) => total + Math.abs(Number(conta.amount)), 0),
    [grupos]
  );
  const aReceberQuantas = [...grupos.vencidas, ...grupos.semana, ...grupos.depois].filter(
    (conta) => direcaoDaAgenda(conta.direction) === "income"
  ).length;
  const vencidasAPagar = grupos.vencidas.filter(
    (conta) => direcaoDaAgenda(conta.direction) === "expense"
  ).length;

  useTituloDaTela("Contas Previstas", "O que vai sair e os gastos recorrentes", {
    migalha: true,
  });

  /**
   * A baixa que NAO e de fatura -- a conta de luz, o salario, a transferencia
   * prevista.
   *
   * O caminho da FATURA saiu daqui na HMO-310: a decisao ("precisa de conta
   * pagadora?", "precisa de `close` antes do `pay`?"), a sequencia das duas
   * escritas com o 409 no meio e o dialogo da conta pagadora moram em
   * `lib/pagamento-da-fatura.ts` e
   * `components/fatura/DialogoDePagamentoDaFatura.tsx`, para que a tela de
   * Despesas os use sem copiar uma linha.
   *
   * Esta funcao perdeu o parametro `contaPagadoraId` junto, e isso e a prova de
   * que a fatura nao passa mais por aqui: com ele opcional, um chamador que
   * esquecesse de passar a conta produziria um 400 em vez de um erro de
   * compilacao.
   */
  const darBaixa = async (conta: ScheduledTransaction) => {
    setAgindo(conta.id);
    try {
      const resposta = await fetch(`/api/scheduled-transactions/${conta.id}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // `today()` AQUI DENTRO, no clique (HMO-315): e a data em que o
        // dinheiro saiu que esta sendo gravada.
        body: JSON.stringify({ paid_date: today() }),
      });
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível dar baixa");
        return;
      }

      // A TRANSFERENCIA PREVISTA (HMO-172) ainda chega aqui, e ela tambem nao
      // muda o patrimonio: as duas pernas se anulam. A frase vem da lib em vez
      // de repetida em literal, para que ela e a do dialogo da fatura nao
      // divirjam -- foi justamente por estar escrita AQUI que ela quase nao
      // viajou junto com o pagamento da fatura.
      if (dados.is_transfer) {
        toast.success(dados.message ?? `${conta.description} paga`, {
          description: FRASE_DO_PATRIMONIO,
        });
      } else {
        // `dados.message` vem da rota, que e quem sabe a direcao de verdade (ela
        // le a precedencia ocorrencia -> regra -> expense). O fallback local usa
        // `conta.direction` da view, que diz a mesma coisa.
        toast.success(
          dados.message ??
            (conta.direction === "income"
              ? `${conta.description} recebida`
              : `${conta.description} paga`)
        );
      }

      await carregar();
    } catch (erro) {
      console.error(erro);
      toast.error("Erro ao dar baixa");
    } finally {
      setAgindo(null);
    }
  };

  /** A fatura precisa da conta pagadora antes da baixa; o resto nao. */
  const pedirBaixa = (conta: LinhaDaAgendaOuFatura) => {
    // OS TRES SABORES DE FATURA ENTRAM PELO MESMO CAMINHO: a aberta
    // sintetizada, a fechada que esta na agenda, e a previsao digitada que
    // alguem ligou ao elo (HMO-305). As tres precisam saber de onde o dinheiro
    // saiu antes de qualquer escrita, e e `decisaoDePagamentoDaFatura` quem
    // decide qual delas leva o `close` -- nada e materializado aqui.
    if (
      decisaoDePagamentoDaFatura(linhaParaPagarDaAgenda(conta))
        .precisaDeContaPagadora
    ) {
      setFaturaParaPagar(conta);
      return;
    }
    // SEM ID NAO SE MONTA URL. A fatura ABERTA sintetizada tem `id: null`
    // (HMO-227) e ja saiu no galho acima -- ela e sempre `natureza: "fatura"`,
    // porque nasce com a chave canonica em `notes`. Quem obriga a dizer isso
    // aqui e o `tsc`: `id` e o discriminante da uniao, e sem esta linha a baixa
    // compilaria montando `/api/scheduled-transactions/null/pay`.
    if (conta.id === null) return;
    void darBaixa(conta);
  };

  /**
   * Tira a conta da agenda, NO ALCANCE ESCOLHIDO (HMO-228).
   *
   * Antes esta funcao mandava um DELETE sem corpo, e a rota marcava aquela
   * ocorrencia como `skipped` e pronto. Quem queria apagar "a conta fixa"
   * perdia UM mes e recebia os outros de volta -- e o botao se chamava "Pular
   * este vencimento", que descrevia certo o que ele fazia e errado o que a
   * pessoa queria.
   *
   * Numa conta avulsa nao ha serie, entao nao ha o que perguntar: o dialogo nem
   * abre (ver `pedirExclusao`).
   */
  const apagarComAlcance = async (
    conta: ScheduledTransaction,
    alcanceEscolhido: Alcance
  ) => {
    setAgindo(conta.id);
    try {
      const resposta = await fetch(`/api/scheduled-transactions/${conta.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        // O alcance vai no CORPO, e nao num laco de ids aqui: um laco fica
        // aplicado pela metade quando a conexao cai, e meia serie alterada nao
        // tem como ser descoberta depois.
        body: JSON.stringify({ alcance: alcanceEscolhido }),
      });
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível apagar");
        return;
      }

      // A contagem do que ficou na agenda e o que torna a garantia visivel.
      const aviso = frasePreservadas({ preservadas: Number(dados.preservadas ?? 0) });
      toast.success(
        aviso
          ? `${dados.message ?? "Conta removida da agenda"} ${aviso}`
          : (dados.message ?? "Conta removida da agenda")
      );

      setContaParaApagar(null);
      await carregar();
    } catch (erro) {
      console.error(erro);
      toast.error("Erro ao apagar a conta");
    } finally {
      setAgindo(null);
    }
  };

  /**
   * Abre a pergunta -- ou nao abre, quando nao ha serie.
   *
   * Perguntar o alcance de uma conta avulsa faria a pessoa procurar a diferenca
   * entre tres opcoes que fazem a mesma coisa.
   */
  const pedirExclusao = (conta: ScheduledTransaction) => {
    if (!conta.recurring_rule_id) {
      void apagarComAlcance(conta, "apenas_esta");
      return;
    }
    setContaParaApagar(conta);
  };

  /** Abre o dialogo ja com os valores de hoje, para a pessoa corrigir um so. */
  const pedirEdicao = (conta: ScheduledTransaction) => {
    setFormEdicao({
      description: conta.description,
      amount: String(Number(conta.amount)),
    });
    setAlcance("apenas_esta");
    setContaParaEditar(conta);
  };

  /**
   * Grava a edicao no alcance escolhido (HMO-170).
   *
   * Quem decide quais linhas mudam e o servidor -- `lib/recorrencia-edicao.ts`
   * pelo `alcance` que vai aqui. A tela nao monta lista de ids: ela nem tem a
   * serie inteira carregada (a agenda vem filtrada por `status=open`), e montar
   * a lista aqui alteraria so o que esta na tela, deixando de fora os meses que
   * a pessoa nao rolou ate ver.
   */
  const salvarEdicao = async () => {
    const conta = contaParaEditar;
    if (!conta) return;

    const valor = Number(formEdicao.amount);
    if (!formEdicao.description.trim()) {
      toast.error("Informe a descrição");
      return;
    }
    if (!Number.isFinite(valor) || valor <= 0) {
      toast.error("Valor deve ser maior que zero");
      return;
    }

    setAgindo(conta.id);
    try {
      const resposta = await fetch(`/api/scheduled-transactions/${conta.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: formEdicao.description.trim(),
          amount: valor,
          alcance,
        }),
      });
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível alterar");
        return;
      }

      // A contagem do que ficou como estava e o que torna a garantia visivel:
      // "nunca muda o que ja passou" so tranquiliza quem VE o numero.
      const preservadas = Number(dados.preservadas ?? 0);
      toast.success(
        preservadas > 0
          ? `${dados.message} ${preservadas} anterior(es) ficaram como estavam.`
          : dados.message
      );

      setContaParaEditar(null);
      await carregar();
    } catch (erro) {
      console.error(erro);
      toast.error("Erro ao alterar a conta");
    } finally {
      setAgindo(null);
    }
  };

  const criarGastoFixo = async () => {
    if (!formFixo.description.trim() || !formFixo.amount || !formFixo.category_id) {
      toast.error("Preencha descrição, valor e categoria");
      return;
    }

    setAgindo("novo-fixo");
    try {
      const resposta = await fetch("/api/recurring-rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: formFixo.description,
          amount: Number(formFixo.amount),
          category_id: formFixo.category_id,
          account_id: formFixo.account_id || undefined,
          frequency: formFixo.frequency,
          due_day: formFixo.due_day ? Number(formFixo.due_day) : undefined,
          group_id: formFixo.group_id || undefined,
        }),
      });
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível criar o gasto fixo");
        return;
      }

      toast.success(
        dados.scheduled_created
          ? `Gasto fixo criado — ${dados.scheduled_created} vencimento(s) na agenda`
          : "Gasto fixo criado"
      );
      setDialogFixo(false);
      setFormFixo({
        description: "",
        amount: "",
        category_id: "",
        account_id: "",
        frequency: "monthly",
        due_day: "5",
        group_id: "",
      });
      await carregar();
    } catch (erro) {
      console.error(erro);
      toast.error("Erro ao criar o gasto fixo");
    } finally {
      setAgindo(null);
    }
  };

  const criarContaAvulsa = async () => {
    if (!formAvulsa.description.trim() || !formAvulsa.amount || !formAvulsa.category_id) {
      toast.error("Preencha descrição, valor e categoria");
      return;
    }

    setAgindo("nova-avulsa");
    try {
      const resposta = await fetch("/api/scheduled-transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          description: formAvulsa.description,
          amount: Number(formAvulsa.amount),
          category_id: formAvulsa.category_id,
          account_id: formAvulsa.account_id || undefined,
          due_date: formAvulsa.due_date,
        }),
      });
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível criar a conta");
        return;
      }

      toast.success("Conta prevista criada");
      setDialogAvulsa(false);
      setFormAvulsa({
        description: "",
        amount: "",
        category_id: "",
        account_id: "",
        due_date: today(),
      });
      await carregar();
    } catch (erro) {
      console.error(erro);
      toast.error("Erro ao criar a conta");
    } finally {
      setAgindo(null);
    }
  };

  /**
   * A linha da previsao gravada e da fatura sintetizada, na tabela padrao
   * (components/ds/DataTableShell): duas linhas no celular, sete colunas a
   * partir de `xl`.
   *
   * A PARCELA DO MYBANK NAO PASSA POR AQUI (HMO-386): ela tem desenho proprio
   * (`LinhaDaParcelaDoMyBank`), e quem escolhe e `desenharLinhas`. O tipo diz
   * isso -- `Exclude<..., ParcelaDevidaNaAgenda>` --, e e ele que impede o
   * galho de voltar para dentro desta funcao.
   *
   * E UMA FUNCAO, E NAO UM COMPONENTE DEFINIDO AQUI DENTRO: componente criado
   * no corpo da tela e um tipo novo a cada render, e o React remontaria todas
   * as linhas a cada caixa marcada (o foco do teclado sumiria no meio da
   * tabela). Pelo mesmo motivo o "comprovante aberto" mora na tela
   * (`anexoAberto`), e nao num `useState` da linha.
   */
  const linha = (conta: Exclude<LinhaDaAgendaOuFatura, ParcelaDevidaNaAgenda>) => {
    const vencida = conta.effective_status === "overdue";
    const dias = conta.days_until_due ?? 0;
    // A fatura ABERTA (HMO-227). Ela nao tem `id`, entao as tres acoes que
    // precisam de um nao sao oferecidas: alterar o valor de uma fatura
    // sintetizada nao teria onde ser gravado, pular nao tem linha para apagar e
    // o comprovante se pendura num `scheduled_transaction_id` que ainda nao
    // existe. Esconder e melhor que desabilitar: botao cinza faz a pessoa
    // procurar o que esta errado com a linha.
    const prevista = ehFaturaPrevista(conta);
    const chave = chaveDeAcao(conta);
    // A palavra muda com a DIRECAO (HMO-188). `direction` vem resolvido da view
    // (027): o cliente nao refaz o COALESCE, senao a copia esquecida aqui
    // mostraria o salario previsto com um botao de "pagar".
    const copia = copiaDaPrevisao(conta.direction);
    // O comprovante fica fechado por padrao: a lista existe para responder "o
    // que falta pagar", e um bloco de anexo por conta afogaria essa resposta.
    const anexosAbertos = !prevista && anexoAberto === conta.id;
    const origem = origemDaConta(conta);
    const categoria = prevista ? null : conta.category?.name ?? null;

    // O que a linha diz alem do nome. A fatura sintetizada nao tem categoria
    // -- a fatura INTEIRA nao tem uma (o `close` herda a da compra mais
    // recente so porque a coluna e NOT NULL).
    const detalhes = [
      categoria ? comAcento(categoria) : null,
      ehFatura(conta.notes) ? "fatura de cartão" : null,
      // O rotulo que diz que o valor pode ainda mudar. Sem ele a fatura aberta
      // e INDISTINGUIVEL da fechada nesta lista, e a diferenca e real: a
      // fatura aberta continua recebendo compras ate o fechamento.
      prevista ? "ainda em aberto" : null,
      // Sem este rotulo a receita prevista e INDISTINGUIVEL da conta a pagar:
      // mesmo formato, mesmo valor positivo, mesma tarja de vencimento.
      conta.direction === "income" ? "a receber" : null,
    ].filter(Boolean) as string[];

    return (
      <div key={chave ?? undefined} role="row" className={LINHA_DA_TABELA}>
        <div className="hidden xl:flex">{caixaDaLinha(chave, conta.description)}</div>

        <div className="order-1 flex min-w-0 flex-1 items-center gap-3 xl:order-none">
          <CategoryIconBox
            nome={prevista || ehFatura(conta.notes) ? "cartão de crédito" : categoria}
            nomeSecundario={conta.description}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-foreground">
              {comAcento(conta.description)}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              <span className="xl:hidden">
                {dataCurtaPorExtenso(conta.due_date)} · {origem.rotulo}
                {detalhes.length > 0 ? " · " : ""}
              </span>
              {detalhes.join(" · ")}
            </p>
          </div>
        </div>

        <div className="hidden text-sm text-foreground/80 tabular-nums xl:block">
          {dataCurtaPorExtenso(conta.due_date)}
        </div>

        {/* No celular a origem vai na segunda linha do texto (acima): a
            linha de baixo fica so com o prazo e a acao. */}
        <div className="hidden min-w-0 xl:block">
          <PilulaContornada
            className="max-w-full"
            icone={<origem.Icone className="h-3 w-3" aria-hidden="true" />}
          >
            <span className="truncate">{origem.rotulo}</span>
          </PilulaContornada>
        </div>

        <div className="order-4 max-xl:ml-11 xl:order-none">
          <PrazoDaConta vencida={vencida} dias={dias} />
        </div>

        <p className="order-2 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums xl:order-none">
          {moeda(Number(conta.amount))}
        </p>

        <div aria-hidden="true" className="order-3 h-0 basis-full xl:hidden" />

        {/*
          OS BOTOES COM NOME (avaliacao de UX, 12/2026). Eram cinco icones
          soltos (✓, lapis, corrente, pular, clipe) cujo significado so
          aparecia no `title` -- que no celular nunca aparece. Agora a acao
          principal diz o verbo, e as outras ficam num menu "Mais", cada uma
          com o nome escrito. Os mesmos handlers de antes.
        */}
        <div className="order-6 ml-auto flex items-center justify-end gap-1.5 xl:order-none xl:ml-0">
          <Button
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 rounded-full px-3 xl:h-9 border-primary-borda bg-primary-soft font-semibold text-primary hover:bg-primary-soft/70 hover:text-primary"
            onClick={() => pedirBaixa(conta)}
            disabled={agindo === chave || !online}
            title={
              prevista
                ? "Informei que paguei o cartão (escolher a conta)"
                : ehFatura(conta.notes)
                  ? "Pagar a fatura (escolher a conta)"
                  : copia.confirmar
            }
          >
            {agindo === chave ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Check className="h-4 w-4" />
            )}
            {conta.direction === "income" ? "Recebi" : "Paguei"}
          </Button>
          {!prevista ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 w-8 rounded-full p-0 text-muted-foreground xl:h-9 xl:w-9"
                  aria-label={`Mais ações para ${conta.description}`}
                  disabled={agindo === chave}
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-60">
                <DropdownMenuItem
                  disabled={!online}
                  onSelect={() => pedirEdicao(conta)}
                >
                  <Pencil className="mr-2 h-4 w-4" />
                  {conta.recurring_rule_id
                    ? "Alterar (só esta ou as próximas)"
                    : "Alterar esta conta"}
                </DropdownMenuItem>
                {/* Fatura e transferencia prevista ficam sem a opcao: elas
                    tem duas pernas e o estorno delas e o do `/pay`. A rota
                    recusa as duas tambem (lib/vinculo-da-prevista.ts). */}
                {!ehFatura(conta.notes) && conta.direction !== "transfer" && (
                  <DropdownMenuItem
                    disabled={!online}
                    onSelect={() =>
                      setContaParaVincular({
                        id: conta.id,
                        description: conta.description,
                      })
                    }
                  >
                    <Link2 className="mr-2 h-4 w-4" />
                    Já lancei: fundir com um lançamento
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  onSelect={() =>
                    setAnexoAberto((aberto) => (aberto === conta.id ? null : conta.id))
                  }
                >
                  <Paperclip className="mr-2 h-4 w-4" />
                  {anexosAbertos ? "Fechar comprovante" : "Comprovante"}
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={!online}
                  onSelect={() => pedirExclusao(conta)}
                  className="text-destructive focus:text-destructive"
                >
                  <SkipForward className="mr-2 h-4 w-4" />
                  {conta.recurring_rule_id
                    ? "Apagar (só esta, desta em diante, ou todas)"
                    : "Tirar esta conta da agenda"}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            // O lugar do menu, para o "Paguei" alinhar com as outras linhas.
            <span aria-hidden="true" className="hidden h-9 w-9 xl:block" />
          )}
        </div>

        {/* O componente so e montado quando abre: cada instancia faz uma
            chamada a API, e montar um por conta da lista dispararia dezenas de
            requisicoes para anexos que ninguem pediu para ver. */}
        {anexosAbertos && !prevista && (
          <div className="order-7 basis-full rounded-xl bg-muted p-3 xl:[grid-column:1/-1]">
            <Receipts alvo={{ scheduled_transaction_id: conta.id }} />
          </div>
        )}
      </div>
    );
  };

  /** A caixa da coluna ☐: soma as contas marcadas no rodape da tabela. */
  const caixaDaLinha = (chave: string | null, rotulo: string) =>
    chave ? (
      <input
        type="checkbox"
        className="h-4 w-4 cursor-pointer rounded border-border accent-primary"
        aria-label={`Selecionar ${rotulo}`}
        checked={selecionadas.has(chave)}
        onChange={() => alternarSelecao(chave)}
      />
    ) : null;

  const desenharLinhas = (contas: LinhaDaAgendaOuFatura[]) => (
    <div role="rowgroup">
      {contas.length === 0 ? null : (
        // `chaveDeAcao` e nao `conta.id`: a fatura sintetizada e a parcela do
        // MyBank vem com `id: null`, e duas delas na mesma secao dariam a
        // MESMA key -- o React reusaria uma linha no lugar da outra.
        //
        // A ESCOLHA DO DESENHO E AQUI, E NAO DENTRO DE `linha` (HMO-386).
        //
        // A parcela do MyBank e UMA linha desta lista -- e e por isso que
        // «Total a pagar» nao muda: ela continua vindo da agenda e continua
        // somada uma vez. O que ela nao pode e herdar as acoes daqui: todas
        // montariam a URL com o `id: null` que ela tem por construcao, e o
        // gesto dela e «avisar que paguei», que nao move dinheiro nenhum.
        // O porque de o bloco da divida ter saido desta tela esta no
        // cabecalho de `LinhaDaParcelaDoMyBank`.
        // A CONTA DE GRUPO DE OUTRO DONO E O TERCEIRO DESENHO (HMO-411), e
        // ela entra na MESMA lista e no MESMO «Total a pagar» -- o que muda
        // e so o gesto. Os quatro botoes da `linha` falham calados nela:
        // «dar baixa» responde 404 e «alterar»/«pular» voltam 200 sem
        // alterar nada. Ver lib/conta-de-grupo-na-agenda.ts.
        <>
          {contas.map((conta) =>
            ehParcelaDoMyBank(conta) ? (
              <LinhaDaParcelaDoMyBank
                key={chaveDeAcao(conta)}
                parcela={{ ...conta, description: comAcento(conta.description) }}
                valor={moeda(Number(conta.amount))}
                aoAvisar={carregar}
                online={online}
                icone={<CategoryIconBox icone={Landmark} tom="violeta" />}
                iconeDaOrigem={<Landmark className="h-3 w-3" aria-hidden="true" />}
                selecao={caixaDaLinha(chaveDeAcao(conta), conta.description)}
                dataNaTabela={dataCurtaPorExtenso(conta.due_date)}
              />
            ) : ehContaDeGrupoDeOutro(conta, meuUserId) ? (
              <LinhaDaContaDoGrupo
                key={chaveDeAcao(conta)}
                conta={
                  {
                    ...conta,
                    description: comAcento(conta.description),
                  } as ContaDeGrupoNaAgenda
                }
                valor={moeda(Number(conta.amount))}
                aoAvisar={carregar}
                online={online}
                icone={
                  <CategoryIconBox
                    nome={"category" in conta ? conta.category?.name : null}
                    nomeSecundario={conta.description}
                  />
                }
                iconeDaOrigem={<Home className="h-3 w-3" aria-hidden="true" />}
                selecao={caixaDaLinha(chaveDeAcao(conta), conta.description)}
                dataNaTabela={dataCurtaPorExtenso(conta.due_date)}
              />
            ) : (
              linha(conta)
            )
          )}
        </>
      )}
    </div>
  );

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-info" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* O titulo, a trilha e o subtitulo moram no cabecalho unico
          (`useTituloDaTela`, acima). Aqui so os dois botoes da tela: o
          contornado para o gasto fixo e o primario com as duas opcoes.
          Cadastrar precisa de rede: o formulario tem sete campos, e
          perde-los no botao Salvar e pior do que o botao apagado. */}
      <CtaDoCabecalho>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="hidden rounded-full bg-card sm:inline-flex"
            disabled={!online}
            onClick={() => setDialogFixo(true)}
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Gasto fixo
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button className="rounded-full" disabled={!online}>
                <Plus className="mr-1.5 h-4 w-4" />
                Nova conta
                <ChevronDown className="ml-1.5 h-4 w-4 opacity-80" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => aoAbrirDialogAvulsa(true)}>
                <Receipt className="mr-2 h-4 w-4" />
                Conta avulsa
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialogFixo(true)}>
                <Repeat className="mr-2 h-4 w-4" />
                Gasto fixo
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </CtaDoCabecalho>

      {/* Os dois formularios de cadastro, abertos pelos botoes acima. */}
          <Dialog open={dialogAvulsa} onOpenChange={aoAbrirDialogAvulsa}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Nova conta prevista</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Descrição *</Label>
                  <Input
                    value={formAvulsa.description}
                    onChange={(evento) =>
                      setFormAvulsa((atual) => ({ ...atual, description: evento.target.value }))
                    }
                    placeholder="IPTU parcela única"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Valor *</Label>
                    <CampoDeValor
                      value={formAvulsa.amount}
                      onChange={(amount) =>
                        setFormAvulsa((atual) => ({ ...atual, amount }))
                      }
                      aria-label="Valor da conta avulsa"
                    />
                  </div>
                  <div>
                    <Label>Vencimento *</Label>
                    <CampoDeData
                      value={formAvulsa.due_date}
                      onChange={(due_date) =>
                        setFormAvulsa((atual) => ({ ...atual, due_date }))
                      }
                      aria-label="Vencimento da conta avulsa"
                    />
                  </div>
                </div>
                <div>
                  <Label>Categoria *</Label>
                  <Select
                    value={formAvulsa.category_id}
                    onValueChange={(valor) =>
                      setFormAvulsa((atual) => ({ ...atual, category_id: valor }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {despesas.map((categoria) => (
                        <SelectItem key={categoria.id} value={categoria.id}>
                          {categoria.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Conta (opcional)</Label>
                  <Select
                    value={formAvulsa.account_id}
                    onValueChange={(valor) =>
                      setFormAvulsa((atual) => ({ ...atual, account_id: valor }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((conta) => (
                        <SelectItem key={conta.id} value={conta.id}>
                          {conta.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  className="w-full"
                  onClick={criarContaAvulsa}
                  disabled={agindo === "nova-avulsa"}
                >
                  {agindo === "nova-avulsa" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

          <Dialog open={dialogFixo} onOpenChange={setDialogFixo}>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Novo gasto fixo</DialogTitle>
              </DialogHeader>
              <div className="space-y-3">
                <div>
                  <Label>Descrição *</Label>
                  <Input
                    value={formFixo.description}
                    onChange={(evento) =>
                      setFormFixo((atual) => ({ ...atual, description: evento.target.value }))
                    }
                    placeholder="Aluguel"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label>Valor *</Label>
                    <CampoDeValor
                      value={formFixo.amount}
                      onChange={(amount) =>
                        setFormFixo((atual) => ({ ...atual, amount }))
                      }
                      aria-label="Valor da conta fixa"
                    />
                  </div>
                  <div>
                    <Label>Dia do vencimento</Label>
                    <Input
                      type="number"
                      min="1"
                      max="31"
                      value={formFixo.due_day}
                      onChange={(evento) =>
                        setFormFixo((atual) => ({ ...atual, due_day: evento.target.value }))
                      }
                    />
                  </div>
                </div>
                <div>
                  <Label>Frequência</Label>
                  <Select
                    value={formFixo.frequency}
                    onValueChange={(valor: RecurrenceFrequency) =>
                      setFormFixo((atual) => ({ ...atual, frequency: valor }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {FREQUENCIAS.map((frequencia) => (
                        <SelectItem key={frequencia.valor} value={frequencia.valor}>
                          {frequencia.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Categoria *</Label>
                  <Select
                    value={formFixo.category_id}
                    onValueChange={(valor) =>
                      setFormFixo((atual) => ({ ...atual, category_id: valor }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {despesas.map((categoria) => (
                        <SelectItem key={categoria.id} value={categoria.id}>
                          {categoria.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label>Conta (opcional)</Label>
                  <Select
                    value={formFixo.account_id}
                    onValueChange={(valor) =>
                      setFormFixo((atual) => ({ ...atual, account_id: valor }))
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent>
                      {accounts.map((conta) => (
                        <SelectItem key={conta.id} value={conta.id}>
                          {conta.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Gasto fixo compartilhado: o aluguel dividido com a esposa, a
                    internet da casa. As tabelas do 005 sempre tiveram group_id
                    e a API sempre aceitou -- faltava este seletor, e sem ele
                    toda regra nascia pessoal e invisivel para os outros
                    membros. So aparece para quem tem grupo. */}
                {gruposDespesa.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1">
                      <Label>Dividir com um grupo (opcional)</Label>
                      <Dica rotulo="Sobre dividir com um grupo">
                        Os membros do grupo passam a ver esta conta na agenda
                        deles — sem enxergar o resto das suas contas.
                      </Dica>
                    </div>
                    <Select
                      value={formFixo.group_id || "pessoal"}
                      onValueChange={(valor) =>
                        setFormFixo((atual) => ({
                          ...atual,
                          group_id: valor === "pessoal" ? "" : valor,
                        }))
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Só meu" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pessoal">Só meu</SelectItem>
                        {gruposDespesa.map((grupo) => (
                          <SelectItem key={grupo.id} value={grupo.id}>
                            {grupo.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <Button
                  className="w-full"
                  onClick={criarGastoFixo}
                  disabled={agindo === "novo-fixo"}
                >
                  {agindo === "novo-fixo" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Salvar
                </Button>
              </div>
            </DialogContent>
          </Dialog>

      {estado === "do-aparelho" && (
        <FaixaDadoDoAparelho
          guardadoEm={guardadoEm}
          soLeitura
          // `() => carregar(true)` -- O BOTAO QUE FURA O CACHE (HMO-477).
          //
          // Sem o `true` as seis releituras voltam das MESMAS copias do
          // NetworkFirst (sete dias), com a mesma faixa e o mesmo momento: um
          // botao que nao muda nada. E a seta nao e estilo -- a faixa liga a
          // prop direto no `onClick`, e `aoTentarDeNovo={carregar}` passaria o
          // `MouseEvent` como `semCopia`, que e truthy: as seis leituras
          // furariam o cache em TODA releitura (confirmar, pagar fatura, criar
          // avulsa, mexer em regra fixa), apagando a leitura offline da tela
          // mais pesada do app -- que e justamente onde ela mais serve.
          aoTentarDeNovo={() => carregar(true)}
        />
      )}

      {estado === "sem-rede" ? (
        // SEM `true`, ao contrario da faixa: `sem-rede` significa que nao ha
        // copia no aparelho, entao nao ha cache para furar e a tentativa normal
        // ja vai na rede. A seta continua obrigatoria, pelo `MouseEvent`.
        <PainelSemRede
          oQue="as contas previstas"
          aoTentarDeNovo={() => carregar()}
        />
      ) : estado === "erro-do-servidor" ? (
        // SEM `true` pelo motivo de cima: o servidor RESPONDEU (500), e
        // resposta de erro nao vira copia no cache.
        <PainelErroDoServidor
          oQue="as contas previstas"
          aoTentarDeNovo={() => carregar()}
        />
      ) : (
        <>
      {/* LINHA 1: o Hero "Total a pagar" e a faixa de KPIs. Os numeros sao os
          mesmos quatro cartoes de antes (`totais` e `custoFixo`), com as
          mesmas guardas de leitura (`podeMostrarNumero`). No celular os dois
          empilham (grid-cols-1 explicito: sem ele o `grid` estoura a largura
          e a pagina ganha scroll horizontal). */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[5fr_7fr]">
        <HeroCobaltCard
          titulo="Total a pagar"
          // "Proximos meses incluidos": a soma e de TODA a agenda em aberto
          // (vencidas + semana + depois), e nao so do mes corrente.
          selo={<SeloDoHero>Próx. meses incluídos</SeloDoHero>}
          valor={
            podeMostrarNumero(estado) ? (
              moeda(totais.aPagar)
            ) : (
              <NumeroIndisponivel />
            )
          }
          rodape={
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-1.5">
                <Repeat className="h-3.5 w-3.5" aria-hidden="true" />
                Custo fixo mensal
              </span>
              {/* Estado proprio: este numero vem de outro endereco, e pode
                  faltar com a agenda presente (ou o contrario). */}
              <span className="font-semibold text-hero-foreground">
                {podeMostrarNumero(estadoDoResumo) ? (
                  moeda(custoFixo)
                ) : (
                  <NumeroIndisponivel />
                )}
              </span>
            </div>
          }
        />
        <KpiDividerStrip
          className="h-full"
          itens={[
            {
              // "(todos os meses)": o atraso nao respeita o mes da tela.
              // So a perna de despesa: receita atrasada e atraso de QUEM
              // PAGA voce, nao divida sua.
              rotulo: "Em atraso (todos os meses)",
              ponto: "negativo",
              tom: totais.vencidoAPagar > 0 ? "negativo" : "neutro",
              valor: podeMostrarNumero(estado) ? (
                moeda(totais.vencidoAPagar)
              ) : (
                <NumeroIndisponivel />
              ),
              nota: podeMostrarNumero(estado)
                ? `${vencidasAPagar} ${vencidasAPagar === 1 ? "conta" : "contas"}`
                : undefined,
            },
            {
              // O contrapeso: sem ele, separar as direcoes faria a receita
              // prevista sumir da tela. `vencidoAReceber` aparece como nota,
              // e nao como numero vermelho.
              rotulo: "Total a receber",
              ponto: "positivo",
              tom: "positivo",
              valor: podeMostrarNumero(estado) ? (
                moeda(totais.aReceber)
              ) : (
                <NumeroIndisponivel />
              ),
              nota: !podeMostrarNumero(estado)
                ? undefined
                : totais.vencidoAReceber > 0
                  ? `${moeda(totais.vencidoAReceber)} já venceu`
                  : `${aReceberQuantas} ${aReceberQuantas === 1 ? "prevista" : "previstas"}`,
            },
            {
              rotulo: "Próximos 7 dias",
              ponto: "primario",
              valor: podeMostrarNumero(estado) ? (
                moeda(aPagarNaSemana)
              ) : (
                <NumeroIndisponivel />
              ),
              nota: podeMostrarNumero(estado)
                ? `${grupos.semana.length} ${grupos.semana.length === 1 ? "conta" : "contas"}`
                : undefined,
            },
          ]}
        />
      </div>

      {/* ------------------------------------------------------------------
          A FATURA QUE NAO TEM VENCIMENTO PARA CALCULAR (HMO-227)

          Sem `due_day` no cadastro do cartao, `card_invoice_due_date()` devolve
          NULL e nao existe data de vencimento. As duas saidas faceis erram, e
          cada uma do seu jeito:

            - cair num padrao ("vence dia 10") poria na tela uma data que o
              banco nao calculou, e a pessoa pagaria no dia errado por causa de
              um chute do app;
            - omitir em silencio e o defeito desta issue de volta -- a fatura
              nao aparece em Contas a Pagar --, agora com o app TENDO os dados
              para avisar e nao avisando.

          Entao a tela diz o que `POST /api/card-invoices/close` ja responde em
          400, com o link para o lugar onde se conserta. O VALOR aparece: ele e
          o que torna o aviso acionavel ("tem R$ 1.240 de fatura sem data"), e
          vem da mesma leitura que as linhas -- sem rede nao ha bloco nenhum,
          porque sem rede `semVencimento` fica `null`.
          ------------------------------------------------------------------ */}
      {/* ------------------------------------------------------------------
          O LADO DO DEVEDOR DO MYBANK: A LINHA ESTA NA AGENDA, E O BLOCO NAO
          ESTA MAIS AQUI (HMO-371, consertado na HMO-386)

          A HMO-371 pos nesta tela um bloco «Parcelas do MyBank» com a divida
          inteira. A HMO-372 fundiu a mesma divida na AGENDA (leitura 1 de 7),
          recortada pela janela da pagina. O resultado era a mesma parcela
          desenhada DUAS vezes na mesma tela -- medido em producao: a descricao
          aparecia 4 vezes com 2 parcelas em janela.

          O bloco foi para `/dashboard/mybank`, que e onde a divida INTEIRA
          (fora da janela, 25 parcelas ate 2028 no caso que a HMO-381 mediu) faz
          sentido, e a linha da agenda ganhou o gesto que so o bloco tinha
          (`LinhaDaParcelaDoMyBank`).

          O QUE NAO MUDOU, E E O CONTROLE NEGATIVO DESTA ISSUE: «Total a pagar».
          A parcela continua vindo da agenda e continua somada UMA vez -- a
          outra saida possivel (tirar a linha da agenda) a faria DESCER, e essa
          e a direcao em que quem olha gasta o que nao tem.

          O auto-emprestimo nao passa por nada disso: ele ja esta na agenda como
          transferencia prevista, e a view `mybank_due_entries` (053) o exclui de
          proposito -- somar os dois mostraria a mesma parcela duas vezes.
          ------------------------------------------------------------------ */}

      {semVencimento !== null && semVencimento.length > 0 && (
        <Card className="border-warning/40">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <AlertCircle className="h-4 w-4 text-warning" />
              Fatura de cartão sem data de vencimento
            </CardTitle>
            <CardDescription>
              Configure o dia de vencimento do cartão para a fatura aparecer
              aqui como conta a pagar. Sem ele não há data para calcular, e o
              app não inventa uma.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {semVencimento.map((cartao) => (
              <div
                key={`${cartao.account_id}|${cartao.invoice_month}`}
                className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-0"
              >
                <div>
                  <p className="font-medium text-foreground">
                    {cartao.account_name ?? "Cartão de crédito"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    fatura de {cartao.invoice_month.slice(5, 7)}/
                    {cartao.invoice_month.slice(0, 4)}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-semibold text-foreground">
                    {podeMostrarNumero(estado) ? (
                      moeda(Number(cartao.total))
                    ) : (
                      <NumeroIndisponivel />
                    )}
                  </p>
                  {/* Para a LISTA de cartoes, e nao para /cartoes/<id>: o
                      formulario que grava `due_day` e o dialogo de edicao da
                      lista. A tela de um cartao so mostra a fatura -- mandar a
                      pessoa para lá a deixaria olhando o mesmo aviso de novo,
                      sem campo nenhum para preencher. */}
                  <Button size="sm" variant="outline" asChild>
                    <Link href="/dashboard/cartoes">Configurar</Link>
                  </Button>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* ------------------------------------------------------------------
          A TABELA PADRAO: abas Vencidas | Proximos 7 dias | Mais adiante
          sobre as MESMAS tres listas de antes (`grupos`), busca, agrupamento
          e as sete colunas a partir de `xl`. No celular cada conta vira um
          bloco de duas linhas -- sem rolagem horizontal.

          As tres frases de vazio continuam dependendo de `podeAfirmarVazio`.
          A primeira delas, "Nada em atraso.", e a razao desta tela ter ficado
          fora do precache ate a HMO-145: dita sem dado, ela e o app afirmando
          que voce nao deve nada.
          ------------------------------------------------------------------ */}
      <DataTableShell
        quebra="xl"
        colunas="20px minmax(0,1fr) 108px 150px 104px 116px 176px"
        aria-label="Contas previstas"
      >
        <DataTableToolbar
          esquerda={
            <SegmentedTabs
              rotulo="Contas por prazo"
              valor={aba}
              aoMudar={(valor) => {
                setAbaEscolhida(valor);
                setSelecionadas(new Set());
              }}
              opcoes={[
                {
                  valor: "vencidas",
                  rotulo: "Vencidas",
                  contagem: grupos.vencidas.length,
                  ponto: grupos.vencidas.length > 0 ? "coral" : undefined,
                },
                {
                  valor: "semana",
                  rotulo: (
                    <>
                      <span className="sm:hidden">7 dias</span>
                      <span className="hidden sm:inline">Próximos 7 dias</span>
                    </>
                  ),
                  contagem: grupos.semana.length,
                },
                {
                  valor: "depois",
                  rotulo: (
                    <>
                      <span className="sm:hidden">Adiante</span>
                      <span className="hidden sm:inline">Mais adiante</span>
                    </>
                  ),
                  contagem: grupos.depois.length,
                },
              ]}
            />
          }
          direita={
            <>
              <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-none">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Buscar conta..."
                  aria-label="Buscar conta"
                  className="h-9 rounded-full bg-faixa pl-9"
                />
              </div>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="h-9 rounded-full">
                    <span className="text-muted-foreground">Agrupar:</span>
                    <span className="ml-1 font-semibold">
                      {ROTULO_DO_AGRUPAMENTO[agrupamento]}
                    </span>
                    <ChevronDown className="ml-1 h-4 w-4 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {(Object.keys(ROTULO_DO_AGRUPAMENTO) as Agrupamento[]).map((opcao) => (
                    <DropdownMenuItem key={opcao} onSelect={() => setAgrupamento(opcao)}>
                      <Check
                        className={`mr-2 h-4 w-4 ${opcao === agrupamento ? "opacity-100" : "opacity-0"}`}
                      />
                      {ROTULO_DO_AGRUPAMENTO[opcao]}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          }
        />

        <DataTableHead
          celulas={[
            {
              rotulo: (
                <input
                  type="checkbox"
                  className="h-4 w-4 cursor-pointer rounded border-border accent-primary"
                  aria-label="Selecionar todas desta aba"
                  checked={
                    contasDaAba.length > 0 &&
                    contasDaAba.every((conta) => {
                      const chave = chaveDeAcao(conta);
                      return chave !== null && selecionadas.has(chave);
                    })
                  }
                  onChange={(e) => {
                    const marcar = e.target.checked;
                    setSelecionadas(() => {
                      if (!marcar) return new Set();
                      return new Set(
                        contasDaAba
                          .map((conta) => chaveDeAcao(conta))
                          .filter((chave): chave is string => chave !== null)
                      );
                    });
                  }}
                />
              ),
            },
            { rotulo: "Conta" },
            { rotulo: "Vencimento" },
            { rotulo: "Origem" },
            { rotulo: aba === "vencidas" ? "Atraso" : "Prazo" },
            { rotulo: "Valor", alinhar: "direita" },
            { rotulo: "Ação", alinhar: "direita" },
          ]}
        />

        {contasDaAba.length === 0 ? (
          <DataTableEmpty>
            {busca.trim()
              ? `Nenhuma conta com “${busca.trim()}” nesta aba.`
              : aba === "vencidas"
                ? podeAfirmarVazio(estado)
                  ? "Nada em atraso."
                  : "Não dá para conferir o que está em atraso agora."
                : aba === "semana"
                  ? podeAfirmarVazio(estado)
                    ? "Nenhuma conta vence nesta semana."
                    : "Não dá para conferir a semana agora."
                  : podeAfirmarVazio(estado)
                    ? "Nada previsto no período."
                    : "Não dá para conferir o período agora."}
          </DataTableEmpty>
        ) : (
          blocosDaTabela.map((bloco) => (
            <div key={bloco.chave} role="rowgroup">
              {agrupamento !== "nenhum" && (
                <DataTableGroup titulo={bloco.titulo} resumo={resumoDe(bloco.contas)} />
              )}
              {desenharLinhas(bloco.contas)}
            </div>
          ))
        )}

        <DataTableFooter
          acao={
            <Link
              href="/dashboard/cash-flow"
              className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-primary hover:underline"
            >
              Ver agenda completa
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          }
        >
          {marcadas.length > 0 ? (
            <span className="flex flex-wrap items-center gap-x-2">
              <span className="font-medium text-foreground">
                {marcadas.length} {marcadas.length === 1 ? "selecionada" : "selecionadas"} ·{" "}
                {resumoDe(marcadas).split(" · ").slice(1).join(" · ")}
              </span>
              <button
                type="button"
                className="text-primary hover:underline"
                onClick={() => setSelecionadas(new Set())}
              >
                Limpar
              </button>
            </span>
          ) : (
            <>
              Exibindo {contasDaAba.length}{" "}
              {aba === "vencidas"
                ? contasDaAba.length === 1
                  ? "vencida"
                  : "vencidas"
                : contasDaAba.length === 1
                  ? "conta"
                  : "contas"}
              {proximoVencimento && (
                <>
                  {" · "}Próximo vencimento:{" "}
                  <span className="font-medium text-foreground">
                    {dataCurtaPorExtenso(proximoVencimento)}
                  </span>
                </>
              )}
            </>
          )}
        </DataTableFooter>
      </DataTableShell>

      {rules.length > 0 && (
        <Superficie className="overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-4 py-4 sm:px-6">
            <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
              Gastos fixos ativos
              <span className="text-sm font-normal text-muted-foreground">({rules.length})</span>
            </h2>
            <span className="text-sm text-muted-foreground tabular-nums">
              {podeMostrarNumero(estadoDoResumo) ? `${moeda(custoFixo)} / mês` : null}
            </span>
          </div>
          <div className="border-t border-divisoria">
            {rules.map((regra) => (
              <div
                key={regra.id}
                className="flex items-center justify-between gap-3 border-b border-divisoria px-4 py-3 last:border-b-0 sm:px-6"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <CategoryIconBox
                    nome={regra.category?.name}
                    nomeSecundario={regra.description}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-foreground">
                      {comAcento(regra.description)}
                    </p>
                    <p className="truncate text-xs text-muted-foreground">
                      {FREQUENCIAS.find((f) => f.valor === regra.frequency)?.rotulo ?? regra.frequency}
                      {regra.due_day ? ` · dia ${regra.due_day}` : ""}
                      {regra.category ? ` · ${comAcento(regra.category.name)}` : ""}
                    </p>
                  </div>
                </div>
                <p className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
                  {moeda(Number(regra.amount))}
                </p>
              </div>
            ))}
          </div>
        </Superficie>
      )}
        </>
      )}

      {/* Pagamento de fatura: a unica baixa que pergunta algo antes (HMO-149).
          A fatura nao e um gasto novo -- a compra ja foi o gasto. O que falta
          saber e DE ONDE o dinheiro saiu, e nao havia como adivinhar: e por
          isso que a baixa antiga lancava tudo no proprio cartao e contava a
          despesa duas vezes.

          O DIALOGO MORA EM `components/fatura/` desde a HMO-310, com a decisao
          e a sequencia das escritas em `lib/pagamento-da-fatura.ts`: a tela de
          Despesas vai pagar fatura pelo MESMO caminho, e um segundo tratamento
          do 409 do `close` seria a segunda implementacao da de-duplicacao.

          O valor e o vencimento vao JA FORMATADOS (`moeda`, `dataCurta`), e
          `hoje` vai como FUNCAO -- nao como string (HMO-315). Quem tem o fuso
          continua sendo a tela; o que mudou e QUANDO ela e lida: uma string
          seria lida neste render, e o dialogo grava o `paid_date` da fatura no
          clique de Confirmar, que pode ser do dia seguinte. O tipo da prop
          (`() => string`) e o que impede a volta: passar uma data congelada
          aqui deixou de compilar. */}
      <DialogoDeVincularLancamento
        prevista={contaParaVincular}
        aoFechar={() => setContaParaVincular(null)}
        aoVincular={carregar}
      />

      <DialogoDePagamentoDaFatura
        linha={
          faturaParaPagar
            ? {
                ...linhaParaPagarDaAgenda(faturaParaPagar),
                id: faturaParaPagar.id,
                description: faturaParaPagar.description,
              }
            : null
        }
        valorFormatado={
          faturaParaPagar ? moeda(Number(faturaParaPagar.amount)) : ""
        }
        valor={faturaParaPagar ? Number(faturaParaPagar.amount) : null}
        vencimentoFormatado={
          faturaParaPagar ? dataCurta(faturaParaPagar.due_date) : ""
        }
        hoje={today}
        aoFechar={() => setFaturaParaPagar(null)}
        aoPagar={carregar}
      />

      {/* ALTERAR UMA OCORRENCIA, E ATE ONDE (HMO-170) */}
      <Dialog
        open={contaParaEditar !== null}
        onOpenChange={(aberto) => !aberto && setContaParaEditar(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar conta prevista</DialogTitle>
          </DialogHeader>

          {contaParaEditar && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edicao-descricao">Descrição</Label>
                <Input
                  id="edicao-descricao"
                  value={formEdicao.description}
                  onChange={(e) =>
                    setFormEdicao((f) => ({ ...f, description: e.target.value }))
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="edicao-valor">Valor</Label>
                <CampoDeValor
                  id="edicao-valor"
                  value={formEdicao.amount}
                  onChange={(amount) => setFormEdicao((f) => ({ ...f, amount }))}
                />
              </div>

              {/* A escolha so existe quando ha serie. Numa conta avulsa nao ha
                  "proximas", e oferecer a pergunta faria a pessoa procurar uma
                  diferenca entre duas opcoes que fazem a mesma coisa. */}
              {contaParaEditar.recurring_rule_id ? (
                <div className="space-y-2 rounded-lg border border-border p-3">
                  <Label>Esta alteração vale para</Label>
                  {/* As opcoes e o texto saem de `lib/alcance-na-tela.ts`, o
                      mesmo modulo que o dialogo compartilhado usa: a pergunta e
                      a MESMA nas tres telas, e duas copias do texto
                      divergiriam na primeira correcao. Foi assim que o terceiro
                      alcance (`todas`) chegou aqui sem ser escrito duas vezes. */}
                  <Select
                    value={alcance}
                    onValueChange={(v) => setAlcance(v as AlcanceDaEdicao)}
                  >
                    <SelectTrigger id="edicao-alcance">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {opcoesDeAlcance({
                        tipo: "conta_fixa",
                        acao: "alterar",
                        ancora: dataCurta(contaParaEditar.due_date),
                      }).map((o) => (
                        <SelectItem key={o.valor} value={o.valor}>
                          {o.rotulo}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    {consequenciaNaTela(
                      alcance,
                      opcoesDeAlcance({
                        tipo: "conta_fixa",
                        acao: "alterar",
                        ancora: dataCurta(contaParaEditar.due_date),
                      })
                    )}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Conta avulsa: a alteração vale só para ela.
                </p>
              )}

              <Button
                className="w-full"
                disabled={agindo === contaParaEditar.id}
                onClick={salvarEdicao}
              >
                {agindo === contaParaEditar.id && (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                )}
                Salvar alteração
              </Button>

              {/* Os nomes com que a conta fixa chega do banco (090). */}
              {contaParaEditar.recurring_rule_id && (
                <ApelidosDaContaFixa regraId={contaParaEditar.recurring_rule_id} />
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* A PERGUNTA DO ALCANCE NA EXCLUSAO (HMO-228).
          O mesmo componente que a lista de Lancamentos e a tela do cartao usam
          -- uma pergunta, um texto, tres telas. */}
      {contaParaApagar && (
        <DialogoDeAlcance
          aberto
          aoFechar={() => setContaParaApagar(null)}
          tipo="conta_fixa"
          acao="apagar"
          ancora={dataCurta(contaParaApagar.due_date)}
          salvando={agindo === contaParaApagar.id}
          aoConfirmar={(escolhido) =>
            apagarComAlcance(contaParaApagar, escolhido)
          }
        />
      )}
    </div>
  );
}
