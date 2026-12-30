-- =====================================================
-- 091 -- pessoas fora do app e a conta do mes
-- =====================================================
-- Roda no db-verify contra o banco que as migrations constroem do zero, com a
-- 091 ja aplicada. Tudo num BEGIN com ROLLBACK.
--
-- Personagens: Helio (dono da lista), Lais (so um nome, sem conta), Leticia
-- (tem conta e e conexao do Helio) e Zeca (tem conta, nao e nada do Helio).
--
-- O que ele fixa:
--   (1) a parte de uma despesa vira "A receber de Lais -- dezembro de 2026"
--       pelo valor da parte, vencendo no fim do mes, na conta corrente;
--   (2) o que ela pagou por mim abate; editar a despesa refaz a parte;
--   (3) a conta do mes nao se muda, nao se apaga e nao nasce pela agenda;
--   (4) "Lais me pagou" com a receita zera o mes e a conta sai; apagar a
--       receita traz a conta de volta;
--   (5) saldo a meu desfavor vira "Pagamento a Lais", despesa;
--   (6) a despesa que ganha grupo perde a parte; parte em receita e recusada;
--   (7) renomear a pessoa refaz a descricao;
--   (8) RLS: Zeca nao le nada; vincular Zeca e recusado; Leticia vinculada le
--       a linha dela e os lancamentos dela, e nao escreve;
--   (9) apagar a pessoa leva o razao e a conta do mes.
-- =====================================================

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.expect_text(label TEXT, got TEXT, want TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN
    RAISE EXCEPTION 'FALHA: % -> esperado %, veio %', label, want, got;
  END IF;
  RAISE NOTICE 'ok: %', label;
END $$;

CREATE OR REPLACE FUNCTION pg_temp.expect_erro_com(label TEXT, sql TEXT, trecho TEXT)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE sql;
  EXCEPTION WHEN OTHERS THEN
    IF position(trecho IN SQLSTATE || ' ' || SQLERRM) = 0 THEN
      RAISE EXCEPTION 'FALHA: % -> barrado, mas por outro motivo: % %', label, SQLSTATE, SQLERRM;
    END IF;
    RAISE NOTICE 'ok: % (barrado: %)', label, left(SQLERRM, 80);
    RETURN;
  END;
  RAISE EXCEPTION 'FALHA: % -> o comando PASSOU e deveria ter sido barrado', label;
END $$;

-- A conta do mes da Lais, em uma linha de texto (ou NULL).
CREATE OR REPLACE FUNCTION pg_temp.conta_do_mes(p_mes date)
RETURNS TEXT LANGUAGE sql AS $$
  SELECT st.transaction_type || ' ' || st.amount || ' ' || st.description || ' ' || st.due_date
    FROM public.scheduled_transactions st
   WHERE st.pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'
     AND st.competencia_da_pessoa = p_mes
$$;

INSERT INTO auth.users (id, email) VALUES
  ('a0910000-0000-0000-0000-0000000000a1', 'helio@pes091.local'),
  ('a0910000-0000-0000-0000-0000000000b1', 'leticia@pes091.local'),
  ('a0910000-0000-0000-0000-0000000000c1', 'zeca@pes091.local');
INSERT INTO public.profiles (id, full_name, is_public) VALUES
  ('a0910000-0000-0000-0000-0000000000a1', 'Helio', FALSE),
  ('a0910000-0000-0000-0000-0000000000b1', 'Leticia', FALSE),
  ('a0910000-0000-0000-0000-0000000000c1', 'Zeca', FALSE)
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, is_public = EXCLUDED.is_public;

INSERT INTO public.user_connections (requester_id, requested_id, status, responded_at)
VALUES ('a0910000-0000-0000-0000-0000000000a1', 'a0910000-0000-0000-0000-0000000000b1', 'accepted', now());

-- A conta corrente do Helio (a 056 pode ter criado uma; esta e a que importa
-- so se for a unica -- conferimos pelo tipo, nao pelo id).
INSERT INTO public.financial_accounts (id, user_id, name, account_type, current_balance)
VALUES ('a0910000-0000-0000-0000-0000000000d1', 'a0910000-0000-0000-0000-0000000000a1',
        'Conta Corrente', 'checking', 0);

INSERT INTO public.financial_transactions
  (id, user_id, service_id, category_id, account_id, description, amount, transaction_date, transaction_type)
VALUES
  ('a0910000-0000-0000-0000-000000000101', 'a0910000-0000-0000-0000-0000000000a1',
   '8730cd96-d656-4c48-863e-673e1016a832', 'b61d7949-2abc-430d-9bd0-02a146c1d9d8',
   'a0910000-0000-0000-0000-0000000000d1', 'Aluguel', -2000.00, DATE '2026-12-10', 'expense'),
  ('a0910000-0000-0000-0000-000000000102', 'a0910000-0000-0000-0000-0000000000a1',
   '8730cd96-d656-4c48-863e-673e1016a832', 'b61d7949-2abc-430d-9bd0-02a146c1d9d8',
   'a0910000-0000-0000-0000-0000000000d1', 'Salario', 5000.00, DATE '2026-12-05', 'income');

-- =====================================================
-- (1) a parte vira a conta do mes
-- =====================================================
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0910000-0000-0000-0000-0000000000a1';

INSERT INTO public.pessoas (id, nome)
VALUES ('a0910000-0000-0000-0000-0000000000f1', '  Lais ');

SELECT pg_temp.expect_text('o nome e gravado sem espacos e o dono e quem cadastrou',
  (SELECT nome || '|' || owner_id FROM public.pessoas WHERE id = 'a0910000-0000-0000-0000-0000000000f1'),
  'Lais|a0910000-0000-0000-0000-0000000000a1');

SELECT pg_temp.expect_erro_com('o mesmo nome duas vezes e recusado',
  $sql$INSERT INTO public.pessoas (nome) VALUES ('lais')$sql$, '23505');

INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor, percentual, transaction_id)
VALUES ('a0910000-0000-0000-0000-0000000000f1', 'eu_paguei', DATE '2000-01-01', 1,
        40, 'a0910000-0000-0000-0000-000000000101');

SELECT pg_temp.expect_text('a parte tira valor, mes e descricao da despesa',
  (SELECT valor || ' ' || competencia || ' ' || descricao FROM public.pessoa_lancamentos
    WHERE transaction_id = 'a0910000-0000-0000-0000-000000000101'),
  '800.00 2026-12-01 Aluguel');

SELECT pg_temp.expect_text('a conta do mes nasce: A receber de Lais, fim do mes',
  pg_temp.conta_do_mes(DATE '2026-12-01'),
  'income 800.00 A receber de Lais — dezembro de 2026 2026-12-31');

SELECT pg_temp.expect_text('a conta do mes cai na conta corrente, em aberto',
  (SELECT account_id || ' ' || status FROM public.scheduled_transactions
    WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'),
  'a0910000-0000-0000-0000-0000000000d1 pending');

-- =====================================================
-- (2) o que ela pagou abate; editar a despesa refaz
-- =====================================================
INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, data, descricao, valor)
VALUES ('a0910000-0000-0000-0000-0000000000f1', 'ela_pagou', DATE '2026-12-01',
        DATE '2026-12-12', 'Mercado (metade minha)', 150);

SELECT pg_temp.expect_text('ela pagou por mim abate do mes',
  pg_temp.conta_do_mes(DATE '2026-12-01'),
  'income 650.00 A receber de Lais — dezembro de 2026 2026-12-31');

UPDATE public.financial_transactions SET amount = -2500.00
 WHERE id = 'a0910000-0000-0000-0000-000000000101';

SELECT pg_temp.expect_text('a despesa de 2.500 refaz a parte para 1.000',
  pg_temp.conta_do_mes(DATE '2026-12-01'),
  'income 850.00 A receber de Lais — dezembro de 2026 2026-12-31');

-- =====================================================
-- (3) a trava da conta do mes
-- =====================================================
SELECT pg_temp.expect_erro_com('o valor da conta do mes nao muda pela agenda',
  $sql$UPDATE public.scheduled_transactions SET amount = 1
        WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'$sql$, '42501');
SELECT pg_temp.expect_erro_com('a conta do mes nao e pulada pela agenda',
  $sql$UPDATE public.scheduled_transactions SET status = 'skipped'
        WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'$sql$, '42501');
SELECT pg_temp.expect_erro_com('a conta do mes nao se apaga pela agenda',
  $sql$DELETE FROM public.scheduled_transactions
        WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'$sql$, '42501');
SELECT pg_temp.expect_erro_com('a conta do mes nao nasce pela agenda',
  $sql$INSERT INTO public.scheduled_transactions
         (user_id, category_id, description, amount, due_date, transaction_type, pessoa_id, competencia_da_pessoa)
       VALUES ('a0910000-0000-0000-0000-0000000000a1', '6c2e165e-a0ef-4a1a-90fb-c607b4e872e0',
               'x', 1, DATE '2027-02-28', 'income',
               'a0910000-0000-0000-0000-0000000000f1', DATE '2027-02-01')$sql$, '42501');

UPDATE public.scheduled_transactions SET account_id = NULL
 WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1';
SELECT pg_temp.expect_text('a conta onde o dinheiro entra continua livre',
  (SELECT count(*)::text FROM public.scheduled_transactions
    WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1' AND account_id IS NULL), '1');

-- =====================================================
-- (4) o acerto zera o mes; desfazer traz de volta
-- =====================================================
RESET ROLE;
INSERT INTO public.financial_transactions
  (id, user_id, service_id, category_id, account_id, description, amount, transaction_date, transaction_type)
VALUES
  ('a0910000-0000-0000-0000-000000000103', 'a0910000-0000-0000-0000-0000000000a1',
   '8730cd96-d656-4c48-863e-673e1016a832', '6c2e165e-a0ef-4a1a-90fb-c607b4e872e0',
   'a0910000-0000-0000-0000-0000000000d1', 'Lais me pagou', 850.00, DATE '2026-12-20', 'income');
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0910000-0000-0000-0000-0000000000a1';

SELECT pg_temp.expect_erro_com('acerto recebido com despesa e recusado',
  $sql$INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor, transaction_id)
       VALUES ('a0910000-0000-0000-0000-0000000000f1', 'recebi', DATE '2026-12-01', 1,
               'a0910000-0000-0000-0000-000000000101')$sql$, 'PDG91');

INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor, transaction_id)
VALUES ('a0910000-0000-0000-0000-0000000000f1', 'recebi', DATE '2026-12-01', 1,
        'a0910000-0000-0000-0000-000000000103');

SELECT pg_temp.expect_text('o acerto tira o valor da receita',
  (SELECT valor::text FROM public.pessoa_lancamentos WHERE tipo = 'recebi'), '850.00');
SELECT pg_temp.expect_text('Lais me pagou tudo: a conta do mes sai',
  pg_temp.conta_do_mes(DATE '2026-12-01'), NULL);

DELETE FROM public.financial_transactions WHERE id = 'a0910000-0000-0000-0000-000000000103';
SELECT pg_temp.expect_text('apagar a receita do acerto traz a conta de volta',
  pg_temp.conta_do_mes(DATE '2026-12-01'),
  'income 850.00 A receber de Lais — dezembro de 2026 2026-12-31');

-- =====================================================
-- (5) quando eu devo
-- =====================================================
INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, data, descricao, valor)
VALUES ('a0910000-0000-0000-0000-0000000000f1', 'ela_pagou', DATE '2027-01-01',
        DATE '2027-01-03', 'Farmacia', 100);
SELECT pg_temp.expect_text('ela pagou mais do que eu: Pagamento a Lais',
  pg_temp.conta_do_mes(DATE '2027-01-01'),
  'expense 100.00 Pagamento a Lais — janeiro de 2027 2027-01-31');

-- =====================================================
-- (6) o que nao se divide com pessoa
-- =====================================================
SELECT pg_temp.expect_erro_com('parte de receita e recusada',
  $sql$INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor, percentual, transaction_id)
       VALUES ('a0910000-0000-0000-0000-0000000000f1', 'eu_paguei', DATE '2026-12-01', 1, 50,
               'a0910000-0000-0000-0000-000000000102')$sql$, 'PDG91');
SELECT pg_temp.expect_erro_com('ela pagou nao leva lancamento meu',
  $sql$INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor, transaction_id)
       VALUES ('a0910000-0000-0000-0000-0000000000f1', 'ela_pagou', DATE '2026-12-01', 1,
               'a0910000-0000-0000-0000-000000000101')$sql$, '23514');
SELECT pg_temp.expect_erro_com('mes que nao e dia 1 e recusado',
  $sql$INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor)
       VALUES ('a0910000-0000-0000-0000-0000000000f1', 'ela_pagou', DATE '2026-12-05', 1)$sql$, '23514');

-- =====================================================
-- (7) renomear refaz a descricao
-- =====================================================
UPDATE public.pessoas SET nome = 'Laís' WHERE id = 'a0910000-0000-0000-0000-0000000000f1';
SELECT pg_temp.expect_text('o nome novo chega a conta do mes',
  pg_temp.conta_do_mes(DATE '2026-12-01'),
  'income 850.00 A receber de Laís — dezembro de 2026 2026-12-31');

-- =====================================================
-- (8) RLS e vinculo
-- =====================================================
SELECT pg_temp.expect_erro_com('vincular quem nao e conexao nem do grupo e recusado',
  $sql$INSERT INTO public.pessoas (nome, usuario_id) VALUES ('Zeca', 'a0910000-0000-0000-0000-0000000000c1')$sql$,
  'PDG91');

INSERT INTO public.pessoas (id, nome, usuario_id)
VALUES ('a0910000-0000-0000-0000-0000000000f2', 'Leticia', 'a0910000-0000-0000-0000-0000000000b1');
INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, data, descricao, valor)
VALUES ('a0910000-0000-0000-0000-0000000000f2', 'eu_paguei', DATE '2026-12-01',
        DATE '2026-12-15', 'Ingresso', 60);

SET LOCAL request.jwt.claim.sub = 'a0910000-0000-0000-0000-0000000000c1';
SELECT pg_temp.expect_text('Zeca nao le as pessoas do Helio',
  (SELECT count(*)::text FROM public.pessoas), '0');
SELECT pg_temp.expect_text('Zeca nao le o razao do Helio',
  (SELECT count(*)::text FROM public.pessoa_lancamentos), '0');
SELECT pg_temp.expect_erro_com('Zeca nao lanca na Lais do Helio',
  $sql$INSERT INTO public.pessoa_lancamentos (owner_id, pessoa_id, tipo, competencia, valor)
       VALUES ('a0910000-0000-0000-0000-0000000000a1', 'a0910000-0000-0000-0000-0000000000f1',
               'ela_pagou', DATE '2026-12-01', 1)$sql$, '42501');
SELECT pg_temp.expect_erro_com('Zeca nao lanca numa pessoa que nao e dele',
  $sql$INSERT INTO public.pessoa_lancamentos (pessoa_id, tipo, competencia, valor)
       VALUES ('a0910000-0000-0000-0000-0000000000f1', 'ela_pagou', DATE '2026-12-01', 1)$sql$, '42501');

SET LOCAL request.jwt.claim.sub = 'a0910000-0000-0000-0000-0000000000b1';
SELECT pg_temp.expect_text('Leticia vinculada le so a linha dela',
  (SELECT string_agg(nome, ',') FROM public.pessoas), 'Leticia');
SELECT pg_temp.expect_text('Leticia le o que o Helio registrou com ela',
  (SELECT string_agg(descricao || ' ' || valor, ',') FROM public.pessoa_lancamentos), 'Ingresso 60.00');
UPDATE public.pessoa_lancamentos SET valor = 1;
DELETE FROM public.pessoa_lancamentos;
SET LOCAL request.jwt.claim.sub = 'a0910000-0000-0000-0000-0000000000a1';
SELECT pg_temp.expect_text('Leticia nao muda nem apaga o razao do Helio',
  (SELECT valor::text FROM public.pessoa_lancamentos WHERE descricao = 'Ingresso'), '60.00');

-- =====================================================
-- (9) apagar a pessoa
-- =====================================================
DELETE FROM public.pessoas WHERE id = 'a0910000-0000-0000-0000-0000000000f1';
SELECT pg_temp.expect_text('apagar a pessoa leva o razao e as contas do mes',
  (SELECT count(*)::text FROM public.scheduled_transactions
    WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1')
  || '/' ||
  (SELECT count(*)::text FROM public.pessoa_lancamentos
    WHERE pessoa_id = 'a0910000-0000-0000-0000-0000000000f1'),
  '0/0');

ROLLBACK;
