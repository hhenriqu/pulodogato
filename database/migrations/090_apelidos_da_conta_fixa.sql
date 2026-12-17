-- ===========================================================================
-- 090 -- OS APELIDOS DA CONTA FIXA: O NOME COM QUE ELA CHEGA DO BANCO
-- ===========================================================================
-- O pedido (Helio, 17/12/2026): o extrato do Mercado Pago chamou o condominio
-- de "Associacao de Proprietarios", o IPTU de "Pref. Braganca Paulista" e o
-- aluguel de "Pix Tiago Donizete de Moraes". Como nenhum tinha o nome nem a
-- categoria da conta prevista, os tres foram lancados DE NOVO, e as contas
-- previstas de 10/12 continuaram em aberto: a mesma despesa no realizado e no
-- previsto.
--
-- A coluna guarda esses nomes na REGRA (`recurring_rules`), e nao na ocorrencia:
-- o nome com que o aluguel chega e o mesmo todo mes, como a marca de assinatura
-- da 084. A importacao do extrato, o formulario de lancamento e o conector do
-- Claude passam a reconhecer a conta prevista por eles
-- (`apelidoReconhece`, lib/vinculo-da-prevista.ts), e a fusao de um lancamento
-- com a conta prevista acrescenta o nome dele sozinha.
--
-- NOT NULL DEFAULT '{}': nenhuma regra existente ganha apelido sozinha.
-- Sem indice: a leitura e sempre "os apelidos DESTAS regras", pela chave.
--
-- IDEMPOTENTE: `ADD COLUMN IF NOT EXISTS`.
-- ===========================================================================

BEGIN;

ALTER TABLE public.recurring_rules
  ADD COLUMN IF NOT EXISTS aliases text[] NOT NULL DEFAULT '{}'::text[];

COMMENT ON COLUMN public.recurring_rules.aliases IS
  'Apelidos da conta fixa (090): nomes com que ela chega do banco ou do conector, ex. "Pix Tiago Donizete de Moraes" para o Aluguel. A importacao e o lancamento reconhecem a conta prevista por eles, em palavras inteiras do nome normalizado (lib/vinculo-da-prevista.ts).';

COMMIT;

-- Recarrega o cache de esquema do PostgREST para a coluna nova ser vista ja.
NOTIFY pgrst, 'reload schema';
