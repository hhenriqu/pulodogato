-- ===========================================================================
-- 092 -- A PESSOA SEM CONTA NO GRUPO, INCLUSIVE NA CASA QUE FECHA (RN026.7)
-- ===========================================================================
-- O pedido (Helio, 30/12/2026): "O mesmo deve se aplicar a grupos: eu posso
-- criar grupos, adicionar contas e fazer divisao entre pessoas que eu
-- cadastrar e nao tem Pulo do Gato, so pra saber o valor." O grupo Casa de
-- producao (Helio, Lais, Leticia) fecha todo mes, e a Lais nao usa o app.
--
-- O QUE IMPEDIA
-- -------------
-- A 077 recusa (PDG77) participante sem conta num grupo com dia de
-- fechamento, porque o fechamento gera uma conta a pagar ou a receber POR
-- USUARIO -- e quem nao tem conta nao tem onde recebe-la (RN025.5).
--
-- O CONSERTO: QUEM ADICIONOU RESPONDE PELA PESSOA NO FECHAMENTO
-- ------------------------------------------------------------
-- O participante sem conta ganha um RESPONSAVEL: quem tem conta e o adicionou
-- (`group_members.responsavel_user_id`), e uma PESSOA na lista dele
-- (`group_members.pessoa_id`, 091). No fechamento:
--
--   * a responsabilidade da Lais (o peso dela no rateio) entra na do Helio:
--     para o grupo, e o Helio quem paga a parte dela. As contas do fechamento
--     continuam sendo so de quem tem conta, e somam zero como sempre -- nada
--     muda em `registrar_fechamento_do_grupo` (067) nem no acerto (068);
--   * a parte da Lais vira, no razao do Helio com a Lais (091), um
--     "eu_paguei" do mes do fechamento: "Parte em Casa (10/11 a 09/12)". Ela
--     entra no resumo da Lais em Pessoas e na conta "A receber de Lais" do mes.
--
-- Exemplo: Casa com 50/30/20 entre Helio, Lais e Leticia, R$ 2.000 no periodo,
-- tudo pago pelo Helio. Sem conta, a Lais deve R$ 600. O fechamento ve dois
-- membros: Helio com peso 80 (responsabilidade 1.600, pagou 2.000, A receber
-- do grupo 400) e Leticia com 20 (Pagamento ao grupo 400). O Helio ganha "Lais
-- -- Parte em Casa" de R$ 600 em Pessoas. Somando: o Helio recebe 400 da
-- Leticia e 600 da Lais, e fica com os R$ 1.000 dele.
--
-- O QUE ESTA MIGRATION FAZ
-- ------------------------
--   SECAO 1  preflight
--   SECAO 2  as colunas novas (responsavel e pessoa do membro; o fechamento
--            de onde veio a linha do razao)
--   SECAO 3  o membro sem conta nasce com responsavel e pessoa
--   SECAO 4  as duas travas PDG77 passam a recusar so quem nao tem responsavel
--   SECAO 5  os membros sem conta que ja existem ganham responsavel e pessoa
--
-- A metade de app: `lerMembrosComPeso` e `fecharOGrupo` em
-- lib/services/fechamento-dos-grupos.ts, e a conta em lib/fechamento-por-periodo.ts
-- (`dobrarResponsaveis`).
--
-- O QUE CONTINUA DE FORA
-- ----------------------
-- A despesa paga por outra pessoa (lancada so no grupo, 077) continua recusada
-- no grupo que fecha: o fechamento so le despesa lancada numa conta. A pessoa
-- sem conta divide as despesas que quem tem conta lanca.
--
-- O PASSO HUMANO
-- --------------
-- Colar no SQL Editor do Supabase depois da 091. Re-executavel.
-- ===========================================================================

BEGIN;

-- ===========================================================================
-- SECAO 1: PREFLIGHT
-- ===========================================================================
DO $$
DECLARE
  v_faltando text := '';
BEGIN
  IF to_regclass('public.pessoas') IS NULL OR to_regclass('public.pessoa_lancamentos') IS NULL THEN
    v_faltando := v_faltando || E'\n  - tabelas public.pessoas e public.pessoa_lancamentos (vem da 091)';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = 'group_members'
       AND column_name = 'participa_da_divisao'
  ) THEN
    v_faltando := v_faltando || E'\n  - coluna group_members.participa_da_divisao (vem da 079)';
  END IF;
  IF to_regclass('public.group_closings') IS NULL THEN
    v_faltando := v_faltando || E'\n  - tabela public.group_closings (vem da 067)';
  END IF;

  IF v_faltando <> '' THEN
    RAISE EXCEPTION E'092 nao pode ser aplicado neste banco. Faltando:%\n\nRode 001 -> ... -> 091 antes.', v_faltando;
  END IF;
END $$;

-- ===========================================================================
-- SECAO 2: AS COLUNAS
-- ===========================================================================
ALTER TABLE public.group_members
  ADD COLUMN IF NOT EXISTS responsavel_user_id uuid,
  ADD COLUMN IF NOT EXISTS pessoa_id uuid;

ALTER TABLE public.pessoa_lancamentos
  ADD COLUMN IF NOT EXISTS group_closing_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'group_members_responsavel_user_id_fkey') THEN
    ALTER TABLE public.group_members
      ADD CONSTRAINT group_members_responsavel_user_id_fkey
      FOREIGN KEY (responsavel_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'group_members_pessoa_id_fkey') THEN
    ALTER TABLE public.group_members
      ADD CONSTRAINT group_members_pessoa_id_fkey
      FOREIGN KEY (pessoa_id) REFERENCES public.pessoas(id) ON DELETE SET NULL;
  END IF;
  -- So o membro sem conta tem responsavel e pessoa: quem tem conta responde
  -- por si.
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'group_members_responsavel_so_sem_conta') THEN
    ALTER TABLE public.group_members
      ADD CONSTRAINT group_members_responsavel_so_sem_conta
      CHECK (user_id IS NULL OR (responsavel_user_id IS NULL AND pessoa_id IS NULL));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conname = 'pessoa_lancamentos_group_closing_id_fkey') THEN
    ALTER TABLE public.pessoa_lancamentos
      ADD CONSTRAINT pessoa_lancamentos_group_closing_id_fkey
      FOREIGN KEY (group_closing_id) REFERENCES public.group_closings(id) ON DELETE CASCADE;
  END IF;
END $$;

COMMENT ON COLUMN public.group_members.responsavel_user_id IS
  'Quem responde pelo participante sem conta no fechamento do grupo (092, RN026.7): o peso dele entra no do responsavel, e a parte dele vira um eu_paguei no razao do responsavel com a pessoa (pessoa_id).';
COMMENT ON COLUMN public.group_members.pessoa_id IS
  'A pessoa, na lista do responsavel (091), que este participante sem conta e (092).';
COMMENT ON COLUMN public.pessoa_lancamentos.group_closing_id IS
  'O fechamento do grupo que gerou esta parte (092): a parte do participante sem conta, no razao de quem responde por ele.';

-- Uma parte por pessoa por fechamento: o cron que roda de novo nao duplica.
CREATE UNIQUE INDEX IF NOT EXISTS pessoa_lancamentos_fechamento_key
  ON public.pessoa_lancamentos (group_closing_id, pessoa_id)
  WHERE group_closing_id IS NOT NULL;

-- ===========================================================================
-- SECAO 3: O MEMBRO SEM CONTA NASCE COM RESPONSAVEL E PESSOA
-- ===========================================================================
-- `pessoa_do_responsavel(dono, nome)`: a pessoa com esse nome na lista do
-- dono, criada se nao existe. E a mesma Lais de Pessoas: o que ela deve no
-- grupo e o que ela deve por fora caem no mesmo resumo.
CREATE OR REPLACE FUNCTION public.pessoa_do_responsavel(p_owner uuid, p_nome text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id uuid;
  v_nome text := left(btrim(p_nome), 80);
BEGIN
  IF p_owner IS NULL OR v_nome IS NULL OR v_nome = '' THEN
    RETURN NULL;
  END IF;
  SELECT id INTO v_id FROM public.pessoas
   WHERE owner_id = p_owner AND lower(btrim(nome)) = lower(v_nome);
  IF v_id IS NULL THEN
    INSERT INTO public.pessoas (owner_id, nome) VALUES (p_owner, v_nome)
    ON CONFLICT DO NOTHING
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN
      SELECT id INTO v_id FROM public.pessoas
       WHERE owner_id = p_owner AND lower(btrim(nome)) = lower(v_nome);
    END IF;
  END IF;
  RETURN v_id;
END $$;

REVOKE ALL ON FUNCTION public.pessoa_do_responsavel(uuid, text) FROM PUBLIC, anon, authenticated;

-- No INSERT de um participante sem conta: o responsavel e quem adiciona (o
-- admin, pela RLS de group_members), e a pessoa e a dele com o mesmo nome.
-- Nome trigger com "a_" para rodar ANTES da trava PDG77 (os BEFORE rodam em
-- ordem alfabetica).
CREATE OR REPLACE FUNCTION public.group_members_a_responsavel_do_sem_conta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS NOT NULL THEN
    NEW.responsavel_user_id := NULL;
    NEW.pessoa_id := NULL;
    RETURN NEW;
  END IF;

  IF NEW.responsavel_user_id IS NULL THEN
    NEW.responsavel_user_id := auth.uid();
  ELSIF auth.uid() IS NOT NULL AND NEW.responsavel_user_id <> auth.uid() THEN
    RAISE EXCEPTION 'O responsavel pelo participante sem conta e quem o adiciona'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF NEW.pessoa_id IS NULL AND NEW.responsavel_user_id IS NOT NULL THEN
    NEW.pessoa_id := public.pessoa_do_responsavel(NEW.responsavel_user_id, NEW.display_name);
  ELSIF NEW.pessoa_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.pessoas p
     WHERE p.id = NEW.pessoa_id AND p.owner_id = NEW.responsavel_user_id
  ) THEN
    RAISE EXCEPTION 'A pessoa do participante sem conta e da lista de quem responde por ele'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_group_members_a_responsavel_do_sem_conta ON public.group_members;
CREATE TRIGGER trg_group_members_a_responsavel_do_sem_conta
  BEFORE INSERT ON public.group_members
  FOR EACH ROW EXECUTE FUNCTION public.group_members_a_responsavel_do_sem_conta();

REVOKE ALL ON FUNCTION public.group_members_a_responsavel_do_sem_conta() FROM PUBLIC, anon, authenticated;

-- Depois de nascer, responsavel e pessoa so mudam fora da sessao do app
-- (colagem, cron): trocar quem responde no meio de um periodo mudaria a conta
-- do fechamento de duas pessoas.
CREATE OR REPLACE FUNCTION public.group_members_trava_do_responsavel()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL
     AND (NEW.responsavel_user_id IS DISTINCT FROM OLD.responsavel_user_id
          OR NEW.pessoa_id IS DISTINCT FROM OLD.pessoa_id) THEN
    RAISE EXCEPTION 'Quem responde pelo participante sem conta nao muda depois que ele entra'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_group_members_trava_do_responsavel ON public.group_members;
CREATE TRIGGER trg_group_members_trava_do_responsavel
  BEFORE UPDATE OF responsavel_user_id, pessoa_id ON public.group_members
  FOR EACH ROW EXECUTE FUNCTION public.group_members_trava_do_responsavel();

REVOKE ALL ON FUNCTION public.group_members_trava_do_responsavel() FROM PUBLIC, anon, authenticated;

-- ===========================================================================
-- SECAO 4: AS TRAVAS PDG77, SO PARA QUEM NAO TEM RESPONSAVEL
-- ===========================================================================
CREATE OR REPLACE FUNCTION public.group_members_sem_conta_fora_do_fechamento()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.user_id IS NULL AND NEW.status = 'active'
     AND NEW.participa_da_divisao      -- 079: o dependente pode
     AND NEW.responsavel_user_id IS NULL  -- 092: com responsavel, pode
     AND EXISTS (
       SELECT 1 FROM public.expense_groups g
        WHERE g.id = NEW.group_id AND g.closing_day IS NOT NULL
     ) THEN
    RAISE EXCEPTION 'Este grupo fecha num dia do mes, e o fechamento gera uma conta para cada pessoa com conta no app. Quem nao tem conta precisa de alguem do grupo que responda por ele: adicione a pessoa pela tela do grupo, logado.'
      USING ERRCODE = 'PDG77';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.expense_groups_fechamento_sem_membro_sem_conta()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.closing_day IS NOT NULL AND OLD.closing_day IS NULL THEN
    IF EXISTS (
         SELECT 1 FROM public.group_members gm
          WHERE gm.group_id = NEW.id AND gm.user_id IS NULL AND gm.status = 'active'
            AND gm.participa_da_divisao
            AND gm.responsavel_user_id IS NULL  -- 092
       ) THEN
      RAISE EXCEPTION 'Este grupo tem participante sem conta no app sem ninguem que responda por ele, e o fechamento do mes gera uma conta para cada pessoa com conta. Remova e adicione de novo o participante antes de ligar o dia de fechamento.'
        USING ERRCODE = 'PDG77';
    END IF;
    IF EXISTS (
         SELECT 1 FROM public.group_transactions gt
          WHERE gt.group_id = NEW.id AND gt.transaction_id IS NULL
       ) THEN
      RAISE EXCEPTION 'Este grupo tem despesa paga por outra pessoa (lancada so no grupo), e o fechamento do mes so le despesa lancada numa conta. Acerte e apague essas despesas antes de ligar o dia de fechamento.'
        USING ERRCODE = 'PDG77';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.group_members_sem_conta_fora_do_fechamento() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.expense_groups_fechamento_sem_membro_sem_conta() FROM PUBLIC;

-- ===========================================================================
-- SECAO 5: OS PARTICIPANTES SEM CONTA QUE JA EXISTEM
-- ===========================================================================
-- Quem ja esta num grupo sem responsavel ganha como responsavel quem criou o
-- grupo, se ele ainda e membro ativo com conta; senao, o admin ativo mais
-- antigo. A pessoa e a dele com o mesmo nome. Fora da sessao do app (a trava
-- da SECAO 3 deixa passar).
WITH alvo AS (
  SELECT gm.id,
         COALESCE(
           (SELECT g.created_by FROM public.expense_groups g
             WHERE g.id = gm.group_id
               AND EXISTS (SELECT 1 FROM public.group_members c
                            WHERE c.group_id = g.id AND c.user_id = g.created_by
                              AND c.status = 'active')),
           (SELECT a.user_id FROM public.group_members a
             WHERE a.group_id = gm.group_id AND a.user_id IS NOT NULL
               AND a.status = 'active' AND a.role = 'admin'
             ORDER BY a.joined_at NULLS LAST, a.user_id LIMIT 1)
         ) AS responsavel,
         gm.display_name
    FROM public.group_members gm
   WHERE gm.user_id IS NULL
     AND gm.responsavel_user_id IS NULL
)
UPDATE public.group_members gm
   SET responsavel_user_id = alvo.responsavel,
       pessoa_id = public.pessoa_do_responsavel(alvo.responsavel, alvo.display_name)
  FROM alvo
 WHERE gm.id = alvo.id
   AND alvo.responsavel IS NOT NULL;

COMMIT;
