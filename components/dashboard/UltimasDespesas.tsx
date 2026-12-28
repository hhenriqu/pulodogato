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
import { Receipt } from "lucide-react";
import {
  CartaoDoPainel,
  LinkDoRodape,
} from "@/components/dashboard/CartaoDoPainel";
import { cn, primeiraMaiuscula } from "@/lib/utils";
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

/** Os tons pasteis do circulo: um por categoria, sempre o mesmo para ela. */
const TONS = [
  "bg-chart-1/10 text-chart-1",
  "bg-chart-2/10 text-chart-2",
  "bg-chart-3/10 text-chart-3",
  "bg-chart-4/15 text-chart-4",
  "bg-chart-5/10 text-chart-5",
] as const;

function tomDo(nome: string): string {
  let h = 0;
  for (const letra of nome) h = (h * 31 + letra.charCodeAt(0)) >>> 0;
  return TONS[h % TONS.length];
}

/**
 * O circulo pastel da categoria. O `icon` da categoria e um emoji quando a
 * pessoa escolheu um; senao, a inicial do nome. Sem categoria, um recibo.
 */
function IconeDaCategoria({ categoria }: { categoria?: CategoriaDaLinha }) {
  const nome = categoria?.nome ?? "";
  // Nome de icone (ex.: "shopping-cart") e palavra ASCII; emoji nao e.
  const emoji =
    categoria?.icone && !/^[\w-]+$/.test(categoria.icone)
      ? categoria.icone
      : null;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold",
        nome ? tomDo(nome) : "bg-muted text-muted-foreground"
      )}
    >
      {emoji ?? (nome ? nome.charAt(0).toUpperCase() : <Receipt className="h-4 w-4" />)}
    </span>
  );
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
    const busca = new URLSearchParams({
      de,
      ate,
      referencia: "efetivacao",
      situacao: "efetivadas",
      tipo: "expense",
    });
    fetch(`/api/reports/lancamentos?${busca.toString()}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!vivo) return;
        if (!r.ok || !Array.isArray(dados.linhas)) {
          setEstado("erro");
          return;
        }
        setLinhas(ultimasDespesas(dados.linhas as LancamentoDoRelatorio[]));
        setEstado("pronto");
      })
      .catch((erro) => {
        console.error(erro);
        if (vivo) setEstado("erro");
      });
    return () => {
      vivo = false;
    };
  }, [de, ate]);

  return (
    <CartaoDoPainel
      titulo="Últimas Despesas"
      rodape={
        <LinkDoRodape href={`/dashboard/despesas?de=${de}&ate=${ate}`}>
          Ver todas as despesas
        </LinkDoRodape>
      }
    >
      <p className="-mt-2 mb-3 text-xs text-muted-foreground">
        {primeiraMaiuscula(rotulo)}
      </p>
      {estado === "carregando" ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : estado === "erro" ? (
        <NumeroIndisponivel />
      ) : linhas.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhuma despesa paga neste período.
        </p>
      ) : (
        <ul className="space-y-3 text-sm">
          {linhas.map((l) => {
            const categoria = l.categoria_id ? categorias[l.categoria_id] : undefined;
            return (
              <li key={l.id} className="flex items-center gap-3">
                <IconeDaCategoria categoria={categoria} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {l.descricao || "Sem descrição"}
                    {categoria?.nome && (
                      <span className="font-normal text-muted-foreground">
                        {" "}
                        · {categoria.nome}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-xs text-muted-foreground">
                    {dataCurta(l.data)}
                    {l.conta_id && nomesDasContas[l.conta_id]
                      ? ` · ${nomesDasContas[l.conta_id]}`
                      : ""}
                    {!l.soma ? " · fora dos totais" : ""}
                  </p>
                </div>
                <span className="shrink-0 font-semibold">
                  {formatarValor(l.valor, "BRL")}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </CartaoDoPainel>
  );
}
