"use client";

// "DIVIDIR COM PESSOAS" NO FORMULARIO DE DESPESA (091, RN026)
//
// As pessoas da minha lista, tenham elas o app ou nao. A parte de cada uma e
// uma porcentagem da despesa; a minha e o que sobra. A despesa continua minha,
// inteira (quem paga conta a despesa inteira, RN020.2), e a parte de cada
// pessoa entra no mes dela em Pessoas e na conta "A receber de <pessoa>".
//
// Nesta entrega vale so para a despesa avulsa (a que vira um lancamento). A
// fixa, a prevista e a parcelada mostram o aviso em vez dos campos.

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Trash2 } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { parteIgual, type ParteDaPessoa } from "@/lib/pessoas";

export interface PessoaDoFormulario {
  id: string;
  nome: string;
}

export function DivisaoComPessoas({
  pessoas,
  partes,
  aoMudar,
  valorDaDespesa,
  disponivel,
}: {
  pessoas: PessoaDoFormulario[];
  partes: ParteDaPessoa[];
  aoMudar: (partes: ParteDaPessoa[]) => void;
  /** O valor digitado, para mostrar a parte de cada um em reais. */
  valorDaDespesa: number;
  /** Falso na despesa fixa, prevista e parcelada, e com grupo escolhido. */
  disponivel: boolean;
}) {
  const ligado = partes.length > 0;
  const soma = partes.reduce((s, p) => s + (Number.isFinite(p.percentual) ? p.percentual : 0), 0);
  const minhaParte = Math.max(0, Math.round((100 - soma) * 100) / 100);
  const naoEscolhidas = pessoas.filter((p) => !partes.some((x) => x.pessoaId === p.id));

  const dividirIgual = (lista: ParteDaPessoa[]) => {
    const parte = parteIgual(lista.length);
    return lista.map((p) => ({ ...p, percentual: parte }));
  };

  if (!disponivel) {
    return ligado ? (
      <p className="text-sm text-warning">
        Dividir com pessoas vale, por enquanto, só para a despesa avulsa sem grupo.
        A divisão marcada não será gravada.
      </p>
    ) : null;
  }

  return (
    <div className="space-y-3 p-4 border rounded-lg bg-muted/20">
      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="dividir-com-pessoas"
          checked={ligado}
          disabled={pessoas.length === 0}
          onChange={(e) =>
            aoMudar(
              e.target.checked && pessoas.length > 0
                ? dividirIgual([{ pessoaId: pessoas[0].id, percentual: 0 }])
                : []
            )
          }
        />
        <Label htmlFor="dividir-com-pessoas" className="font-medium">
          Dividir com pessoas
        </Label>
      </div>

      {pessoas.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Cadastre em{" "}
          <Link href="/dashboard/pessoas" className="underline">
            Pessoas
          </Link>{" "}
          quem divide contas com você, mesmo sem o app.
        </p>
      )}

      {ligado && (
        <div className="space-y-2">
          {partes.map((parte) => {
            const pessoa = pessoas.find((p) => p.id === parte.pessoaId);
            return (
              <div key={parte.pessoaId} className="flex flex-wrap items-center gap-2">
                <span className="flex-1 min-w-[8rem]">{pessoa?.nome ?? "Pessoa"}</span>
                <Input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  max="100"
                  step="0.01"
                  aria-label={`Parte de ${pessoa?.nome ?? "pessoa"} em %`}
                  value={Number.isFinite(parte.percentual) ? parte.percentual : ""}
                  onChange={(e) =>
                    aoMudar(
                      partes.map((p) =>
                        p.pessoaId === parte.pessoaId
                          ? { ...p, percentual: Number.parseFloat(e.target.value) }
                          : p
                      )
                    )
                  }
                  className="w-24"
                />
                <span>%</span>
                {valorDaDespesa > 0 && Number.isFinite(parte.percentual) && (
                  <span className="text-sm text-muted-foreground w-24 text-right">
                    {formatCurrency((valorDaDespesa * parte.percentual) / 100)}
                  </span>
                )}
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={`Tirar ${pessoa?.nome ?? "pessoa"} da divisão`}
                  onClick={() => aoMudar(partes.filter((p) => p.pessoaId !== parte.pessoaId))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            );
          })}

          <div className="flex flex-wrap items-center gap-2">
            {naoEscolhidas.length > 0 && (
              <Select
                onValueChange={(id) =>
                  aoMudar(dividirIgual([...partes, { pessoaId: id, percentual: 0 }]))
                }
              >
                <SelectTrigger className="w-auto min-w-[12rem]">
                  <SelectValue placeholder="Adicionar pessoa" />
                </SelectTrigger>
                <SelectContent>
                  {naoEscolhidas.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => aoMudar(dividirIgual(partes))}>
              Dividir igual
            </Button>
          </div>

          <p className={soma > 100 ? "text-sm text-destructive" : "text-xs text-muted-foreground"}>
            {soma > 100
              ? "As partes passam de 100%."
              : `Sua parte: ${minhaParte}%${
                  valorDaDespesa > 0 ? ` (${formatCurrency((valorDaDespesa * minhaParte) / 100)})` : ""
                }. A parte de cada pessoa entra em Pessoas, no mês da despesa.`}
          </p>
        </div>
      )}
    </div>
  );
}
