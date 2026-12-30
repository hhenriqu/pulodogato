-- =====================================================
-- 092 -- a pessoa sem conta no grupo, inclusive na casa que fecha
-- =====================================================
-- Roda no db-verify com a 092 aplicada. Tudo num BEGIN com ROLLBACK.
--
-- Personagens: Helio (admin da Casa, que fecha dia 9), Leticia (membro com
-- conta) e a Lais, que nao tem conta.
--
-- O que ele fixa:
--   (1) o admin adiciona a Lais sem conta na casa que fecha: ela nasce com o
--       Helio de responsavel e com a pessoa "Lais" da lista dele, criada na
--       hora -- ou a que ja existia com o mesmo nome;
--   (2) ninguem muda o responsavel nem a pessoa depois;
--   (3) quem tem conta nao tem responsavel;
--   (4) o membro sem conta antigo, sem responsavel, ainda trava ligar o dia de
--       fechamento; o backfill da SECAO 5 o resolve;
--   (5) a parte gravada pelo fechamento (group_closing_id) entra no razao e na
--       conta do mes, e nao se repete no mesmo fechamento.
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

INSERT INTO auth.users (id, email) VALUES
  ('a0920000-0000-0000-0000-0000000000a1', 'helio@grp092.local'),
  ('a0920000-0000-0000-0000-0000000000b1', 'leticia@grp092.local');
INSERT INTO public.profiles (id, full_name, is_public) VALUES
  ('a0920000-0000-0000-0000-0000000000a1', 'Helio', FALSE),
  ('a0920000-0000-0000-0000-0000000000b1', 'Leticia', FALSE)
ON CONFLICT (id) DO UPDATE SET full_name = EXCLUDED.full_name, is_public = EXCLUDED.is_public;

INSERT INTO public.expense_groups (id, name, created_by, group_code, closing_day, group_kind) VALUES
  ('a0920000-0000-0000-0000-0000000000d1', 'Casa', 'a0920000-0000-0000-0000-0000000000a1', 'CASA92', 9, 'casa'),
  ('a0920000-0000-0000-0000-0000000000d2', 'Viagem', 'a0920000-0000-0000-0000-0000000000a1', 'VIAG92', NULL, 'evento');
INSERT INTO public.group_members (group_id, user_id, role, status)
SELECT g, u, r, 'active'
  FROM (VALUES
    ('a0920000-0000-0000-0000-0000000000d1'::uuid, 'a0920000-0000-0000-0000-0000000000a1'::uuid, 'admin'),
    ('a0920000-0000-0000-0000-0000000000d1'::uuid, 'a0920000-0000-0000-0000-0000000000b1'::uuid, 'member'),
    ('a0920000-0000-0000-0000-0000000000d2'::uuid, 'a0920000-0000-0000-0000-0000000000a1'::uuid, 'admin')
  ) AS v(g, u, r)
 WHERE NOT EXISTS (SELECT 1 FROM public.group_members gm WHERE gm.group_id = v.g AND gm.user_id = v.u);

-- Um membro sem conta "antigo", de antes da 092, na viagem: sem responsavel.
-- (Como dono da tabela: o trigger da 092 so preenche pela sessao do app.)
INSERT INTO public.group_members (id, group_id, user_id, display_name, role, status)
VALUES ('a0920000-0000-0000-0000-0000000000e9', 'a0920000-0000-0000-0000-0000000000d2',
        NULL, 'Joao', 'member', 'active');

-- =====================================================
-- (1) a Lais entra na casa que fecha
-- =====================================================
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0920000-0000-0000-0000-0000000000a1';

INSERT INTO public.group_members (id, group_id, user_id, display_name, role, status)
VALUES ('a0920000-0000-0000-0000-0000000000e1', 'a0920000-0000-0000-0000-0000000000d1',
        NULL, 'Lais', 'member', 'active');

SELECT pg_temp.expect_text('a Lais sem conta entra na casa que fecha, com o Helio de responsavel',
  (SELECT responsavel_user_id::text FROM public.group_members
    WHERE id = 'a0920000-0000-0000-0000-0000000000e1'),
  'a0920000-0000-0000-0000-0000000000a1');

SELECT pg_temp.expect_text('e ela e a pessoa Lais da lista do Helio',
  (SELECT p.nome || '|' || p.owner_id FROM public.group_members gm
     JOIN public.pessoas p ON p.id = gm.pessoa_id
    WHERE gm.id = 'a0920000-0000-0000-0000-0000000000e1'),
  'Lais|a0920000-0000-0000-0000-0000000000a1');

-- A mesma pessoa, se o Helio ja tinha a "Lais": nada de duas Lais.
INSERT INTO public.group_members (id, group_id, user_id, display_name, role, status)
VALUES ('a0920000-0000-0000-0000-0000000000e2', 'a0920000-0000-0000-0000-0000000000d2',
        NULL, 'lais', 'member', 'active');
SELECT pg_temp.expect_text('a Lais da viagem e a mesma pessoa da Lais da casa',
  (SELECT count(DISTINCT pessoa_id)::text FROM public.group_members
    WHERE id IN ('a0920000-0000-0000-0000-0000000000e1', 'a0920000-0000-0000-0000-0000000000e2')),
  '1');
SELECT pg_temp.expect_text('o Helio tem uma Lais so na lista',
  (SELECT count(*)::text FROM public.pessoas
    WHERE owner_id = 'a0920000-0000-0000-0000-0000000000a1' AND lower(nome) = 'lais'), '1');

SELECT pg_temp.expect_erro_com('o responsavel e quem adiciona, nao outra pessoa',
  $sql$INSERT INTO public.group_members (group_id, user_id, display_name, role, status, responsavel_user_id)
       VALUES ('a0920000-0000-0000-0000-0000000000d1', NULL, 'Pedro', 'member', 'active',
               'a0920000-0000-0000-0000-0000000000b1')$sql$, '42501');

-- =====================================================
-- (2) e (3) a trava do responsavel
-- =====================================================
SELECT pg_temp.expect_erro_com('o responsavel nao muda depois',
  $sql$UPDATE public.group_members SET responsavel_user_id = 'a0920000-0000-0000-0000-0000000000b1'
        WHERE id = 'a0920000-0000-0000-0000-0000000000e1'$sql$, '42501');
SELECT pg_temp.expect_erro_com('a pessoa nao muda depois',
  $sql$UPDATE public.group_members SET pessoa_id = NULL
        WHERE id = 'a0920000-0000-0000-0000-0000000000e1'$sql$, '42501');
RESET ROLE;

SELECT pg_temp.expect_text('quem tem conta nao tem responsavel nem pessoa',
  (SELECT count(*)::text FROM public.group_members
    WHERE group_id = 'a0920000-0000-0000-0000-0000000000d1' AND user_id IS NOT NULL
      AND (responsavel_user_id IS NOT NULL OR pessoa_id IS NOT NULL)), '0');

-- =====================================================
-- (4) o membro antigo sem responsavel
-- =====================================================
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0920000-0000-0000-0000-0000000000a1';
SELECT pg_temp.expect_erro_com('membro sem conta sem responsavel ainda trava o dia de fechamento',
  $sql$UPDATE public.expense_groups SET closing_day = 9
        WHERE id = 'a0920000-0000-0000-0000-0000000000d2'$sql$, 'PDG77');
RESET ROLE;

-- O backfill da SECAO 5, de novo (a 092 e re-executavel): o Joao ganha o
-- criador da viagem como responsavel. Fora da sessao do app, como a colagem.
SET LOCAL request.jwt.claim.sub = '';
WITH alvo AS (
  SELECT gm.id, g.created_by AS responsavel, gm.display_name
    FROM public.group_members gm JOIN public.expense_groups g ON g.id = gm.group_id
   WHERE gm.user_id IS NULL AND gm.responsavel_user_id IS NULL
)
UPDATE public.group_members gm
   SET responsavel_user_id = alvo.responsavel,
       pessoa_id = public.pessoa_do_responsavel(alvo.responsavel, alvo.display_name)
  FROM alvo WHERE gm.id = alvo.id;

SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claim.sub = 'a0920000-0000-0000-0000-0000000000a1';
UPDATE public.expense_groups SET closing_day = 9
 WHERE id = 'a0920000-0000-0000-0000-0000000000d2';
SELECT pg_temp.expect_text('com responsavel, a viagem pode passar a fechar',
  (SELECT closing_day::text FROM public.expense_groups
    WHERE id = 'a0920000-0000-0000-0000-0000000000d2'), '9');
RESET ROLE;

-- =====================================================
-- (5) a parte que o fechamento grava (o cron, fora da sessao do app)
-- =====================================================
SET LOCAL request.jwt.claim.sub = '';
INSERT INTO public.group_closings (id, group_id, period_start, period_end, total, members)
VALUES ('a0920000-0000-0000-0000-0000000000c1', 'a0920000-0000-0000-0000-0000000000d1',
        DATE '2026-11-10', DATE '2026-12-09', 2000, '[]'::jsonb);

INSERT INTO public.pessoa_lancamentos
  (owner_id, pessoa_id, tipo, competencia, data, descricao, valor, group_closing_id)
SELECT 'a0920000-0000-0000-0000-0000000000a1', gm.pessoa_id, 'eu_paguei', DATE '2026-12-01',
       DATE '2026-12-09', 'Parte em Casa (10/11 a 09/12)', 600,
       'a0920000-0000-0000-0000-0000000000c1'
  FROM public.group_members gm WHERE gm.id = 'a0920000-0000-0000-0000-0000000000e1';

SELECT pg_temp.expect_text('a parte da Lais no fechamento vira A receber de Lais',
  (SELECT st.transaction_type || ' ' || st.amount || ' ' || st.description
     FROM public.scheduled_transactions st
     JOIN public.group_members gm ON gm.pessoa_id = st.pessoa_id
    WHERE gm.id = 'a0920000-0000-0000-0000-0000000000e1'),
  'income 600.00 A receber de Lais — dezembro de 2026');

SELECT pg_temp.expect_erro_com('a mesma parte nao entra duas vezes no mesmo fechamento',
  $sql$INSERT INTO public.pessoa_lancamentos
         (owner_id, pessoa_id, tipo, competencia, data, descricao, valor, group_closing_id)
       SELECT 'a0920000-0000-0000-0000-0000000000a1', gm.pessoa_id, 'eu_paguei', DATE '2026-12-01',
              DATE '2026-12-09', 'x', 600, 'a0920000-0000-0000-0000-0000000000c1'
         FROM public.group_members gm WHERE gm.id = 'a0920000-0000-0000-0000-0000000000e1'$sql$,
  '23505');

ROLLBACK;
