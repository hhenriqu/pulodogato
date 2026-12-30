-- ===========================================================================
-- 091 -- PESSOAS: DIVIDIR COM QUEM NAO USA O APP, E A CONTA DO MES (RN026)
-- ===========================================================================
-- O pedido (Helio, 30/12/2026): "Quero poder lancar uma conta, dividir ela por
-- pessoa e ter um resumo de quanto a pessoa me deve naquele mes. Posso atrelar
-- ou nao a ela: as vezes ela nao tem Pulo do Gato, mas preciso ter essa nocao
-- de valores." Hoje sao tres: Helio, Lais e Leticia, e a Lais nao usa o app.
--
-- O QUE FALTAVA
-- -------------
-- Os tres jeitos de dividir que o app tem pedem que a outra pessoa tenha conta
-- e aja: a divisao com pessoa (070/075) so aceita conexao ACEITA; o pagamento
-- para a familia (081) so quem esta ativo num grupo comigo; e a casa que fecha
-- todo mes recusa participante sem conta (RN025.5). Quem divide com alguem
-- fora do app fica sem numero nenhum.
--
-- O MODELO
-- --------
--   * `pessoas`: a MINHA lista. Uma pessoa e um nome (ate 80 letras) e e so
--     minha. O vinculo com uma conta do app (`usuario_id`) e opcional, so com
--     quem ja e conexao aceita ou divide um grupo ativo comigo, e pode ser
--     feito depois. Vinculada, ela le o que eu registrei com ela (SECAO 8).
--   * `pessoa_lancamentos`: o razao entre mim e a pessoa. Quatro tipos:
--         eu_paguei   paguei por ela: ela me deve        (+)
--         ela_pagou   ela pagou por mim: eu devo a ela   (-)
--         recebi      ela me pagou                       (-)
--         paguei      eu paguei a ela                    (+)
--     O saldo do mes (o que ela me deve) e a soma com esses sinais. A parte de
--     uma despesa minha (`eu_paguei` com `transaction_id` e `percentual`) segue
--     o lancamento: valor, data e mes vem dele (SECAO 5), e apagar o lancamento
--     apaga a parte (CASCADE).
--   * A CONTA DO MES (decisao do Helio, 30/12/2026: "uma conta por mes por
--     pessoa"): `scheduled_transactions` ganha `pessoa_id` e
--     `competencia_da_pessoa`, e cada par pessoa x mes com saldo tem UMA conta
--     prevista: "A receber de Lais -- dezembro de 2026" (receita) quando ela me
--     deve, "Pagamento a Lais -- dezembro de 2026" (despesa) quando eu devo.
--     O valor e o saldo do mes, refeito a cada mudanca no razao (SECAO 6).
--     Saldo zero: a conta sai.
--
-- POR QUE O RESULTADO DO MES FECHA
-- --------------------------------
-- A mesma regra da RN020.2: quem paga conta a despesa inteira. O Helio paga o
-- aluguel de R$ 2.000 e a parte da Lais e R$ 800: ele tem -2.000 realizado e
-- +800 previsto ("A receber de Lais"). Quando a Lais paga, "Lais me pagou
-- R$ 800" lanca a receita na conta do Helio (+800 realizado) e vira `recebi`
-- no razao; o saldo do mes vai a zero e a conta prevista sai. Nada conta duas
-- vezes: o previsto e sempre o que AINDA esta em aberto.
--
-- A conta do mes NAO e paga pela baixa comum: a baixa marcaria a linha como
-- paga e a proxima despesa do mes criaria outra. O "Receber" da agenda, para
-- ela, lanca o acerto no razao (app/api/scheduled-transactions/[id]/pay), e a
-- conta some ou diminui sozinha. A trava da SECAO 7 garante que ninguem a muda
-- pelo caminho comum.
--
-- O QUE FICA PARA A PROXIMA ENTREGA
-- ---------------------------------
--   * a pessoa sem conta dentro de grupo, inclusive na casa que fecha (tirar a
--     RN025.5) e o resumo da pessoa somando a parte dela nos grupos;
--   * dividir a despesa FIXA e a PREVISTA com pessoas (aqui so o lancamento);
--   * a tela do lado de quem esta vinculado, e as conexoes que ja dividem
--     virando pessoas vinculadas.
--
-- O PASSO HUMANO
-- --------------
-- Colar no SQL Editor do Supabase depois do merge, depois da 090. Re-executavel.
-- ===========================================================================

BEGIN;

-- ===========================================================================
-- SECAO 1: PREFLIGHT
-- ===========================================================================
DO $$
DECLARE
  v_faltando text := '';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.transaction_categories
                  WHERE id = '6c2e165e-a0ef-4a1a-90fb-c607b4e872e0') THEN
    v_faltando := v_faltando || E'\n  - categoria reservada "Recebimento de pessoa" (vem da 070)';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.transaction_categories
                  WHERE id = '546f8740-14f1-42bd-a202-870f0f444874') THEN
    v_faltando := v_faltando || E'\n  - categoria reservada "Pagamento a pessoa" (vem da 070)';
  END IF;
  IF to_regprocedure('public.compartilha_grupo_ativo(uuid)') IS NULL THEN
    v_faltando := v_faltando || E'\n  - funcao public.compartilha_grupo_ativo(uuid) (vem da 032)';
  END IF;
  IF to_regclass('public.user_connections') IS NULL THEN
    v_faltando := v_faltando || E'\n  - tabela public.user_connections (vem da 010)';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'scheduled_transactions'
       AND column_name = 'transaction_type'
  ) THEN
    v_faltando := v_faltando || E'\n  - coluna scheduled_transactions.transaction_type (vem da 027)';
  END IF;

  IF v_faltando <> '' THEN
    RAISE EXCEPTION E'091 nao pode ser aplicado neste banco. Faltando:%\n\nRode 001 -> ... -> 090 antes.', v_faltando;
  END IF;
END $$;

-- ===========================================================================
-- SECAO 2: AS PESSOAS
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.pessoas (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  nome text NOT NULL,
  -- O vinculo opcional com uma conta do app (SECAO 3 diz com quem).
  usuario_id uuid,
  ativa boolean NOT NULL DEFAULT TRUE,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT pessoas_pkey PRIMARY KEY (id),
  CONSTRAINT pessoas_owner_id_fkey FOREIGN KEY (owner_id)
    REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT pessoas_usuario_id_fkey FOREIGN KEY (usuario_id)
    REFERENCES auth.users(id) ON DELETE SET NULL,
  CONSTRAINT pessoas_nome_check CHECK (char_length(btrim(nome)) BETWEEN 1 AND 80),
  CONSTRAINT pessoas_nao_sou_eu CHECK (usuario_id IS NULL OR usuario_id <> owner_id)
);

COMMENT ON TABLE public.pessoas IS
  'As pessoas com quem eu divido contas (091, RN026). So um nome; o vinculo com uma conta do app (usuario_id) e opcional. Cada pessoa e de um dono so.';

-- O mesmo nome duas vezes na minha lista seria a mesma Lais com dois saldos.
CREATE UNIQUE INDEX IF NOT EXISTS pessoas_owner_nome_key
  ON public.pessoas (owner_id, lower(btrim(nome)));

-- A mesma conta do app vinculada a duas pessoas minhas, idem.
CREATE UNIQUE INDEX IF NOT EXISTS pessoas_owner_usuario_key
  ON public.pessoas (owner_id, usuario_id)
  WHERE usuario_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS pessoas_usuario_idx
  ON public.pessoas (usuario_id)
  WHERE usuario_id IS NOT NULL;

-- ===========================================================================
-- SECAO 3: QUEM PODE SER VINCULADO
-- ===========================================================================
-- So quem ja e conexao aceita ou divide um grupo ativo comigo: vincular abre
-- para a outra pessoa a leitura do que eu registrei com ela (SECAO 8), e um id
-- qualquer nao pode receber isso. O dono nao muda.
CREATE OR REPLACE FUNCTION public.pessoas_guarda()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.nome := btrim(NEW.nome);
  NEW.updated_at := now();

  IF TG_OP = 'UPDATE' AND NEW.owner_id IS DISTINCT FROM OLD.owner_id THEN
    RAISE EXCEPTION 'A pessoa nao muda de dono' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF auth.uid() IS NOT NULL
     AND NEW.usuario_id IS NOT NULL
     AND (TG_OP = 'INSERT' OR NEW.usuario_id IS DISTINCT FROM OLD.usuario_id)
     AND NOT (
       public.compartilha_grupo_ativo(NEW.usuario_id)
       OR EXISTS (
         SELECT 1 FROM public.user_connections c
          WHERE c.status = 'accepted'
            AND ((c.requester_id = NEW.owner_id AND c.requested_id = NEW.usuario_id)
              OR (c.requested_id = NEW.owner_id AND c.requester_id = NEW.usuario_id))
       )
     )
  THEN
    RAISE EXCEPTION 'So da para vincular quem ja e sua conexao ou divide um grupo com voce'
      USING ERRCODE = 'PDG91';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS pessoas_guarda ON public.pessoas;
CREATE TRIGGER pessoas_guarda
  BEFORE INSERT OR UPDATE ON public.pessoas
  FOR EACH ROW EXECUTE FUNCTION public.pessoas_guarda();

REVOKE ALL ON FUNCTION public.pessoas_guarda() FROM PUBLIC, anon, authenticated;

-- ===========================================================================
-- SECAO 4: O RAZAO ENTRE MIM E A PESSOA
-- ===========================================================================
CREATE TABLE IF NOT EXISTS public.pessoa_lancamentos (
  id uuid DEFAULT gen_random_uuid() NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid(),
  pessoa_id uuid NOT NULL,
  tipo text NOT NULL,
  -- O mes em que conta: dia 1. Da parte de uma despesa, e o mes dela.
  competencia date NOT NULL,
  data date NOT NULL DEFAULT CURRENT_DATE,
  descricao text,
  valor numeric(15,2) NOT NULL,
  -- So da parte de uma despesa: a porcentagem que e da pessoa.
  percentual numeric(5,2),
  -- A despesa dividida (eu_paguei) ou o dinheiro do acerto (recebi, paguei).
  transaction_id uuid,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT pessoa_lancamentos_pkey PRIMARY KEY (id),
  CONSTRAINT pessoa_lancamentos_owner_id_fkey FOREIGN KEY (owner_id)
    REFERENCES auth.users(id) ON DELETE CASCADE,
  CONSTRAINT pessoa_lancamentos_pessoa_id_fkey FOREIGN KEY (pessoa_id)
    REFERENCES public.pessoas(id) ON DELETE CASCADE,
  CONSTRAINT pessoa_lancamentos_transaction_id_fkey FOREIGN KEY (transaction_id)
    REFERENCES public.financial_transactions(id) ON DELETE CASCADE,
  CONSTRAINT pessoa_lancamentos_tipo_check
    CHECK (tipo IN ('eu_paguei', 'ela_pagou', 'recebi', 'paguei')),
  CONSTRAINT pessoa_lancamentos_valor_check CHECK (valor > 0),
  CONSTRAINT pessoa_lancamentos_competencia_check
    CHECK (competencia = date_trunc('month', competencia)::date),
  CONSTRAINT pessoa_lancamentos_percentual_check
    CHECK (percentual IS NULL OR (percentual > 0 AND percentual <= 100)),
  -- A porcentagem so existe na parte de uma despesa minha.
  CONSTRAINT pessoa_lancamentos_percentual_da_despesa
    CHECK (percentual IS NULL OR (tipo = 'eu_paguei' AND transaction_id IS NOT NULL)),
  -- "Ela pagou por mim" nao saiu da minha conta: nao tem lancamento meu.
  CONSTRAINT pessoa_lancamentos_ela_pagou_sem_lancamento
    CHECK (tipo <> 'ela_pagou' OR transaction_id IS NULL)
);

COMMENT ON TABLE public.pessoa_lancamentos IS
  'O razao entre o dono e uma pessoa (091, RN026): eu_paguei (+), paguei (+), ela_pagou (-), recebi (-). A soma do mes e o que a pessoa deve ao dono, e vira a conta prevista do mes (scheduled_transactions.pessoa_id).';

-- Uma parte por pessoa por despesa.
CREATE UNIQUE INDEX IF NOT EXISTS pessoa_lancamentos_parte_key
  ON public.pessoa_lancamentos (transaction_id, pessoa_id)
  WHERE tipo = 'eu_paguei' AND transaction_id IS NOT NULL;

-- Um lancamento de acerto acerta uma vez.
CREATE UNIQUE INDEX IF NOT EXISTS pessoa_lancamentos_acerto_key
  ON public.pessoa_lancamentos (transaction_id)
  WHERE tipo IN ('recebi', 'paguei') AND transaction_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS pessoa_lancamentos_pessoa_mes_idx
  ON public.pessoa_lancamentos (pessoa_id, competencia);

CREATE INDEX IF NOT EXISTS pessoa_lancamentos_transaction_idx
  ON public.pessoa_lancamentos (transaction_id)
  WHERE transaction_id IS NOT NULL;

-- ===========================================================================
-- SECAO 5: A LINHA DO RAZAO SEGUE O LANCAMENTO
-- ===========================================================================
-- Antes de gravar:
--   * a pessoa e do mesmo dono;
--   * o lancamento, quando ha, e do dono, e da direcao certa: despesa sem
--     grupo na parte (com grupo, quem divide e o grupo -- a mesma RN020.4),
--     receita no `recebi`, despesa no `paguei`;
--   * a parte de uma despesa tira dela o valor (|amount| x cotacao x
--     percentual, ao centavo, como a 070), a data e o mes; o acerto tira o
--     valor e a data, e o mes fica o escolhido.
CREATE OR REPLACE FUNCTION public.pessoa_lancamentos_guarda()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  t public.financial_transactions%ROWTYPE;
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.owner_id IS DISTINCT FROM OLD.owner_id
                           OR NEW.pessoa_id IS DISTINCT FROM OLD.pessoa_id) THEN
    RAISE EXCEPTION 'O lancamento da pessoa nao muda de dono nem de pessoa: apague e lance de novo'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.pessoas p
                  WHERE p.id = NEW.pessoa_id AND p.owner_id = NEW.owner_id) THEN
    RAISE EXCEPTION 'Esta pessoa nao e da sua lista' USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.transaction_id IS NOT NULL THEN
    SELECT * INTO t FROM public.financial_transactions WHERE id = NEW.transaction_id;
    IF NOT FOUND OR t.user_id <> NEW.owner_id THEN
      RAISE EXCEPTION 'O lancamento nao e seu' USING ERRCODE = 'insufficient_privilege';
    END IF;

    IF NEW.tipo = 'eu_paguei' THEN
      IF t.transaction_type <> 'expense' OR t.group_id IS NOT NULL THEN
        RAISE EXCEPTION 'So se divide com pessoa uma despesa sem grupo: com grupo, quem divide e o grupo'
          USING ERRCODE = 'PDG91';
      END IF;
      IF NEW.percentual IS NOT NULL THEN
        NEW.valor := round(abs(t.amount) * COALESCE(t.exchange_rate, 1) * NEW.percentual / 100, 2);
      END IF;
      NEW.data := t.transaction_date;
      NEW.competencia := date_trunc('month', t.transaction_date)::date;
      NEW.descricao := COALESCE(NULLIF(btrim(NEW.descricao), ''), t.description);
    ELSE
      IF (NEW.tipo = 'recebi' AND t.transaction_type <> 'income')
         OR (NEW.tipo = 'paguei' AND t.transaction_type <> 'expense') THEN
        RAISE EXCEPTION 'O dinheiro do acerto esta na direcao errada: recebi e receita, paguei e despesa'
          USING ERRCODE = 'PDG91';
      END IF;
      NEW.valor := round(abs(t.amount) * COALESCE(t.exchange_rate, 1), 2);
      NEW.data := t.transaction_date;
    END IF;
  END IF;

  IF NEW.valor IS NULL OR NEW.valor <= 0 THEN
    RAISE EXCEPTION 'O valor tem que ser maior que zero' USING ERRCODE = 'PDG91';
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS pessoa_lancamentos_guarda ON public.pessoa_lancamentos;
CREATE TRIGGER pessoa_lancamentos_guarda
  BEFORE INSERT OR UPDATE ON public.pessoa_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.pessoa_lancamentos_guarda();

REVOKE ALL ON FUNCTION public.pessoa_lancamentos_guarda() FROM PUBLIC, anon, authenticated;

-- O lancamento muda: a parte e o acerto acompanham. O que deixou de valer (a
-- despesa que ganhou grupo, que virou receita) sai; o resto e regravado, e a
-- guarda acima refaz valor, data e mes.
CREATE OR REPLACE FUNCTION public.financial_transactions_refaz_pessoas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF (NEW.amount, NEW.exchange_rate, NEW.transaction_date, NEW.transaction_type, NEW.group_id, NEW.description)
     IS NOT DISTINCT FROM
     (OLD.amount, OLD.exchange_rate, OLD.transaction_date, OLD.transaction_type, OLD.group_id, OLD.description)
  THEN
    RETURN NEW;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.pessoa_lancamentos WHERE transaction_id = NEW.id) THEN
    RETURN NEW;
  END IF;

  DELETE FROM public.pessoa_lancamentos pl
   WHERE pl.transaction_id = NEW.id
     AND (
       (pl.tipo = 'eu_paguei' AND (NEW.transaction_type <> 'expense' OR NEW.group_id IS NOT NULL))
       OR (pl.tipo = 'recebi' AND NEW.transaction_type <> 'income')
       OR (pl.tipo = 'paguei' AND NEW.transaction_type <> 'expense')
     );

  -- A descricao da parte acompanha a da despesa quando era a mesma.
  UPDATE public.pessoa_lancamentos pl
     SET descricao = CASE WHEN pl.descricao IS NOT DISTINCT FROM OLD.description
                          THEN NEW.description ELSE pl.descricao END
   WHERE pl.transaction_id = NEW.id;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS financial_transactions_refaz_pessoas ON public.financial_transactions;
CREATE TRIGGER financial_transactions_refaz_pessoas
  AFTER UPDATE ON public.financial_transactions
  FOR EACH ROW EXECUTE FUNCTION public.financial_transactions_refaz_pessoas();

REVOKE ALL ON FUNCTION public.financial_transactions_refaz_pessoas() FROM PUBLIC, anon, authenticated;

-- ===========================================================================
-- SECAO 6: A CONTA DO MES
-- ===========================================================================
ALTER TABLE public.scheduled_transactions
  ADD COLUMN IF NOT EXISTS pessoa_id uuid,
  ADD COLUMN IF NOT EXISTS competencia_da_pessoa date;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'scheduled_transactions_pessoa_id_fkey') THEN
    ALTER TABLE public.scheduled_transactions
      ADD CONSTRAINT scheduled_transactions_pessoa_id_fkey
      FOREIGN KEY (pessoa_id) REFERENCES public.pessoas(id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'scheduled_transactions_pessoa_competencia_check') THEN
    ALTER TABLE public.scheduled_transactions
      ADD CONSTRAINT scheduled_transactions_pessoa_competencia_check
      CHECK ((pessoa_id IS NULL) = (competencia_da_pessoa IS NULL));
  END IF;
END $$;

COMMENT ON COLUMN public.scheduled_transactions.pessoa_id IS
  'A pessoa da conta do mes (091, RN026): "A receber de <pessoa>" ou "Pagamento a <pessoa>" pelo saldo do mes em pessoa_lancamentos. Refeita por refazer_conta_do_mes_da_pessoa; nao se paga pela baixa comum, se acerta (o Receber da agenda lanca o acerto).';

-- Uma conta por pessoa por mes.
CREATE UNIQUE INDEX IF NOT EXISTS scheduled_transactions_pessoa_mes_key
  ON public.scheduled_transactions (pessoa_id, competencia_da_pessoa)
  WHERE pessoa_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.refazer_conta_do_mes_da_pessoa(p_pessoa_id uuid, p_competencia date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  p public.pessoas%ROWTYPE;
  v_saldo numeric(15,2);
  v_mes text;
  v_tipo public.transaction_financial_type;
  v_descricao text;
  v_categoria uuid;
  v_vencimento date;
  v_conta_id uuid;
BEGIN
  SELECT * INTO p FROM public.pessoas WHERE id = p_pessoa_id;

  SELECT COALESCE(SUM(CASE pl.tipo WHEN 'eu_paguei' THEN pl.valor
                                   WHEN 'paguei'    THEN pl.valor
                                   ELSE -pl.valor END), 0)
    INTO v_saldo
    FROM public.pessoa_lancamentos pl
   WHERE pl.pessoa_id = p_pessoa_id AND pl.competencia = p_competencia;

  PERFORM set_config('pulodogato.conta_da_pessoa', 'on', true);

  IF p.id IS NULL OR v_saldo = 0 THEN
    DELETE FROM public.scheduled_transactions
     WHERE pessoa_id = p_pessoa_id AND competencia_da_pessoa = p_competencia;
    PERFORM set_config('pulodogato.conta_da_pessoa', '', true);
    RETURN;
  END IF;

  v_mes := (ARRAY['janeiro','fevereiro','março','abril','maio','junho','julho',
                  'agosto','setembro','outubro','novembro','dezembro'])[extract(month FROM p_competencia)::int]
           || ' de ' || extract(year FROM p_competencia)::int;
  v_vencimento := (p_competencia + interval '1 month' - interval '1 day')::date;

  IF v_saldo > 0 THEN
    v_tipo := 'income';
    v_categoria := '6c2e165e-a0ef-4a1a-90fb-c607b4e872e0';
    v_descricao := 'A receber de ' || p.nome || ' — ' || v_mes;
  ELSE
    v_tipo := 'expense';
    v_categoria := '546f8740-14f1-42bd-a202-870f0f444874';
    v_descricao := 'Pagamento a ' || p.nome || ' — ' || v_mes;
  END IF;

  UPDATE public.scheduled_transactions
     SET amount = abs(v_saldo),
         transaction_type = v_tipo,
         category_id = v_categoria,
         description = v_descricao,
         due_date = v_vencimento
   WHERE pessoa_id = p_pessoa_id AND competencia_da_pessoa = p_competencia;

  IF NOT FOUND THEN
    SELECT a.id INTO v_conta_id
      FROM public.financial_accounts a
     WHERE a.user_id = p.owner_id
       AND a.is_active IS NOT FALSE
       AND a.account_type IN ('checking', 'digital', 'savings', 'cash')
     ORDER BY CASE a.account_type WHEN 'checking' THEN 0 WHEN 'digital' THEN 1
                                  WHEN 'savings' THEN 2 ELSE 3 END,
              (a.include_in_total IS FALSE),
              a.created_at, a.id
     LIMIT 1;

    INSERT INTO public.scheduled_transactions
      (user_id, category_id, account_id, description, amount, due_date, status,
       transaction_type, currency, pessoa_id, competencia_da_pessoa)
    VALUES
      (p.owner_id, v_categoria, v_conta_id, v_descricao, abs(v_saldo), v_vencimento,
       'pending', v_tipo, 'BRL', p_pessoa_id, p_competencia);
  END IF;

  PERFORM set_config('pulodogato.conta_da_pessoa', '', true);
END $$;

COMMENT ON FUNCTION public.refazer_conta_do_mes_da_pessoa(uuid, date) IS
  'Deixa a conta prevista do mes da pessoa igual ao saldo do razao (091, RN026): A receber de <pessoa> quando ela deve, Pagamento a <pessoa> quando o dono deve, nenhuma quando zera. Vence no ultimo dia do mes. Chamada so pelos triggers.';

REVOKE ALL ON FUNCTION public.refazer_conta_do_mes_da_pessoa(uuid, date) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.pessoa_lancamentos_refaz_conta()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    PERFORM public.refazer_conta_do_mes_da_pessoa(OLD.pessoa_id, OLD.competencia);
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE')
     AND (TG_OP = 'INSERT' OR (NEW.pessoa_id, NEW.competencia) IS DISTINCT FROM (OLD.pessoa_id, OLD.competencia)) THEN
    PERFORM public.refazer_conta_do_mes_da_pessoa(NEW.pessoa_id, NEW.competencia);
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS pessoa_lancamentos_refaz_conta ON public.pessoa_lancamentos;
CREATE TRIGGER pessoa_lancamentos_refaz_conta
  AFTER INSERT OR UPDATE OR DELETE ON public.pessoa_lancamentos
  FOR EACH ROW EXECUTE FUNCTION public.pessoa_lancamentos_refaz_conta();

REVOKE ALL ON FUNCTION public.pessoa_lancamentos_refaz_conta() FROM PUBLIC, anon, authenticated;

-- O nome da pessoa muda: a descricao das contas em aberto acompanha.
CREATE OR REPLACE FUNCTION public.pessoas_refaz_contas()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_mes date;
BEGIN
  IF NEW.nome IS NOT DISTINCT FROM OLD.nome THEN
    RETURN NULL;
  END IF;
  FOR v_mes IN
    SELECT competencia_da_pessoa FROM public.scheduled_transactions WHERE pessoa_id = NEW.id
  LOOP
    PERFORM public.refazer_conta_do_mes_da_pessoa(NEW.id, v_mes);
  END LOOP;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS pessoas_refaz_contas ON public.pessoas;
CREATE TRIGGER pessoas_refaz_contas
  AFTER UPDATE ON public.pessoas
  FOR EACH ROW EXECUTE FUNCTION public.pessoas_refaz_contas();

REVOKE ALL ON FUNCTION public.pessoas_refaz_contas() FROM PUBLIC, anon, authenticated;

-- ===========================================================================
-- SECAO 7: A TRAVA DA CONTA DO MES
-- ===========================================================================
-- O molde da 070. Na sessao do app, a conta do mes nao nasce, nao muda e nao
-- se apaga pelo caminho comum: ela e o saldo do razao. Passam direto
-- `auth.uid() IS NULL` (cron, colagem), a escrita de
-- `refazer_conta_do_mes_da_pessoa` (pulodogato.conta_da_pessoa = on) e o
-- CASCADE de apagar a pessoa (a pessoa ja nao existe quando ele chega aqui).
-- So `account_id` (onde o dinheiro entra) fica livre.
CREATE OR REPLACE FUNCTION public.scheduled_transactions_trava_da_pessoa()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL
     OR current_setting('pulodogato.conta_da_pessoa', true) = 'on'
  THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.pessoa_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.pessoas WHERE id = OLD.pessoa_id) THEN
      RAISE EXCEPTION 'A conta do mes da pessoa e o saldo do que foi registrado com ela: mude os lancamentos em Pessoas'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.pessoa_id IS NOT NULL OR NEW.competencia_da_pessoa IS NOT NULL THEN
      RAISE EXCEPTION 'A conta do mes da pessoa so nasce do que foi registrado com ela'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF OLD.pessoa_id IS NULL THEN
    IF NEW.pessoa_id IS NOT NULL OR NEW.competencia_da_pessoa IS NOT NULL THEN
      RAISE EXCEPTION 'A conta do mes da pessoa so nasce do que foi registrado com ela'
        USING ERRCODE = 'insufficient_privilege';
    END IF;
    RETURN NEW;
  END IF;

  IF (to_jsonb(NEW) - 'account_id' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'account_id' - 'updated_at') THEN
    RAISE EXCEPTION 'A conta do mes da pessoa se acerta em Pessoas (ou pelo Receber da agenda), e muda pelos lancamentos dela'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS scheduled_transactions_trava_da_pessoa ON public.scheduled_transactions;
CREATE TRIGGER scheduled_transactions_trava_da_pessoa
  BEFORE INSERT OR UPDATE OR DELETE ON public.scheduled_transactions
  FOR EACH ROW EXECUTE FUNCTION public.scheduled_transactions_trava_da_pessoa();

REVOKE ALL ON FUNCTION public.scheduled_transactions_trava_da_pessoa() FROM PUBLIC, anon, authenticated;

-- ===========================================================================
-- SECAO 8: RLS E GRANTS
-- ===========================================================================
-- O dono faz tudo na lista e no razao dele. A pessoa VINCULADA le a linha dela
-- e o que o dono registrou com ela -- nunca escreve.
ALTER TABLE public.pessoas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pessoa_lancamentos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.pessoas FROM anon;
REVOKE ALL ON public.pessoa_lancamentos FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pessoas TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pessoa_lancamentos TO authenticated;
GRANT ALL ON public.pessoas TO service_role;
GRANT ALL ON public.pessoa_lancamentos TO service_role;

DROP POLICY IF EXISTS pessoas_select ON public.pessoas;
CREATE POLICY pessoas_select ON public.pessoas
  FOR SELECT TO authenticated
  USING (owner_id = auth.uid() OR usuario_id = auth.uid());

DROP POLICY IF EXISTS pessoas_insert ON public.pessoas;
CREATE POLICY pessoas_insert ON public.pessoas
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS pessoas_update ON public.pessoas;
CREATE POLICY pessoas_update ON public.pessoas
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS pessoas_delete ON public.pessoas;
CREATE POLICY pessoas_delete ON public.pessoas
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

DROP POLICY IF EXISTS pessoa_lancamentos_select ON public.pessoa_lancamentos;
CREATE POLICY pessoa_lancamentos_select ON public.pessoa_lancamentos
  FOR SELECT TO authenticated
  USING (
    owner_id = auth.uid()
    OR EXISTS (SELECT 1 FROM public.pessoas p
                WHERE p.id = pessoa_lancamentos.pessoa_id
                  AND p.usuario_id = auth.uid())
  );

DROP POLICY IF EXISTS pessoa_lancamentos_insert ON public.pessoa_lancamentos;
CREATE POLICY pessoa_lancamentos_insert ON public.pessoa_lancamentos
  FOR INSERT TO authenticated
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS pessoa_lancamentos_update ON public.pessoa_lancamentos;
CREATE POLICY pessoa_lancamentos_update ON public.pessoa_lancamentos
  FOR UPDATE TO authenticated
  USING (owner_id = auth.uid())
  WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS pessoa_lancamentos_delete ON public.pessoa_lancamentos;
CREATE POLICY pessoa_lancamentos_delete ON public.pessoa_lancamentos
  FOR DELETE TO authenticated
  USING (owner_id = auth.uid());

COMMIT;
