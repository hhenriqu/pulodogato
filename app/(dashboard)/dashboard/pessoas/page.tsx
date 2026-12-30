"use client";

// PESSOAS (091, RN026): com quem eu divido contas, tenha a pessoa o app ou nao.
//
// A pessoa e so um nome. Cada uma mostra o saldo em aberto: quanto ela me deve
// (ou quanto eu devo a ela), somando os meses. O detalhe, mes a mes, e o acerto
// ficam em /dashboard/pessoas/[id].

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ChevronRight, HandCoins, Plus } from "lucide-react";
import { formatCurrency } from "@/lib/utils";
import { fraseDoSaldo } from "@/lib/pessoas";

interface PessoaDaLista {
  id: string;
  nome: string;
  usuario_id: string | null;
  nome_da_conta: string | null;
  ativa: boolean;
  saldo: number;
}

export default function PessoasPage() {
  const [pessoas, setPessoas] = useState<PessoaDaLista[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [nome, setNome] = useState("");
  const [salvando, setSalvando] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch("/api/pessoas");
      const dados = await resposta.json();
      if (!resposta.ok) {
        setErro(dados.error || "Não foi possível carregar as pessoas.");
        return;
      }
      setErro(null);
      setPessoas(dados.pessoas || []);
    } catch {
      setErro("Sem conexão com o servidor.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const cadastrar = async (evento: React.FormEvent) => {
    evento.preventDefault();
    if (!nome.trim()) return;
    setSalvando(true);
    try {
      const resposta = await fetch("/api/pessoas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome }),
      });
      const dados = await resposta.json();
      if (!resposta.ok) {
        toast.error(dados.error || "Não foi possível cadastrar.");
        return;
      }
      toast.success(`${dados.pessoa.nome} entrou na sua lista`);
      setNome("");
      await carregar();
    } finally {
      setSalvando(false);
    }
  };

  const ativas = pessoas.filter((p) => p.ativa);
  const arquivadas = pessoas.filter((p) => !p.ativa);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Pessoas</h1>
        <p className="text-sm text-muted-foreground">
          Com quem você divide contas, use a pessoa o Pulo do Gato ou não. Divida
          uma despesa ao lançar e veja aqui quanto cada um deve no mês.
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Cadastrar pessoa</CardTitle>
          <CardDescription>Só o nome. Dá para vincular a conta dela no app depois.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={cadastrar} className="flex flex-col gap-2 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-1">
              <Label htmlFor="nome-da-pessoa">Nome</Label>
              <Input
                id="nome-da-pessoa"
                value={nome}
                maxLength={80}
                placeholder="Ex.: Lara"
                onChange={(e) => setNome(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={salvando || !nome.trim()}>
              <Plus className="h-4 w-4 mr-2" />
              Cadastrar
            </Button>
          </form>
        </CardContent>
      </Card>

      {erro && (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">{erro}</CardContent>
        </Card>
      )}

      {!erro && !carregando && ativas.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
            <HandCoins className="h-10 w-10 text-muted-foreground" />
            <p className="font-medium">Ninguém na sua lista ainda</p>
            <p className="text-sm text-muted-foreground max-w-md">
              Cadastre quem divide contas com você. Depois, ao lançar uma despesa,
              marque &quot;Dividir com pessoas&quot; e escolha a parte de cada um.
            </p>
          </CardContent>
        </Card>
      )}

      {ativas.length > 0 && (
        <Card>
          <CardContent className="p-0">
            <ul className="divide-y">
              {ativas.map((pessoa) => (
                <LinhaDaPessoa key={pessoa.id} pessoa={pessoa} />
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {arquivadas.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">Arquivadas</h2>
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y">
                {arquivadas.map((pessoa) => (
                  <LinhaDaPessoa key={pessoa.id} pessoa={pessoa} />
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function LinhaDaPessoa({ pessoa }: { pessoa: PessoaDaLista }) {
  return (
    <li>
      <Link
        href={`/dashboard/pessoas/${pessoa.id}`}
        className="flex items-center gap-3 p-4 hover:bg-muted/50"
      >
        <Avatar className="h-9 w-9">
          <AvatarFallback>{pessoa.nome.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{pessoa.nome}</p>
          <p className="truncate text-xs text-muted-foreground">
            {pessoa.usuario_id
              ? `Vinculada à conta de ${pessoa.nome_da_conta || "outra pessoa"}`
              : "Sem conta no app"}
          </p>
        </div>
        <div className="text-right">
          {pessoa.saldo === 0 ? (
            <Badge variant="secondary">Tudo acertado</Badge>
          ) : (
            <p
              className={
                pessoa.saldo > 0
                  ? "text-sm font-semibold text-success"
                  : "text-sm font-semibold text-destructive"
              }
            >
              {fraseDoSaldo(pessoa.nome, pessoa.saldo, formatCurrency)}
            </p>
          )}
        </div>
        <ChevronRight className="h-4 w-4 text-muted-foreground" />
      </Link>
    </li>
  );
}
