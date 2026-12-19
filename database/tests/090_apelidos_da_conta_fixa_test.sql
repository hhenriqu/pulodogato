-- =====================================================
-- 090 -- OS APELIDOS DA CONTA FIXA
-- =====================================================
-- Prende:
--   * a coluna nova existe, NOT NULL, com default vazio (nenhuma conta fixa
--     antiga ganha apelido sozinha);
--   * gravar e ler a lista funciona;
--   * NULL e recusado (o app sempre manda a lista, nem que vazia).
-- Roda num BEGIN com ROLLBACK.
-- =====================================================
\set ON_ERROR_STOP on

BEGIN;

CREATE OR REPLACE FUNCTION pg_temp.expect(label TEXT, got NUMERIC, want NUMERIC)
RETURNS VOID LANGUAGE plpgsql AS $$
BEGIN
  IF got IS DISTINCT FROM want THEN
    RAISE EXCEPTION 'FALHA: % -> esperado %, obtido %', label, want, got;
  END IF;
  RAISE NOTICE 'ok: % (%)', label, got;
END $$;

INSERT INTO auth.users (id, email) VALUES
  ('d9000000-0000-0000-0000-0000000000a1', 'ana-090@teste.local');
INSERT INTO public.profiles (id, full_name, is_public) VALUES
  ('d9000000-0000-0000-0000-0000000000a1', 'Ana 090', FALSE);

INSERT INTO public.recurring_rules
  (id, user_id, category_id, description, amount, frequency)
VALUES ('e9000000-0000-0000-0000-0000000000a1',
        'd9000000-0000-0000-0000-0000000000a1',
        (SELECT id FROM public.transaction_categories WHERE is_expense = TRUE LIMIT 1),
        'Aluguel', 2000.00, 'monthly');

SELECT pg_temp.expect('default e a lista vazia',
  (SELECT cardinality(aliases)
     FROM public.recurring_rules WHERE id = 'e9000000-0000-0000-0000-0000000000a1'),
  0);

SELECT pg_temp.expect('coluna e NOT NULL',
  (SELECT CASE WHEN a.attnotnull THEN 1 ELSE 0 END
     FROM pg_attribute a
    WHERE a.attrelid = 'public.recurring_rules'::regclass
      AND a.attname = 'aliases'),
  1);

UPDATE public.recurring_rules
   SET aliases = ARRAY['Pix Tiago Donizete de Moraes']
 WHERE id = 'e9000000-0000-0000-0000-0000000000a1';

SELECT pg_temp.expect('o apelido foi gravado',
  (SELECT count(*) FROM public.recurring_rules
    WHERE id = 'e9000000-0000-0000-0000-0000000000a1'
      AND 'Pix Tiago Donizete de Moraes' = ANY (aliases)),
  1);

DO $$
BEGIN
  BEGIN
    UPDATE public.recurring_rules SET aliases = NULL
     WHERE id = 'e9000000-0000-0000-0000-0000000000a1';
    RAISE EXCEPTION 'FALHA: aliases aceitou NULL';
  EXCEPTION WHEN not_null_violation THEN
    RAISE NOTICE 'ok: aliases recusa NULL';
  END;
END $$;

ROLLBACK;
