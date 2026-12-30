"use client";

// ---------------------------------------------------------------------------
// A CONTA DE GRUPO DE OUTRA PESSOA COMO *UMA* LINHA DA AGENDA -- HMO-411
// ---------------------------------------------------------------------------
// O porque desta linha ter desenho proprio -- e de cada um dos quatro botoes
// da `Linha` comum falhar CALADO nela -- esta no cabecalho de
// `lib/conta-de-grupo-na-agenda.ts`. O molde e
// `components/mybank/LinhaDaParcelaDoMyBank.tsx`, que existe pela mesma razao.
//
// O VALOR QUE ESTA LINHA MOSTRA E O DA CONTA INTEIRA, E NAO A MINHA PARTE
// ----------------------------------------------------------------------
// Ele chega ja formatado pela tela, pela mesma `moeda()` das outras linhas, e
// e o mesmo numero que «Total a pagar» soma -- a agenda nunca dividiu a linha
// pela parte de cada um (quem divide sao o cabecalho `/summary` e o painel).
// Trocar so o numero DESTA linha pela minha parte faria a lista e o cabecalho
// da MESMA tela discordarem, que e a familia `fontes-consistentes-que-discordam`
// e ja custou caro aqui (HMO-227). O selo e que diz de quem a conta e.
//
// O BOTAO NAO SOME DEPOIS DO TOQUE, VIRA ESTADO
// ---------------------------------------------
// Mesma decisao da linha do MyBank: um botao que desaparece deixa a pessoa sem
// saber se o toque pegou, e `reported` e justamente o intervalo em que nada
// mais depende dela. A frase diz o que falta e de quem -- e ao lado fica o
// «Desfazer», que existe porque o estado e reversivel ate o dono confirmar
// (a policy de DELETE da 055 nasceu para este botao).

import { useState, type ReactNode } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { dataOuMomentoNaTela } from "@/lib/data-na-tela";
import {
  estadoDaMinhaParte,
  FALTA_O_DONO_CONFIRMAR,
  ROTULO_DESFAZER,
  ROTULO_JA_AVISADO,
  ROTULO_NO_FECHAMENTO,
  ROTULO_PARA_AVISAR,
  type LinhaComDono,
} from "@/lib/conta-de-grupo-na-agenda";

/**
 * A linha da tabela de Contas Previstas (components/ds/DataTableShell): duas
 * linhas no celular, a grade de `--colunas` a partir de `xl`. Literal aqui, e
 * nao importada, porque a sonda deste componente roda sem os modulos do DS.
 */
export const LINHA_DA_TABELA =
  "group relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-divisoria px-4 py-3 transition-colors last:border-b-0 hover:bg-faixa/70 sm:px-6 xl:grid xl:min-h-[56px] xl:items-center xl:gap-x-4 xl:py-2 xl:[grid-template-columns:var(--colunas)]";

/** O que esta linha precisa da conta prevista para se desenhar. */
export interface ContaDeGrupoNaAgenda extends LinhaComDono {
  id: string;
  description: string;
  due_date: string;
  days_until_due?: number | null;
  my_effective_status?: string | null;
  /** O nome do grupo, quando o embed veio. */
  group?: { name?: string | null; closing_day?: number | null } | null;
}

export function LinhaDaContaDoGrupo({
  conta,
  valor,
  aoAvisar,
  online = true,
  icone,
  iconeDaOrigem,
  selecao,
  dataNaTabela,
}: {
  conta: ContaDeGrupoNaAgenda;
  /** O valor JA FORMATADO pela tela -- a mesma `moeda()` das outras linhas. */
  valor: string;
  /** Recarregar a agenda: o aviso muda `my_status` e com ele esta linha. */
  aoAvisar: () => void | Promise<void>;
  online?: boolean;
  /** O quadrado da categoria, desenhado pela tela (components/ds). */
  icone?: ReactNode;
  /** O icone da pilula de origem. */
  iconeDaOrigem?: ReactNode;
  /** A caixa de selecao da coluna ☐. */
  selecao?: ReactNode;
  /** A data ja formatada pela tela ("01 nov 2026"). */
  dataNaTabela?: string;
}) {
  const [agindo, setAgindo] = useState(false);

  // `my_effective_status` E NAO `effective_status`: aquele e o do DONO, e numa
  // conta que ele ja pagou ele vale `paid` -- a linha apareceria "em dia" para
  // quem ainda deve a parte dela, inclusive depois do vencimento.
  const vencida = conta.my_effective_status === "overdue";
  const dias = conta.days_until_due ?? 0;
  const estado = estadoDaMinhaParte(conta);
  // No grupo que fecha nao ha aviso por membro (fase 4): a rota recusaria.
  const doGrupoQueFecha =
    conta.group?.closing_day !== null && conta.group?.closing_day !== undefined;

  async function chamar(method: "POST" | "DELETE", caiuBem: string) {
    setAgindo(true);
    try {
      const resposta = await fetch(
        `/api/scheduled-transactions/${conta.id}/minha-baixa`,
        { method }
      );
      const dados = await resposta.json();

      if (!resposta.ok) {
        toast.error(dados.error ?? caiuBem);
        return;
      }

      toast.success(dados.message ?? caiuBem);
      await aoAvisar();
    } catch (e) {
      console.error("Erro no aviso da parte do grupo:", e);
      toast.error("Não foi possível registrar o aviso.");
    } finally {
      setAgindo(false);
    }
  }

  const nDias = Math.abs(dias);
  // A TARJA DO PRAZO, com o tom do atraso (rosa acima de 7 dias, ambar ate 7).
  // O "em atraso" fica no texto lido pelo leitor de tela e pela sonda; na
  // coluna ATRASO da tabela o numero sozinho ja diz.
  const tomDoPrazo = vencida
    ? nDias > 7
      ? "bg-atraso text-atraso-foreground"
      : "bg-aviso text-aviso-foreground"
    : dias === 0
      ? "bg-aviso text-aviso-foreground"
      : "bg-muted text-muted-foreground";
  const pontoDoPrazo = vencida
    ? nDias > 7
      ? "bg-atraso-foreground"
      : "bg-aviso-foreground"
    : dias === 0
      ? "bg-aviso-foreground"
      : "bg-muted-foreground";

  return (
    <div
      role="row"
      className={LINHA_DA_TABELA}
      // O ID NO DOM, e nao so na memoria do React: e por ele que a sonda de
      // navegador afirma que ESTA linha tem o botao unico e NAO tem os quatro
      // da agenda. Sem um marcador a assercao sairia do texto, e "o botao de
      // pagar sumiu" passa verde numa conta vazia.
      data-conta-de-grupo={conta.id}
    >
      <div className="hidden xl:flex">{selecao}</div>

      <div className="order-1 flex min-w-0 flex-1 items-center gap-3 xl:order-none">
        {icone}
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{conta.description}</p>
          <p className="truncate text-xs text-muted-foreground xl:hidden">
            {dataNaTabela ?? dataOuMomentoNaTela(conta.due_date)}
          </p>
        </div>
      </div>

      <div className="hidden text-sm text-foreground/80 tabular-nums xl:block">
        {dataNaTabela ?? dataOuMomentoNaTela(conta.due_date)}
      </div>

      {/* O SELO, agora a coluna ORIGEM. Sem ele esta linha e INDISTINGUIVEL
          de uma conta de luz: mesmo formato, mesmo vencimento, mesmo valor --
          e as duas se pagam de formas diferentes. */}
      <div className="order-5 min-w-0 xl:order-none">
        <Badge
          variant="outline"
          data-selo-do-grupo
          className="max-w-full gap-1 truncate rounded-full font-medium text-muted-foreground"
        >
          {iconeDaOrigem}
          {conta.group?.name ?? "Conta do grupo"}
        </Badge>
      </div>

      <div className="order-4 max-xl:ml-11 xl:order-none">
        <span
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium tabular-nums ${tomDoPrazo}`}
        >
          <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${pontoDoPrazo}`} />
          {vencida ? (
            <>
              {nDias} {nDias === 1 ? "dia" : "dias"}
              <span className="sr-only"> em atraso</span>
            </>
          ) : dias === 0 ? (
            "vence hoje"
          ) : (
            `em ${dias} dia(s)`
          )}
        </span>
      </div>

      <p className="order-2 shrink-0 text-right text-sm font-semibold text-foreground tabular-nums xl:order-none">
        {valor}
      </p>

      <div aria-hidden="true" className="order-3 h-0 basis-full xl:hidden" />

      <div className="order-6 ml-auto flex min-w-0 items-center justify-end gap-2 xl:order-none xl:ml-0">
          {doGrupoQueFecha ? (
            // A parte entra no acerto do grupo: o gesto e LA, e nao aqui. O
            // link leva a tela do grupo; a frase inteira fica para o leitor
            // de tela.
            <a
              href={conta.group_id ? `/dashboard/expense-groups/${conta.group_id}` : "/dashboard/expense-groups"}
              data-parte-no-fechamento={conta.id}
              className="whitespace-nowrap text-sm font-medium text-primary hover:underline"
            >
              Via grupo ›<span className="sr-only">: {ROTULO_NO_FECHAMENTO}</span>
            </a>
          ) : estado === "pendente" ? (
            <Button
              size="sm"
              variant="outline"
              data-avisar-parte={conta.id}
              disabled={agindo || !online}
              onClick={() => chamar("POST", "Não foi possível avisar.")}
            >
              {ROTULO_PARA_AVISAR}
            </Button>
          ) : estado === "avisado" ? (
            <div className="flex items-center gap-2">
              <span
                data-parte-avisada={conta.id}
                className="text-xs text-muted-foreground"
              >
                {ROTULO_JA_AVISADO} · {FALTA_O_DONO_CONFIRMAR}
              </span>
              <Button
                size="sm"
                variant="ghost"
                data-desfazer-parte={conta.id}
                disabled={agindo || !online}
                onClick={() => chamar("DELETE", "Não foi possível desfazer.")}
              >
                {ROTULO_DESFAZER}
              </Button>
            </div>
          ) : (
            // CONFIRMADO pelo dono: nao ha mais gesto nenhum aqui. O
            // «Desfazer» sai de proposito -- a policy de DELETE da 055 tem
            // `status <> 'paid'`, entao o botao so poderia falhar.
            <span
              data-parte-confirmada={conta.id}
              className="text-xs text-muted-foreground"
            >
              Sua parte foi confirmada
            </span>
          )}
      </div>
    </div>
  );
}
