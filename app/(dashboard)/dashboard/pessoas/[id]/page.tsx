"use client";

// UMA PESSOA, MES A MES (091, RN026)
//
// Quanto ela me deve (ou eu devo a ela) em cada mes: o que paguei por ela, o
// que ela pagou por mim, o que ja foi acertado e o saldo. O saldo de cada mes
// e a conta prevista "A receber de <pessoa>" (ou "Pagamento a <pessoa>") que o
// banco mantem na agenda. Aqui se acerta ("Lais me pagou"), se registra o que
// ela pagou por mim, e se cuida do nome e do vinculo com a conta dela no app.

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CampoDeValor } from "@/components/ui/campo-de-valor";
import { CampoDeData } from "@/components/ui/campo-de-data";
import { ArrowLeft, HandCoins, Plus, Trash2 } from "lucide-react";
import { formatCurrency, primeiraMaiuscula } from "@/lib/utils";
import { dataCurtaNaTela } from "@/lib/data-na-tela";
import { hojeISO } from "@/lib/lancamento";
import { comOrigem } from "@/lib/retorno-do-lancamento";
import {
  fraseDoSaldo,
  mesMaisAntigoEmAberto,
  rotuloDoTipo,
  sinalDoTipo,
  type LancamentoDaPessoa,
  type MesDaPessoa,
} from "@/lib/pessoas";

interface PessoaDoDetalhe {
  id: string;
  nome: string;
  usuario_id: string | null;
  nome_da_conta: string | null;
  ativa: boolean;
}

interface ContaBancaria {
  id: string;
  name: string;
  account_type: string;
}

interface Conexao {
  id: string;
  nome: string;
}

const NOMES_DOS_MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

function nomeDoMes(mes: string): string {
  const [ano, numero] = mes.split("-").map(Number);
  return `${NOMES_DOS_MESES[numero - 1]} de ${ano}`;
}

export default function PessoaPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [pessoa, setPessoa] = useState<PessoaDoDetalhe | null>(null);
  const [meses, setMeses] = useState<MesDaPessoa[]>([]);
  const [saldo, setSaldo] = useState(0);
  const [conexoes, setConexoes] = useState<Conexao[]>([]);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [acertoAberto, setAcertoAberto] = useState(false);
  const [elaPagouAberto, setElaPagouAberto] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const resposta = await fetch(`/api/pessoas/${encodeURIComponent(id)}`);
      const dados = await resposta.json();
      if (!resposta.ok) {
        setErro(dados.error || "Não foi possível carregar a pessoa.");
        return;
      }
      setErro(null);
      setPessoa(dados.pessoa);
      setMeses(dados.meses || []);
      setSaldo(dados.saldo || 0);
      setConexoes(dados.conexoes || []);
    } catch {
      setErro("Sem conexão com o servidor.");
    } finally {
      setCarregando(false);
    }
  }, [id]);

  useEffect(() => {
    carregar();
  }, [carregar]);

  const apagarLancamento = async (lancamento: LancamentoDaPessoa) => {
    const acerto = lancamento.tipo === "recebi" || lancamento.tipo === "paguei";
    const pergunta = acerto
      ? "Desfazer este acerto? O lançamento do dinheiro na sua conta também sai."
      : lancamento.transaction_id
        ? "Tirar a parte desta pessoa da despesa? A despesa continua lançada, inteira."
        : "Apagar este lançamento?";
    if (!window.confirm(pergunta)) return;
    const resposta = await fetch(
      `/api/pessoas/${encodeURIComponent(id)}/lancamentos/${encodeURIComponent(lancamento.id)}`,
      { method: "DELETE" }
    );
    const dados = await resposta.json().catch(() => ({}));
    if (!resposta.ok) {
      toast.error(dados.error || "Não foi possível apagar.");
      return;
    }
    toast.success(acerto ? "Acerto desfeito" : "Lançamento apagado");
    await carregar();
  };

  if (carregando && !pessoa) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
      </div>
    );
  }

  const nome = pessoa?.nome ?? "Pessoa";
  const lancarDespesa = comOrigem("/dashboard/movimentacoes/despesa", `/dashboard/pessoas/${id}`);

  return (
    <div className="space-y-6">
      <Button variant="ghost" size="sm" asChild>
        <Link href="/dashboard/pessoas">
          <ArrowLeft className="h-4 w-4 mr-2" />
          Pessoas
        </Link>
      </Button>

      {erro || !pessoa ? (
        <Card>
          <CardContent className="p-6 text-sm text-destructive">{erro}</CardContent>
        </Card>
      ) : (
        <>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h1 className="text-2xl font-bold">{nome}</h1>
              <p
                className={
                  saldo > 0
                    ? "text-lg font-semibold text-success"
                    : saldo < 0
                      ? "text-lg font-semibold text-destructive"
                      : "text-lg font-semibold text-muted-foreground"
                }
              >
                {fraseDoSaldo(nome, saldo, formatCurrency)}
              </p>
              <p className="text-xs text-muted-foreground">
                Somando todos os meses em aberto.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => setAcertoAberto(true)}>
                <HandCoins className="h-4 w-4 mr-2" />
                Registrar acerto
              </Button>
              <Button variant="outline" onClick={() => setElaPagouAberto(true)}>
                {nome} pagou por mim
              </Button>
              <Button variant="outline" asChild>
                <Link href={lancarDespesa}>
                  <Plus className="h-4 w-4 mr-2" />
                  Lançar despesa
                </Link>
              </Button>
            </div>
          </div>

          {meses.length === 0 && (
            <Card>
              <CardContent className="flex flex-col items-center gap-2 p-8 text-center">
                <HandCoins className="h-10 w-10 text-muted-foreground" />
                <p className="font-medium">Nada dividido com {nome} ainda</p>
                <p className="text-sm text-muted-foreground max-w-md">
                  Lance uma despesa e marque &quot;Dividir com pessoas&quot;, escolhendo a
                  parte de {nome}. A parte dela vira, na sua agenda, &quot;A receber de{" "}
                  {nome}&quot; do mês.
                </p>
              </CardContent>
            </Card>
          )}

          {meses.map((mes) => (
            <CartaoDoMes
              key={mes.mes}
              mes={mes}
              nome={nome}
              aoApagar={apagarLancamento}
            />
          ))}

          <CuidadosDaPessoa
            pessoa={pessoa}
            conexoes={conexoes}
            aoMudar={carregar}
            aoApagar={() => router.push("/dashboard/pessoas")}
          />

          <DialogoDeAcerto
            aberto={acertoAberto}
            aoFechar={() => setAcertoAberto(false)}
            pessoaId={id}
            nome={nome}
            meses={meses}
            saldo={saldo}
            aoSalvar={carregar}
          />
          <DialogoElaPagou
            aberto={elaPagouAberto}
            aoFechar={() => setElaPagouAberto(false)}
            pessoaId={id}
            nome={nome}
            aoSalvar={carregar}
          />
        </>
      )}
    </div>
  );
}

function CartaoDoMes({
  mes,
  nome,
  aoApagar,
}: {
  mes: MesDaPessoa;
  nome: string;
  aoApagar: (l: LancamentoDaPessoa) => void;
}) {
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle>{primeiraMaiuscula(nomeDoMes(mes.mes))}</CardTitle>
        <CardDescription>{fraseDoSaldo(nome, mes.saldo, formatCurrency)} neste mês</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
          <Total rotulo={`Você pagou por ${nome}`} valor={mes.paguei_por_ela} />
          <Total rotulo={`${nome} pagou por você`} valor={mes.ela_pagou_por_mim} />
          <Total rotulo={`${nome} te pagou`} valor={mes.recebido} />
          <Total rotulo={`Você pagou a ${nome}`} valor={mes.pago} />
        </div>
        <ul className="divide-y">
          {mes.lancamentos.map((l) => {
            const positivo = sinalDoTipo(l.tipo) > 0;
            return (
              <li key={l.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div className="min-w-0">
                  <p className="truncate">{l.descricao || rotuloDoTipo(l.tipo, nome)}</p>
                  <p className="text-xs text-muted-foreground">
                    {dataCurtaNaTela(l.data)} · {rotuloDoTipo(l.tipo, nome)}
                    {l.percentual ? ` · ${Number(l.percentual)}%` : ""}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <span className={positivo ? "font-medium text-success" : "font-medium text-destructive"}>
                    {positivo ? "+" : "−"}
                    {formatCurrency(Number(l.valor))}
                  </span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8"
                    aria-label="Apagar"
                    onClick={() => aoApagar(l)}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          + aumenta o que {nome} te deve; − diminui.
        </p>
      </CardContent>
    </Card>
  );
}

function Total({ rotulo, valor }: { rotulo: string; valor: number }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{rotulo}</p>
      <p className="font-semibold">{formatCurrency(valor)}</p>
    </div>
  );
}

function DialogoDeAcerto({
  aberto,
  aoFechar,
  pessoaId,
  nome,
  meses,
  saldo,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  pessoaId: string;
  nome: string;
  meses: MesDaPessoa[];
  saldo: number;
  aoSalvar: () => Promise<void>;
}) {
  const [sentido, setSentido] = useState<"recebi" | "paguei">("recebi");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeISO());
  const [mes, setMes] = useState("");
  const [contaId, setContaId] = useState("");
  const [contas, setContas] = useState<ContaBancaria[]>([]);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!aberto) return;
    const sentidoInicial = saldo < 0 ? "paguei" : "recebi";
    setSentido(sentidoInicial);
    const mesInicial = mesMaisAntigoEmAberto(meses, sentidoInicial) ?? hojeISO().slice(0, 7);
    setMes(mesInicial);
    const doMes = meses.find((m) => m.mes === mesInicial);
    setValor(doMes ? Math.abs(doMes.saldo).toFixed(2) : "");
    setData(hojeISO());
    fetch("/api/financial-accounts")
      .then((r) => r.json())
      .then((dados) => {
        const deDinheiro = (dados.accounts || []).filter((c: ContaBancaria) =>
          ["checking", "digital", "savings", "cash"].includes(c.account_type)
        );
        setContas(deDinheiro);
        setContaId((atual) => atual || deDinheiro[0]?.id || "");
      })
      .catch(() => setContas([]));
  }, [aberto, meses, saldo]);

  const opcoesDeMes = useMemo(() => {
    const todos = new Set(meses.map((m) => m.mes));
    todos.add(hojeISO().slice(0, 7));
    return Array.from(todos).sort().reverse();
  }, [meses]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const resposta = await fetch(`/api/pessoas/${encodeURIComponent(pessoaId)}/acerto`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sentido,
          valor: Number.parseFloat(valor),
          data,
          mes,
          conta_id: contaId,
        }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        toast.error(dados.error || "Não foi possível registrar o acerto.");
        return;
      }
      toast.success(sentido === "recebi" ? `Recebido de ${nome}` : `Pago a ${nome}`);
      aoFechar();
      await aoSalvar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Registrar acerto com {nome}</DialogTitle>
          <DialogDescription>
            O dinheiro entra (ou sai) na sua conta e abate o saldo do mês escolhido.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <Button
              type="button"
              variant={sentido === "recebi" ? "default" : "outline"}
              onClick={() => setSentido("recebi")}
            >
              {nome} me pagou
            </Button>
            <Button
              type="button"
              variant={sentido === "paguei" ? "default" : "outline"}
              onClick={() => setSentido("paguei")}
            >
              Eu paguei a {nome}
            </Button>
          </div>
          <div className="space-y-1">
            <Label htmlFor="valor-do-acerto">Valor</Label>
            <CampoDeValor id="valor-do-acerto" value={valor} onChange={setValor} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="data-do-acerto">Data</Label>
            <CampoDeData id="data-do-acerto" value={data} onChange={setData} />
          </div>
          <div className="space-y-1">
            <Label>Mês que este acerto quita</Label>
            <Select value={mes} onValueChange={setMes}>
              <SelectTrigger>
                <SelectValue placeholder="Escolha o mês" />
              </SelectTrigger>
              <SelectContent>
                {opcoesDeMes.map((m) => (
                  <SelectItem key={m} value={m}>
                    {primeiraMaiuscula(nomeDoMes(m))}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label>Conta</Label>
            <Select value={contaId} onValueChange={setContaId}>
              <SelectTrigger>
                <SelectValue placeholder="Onde o dinheiro entrou ou saiu" />
              </SelectTrigger>
              <SelectContent>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button onClick={salvar} disabled={salvando || !(Number.parseFloat(valor) > 0) || !contaId}>
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DialogoElaPagou({
  aberto,
  aoFechar,
  pessoaId,
  nome,
  aoSalvar,
}: {
  aberto: boolean;
  aoFechar: () => void;
  pessoaId: string;
  nome: string;
  aoSalvar: () => Promise<void>;
}) {
  const [descricao, setDescricao] = useState("");
  const [valor, setValor] = useState("");
  const [data, setData] = useState(hojeISO());
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (aberto) {
      setDescricao("");
      setValor("");
      setData(hojeISO());
    }
  }, [aberto]);

  const salvar = async () => {
    setSalvando(true);
    try {
      const resposta = await fetch(`/api/pessoas/${encodeURIComponent(pessoaId)}/lancamentos`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tipo: "ela_pagou",
          descricao,
          valor: Number.parseFloat(valor),
          data,
        }),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        toast.error(dados.error || "Não foi possível registrar.");
        return;
      }
      toast.success("Registrado");
      aoFechar();
      await aoSalvar();
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && aoFechar()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{nome} pagou por mim</DialogTitle>
          <DialogDescription>
            Só a sua parte do que {nome} pagou. Abate do que {nome} te deve no mês, sem
            mexer nas suas contas.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="descricao-ela-pagou">O que foi</Label>
            <Input
              id="descricao-ela-pagou"
              value={descricao}
              maxLength={200}
              placeholder="Ex.: Mercado (minha metade)"
              onChange={(e) => setDescricao(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="valor-ela-pagou">Sua parte</Label>
            <CampoDeValor id="valor-ela-pagou" value={valor} onChange={setValor} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="data-ela-pagou">Data</Label>
            <CampoDeData id="data-ela-pagou" value={data} onChange={setData} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={aoFechar}>
            Cancelar
          </Button>
          <Button
            onClick={salvar}
            disabled={salvando || !descricao.trim() || !(Number.parseFloat(valor) > 0)}
          >
            Registrar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const SEM_VINCULO = "sem-vinculo";

function CuidadosDaPessoa({
  pessoa,
  conexoes,
  aoMudar,
  aoApagar,
}: {
  pessoa: PessoaDoDetalhe;
  conexoes: Conexao[];
  aoMudar: () => Promise<void>;
  aoApagar: () => void;
}) {
  const [nome, setNome] = useState(pessoa.nome);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => setNome(pessoa.nome), [pessoa.nome]);

  const mudar = async (mudancas: Record<string, unknown>, sucesso: string) => {
    setSalvando(true);
    try {
      const resposta = await fetch(`/api/pessoas/${encodeURIComponent(pessoa.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mudancas),
      });
      const dados = await resposta.json().catch(() => ({}));
      if (!resposta.ok) {
        toast.error(dados.error || "Não foi possível salvar.");
        return;
      }
      toast.success(sucesso);
      await aoMudar();
    } finally {
      setSalvando(false);
    }
  };

  const apagar = async () => {
    if (
      !window.confirm(
        `Apagar ${pessoa.nome}? Tudo o que foi registrado com ${pessoa.nome} sai junto, e as contas do mês saem da agenda. Os lançamentos de dinheiro nas suas contas ficam. Para só tirar dos seletores, use Arquivar.`
      )
    )
      return;
    const resposta = await fetch(`/api/pessoas/${encodeURIComponent(pessoa.id)}`, {
      method: "DELETE",
    });
    if (!resposta.ok) {
      toast.error("Não foi possível apagar.");
      return;
    }
    toast.success(`${pessoa.nome} saiu da lista`);
    aoApagar();
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base">Dados de {pessoa.nome}</CardTitle>
        <CardDescription>
          {pessoa.usuario_id ? (
            <>
              Vinculada à conta de {pessoa.nome_da_conta || "outra pessoa"} no app:{" "}
              <Badge variant="secondary">ela vê o que você registrou com ela</Badge>
            </>
          ) : (
            "Sem conta no app: só você vê estes valores."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="flex-1 space-y-1">
            <Label htmlFor="nome-da-pessoa">Nome</Label>
            <Input
              id="nome-da-pessoa"
              value={nome}
              maxLength={80}
              onChange={(e) => setNome(e.target.value)}
            />
          </div>
          <Button
            variant="outline"
            disabled={salvando || !nome.trim() || nome.trim() === pessoa.nome}
            onClick={() => mudar({ nome }, "Nome atualizado")}
          >
            Salvar nome
          </Button>
        </div>
        <div className="space-y-1">
          <Label>Conta no Pulo do Gato (opcional)</Label>
          <Select
            value={pessoa.usuario_id ?? SEM_VINCULO}
            onValueChange={(v) =>
              mudar(
                { usuario_id: v === SEM_VINCULO ? null : v },
                v === SEM_VINCULO ? "Vínculo removido" : "Conta vinculada"
              )
            }
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={SEM_VINCULO}>Sem conta no app</SelectItem>
              {conexoes.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Só aparecem suas conexões. Vincular é opcional e não muda os valores.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={salvando}
            onClick={() =>
              mudar(
                { ativa: !pessoa.ativa },
                pessoa.ativa ? `${pessoa.nome} arquivada` : `${pessoa.nome} voltou para a lista`
              )
            }
          >
            {pessoa.ativa ? "Arquivar" : "Desarquivar"}
          </Button>
          <Button variant="destructive" disabled={salvando} onClick={apagar}>
            Apagar
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
