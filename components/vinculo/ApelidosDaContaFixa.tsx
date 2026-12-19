"use client";

// ---------------------------------------------------------------------------
// "RECONHECER NO EXTRATO COMO" -- OS APELIDOS DA CONTA FIXA (090)
// ---------------------------------------------------------------------------
// Os nomes com que esta conta chega do banco: o Aluguel vem como "Pix Tiago
// Donizete de Moraes", o IPTU como "Pref. Braganca Paulista". A importacao de
// extrato, o formulario de lancamento e o conector do Claude reconhecem a
// conta prevista por eles. A fusao acrescenta sozinha; aqui a pessoa ve,
// corrige e escreve um a mao. Um por linha; o reconhecimento e por palavras
// inteiras ("Tiago Donizete" reconhece "Pix enviado Tiago Donizete de Moraes").
//
// Grava direto na regra (`PATCH /api/recurring-rules/{id}`), separado do
// "Salvar alteração" do dialogo: aquele edita a OCORRENCIA com alcance, e o
// apelido e da conta fixa inteira.
// ---------------------------------------------------------------------------

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export function ApelidosDaContaFixa({ regraId }: { regraId: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    let ativo = true;
    setTexto(null);
    fetch("/api/recurring-rules?include_inactive=true")
      .then((r) => r.json())
      .then((dados) => {
        if (!ativo) return;
        const regra = (Array.isArray(dados.rules) ? dados.rules : []).find(
          (r: { id: string }) => r.id === regraId
        );
        setTexto(((regra?.aliases as string[] | undefined) ?? []).join("\n"));
      })
      .catch(() => {
        if (ativo) setTexto("");
      });
    return () => {
      ativo = false;
    };
  }, [regraId]);

  const salvar = async () => {
    if (texto === null) return;
    setSalvando(true);
    try {
      const aliases = texto
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean);
      const resposta = await fetch(`/api/recurring-rules/${regraId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ aliases, aplicar_em_pendentes: false }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        toast.error(dados.error ?? "Não foi possível salvar os nomes.");
        return;
      }
      const salvos: string[] = dados.rule?.aliases ?? aliases;
      setTexto(salvos.join("\n"));
      toast.success("Nomes da conta fixa salvos.");
    } catch {
      toast.error("Não foi possível salvar os nomes.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <div className="space-y-2 rounded-lg border border-border p-3">
      <Label htmlFor="apelidos-da-conta-fixa">Reconhecer no extrato como</Label>
      {texto === null ? (
        <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
      ) : (
        <>
          <Textarea
            id="apelidos-da-conta-fixa"
            rows={3}
            placeholder={"Um nome por linha, ex.:\nPix Tiago Donizete de Moraes"}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">
            Quando um lançamento ou linha de extrato tiver um destes nomes, o app
            reconhece esta conta e dá baixa nela em vez de lançar de novo.
          </p>
          <Button size="sm" variant="outline" disabled={salvando} onClick={salvar}>
            {salvando && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Salvar nomes
          </Button>
        </>
      )}
    </div>
  );
}
