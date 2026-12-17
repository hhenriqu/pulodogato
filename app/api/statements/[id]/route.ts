// GET    /api/statements/[id]   as linhas do extrato, com a sugestao de conciliacao
// DELETE /api/statements/[id]   descarta o extrato inteiro
//
// A CONCILIACAO E CALCULADA NA LEITURA, E NAO GRAVADA
// ----------------------------------------------------
// A tentacao e gravar `suggested_transaction_id` numa coluna na hora do
// import. Rejeitado: a sugestao envelhece. O usuario importa o extrato,
// apaga o lancamento duplicado pela tela de lancamentos, volta aqui -- e a
// coluna continuaria apontando para um lancamento que nao existe mais,
// oferecendo "ja lancado" para uma linha que nao esta lancada em lugar nenhum.
//
// Calculando na leitura, a sugestao sempre reflete o estado de agora. O custo e
// uma consulta a mais por leitura, limitada ao periodo do extrato.
//
// E uma SUGESTAO, nao uma acao: o status so vira 'linked' quando o usuario
// clica. Conciliacao automatica erra em silencio, e o erro dela e apagar do
// app um gasto que aconteceu de verdade.

import { createClient } from "@/utils/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import {
  conciliar,
  duplicadasEntreImportacoes,
  pareceTransferenciaPropria,
  TOLERANCIA_DIAS_PADRAO,
  tipoPeloSinal,
  type TransferenciaPropria,
} from "@/lib/statement";
import { sugerirParaLinhas } from "@/lib/services/categorization";
import { previstasEmAbertoPerto } from "@/lib/services/fusao-com-a-prevista";
import {
  JANELA_DA_SUGESTAO,
  apelidoReconhece,
  previstasDasLinhas,
} from "@/lib/vinculo-da-prevista";

function somarDias(iso: string, dias: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

export async function GET(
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

    const { data: extrato } = await supabase
      .from("statement_imports")
      .select("*")
      .eq("id", params.id)
      .single();

    if (!extrato) {
      return NextResponse.json({ error: "Extrato não encontrado" }, { status: 404 });
    }

    const { data: linhas, error } = await supabase
      .from("statement_entries")
      .select("*")
      .eq("import_id", params.id)
      .order("posted_at", { ascending: false })
      // Desempate fixo: sem ele, as linhas do mesmo dia trocavam de lugar a
      // cada acao (QA B4).
      .order("fingerprint", { ascending: true });

    if (error) {
      console.error("Erro ao ler linhas do extrato:", error);
      return NextResponse.json(
        { error: "Não foi possível carregar o extrato" },
        { status: 500 }
      );
    }

    const pendentes = (linhas ?? []).filter((l) => l.status === "pending");

    // Os lancamentos ja existentes na MESMA conta e dentro do periodo, com a
    // folga de dias dos dois lados. Filtrar pela conta importa: um almoco de
    // R$ 32 no cartao nao concilia com um almoco de R$ 32 na conta corrente.
    let sugestoes = new Map<
      string,
      { transactionId: string; dayGap: number; similarity: number; amountGap: number }
    >();

    if (pendentes.length > 0) {
      const datas = pendentes.map((l) => l.posted_at).sort();
      const de = somarDias(datas[0], -TOLERANCIA_DIAS_PADRAO);
      const ate = somarDias(datas[datas.length - 1], TOLERANCIA_DIAS_PADRAO);

      const { data: existentes } = await supabase
        .from("financial_transactions")
        .select("id, amount, transaction_date, description")
        .eq("account_id", extrato.account_id)
        .gte("transaction_date", de)
        .lte("transaction_date", ate);

      // Lancamentos que JA foram reivindicados por outra linha de extrato nao
      // entram: senao a mesma transacao seria oferecida duas vezes e o usuario
      // apagaria um gasto de verdade achando que era duplicata.
      const { data: jaLigados } = await supabase
        .from("statement_entries")
        .select("transaction_id")
        .eq("account_id", extrato.account_id)
        .not("transaction_id", "is", null);

      const ocupados = new Set((jaLigados ?? []).map((l) => l.transaction_id));
      const livres = (existentes ?? [])
        .filter((t) => !ocupados.has(t.id))
        .map((t) => ({
          id: t.id,
          amount: Number(t.amount),
          transaction_date: String(t.transaction_date).slice(0, 10),
          description: t.description ?? "",
        }));

      const casamentos = conciliar(
        pendentes.map((l) => ({
          fitId: l.fit_id,
          fingerprint: l.fingerprint,
          postedAt: String(l.posted_at).slice(0, 10),
          amount: Number(l.amount),
          description: l.description ?? "",
          memo: l.memo,
        })),
        livres
      );

      sugestoes = new Map(
        casamentos
          .filter((c) => c.transactionId)
          .map((c) => [
            c.fingerprint,
            {
              transactionId: c.transactionId as string,
              dayGap: c.dayGap as number,
              similarity: c.similarity as number,
              amountGap: c.amountGap as number,
            },
          ])
      );
    }

    // DUPLICIDADE ENTRE IMPORTACOES (087, issue #447)
    // ------------------------------------------------
    // O fingerprint so reconhece o MESMO arquivo reenviado. O mesmo Pix lido de
    // um OFX e depois do CSV do C6 tem fingerprints diferentes, e o lancamento
    // que o primeiro criou esta fora da conciliacao acima (ja tem dono). Sem
    // esta segunda comparacao o segundo arquivo dobraria o mes sem aviso.
    //
    // Entram as linhas JA RESOLVIDAS de qualquer outro extrato da conta, e as
    // pendentes so de extratos enviados ANTES deste -- senao dois extratos
    // pendentes apontariam um para o outro e o usuario cancelaria os dois.
    // Linha ignorada nao entra: ela nunca virou dinheiro.
    const duplicatas = new Map<
      string,
      { entry: { id: string; description: string; posted_at: string; status: string }; day_gap: number }
    >();

    if (pendentes.length > 0) {
      const datas = pendentes.map((l) => String(l.posted_at).slice(0, 10)).sort();
      const { data: outras } = await supabase
        .from("statement_entries")
        .select("id, import_id, posted_at, amount, description, status, installment_number, installment_total")
        .eq("account_id", extrato.account_id)
        .neq("import_id", extrato.id)
        .neq("status", "ignored")
        .gte("posted_at", somarDias(datas[0], -TOLERANCIA_DIAS_PADRAO))
        .lte("posted_at", somarDias(datas[datas.length - 1], TOLERANCIA_DIAS_PADRAO));

      const importsDasPendentes = Array.from(
        new Set((outras ?? []).filter((o) => o.status === "pending").map((o) => o.import_id))
      );
      const { data: anteriores } = importsDasPendentes.length
        ? await supabase
            .from("statement_imports")
            .select("id")
            .in("id", importsDasPendentes)
            .lt("created_at", extrato.created_at)
        : { data: [] };
      const importAnterior = new Set((anteriores ?? []).map((i) => i.id));

      const candidatas = (outras ?? []).filter(
        (o) => o.status !== "pending" || importAnterior.has(o.import_id)
      );
      const porId = new Map(candidatas.map((o) => [o.id, o]));

      const achadas = duplicadasEntreImportacoes(
        pendentes.map((l) => ({
          id: l.id,
          postedAt: String(l.posted_at).slice(0, 10),
          amount: Number(l.amount),
          installmentNumber: l.installment_number ?? null,
          installmentTotal: l.installment_total ?? null,
        })),
        candidatas.map((o) => ({
          id: o.id,
          postedAt: String(o.posted_at).slice(0, 10),
          amount: Number(o.amount),
          installmentNumber: o.installment_number ?? null,
          installmentTotal: o.installment_total ?? null,
        }))
      );

      achadas.forEach((d, idLinha) => {
        const o = porId.get(d.entryId);
        if (!o) return;
        duplicatas.set(idLinha, {
          entry: {
            id: o.id,
            description: o.description,
            posted_at: String(o.posted_at).slice(0, 10),
            status: o.status,
          },
          day_gap: d.dayGap,
        });
      });
    }

    // A descricao do lancamento sugerido, para a tela dizer COM O QUE a linha
    // casou. Sem ela o usuario confirma no escuro.
    const idsSugeridos = Array.from(sugestoes.values()).map((s) => s.transactionId);
    const { data: sugeridos } = idsSugeridos.length
      ? await supabase
          .from("financial_transactions")
          .select("id, description, amount, transaction_date")
          .in("id", idsSugeridos)
      : { data: [] };
    const sugeridoPorId = new Map((sugeridos ?? []).map((t) => [t.id, t]));

    // A categoria sugerida para cada linha pendente -- a regra do usuario ou,
    // na falta dela, o catalogo embutido. Calculada na leitura pela mesma razao
    // da conciliacao (ver o cabecalho): a regra pode ter mudado desde o import,
    // e uma coluna gravada mostraria a categoria de ontem.
    //
    // Em lote, uma leitura de regras para o extrato inteiro. Uma consulta por
    // linha faria dezenas de viagens ao banco a cada abertura da tela.
    //
    // NAO derruba a tela se falhar: a sugestao de categoria e um enfeite desta
    // resposta, enquanto as linhas e a conciliacao sao o conteudo dela. Ver
    // `lerInsumos` em lib/services/categorization.ts.
    const { porLinha: categorias, disponivel: categoriasDisponiveis } =
      await sugerirParaLinhas(
        supabase,
        user.id,
        pendentes.map((l) => ({ id: l.id, description: l.description ?? "", amount: l.amount }))
      );

    // TRANSFERENCIA ENTRE CONTAS PROPRIAS (QA M1)
    // ------------------------------------------
    // Pix de/para o proprio titular, e dinheiro guardado no proprio banco. A
    // linha so ganha a SUGESTAO; confirmar como receita ou despesa continua
    // possivel. No cartao nao se aplica: transferencia nao entra em cartao.
    const dicas = new Map<string, TransferenciaPropria>();
    if (pendentes.length > 0) {
      const { data: conta } = await supabase
        .from("financial_accounts")
        .select("account_type")
        .eq("id", extrato.account_id)
        .maybeSingle();
      if (conta && conta.account_type !== "credit_card") {
        const { data: perfil } = await supabase
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle();
        for (const l of pendentes) {
          const dica = pareceTransferenciaPropria(l.description ?? "", perfil?.full_name ?? null);
          if (dica) dicas.set(l.id, dica);
        }
      }
    }

    // A CONTA PREVISTA QUE A LINHA PAGA (090)
    // ---------------------------------------------
    // "Pix Tiago Donizete de Moraes" e o Aluguel. A linha ganha a sugestao de
    // dar baixa na conta prevista em vez de virar um lancamento solto -- que e
    // como o condominio, o IPTU e o aluguel de 10/12 entraram em dobro. So
    // para a linha que NAO casou com um lancamento existente: essa ja tem o
    // "E o mesmo", e o lancamento existente e quem deve ser fundido.
    // Sugestao, nunca baixa sozinha: confirmar e um clique da pessoa.
    const contasPrevistas = new Map<
      string,
      { id: string; description: string | null; amount: number; due_date: string; by_alias: boolean }
    >();
    const semCasamento = pendentes.filter((l) => !sugestoes.get(l.fingerprint));
    if (semCasamento.length > 0) {
      const datas = semCasamento.map((l) => String(l.posted_at).slice(0, 10)).sort();
      const previstas = await previstasEmAbertoPerto(
        supabase,
        user.id,
        somarDias(datas[0], -JANELA_DA_SUGESTAO),
        somarDias(datas[datas.length - 1], JANELA_DA_SUGESTAO)
      );
      if (previstas.length > 0) {
        const comoLancamento = semCasamento.map((l) => ({
          id: l.id as string,
          user_id: user.id,
          amount: Number(l.amount),
          transaction_date: String(l.posted_at).slice(0, 10),
          transaction_type: tipoPeloSinal(Number(l.amount)),
          category_id: categorias.get(l.id)?.categoryId ?? null,
          description: l.description ?? "",
        }));
        const porLinha = previstasDasLinhas(comoLancamento, previstas);
        porLinha.forEach((p, idLinha) => {
          const linha = comoLancamento.find((l) => l.id === idLinha);
          contasPrevistas.set(idLinha, {
            id: p.id,
            description: p.description ?? null,
            amount: Math.abs(Number(p.amount)),
            due_date: p.due_date,
            by_alias: apelidoReconhece(p.apelidos, linha?.description),
          });
        });
      }
    }

    return NextResponse.json({
      import: extrato,
      entries: (linhas ?? []).map((l) => {
        const s = sugestoes.get(l.fingerprint);
        const c = categorias.get(l.id);
        return {
          ...l,
          suggestion: s
            ? {
                transaction: sugeridoPorId.get(s.transactionId) ?? null,
                day_gap: s.dayGap,
                similarity: s.similarity,
                // existente - extrato, em reais. Diferente de 0 so por centavos
                // (TOLERANCIA_CENTAVOS_PADRAO): a tela mostra antes do "É o mesmo".
                amount_gap: s.amountGap,
              }
            : null,
          // Possivel duplicata de uma linha de OUTRO extrato da mesma conta.
          duplicate_of: duplicatas.get(l.id) ?? null,
          transfer_hint: dicas.get(l.id) ?? null,
          // A conta prevista que esta linha parece pagar (090).
          scheduled_match: contasPrevistas.get(l.id) ?? null,
          // `origin` viaja junto de proposito: e o que permite a tela tratar a
          // regra ("voce ja disse que isto e X") diferente do palpite ("acho
          // que e X"). Sem o campo, as duas teriam a mesma cara e o usuario
          // confiaria no chute tanto quanto na propria decisao.
          category_suggestion: c
            ? {
                category_id: c.categoryId,
                category_name: c.categoryName,
                origin: c.origin,
                matched_key: c.matchedKey,
              }
            : null,
        };
      }),
      // false = a consulta de regras/categorias falhou, e TODA `category_suggestion`
      // acima e null por isso -- nao porque nao haja regra. Sem este campo os dois
      // casos sao indistinguiveis na resposta, e "a regra que criei parou de
      // funcionar" viraria uma investigacao sem pista nenhuma.
      category_suggestions_available: categoriasDisponiveis,
    });
  } catch (error) {
    console.error("Erro na API do extrato:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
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

    // As linhas ja importadas viraram lancamentos de verdade, e apagar o
    // extrato NAO pode apagar dinheiro. O ON DELETE CASCADE do 009 leva as
    // linhas embora, mas as financial_transactions ficam -- o que fica em
    // aberto e que os fingerprints somem junto, e reimportar o mesmo arquivo
    // voltaria a oferecer o que ja foi importado.
    const { count } = await supabase
      .from("statement_entries")
      .select("id", { count: "exact", head: true })
      .eq("import_id", params.id)
      .in("status", ["imported", "linked"]);

    if ((count ?? 0) > 0) {
      return NextResponse.json(
        {
          error: `Este extrato já virou ${count} lançamento(s). Apagar agora faria o app oferecer os mesmos lançamentos de novo numa próxima importação.`,
        },
        { status: 409 }
      );
    }

    const { error } = await supabase
      .from("statement_imports")
      .delete()
      .eq("id", params.id);

    if (error) {
      console.error("Erro ao descartar extrato:", error);
      return NextResponse.json(
        { error: "Não foi possível descartar o extrato" },
        { status: 500 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Erro ao descartar extrato:", error);
    return NextResponse.json({ error: "Erro interno" }, { status: 500 });
  }
}
