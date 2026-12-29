"use client";

// ---------------------------------------------------------------------------
// AS ULTIMAS DESPESAS -- o widget do Resumo do Minhas Financas
// ---------------------------------------------------------------------------
// As cinco despesas efetivadas mais recentes do periodo, lidas de
// /api/reports/lancamentos (data de efetivacao, situacao "efetivadas"). O corte
// esta em lib/widgets-do-painel.ts. A compra no cartao entra: e uma despesa
// lancada, como no Minhas Financas; o pagamento da fatura nao, porque e
// transferencia.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { comAcento } from "@/lib/rotulo-do-sistema";
import { CategoryIconBox } from "@/components/ds/CategoryIconBox";
import { SegmentedTabs } from "@/components/ds/SegmentedTabs";
import { CaixaDeDica } from "@/components/ds/HoverPopover";
import {
  CartaoDoPainel,
  LinkDoRodape,
} from "@/components/dashboard/CartaoDoPainel";
import { primeiraMaiuscula } from "@/lib/utils";
import { NumeroIndisponivel } from "@/components/SemRede";
import { formatarValor } from "@/lib/dinheiro";
import {
  ultimasDespesas,
  type LancamentoDoRelatorio,
} from "@/lib/widgets-do-painel";

function dataCurta(iso: string): string {
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

interface CategoriaDaLinha {
  nome: string;
  icone: string | null;
}

export function UltimasDespesas({
  de,
  ate,
  rotulo,
  nomesDasContas,
}: {
  de: string;
  ate: string;
  rotulo: string;
  /** id da conta -> nome, das contas que o painel ja carregou. */
  nomesDasContas: Readonly<Record<string, string>>;
}) {
  const [estado, setEstado] = useState<"carregando" | "pronto" | "erro">(
    "carregando"
  );
  const [linhas, setLinhas] = useState<LancamentoDoRelatorio[]>([]);
  // Reformulacao 12/2026: "Recentes" (pagas, mais novas primeiro) ou
  // "A vencer" (pendentes do periodo, mais proximas primeiro).
  const [aba, setAba] = useState<"recentes" | "a-vencer">("recentes");
  const [aberta, setAberta] = useState<string | null>(null);
  // O nome e o icone de cada categoria, para o circulo e o "· Saúde" da
  // linha. Leitura a parte e opcional: falhando, a lista sai sem eles.
  const [categorias, setCategorias] = useState<
    Record<string, CategoriaDaLinha>
  >({});

  useEffect(() => {
    let vivo = true;
    fetch("/api/personal-finance/categories")
      .then(async (r) => {
        if (!r.ok) return;
        const dados = await r.json();
        if (!vivo || !Array.isArray(dados.categories)) return;
        const mapa: Record<string, CategoriaDaLinha> = {};
        for (const c of dados.categories as {
          id: string;
          name?: string | null;
          icon?: string | null;
        }[]) {
          mapa[c.id] = { nome: c.name ?? "", icone: c.icon ?? null };
        }
        setCategorias(mapa);
      })
      .catch(() => {
        // Sem categorias a lista continua de pe.
      });
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    let vivo = true;
    setEstado("carregando");
    const busca = new URLSearchParams(
      aba === "recentes"
        ? {
            de,
            ate,
            referencia: "efetivacao",
            situacao: "efetivadas",
            tipo: "expense",
          }
        : {
            de,
            ate,
            referencia: "vencimento",
            situacao: "pendentes",
            tipo: "expense",
          }
    );
    fetch(`/api/reports/lancamentos?${busca.toString()}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!vivo) return;
        if (!r.ok || !Array.isArray(dados.linhas)) {
          setEstado("erro");
          return;
        }
        const todas = dados.linhas as LancamentoDoRelatorio[];
        setLinhas(
          aba === "recentes"
            ? ultimasDespesas(todas)
            : todas
                .filter((l) => l.tipo === "expense")
                .slice()
                .sort((x, y) => (x.data < y.data ? -1 : x.data > y.data ? 1 : 0))
                .slice(0, 5)
        );
        setEstado("pronto");
      })
      .catch((erro) => {
        console.error(erro);
        if (vivo) setEstado("erro");
      });
    return () => {
      vivo = false;
    };
  }, [de, ate, aba]);

  return (
    <CartaoDoPainel
      titulo="Últimas despesas"
      extra={
        <SegmentedTabs
          tamanho="sm"
          rotulo="Quais despesas"
          opcoes={[
            { valor: "recentes", rotulo: "Recentes" },
            { valor: "a-vencer", rotulo: "A vencer" },
          ]}
          valor={aba}
          aoMudar={setAba}
        />
      }
      rodape={
        <div className="flex justify-end">
          <LinkDoRodape
            href={
              aba === "recentes"
                ? `/dashboard/despesas?de=${de}&ate=${ate}`
                : "/dashboard/bills"
            }
          >
            Ver todas
          </LinkDoRodape>
        </div>
      }
    >
      <p className="sr-only">{primeiraMaiuscula(rotulo)}</p>
      {estado === "carregando" ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : estado === "erro" ? (
        <NumeroIndisponivel />
      ) : linhas.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          {aba === "recentes"
            ? "Nenhuma despesa paga neste período."
            : "Nada a vencer neste período."}
        </p>
      ) : (
        <ul className="-mx-2 text-sm">
          {linhas.map((l) => {
            const categoria = l.categoria_id ? categorias[l.categoria_id] : undefined;
            const nomeDaCategoria = comAcento(categoria?.nome ?? "");
            const conta = l.conta_id ? nomesDasContas[l.conta_id] : null;
            const detalhe = [
              dataCurta(l.data),
              conta,
              nomeDaCategoria || null,
              !l.soma ? "fora dos totais" : null,
            ]
              .filter(Boolean)
              .join(" · ");
            const expandida = aberta === l.id;
            return (
              <li
                key={l.id}
                className="group/linha relative rounded-xl px-2 py-2 transition-colors hover:bg-faixa"
                onPointerUp={(e) => {
                  if (e.pointerType !== "mouse")
                    setAberta((a) => (a === l.id ? null : l.id));
                }}
              >
                <div className="flex items-center gap-3">
                  <CategoryIconBox nome={nomeDaCategoria} nomeSecundario={l.descricao} tamanho="sm" />
                  <span className="min-w-0 flex-1 break-words font-medium">
                    {l.descricao || "Sem descrição"}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatarValor(l.valor, "BRL")}
                  </span>
                </div>
                {/* A dica fica DENTRO da propria linha, centrada na vertical,
                    a esquerda do valor: nunca cobre a linha de baixo. So no
                    hover de mouse; no toque, a linha expande. */}
                <div
                  role="tooltip"
                  className="pointer-events-none absolute right-28 top-1/2 z-10 hidden -translate-y-1/2 [@media(hover:hover)]:group-hover/linha:block"
                >
                  <CaixaDeDica>{detalhe}</CaixaDeDica>
                </div>
                {expandida && (
                  <p className="mt-1 pl-10 text-xs text-muted-foreground [@media(hover:hover)]:hidden">
                    {detalhe}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </CartaoDoPainel>
  );
}
