"use client";

// ---------------------------------------------------------------------------
// DESPESAS POR CATEGORIA, EM ROSCA -- o widget do Resumo do Minhas Financas
// ---------------------------------------------------------------------------
// O numero vem de /api/reports/categories (a mesma rota da tela de Relatorios),
// e o recorte em fatias de lib/widgets-do-painel.ts. Busca os proprios dados,
// como o mapa de calor: o painel so passa o periodo.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { Cell, Pie, PieChart } from "recharts";
import { NumeroIndisponivel } from "@/components/SemRede";
import { formatarValor } from "@/lib/dinheiro";
import { SegmentedTabs } from "@/components/ds/SegmentedTabs";
import { RoscaInterativa } from "@/components/ds/RoscaInterativa";
import { primeiraMaiuscula } from "@/lib/utils";
import {
  CartaoDoPainel,
  LinkDoRodape,
} from "@/components/dashboard/CartaoDoPainel";
import {
  fatiasDaRosca,
  ID_DE_OUTRAS,
  PALETA_DO_PAINEL,
  type CategoriaDoRelatorio,
  type FatiaDaRosca,
} from "@/lib/widgets-do-painel";

export function DespesasPorCategoria({
  de,
  ate,
  rotulo,
}: {
  de: string;
  ate: string;
  rotulo: string;
}) {
  const [estado, setEstado] = useState<"carregando" | "pronto" | "erro">(
    "carregando"
  );
  const [categorias, setCategorias] = useState<
    (CategoriaDoRelatorio & { income?: number })[]
  >([]);
  const [moeda, setMoeda] = useState("BRL");
  // Reformulacao 12/2026: o mesmo cartao mostra Despesas OU Receitas.
  const [lado, setLado] = useState<"desp" | "rec">("desp");

  useEffect(() => {
    let vivo = true;
    setEstado("carregando");
    fetch(`/api/reports/categories?de=${de}&ate=${ate}`)
      .then(async (r) => {
        const dados = await r.json();
        if (!vivo) return;
        if (!r.ok || !Array.isArray(dados.categories)) {
          setEstado("erro");
          return;
        }
        setCategorias(dados.categories);
        setMoeda(typeof dados.currency === "string" ? dados.currency : "BRL");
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

  // A rosca de receitas reaproveita `fatiasDaRosca` lendo `income` no lugar
  // de `expense` -- a mesma regra de "Outras" e de centavos.
  const rosca = fatiasDaRosca(
    lado === "desp"
      ? categorias
      : categorias.map((c) => ({ ...c, expense: Number(c.income ?? 0) }))
  );
  const fatias = comAPaletaDoPainel(rosca.fatias);

  return (
    <CartaoDoPainel
      titulo="Por categoria"
      extra={
        <SegmentedTabs
          tamanho="sm"
          rotulo="Lado da rosca"
          opcoes={[
            { valor: "desp", rotulo: "Desp." },
            { valor: "rec", rotulo: "Rec." },
          ]}
          valor={lado}
          aoMudar={setLado}
        />
      }
      rodape={
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            <span className="hidden lg:inline">Passe o mouse nas fatias</span>
            <span className="lg:hidden">Toque na fatia para detalhes</span>
          </span>
          <LinkDoRodape href="/dashboard/reports">Relatório</LinkDoRodape>
        </div>
      }
    >
      <p className="sr-only">{primeiraMaiuscula(rotulo)}</p>
      {estado === "carregando" ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : estado === "erro" ? (
        <NumeroIndisponivel />
      ) : fatias.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">
          {lado === "desp"
            ? "Nenhuma despesa neste período."
            : "Nenhuma receita neste período."}
        </p>
      ) : (
        <div className="py-2">
          <RoscaInterativa
            fatias={fatias}
            centro={formatarValor(rosca.total, moeda)}
            formatar={(v) => formatarValor(v, moeda)}
          />
        </div>
      )}
    </CartaoDoPainel>
  );
}

function comAPaletaDoPainel(fatias: FatiaDaRosca[]): FatiaDaRosca[] {
  let i = 0;
  return fatias.map((f) =>
    f.id === ID_DE_OUTRAS
      ? { ...f, cor: PALETA_DO_PAINEL[PALETA_DO_PAINEL.length - 1] }
      : { ...f, cor: PALETA_DO_PAINEL[i++ % PALETA_DO_PAINEL.length] }
  );
}

export function RoscaDeDespesas({
  fatias,
  total,
  moeda,
}: {
  fatias: FatiaDaRosca[];
  total: number;
  moeda: string;
}) {
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row md:flex-col 2xl:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        {/* Tamanho FIXO, sem ResponsiveContainer: a caixa e sempre de
            144px, e medir o pai so custaria um quadro em branco. Anel FINO
            (redesenho de 12/2026): 76% de raio interno. */}
        <PieChart width={144} height={144}>
          <Pie
            data={fatias.map((f) => ({ ...f }))}
            dataKey="valor"
            nameKey="nome"
            innerRadius="76%"
            outerRadius="100%"
            paddingAngle={fatias.length > 1 ? 2 : 0}
            cornerRadius={3}
            stroke="none"
            isAnimationActive={false}
          >
            {fatias.map((f) => (
              <Cell key={f.id} fill={f.cor} />
            ))}
          </Pie>
        </PieChart>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-sm font-bold">
            {formatarValor(total, moeda)}
          </span>
          <span className="text-[11px] text-muted-foreground">total</span>
        </div>
      </div>
      <ul className="w-full min-w-0 space-y-2 text-sm">
        {fatias.map((f) => (
          <li key={f.id} className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: f.cor }}
            />
            <span className="min-w-0 flex-1 truncate">{f.nome}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {Math.round(f.parte * 100)}% ·{" "}
              <span className="text-foreground">
                {formatarValor(f.valor, moeda)}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
