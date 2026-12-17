"use client";

// ---------------------------------------------------------------------------
// "FUNDIR COM CONTA PREVISTA", NA LINHA DE UM LANCAMENTO (090)
// ---------------------------------------------------------------------------
// O caminho inverso do "Já lancei" da agenda: a pessoa esta olhando a lista de
// Despesas, ve "Pix Tiago Donizete de Moraes R$ 2.000" e sabe que e o aluguel.
// Escolhe a conta prevista e as duas viram uma so: a prevista fica paga por
// este lancamento, e (com as opcoes) o lancamento vira o Aluguel do grupo Casa
// e a conta fixa aprende o nome.
//
// A lista vem de `GET /api/scheduled-transactions/correspondentes?todas=1`:
// todas as previstas em aberto que o vinculo aceita, ate um mes da data, com as
// que parecem o pagamento (`sugerido`) no topo. O clique E a confirmacao.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { dataCurtaNaTela } from "@/lib/data-na-tela";
import { formatCurrency } from "@/lib/utils";
import {
  FUSAO_PADRAO,
  OpcoesDaFusao,
  corpoDaFusao,
  type EscolhasDaFusao,
} from "@/components/vinculo/OpcoesDaFusao";

interface PrevistaParaEscolher {
  id: string;
  description: string | null;
  amount: number | string;
  due_date: string;
  sugerido: boolean;
}

export interface DialogoDeFundirComPrevistaProps {
  /** O lancamento aberto, ou `null` com o dialogo fechado. */
  lancamento: { id: string; descricao: string | null } | null;
  aoFechar: () => void;
  /** Depois de fundir: a tela recarrega a lista. */
  aoFundir: () => void | Promise<void>;
}

export function DialogoDeFundirComPrevista({
  lancamento,
  aoFechar,
  aoFundir,
}: DialogoDeFundirComPrevistaProps) {
  const [previstas, setPrevistas] = useState<PrevistaParaEscolher[] | null>(null);
  const [jaFundido, setJaFundido] = useState(false);
  const [fundindo, setFundindo] = useState<string | null>(null);
  const [escolhas, setEscolhas] = useState<EscolhasDaFusao>(FUSAO_PADRAO);

  useEffect(() => {
    if (!lancamento) return;
    let ativo = true;
    setPrevistas(null);
    setJaFundido(false);
    setEscolhas(FUSAO_PADRAO);
    fetch(
      `/api/scheduled-transactions/correspondentes?todas=1&transaction_id=${encodeURIComponent(lancamento.id)}`
    )
      .then((r) => r.json().then((dados) => ({ ok: r.ok, dados })))
      .then(({ ok, dados }) => {
        if (!ativo) return;
        if (!ok) {
          toast.error(dados.error ?? "Não foi possível listar as contas previstas.");
          setPrevistas([]);
          return;
        }
        setJaFundido(Boolean(dados.already_linked));
        setPrevistas(Array.isArray(dados.scheduled) ? dados.scheduled : []);
      })
      .catch(() => {
        if (ativo) setPrevistas([]);
      });
    return () => {
      ativo = false;
    };
  }, [lancamento]);

  const fundir = async (prevista: PrevistaParaEscolher) => {
    if (!lancamento) return;
    setFundindo(prevista.id);
    try {
      const resposta = await fetch(
        `/api/scheduled-transactions/${prevista.id}/vincular`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(corpoDaFusao(lancamento.id, escolhas)),
        }
      );
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível fundir.");
        return;
      }
      toast.success(dados.message ?? "Lançamento e conta prevista viraram um só.");
      await aoFundir();
      aoFechar();
    } catch {
      toast.error("Não foi possível fundir.");
    } finally {
      setFundindo(null);
    }
  };

  return (
    <Dialog
      open={Boolean(lancamento)}
      onOpenChange={(aberto) => {
        if (!aberto && !fundindo) aoFechar();
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Fundir com uma conta prevista</DialogTitle>
          <DialogDescription>
            {lancamento?.descricao ?? "Este lançamento"} é o pagamento de qual
            conta? Ela fica paga por ele e a despesa conta uma vez só. Para
            desfazer, exclua o lançamento.
          </DialogDescription>
        </DialogHeader>

        {jaFundido ? (
          <p className="py-4 text-sm text-muted-foreground">
            Este lançamento já paga uma conta prevista.
          </p>
        ) : (
          <>
            <OpcoesDaFusao
              escolhas={escolhas}
              aoMudar={setEscolhas}
              desabilitado={Boolean(fundindo)}
            />

            {previstas === null ? (
              <div className="flex justify-center py-6">
                <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
              </div>
            ) : previstas.length === 0 ? (
              <p className="py-4 text-sm text-muted-foreground">
                Nenhuma conta prevista em aberto, na mesma direção e até um mês
                desta data.
              </p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto">
                {previstas.map((p) => (
                  <Button
                    key={p.id}
                    variant="outline"
                    className="h-auto w-full justify-between whitespace-normal py-3 text-left"
                    disabled={Boolean(fundindo)}
                    onClick={() => fundir(p)}
                  >
                    <span>
                      {p.description ?? "Sem descrição"}
                      <span className="block text-xs text-muted-foreground">
                        vence {dataCurtaNaTela(p.due_date)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      {p.sugerido && <Badge variant="secondary">parece esta</Badge>}
                      {fundindo === p.id && <Loader2 className="h-4 w-4 animate-spin" />}
                      <span className="font-semibold">
                        {formatCurrency(Math.abs(Number(p.amount)))}
                      </span>
                    </span>
                  </Button>
                ))}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
