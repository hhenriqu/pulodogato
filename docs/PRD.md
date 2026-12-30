# PRD — Pulo do Gato

## Product Requirements Document

> **Documento de referência do produto.** Descreve o que o Pulo do Gato é, as
> regras de negócio que valem, e o que ainda é requisito não implementado.

**Versão:** 2.6
**Data:** 24 de outubro de 2026
**Projeto:** Pulo do Gato — gestão financeira familiar
**Tipo:** Progressive Web App (PWA)
**Status:** em produção — https://pulodogato.hmoraes.com.br

### Controle de versões

| Versão | Data | Mudanças | Aprovado por |
| ------ | ---- | -------- | ------------ |
| 1.0 | 23/09/2025 | Versão inicial (como "Controle de Investimentos") | Equipe Dev |
| 1.1 | 23/09/2025 | Perfil avançado + sistema de conexões | Equipe Dev |
| 1.2 | 23/09/2025 | Finanças pessoais + sistema de divisão de gastos | Equipe Dev |
| 2.0 | 29/09/2026 | **Reescrita para o produto que existe** (HMO-119) | pendente |
| 2.1 | 23/10/2026 | **Modelo novo das movimentações** (RN016 a RN021); regras antigas marcadas com a fase em que saem | Helio (decisões D1 a D5) |
| 2.2 | 23/10/2026 | Fases 2 a 4 implantadas: fechamento do grupo, acerto que dá baixa e a leitura nova nos totais (RN018.13 e RN018.14 novas) | Helio (decisões D1 a D5) |
| 2.3 | 23/10/2026 | Fase 5, primeira parte: divisão com pessoa pelo lançamento (RN020, com RN020.6 e RN020.7 novas). O acerto da RN019 fica só para o grupo | Helio (decisões D1 a D5) |
| 2.4 | 23/10/2026 | Fase 5, segunda parte: MyBank (RN021, com RN021.6 nova). Só os juros entram no Resultado, e o empréstimo a si mesmo sai de Despesas | Helio (decisões D1 a D5) |
| 2.5 | 24/10/2026 | Fase 6: o cartão pela fatura (RN017.3 e RN017.4). A fatura paga conta no mês do vencimento, pelo total das compras, e a compra e o estorno no cartão saem do Resultado. Conclui o modelo novo | Helio (decisões D1 a D5) |
| 2.6 | 24/10/2026 | RN004.4 nova: o cartão só recebe dinheiro pelo pagamento da fatura. A transferência avulsa ou mensal para um cartão é recusada | Helio |
| 2.7 | 24/10/2026 | RN018.7 e RN018.13 reescritas, RN018.15 e RN019.6 novas: a conta do grupo que fecha aparece para os outros membros só na estimativa, no mês do fechamento; a aba Despesas mostra "Despesas do Grupo {nome}" com o detalhe por despesa, e os Pix do acerto com copia e cola | Helio |
| 2.8 | 24/10/2026 | RN022 nova: o "Apagar tudo" deixa o que envolve outra pessoa (grupo, divisão com pessoa, MyBank) e a conta de banco onde isso mora, e a tela diz o que fica antes do clique | Helio |
| 2.9 | 24/10/2026 | RN004.5 e RN004.6 novas: a conta prevista no cartão (a despesa fixa e a avulsa) é uma cobrança. Cai na fatura pelo fechamento, soma como prevista antes do dia e vira compra sozinha no dia. Apagar a compra que o app lançou pula a cobrança | Helio |
| 2.10 | 27/10/2026 | RN020.8 a RN020.11 novas: a conexão funciona como um grupo de duas pessoas. A despesa fixa, a prevista e a parcelada também se dividem com uma conexão, e cada mês gera o "A receber de" e o "Pagamento a"; a tela da conexão mostra quanto cada um paga por mês | Helio |
| 2.11 | 02/11/2026 | RN023 nova: o grupo tem tipo, casa ou evento, separado da regra de entrada (público ou privado). Os grupos que já existiam viraram casa quando tinham dia de fechamento | Helio |
| 2.12 | 02/11/2026 | RN024 nova: a visão da casa. O mês da família somado (sem contar duas vezes o que um membro deve ao outro), a conta conjunta e o dependente sem login. Cada membro escolhe mostrar o próprio mês | Helio |
| 2.13 | 02/11/2026 | RN025 nova: o participante sem conta no app (só o nome) divide as despesas do grupo, aparece no saldo e no acerto; quem tem conta lança a despesa que outra pessoa pagou, que fica só no grupo. Nesta versão, nenhum dos dois entra em grupo com dia de fechamento | Helio |
| 2.14 | 04/11/2026 | RN020.12 nova: o pagamento para uma pessoa da família aparece para quem recebe, que confirma a conta em que o dinheiro entrou | Helio |
| 2.15 | 06/11/2026 | RN004.7 nova: a fatura vence no próximo dia útil quando o dia do vencimento cai em fim de semana ou feriado bancário. Opção do cartão, ligada por padrão, como no Minhas Finanças | Helio |
| 2.16 | 06/11/2026 | RN004.8 nova: o cartão mostra o limite, o valor em aberto (a dívida inteira, parcelas futuras incluídas) e o disponível, e a fatura do mês leva o selo Aberta, Fechada ou Futura, como no Minhas Finanças | Helio |
| 2.17 | 06/11/2026 | RN004.9 nova: pagamento parcial da fatura com o restante levado para a fatura seguinte e encargos opcionais, como no Minhas Finanças | Helio |
| 2.18 | 06/11/2026 | RN016.1.2 nova: o mês de cada conta (saldo inicial, receitas, despesas, transferências, saldo e previsto) na tela Contas, como no Minhas Finanças | Helio |
| 2.19 | 06/11/2026 | RN004.10 e RN004.11 novas: mover a fatura para o próximo vencimento e parcelar a fatura, como no Minhas Finanças | Helio |
| 2.20 | 06/11/2026 | RN016.6.1 nova: tags no lançamento e "ignorar nos orçamentos", como no Minhas Finanças (migration 083) | Helio |
| 2.21 | 06/11/2026 | RN016.6.2 nova: relatório de lançamentos com data de referência (lançamento, vencimento, efetivação) e situação, como no Minhas Finanças | Helio |
| 2.22 | 07/11/2026 | RN019.7 nova e RN021.6 reescrita: a aba Receitas mostra quem paga o "A receber do grupo" com o botão Recebi, e a aba Despesas mostra a parcela cheia do MyBank fora do total | Helio |
| 2.23 | 22/11/2026 | RN004.12 e RN004.13 novas: a composição da fatura (fixo, assinaturas, parcelado, esporádico) em rosca, e o total para quitar os cartões, que o Custo de vida pode somar à reserva | Helio |
| 2.24 | 23/11/2026 | RN005.3 e RN005.4 novas: a parcela importada da fatura leva as seguintes (o TOTAL para quitar passa a ver a compra inteira), e o extrato do C6 ou do Mercado Pago sem conta escolhida acha ou cria a conta ou o cartão (migration 089) | Helio |
| 2.25 | 30/12/2026 | RN026 nova: pessoas fora do app. Uma lista de pessoas só com o nome (vínculo com a conta do app opcional), a parte de cada uma na despesa, o que ela pagou por mim, o resumo do mês por pessoa e uma conta prevista por pessoa por mês ("A receber de <pessoa> — <mês>") | Helio |
| 2.26 | 30/12/2026 | RN025.5 e RN026.7: participante sem conta na casa que fecha. Quem o adiciona responde por ele no fechamento, e a parte dele vai para as Pessoas do responsável | Helio |

> **O que a versão 2.0 corrigiu.** Até aqui esta PRD descrevia um app de carteira
> de investimentos: o problema era "investidores pessoa física", as personas eram
> investidores, e a seção de banco de dados traía 650 linhas de ERD com as tabelas
> `assets`, `portfolios`, `dividends`, `portfolio_positions`, `price_history` e
> `asset_categories`. **Nenhuma dessas seis tabelas existe.** O schema real tem 50
> tabelas e views, e o módulo de investimentos nele chama-se
> `investment_assets` / `investment_transactions`.
>
> O documento não era só desatualizado — ele era consumido. O
> `scripts/check-prd-compliance.js` media o projeto contra esta PRD e reportava
> para sempre "RN002 — Gestão de Ativos: pendente", porque cobrava
> `app/api/assets/route.ts`, uma rota que nunca deveria existir. Como ele sai 1, e
> como vem antes do `lint` na cadeia do `pre-commit`, **o lint nunca rodava
> localmente**. Um documento errado tinha desligado uma verificação real.
>
> A regra que ficou: esta PRD **não copia o schema**. Quem manda no schema é
> `database/migrations/` e o inventário gerado `database/schema-columns.json`, com
> guarda de deriva no CI. Cópia que sai de sincronia é pior que não ter cópia.

> **Para mudanças nesta PRD:** consulte [`PRD-Governance.md`](PRD-Governance.md).

---

## Índice

1. [Visão geral do produto](#visão-geral-do-produto)
2. [Personas e casos de uso](#personas-e-casos-de-uso)
3. [Funcionalidades](#funcionalidades)
4. [Regras de negócio](#regras-de-negócio)
5. [Arquitetura técnica](#arquitetura-técnica)
6. [Banco de dados](#banco-de-dados)
7. [Interface e design](#interface-e-design)
8. [Segurança](#segurança)
9. [Qualidade e sustentação](#qualidade-e-sustentação)
10. [Roadmap](#roadmap)

---

## Visão geral do produto

### Problema

Uma família que divide as despesas da casa não consegue responder, sem planilha,
três perguntas simples:

- **Quanto entrou e quanto saiu este mês, de verdade?** Somar extrato não
  resolve: o pagamento da fatura do cartão aparece como uma saída de milhares de
  reais, e as compras que geraram aquela fatura aparecem outra vez. O mês fecha
  com o dobro do gasto real.
- **Quanto posso gastar sem estourar?** O saldo da conta não é a resposta —
  parte dele já está comprometida com parcelas, contas previstas e a fatura que
  vai fechar.
- **Quem deve a quem?** Quando duas pessoas dividem aluguel, mercado e
  assinaturas em proporções diferentes, o acerto no fim do mês é uma conta
  manual, feita em centavos, que ninguém confere.

### Solução

Um PWA instalável no celular que registra o dinheiro da casa com as regras certas
embutidas: a fatura do cartão é uma transferência (não uma despesa), a despesa de
grupo é dividida pelo **banco** no momento do lançamento, e o rateio fecha em
centavos. Funciona sem rede — o lançamento feito no mercado, no subsolo, entra
numa fila e sobe quando o sinal volta.

### Proposta de valor

- **O total não mente.** As invariantes de dinheiro que mais erram — sinal do
  valor, dupla contagem da fatura, arredondamento do rateio — são garantidas por
  trigger e por teste em Postgres de verdade, não por cuidado da tela.
- **Divisão sem discussão.** O rateio e o acerto são calculados e auditáveis.
- **Feito para o celular.** Instalável, offline, e com a tela de lançamento a um
  toque.

### Não-objetivos

- Não é home broker, nem cotação em tempo real, nem imposto de renda de bolsa. O
  módulo de investimentos serve para **acompanhar patrimônio**, não para operar.
- Não é open banking. A entrada de dados em volume é por importação de extrato
  (OFX/CSV), não por conexão automática com banco.

---

## Personas e casos de uso

### Persona primária — quem administra o dinheiro da casa

Adulto, contas no nome, dividindo despesas com cônjuge ou parceiro. Já tentou
planilha e desistiu da manutenção. Usa o celular para quase tudo.

**Precisa:** lançar em segundos; saber o quanto sobra; que a divisão com a outra
pessoa seja automática e confiável.
**Dores:** fatura de cartão contada duas vezes; esquecer conta a vencer; acertar
o mês de cabeça.

### Persona secundária — quem divide sem administrar

Participa dos grupos de despesa e lança o que pagou, mas não configura nada.

**Precisa:** ver a sua parte, ver o que deve, e lançar rápido.

### Casos de uso centrais

1. Lançar uma despesa no cartão, parcelada em 6x, e ver as parcelas caírem nos
   meses seguintes sem lançar de novo.
2. Pagar a fatura do cartão e o gasto do mês **não** aumentar.
3. Lançar o mercado num grupo de 2 pessoas com divisão 60/40 e o rateio fechar no
   centavo.
4. Fechar o mês e ver quem deve a quem, e registrar o acerto.
5. Lançar sem internet e confiar que vai subir.

---

## Funcionalidades

Legenda: ✅ em produção · 🚧 parcial · 📋 requisito, não implementado

### Contas e cartões ✅

Contas (corrente, poupança) e cartões de crédito em **telas separadas**, com
campos próprios: conta tem saldo; cartão tem limite, dia de fechamento e dia de
vencimento.

### Lançamentos ✅

Despesa, receita e transferência, cada um com os seus campos. Parcelamento,
recorrência e rateio. Máscara de valor em reais. Categorias de referência.

### Fatura de cartão ✅

Fatura consolidada por ciclo; o **pagamento** da fatura é registrado como
transferência de duas pernas, para que a despesa original não seja contada
novamente.

Desde a fase 6 (RN017.4), a fatura total é a despesa, no mês do vencimento, e
as compras viram o detalhe dela.

### Grupos de despesa ✅

Criação de grupo, convites, membros, rateio por lançamento, saldo entre membros,
acerto de contas, arquivamento e regras de saída. Divisão igual, por percentual e
proporcional à renda (tabela `group_member_proportions`).

Desde as fases 2 a 4 (RN018 e RN019), o grupo pode ter dia de fechamento: o
fechamento gera para cada membro uma conta a pagar ou a receber, e é ela que
conta no Resultado de cada um. O grupo sem dia de fechamento continua pelo
rateio de cada lançamento.

Desde a RN023, o grupo diz o que ele é: a **casa** (a família, que fecha todo
mês) ou um **evento** (a viagem, o churrasco, que acerta uma vez).

A casa tem uma tela própria (RN024): o mês da família somado, onde o dinheiro
dela está, as contas conjuntas e quem mora junto, inclusive o dependente sem
login.

### Planejamento ✅

Orçamento por categoria; metas com aporte mensal; contas previstas; recorrências
com detector de assinaturas; fluxo de caixa com previsão; "quanto posso gastar";
anomalias; gasto variável; patrimônio líquido; relatórios; calculadoras.

### Extratos e comprovantes ✅

Importação OFX/CSV com deduplicação por conta; comprovantes em bucket privado;
regras de categorização automática.

### Contracheque ✅

Bruto, descontos em folha e líquido — o lançamento gerado é o **líquido**.

### Investimentos 🚧

`investment_assets` e `investment_transactions`: registro de ativos e operações
para compor o patrimônio.

**Classes e consolidado** (migration 086): cinco classes de ativo, Ações, FIIs,
Renda Fixa, Fundos e Internacional. Renda fixa e fundos são lançados **em
reais** (valor aplicado), não em cotas. O topo da tela mostra o consolidado
("Minha carteira"): total de hoje, aplicado e rendimento bruto, e uma linha por
classe com a fatia no total. Renda fixa com indexador entra pelo valor
projetado (CDI/IPCA); fundo e renda fixa sem indexador, pelo valor atual que o
usuário informa; ações e FIIs, pela cotação. O mesmo total aparece na carteira
por conta.

**Cotação** (migration 074): ações e FIIs em BRL têm o preço atualizado por um
cron diário (dias úteis, depois do fechamento da B3) pela brapi, no plano
gratuito (um ticker por chamada, atraso de ~30 min). Renda fixa e ativos
internacionais continuam com preço informado pelo usuário. Falha da fonte nunca
apaga preço: o ativo fica com o último preço e a data dele.

**Rebalanceamento** (migration 073): o usuário dá um **peso** a cada ativo e,
se quiser, um **setor**. O % ideal é o peso dividido pela soma dos pesos; o
alvo é esse % sobre a base (valor dos ativos com peso + aporte digitado); a
falta é alvo − valor atual. Falta positiva aparece como "Aportar", senão
"Aguardar". O aporte é dividido entre os ativos abaixo do alvo na proporção da
falta, em cotas inteiras. Peso vazio deixa o ativo fora da conta; peso 0 quer
dizer zerar. Uma calculadora opcional (critérios de empresa ou de FII, de 0 a
10, ponderados) sugere o peso. Os pesos são do usuário: a tela não usa
vocabulário de recomendação.

**Custo de vida e reserva de emergência** (sem migration; tela própria em
Investimentos > Custo de vida): gráfico mês a mês
dos últimos 12 meses fechados (realizado) e dos 12 a partir do mês corrente
(previsão), cada mês separado em contas fixas e gasto variável. O realizado é
pela competência e só com a parte do usuário: despesa sem grupo na data dela
(compra no cartão na data da compra; o pagamento da fatura é transferência e
não entra), a parte do usuário em cada despesa de grupo (`group_share_entries`,
tenha ele pago ou não) e a conta do fechamento quitada; transferência, receita e
linha "fora dos totais" não entram. A previsão de cada mês é a soma das
ocorrências das contas fixas de despesa que vencem nele (pela parte do usuário;
conta com data de fim ou número de parcelas para de contar quando acaba) mais
a média mensal do gasto variável realizado. O variável é o realizado menos o
que foi baixa de conta prevista ou tem a descrição de uma conta fixa (ativa ou
encerrada). A reserva sugerida é a soma dos 12 meses previstos. Uma chave
"Considerar gasto variável" desligada mostra só as contas fixas: o gráfico, as
médias e a reserva (12 meses de contas fixas). Só a moeda oficial.

### PWA e offline ✅

Instalável; leitura offline com carimbo de quando o dado foi servido; fila de
lançamentos feitos sem rede; página `/offline` alcançável.

### Notificações ✅

Push (VAPID), avisos de vencimento, alertas de recorrência e resumo mensal, via
Vercel Cron.

O sino do cabeçalho mostra, numa lista só e por ordem de urgência: contas
vencidas e a vencer (a mesma frase do push), a fatura do cartão que fecha nos
próximos 3 dias, o grupo com dia de fechamento que fecha nos próximos 3 dias, e
o que espera resposta do usuário (despesa que alguém dividiu com ele, pagamento
que alguém lançou para ele, pedido de entrada no grupo que ele administra),
além dos convites de grupo. O "lido" vale por evento: o fechamento de novembro
volta a acender o sino mesmo que o de outubro tenha sido lido.

### Conta e assinatura ✅

Perfil, conexões entre usuários, planos com limites de uso, painel de
configurações (ordem dos blocos do dashboard, zerar a conta), modo noturno.

### Multi-moeda 🚧

Schema preparado (migration `022`); a experiência completa de conversão não está
fechada.

---

## Regras de negócio

As regras marcadas **(banco)** são garantidas por constraint, trigger ou policy —
a tela não pode contorná-las. As marcadas **(tela)** vivem em TypeScript testado.

> **Modelo novo das movimentações (v2.1).** As RN016 a RN021, no fim desta
> seção, dizem como cada movimentação entra no Saldo de contas e no Resultado do
> mês. Elas são requisito (📋) e entram em seis fases, um PR por fase:
>
> 1. estas regras;
> 2. fechamento do grupo;
> 3. acerto que dá baixa;
> 4. a leitura nova nos totais;
> 5. divisão com pessoa e MyBank;
> 6. cartão pela fatura.
>
> Até a fase dela, cada regra antiga continua valendo. As que saem estão
> marcadas com ↪, com a regra nova e a fase em que são substituídas.

### RN001 — Cadastro e sessão ✅

- RN001.1 Cadastro por e-mail e senha, via Supabase Auth.
- RN001.2 Todo usuário autenticado tem uma linha em `profiles`. **(banco)**
- RN001.3 A sessão não cai por falta de rede: a validação remota é dispensada por
  até 1h, e falha de rede não desloga.

### RN002 — Sinal do valor ✅ **(banco + tela)**

- RN002.1 **Despesa é gravada com valor negativo**; receita, positiva.
- RN002.2 Qualquer soma de valor tem que respeitar o sinal. `SUM` cru sobre
  despesas devolve número negativo — inverter na apresentação é erro clássico
  aqui, e tem teste.
- RN002.3 Valor zero não gera linha de gasto nas views de relatório.

### RN003 — Transferência ✅ **(banco)**

- RN003.1 Transferência é registrada como **duas pernas** que se anulam: o saldo
  total não muda.
- RN003.2 Transferência usa categoria reservada própria, e a rota só **lê** essa
  categoria — nunca a cria sob demanda (`transaction_categories` é tabela de
  referência, com `GRANT SELECT` apenas).
- RN003.3 Transferência não entra em receitas nem em despesas dos relatórios.

### RN004 — Fatura de cartão ✅ **(banco)**

- RN004.1 As compras do ciclo compõem a fatura.
- RN004.2 O **pagamento** da fatura é transferência (RN003), não despesa —
  contá-lo como despesa dobraria o gasto do mês.
  ↪ Substituída pela RN017.4 desde a fase 6: o pagamento continua com duas
  pernas para o saldo, mas a fatura total é a despesa, e as compras deixaram
  de contar sozinhas.
- RN004.3 Detectar "é fatura" pelo tipo de conta é proibido: isso apagaria a
  despesa de toda assinatura lançada no cartão.
- RN004.4 As contas de uma fatura só se pagam pelo **pagamento da fatura**: o
  cartão de crédito não é destino de transferência avulsa nem de transferência
  mensal, e a baixa de uma transferência prevista para um cartão é recusada.
  Pagar antes do vencimento, ou um valor diferente do total, continua pelo
  «Pagar» da fatura.
- RN004.5 A conta prevista apontada para um cartão é uma **cobrança no
  cartão**: a despesa fixa no cartão e a conta avulsa com o cartão como conta.
  Ela cai na fatura pelo fechamento, como uma compra feita no dia dela. Antes
  do dia ela é **prevista**: aparece na fatura com o selo e soma no total
  previsto dela, e por ele entra em Contas a Pagar, no Previsto da aba
  Despesas e na previsão do painel. No dia, ou na primeira leitura da fatura
  depois dele, o app lança a compra no cartão sozinho, com a data da
  cobrança, e a conta prevista fica paga. Não há botão de pagar a cobrança:
  ela sai com o pagamento da fatura (RN004.4). Na tela do cartão o total da
  fatura continua sendo só o que foi lançado, para bater com a fatura do
  banco, e o total previsto aparece ao lado. Fatura, transferência, parcela do
  MyBank e as contas do grupo não são cobrança.
- RN004.6 Apagar a compra que o app lançou de uma cobrança **pula** a
  cobrança daquele mês: ela não volta a ser lançada. É a exceção à RN006.5,
  que continua valendo para o lançamento ligado à mão. Mudar o valor, pular
  um mês (excluir "só esta") ou encerrar fica na tela do cartão, com a
  pergunta do alcance; a compra já lançada se edita na fatura, como qualquer
  compra.
- RN004.7 **Vencimento em dia útil** (migration 082): quando o dia do
  vencimento cai em sábado, domingo ou feriado bancário nacional (os fixos,
  segunda e terça de Carnaval, Sexta-feira Santa e Corpus Christi), a fatura
  vence no próximo dia útil. Só o vencimento anda: o fechamento e a fatura em
  que a compra cai não mudam. Se o vencimento andar para o mês seguinte, a
  fatura conta nesse mês (RN017.4). É uma opção do cadastro do cartão, ligada
  por padrão; desligada, a fatura vence sempre no dia escolhido. Feriado
  estadual e municipal não contam.
- RN004.8 **Limite e situação da fatura**: em cada cartão, **Em aberto** é a
  dívida inteira do cartão hoje (compras, inclusive as parcelas futuras,
  menos estornos e pagamentos) e **Disponível** é o limite menos ela, com uma
  barra de uso. A fatura do mês na tela é **Aberta** enquanto uma compra feita
  hoje ainda cairia nela, **Fechada** depois do fechamento e **Futura** antes
  de começar a receber compras.
- RN004.9 **Pagamento parcial da fatura**: ao pagar a fatura, a pessoa pode
  informar um valor menor que o total. Marcando **Valor restante na próxima
  fatura**, o que faltou sai desta fatura (que fecha no valor pago) e entra na
  fatura seguinte; o saldo devido do cartão só muda pelo valor pago, e as duas
  linhas do restante ficam fora dos totais de receita e despesa. **Encargos**
  (juros, multa, IOF) informados no pagamento são despesa na fatura seguinte.
  Estornar o pagamento desfaz o restante e o encargo junto.
- RN004.10 **Mover para o próximo vencimento**: todas as compras da fatura de
  um mês passam para a fatura seguinte; o saldo devido do cartão não muda. A
  fatura fechada e pendente sai de Contas a Pagar. Fatura paga não se move.
- RN004.11 **Parcelar fatura**: a fatura de um mês fecha em zero e o total
  entra em 2 a 24 faturas seguintes, em centavos que somam o total; essas
  linhas ficam fora dos totais. Juros informados são despesa, divididos entre
  as parcelas. Fatura paga não se parcela, e o parcelamento pode ser desfeito.
- RN004.12 **Composição da fatura** (docs/COMPOSICAO-DA-FATURA.md): cada
  compra da fatura cai em uma de quatro fatias, nesta ordem: **parcelado**
  (tem parcela), **fixo** ou **assinatura** (é a compra de uma conta fixa no
  cartão, pela marca da regra; ou o extrato a reconhece como assinatura; ou tem
  a descrição de uma conta fixa) e **esporádico** (o resto, menos estornos). A
  cobrança prevista do mês entra pela regra dela. A tela do cartão mostra a
  rosca da fatura do mês, com a legenda embaixo.
- RN004.13 **Total para quitar os cartões**: a fatura em aberto e todas as
  seguintes (as parcelas que faltam, a compra feita depois do fechamento), a
  fatura anterior ainda não paga e toda fatura pendente na agenda; a fatura paga
  nunca entra, e das cobranças previstas só as da fatura em aberto — o fixo e a
  assinatura dos meses seguintes não são dívida. Cartões e o painel inicial
  mostram o mensal por padrão e o TOTAL numa chave; o Custo de vida tem a
  chave que soma esse total à reserva de emergência.

### RN005 — Parcelamento ✅

- RN005.1 Uma compra em N parcelas gera N lançamentos previstos.
- RN005.2 A soma das parcelas é igual ao total, **em centavos** — a sobra do
  arredondamento é distribuída, não descartada.
- RN005.3 **Parcela importada da fatura** (docs/COMPOSICAO-DA-FATURA.md): a
  fatura do C6 traz só a parcela do mês (k/N). Ao lançá-la, as parcelas
  k+1..N nascem junto, uma por fatura seguinte, no dia 1, com a mesma
  categoria. A parcela que já existe (lançada à mão, ou criada por uma fatura
  anterior) não se repete, e a da fatura seguinte é **vinculada** à que já
  estava gravada. A migration 089 completa as compras importadas antes disso.
- RN005.4 **Conta do extrato achada ou criada**: no arquivo do C6 (conta ou
  fatura) e do Mercado Pago, a conta pode ficar em branco. O extrato vai para
  a conta da última importação daquele banco, ou para a conta ativa do tipo
  certo com o nome do banco; sem nenhuma, o app cria (o cartão C6 com o
  vencimento do nome do arquivo e o fechamento 7 dias antes; a conta com um
  nome que ainda não existe). O OFX/CSV genérico continua pedindo a conta.

### RN006 — Recorrência e contas previstas ✅

- RN006.1 Regra de recorrência gera a próxima ocorrência; a data é decidida em
  TypeScript, o banco só garante que a **mesma** data não duplica (índice único).
- RN006.2 Detector de recorrência sugere assinaturas a partir do histórico.
- RN006.3 Uma conta prevista em aberto pode ser **vinculada a um lançamento que
  já existe** ("Já lancei"): ela fica paga, com a data do lançamento, e o
  lançamento não muda. Só lançamento do mesmo dono, na mesma direção, sem outro
  vínculo e até 31 dias do vencimento. Fatura de cartão e transferência ficam
  de fora (continuam pelo pagar).
- RN006.4 Ao lançar, se o lançamento parece pagar uma prevista do mesmo dono
  (valor ±1%, vencimento ±7 dias, mesma categoria ou descrição), o app
  **pergunta**. Nenhum vínculo é criado sem confirmação.
- RN006.3.1 **Fundir** (migration 090): no vínculo, a pessoa pode trazer
  nome, categoria, subcategoria e grupo da prevista para o lançamento (valor,
  data e conta ficam os do lançamento; trocar o grupo refaz a divisão). As duas
  opções vêm ligadas. A fusão se faz de três lugares: "Já lancei" na agenda, a
  pergunta depois do Salvar e o botão "Fundir com conta prevista" na linha
  realizada de Despesas/Receitas.
- RN006.3.2 **Nomes da conta fixa** (apelidos, `recurring_rules.aliases`): os
  nomes com que a conta chega do banco ("Pix Tiago Donizete de Moraes" é o
  Aluguel). A fusão guarda o nome do lançamento sozinha; a pessoa edita em
  Contas a Pagar › Editar. O reconhecimento é por palavras inteiras do nome
  normalizado, e com o nome a tolerância de valor sobe para 25%.
- RN006.3.3 Valor igual ao centavo a até 1 dia do vencimento também é
  sugestão, mesmo sem nome ou categoria em comum (Helio, 17/12/2026).
- RN006.3.4 Importação de extrato: a linha que não casou com lançamento
  existente e parece pagar uma prevista ganha "Dar baixa nesta conta", que
  cria o lançamento com o dinheiro do banco e o funde com a prevista. Uma
  prevista por linha. Não entra no "Confirmar em lote".
- RN006.3.5 Conector do Claude: ao lançar, baixa sozinho só a prevista
  **única** reconhecida **pelo nome** (apelido ou mesma descrição); as outras
  parecidas voltam como aviso para confirmar (`fundir_com_conta_prevista`).
- RN006.5 Excluir o lançamento vinculado devolve a prevista para pendente
  (migration 065). A exceção é a compra que o app lançou de uma cobrança no
  cartão: apagá-la pula a cobrança (RN004.6).
- RN006.6 Conta prevista de grupo que o dono já quitou sai da **Previsão** do
  painel de todos os membros: a parte de cada um já está no Realizado pelo
  rateio. O que o membro ainda deve ao dono continua no «A pagar» da agenda.
  ↪ Substituída pela RN018 na fase 4: a parte de cada membro deixa de entrar
  no Realizado pelo rateio, e o que ele deve vira a conta do fechamento.
- RN006.7 A tela de Assinaturas mostra numa **lista única** as contas fixas
  marcadas como assinatura e as cobranças do extrato que somam (detectadas ou
  confirmadas), da mais cara para a mais barata, com custo por mês, por ano e
  a fatia de cada uma no total. Ignorada, cancelada e a detectada que repete
  uma conta fixa ficam em «Fora da conta», com o motivo (docs/ASSINATURAS.md).
- RN006.8 O **peso das assinaturas no orçamento** é o total mensal dividido
  pela renda fixa mensal (receitas fixas ativas, normalizadas para o mês). Até
  5% é leve, até 10% pede atenção, acima disso é pesado. Sem renda fixa
  cadastrada a tela não mostra porcentagem: convida a cadastrar.

### RN007 — Divisão de despesa em grupo ✅ **(banco)**

> ↪ A partir da fase 4, a divisão de cada lançamento (RN007.2 a RN007.5) deixa
> de ser o que conta no Resultado de cada membro. O que conta é o fechamento do
> período (RN018). RN007.1, RN007.6, RN007.7 e RN007.9 continuam, e a RN007.8
> foi substituída pela RN020 na fase 5.

- RN007.1 Só **despesa** é divisível.
- RN007.2 A divisão é feita pelo **banco**, por trigger, no momento do
  lançamento. A tela não divide — ela exibe. (São dois triggers gêmeos:
  desligar um não prova nada.)
- RN007.3 O rateio fecha **em centavos**: a soma das partes é exatamente o total.
- RN007.4 Percentuais de divisão somam 100%.
- RN007.5 Editar uma despesa de grupo **refaz** a divisão.
- RN007.6 Membro inativo não entra na divisão automática.
- RN007.7 Apagar grupo **arquiva**; não remove histórico de dinheiro.
- RN007.8 **Divisão com pessoa** (sem grupo) continua disponível mesmo entre
  quem tem grupo em comum — a família divide umas contas entre os três e outras
  só em par. A parte recebida aparece para quem a recebe ("Pago por <nome>",
  "Dividido com você") e entra no realizado dele pelo mesmo caminho da parte de
  grupo (`group_share_entries`, migration 066). Quem pagou segue o critério da
  RN do custo pessoal (HMO-258): conta o valor inteiro.
  ↪ Substituída pela RN020 na fase 5 (migration 070): a parte do outro vira
  uma conta a pagar e uma a receber, no lançamento, e a perna de pessoa da 066
  saiu.
- RN007.9 Uma despesa nunca entra pelas duas divisões: com `group_id`, só a
  parte de grupo conta.

### RN008 — Acerto do grupo ✅ **(banco)**

- RN008.1 O saldo entre membros diz quem deve a quem.
- RN008.2 O acerto é registrado com o sinal correto para cada lado.

↪ Substituída pela RN019 na fase 3: o acerto passa a dar baixa, nos dois lados,
nas contas que o fechamento gerou.

### RN009 — Divisão proporcional à renda 🚧

- RN009.1 Percentual do membro = receita do membro ÷ soma das receitas.
- RN009.2 Percentuais ficam versionados para auditoria
  (`group_member_proportions`).
- RN009.3 📋 Recálculo automático quando as receitas mudam.
- RN009.4 📋 Privacidade: membro vê percentual, não valor absoluto do outro.

### RN010 — Conexões entre usuários ✅ **(banco)**

- RN010.1 Divisão só com conexão aceita — consentimento dos dois lados.
- RN010.2 Par de usuários é único, e o bloqueio é durável.

### RN011 — Aprovações e convites 🚧

- RN011.1 Convite de grupo tem histórico com status.
- RN011.2 📋 Aprovação individual de cada parte da divisão, com comentário.
- RN011.3 📋 Lembrete após 3 dias e expiração automática em 7.

### RN012 — Isolamento por usuário ✅ **(banco)**

- RN012.1 RLS ligada em toda tabela de dados do usuário; ninguém lê linha de
  outro. Tem teste de isolamento em Postgres de verdade.
- RN012.2 Policy de `INSERT` com `user_id = auth.uid()` **não basta**: sem chave
  estrangeira composta, A consegue pendurar linha num ativo de B. A FK composta
  é a proteção.
- RN012.3 View sem `security_invoker` fura RLS (roda como o dono) — toda view que
  expõe dado de usuário tem a opção ligada, com teste.
- RN012.4 Trigger que mantém tabela derivada roda com privilégio de quem
  disparou; por isso as funções são `SECURITY DEFINER`, inclusive a casca do
  trigger.

### RN013 — Planos e limites ✅

- RN013.1 Limites de uso por plano, medidos em `user_usage_limits`.
- RN013.2 Limite de plano não se mistura com regra financeira.

### RN014 — Offline ✅

- RN014.1 Lançamento feito sem rede entra em fila local e sobe depois.
- RN014.2 Tela de leitura offline mostra **quando** o dado foi servido; número
  velho com cara de atual é pior que número nenhum.

### RN015 — Rotas de cron ✅

- RN015.1 Autenticadas por `CRON_SECRET`; a checagem vem antes de qualquer acesso
  ao banco, então `401` não diz nada sobre o schema.
- RN015.2 Execuções ficam registradas em `cron_runs`.
- RN015.3 No plano Hobby da Vercel o horário tem tolerância de ±59 min: a ordem
  entre dois jobs do mesmo dia **não** é garantida.

### RN016 — Saldo de contas e Resultado do mês ✅ **(tela)** — fases 4 e 6

- RN016.1 **Saldo de contas** = saldo inicial da conta + receitas realizadas +
  despesas realizadas (com o sinal da RN002), somado nas contas que entram nos
  totais (migration 058). É o `current_balance` mantido por trigger, e não
  muda.
- RN016.1.1 No painel, o tile **Saldo em conta** soma só as contas que guardam
  dinheiro: o **cartão de crédito fica de fora**. O cartão pesa no saldo quando
  a fatura é paga, pela saída da conta que pagou (RN004.4, RN017.4). O tile
  mostra o saldo no começo do período, as entradas realizadas e as saídas
  pagas até hoje, e o saldo no fim (ou hoje, se o fim ainda não chegou). O
  saldo no fim de um mês é o saldo do começo do mês seguinte. Lançamento com
  data futura não conta. A lista de contas do painel continua mostrando o
  cartão com a dívida dele (`lib/saldo-em-conta.ts`).
- RN016.1.2 **Mês das contas**: na tela Contas, cada conta de dinheiro mostra,
  para o mês escolhido, Saldo inicial, Receitas, Despesas, Transf. créd.,
  Transf. déb., Saldo e Previsto, como no Minhas Finanças. Receitas e despesas
  somam o realizado e as previsões pendentes do mês. Saldo é o realizado até
  hoje (ou até o fim do mês, se ele já passou). Previsto é o saldo inicial
  mais receitas e transferências recebidas, menos despesas e transferências
  enviadas. Transferência só é transferência entre duas contas de dinheiro: o
  pagamento de fatura sai da conta como despesa (`lib/saldo-por-conta.ts`).
- RN016.2 **Resultado do mês** = Total de Receitas − Total de Despesas do mês,
  com a composição da RN017.
- RN016.3 Cada movimentação entra no mês da sua data: a data do lançamento
  quando realizada, a do vencimento quando prevista (a fatura segue a
  RN017.4). O Resultado tem duas
  leituras: **realizado** (só o que já foi pago ou recebido) e **previsto** (o
  realizado mais as contas em aberto do mês).
- RN016.4 Há uma definição só. Painel, relatórios, Finanças Pessoais e agenda
  leem o mesmo Resultado. Duas definições em dois lugares foram a origem dos
  defeitos de outubro de 2026.
- RN016.5 Transferência entre contas próprias, aporte e resgate de
  investimento e o principal do MyBank não entram em nenhum dos dois totais
  (RN003.3, RN021.2).
- RN016.6 Conta marcada fora dos totais (058) aparece na lista e não soma.
- RN016.6.1 **Tags e ignorar nos orçamentos** (083), como no Minhas Finanças:
  o lançamento leva etiquetas (minúsculas, sem `#`, no máximo 20) que aparecem
  na lista como `#tag`. Marcado **Ignorar nos orçamentos**, ele não consome o
  teto da categoria, mas continua nos relatórios e no saldo.
- RN016.6.2 **Relatório de lançamentos com data de referência**, como no
  Minhas Finanças: em Relatórios, o período pode ser lido pela data de
  **Lançamento** (`launch_date`), de **Vencimento** (`expected_date`) ou de
  **Efetivação** (`transaction_date`); sem a data da 027, vale a da transação.
  A situação escolhe Efetivadas, Pendentes (previsões da agenda) ou Todas; a
  pendente não tem efetivação. Filtra por tipo e tag. Transferência não entra,
  e a linha fora dos totais aparece e não soma (`lib/relatorio-de-lancamentos.ts`).
- RN016.7 O **Quanto ainda posso gastar** é a sobra do período da tela:
  **Receitas − Despesas − o que falta aportar nas metas**, dividida pelos dias
  que faltam até o fim do período, contando hoje. Receitas e Despesas são os
  totais (realizado + previsão) dos tiles do painel, sem uma conta própria do
  cartão. Ele só aparece em período que inclui hoje
  (`sobraDoMes`, `lib/realizado-e-previsao.ts`).

### RN017 — O que é Despesa e o que é Receita ✅ — fases 4 a 6

Na fase 4 entraram o pagamento a grupo e o a receber de grupos, na fase 5 o
pagamento a pessoa e o a receber de pessoas (RN020) e os juros do MyBank
(RN021), e na fase 6 a fatura do cartão (migration 072).

- RN017.1 **Despesas** = gastos fixos + gastos aleatórios + fatura do cartão +
  pagamento a grupo + pagamento a pessoa, mais os juros do MyBank de quem pegou
  o empréstimo (RN021.3).
- RN017.2 **Gasto fixo** é a despesa que veio de recorrência ou de conta
  prevista (RN006). **Gasto aleatório** é o resto. Não há marcação manual. Uma
  conta de grupo paga por mim entra aqui, como fixo ou aleatório, pelo valor
  inteiro (RN018.1).
- RN017.3 **Compra no cartão**, à vista ou parcelada, não entra sozinha em
  Despesas. Ela é uma linha da fatura do ciclo em que cai. O **estorno** no
  cartão também é linha da fatura: ele abate a fatura e não é Receita.
- RN017.4 **Fatura do cartão**: a fatura total é a despesa, no mês do
  vencimento (decisão D1). Ela é prevista pelo total enquanto está em aberto e
  realizada quando a conta a pagar dela é paga, pelo total das linhas que
  contam nos totais (RN016.6): pagar um valor diferente não muda a despesa, e
  a diferença fica no saldo do cartão. Pagar antes ou depois do vencimento não
  muda o mês. O pagamento continua com duas pernas para o saldo (RN003.1) e
  aparece em Transferências. Os relatórios por categoria abrem a fatura nas
  compras dela, e a soma por categoria fecha com a fatura. O painel do grupo
  continua contando a compra no mês em que ela foi feita: quem divide a conta
  não paga a fatura do cartão de ninguém.
- RN017.5 **Receitas** = salários (o líquido do contracheque) + a receber de
  grupos + a receber de pessoas + outras receitas, mais os juros do MyBank de
  quem emprestou (RN021.3).
- RN017.6 O que um grupo ou uma pessoa me deve é receita desde que a conta a
  receber existe (RN018.5, RN020.2): prevista até ser quitada, realizada na
  quitação (o acerto, no grupo; a baixa, na pessoa). A conta vira realizada quando o acerto a quita inteira, e conta no
  mês do vencimento dela, que é o dia do fechamento (decisão D3, RN018.10).
  Acerto parcial aparece no Saldo de contas pela transferência, e a conta
  continua prevista pelo valor inteiro até a quitação.

### RN018 — Grupo: o fechamento ✅ **(banco)** — fases 2 e 4

- RN018.1 Qualquer membro ativo lança uma conta no grupo. Ela é despesa de quem
  pagou, pelo valor inteiro, porque saiu da conta dele.
- RN018.2 A configuração do grupo guarda o **% de responsabilidade** de cada
  membro ativo e o **dia de fechamento**, de 1 a 28. Os % somam 100% e podem
  ser iguais, definidos à mão ou proporcionais à renda (RN009).
- RN018.3 O período vai do dia seguinte ao fechamento anterior até o dia de
  fechamento, inclusive. A conta entra no período da sua data; se esse período
  já fechou, ela entra no próximo fechamento. O primeiro fechamento inclui toda
  conta do grupo ainda não fechada, inclusive as lançadas antes da fase 2.
  Conta prevista do grupo entra quando é paga: o que ainda não saiu do bolso de
  ninguém no dia do fechamento fica para o fechamento seguinte.
- RN018.4 No fechamento, para cada membro: responsabilidade = total do período
  × %, e saldo = o que ele pagou no período − a responsabilidade. A soma das
  responsabilidades é exatamente o total, em centavos (a sobra do
  arredondamento é distribuída, não descartada), e a soma dos saldos é zero.
- RN018.5 Saldo negativo gera uma conta prevista **"Pagamento ao grupo"**
  (despesa). Saldo positivo gera uma **"A receber do grupo"** (receita). As
  duas vencem no dia do fechamento (decisão D3). Saldo zero não gera conta.
- RN018.6 Um período fecha uma vez só: o banco impede gerar duas vezes o
  fechamento do mesmo grupo e período. Período fechado não reabre. Mudar o %
  ou o dia de fechamento vale a partir do próximo período.
- RN018.7 Antes do fechamento, o saldo estimado do membro no período aparece
  como **previsto** no painel, a pagar ou a receber, sem gerar conta (decisão
  D2). A estimativa vence no dia do fechamento e conta a conta prevista do
  grupo ainda não paga como paga por quem a lançou, na data do vencimento.
  Cada fechamento tem a sua estimativa, no mês dele: a conta que vence depois
  do fechamento do mês entra na estimativa do fechamento seguinte.
- RN018.8 O fechamento roda sozinho, por cron diário, no dia de fechamento de
  cada grupo (RN015).
- RN018.9 Membro não conta como despesa a parte de uma conta que não pagou. O
  que ele deve entra pelo "Pagamento ao grupo" do fechamento.
- RN018.10 Quando o período não coincide com o mês do calendário, a despesa
  paga e a conta gerada podem cair em meses diferentes. A soma dos meses fecha
  na responsabilidade.
- RN018.11 Acerto registrado sem conta gerada (o acerto de antes da fase 3)
  entra no fechamento do período dele: soma no que pagou quem mandou o dinheiro
  e desconta de quem recebeu. Sem isso, um acerto já feito seria cobrado de novo
  pela conta do fechamento.
- RN018.12 Conta gerada pelo fechamento não muda de valor, de tipo nem de dono
  depois de criada. O que muda nela é só a baixa.
- RN018.13 Conta prevista do grupo que fecha, ainda não paga, entra no previsto
  de quem a lançou pelo valor inteiro, no mês do vencimento dela. Para os
  outros membros ela não aparece no mês do vencimento: entra na estimativa do
  fechamento (RN018.7), no mês do fechamento, como previsto. Do lado de quem a
  lançou, a parte dos outros entra na estimativa a receber. Não há reembolso
  previsto nem "Paguei minha parte" nesse grupo: o que cada um deve sai do
  fechamento.
- RN018.14 Só o grupo com dia de fechamento segue esta regra. O grupo sem dia
  de fechamento continua pelo rateio de cada lançamento (RN007), e tirar o dia
  de fechamento não devolve ao rateio o que já entrou num fechamento.
- RN018.15 Na aba Despesas, a conta de grupo que outro membro lançou aparece
  numa linha só por grupo, **"Despesas do Grupo {nome}"**, com o total. O
  chevron abre o detalhe: cada despesa com a data, quem lançou, o valor cheio
  e a minha parte, e o que eu já paguei abatido; o detalhe soma o total. O
  nome leva à tela do grupo. No grupo que fecha, a linha é a estimativa
  (RN018.7), com o selo "previsto até o fechamento de DD/MM", e depois do
  fechamento é o "Pagamento ao grupo", com o mesmo detalhe. No grupo sem dia
  de fechamento, é uma linha por grupo e por mês, pela minha parte de cada
  conta. Os totais da aba não mudam: a linha do grupo é a soma das linhas que
  ela junta.

Exemplo: grupo Casa, % de 50/30/20, R$ 2.000 de contas no período.

| Membro | % | Pagou | Responsabilidade | Fechamento gera | Resultado |
| ------ | - | ----- | ---------------- | --------------- | --------- |
| Helio | 50% | R$ 1.500 | R$ 1.000 | A receber R$ 500 | −R$ 1.000 |
| Lais | 30% | R$ 500 | R$ 600 | Pagamento R$ 100 | −R$ 600 |
| Letícia | 20% | R$ 0 | R$ 400 | Pagamento R$ 400 | −R$ 400 |

O Resultado de cada um fecha na responsabilidade, e a soma dá os R$ 2.000.

### RN019 — Acerto ✅ **(banco)** — fase 3

- RN019.1 O acerto (o Pix entre duas pessoas) **quita** contas geradas pelo
  fechamento do grupo (RN018): a conta a pagar de quem pagou e a conta a
  receber de quem recebeu. A conta da divisão com pessoa não passa pelo acerto:
  cada lado a quita com a baixa de sempre (RN020.6).
- RN019.2 Ele não é receita nem despesa nova. O valor acertado é a realização
  das contas que já existiam.
- RN019.3 Registrado por um lado, ele dá baixa nos dois, numa operação só do
  banco (função `SECURITY DEFINER`). A tela nunca grava os dois lados em duas
  chamadas.
- RN019.4 Acerto parcial quita o valor acertado, e o resto continua em aberto.
- RN019.5 No grupo, o acerto é entre dois membros: quem deve paga a quem tem a
  receber. A tela sugere os pares, como o fechamento mensal de hoje (HMO-245).
- RN019.6 Debaixo do "Pagamento ao grupo" em aberto, a aba Despesas mostra os
  Pix que o quitam, que são os pares da RN019.5 em que eu pago: "Transferir
  R$ 250,00 para Helio". O botão ao lado copia o Pix copia e cola (BR Code)
  com a chave de quem recebe e o valor, para colar no app do banco. Sem chave
  cadastrada, o botão copia só o valor e a linha diz que a pessoa não
  cadastrou chave Pix. O acerto continua sendo registrado na tela do grupo. O
  painel "Pra quem pagar" do grupo sem dia de fechamento ganha o mesmo botão.
- RN019.7 O espelho na aba Receitas: debaixo do "A receber do grupo" em
  aberto aparecem os pares da RN019.5 em que eu recebo ("Leticia te paga
  R$ 71,68"), cada um com o botão **Recebi**. Ele pergunta em qual conta o
  dinheiro entrou e registra o acerto do lado de quem recebeu, que dá baixa
  nos dois lados (RN019.3). Decisão do Helio, 07/11/2026.

### RN020 — Divisão com pessoa ✅ **(banco)** — fase 5

- RN020.1 Uma despesa sem grupo pode ser dividida com uma conexão aceita
  (RN010.1). Ela funciona como um grupo de duas pessoas, sem período.
- RN020.2 Ela fecha no lançamento (decisão D4). Quem pagou conta a despesa
  inteira e ganha uma **"A receber de <pessoa>"** (receita) pela parte do
  outro. O outro ganha uma **"Pagamento a <pessoa>"** (despesa) do mesmo valor.
  As duas vencem na data do lançamento.
- RN020.3 Editar o valor, a data ou a parte refaz as duas contas, e apagar o
  lançamento, tirar a pessoa da divisão ou a pessoa recusar a parte remove as
  duas. Conta já quitada não é refeita em silêncio: se um dos lados já deu
  baixa, o banco recusa a mudança até a baixa ser desfeita. A conta da divisão
  não se edita nem se apaga pela agenda, só pelo lançamento.
- RN020.4 Uma despesa nunca entra pelas duas divisões: com grupo, vale só o
  fechamento do grupo (RN007.9).
- RN020.5 Exemplo: a Lais pagou R$ 79,86 e dividiu 90% com o Helio. A Lais fica
  com despesa de R$ 79,86 e a receber de R$ 71,87, e o Resultado dela é
  −R$ 7,99. O Helio fica com um pagamento a pessoa de R$ 71,87.
- RN020.6 Cada lado quita a própria conta com a baixa de sempre: Pagar ou
  Receber, ou "Já lancei" quando o Pix já está lançado. Quitar um lado não
  quita o outro. A conta a receber nasce na conta de onde saiu a despesa,
  quando ela não é cartão, e a conta a pagar na primeira conta corrente ativa
  do outro. Ninguém escolhe conta de outra pessoa.
- RN020.7 Despesa em outra moeda divide pelo valor convertido na cotação do
  lançamento, e as duas contas são em reais.
- RN020.8 A conexão funciona como um grupo de duas pessoas: a despesa **fixa**,
  a **prevista** e a **parcelada** também se dividem com uma conexão aceita
  (migration 075). Na fixa, cada mês da agenda gera, pela parte do outro, o
  **"A receber de <pessoa>"** (receita prevista) de quem lançou e o
  **"Pagamento a <pessoa>"** (despesa prevista) da conexão, no vencimento da
  conta. Quem lançou continua com a conta inteira. Na parcelada, cada parcela
  é um lançamento dividido (RN020.2).
- RN020.9 Mudar a parte da despesa fixa muda as ocorrências em aberto de hoje
  em diante. A vencida em aberto e a paga ficam como estão.
- RN020.10 Mudar o valor ou a data da conta prevista refaz as duas contas;
  pular, cancelar, apagar a conta ou tirar a pessoa as remove. Pagar a conta
  prevista não quita a parte do outro. Com um dos lados já pago, o banco
  recusa a mudança até a baixa ser desfeita (o mesmo critério da RN020.3).
- RN020.11 A tela da conexão (Conexões > Contas) junta o que está registrado
  entre os dois, mês a mês: quanto eu pago, quanto eu recebo e o saldo. Quitar
  continua na agenda (RN020.6).
- RN020.12 Pagamento para uma pessoa da família (migration 081). Na despesa
  nova, quem paga pode marcar "Pagamento para alguém da família" (só quem
  está ativo num grupo ativo com ele). Para quem recebe aparece no painel
  "<nome> te pagou R$ X": ela escolhe a conta em que o dinheiro entrou e a
  receita nasce na sessão e na conta dela, na categoria "Recebido da família";
  ou ela diz "Não recebi". Ninguém lança na conta de outra pessoa (a mesma
  regra do acerto, RN019). Quem recebe apagar a receita volta o pagamento para
  "a lançar"; quem paga apagar a despesa leva o pagamento junto, e a receita já
  confirmada fica com quem recebeu. Decisão do Helio, 04/11/2026.

### RN021 — MyBank ✅ **(banco)** — fase 5

- RN021.1 O empréstimo sai de uma conta de investimento, para o próprio
  usuário ou para uma conexão aceita, com parcelas e juros opcionais
  (migrations 053 e 062).
- RN021.2 Emprestar não é gastar, e receber de volta não é ganhar. A saída e o
  principal de cada parcela são transferência, nos dois lados.
- RN021.3 Só os **juros** entram no Resultado: receita de quem emprestou e
  despesa de quem pegou (decisão D5). O juro de cada parcela sai do rateio da
  série inteira, o mesmo que a confirmação usa para gravar a perna de juro de
  quem emprestou. Em aberto, ele é previsto no vencimento da parcela. Pago, ele
  é realizado na data do pagamento, com o valor gravado na baixa: ajustar uma
  parcela depois não muda o juro de uma que já foi paga (migration 071).
- RN021.4 No empréstimo a si mesmo nada entra no Resultado, nem os juros,
  porque o dinheiro não sai de casa. A parcela fica só em Transferências, com o
  selo MyBank, prevista e paga.
- RN021.5 As parcelas aparecem na agenda: a pagar para quem pegou, a receber
  para quem emprestou.
- RN021.6 Contas a Pagar e o "Quanto ainda posso gastar" continuam com a
  parcela cheia, porque lá a pergunta é quanto sai da conta. O total da aba
  Despesas de quem pegou soma só o juro ("Juros: Moto (3/24)"), e a aba
  Receitas de quem emprestou soma só o juro a receber. Desde 07/11/2026 a aba
  Despesas também mostra a parcela cheia do período num painel próprio,
  **"A pagar no MyBank"**, com o botão de avisar que pagou, fora do total
  (decisão do Helio: "linha a pagar, total só com juros").

### RN022 — Apagar tudo e começar do zero ✅ **(tela)**

- RN022.1 Configurações > Conta apaga os dados financeiros de quem clica:
  lançamentos, contas e cartões, contas previstas, recorrências, orçamentos,
  metas e aportes, investimentos, holerites, extratos, regras de categorização,
  comprovantes com os arquivos, avisos e a ordem do painel. A pessoa digita
  APAGAR TUDO para confirmar.
- RN022.2 Fica o acesso, o perfil (moeda, fuso, chave Pix), o plano, as
  conexões e as categorias criadas.
- RN022.3 Fica tudo o que envolve outra pessoa: "grupos e MyBank de fato não
  podem ser apagados". São eles:
  - **grupo:** o lançamento, a conta prevista e a recorrência de grupo, o
    orçamento e a meta de grupo, o aporte em meta de grupo, a conta do
    fechamento e o comprovante de acerto;
  - **divisão com pessoa:** o lançamento dividido e as contas "Pagamento a" e
    "A receber de";
  - **MyBank:** o empréstimo, as parcelas, e os lançamentos e as contas
    previstas com o elo `mybank:`;
  - **o lançamento que pagou uma conta que ficou**, que sem ele voltaria a
    aparecer em aberto;
  - **a conta de banco** onde algo disso mora. O saldo dela passa a contar só
    o que ficou.

  Para os outros membros nada muda. Quem está num grupo continua recebendo as
  despesas que os outros lançam, como "Despesas do Grupo {nome}".
- RN022.4 A tela diz o que vai embora e o que fica antes do clique. O relatório
  depois do clique mostra, por passo, quantas linhas saíram, quantas ficaram e
  por quê.
- RN022.5 Uma linha que o banco recusa apagar fora dessas regras não derruba o
  passo: o passo é refeito em lotes, só ela fica, e o relatório diz o motivo e
  marca o apagamento como incompleto. Clicar de novo é seguro.

### RN023 — Tipo do grupo: casa ou evento ✅ **(banco)**

- RN023.1 Todo grupo tem um tipo: **casa** (a família ou quem mora junto,
  permanente, divide as contas do mês) ou **evento** (viagem, churrasco, festa,
  acerta uma vez). O banco só aceita esses dois (`expense_groups.group_kind`,
  migration 076). Grupo criado sem tipo é evento.
- RN023.2 O tipo não é a regra de entrada. Público ou privado continua dizendo
  quem entra direto pelo código e quem espera aprovação, e uma casa pode ser
  pública como um evento pode ser privado. A tela chama o primeiro de "Tipo do
  grupo" e o segundo de "Entrada no grupo".
- RN023.3 Na migration 076, o grupo que tinha dia de fechamento virou casa e o
  que não tinha virou evento, arquivado ou não. Aplicar a 076 de novo não
  reclassifica: a escolha de quem editou o grupo fica.
- RN023.4 Quem cria escolhe o tipo primeiro; o admin pode trocar na edição. O
  tipo aparece como selo no cartão e no cabeçalho do grupo, e a casa vem antes
  dos eventos na lista.
- RN023.5 Nesta versão o tipo não trava nada: um evento pode ter dia de
  fechamento e uma casa pode ficar sem. A visão da casa e o evento que acerta
  uma vez e arquiva leem este tipo e vêm em entregas próprias.

### RN024 — A visão da casa ✅ **(banco + tela)**

- RN024.1 A tela **Casa** mostra, para cada grupo do tipo casa, o mês da
  família: Entrou, Saiu e Resultado somados de quem mora junto, o número de
  cada pessoa, e onde o dinheiro está hoje (contas conjuntas e o total das
  contas de cada um, sem cartão). Migration 078.
- RN024.2 Mostrar o mês é escolha de cada membro, e nasce desligado. Só o
  próprio membro liga ou desliga o dele; nem o admin muda o de outro. O que a
  casa vê são os totais (o mesmo número do painel da pessoa) e o total do saldo
  das contas de dinheiro, nunca a lista de lançamentos pessoais. Quem não
  mostra aparece na lista de pessoas, e a tela avisa que a soma está
  incompleta.
- RN024.3 A soma da casa não conta duas vezes a dívida de dentro dela. Quando
  um membro paga uma despesa de grupo e outro membro que também mostra o mês
  fica com uma parte, essa parte sai do Saiu da casa: é dívida entre os dois,
  não dinheiro que saiu da casa. No grupo com dia de fechamento e na divisão
  com conexão, "Pagamento ao grupo"/"A receber do grupo" e "Pagamento a"/"A
  receber de" já se anulam na soma. Se só um dos lados mostra o mês, a dívida
  dele aparece na soma.
- RN024.4 **Conta conjunta.** O dono marca uma conta dele como conjunta de uma
  casa de que é membro. Os membros ativos da casa veem a conta, o saldo e o
  extrato (com quem lançou cada linha) e lançam nela pelo formulário de
  lançamento. O lançamento é de quem lançou e entra no Resultado dele. Só o
  dono muda os dados da conta. Cartão de crédito não pode ser conjunto (a
  fatura é de quem tem o cartão). Quem sai da casa para de ver a conta e não
  mexe mais nos lançamentos dela.
- RN024.5 **Dependente sem login.** É o membro sem conta (o mesmo do
  participante sem conta do grupo de evento): só nome, sem login. O admin da
  casa o adiciona pela tela da casa. O dependente aparece entre as pessoas da
  casa e não tem mês próprio. Ele fica fora da divisão (migration 079,
  `participa_da_divisao`): não recebe parte de despesa, não conta no rateio
  igual e não tem peso no rateio por percentual. Por isso pode estar na casa
  que tem dia de fechamento, que continua recusando o participante sem conta
  que divide. Só o admin muda quem participa, e só para membro sem conta que
  não tenha parte com valor. Ao aplicar a 079, os membros sem conta que já
  estavam numa casa saem da divisão.

### RN025 — Participante sem conta e despesa paga por outro ✅ **(banco + tela)**

- RN025.1 O admin adiciona ao grupo alguém que não tem conta no app, só com o
  nome (até 80 caracteres). Essa pessoa é um membro como os outros na divisão:
  recebe a parte dela de cada despesa nova, aparece no saldo do grupo e nas
  sugestões de acerto. Ela não faz login, não é admin e não recebe aviso
  (`group_members.user_id` nulo com `display_name`, migration 077).
- RN025.2 Quem tem conta lança a despesa que **outra pessoa pagou** ("o João
  pagou o carvão"), escolhendo em "Quem pagou". Essa despesa fica **só no
  grupo**: não sai de conta nenhuma nem entra no Resultado de ninguém, conta
  inteira como pago de quem pagou e se divide pela regra do grupo (o peso
  configurado, ou partes iguais). Valor, moeda e pagador não se editam: apaga
  e lança de novo. Quem lançou ou o admin apaga.
- RN025.3 O acerto com quem não tem conta é registrado por quem tem conta e é
  parte dele, com a perna na conta dessa pessoa, como na RN019. Entre dois
  participantes sem conta, o admin registra que o dinheiro passou, sem perna.
- RN025.4 O participante sem conta sai do grupo pelo admin, e só enquanto não
  tem histórico (nenhuma parte, despesa paga ou acerto). Com histórico, primeiro
  se acerta.
- RN025.5 Grupo com dia de fechamento (RN018) recebe participante sem conta
  (092): quem o adiciona **responde por ele**. No fechamento, o peso dele
  soma ao do responsável, que recebe a conta "Fechamento" com as duas partes,
  e a parte do participante sem conta vai para as Pessoas do responsável
  (RN026.7). O responsável não muda depois. Despesa paga por outro continua
  fora do grupo que fecha: o fechamento só lê despesa lançada numa conta.
- RN025.6 Ficam para entregas próprias: a parte de quem tem conta numa despesa
  paga por outro entrar no Resultado do mês, e o participante sem conta
  "virar" a conta que ele criar depois.


### RN026 — Pessoas fora do app ✅ **(banco + tela)** — migration 091

- RN026.1 Cada usuário tem a sua lista de **Pessoas**: só o nome (até 80
  letras, sem repetir). O vínculo com uma conta do app é opcional, pode ser
  feito depois, e só com quem já é conexão aceita ou divide um grupo ativo.
  Vinculada, a pessoa lê o que o dono registrou com ela; nunca escreve.
- RN026.2 Na despesa avulsa sem grupo, "Dividir com pessoas" dá a parte de
  cada pessoa em %. Quem pagou continua com a despesa inteira (RN020.2). A
  parte segue a despesa: editar valor, data ou cotação refaz a parte; a
  despesa que ganha grupo ou vira receita perde as partes; apagar a despesa
  apaga as partes. Nesta versão a fixa, a prevista e a parcelada não se
  dividem com pessoas.
- RN026.3 "<Pessoa> pagou por mim" registra a minha parte do que ela pagou,
  sem mexer nas minhas contas, e abate do que ela me deve no mês.
- RN026.4 O acerto ("<pessoa> me pagou" ou "eu paguei a <pessoa>") lança o
  dinheiro na conta escolhida, nas categorias reservadas "Recebimento de
  pessoa" e "Pagamento a pessoa" (070), e abate o saldo do mês escolhido (por
  padrão o mais antigo em aberto). Apagar o lançamento desfaz o acerto.
- RN026.5 O saldo do mês é: paguei por ela + paguei a ela − ela pagou por
  mim − ela me pagou. Cada par pessoa × mês com saldo tem **uma** conta
  prevista (decisão do Helio, 30/12/2026): "A receber de <pessoa> — <mês>"
  quando ela deve, "Pagamento a <pessoa> — <mês>" quando eu devo, vencendo no
  último dia do mês. Saldo zero: a conta sai. A conta não se edita, não se pula
  e não se apaga pela agenda; o Receber/Pagar dela é o acerto do RN026.4.
- RN026.6 Ficam para a próxima entrega: dividir a fixa, a prevista e a
  parcelada com pessoas; a tela do lado de quem está vinculado; e as conexões
  que já dividem virando pessoas vinculadas.
- RN026.7 Participante sem conta num grupo (092) é uma pessoa da lista de
  quem o adicionou: a mesma pessoa pelo nome, ou uma nova. Na casa que fecha,
  cada fechamento lança a parte dela no período ("Parte em <grupo> (dd/mm a
  dd/mm)") no razão da pessoa, no mês do fim do período, uma vez por
  fechamento, e ela entra na conta do mês do RN026.5. No grupo sem
  fechamento, o saldo dela continua na tela do grupo (RN025).
---

## Arquitetura técnica

### Stack

| Camada | Escolha |
| --- | --- |
| Frontend | Next.js 14 (App Router), TypeScript, Tailwind |
| Componentes | Radix UI, Recharts, Lucide |
| Formulários | React Hook Form + Zod |
| Banco / Auth / Storage | Supabase (PostgreSQL com RLS) |
| PWA | next-pwa |
| Hospedagem | Vercel + Vercel Cron |

### Princípio de arquitetura

**Regra de dinheiro mora no banco.** Sinal do valor, duas pernas da
transferência, rateio do grupo e isolamento por usuário são garantidos por
constraint, trigger e policy. A tela pode ter bug sem que o total fique errado — e
já teve: a tela refazia uma divisão que o banco já tinha feito, e anunciava "não
consegui dividir" exibindo a divisão certa.

O que fica em TypeScript é o que é **decisão**, não invariante: qual data a
recorrência escolhe, como a máscara formata, qual tela mostra qual tipo de conta.
Essas partes são funções puras, testadas com o runner nativo do Node.

### Estrutura de pastas

```
app/            App Router: (auth), (dashboard), api/
components/     ui/ (primitivos), e um diretório por área
lib/            regras puras, hooks, clientes de Supabase, services/
database/       migrations/, tests/, validation/, seed/, maintenance/
scripts/        guardas do CI e suítes de teste
docs/           esta PRD e os guias por área
```

### Deploy

Vercel, a partir da `main`, por **squash merge** — merge commit não dispara o
deploy de produção, e commit de autor não verificado não builda. As variáveis
vivem no painel da Vercel; um `.env.production` local não chega ao build de lá, e
`.env.production` **não é versionado**.

`NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` são exigidas **no
build**, não só em runtime: `utils/supabase/env.ts` valida presença, formato de
URL e valor-de-exemplo, e `next build` pré-renderiza as telas de login. Build sem
elas reprova em 31 páginas.

**O deploy publica código, não schema.** Não existe runner de migration: aplicar
migration é passo manual no SQL Editor do Supabase.

---

## Banco de dados

**Esta seção não copia o schema, de propósito** — ver a nota da versão 2.0.

- **Fonte da verdade:** `database/migrations/` (`001` a `024`). A ordem importa:
  `001` sozinho deixa o banco aberto; é o `002` que liga a RLS.
  `001_baseline.sql` é **gerado** por `pg_dump` — não editar à mão.
- **Inventário gerado:** `database/schema-columns.json` — 50 tabelas e views.
- **Guia por arquivo:** [`../database/README.md`](../database/README.md).
- **Guardas de deriva no CI:** `check-table-drift`, `check-column-drift`,
  `code-schema-drift` e `gen-validation-bundle --check`.

### Domínios das 50 tabelas e views

| Domínio | Tabelas principais |
| --- | --- |
| Identidade | `profiles`, `user_connections`, `push_subscriptions`, `notification_preferences` |
| Contas e lançamentos | `financial_accounts`, `financial_transactions`, `transaction_categories`, `transaction_installments`, `card_invoice_lines` |
| Grupos | `expense_groups`, `group_members`, `group_invitations`, `group_transactions`, `group_expense_splits`, `expense_splits`, `group_member_balances`, `group_member_proportions`, `group_settlements`, `user_balances` |
| Planejamento | `budgets`, `budget_consumption`, `financial_goals`, `goal_contributions`, `goal_progress`, `recurring_rules`, `scheduled_transactions`, `detected_recurrences`, `planned_vs_actual` |
| Análise (views) | `category_monthly_totals`, `monthly_cash_flow`, `net_worth_history` |
| Extratos | `statement_imports`, `statement_entries`, `receipts`, `categorization_rules` |
| Contracheque | `payroll_entries`, `payroll_deductions`, `payroll_entry_totals` |
| Investimentos | `investment_assets`, `investment_transactions` |
| Assinatura | `user_subscriptions`, `user_subscription_details`, `subscription_history`, `user_usage_limits` |
| Operação | `bill_alerts`, `bill_notifications`, `cron_runs`, `financial_services`, `schema_migrations` |

---

## Interface e design

- **Cor sai de token.** Nenhuma cor fixa no código: o CI reprova cor literal e
  também **contraste** abaixo de AA nos dois temas. Modo noturno é requisito, não
  enfeite — tela escrita com cor clara fixa fica perfeita para quem revisa de dia
  e vira retângulo branco na cara de quem usa às 23h.
- **Mobile primeiro.** Layout precisa sobreviver a tela estreita: `grid` sem
  `grid-cols-1` estoura a página, porque a trilha `auto` tem `min-content` como
  piso. Tem teste de overflow.
- **Estados obrigatórios** em cada tela: carregando, vazio, erro e offline. O erro
  precisa chegar **legível** — recusa do banco com texto técnico não serve.
- **Rótulo com eixo de tempo.** Bloco que diz "julho" tem que mostrar julho:
  saldo de hoje sob o rótulo do mês passado não gera erro nenhum e engana.

---

## Segurança

- **Autenticação** Supabase Auth; rotas do dashboard protegidas por middleware.
- **Autorização** RLS em todas as tabelas de usuário (RN012), com teste de
  isolamento.
- **Segredos** `SUPABASE_SERVICE_ROLE_KEY` e `CRON_SECRET` só no servidor, lidos
  dentro do handler. Nada de segredo no bundle do cliente.
- **Comprovantes** em bucket privado.
- **Entrar como** (painel Admin) o administrador do app entra na conta de
  quem está ativo num grupo ativo com ele, para validar o fluxo da família
  pelos olhos do outro membro. Ninguém fora dos grupos dele. Cada entrada vai
  para `registro_entrar_como` (migration 080), gravada só pela service role e
  legível pelo admin e pela pessoa cuja conta foi usada. A volta usa o refresh
  token do admin num cookie httpOnly de 4 h; se falhar, o navegador sai
  deslogado, nunca preso na conta do membro.
- **Lançar pelo Claude** (servidor MCP em `/api/mcp`, Configurações → Claude)
  qualquer pessoa com conta adiciona o app como conector no Claude, entra com a
  própria conta (OAuth com PKCE) e lança despesa, receita e compra parcelada
  conversando. O Claude só vê e grava o que a pessoa vê no app: o token vira
  uma sessão normal dela, sob RLS. Do token só o SHA-256 fica gravado
  (`tokens_do_claude`, migration 085); a pessoa vê as conexões e desconecta na
  hora. Compra parcelada passa pela mesma rota da tela
  (`/api/financial-installments`), então a série e a fatura de cada parcela
  seguem a mesma regra.
- **LGPD** dados do próprio usuário; o painel de configurações permite zerar a
  conta (RN022), e o plano de apagamento respeita a ordem das dependências e
  não apaga o que é de outra pessoa.

---

## Qualidade e sustentação

Esta seção é o resultado da HMO-119 (Fase 4).

- **Onze workflows no CI**, quase todos **sem filtro de `paths`** — o `db-verify`
  é filtrado e foi assim que três suítes ficaram paradas em verde por semanas.
- **`build`** roda `tsc --noEmit`, `next build` e o **build da imagem Docker**.
  Antes dele, nenhum workflow compilava o projeto: o único build acontecia na
  Vercel, depois do merge.
- **~50 suítes** de aritmética financeira em Node, mais os testes SQL de
  `database/tests/` em Postgres de verdade.
- **Controle negativo** em várias verificações: um passo que planta o defeito e
  exige reprovação. Verificação que nunca viu vermelho não é verificação.
- **Lint:** 142 warnings, zero erros. Backlog, não bloqueia.

---

## Roadmap

### Entregue

Contas e cartões separados; lançamentos com parcelamento e recorrência; fatura de
cartão sem dupla contagem; grupos com rateio, acerto e arquivamento; orçamento;
metas com aporte; contas previstas e detector de recorrência; fluxo de caixa,
"quanto posso gastar", anomalias e gasto variável; patrimônio líquido;
relatórios; extratos OFX/CSV com comprovantes; categorização automática;
contracheque; notificações push e resumo mensal; PWA instalável com fila offline;
planos e limites; modo noturno por token; CI de build, schema, cor e PWA; o
modelo novo das movimentações (RN016 a RN021), com um Resultado do mês só e o
cartão pela fatura.

### Próximo

- Zerar o backlog de 142 warnings de lint.
- Fechar o módulo de investimentos (rentabilidade consolidada).
- Fechar a experiência multi-moeda.
- Completar RN009 (recálculo automático da proporção por renda) e RN011
  (aprovação individual da divisão).
- Atualizar `database/README.md`, que ainda descreve as migrations até a `012`.

### Backlog

Open banking; imposto de renda; metas compartilhadas em grupo; relatório anual.
