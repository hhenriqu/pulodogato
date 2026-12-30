#!/usr/bin/env node
// =====================================================
// PULODOGATO - as tres acoes de uma linha da lista (HMO-301)
// =====================================================
//   npm run test:acoes-da-linha
//
// `lib/acoes-da-linha.ts` e a peneira que decide QUAIS dos tres botoes
// (Editar / Excluir / Confirmar) cada linha ganha, e PARA ONDE cada um vai.
//
// POR QUE ISTO E UMA SUITE PROPRIA, E NAO UM `&&` NO JSX
// -----------------------------------------------------
// Porque os cinco modos de falha desta peneira produzem o MESMO resultado na
// tela -- um botao que aparece -- e se separam so depois do clique, onde quem
// clicou nao tem como ligar a causa ao efeito:
//
//   * fatura ABERTA: id sintetico (`fatura:2026-08-01:<uuid>`) numa URL de
//     baixa -> 404, que se le como "o app nao conseguiu";
//   * fatura FECHADA: a baixa exige a conta pagadora no corpo -> erro em TODO
//     clique;
//   * linha REALIZADA com "Confirmar": gravaria a SEGUNDA PERNA do mesmo
//     dinheiro -- que e exatamente como este app ja contou despesa duas vezes;
//   * linha de OUTRO membro do grupo: a RLS recusa, e **`UPDATE` recusado pela
//     RLS volta 200 sem alterar nada**. O app diz "pronto" e a linha fica;
//   * perna de transferencia aberta na tela de despesa: a outra perna fica
//     ORFA, e o patrimonio erra pelo valor inteiro sem nada parecer errado.
//
// Nenhum dos cinco levanta excecao, nenhum aparece no `tsc` e nenhum muda um
// pixel antes do clique.
//
// O QUE ESTA SUITE NAO COBRE
// --------------------------
// QUE O BOTAO ESTEJA DESENHADO. Ela afirma sobre as funcoes; o HTML e
// `npm run test:secao-da-tela`, e o CLIQUE chegando na rota e a linha mudando
// de secao e `npm run test:lista-na-tela` (Chromium). As tres medem coisas
// diferentes, e as tres passam verde com as outras duas quebradas.
// =====================================================

import test from "node:test";
import assert from "node:assert/strict";

const {
  MOTIVO_ACAO_EM_OUTRA_LINHA,
  MOTIVO_ACAO_NESTA_LINHA,
  MOTIVO_SEM_REDE,
  ROTULO_DE_EDITAR,
  ROTULO_DE_EXCLUIR,
  ROTULO_DE_PAGAR,
  avisoDaExclusao,
  caminhoDeEdicao,
  motivoDoBotaoTravado,
  motivoSemAcoes,
  motivoSemEditar,
  tituloDoBotao,
  pedidoDeConfirmacao,
  pedidoDeEdicaoDaPrevista,
  pedidoDeExclusao,
  perguntaOAlcance,
  podeAgirNaLinha,
  podeConfirmar,
  podeEditar,
  podeExcluir,
  podeMudarOsTotais,
  podeFundirComPrevista,
  podePagarAFatura,
  rotuloDeConfirmar,
  rotuloDeMudarOsTotais,
  seloDaLinha,
  pedidoDeMudarOsTotais,
  ROTULO_DE_TIRAR_DOS_TOTAIS,
  ROTULO_DE_VOLTAR_AOS_TOTAIS,
  SELO_FORA_DOS_TOTAIS,
  AVISO_DO_FLAG_DOS_TOTAIS,
} = await import("../.tmp-acoes-da-linha/lib/acoes-da-linha.js");

// A CADEIA DE PRODUCAO INTEIRA, e nao uma fixture escrita a mao -- HMO-311.
// Ver o ultimo bloco deste arquivo para por que ela precisa estar aqui.
const { sintetizarFaturasAbertas } = await import(
  "../.tmp-acoes-da-linha/lib/agenda-do-cartao.js"
);
const { linhaPrevista } = await import(
  "../.tmp-acoes-da-linha/lib/telas-de-movimentacao.js"
);

const CARTAO = "33333333-3333-4333-b333-333333333333";

/** Uma conta prevista comum, minha e gravada: o caso em que TUDO aparece. */
const prevista = (extra = {}) => ({
  id: "s1",
  gravada: true,
  origem: "previsto",
  tipo: "expense",
  natureza: "despesa",
  posso_editar: true,
  ...extra,
});

/** Uma linha realizada comum, minha. */
const realizada = (extra = {}) => ({
  id: "t1",
  gravada: true,
  origem: "realizado",
  tipo: "expense",
  natureza: "despesa",
  posso_editar: true,
  ...extra,
});

/** A fatura ABERTA sintetizada: chave com prefixo, e sem linha no banco. */
const faturaAberta = () =>
  prevista({
    id: `fatura:2026-08-01:${CARTAO}`,
    gravada: false,
    natureza: "fatura",
    posso_editar: false,
  });

/** A fatura FECHADA: `scheduled_transaction` de verdade, minha e gravada. */
const faturaFechada = () =>
  prevista({ id: "s-fatura", natureza: "fatura" });

// ---------------------------------------------------------------------------
// OS TRES SABORES DE FATURA, TODOS MEUS -- HMO-311
// ---------------------------------------------------------------------------
// `faturaAberta()` acima tem `posso_editar: false`, e por isso ela nao serve
// para medir o botao novo: ela recusaria pelo criterio errado, e o bloco
// passaria verde com `natureza` esquecido.
//
// E CUIDADO COM O QUE AQUELA FIXTURE DIZ. Ela NAO e mais a fatura aberta de
// producao -- desde a HMO-311 a sintetizada carrega `user_id` e chega a tela
// `posso_editar: true` (ver o bloco 11, no fim deste arquivo, onde a cadeia de
// producao e montada de verdade). Ela continua valendo como o caso NEGATIVO:
// uma linha de fatura que nao e minha. Nenhuma fixture escrita a mao prova de
// onde `posso_editar` vem -- foi exatamente isso que deixou o botao sumir em
// producao com 104 assercoes verdes.

/** Sabor 1: a aberta sintetizada -- `gravada: false`, sem id de banco. */
const faturaAbertaMinha = () =>
  prevista({
    id: `fatura:2026-08-01:${CARTAO}`,
    gravada: false,
    natureza: "fatura",
    posso_editar: true,
  });

// E OS SABORES 2 E 3 SAO A MESMA ENTRADA AQUI, de propósito nao repetidos: a
// fatura FECHADA e a previsao DIGITADA ligada ao elo diferem em
// `elo_da_fatura`, que nao e campo de `LinhaAcionavel` -- esta peneira nao pode
// distingui-las, e um segundo caso "sabor 3" seria um bloco que nao mede nada.
// Onde a diferenca existe: em `decisaoDePagamentoDaFatura` (por `gravada`, com
// mutante obrigatorio em `npm run mutantes:pagamento-da-fatura`) e na MARCACAO
// (so a fatura leva o nome do cartao como link -- `npm run test:secao-da-tela`).

// ---------------------------------------------------------------------------
// 1. O caso base -- sem ele, tudo abaixo passaria por vacuidade
// ---------------------------------------------------------------------------

test("CONTROLE: a conta prevista minha e gravada ganha os TRES botoes", () => {
  // Este bloco e o controle positivo da suite inteira. Uma peneira que
  // devolvesse `false` em tudo passaria em cada assercao NEGATIVA daqui para
  // baixo -- e o sintoma no app seria a lista inteira sem botao nenhum, que e
  // precisamente o estado de antes desta issue.
  const linha = prevista();

  assert.equal(podeAgirNaLinha(linha), true);
  assert.equal(podeConfirmar(linha), true);
  assert.equal(podeEditar(linha), true);
  assert.equal(podeExcluir(linha), true);
  assert.equal(motivoSemEditar(linha), null);
});

test("CONTROLE: a linha realizada minha ganha DOIS -- nao tres", () => {
  const linha = realizada();

  assert.equal(podeEditar(linha), true);
  assert.equal(podeExcluir(linha), true);
  assert.equal(podeConfirmar(linha), false);
});

// ---------------------------------------------------------------------------
// 2. Regra 1: "Confirmar" so existe no PREVISTO
// ---------------------------------------------------------------------------

test("linha realizada NAO tem Confirmar, em nenhuma das tres telas", () => {
  // Confirmar o que ja aconteceu gravaria a segunda perna do MESMO dinheiro.
  // E por tela porque o botao e por tela: um `if` escrito so no caminho da
  // despesa deixaria Receitas e Transferencias com o botao.
  for (const tipo of ["income", "expense", "transfer"]) {
    assert.equal(
      podeConfirmar(realizada({ tipo })),
      false,
      `a realizada da tela ${tipo} ganhou Confirmar`
    );
    assert.equal(
      pedidoDeConfirmacao(realizada({ tipo })),
      null,
      `a realizada da tela ${tipo} montou um pedido de baixa`
    );
  }
});

test("a baixa vai para /pay da conta prevista, com o id DELA", () => {
  const pedido = pedidoDeConfirmacao(prevista({ id: "abc-123" }));

  assert.deepEqual(pedido, {
    metodo: "POST",
    url: "/api/scheduled-transactions/abc-123/pay",
    corpo: {},
  });
});

test("o id entra PERCENTO-CODIFICADO -- nada do id vira caminho novo", () => {
  // Um id com `/` montaria `/api/scheduled-transactions/a/b/pay`, que e OUTRA
  // rota (ou um 404). Nao acontece com uuid, e acontece com a chave sintetica
  // da fatura -- que e justamente a que tem de nao chegar aqui.
  const pedido = pedidoDeConfirmacao(prevista({ id: "a/b" }));
  assert.equal(pedido.url, "/api/scheduled-transactions/a%2Fb/pay");
});

// ---------------------------------------------------------------------------
// 3. Regra 2: uma acao, TRES rotulos
// ---------------------------------------------------------------------------

test("o verbo da baixa segue a DIRECAO da linha -- e os tres textos diferem", () => {
  assert.equal(rotuloDeConfirmar("income"), "Confirmar recebimento");
  assert.equal(rotuloDeConfirmar("expense"), "Confirmar pagamento");
  assert.equal(rotuloDeConfirmar("transfer"), "Confirmar transferência");

  // OS TRES DISTINTOS ENTRE SI, e nao so "cada um e o texto que eu escrevi":
  // um `rotuloDeConfirmar` que devolvesse sempre a mesma string passaria nas
  // tres assercoes acima se as tres esperassem o mesmo texto -- e o defeito
  // real e exatamente este, um rotulo so fazendo duas telas mentir.
  const todos = ["income", "expense", "transfer"].map(rotuloDeConfirmar);
  assert.equal(new Set(todos).size, 3, `rotulos repetidos: ${todos}`);

  // E "recebimento" nao aparece na tela de Despesas nem vice-versa.
  assert.ok(!rotuloDeConfirmar("expense").includes("receb"));
  assert.ok(!rotuloDeConfirmar("income").includes("pagam"));
});

test("a URL da baixa e a MESMA nas tres telas -- muda o texto, nao a rota", () => {
  const urls = ["income", "expense", "transfer"].map(
    (tipo) => pedidoDeConfirmacao(prevista({ tipo })).url
  );

  assert.equal(new Set(urls).size, 1, `a rota da baixa divergiu por tela: ${urls}`);
  assert.equal(urls[0], "/api/scheduled-transactions/s1/pay");
});

// ---------------------------------------------------------------------------
// 4. Regra 3: linha NAO GRAVADA nao ganha botao
// ---------------------------------------------------------------------------

test("a fatura ABERTA nao ganha botao nenhum, e nao monta URL nenhuma", () => {
  const linha = faturaAberta();

  assert.equal(podeAgirNaLinha(linha), false);
  assert.equal(podeConfirmar(linha), false);
  assert.equal(podeEditar(linha), false);
  assert.equal(podeExcluir(linha), false);
  assert.equal(pedidoDeConfirmacao(linha), null);
  assert.equal(pedidoDeExclusao(linha), null);
  assert.equal(avisoDaExclusao(linha, "Fatura Nubank"), null);
  assert.equal(caminhoDeEdicao(linha, "/dashboard/despesas", null), null);
});

test("`gravada: false` recusa SOZINHO -- mesmo com posso_editar e natureza comum", () => {
  // Os tres criterios de `podeAgirNaLinha` sao testados um a um porque eles sao
  // CONJUNCAO: com dois deles escritos e o terceiro esquecido, a peneira
  // continua recusando a maioria das linhas e passa por funcionando. Aqui cada
  // bloco deixa os outros dois VALIDOS.
  const linha = prevista({ gravada: false, natureza: "despesa", posso_editar: true });
  assert.equal(podeAgirNaLinha(linha), false, "`gravada: false` passou");
});

test("a parcela do MyBank que EU DEVO nao ganha botao nenhum -- HMO-377", () => {
  // O CUIDADO QUE A ISSUE NOMEIA, medido. A parcela que a pessoa deve a uma
  // conexao entrou na aba Despesas nesta issue, e ela vem da view
  // `mybank_due_entries` -- nao de `scheduled_transactions`. Entao:
  //
  //   * `gravada: false`, porque ela nao existe naquela tabela;
  //   * `posso_editar: true`, porque a divida E dela (a rota carimba o dono com
  //     `comODonoDaLeitura`);
  //   * `id` e a chave canonica `mybank:<id>`, e nao um uuid.
  //
  // E E A COMBINACAO QUE IMPORTA: `posso_editar: true` sozinho convidaria os
  // tres botoes, e a regra 3 (`gravada`) e a unica coisa entre a linha e um
  // `POST /api/scheduled-transactions/mybank:<id>/pay`. Aquela rota responderia
  // 404 -- que, para quem clicou, se le como "o app nao conseguiu" -- e a
  // parcela TEM onde ser operada: /dashboard/mybank e o bloco de Contas a Pagar,
  // onde o botao manda `PATCH /api/mybank/installments/[id]`.
  const parcela = prevista({
    id: "mybank:cccccccc-0000-0000-0000-000000000003",
    gravada: false,
    natureza: "mybank",
    posso_editar: true,
    tipo: "expense",
  });

  assert.equal(parcela.posso_editar, true, "o caso precisa ser MEU para valer");

  assert.equal(podeAgirNaLinha(parcela), false);
  assert.equal(podeConfirmar(parcela), false);
  assert.equal(podeEditar(parcela), false);
  assert.equal(podeExcluir(parcela), false);

  // E NENHUMA URL E MONTADA. E o que o `null` de contrato existe para garantir:
  // sem ele, a chave `mybank:...` viraria caminho numa rota de
  // `scheduled-transactions`.
  assert.equal(pedidoDeConfirmacao(parcela), null);
  assert.equal(pedidoDeExclusao(parcela), null);
  assert.equal(caminhoDeEdicao(parcela, "/dashboard/despesas", null), null);

  // Nem o botao da fatura: `natureza` nao e "fatura", e aquele caminho e o
  // UNICO que ignora `gravada` de proposito (ele materializa a fatura aberta
  // antes de pagar). A parcela do MyBank nao tem equivalente.
  assert.equal(podePagarAFatura(parcela), false);

  // E o Editar nao fica nem APAGADO, pela razao da linha de outro membro: um
  // botao cinza sem motivo e indistinguivel de tela quebrada.
  assert.equal(motivoSemEditar(parcela), null);
});

// ---------------------------------------------------------------------------
// 5. Regra 4: sem `posso_editar` nao sai botao
// ---------------------------------------------------------------------------

test("`posso_editar: false` recusa SOZINHO -- a linha de outro membro do grupo", () => {
  const linha = prevista({ posso_editar: false, gravada: true, natureza: "despesa" });

  assert.equal(podeAgirNaLinha(linha), false);
  assert.equal(podeConfirmar(linha), false);
  assert.equal(podeEditar(linha), false);
  assert.equal(podeExcluir(linha), false);
  assert.equal(pedidoDeExclusao(linha), null);
  // E o Editar nao fica nem APAGADO: um botao cinza sobre linha alheia
  // convidaria a tentar o que a RLS nunca vai deixar.
  assert.equal(motivoSemEditar(linha), null);
});

test("o mesmo vale para a linha REALIZADA de outro membro", () => {
  const linha = realizada({ posso_editar: false });
  assert.equal(podeExcluir(linha), false);
  assert.equal(pedidoDeExclusao(linha), null);
  assert.equal(caminhoDeEdicao(linha, "/dashboard/despesas", null), null);
});

// ---------------------------------------------------------------------------
// 6. Regra 5: a fatura FECHADA tambem nao, e por outra razao
// ---------------------------------------------------------------------------

test("`natureza: 'fatura'` recusa SOZINHO -- mesmo gravada e minha", () => {
  // A fatura fechada tem id de banco e e minha: ela passa pelas regras 3 e 4.
  // O que a recusa e a 5 -- a baixa dela exige a conta pagadora, e a linha dela
  // e um `<a>` para a tela do cartao (botao dentro de ancora navegaria junto).
  const linha = faturaFechada();

  assert.equal(linha.gravada, true, "o caso precisa estar gravado para valer");
  assert.equal(linha.posso_editar, true, "o caso precisa ser meu para valer");
  assert.equal(podeAgirNaLinha(linha), false);
  assert.equal(podeConfirmar(linha), false);
  assert.equal(podeExcluir(linha), false);
  assert.equal(pedidoDeConfirmacao(linha), null);
});

// ---------------------------------------------------------------------------
// 6b. O DESTINO PROPRIO DA FATURA -- `podePagarAFatura` (HMO-311, fase 14)
// ---------------------------------------------------------------------------
// "Precisa colocar o botao de pagar tbm na fatura do cartao em despesas."
//
// Os blocos acima provam que a fatura nao entra na baixa GENERICA, e isso
// continua valendo. O que esta secao mede e o caminho NOVO, e a armadilha dele e
// que ele CONTRADIZ a regra 3 em `gravada` -- de proposito.

test("CONTROLE: a fatura ABERTA (gravada: false) GANHA o botao Pagar", () => {
  // O CONTROLE POSITIVO desta secao, e o caso que ela existe para alcancar: a
  // fatura aberta sintetizada e a terceira fonte do «Previsto» da tela de
  // Despesas, e em muitos meses a maior.
  //
  // Sem este bloco, um `podePagarAFatura` que copiasse `podeAgirNaLinha`
  // (recusando `gravada: false`) passaria em todos os blocos negativos abaixo --
  // e o sintoma no app seria a fatura aberta continuando sem botao, que e
  // exatamente o estado de antes desta fase.
  const linha = faturaAbertaMinha();

  assert.equal(linha.gravada, false, "o caso precisa ser NAO gravado para valer");
  assert.equal(podePagarAFatura(linha), true);

  // E A BAIXA GENERICA CONTINUA RECUSADA. As duas coisas de uma vez: o botao
  // novo existe E nenhum caminho monta a URL com a chave sintetica.
  assert.equal(podeAgirNaLinha(linha), false);
  assert.equal(podeConfirmar(linha), false);
  assert.equal(pedidoDeConfirmacao(linha), null);
  assert.equal(pedidoDeExclusao(linha), null);
});

test("a fatura FECHADA, gravada e minha, tambem ganha Pagar", () => {
  const linha = faturaFechada();

  assert.equal(linha.gravada, true);
  assert.equal(podePagarAFatura(linha), true);
  // Pagar e o UNICO botao dela: Editar e Excluir continuam fora (regra 5).
  assert.equal(podeEditar(linha), false);
  assert.equal(podeExcluir(linha), false);
});

test("`posso_editar: false` TIRA o Pagar -- a fatura de outro membro do grupo", () => {
  // A regra 4 vale para o botao novo inteira e sem desconto, e este bloco e o
  // que mata o mutante que a tira da condicao. O modo de falha e o caro: a RLS
  // recusa a escrita e **UPDATE filtrado pela RLS volta 200 sem alterar nada**
  // -- o dialogo diria "Fatura paga", o saldo nao mudaria, e a pessoa pagaria de
  // novo pelo banco.
  //
  // A lista de Despesas inclui linha de outro membro desde a HMO-303, entao isto
  // nao e hipotetico. E ele mede nos TRES sabores: com um so, um `posso_editar`
  // escrito em um ramo deixaria os outros dois passando.
  for (const sabor of [faturaAbertaMinha(), faturaFechada()]) {
    assert.equal(
      podePagarAFatura({ ...sabor, posso_editar: false }),
      false,
      `a fatura alheia (gravada: ${sabor.gravada}) ganhou Pagar`
    );
    // E o controle do par: a MESMA linha com `posso_editar: true` ganha. Sem
    // isto, a assercao acima ficaria verde numa funcao que devolve `false`
    // sempre.
    assert.equal(podePagarAFatura({ ...sabor, posso_editar: true }), true);
  }
});

test("a fatura do lado REALIZADO nao ganha Pagar -- ela ja foi paga", () => {
  // ESTE BLOCO DEIXOU DE MEDIR UM AMANHA NA HMO-264. Ate ela,
  // `natureza: "fatura"` nao existia no realizado (`linhaRealizada` escrevia
  // "fixa" ou "despesa") e o caso aqui era hipotetico. A fatura PAGA chega agora
  // ao lado realizado de verdade -- a perna de SAIDA do pagamento, reconhecida
  // pela chave canonica em `notes` --, e `origem === "previsto"` e o que impede
  // a tela de oferecer "Pagar" numa fatura JA paga: aquele `/pay` gravaria a
  // SEGUNDA perna do mesmo dinheiro.
  const paga = { ...faturaFechada(), origem: "realizado" };

  assert.equal(podePagarAFatura(paga), false);
  // O controle do par: a MESMA linha do lado previsto ganha.
  assert.equal(podePagarAFatura({ ...paga, origem: "previsto" }), true);
});

test("nenhuma natureza ALEM de fatura ganha Pagar -- nas tres telas", () => {
  // A SEGUNDA METADE DO CRITERIO, e ela e o que impede o botao de brotar em
  // Receitas: a mudanca desta fase passa pela MESMA `SecaoDaTela` que serve
  // Receitas e Transferencias. Nenhuma linha de receita carrega a chave canonica
  // da fatura, entao nenhuma tem `natureza: "fatura"` -- e e por `natureza` que
  // o botao e decidido, nao por "a linha tem rotulo".
  for (const tipo of ["income", "expense", "transfer"]) {
    for (const natureza of ["despesa", "fixa"]) {
      assert.equal(
        podePagarAFatura(prevista({ tipo, natureza })),
        false,
        `a linha ${natureza} da tela ${tipo} ganhou Pagar`
      );
    }
    // E o controle: na MESMA tela, a linha de fatura ganha. Sem ele o laco
    // acima passaria verde numa funcao que recusa tudo.
    assert.equal(podePagarAFatura(prevista({ tipo, natureza: "fatura" })), true);
  }
});

test("o rotulo e 'Pagar', e NAO um dos tres verbos de Confirmar", () => {
  // Os dois prometem coisas diferentes: "Confirmar" diz que o clique ja
  // resolveu, e e verdade nas outras linhas -- a baixa sai no proprio clique.
  // O da fatura ABRE UM DIALOGO e pergunta de onde o dinheiro saiu; quem clicou
  // ainda tem uma escolha a fazer, e pode desistir.
  assert.equal(ROTULO_DE_PAGAR, "Pagar");

  for (const tipo of ["income", "expense", "transfer"]) {
    assert.notEqual(
      ROTULO_DE_PAGAR,
      rotuloDeConfirmar(tipo),
      `o rotulo da fatura colidiu com o da baixa da tela ${tipo}`
    );
  }
});

test("a conta FIXA (que tambem e rotulada) continua ganhando os tres", () => {
  // Controle da regra 5: ela e sobre `"fatura"`, nao sobre "a linha tem
  // rotulo". Um `natureza !== "despesa"` escrito no lugar tiraria os botoes de
  // toda conta fixa -- que e a maioria das linhas previstas de quem usa o app.
  const fixa = prevista({ natureza: "fixa" });

  assert.equal(podeConfirmar(fixa), true);
  assert.equal(podeEditar(fixa), true);
  assert.equal(podeExcluir(fixa), true);
});

// ---------------------------------------------------------------------------
// 7. Editar: a perna de transferencia JA GRAVADA
// ---------------------------------------------------------------------------

test("a transferencia REALIZADA nao se edita -- e o botao diz por que", () => {
  const linha = realizada({ tipo: "transfer" });

  assert.equal(podeEditar(linha), false);
  assert.equal(caminhoDeEdicao(linha, "/dashboard/transferencias", null), null);

  const motivo = motivoSemEditar(linha);
  assert.ok(motivo, "o Editar apagado ficou sem motivo escrito");
  assert.match(motivo, /duas pernas/);
  assert.match(motivo, /órfã/);

  // E ela CONTINUA podendo ser excluida: a exclusao apaga as duas pernas.
  assert.equal(podeExcluir(linha), true);
});

test("a transferencia PREVISTA se edita -- ela e UMA linha com as duas contas", () => {
  // A diferenca e real e nao um detalhe: as duas pernas nascem na BAIXA
  // (`pagarTransferencia`), nao na agenda. Recusar as duas juntas tiraria a
  // edicao da unica tela em que a transferencia recorrente aparece.
  const linha = prevista({ tipo: "transfer" });

  assert.equal(podeEditar(linha), true);
  assert.equal(motivoSemEditar(linha), null);
});

// ---------------------------------------------------------------------------
// 8. Para onde cada exclusao vai
// ---------------------------------------------------------------------------

test("a conta prevista sai pela rota da agenda, com `alcance` EXPLICITO", () => {
  const pedido = pedidoDeExclusao(prevista({ id: "s9" }));

  assert.deepEqual(pedido, {
    metodo: "DELETE",
    url: "/api/scheduled-transactions/s9",
    corpo: { alcance: "apenas_esta" },
  });
});

test("o alcance e `apenas_esta`, e NUNCA `todas` -- a serie nao sai por aqui", () => {
  // `todas` chama `encerrarRegra`, o mesmo caminho de
  // DELETE /api/recurring-rules/{id}: ele encerra o gasto fixo inteiro. Um
  // clique distraido nao pode encerrar uma serie, e esta tela nao pergunta o
  // alcance (quem pergunta e Contas a Pagar, HMO-228).
  for (const natureza of ["despesa", "fixa"]) {
    const pedido = pedidoDeExclusao(prevista({ natureza }));
    assert.equal(pedido.corpo.alcance, "apenas_esta", `natureza ${natureza}`);
  }
});

test("a transferencia realizada sai pela rota que apaga AS DUAS pernas", () => {
  // Pela rota de lancamento comum a FK `ON DELETE SET NULL` do 015 nao reclama:
  // a outra perna FICA, com o elo zerado, mexendo o saldo de UMA conta. Meia
  // transferencia nao tem sintoma -- o extrato parece completo e o patrimonio
  // esta errado pelo valor inteiro.
  const pedido = pedidoDeExclusao(realizada({ id: "t9", tipo: "transfer" }));

  assert.deepEqual(pedido, {
    metodo: "DELETE",
    url: "/api/movimentacoes/transferencia?id=t9",
  });
  assert.ok(
    !pedido.url.includes("personal-finance"),
    "a transferencia foi para a rota de lancamento comum -- a outra perna ficaria"
  );
});

test("a receita e a despesa realizadas saem pela rota de lancamento", () => {
  for (const tipo of ["income", "expense"]) {
    const pedido = pedidoDeExclusao(realizada({ id: "t9", tipo }));
    assert.deepEqual(pedido, {
      metodo: "DELETE",
      url: "/api/personal-finance/transactions/t9",
    });
  }
});

test("as tres exclusoes vao para rotas DIFERENTES -- nenhuma colapsou nas outras", () => {
  const urls = [
    pedidoDeExclusao(prevista()).url,
    pedidoDeExclusao(realizada({ tipo: "transfer" })).url,
    pedidoDeExclusao(realizada({ tipo: "expense" })).url,
  ];
  assert.equal(new Set(urls).size, 3, `rotas repetidas: ${urls}`);
});

// ---------------------------------------------------------------------------
// 9. A frase da confirmacao: ocorrencia x regra fixa
// ---------------------------------------------------------------------------

test("a frase da conta FIXA diz que a REGRA continua -- a da avulsa, que nao volta", () => {
  // As duas respondem 200 e as duas tiram a linha da tela: NADA no app
  // distingue uma da outra depois do clique. Quem clicou em Excluir num aluguel
  // fixo e viu a linha sumir concluiu que o aluguel acabou -- e ele volta no mes
  // seguinte.
  const daFixa = avisoDaExclusao(prevista({ natureza: "fixa" }), "Aluguel");
  const daAvulsa = avisoDaExclusao(prevista({ natureza: "despesa" }), "Boleto");

  assert.match(daFixa, /ocorrência/);
  assert.match(daFixa, /continua ativo/);
  assert.match(daFixa, /gerar as próximas/);
  assert.ok(daFixa.includes('"Aluguel"'), daFixa);

  assert.match(daAvulsa, /excluída de vez|não volta/);
  assert.ok(daAvulsa.includes('"Boleto"'), daAvulsa);

  // AS DUAS FRASES SAO DIFERENTES, e esta e a assercao que importa: um texto
  // unico para os dois casos passaria em metade dos `match` acima e seria o
  // defeito inteiro.
  assert.notEqual(daFixa, daAvulsa);
  // E a da avulsa NAO promete que alguma coisa continua.
  assert.ok(!daAvulsa.includes("continua ativo"), daAvulsa);
});

test("a frase da transferencia avisa das DUAS pernas", () => {
  const frase = avisoDaExclusao(realizada({ tipo: "transfer" }), "Itaú → Nubank");

  assert.match(frase, /DUAS contas/);
  assert.match(frase, /duas pernas/);
});

test("a frase do lancamento comum nao fala de serie nem de pernas", () => {
  const frase = avisoDaExclusao(realizada({ tipo: "expense" }), "Mercado");

  assert.ok(frase.includes('"Mercado"'), frase);
  assert.ok(!frase.includes("perna"), frase);
  assert.ok(!frase.includes("gasto fixo"), frase);
});

test("linha sem descricao nao vira a palavra 'null' na pergunta", () => {
  // `descricao` e `string | null` em `LinhaDaTela`, e a lista mostra "Sem
  // descrição" nesse caso. Uma interpolacao crua perguntaria 'Excluir "null"?'.
  for (const nome of [null, undefined, "", "   "]) {
    const frase = avisoDaExclusao(realizada(), nome);
    assert.ok(!frase.includes("null"), frase);
    assert.ok(!frase.includes("undefined"), frase);
    assert.ok(frase.includes("este lançamento"), frase);
  }
});

// ---------------------------------------------------------------------------
// 10. O caminho de edicao da linha realizada
// ---------------------------------------------------------------------------

test("o Editar da realizada leva `?id=` e o `?origem=` de volta para esta tela", () => {
  const caminho = caminhoDeEdicao(
    realizada({ id: "t7" }),
    "/dashboard/movimentacoes/despesa",
    "/dashboard/despesas?de=2026-08-01&ate=2026-08-31"
  );

  assert.match(caminho, /^\/dashboard\/movimentacoes\/despesa\?id=t7&origem=/);
  // A ORIGEM LEVA O PERIODO DENTRO (HMO-249): sem ele, fechar a edicao de uma
  // despesa de agosto devolveria a pessoa ao mes corrente, onde ela nao esta.
  assert.ok(
    decodeURIComponent(caminho).includes("de=2026-08-01&ate=2026-08-31"),
    caminho
  );
});

test("a origem de FORA e descartada, e o caminho continua valendo", () => {
  // `comOrigem` passa por `origemSegura`, que recusa host externo. O que esta
  // assercao garante e que a recusa nao leva o `?id=` junto: sem o id, o
  // formulario abriria VAZIO e o Salvar criaria um lancamento NOVO em vez de
  // editar o que a pessoa clicou -- dois lancamentos onde havia um.
  const caminho = caminhoDeEdicao(
    realizada({ id: "t7" }),
    "/dashboard/movimentacoes/despesa",
    "//golpe.example"
  );

  assert.equal(caminho, "/dashboard/movimentacoes/despesa?id=t7");
  assert.ok(!caminho.includes("golpe"), caminho);
});

test("a PREVISTA nao tem caminho de edicao -- ela se edita no formulario em linha", () => {
  // `?id=` do formulario completo le `financial_transactions`; uma conta
  // prevista nao esta la. O caminho montado abriria um formulario vazio.
  assert.equal(
    caminhoDeEdicao(prevista(), "/dashboard/movimentacoes/despesa", null),
    null
  );
  // E ela CONTINUA editavel -- so por outro caminho.
  assert.equal(podeEditar(prevista()), true);
});

// ---------------------------------------------------------------------------
// 11. O PATCH da conta prevista, e as tres recusas dele
// ---------------------------------------------------------------------------

const EDICAO_OK = {
  descricao: "Aluguel",
  valor: "2500,00",
  vencimento: "2026-11-05",
};

test("o PATCH leva os tres campos, o valor em NUMERO e o alcance escrito", () => {
  const r = pedidoDeEdicaoDaPrevista(prevista({ id: "s5" }), EDICAO_OK);

  assert.ok(!("erro" in r), JSON.stringify(r));
  assert.deepEqual(r.pedido, {
    metodo: "PATCH",
    url: "/api/scheduled-transactions/s5",
    corpo: {
      description: "Aluguel",
      amount: 2500,
      due_date: "2026-11-05",
      alcance: "apenas_esta",
    },
  });
});

test("a VIRGULA decimal chega como numero, e o ponto de milhar nao multiplica", () => {
  // `Number("1.234,56")` e NaN, e `type="number"` DESCARTA a virgula enquanto se
  // digita (medido na HMO-271) -- por isso o campo e `text` e a conversao mora
  // aqui. O erro na direcao oposta e pior: "1.234,56" lido como 1.234 grava um
  // aluguel de R$ 1,23.
  const casos = [
    ["2500,00", 2500],
    ["1.234,56", 1234.56],
    ["1234.56", 123456],
    ["0,99", 0.99],
    ["10", 10],
  ];

  for (const [digitado, esperado] of casos) {
    const r = pedidoDeEdicaoDaPrevista(prevista(), { ...EDICAO_OK, valor: digitado });
    assert.ok(!("erro" in r), `"${digitado}" foi recusado: ${JSON.stringify(r)}`);
    assert.equal(r.pedido.corpo.amount, esperado, `"${digitado}"`);
  }
});

test("valor vazio, zero, negativo ou lixo e RECUSADO antes de sair", () => {
  // `Number("")` e 0, que NAO e NaN e passa por qualquer `isNaN`: sem a guarda
  // de `> 0`, o PATCH sairia com `amount: 0` e a rota responderia 400 com texto
  // em portugues que a tela mostraria como erro de servidor.
  for (const valor of ["", "   ", "0", "0,00", "-10", "abc", "R$ 10"]) {
    const r = pedidoDeEdicaoDaPrevista(prevista(), { ...EDICAO_OK, valor });
    assert.ok("erro" in r, `"${valor}" passou`);
    assert.match(r.erro, /maior que zero/);
  }
});

test("descricao vazia e vencimento mal formado sao RECUSADOS, cada um com o seu texto", () => {
  const semDescricao = pedidoDeEdicaoDaPrevista(prevista(), {
    ...EDICAO_OK,
    descricao: "   ",
  });
  assert.ok("erro" in semDescricao);
  assert.match(semDescricao.erro, /Descrição/);

  for (const vencimento of ["", "05/11/2026", "2026-11", "2026-13-99x"]) {
    const r = pedidoDeEdicaoDaPrevista(prevista(), { ...EDICAO_OK, vencimento });
    assert.ok("erro" in r, `"${vencimento}" passou`);
    assert.match(r.erro, /AAAA-MM-DD/);
  }
});

test("a descricao vai APARADA -- espaco em volta nao vira o nome da conta", () => {
  const r = pedidoDeEdicaoDaPrevista(prevista(), {
    ...EDICAO_OK,
    descricao: "  Aluguel  ",
  });
  assert.equal(r.pedido.corpo.description, "Aluguel");
});

test("a linha REALIZADA e a de outro membro nao chegam ao PATCH da agenda", () => {
  // A rota da agenda sobre um id de `financial_transactions` responde 404; a
  // linha alheia e recusada pela RLS.
  for (const linha of [realizada(), prevista({ posso_editar: false })]) {
    const r = pedidoDeEdicaoDaPrevista(linha, EDICAO_OK);
    assert.ok("erro" in r, JSON.stringify(r));
    assert.match(r.erro, /não pode ser editada/);
  }
});

// ---------------------------------------------------------------------------
// 12-A. O MOTIVO VISIVEL DA LINHA SEM ACAO NENHUMA -- HMO-457
// ---------------------------------------------------------------------------
// "Despesas no IOs nao esta mostrando opcao de editar, pagar ou excluir."
//
// `BotoesDaLinha` devolvia `null` quando as quatro peneiras recusavam, e esse
// `null` desenha IGUAL a tela quebrada. O caso que o faz aparecer no meio de
// uma lista normal e a linha de OUTRO MEMBRO do grupo, que o previsto passou a
// trazer na HMO-303.
//
// O QUE CADA BLOCO AQUI PROTEGE: a frase e o SILENCIO sao os dois
// comportamentos, e o erro caro e dizer "De outro membro" sobre linha que e
// minha. Por isso os negativos sao mais numerosos que o positivo.

test("a linha de OUTRO MEMBRO do grupo diz por que nao tem botao", () => {
  const alheia = prevista({
    posso_editar: false,
    gravada: true,
    natureza: "despesa",
  });

  // O cenario precisa ser o de "nenhum botao", senao o bloco nao mede nada.
  assert.equal(podeEditar(alheia), false);
  assert.equal(podeExcluir(alheia), false);
  assert.equal(podeConfirmar(alheia), false);
  assert.equal(podePagarAFatura(alheia), false);
  assert.equal(motivoSemEditar(alheia), null, "e NAO por botao apagado");

  assert.equal(motivoSemAcoes(alheia), "De outro membro");
});

test("a linha REALIZADA de outro membro tambem diz", () => {
  assert.equal(
    motivoSemAcoes(realizada({ posso_editar: false })),
    "De outro membro"
  );
});

test("CONTROLE: a linha que TEM acao nao ganha texto nenhum", () => {
  // Um termo esquecido no `if` de `motivoSemAcoes` poria "De outro membro" ao
  // lado de um botao que funciona.
  assert.equal(motivoSemAcoes(prevista()), null, "prevista minha: tres botoes");
  assert.equal(
    motivoSemAcoes(realizada()),
    null,
    "realizada minha: dois botoes"
  );
  // As duas faturas MINHAS ganham o `Pagar`, e tambem nao levam texto.
  assert.equal(motivoSemAcoes(faturaAbertaMinha()), null, "fatura aberta minha");
  assert.equal(motivoSemAcoes(faturaFechada()), null, "fatura fechada minha");
});

test("o botao Pagar EXIGE `posso_editar` -- e e isso que deixa `motivoSemAcoes` omiti-lo", () => {
  // ESTE BLOCO E A GUARDA DE UM TERMO QUE NAO EXISTE, e por isso ele existe.
  //
  // `motivoSemAcoes` nao cita `podePagarAFatura` no `if` de "ha acao": o
  // mutante que o acrescenta SOBREVIVE, porque `podePagarAFatura` exige
  // `posso_editar` e a frase "De outro membro" exige `!posso_editar` -- as duas
  // condicoes nunca sao verdadeiras na mesma linha, e o termo seria um porteiro
  // inobservavel.
  //
  // O QUE SUSTENTA A OMISSAO E ESSA IMPLICACAO, e ela mora em OUTRA funcao.
  // Sem este bloco, alguem que afrouxasse `podePagarAFatura` (tirando dela a
  // regra 4) faria `motivoSemAcoes` passar a escrever "De outro membro" ao lado
  // de um botao `Pagar` aceso -- e nada no arquivo de `motivoSemAcoes`
  // reprovaria.
  const alheiaComFatura = prevista({
    natureza: "fatura",
    posso_editar: false,
    gravada: true,
  });

  assert.equal(
    podePagarAFatura(alheiaComFatura),
    false,
    "se isto virar `true`, reabra o `if` de `motivoSemAcoes` e ponha o termo de volta"
  );
});

test("CONTROLE: a linha SINTETIZADA fica calada -- `gravada` antes de `posso_editar`", () => {
  // A GUARDA DE ORDEM, E ELA E O MOTIVO DE ESTE BLOCO EXISTIR. A fatura aberta
  // que nao e minha chega com `gravada: false` E `posso_editar: false`. Trocada
  // a ordem das duas guardas, a tela chamaria de "De outro membro" uma linha
  // que nao existe em tabela nenhuma -- e a ausencia de botao nela nunca foi o
  // defeito desta issue: ela nunca prometeu acao.
  const sintetizada = faturaAberta();
  assert.equal(sintetizada.gravada, false, "o caso precisa ser sintetizado");
  assert.equal(sintetizada.posso_editar, false, "e precisa NAO ser minha");

  assert.equal(motivoSemAcoes(sintetizada), null);
});

test("CONTROLE: a parcela do MyBank fica calada, e por `gravada`", () => {
  // Ela e MINHA (`posso_editar: true`, carimbado por `comODonoDaLeitura`) e nao
  // esta gravada. Chamar a divida da propria pessoa de "De outro membro" seria
  // uma frase errada sobre dinheiro dela -- o erro mais caro possivel aqui.
  const parcela = prevista({
    id: "mybank:cccccccc-0000-0000-0000-000000000003",
    gravada: false,
    natureza: "mybank",
    posso_editar: true,
  });

  assert.equal(motivoSemAcoes(parcela), null);
});

test("CONTROLE: a transferencia realizada ja tem o motivo no botao apagado", () => {
  // Ela cai no OUTRO caminho (`motivoSemEditar` devolve frase, e a tela desenha
  // o lapis apagado com ela no `title`). Texto aqui diria a mesma coisa duas
  // vezes na mesma linha.
  const perna = realizada({ tipo: "transfer" });
  assert.ok(motivoSemEditar(perna), "o caso precisa ter motivo de botao");

  assert.equal(motivoSemAcoes(perna), null);
});

test("a perna de transferencia de OUTRO MEMBRO nao leva DUAS explicacoes", () => {
  // O UNICO CASO EM QUE AS DUAS EXPLICACOES COLIDEM, e e ele que torna o
  // early-return de `motivoSemEditar` observavel. Sem aquela guarda o mutante
  // sobrevive: todos os outros caminhos de `motivoSemEditar` tem
  // `posso_editar: true` e por isso nunca chegariam a frase daqui.
  //
  //   * `posso_editar: false` -> nenhum dos tres botoes;
  //   * `realizado` + `transfer` -> `motivoSemEditar` DEVOLVE frase, entao a
  //     tela ja desenha o lapis apagado carregando o motivo dela.
  //
  // Duas explicacoes na mesma linha competem em vez de informar, e e a do botao
  // que fica ao lado do gesto recusado. O texto cala.
  const pernaAlheia = realizada({ tipo: "transfer", posso_editar: false });

  assert.equal(podeEditar(pernaAlheia), false);
  assert.equal(podeExcluir(pernaAlheia), false);
  assert.equal(podeConfirmar(pernaAlheia), false);
  assert.ok(
    motivoSemEditar(pernaAlheia),
    "o caso precisa ter motivo de botao E ser de outro membro"
  );

  assert.equal(motivoSemAcoes(pernaAlheia), null);
});

test("CONTROLE: a fatura JA PAGA fica calada", () => {
  // Realizada e natureza fatura: nada a oferecer, e dizer isso seria ruido
  // numa linha que esta certa.
  const paga = realizada({ natureza: "fatura" });

  assert.equal(podePagarAFatura(paga), false, "`origem` realizado recusa");
  assert.equal(motivoSemAcoes(paga), null);
});

// ---------------------------------------------------------------------------
// 12. Os dois rotulos fixos
// ---------------------------------------------------------------------------

test("os rotulos de Editar e Excluir existem e sao diferentes", () => {
  assert.equal(ROTULO_DE_EDITAR, "Editar");
  assert.equal(ROTULO_DE_EXCLUIR, "Excluir");
  assert.notEqual(ROTULO_DE_EDITAR, ROTULO_DE_EXCLUIR);
});

// ---------------------------------------------------------------------------
// 11. A CADEIA DE PRODUCAO, E NAO TRES SUITES CONCORDANDO SOBRE UMA FIXTURE
// ---------------------------------------------------------------------------
// ESTE BLOCO EXISTE PORQUE UM DEFEITO PASSOU POR TODAS AS OUTRAS SUITES.
//
// A fase 14 foi entregue, mergeada e publicada com 104 assercoes verdes -- e na
// tela de Despesas de producao a linha da fatura saiu SEM o botao. A causa: a
// fatura ABERTA sintetizada nao carregava `user_id` (`FaturaPrevista` nao tinha
// o campo), entao `linhaPrevista` a marcava `posso_editar: false`, e
// `podePagarAFatura` -- que exige `posso_editar`, com razao -- a recusava.
//
// E A RAZAO DE NINGUEM TER VISTO E O QUE IMPORTA AQUI: as fixtures de fatura
// aberta deste repositorio (`faturaAberta()` acima, `FATURA` em
// test-secao-da-tela.mjs) CARREGAVAM `posso_editar: false` -- copiado da
// producao de entao, quando aquele valor nao tinha consequencia nenhuma, porque
// `podeAgirNaLinha` ja recusava a fatura por `gravada: false` ANTES de olhar o
// campo. As fixtures estavam certas sobre o DADO e erradas sobre o FATO, e
// nenhuma assercao tinha como notar: as tres suites concordavam entre si.
//
// O que nenhuma delas fazia era PERGUNTAR A PRODUCAO de onde aquele dado vem.
// E o que este bloco faz: ele monta a linha pela cadeia real
// (`sintetizarFaturasAbertas` -> `linhaPrevista` -> `podePagarAFatura`), sem
// escrever `posso_editar` em lugar nenhum.

const MEU_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";

/** A fatura ABERTA como PRODUCAO a produz -- nada escrito a mao aqui. */
function faturaAbertaDaProducao(userId = MEU_ID) {
  const { previstas } = sintetizarFaturasAbertas({
    linhas: [
      {
        account_id: CARTAO,
        account_name: "Nubank",
        invoice_month: "2026-10-01",
        invoice_due_date: "2026-10-28",
        invoice_amount: 317.45,
      },
    ],
    userId,
    chavesPersistidas: [],
    de: "2026-10-01",
    ate: "2026-10-31",
    hoje: "2026-10-06",
  });
  return previstas[0];
}

test("CADEIA: a fatura ABERTA de producao chega a tela com o botao Pagar", () => {
  const crua = faturaAbertaDaProducao();
  assert.ok(crua, "a sintese nao produziu fatura -- o caso nao vale");

  const linha = linhaPrevista(crua, MEU_ID);
  assert.ok(linha, "`linhaPrevista` descartou a fatura -- o caso nao vale");

  // O QUE A CADEIA PRODUZ, e nao o que esta suite gostaria que ela produzisse.
  assert.equal(linha.natureza, "fatura");
  assert.equal(linha.gravada, false, "a fatura aberta nao existe no banco");
  assert.equal(
    linha.posso_editar,
    true,
    "a fatura sintetizada chegou a tela como linha de OUTRA pessoa -- foi este o defeito que a HMO-311 publicou"
  );

  // E A CONCLUSAO: o botao existe.
  assert.equal(podePagarAFatura(linha), true);

  // E a baixa generica continua recusada, pelos dois motivos de sempre.
  assert.equal(podeAgirNaLinha(linha), false);
  assert.equal(pedidoDeConfirmacao(linha), null);
});

test("CADEIA: a fatura aberta de OUTRA pessoa nao ganha o botao", () => {
  // O PAR, e ele e o que impede o conserto de virar "aprove tudo": a cadeia
  // tambem tem de DIZER NAO. O `userId` da sintese e o de quem leu
  // `card_invoice_lines`; quem OLHA a tela e o segundo argumento de
  // `linhaPrevista`. Com os dois diferentes, a linha nao e minha.
  const crua = faturaAbertaDaProducao("bbbbbbbb-2222-4222-8222-bbbbbbbbbbbb");
  const linha = linhaPrevista(crua, MEU_ID);

  assert.equal(linha.posso_editar, false);
  assert.equal(podePagarAFatura(linha), false);
});

// ---------------------------------------------------------------------------
// POR QUE O BOTAO ESTA CINZA -- HMO-475
// ---------------------------------------------------------------------------
// Estas funcoes nao mudam regra nenhuma: os botoes continuam desabilitados nos
// MESMOS casos. O que elas acrescentam e a frase colada no botao, e o motivo de
// isso valer suite propria esta no cabecalho delas -- a HMO-457 parou 6h
// esperando a resposta de "cinza ou ausente?", porque cinza-sem-explicacao e
// indistinguivel de nunca-desenhado para quem olha a linha.
//
// O modo de falha que estes blocos cobrem nao e "a frase esta errada": e a
// frase CERTA no estado ERRADO. Uma `motivoDoBotaoTravado` que devolvesse
// sempre MOTIVO_SEM_REDE passaria em qualquer assercao de "tem motivo" -- e
// diria "sem rede" para quem esta com rede e so esperando o clique anterior
// terminar. Dai cada bloco afirmar QUAL das tres frases, e o ultimo afirmar que
// as tres sao DIFERENTES entre si.

const TRAVAMENTO = (extra = {}) => ({
  online: true,
  agindo: null,
  idDaLinha: "l1",
  ...extra,
});

test("com rede e sem acao em curso NAO ha motivo -- o botao nao esta cinza", () => {
  // O CONTROLE POSITIVO de todos os blocos abaixo: sem ele, uma funcao que
  // devolvesse frase SEMPRE passaria em cada um deles, e a tela explicaria um
  // cinza que nao existe.
  assert.equal(motivoDoBotaoTravado(TRAVAMENTO()), null);
});

test("sem rede o motivo diz as tres coisas: sem rede, lista do aparelho, so leitura", () => {
  const motivo = motivoDoBotaoTravado(TRAVAMENTO({ online: false }));

  assert.equal(motivo, MOTIVO_SEM_REDE);
  // AS TRES PALAVRAS, e nao `ok(motivo)`: a frase existe para desambiguar o
  // relato de quem olha a linha, e "indisponivel" desambiguaria nada.
  assert.match(motivo, /rede/i);
  assert.match(motivo, /aparelho/i);
  assert.match(motivo, /leitura/i);
});

test("agindo NESTA linha e agindo em OUTRA sao frases diferentes", () => {
  // `travado` desliga a secao INTEIRA enquanto uma linha age, de proposito. Uma
  // frase so diria "esta linha esta em andamento" sobre as outras linhas -- que
  // nao estao, e cujo dono nao tem como saber que o motivo esta na linha de
  // cima.
  assert.equal(
    motivoDoBotaoTravado(TRAVAMENTO({ agindo: "l1" })),
    MOTIVO_ACAO_NESTA_LINHA
  );
  assert.equal(
    motivoDoBotaoTravado(TRAVAMENTO({ agindo: "outra-linha" })),
    MOTIVO_ACAO_EM_OUTRA_LINHA
  );
});

test("sem rede E agindo: quem explica e a acao em curso", () => {
  // As duas condicoes valem juntas quando a rede cai no meio de uma escrita. A
  // mais imediata e a que esta em curso: aquele pedido termina ou falha em
  // segundos, e e ele que explica o giro que a linha JA mostra. "Sem rede" em
  // cima de um botao girando leria como se nada estivesse acontecendo.
  assert.equal(
    motivoDoBotaoTravado(TRAVAMENTO({ online: false, agindo: "l1" })),
    MOTIVO_ACAO_NESTA_LINHA
  );
  assert.equal(
    motivoDoBotaoTravado(TRAVAMENTO({ online: false, agindo: "outra" })),
    MOTIVO_ACAO_EM_OUTRA_LINHA
  );
});

test("as tres frases sao DISTINTAS e nenhuma e vazia", () => {
  // O bloco que torna os de cima honestos. Com as tres constantes apontando
  // para o mesmo texto, cada `assert.equal` acima passaria verde e a tela daria
  // a MESMA explicacao para tres estados de consertos diferentes -- que e
  // exatamente a ambiguidade que esta issue existe para tirar.
  const frases = [
    MOTIVO_SEM_REDE,
    MOTIVO_ACAO_NESTA_LINHA,
    MOTIVO_ACAO_EM_OUTRA_LINHA,
  ];

  assert.equal(new Set(frases).size, 3, frases.join(" | "));
  for (const f of frases) assert.ok(f.trim().length > 10, JSON.stringify(f));
});

test("o title leva o ROTULO na frente, e sem motivo ele e so o rotulo", () => {
  // Os tres botoes de icone nao tem texto nenhum na tela: um `title` que
  // dissesse so "Sem rede: ..." tiraria do passar-o-mouse a unica forma de
  // saber QUAL botao e aquele.
  assert.equal(tituloDoBotao(ROTULO_DE_EDITAR, null), ROTULO_DE_EDITAR);
  assert.equal(tituloDoBotao(ROTULO_DE_PAGAR, null), ROTULO_DE_PAGAR);

  const comMotivo = tituloDoBotao(ROTULO_DE_EXCLUIR, MOTIVO_SEM_REDE);
  assert.ok(
    comMotivo.startsWith(ROTULO_DE_EXCLUIR),
    `o rotulo saiu da frente: ${comMotivo}`
  );
  assert.ok(comMotivo.includes(MOTIVO_SEM_REDE), comMotivo);

  // E o rotulo sozinho nao ganha travessao pendurado: `title="Editar — "` se le
  // como texto faltando.
  assert.ok(!tituloDoBotao(ROTULO_DE_EDITAR, null).includes("—"));
});

test("o motivo ESTRUTURAL do Editar cabe no mesmo title", () => {
  // `motivoSemEditar` e a mesma forma -- `string | null` -- e o Editar apagado
  // da transferencia realizada passa por `tituloDoBotao` igual aos outros. Sem
  // isto, aquele botao teria um `title` de formato proprio.
  const linha = {
    id: "t1",
    gravada: true,
    origem: "realizado",
    tipo: "transfer",
    natureza: "despesa",
    posso_editar: true,
  };

  const motivo = motivoSemEditar(linha);
  assert.ok(motivo, "o caso perdeu o motivo -- o bloco nao vale");

  const titulo = tituloDoBotao(ROTULO_DE_EDITAR, motivo);
  assert.ok(titulo.startsWith(ROTULO_DE_EDITAR), titulo);
  assert.match(titulo, /duas pernas/);
});

// ---------------------------------------------------------------------------
// 7. TIRAR (OU DEVOLVER) A LINHA DOS TOTAIS -- HMO-452, F2 da HMO-443
// ---------------------------------------------------------------------------
// "preciso poder remover dos totais."
//
// A coluna e `financial_transactions.include_in_total` (migration 060). Os
// quatro criterios de `podeMudarOsTotais` falham de formas diferentes e so um
// deles e visivel na tela:
//
//   * `posso_editar` -- a regra 4, e o pior modo de falha desta feature inteira.
//     **UPDATE filtrado pela RLS volta 200 SEM ALTERAR NADA**, e nesta acao isso
//     e indistinguivel de SUCESSO: quando ela funciona, o que muda e o cartao de
//     «Realizado» em cima -- a LINHA nao muda de numero. Botao que aparece e nao
//     funciona e pior que botao ausente;
//   * `origem === "realizado"` -- o criterio PROPRIO. Uma previsao e
//     `scheduled_transactions`, e o PATCH dela iria para
//     `/api/scheduled-transactions/{id}`, que nao conhece o campo e o descarta
//     em silencio com 200: o selo nunca apareceria e nada diria por que;
//   * `gravada` e `natureza !== "fatura"` -- herdados da base, cada um por uma
//     razao propria (ver `podeMudarOsTotais`).
//
// E O ROTULO E METADE DA FEATURE. A acao e um interruptor, e um nome fixo
// mentiria em metade dos cliques.

test("a linha REALIZADA minha pode sair dos totais", () => {
  assert.equal(
    podeMudarOsTotais({
      id: "t1",
      gravada: true,
      origem: "realizado",
      tipo: "expense",
      natureza: "despesa",
      posso_editar: true,
      soma_nos_totais: true,
    }),
    true
  );
});

test("a linha PREVISTA nao pode -- a coluna nao existe em scheduled_transactions", () => {
  // O criterio PROPRIO desta acao. Sem ele o botao apareceria na conta prevista,
  // o PATCH iria para a rota da agenda, o campo seria DESCARTADO e a resposta
  // seria 200: clique que nunca faz nada, sem erro e sem explicacao.
  assert.equal(
    podeMudarOsTotais({
      id: "s1",
      gravada: true,
      origem: "previsto",
      tipo: "expense",
      natureza: "despesa",
      posso_editar: true,
      soma_nos_totais: true,
    }),
    false
  );
});

test("a linha de OUTRO MEMBRO nao pode -- a RLS volta 200 sem alterar nada", () => {
  // A regra 4 inteira e sem desconto, e nesta acao ela e mais cara que nas
  // outras tres: o sucesso desta operacao NAO muda a linha (muda o total acima),
  // entao "a RLS recusou" e "funcionou" desenham exatamente igual.
  assert.equal(
    podeMudarOsTotais({
      id: "t2",
      gravada: true,
      origem: "realizado",
      tipo: "expense",
      natureza: "despesa",
      posso_editar: false,
      soma_nos_totais: true,
    }),
    false
  );
});

test("a fatura e a linha NAO GRAVADA nao podem -- os dois criterios da base", () => {
  const base = {
    id: "t3",
    gravada: true,
    origem: "realizado",
    tipo: "expense",
    posso_editar: true,
    soma_nos_totais: true,
  };

  // A fatura PAGA e uma perna de um par que se anula: desmarcar METADE dele
  // faria o mes fechar pelo valor da fatura.
  assert.equal(podeMudarOsTotais({ ...base, natureza: "fatura" }), false);
  // A fatura ABERTA nao existe em tabela nenhuma -- nao ha linha para o PATCH
  // atualizar, e aquela URL responderia 404.
  assert.equal(
    podeMudarOsTotais({ ...base, natureza: "fatura", gravada: false }),
    false
  );
});

test("a linha DE GRUPO pode -- a decisao 6d, e a ausencia de criterio e medida", () => {
  // `podeMudarOsTotais` NAO pergunta por grupo, e isso e escolha: o flag vale so
  // para o relatorio PESSOAL, e o rateio sai de `group_share_entries` (033), que
  // nao passa por `category_monthly_totals`. O que a linha de grupo ALHEIA perde
  // ja esta coberto pelo `posso_editar` (bloco acima). Sem esta assercao, um
  // criterio `!de_grupo` escrito de boa fe passaria sem nada reprovar.
  assert.equal(
    podeMudarOsTotais({
      id: "t4",
      gravada: true,
      origem: "realizado",
      tipo: "expense",
      natureza: "despesa",
      posso_editar: true,
      soma_nos_totais: true,
      de_grupo: true,
    }),
    true
  );
});

test("o rotulo INVERTE com o estado -- um nome fixo mentiria em metade dos cliques", () => {
  const base = {
    id: "t5",
    gravada: true,
    origem: "realizado",
    tipo: "expense",
    natureza: "despesa",
    posso_editar: true,
  };

  assert.equal(
    rotuloDeMudarOsTotais({ ...base, soma_nos_totais: true }),
    ROTULO_DE_TIRAR_DOS_TOTAIS
  );
  assert.equal(
    rotuloDeMudarOsTotais({ ...base, soma_nos_totais: false }),
    ROTULO_DE_VOLTAR_AOS_TOTAIS
  );

  // E OS DOIS SAO DIFERENTES. Sem isto, as duas constantes poderiam ser a MESMA
  // string e os dois `assert` acima passariam -- o botao prometeria desmarcar
  // uma linha ja desmarcada, e quem clicasse por engano a RELIGARIA nos
  // relatorios sem saber.
  assert.notEqual(ROTULO_DE_TIRAR_DOS_TOTAIS, ROTULO_DE_VOLTAR_AOS_TOTAIS);

  // A FORMA NEGATIVA E O PEDIDO LITERAL DA ISSUE-MAE, e ela vale AQUI porque
  // este rotulo e o VERBO DE UM BOTAO -- o que a pessoa esta mandando
  // acontecer. O campo da CONTA (058) usa a forma positiva ("Somar nos totais")
  // porque lá o rotulo etiqueta um `Switch`, e negativo ao lado de interruptor
  // cria dupla negacao. Botao diz o que faz; etiqueta diz o que a coisa e.
  assert.match(ROTULO_DE_TIRAR_DOS_TOTAIS, /^Não somar nos totais$/);
});

test("o selo aparece SO na linha desmarcada, e `null` nas outras", () => {
  // `null` e nao `""`: quem desenha nao pode renderizar um `<span>` vazio, que
  // muda o `gap` da linha sem mostrar nada.
  const base = {
    id: "t6",
    gravada: true,
    origem: "realizado",
    tipo: "expense",
    natureza: "despesa",
    posso_editar: true,
  };

  assert.equal(seloDaLinha({ ...base, soma_nos_totais: true }), null);
  assert.equal(
    seloDaLinha({ ...base, soma_nos_totais: false }),
    SELO_FORA_DOS_TOTAIS
  );

  // O SELO VALE PARA QUEM NAO PODE AGIR TAMBEM, e isto nao e descuido: a linha
  // de outro membro do grupo que ELE desmarcou continua fora dos MEUS totais --
  // o flag e da linha, nao da permissao. Sem o selo ali, a linha alheia somaria
  // zero no meu total sem nada explicando por que, que e exatamente o defeito
  // que o selo existe para evitar. Quem recusa a ACAO e `podeMudarOsTotais`.
  assert.equal(
    seloDaLinha({ ...base, posso_editar: false, soma_nos_totais: false }),
    SELO_FORA_DOS_TOTAIS
  );
});

test("o pedido leva o booleano INVERTIDO, literal, para a rota de lancamento", () => {
  const base = {
    id: "t7",
    gravada: true,
    origem: "realizado",
    tipo: "expense",
    natureza: "despesa",
    posso_editar: true,
  };

  const tirar = pedidoDeMudarOsTotais({ ...base, soma_nos_totais: true });
  assert.equal(tirar.metodo, "PATCH");
  // A ROTA DE `financial_transactions`, e nao a da agenda: a URL e metade da
  // decisao, e `/api/scheduled-transactions/t7` responderia 200 descartando o
  // campo.
  assert.equal(tirar.url, "/api/personal-finance/transactions/t7");
  // `false` LITERAL e nao `"false"`: a rota testa `=== true` / `=== false`
  // ESTRITO de proposito, porque a string `"false"` e truthy e um `Boolean(...)`
  // do outro lado gravaria o OPOSTO do pedido. Este bloco e o que impede uma
  // "limpeza de tipos" de embrulhar o valor em `String(...)`.
  assert.equal(tirar.corpo.include_in_total, false);
  assert.equal(typeof tirar.corpo.include_in_total, "boolean");

  // E O CAMINHO DE VOLTA EXISTE. Sem esta metade o corpo poderia ser `false`
  // cravado e a assercao de cima passaria: quem desmarcou por engano nunca
  // traria a linha de volta.
  const voltar = pedidoDeMudarOsTotais({ ...base, soma_nos_totais: false });
  assert.equal(voltar.corpo.include_in_total, true);

  // `null` na linha que a peneira recusa -- o contrato de `pedidoDeConfirmacao`,
  // e o que torna impossivel montar a URL da agenda a partir de uma previsao.
  assert.equal(
    pedidoDeMudarOsTotais({ ...base, origem: "previsto" }),
    null
  );
});

test("o aviso diz o que o flag NAO faz -- as tres coisas que continuam", () => {
  // SEM ESTA FRASE A FEATURE E INDISTINGUIVEL DE UM BUG, e e por isso que ela e
  // requisito e tem assercao por cima. A linha desmarcada continua no saldo da
  // conta e no patrimonio de PROPOSITO: `net_worth_history` (008) le
  // `financial_transactions` direto e nao passa por `category_monthly_totals`,
  // onde o filtro mora -- o dinheiro do ajuste ENTROU mesmo na conta, e tirar a
  // linha do patrimonio faria o saldo da tela de Contas discordar dele.
  //
  // A pessoa ve, na MESMA sessao, o saldo da conta incluindo o ajuste e um total
  // de receitas que nao o inclui. As duas leituras estao certas e nenhum numero
  // na tela explica a diferenca.
  for (const palavra of ["extrato", "saldo da conta", "patrimônio"]) {
    assert.ok(
      AVISO_DO_FLAG_DOS_TOTAIS.includes(palavra),
      `o aviso nao diz que "${palavra}" CONTINUA: ${AVISO_DO_FLAG_DOS_TOTAIS}`
    );
  }

  // "Continua" PRIMEIRO: o medo de quem desmarca e perder o lancamento, e a
  // primeira palavra responde isso.
  assert.match(AVISO_DO_FLAG_DOS_TOTAIS, /^Continua\b/);
});

// ---------------------------------------------------------------------------
// A LINHA FIXA PERGUNTA O ALCANCE NA EXCLUSAO
// ---------------------------------------------------------------------------
// "Excluí um lançamento duplicado do meu salário e ele excluiu só aquele mês.
// Se for fixo deve perguntar se quero excluir apenas aquele mês, daquele mês em
// diante ou todas."

test("o Excluir pergunta o alcance na linha fixa -- prevista ou ja realizada -- e so nela", () => {
  assert.equal(perguntaOAlcance(prevista({ natureza: "fixa" })), true);
  assert.equal(
    perguntaOAlcance(realizada({ natureza: "fixa", tipo: "income" })),
    true,
    "o salario ja recebido tem de perguntar tambem: apaga-lo devolvia o mes para Previsto"
  );

  // A linha comum continua no confirm() de sempre.
  assert.equal(perguntaOAlcance(prevista()), false);
  assert.equal(perguntaOAlcance(realizada()), false);

  // A transferencia JA REALIZADA sai pela rota das duas pernas, sem alcance.
  assert.equal(perguntaOAlcance(realizada({ natureza: "fixa", tipo: "transfer" })), false);
  // A prevista de uma transferencia fixa e uma linha da agenda como outra.
  assert.equal(perguntaOAlcance(prevista({ natureza: "fixa", tipo: "transfer" })), true);

  // A peneira de sempre manda: linha de outro membro nao pergunta nada.
  assert.equal(perguntaOAlcance(prevista({ natureza: "fixa", posso_editar: false })), false);
});

test("o alcance escolhido vai no CORPO -- da agenda na prevista, da rota de lancamento na realizada", () => {
  // "Todos os meses" leva `apagar_lancados`: ali a serie inteira sai, os meses
  // ja recebidos inclusive (decisao de 22/11/2026).
  assert.deepEqual(pedidoDeExclusao(prevista({ id: "s9", natureza: "fixa" }), "todas"), {
    metodo: "DELETE",
    url: "/api/scheduled-transactions/s9",
    corpo: { alcance: "todas", apagar_lancados: true },
  });
  assert.deepEqual(
    pedidoDeExclusao(realizada({ id: "t8", natureza: "fixa", tipo: "income" }), "todas").corpo,
    { alcance: "todas", apagar_lancados: true }
  );
  // A prevista AVULSA nunca manda o pedido de apagar lancados.
  assert.deepEqual(pedidoDeExclusao(prevista({ id: "s1" }), "todas").corpo, {
    alcance: "todas",
  });

  assert.deepEqual(
    pedidoDeExclusao(
      realizada({ id: "t9", natureza: "fixa", tipo: "income" }),
      "esta_e_proximas"
    ),
    {
      metodo: "DELETE",
      url: "/api/personal-finance/transactions/t9",
      corpo: { alcance: "esta_e_proximas" },
    }
  );

  // Sem escolha, o padrao e o menos destrutivo -- e continua escrito.
  assert.deepEqual(pedidoDeExclusao(prevista({ id: "s9", natureza: "fixa" })).corpo, {
    alcance: "apenas_esta",
  });

  // A realizada COMUM nao manda corpo nenhum: a rota faz o que sempre fez.
  assert.deepEqual(pedidoDeExclusao(realizada({ id: "t1" }), "todas"), {
    metodo: "DELETE",
    url: "/api/personal-finance/transactions/t1",
  });
});

// ---------------------------------------------------------------------------
// FUNDIR COM CONTA PREVISTA (090)
// ---------------------------------------------------------------------------
// So na linha REALIZADA, minha, de receita ou despesa comum. Cada recusa abaixo
// derruba um criterio diferente.

test("fundir: a despesa e a receita realizadas comuns e minhas ganham o botao", () => {
  assert.equal(podeFundirComPrevista(realizada()), true);
  assert.equal(podeFundirComPrevista(realizada({ tipo: "income" })), true);
});

test("fundir: a prevista nao ganha (ela e o outro lado da fusao)", () => {
  assert.equal(podeFundirComPrevista(prevista()), false);
});

test("fundir: a linha de outro membro do grupo nao ganha", () => {
  assert.equal(podeFundirComPrevista(realizada({ posso_editar: false })), false);
});

test("fundir: transferencia, fatura, fixa e MyBank nao ganham", () => {
  assert.equal(podeFundirComPrevista(realizada({ tipo: "transfer" })), false);
  assert.equal(podeFundirComPrevista(realizada({ natureza: "fatura" })), false);
  assert.equal(podeFundirComPrevista(realizada({ natureza: "fixa" })), false);
  assert.equal(podeFundirComPrevista(realizada({ natureza: "mybank" })), false);
});
