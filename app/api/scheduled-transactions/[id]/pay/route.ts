// POST   /api/scheduled-transactions/{id}/pay   da baixa: vira transacao real
// DELETE /api/scheduled-transactions/{id}/pay   estorna a baixa
//
// Este e o unico ponto em que uma conta prevista vira dinheiro de verdade.
// Duas coisas importam aqui:
//
// 1. O saldo da conta e os saldos do grupo sao mantidos por TRIGGER em
//    financial_transactions (update_account_balance, sync_transaction_with_group,
//    auto_create_group_transaction). Entao a baixa so precisa inserir a
//    transacao - refazer a divisao do grupo na mao, como faz a rota antiga de
//    personal-finance, criaria split em dobro.
//
// 2. Nao ha transacao de banco entre os dois passos (o supabase-js fala
//    PostgREST, uma requisicao por vez). A ordem foi escolhida para que a
//    falha no meio seja a menos ruim: primeiro cria a transacao, depois marca
//    a conta como paga. Se o segundo passo falhar, a transacao criada e
//    apagada em seguida - e o pior caso vira "nao deu baixa", que o usuario
//    ve e refaz, em vez de "conta marcada como paga sem dinheiro nenhum
//    lancado", que ninguem percebe.
//
// 3. FATURA DE CARTAO NAO E DESPESA (HMO-149). Quando a conta prevista e a
//    fatura de um cartao, pagar nao gasta: a compra ja foi a despesa. A baixa
//    grava DUAS pernas 'transfer' -- o dinheiro sai da conta pagadora e a
//    divida do cartao e quitada. O porque de cada decisao esta em
//    lib/card-invoice.ts, junto dos testes. Aqui fica so a sequencia de
//    escrita, que tem tres passos em vez de dois e por isso um desfazimento
//    a mais.
//
// 4. A PARCELA DO MYBANK FECHA O CICLO AQUI (HMO-382). Quando a transferencia
//    prevista carrega `notes = mybank:<id da parcela>`, esta baixa e o unico
//    lugar do app que leva aquela parcela a `paid` -- o PATCH de
//    /api/mybank/installments/[id] recusa `paid` no auto-emprestimo de
//    proposito, porque aceitar lá deixaria o emprestimo quitado sem nada ter
//    saido da conta. O estorno (DELETE) devolve a parcela a `pending`, e e o
//    PRIMEIRO passo dele: desfazer a parcela nao move dinheiro, entao falhar
//    ali nao deixa nenhum estado intermediario.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import { getServiceId, valorComSinal } from "@/lib/services/scheduled";
import { isIsoDate, today } from "@/lib/recurrence";
import {
  faturaDaChave,
  validarContaPagadora,
  mensagemContaPagadora,
  pernasDoPagamentoDeFatura,
} from "@/lib/card-invoice";
import {
  validarBaixaDeTransferencia,
  mensagemDaBaixaDeTransferencia,
} from "@/lib/transferencia";
import {
  emprestimoFicouQuitado,
  parcelaDaChaveDoMyBank,
  parcelaSegueABaixaDaPrevisao,
  parcelaSegueAoEstornoDaPrevisao,
  patchDaQuitacaoDoEmprestimo,
  patchDoEstornoDaParcela,
} from "@/lib/emprestimo-do-mybank";
import { baixaDaTransferenciaPrevista } from "@/lib/services/baixa-da-transferencia-prevista";
import { categoriaReservada } from "@/lib/services/categoria-reservada";
import {
  CATEGORIAS_DO_PAGAMENTO_PARCIAL,
  categoriaDoPapel,
  chaveEncargo,
  chaveRestante,
  planoDoPagamentoParcial,
  type TipoDeCategoriaDoParcial,
} from "@/lib/pagamento-parcial-da-fatura";
import {
  ehContaDoFechamento,
  MENSAGEM_DA_CONTA_DO_FECHAMENTO,
} from "@/lib/conta-do-fechamento";
import {
  ehContaDoMesDaPessoa,
  registrarAcertoComPessoa,
} from "@/lib/services/acerto-com-pessoa";

export async function POST(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    const body = await request.json().catch(() => ({}));
    const paid_date = body.paid_date ?? today();
    // A conta de luz quase nunca fecha no valor previsto: a baixa aceita o
    // valor real e mantem o previsto na linha, para o relatorio de desvio.
    const valorPago = body.amount != null ? Math.abs(Number(body.amount)) : null;

    if (!isIsoDate(paid_date)) {
      return NextResponse.json(
        { error: "Data de pagamento deve estar no formato AAAA-MM-DD" },
        { status: 400 }
      );
    }

    if (valorPago != null && !(valorPago > 0)) {
      return NextResponse.json(
        { error: "Valor pago deve ser maior que zero" },
        { status: 400 }
      );
    }

    const { data: conta } = await supabase
      .from("scheduled_transactions")
      .select("*, recurring_rule:recurring_rules(transaction_type)")
      .eq("id", params.id)
      .eq("user_id", user.id)
      .single();

    if (!conta) {
      return NextResponse.json(
        { error: "Conta prevista não encontrada" },
        { status: 404 }
      );
    }

    // A CONTA DO MES DE UMA PESSOA (091, RN026.4) nao leva a baixa comum: a
    // linha paga ficaria para tras e a proxima despesa do mes criaria outra.
    // O "Receber" ou "Pagar" dela e o acerto com a pessoa, no mes da conta: o
    // dinheiro entra (ou sai) na conta da linha, e o banco refaz a conta do mes
    // -- ela some, ou diminui quando o valor pago e menor.
    if (ehContaDoMesDaPessoa(conta)) {
      const recebi = conta.transaction_type === "income";
      const acerto = await registrarAcertoComPessoa(supabase, user.id, {
        pessoaId: conta.pessoa_id,
        sentido: recebi ? "recebi" : "paguei",
        valor: valorPago ?? Number(conta.amount),
        data: paid_date,
        mes: String(conta.competencia_da_pessoa).slice(0, 7),
        contaId: body.payment_account_id ?? conta.account_id ?? null,
      });
      if (!acerto.ok) {
        return NextResponse.json({ error: acerto.erro }, { status: acerto.status });
      }
      return NextResponse.json({
        message: recebi ? "Recebimento confirmado" : "Pagamento confirmado",
        scheduled: null,
        transaction: acerto.transacao,
        direction: recebi ? "income" : "expense",
      });
    }

    // A conta do fechamento do grupo se quita pelo acerto (068, RN019).
    if (ehContaDoFechamento(conta)) {
      return NextResponse.json(
        { error: MENSAGEM_DA_CONTA_DO_FECHAMENTO },
        { status: 409 }
      );
    }

    if (conta.status === "paid") {
      return NextResponse.json(
        { error: "Esta conta já foi paga" },
        { status: 409 }
      );
    }

    if (conta.status === "cancelled") {
      return NextResponse.json(
        { error: "Esta conta foi cancelada" },
        { status: 409 }
      );
    }

    const serviceId = await getServiceId(supabase);
    if (!serviceId) {
      return NextResponse.json(
        { error: "Serviço de finanças pessoais não encontrado" },
        { status: 404 }
      );
    }

    // ---------------------------------------------------------------
    // Caminho da fatura de cartao: transferencia, nao despesa (HMO-149)
    // ---------------------------------------------------------------
    // A deteccao e pela chave canonica em `notes`, nunca pelo tipo da conta.
    // A assinatura cobrada no cartao tambem tem `account_id` de cartao, e
    // pagar aquela conta com o cartao e despesa de verdade -- detectar por
    // `account_type` faria toda assinatura de cartao desaparecer do relatorio.
    const fatura = faturaDaChave(conta.notes);
    if (fatura) {
      return await pagarFatura({
        supabase,
        userId: user.id,
        serviceId,
        conta,
        cartaoId: fatura.accountId,
        contaPagadoraId: body.payment_account_id,
        valorPago,
        paid_date,
        scheduledId: params.id,
        mes: fatura.mes,
        // So `true` liga: pagar a menos sem pedir nada e o comportamento de
        // antes, e um "true" em texto vindo de outro cliente nao deve mover
        // divida de mes por acidente.
        levarRestante: body.levar_restante === true,
        encargo:
          body.encargo != null && body.encargo !== "" ? Number(body.encargo) : null,
      });
    }

    // A DIRECAO: OCORRENCIA, DEPOIS REGRA, DEPOIS 'expense' (HMO-188, 027)
    //
    // Antes da 027 esta linha era `conta.recurring_rule?.transaction_type ??
    // "expense"`, e o `??` era um caminho de perda silenciosa: uma previsao
    // AVULSA nao tem regra, entao ela caia sempre em 'expense'. Enquanto a unica
    // tela que criava avulsa era /dashboard/bills (so conta a pagar) isso nao
    // machucava. Com a tela de receita podendo criar uma receita prevista,
    // confirmar o recebimento de R$ 7.000 gravaria `-7000`: o salario entrando
    // TIRANDO dinheiro da conta, com valor, descricao e categoria certos, e a
    // tela dizendo que deu tudo certo.
    //
    // A ocorrencia vem PRIMEIRO porque ela e a excecao deliberada -- um mes em
    // que a regra de despesa virou estorno, por exemplo. A regra vem depois
    // porque e ela que manda nas ocorrencias geradas por ela (editar a regra
    // reaponta as futuras, e uma copia por ocorrencia congelaria a antiga). O
    // 'expense' final so alcanca linha anterior a 027 cujo backfill nao pegou.
    //
    // A MESMA precedencia esta na coluna `direction` de
    // `scheduled_transactions_effective`, que e o que as telas leem. As duas tem
    // de concordar: se divergirem, a tela mostra "a receber" e a baixa grava
    // despesa.
    const tipo =
      conta.transaction_type ??
      conta.recurring_rule?.transaction_type ??
      "expense";

    // ---------------------------------------------------------------
    // Caminho da transferencia recorrente: DUAS pernas (HMO-172)
    // ---------------------------------------------------------------
    // Vem DEPOIS da deteccao de fatura e ANTES da baixa comum, e as duas
    // posicoes importam.
    //
    // Depois da fatura: pagar fatura tambem e uma transferencia, mas a chave
    // canonica em `notes` carrega o cartao e a conta pagadora vem do CORPO do
    // pedido (a pessoa escolhe na hora com que conta paga). Aqui as duas contas
    // ja estao na linha. Inverter a ordem faria a fatura cair neste ramo sem
    // conta pagadora nenhuma.
    //
    // Antes da baixa comum: e `valorComSinal` que torna isso obrigatorio. Ele e
    // `tipo === "income" ? +abs : -abs`, ou seja transferencia cai no `-abs` --
    // uma perna negativa na conta de origem, sozinha, sem contraparte e sem elo.
    // O dinheiro sai de uma conta e nao entra em nenhuma, e o patrimonio encolhe
    // pelo valor transferido. Nenhum agregado acusa: `net_worth_history` soma os
    // dois tipos, `monthly_cash_flow` e `category_monthly_totals` filtram
    // income/expense e nem olham a linha.
    if (tipo === "transfer") {
      return await pagarTransferencia({
        supabase,
        userId: user.id,
        serviceId,
        conta,
        valorPago,
        paid_date,
      });
    }

    const valor = valorComSinal(valorPago ?? Number(conta.amount), tipo);

    const { data: transacao, error: erroTransacao } = await supabase
      .from("financial_transactions")
      .insert({
        user_id: user.id,
        service_id: serviceId,
        category_id: conta.category_id,
        // HMO-216. A subcategoria da conta prevista chega ao lancamento. Sem
        // esta linha a baixa perderia o detalhe que a pessoa escolheu ao
        // cadastrar a previsao, e o historico mostraria a despesa so na
        // categoria -- indistinguivel de nunca ter tido subcategoria.
        subcategory_id: conta.subcategory_id ?? null,
        account_id: conta.account_id,
        group_id: conta.group_id,
        description: conta.description,
        amount: valor,
        transaction_date: paid_date,
        transaction_type: tipo,
        notes: conta.notes,
        // AS DUAS DATAS SOBREVIVEM A BAIXA (HMO-188, 027)
        //
        // Sem estas linhas a informacao se perderia exatamente no momento em que
        // ela passa a ter valor: a conta previa o dia 5, foi paga no dia 12, e a
        // transacao resultante nao teria como dizer que houve atraso -- o
        // `due_date` fica na linha da agenda e a tela de lancamentos le a
        // transacao.
        //
        // `launch_date` sai do dia em que a PREVISAO foi criada, e nao de hoje:
        // a pessoa anotou aquela conta quando a cadastrou. Deixar o DEFAULT
        // CURRENT_DATE agir aqui diria que o aluguel de marco foi anotado no dia
        // em que ele foi pago.
        expected_date: conta.due_date,
        launch_date: conta.created_at
          ? String(conta.created_at).slice(0, 10)
          : paid_date,
      })
      .select()
      .single();

    if (erroTransacao || !transacao) {
      console.error("Erro ao lançar a transação da baixa:", erroTransacao);
      return NextResponse.json(
        { error: "Não foi possível lançar a transação" },
        { status: 500 }
      );
    }

    const { data: baixada, error: erroBaixa } = await supabase
      .from("scheduled_transactions")
      .update({
        status: "paid",
        paid_date,
        transaction_id: transacao.id,
      })
      .eq("id", params.id)
      .eq("user_id", user.id)
      .select()
      .single();

    if (erroBaixa || !baixada) {
      // Desfaz o lançamento para não deixar dinheiro solto sem conta
      // correspondente. O DELETE também reverte o saldo, pelo mesmo trigger.
      await supabase.from("financial_transactions").delete().eq("id", transacao.id);
      console.error("Baixa desfeita: não foi possível marcar a conta como paga", erroBaixa);
      return NextResponse.json(
        { error: "Não foi possível dar baixa na conta prevista" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      // A palavra muda com a direcao (HMO-188). "Baixa registrada" numa receita
      // se le como "a conta foi paga", e o que aconteceu foi um recebimento --
      // era esse o defeito que a issue nomeia ("a receita ele deve confirmar que
      // recebeu").
      message:
        tipo === "income" ? "Recebimento confirmado" : "Pagamento confirmado",
      scheduled: baixada,
      transaction: transacao,
      // A tela usa isto para o rotulo e para o icone. Sai da rota e nao e
      // recalculado la: a precedencia da direcao tem UM dono.
      direction: tipo,
    });
  } catch (error) {
    console.error("Erro ao dar baixa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}

/**
 * Baixa da fatura de cartao: transferencia em duas pernas (HMO-149).
 *
 * Tres escritas onde a baixa comum tem duas, e cada falha desfaz o que ja
 * entrou. A ordem segue o mesmo principio do resto da rota -- o pior caso tem
 * que ser "nao deu baixa", que o usuario ve e refaz, nunca "metade da
 * transferencia no saldo", que ninguem percebe:
 *
 *   1. perna de saida  (-total na conta pagadora)
 *   2. perna de entrada (+total no cartao, apontando para a de saida)
 *      falhou? apaga a saida.
 *   3. marca a conta prevista como paga, apontando para a perna de SAIDA
 *      (e onde o dinheiro saiu). falhou? apaga as duas pernas.
 */
async function pagarFatura(params: {
  // O tipo do cliente do supabase-js so aparece na assinatura de createClient;
  // repetir o generico aqui nao acrescenta prova nenhuma.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any;
  userId: string;
  serviceId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  conta: any;
  cartaoId: string;
  contaPagadoraId: unknown;
  valorPago: number | null;
  paid_date: string;
  scheduledId: string;
  /** O mes da fatura, da chave canonica. */
  mes: string;
  /** Pagou a menos: o restante vai para a fatura seguinte? */
  levarRestante: boolean;
  /** Juros, multa, IOF: despesa na fatura seguinte. */
  encargo: number | null;
}): Promise<NextResponse> {
  const {
    supabase,
    userId,
    serviceId,
    conta,
    cartaoId,
    valorPago,
    paid_date,
    scheduledId,
    mes,
    levarRestante,
    encargo,
  } = params;

  // O PLANO DO PAGAMENTO PARCIAL, ANTES DE QUALQUER ESCRITA. Encargo invalido
  // e 400 com o mundo intacto, e nao uma transferencia feita e um erro depois.
  const plano = planoDoPagamentoParcial({
    totalDaFatura: Number(conta.amount),
    valorPago: valorPago ?? Number(conta.amount),
    levarRestante,
    encargo,
    mes,
    cartaoId,
    pagoEm: paid_date,
  });
  if (!plano.ok) {
    return NextResponse.json({ error: plano.erro }, { status: 400 });
  }

  const contaPagadoraId =
    typeof params.contaPagadoraId === "string" && params.contaPagadoraId
      ? params.contaPagadoraId
      : null;

  if (!contaPagadoraId) {
    return NextResponse.json(
      {
        error: mensagemContaPagadora("ausente"),
        // A tela precisa distinguir "faltou um campo" de "a conta escolhida
        // nao serve" para saber se abre o seletor ou mostra o erro nele.
        needs_payment_account: true,
      },
      { status: 400 }
    );
  }

  const { data: pagadora } = await supabase
    .from("financial_accounts")
    .select("id, name, account_type")
    .eq("id", contaPagadoraId)
    .eq("user_id", userId)
    .maybeSingle();

  // `?? null` de proposito: `null` quer dizer "id informado que a busca nao
  // achou", e `undefined` quer dizer "nao informado" -- ja tratado acima.
  const problema = validarContaPagadora(pagadora ?? null, cartaoId);
  if (problema) {
    return NextResponse.json(
      { error: mensagemContaPagadora(problema), needs_payment_account: true },
      { status: 400 }
    );
  }

  // As categorias reservadas das linhas extras, tambem antes das escritas.
  const categoriasDasLinhas: Partial<Record<TipoDeCategoriaDoParcial, string>> =
    {};
  for (const linha of plano.linhas) {
    const tipoDaCategoria = categoriaDoPapel(linha.papel);
    if (categoriasDasLinhas[tipoDaCategoria]) continue;
    const categoria = await categoriaReservada(
      supabase,
      userId,
      serviceId,
      CATEGORIAS_DO_PAGAMENTO_PARCIAL[tipoDaCategoria]
    );
    if (!categoria) {
      return NextResponse.json(
        { error: "Não foi possível preparar o pagamento parcial" },
        { status: 500 }
      );
    }
    categoriasDasLinhas[tipoDaCategoria] = categoria.id;
  }

  const { saida, entrada } = pernasDoPagamentoDeFatura({
    valor: valorPago ?? Number(conta.amount),
    cartaoId,
    contaPagadoraId: pagadora.id,
    descricao: conta.description,
  });

  // `group_id: null` nas duas pernas, mesmo que a conta prevista tenha grupo.
  // Transferencia entre contas proprias nao e despesa compartilhada, e os
  // triggers de grupo (sync_transaction_with_group, auto_create_group_transaction)
  // criariam rateio para ela -- cobrando dos outros membros um valor que eles
  // ja rateiam nas COMPRAS, que e onde a despesa esta.
  const comum = {
    user_id: userId,
    service_id: serviceId,
    category_id: conta.category_id,
    group_id: null,
    transaction_date: paid_date,
    notes: conta.notes,
  };

  const { data: txSaida, error: erroSaida } = await supabase
    .from("financial_transactions")
    .insert({ ...comum, ...saida })
    .select()
    .single();

  if (erroSaida || !txSaida) {
    console.error("Erro ao lançar a saída do pagamento da fatura:", erroSaida);
    return NextResponse.json(
      { error: "Não foi possível lançar o pagamento da fatura" },
      { status: 500 }
    );
  }

  const { data: txEntrada, error: erroEntrada } = await supabase
    .from("financial_transactions")
    .insert({ ...comum, ...entrada, counterpart_transaction_id: txSaida.id })
    .select()
    .single();

  if (erroEntrada || !txEntrada) {
    await supabase.from("financial_transactions").delete().eq("id", txSaida.id);
    console.error(
      "Pagamento desfeito: não foi possível quitar a dívida do cartão",
      erroEntrada
    );
    return NextResponse.json(
      {
        error:
          "Não foi possível quitar o cartão. Nada foi lançado — tente novamente.",
      },
      { status: 500 }
    );
  }

  // O RESTANTE E O ENCARGO, depois das pernas e antes da baixa: se falharem,
  // as pernas saem e a fatura continua pendente -- "nao deu baixa", que a
  // pessoa ve e refaz.
  const idsDasLinhas: string[] = [];
  if (plano.linhas.length > 0) {
    const { data: extras, error: erroExtras } = await supabase
      .from("financial_transactions")
      .insert(
        plano.linhas.map(({ papel, ...linha }) => ({
          ...linha,
          user_id: userId,
          service_id: serviceId,
          category_id: categoriasDasLinhas[categoriaDoPapel(papel)],
          group_id: null,
        }))
      )
      .select("id");

    if (erroExtras || !extras || extras.length !== plano.linhas.length) {
      const parciais = (extras ?? []).map((l: { id: string }) => l.id);
      if (parciais.length > 0) {
        await supabase.from("financial_transactions").delete().in("id", parciais);
      }
      await supabase.from("financial_transactions").delete().eq("id", txEntrada.id);
      await supabase.from("financial_transactions").delete().eq("id", txSaida.id);
      console.error(
        "Pagamento desfeito: não foi possível levar o restante da fatura",
        erroExtras
      );
      return NextResponse.json(
        {
          error:
            "Não foi possível levar o restante para a próxima fatura. Nada foi lançado — tente novamente.",
        },
        { status: 500 }
      );
    }
    idsDasLinhas.push(...extras.map((l: { id: string }) => l.id));
  }

  const { data: baixada, error: erroBaixa } = await supabase
    .from("scheduled_transactions")
    .update({ status: "paid", paid_date, transaction_id: txSaida.id })
    .eq("id", scheduledId)
    .eq("user_id", userId)
    .select()
    .single();

  if (erroBaixa || !baixada) {
    if (idsDasLinhas.length > 0) {
      await supabase.from("financial_transactions").delete().in("id", idsDasLinhas);
    }
    // A entrada primeiro: ela aponta para a saida, e o FK e ON DELETE SET
    // NULL. Apagar a saida antes deixaria a entrada sem elo nenhum -- uma
    // perna de transferencia solta no saldo do cartao, sem nada que diga de
    // onde veio.
    await supabase.from("financial_transactions").delete().eq("id", txEntrada.id);
    await supabase.from("financial_transactions").delete().eq("id", txSaida.id);
    console.error(
      "Baixa desfeita: não foi possível marcar a fatura como paga",
      erroBaixa
    );
    return NextResponse.json(
      { error: "Não foi possível dar baixa na fatura" },
      { status: 500 }
    );
  }

  return NextResponse.json({
    message: `Fatura paga com ${pagadora.name}`,
    scheduled: baixada,
    transaction: txSaida,
    counterpart: txEntrada,
    // A tela mostra isso: pagar a fatura nao muda o patrimonio, e quem ve o
    // numero parado depois de pagar R$ 1.000 precisa saber que esta certo.
    is_transfer: true,
    // Quanto foi para a fatura seguinte (0 quando nada foi).
    restante_levado: plano.linhas.some((l) => l.papel === "restante")
      ? plano.restante
      : 0,
  });
}

/**
 * Baixa de uma transferencia prevista: duas pernas (HMO-172).
 *
 * Mesma forma de `pagarFatura`, e de proposito -- as duas sao transferencias, e
 * as pernas das duas saem de `pernasDaTransferencia` (lib/transferencia.ts). A
 * regra de sinal tem UM dono: escrever `-total` e `+total` aqui criaria a
 * segunda fonte, e divergencia de sinal e o tipo de defeito que erra dinheiro
 * sem quebrar nada.
 *
 * A diferenca em relacao a fatura e de onde vem as contas: aqui as duas estao na
 * propria linha da agenda (`account_id` = origem, `destination_account_id` =
 * destino, migration 038), e nao em `notes` + corpo do pedido.
 *
 * OS PASSOS 2, 2.5 E 3 MORAM EM `lib/services/` DESDE A HMO-396
 * ------------------------------------------------------------
 * `baixaDaTransferenciaPrevista` e esta rota de ali para baixo, movida inteira
 * para que a antecipacao do Caso A (`/api/mybank/loans/[id]/antecipacao`) a
 * CHAME em vez de reescrever as quarenta linhas de movimentacao de dinheiro.
 * Nada do que esta prosa descreve mudou de comportamento -- e o cabecalho de lá
 * e onde cada decisao agora esta explicada por extenso.
 *
 * A ORDEM segue o mesmo principio do resto da rota -- o pior caso tem de ser
 * "nao deu baixa", que o usuario ve e refaz, nunca "metade da transferencia no
 * saldo", que ninguem percebe:
 *
 *   1. perna de saida  (-total na origem)
 *   2. perna de entrada (+total no destino, apontando para a de saida)
 *      falhou? apaga a saida.
 *   3. marca a conta prevista como paga, apontando para a perna de SAIDA
 *      (e onde o dinheiro saiu). falhou? apaga as duas pernas.
 *
 * O passo 3 aponta para a SAIDA tambem porque e o que faz o estorno funcionar de
 * graca: o DELETE desta rota procura a contraparte por
 * `counterpart_transaction_id = conta.transaction_id`, e o elo mora na perna de
 * entrada apontando para a de saida. Apontar para a entrada deixaria o estorno
 * sem achar a outra perna.
 *
 * O PASSO 2.5: A PARCELA DO MYBANK (HMO-382)
 * ------------------------------------------
 * Quando a previsao carrega `notes = mybank:<id da parcela>`, ela e uma parcela
 * do auto-emprestimo (Caso A da HMO-368) e esta baixa e o unico lugar onde
 * aquela parcela pode virar `paid`: o PATCH de `/api/mybank/installments/[id]`
 * RECUSA `paid` no Caso A de proposito, porque aceitar lá quitaria o emprestimo
 * sem nada ter saido da conta. Sem este passo o dinheiro andava certo (corrente
 * `-X`, investimento `+X`) e a parcela ficava em `pending` para sempre -- eu
 * pagava a moto para mim mesmo 24 vezes e o painel do MyBank seguia dizendo que
 * eu devia tudo.
 *
 * ELE ENTRA ENTRE O PASSO 2 E O PASSO 3, E A POSICAO E A DECISAO
 * -------------------------------------------------------------
 * Depois das pernas porque `paid_transaction_id` aponta para uma delas (FK para
 * `financial_transactions`), e ANTES da baixa da previsao porque e o que mantem
 * a promessa desta rota: a falha no meio tem de ser "nao deu baixa", que o
 * usuario ve e refaz. Se a parcela fosse o ULTIMO passo, uma falha nela deixaria
 * previsao paga + dinheiro movido + parcela pendente -- exatamente o defeito que
 * a HMO-382 existe para fechar, so que sem ninguem para consertar depois.
 *
 * O PASSO 4: O EMPRESTIMO QUITADO (HMO-394)
 * -----------------------------------------
 * Quando a baixa foi a da ULTIMA parcela em aberto, o emprestimo vira `settled`.
 * Ele e o passo 4 e nao um pedaco do 2.5 pela razao OPOSTA a do paragrafo acima:
 * a quitacao e a unica escrita desta rota que NAO deve ser desfeita, e o passo
 * 2.5 tem um estorno atras dele. Gravar `settled` no 2.5 deixaria, quando a baixa
 * da previsao falhasse, um emprestimo `settled` com parcela devolvida a `pending`
 * -- e as duas telas do MyBank filtram `active`, entao a divida viva sairia das
 * duas e ninguem seria cobrado. O passo 4 fica depois do ultimo desfazimento
 * possivel, onde ja nao ha o que reverter.
 */
async function pagarTransferencia(params: {
  // O tipo do cliente do supabase-js so aparece na assinatura de createClient;
  // repetir o generico aqui nao acrescenta prova nenhuma.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  supabase: any;
  userId: string;
  serviceId: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  conta: any;
  valorPago: number | null;
  paid_date: string;
  // `scheduledId` SAIU DAQUI NA HMO-396, e nao por limpeza: a linha a baixar e
  // `conta`, e `baixaDaTransferenciaPrevista` filtra o UPDATE por `conta.id`.
  // Receber o id por fora daria DUAS fontes para "qual previsao baixar", e o dia
  // em que elas divergissem o UPDATE acertaria outra linha -- com as pernas
  // lancadas pela conta deste pedido.
}): Promise<NextResponse> {
  const { supabase, userId, serviceId, conta, valorPago, paid_date } = params;

  // O TIPO DO DESTINO, LIDO ANTES DA PRIMEIRA ESCRITA. O cartao so recebe
  // dinheiro pelo pagamento da fatura (`destino_e_cartao`, lib/transferencia.ts),
  // e a regra mensal criada antes dessa regra continua pondo ocorrencias na
  // agenda. A linha da agenda so tem o id do destino; o tipo vem do banco, com
  // `user_id` no filtro como toda leitura de conta desta rota.
  let tipoDoDestino: string | null = null;
  if (conta.destination_account_id) {
    const { data: destino } = await supabase
      .from("financial_accounts")
      .select("account_type")
      .eq("id", conta.destination_account_id)
      .eq("user_id", userId)
      .maybeSingle();
    tipoDoDestino = destino?.account_type ?? null;
  }

  // RECUSA ANTES DA PRIMEIRA ESCRITA. Descobrir no passo 2 que nao ha destino
  // deixaria a perna de saida no saldo -- metade de uma transferencia, o estado
  // que esta issue existe para impedir. Ver `validarBaixaDeTransferencia`.
  //
  // 409 no cartao, como na conta do fechamento: a conta prevista esta inteira,
  // e quem recusa e a regra ("o cartao so recebe pela fatura"). As outras tres
  // sao uma linha incompleta, que se conserta editando -- 400.
  const problema = validarBaixaDeTransferencia(conta, tipoDoDestino);
  if (problema) {
    return NextResponse.json(
      { error: mensagemDaBaixaDeTransferencia(problema) },
      { status: problema === "destino_e_cartao" ? 409 : 400 }
    );
  }

  // A PARCELA DO MYBANK, LIDA ANTES DA PRIMEIRA ESCRITA
  //
  // Ler agora e o que permite decidir, sem nada gravado ainda, se esta baixa
  // fecha um ciclo do MyBank ou e uma transferencia prevista comum. A leitura
  // nao filtra por `user_id`: `mybank_installments` nao tem essa coluna -- a
  // autorizacao mora no emprestimo e e a RLS (`mybank_installments_select`, 053)
  // que decide se eu alcanco a linha. Parcela de emprestimo alheio volta como
  // `null` e cai no mesmo caminho do elo pendurado.
  const parcelaDoMyBankId = parcelaDaChaveDoMyBank(conta.notes);
  let parcelaDoMyBank:
    | { id: string; status: string; loan_id: string }
    | null = null;

  if (parcelaDoMyBankId) {
    const { data: parcela } = await supabase
      .from("mybank_installments")
      // `loan_id` entra por causa da quitacao (HMO-394): e por ele que o passo 4
      // le a serie inteira para decidir se esta baixa foi a ultima. Lido aqui, no
      // mesmo SELECT, em vez de numa segunda consulta la embaixo.
      .select("id, status, loan_id")
      .eq("id", parcelaDoMyBankId)
      .maybeSingle();
    parcelaDoMyBank = parcela ?? null;
  }

  const fechaOCicloDoMyBank = parcelaSegueABaixaDaPrevisao(parcelaDoMyBank);

  // O DINHEIRO, A PARCELA E A PREVISAO -- os passos 2, 2.5 e 3, que desde a
  // HMO-396 moram em `lib/services/baixa-da-transferencia-prevista.ts` porque a
  // antecipacao do Caso A os CHAMA em vez de reescrever. A ordem e os
  // desfazimentos nao mudaram; o cabecalho de lá os explica passo a passo, e o
  // cabecalho desta funcao diz por que a posicao de cada um e a decisao.
  const movimento = await baixaDaTransferenciaPrevista({
    supabase,
    userId,
    serviceId,
    conta,
    valorPago,
    paidDate: paid_date,
    // `fechaOCicloDoMyBank` DECIDE AQUI, e nao lá: quem sabe se o elo vale
    // (chave inteira, parcela existente, estado que aceita a baixa) e esta
    // rota, que ja leu a parcela. `null` pula o passo 2.5.
    parcela: fechaOCicloDoMyBank && parcelaDoMyBank ? parcelaDoMyBank : null,
  });

  if (!movimento.ok) {
    return NextResponse.json(
      { error: movimento.erro },
      { status: movimento.status }
    );
  }

  const { txSaida, txEntrada, baixada } = movimento;

  // PASSO 4 -- o emprestimo se declara `settled` (HMO-394).
  //
  // AQUI, E NAO NO PASSO 2.5: esta e a primeira linha depois do ULTIMO
  // desfazimento possivel. O passo 2.5 ainda tem um estorno atras dele -- a
  // falha da baixa da previsao desfaz as duas pernas E devolve a parcela a
  // `pending` --, e aquele estorno nao sabe desfazer o status do emprestimo.
  // Gravar `settled` la deixaria, na falha, um emprestimo `settled` com parcela
  // `pending`: como as duas telas do MyBank filtram `active`, a divida viva
  // desapareceria das duas e ninguem seria cobrado por ela.
  //
  // E NADA DAQUI PARA BAIXO E DESFEITO. Se o UPDATE falhar, o emprestimo fica
  // `active` com todas as parcelas pagas -- o estado de antes desta issue, e
  // correto em dinheiro. Ver o cabecalho da secao `settled` em
  // `lib/emprestimo-do-mybank.ts`.
  let emprestimoQuitado = false;

  if (fechaOCicloDoMyBank && parcelaDoMyBank) {
    const { data: parcelasDoEmprestimo, error: erroDaReleitura } = await supabase
      .from("mybank_installments")
      .select("id, status")
      .eq("loan_id", parcelaDoMyBank.loan_id);

    if (
      !erroDaReleitura &&
      parcelasDoEmprestimo &&
      emprestimoFicouQuitado({ parcelas: parcelasDoEmprestimo })
    ) {
      const { data: quitados, error: erroDaQuitacao } = await supabase
        .from("mybank_loans")
        .update(patchDaQuitacaoDoEmprestimo())
        .eq("id", parcelaDoMyBank.loan_id)
        .select("id, status");

      // `mybank_loans_update` e `lender_user_id = auth.uid()`, e UPDATE que a
      // policy filtra volta 200 com zero linha. O caminho e real: quem chega
      // aqui e quem tem a previsao na agenda, e no Caso B isso pode ser o
      // DEVEDOR -- que nao e o credor e cujo UPDATE nao alcanca a linha.
      emprestimoQuitado = !erroDaQuitacao && !!quitados && quitados.length > 0;

      if (!emprestimoQuitado) {
        console.error(
          "MyBank: a ultima parcela foi paga e o emprestimo nao virou settled.",
          { loanId: parcelaDoMyBank.loan_id, erro: erroDaQuitacao }
        );
      }
    }
  }

  return NextResponse.json({
    // A palavra muda quando a baixa fechou um ciclo do MyBank: quem pagou a
    // parcela 3/24 do proprio emprestimo precisa ler que a PARCELA foi baixada,
    // e nao so que uma transferencia aconteceu -- e o painel do MyBank e a outra
    // tela que mudou, e ela nao esta na frente de quem clicou. E quando foi a
    // ULTIMA parcela, a frase diz o fim da divida: e a unica vez que o
    // emprestimo sai do painel, e sair sem explicacao se le como erro.
    message: emprestimoQuitado
      ? "Última parcela paga: empréstimo quitado"
      : fechaOCicloDoMyBank
        ? "Parcela do MyBank paga"
        : "Transferência confirmada",
    // `false` tambem quando a quitacao falhou em silencio: a resposta diz o que
    // ficou gravado, nao o que deveria ter ficado.
    emprestimo_quitado: emprestimoQuitado,
    // O id da parcela que esta baixa alcancou, ou `null`. Sai da rota em vez de
    // a tela reler `notes`: a decisao de QUANDO o elo vale (chave inteira,
    // parcela existente, estado que aceita a baixa) tem um dono.
    mybank_installment_id: fechaOCicloDoMyBank ? parcelaDoMyBank?.id ?? null : null,
    scheduled: baixada,
    transaction: txSaida,
    counterpart: txEntrada,
    // A tela mostra isso: transferir entre contas proprias nao muda o
    // patrimonio, e quem ve o numero parado depois de mover R$ 1.000 precisa
    // saber que esta certo.
    is_transfer: true,
    direction: "transfer",
  });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autorizado" }, { status: 401 });
    }

    // `notes` entra no select por causa do elo do MyBank (HMO-382): e dele que
    // sai o id da parcela a devolver para `pending`.
    const { data: conta } = await supabase
      .from("scheduled_transactions")
      .select("status, transaction_id, notes")
      .eq("id", params.id)
      .eq("user_id", user.id)
      .single();

    if (!conta) {
      return NextResponse.json(
        { error: "Conta prevista não encontrada" },
        { status: 404 }
      );
    }

    if (conta.status !== "paid") {
      return NextResponse.json(
        { error: "Esta conta não está paga" },
        { status: 409 }
      );
    }

    // A perna oposta, quando a baixa foi de fatura (HMO-149). Procurada ANTES
    // de qualquer DELETE: o elo mora na perna de entrada e o FK e ON DELETE
    // SET NULL, entao apagar a saida primeiro zeraria o elo e a entrada ficaria
    // sozinha no saldo do cartao -- o cartao quitado sem fatura paga, que e
    // pior que nao ter estornado.
    let pernaOposta: string | null = null;
    if (conta.transaction_id) {
      const { data: oposta } = await supabase
        .from("financial_transactions")
        .select("id")
        .eq("counterpart_transaction_id", conta.transaction_id)
        .eq("user_id", user.id)
        .maybeSingle();
      pernaOposta = oposta?.id ?? null;
    }

    // ---------------------------------------------------------------
    // A PARCELA DO MYBANK VOLTA PARA `pending` (HMO-382)
    // ---------------------------------------------------------------
    // PRIMEIRO DE TODOS OS PASSOS, e isso e a decisao: desfazer a parcela nao
    // move dinheiro nenhum, entao falhar aqui deixa o mundo exatamente como
    // estava -- previsao paga, pernas no lugar, parcela paga -- e a pessoa
    // reclica. Qualquer outra posicao abriria uma janela com a parcela paga e o
    // dinheiro desfeito: emprestimo quitado de graca, que e pior do que o
    // defeito que a HMO-382 conserta.
    //
    // O `paid_transaction_id` NAO volta sozinho. O FK e ON DELETE SET NULL,
    // entao apagar a perna zera a coluna e deixa a parcela em `paid` sem elo
    // nenhum -- "paga", sem dinheiro e sem como descobrir por quem. E
    // `mybank_installments_paid_check` (`(status = 'paid') = (paid_date IS NOT
    // NULL)`) nao acusa esse estado: ele olha a data, nao o elo.
    //
    // A re-leitura do estado existe para o estorno ser repetivel: se a soltura
    // da previsao falhar e a pessoa tentar de novo, a parcela ja esta em
    // `pending` e `parcelaSegueAoEstornoDaPrevisao` devolve `false` -- o UPDATE
    // nao e refeito e nao ha o que dar errado duas vezes.
    const parcelaDoMyBankId = parcelaDaChaveDoMyBank(conta.notes);
    if (parcelaDoMyBankId) {
      const { data: parcela } = await supabase
        .from("mybank_installments")
        .select("id, status")
        .eq("id", parcelaDoMyBankId)
        .maybeSingle();

      if (parcelaSegueAoEstornoDaPrevisao(parcela ?? null)) {
        const { data: devolvidas, error: erroDaParcela } = await supabase
          .from("mybank_installments")
          .update(patchDoEstornoDaParcela())
          .eq("id", parcelaDoMyBankId)
          .select("id, status");

        // Contagem zero e o UPDATE que a RLS FILTROU (200, corpo vazio). Parar
        // aqui e o que impede o estorno de apagar o dinheiro e deixar a parcela
        // paga: nada foi tocado ainda.
        if (erroDaParcela || !devolvidas || devolvidas.length === 0) {
          console.error(
            "Estorno recusado: a parcela do MyBank não voltou para pendente",
            erroDaParcela
          );
          return NextResponse.json(
            {
              error:
                "Não foi possível devolver a parcela do MyBank para pendente. Nada foi estornado — tente novamente.",
            },
            { status: 500 }
          );
        }
      }
    }

    // ---------------------------------------------------------------
    // O RESTANTE E O ENCARGO DO PAGAMENTO PARCIAL SAEM PRIMEIRO
    // ---------------------------------------------------------------
    // Eles nao mexem no saldo do cartao (o restante se anula; o encargo e
    // divida que so existe porque a fatura foi paga a menos). Falhar aqui deixa
    // o resto intacto -- fatura paga, pernas no lugar -- e a pessoa reclica.
    // Fatura paga antes desta mudanca nao tem linha nenhuma, e o DELETE apaga
    // zero linhas.
    const faturaEstornada = faturaDaChave(conta.notes);
    if (faturaEstornada) {
      const chaves = [
        chaveRestante(faturaEstornada.mes, faturaEstornada.accountId),
        chaveEncargo(faturaEstornada.mes, faturaEstornada.accountId),
      ].filter((chave): chave is string => chave !== null);
      if (chaves.length > 0) {
        const { error: erroDasExtras } = await supabase
          .from("financial_transactions")
          .delete()
          .eq("user_id", user.id)
          .eq("account_id", faturaEstornada.accountId)
          .in("notes", chaves);
        if (erroDasExtras) {
          console.error(
            "Estorno recusado: o restante da fatura não pôde ser removido",
            erroDasExtras
          );
          return NextResponse.json(
            {
              error:
                "Não foi possível remover o restante levado para a próxima fatura. Nada foi estornado — tente novamente.",
            },
            { status: 500 }
          );
        }
      }
    }

    // Ordem inversa da baixa: solta a conta primeiro. A constraint
    // scheduled_transactions_paid_check exige que paid_date e transaction_id
    // saiam junto com o status - e o FK e ON DELETE SET NULL, entao apagar a
    // transacao antes deixaria a linha em 'paid' com transaction_id NULL,
    // exatamente o estado que a constraint existe para impedir.
    const { error: erroSolta } = await supabase
      .from("scheduled_transactions")
      .update({ status: "pending", paid_date: null, transaction_id: null })
      .eq("id", params.id)
      .eq("user_id", user.id);

    if (erroSolta) {
      console.error("Erro ao estornar a baixa:", erroSolta);
      return NextResponse.json(
        { error: "Não foi possível estornar a baixa" },
        { status: 500 }
      );
    }

    if (pernaOposta) {
      const { error: erroOposta } = await supabase
        .from("financial_transactions")
        .delete()
        .eq("id", pernaOposta)
        .eq("user_id", user.id);

      if (erroOposta) {
        console.error("Conta estornada, mas a perna do cartão ficou:", erroOposta);
        return NextResponse.json(
          {
            error:
              "Conta voltou para pendente, mas a quitação do cartão não pôde ser removida. Exclua manualmente em Transações.",
            transaction_id: pernaOposta,
          },
          { status: 500 }
        );
      }
    }

    if (conta.transaction_id) {
      const { error: erroDelete } = await supabase
        .from("financial_transactions")
        .delete()
        .eq("id", conta.transaction_id)
        .eq("user_id", user.id);

      if (erroDelete) {
        // A conta ja voltou para pendente; avisar e melhor do que fingir que
        // deu certo, porque o valor continua contando no saldo.
        console.error("Conta estornada, mas a transação não foi apagada:", erroDelete);
        return NextResponse.json(
          {
            error:
              "Conta voltou para pendente, mas a transação original não pôde ser removida. Exclua manualmente em Transações.",
            transaction_id: conta.transaction_id,
          },
          { status: 500 }
        );
      }
    }

    return NextResponse.json({ message: "Baixa estornada" });
  } catch (error) {
    console.error("Erro ao estornar baixa:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
