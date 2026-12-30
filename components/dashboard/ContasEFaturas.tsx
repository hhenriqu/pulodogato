import { Banknote, Landmark, PiggyBank, TrendingUp } from "lucide-react";
import { CartaoDoPainel, LinkDoRodape } from "@/components/dashboard/CartaoDoPainel";
import { BancoBadge } from "@/components/ds/BancoBadge";
import { cn } from "@/lib/utils";

/** A conta como /api/financial-accounts devolve (so o que este cartao le). */
export interface ContaDoCartao {
  id: string;
  name: string;
  account_type: string;
  current_balance: number | string;
}

/**
 * A COR E A SIGLA DA INSTITUICAO, pelo nome que a pessoa deu a conta.
 *
 * E um palpite pelo nome ("Nubank", "C6", "Inter"...), e so serve de marca
 * visual -- nao decide nada. Conta sem instituicao reconhecida cai no icone do
 * tipo dela (banco, dinheiro, investimento) sobre o azul do app.
 *
 * As cores das marcas sao fixas de proposito: e a cor do banco, nao do tema.
 */
const MARCAS: { padrao: RegExp; sigla: string; fundo: string; texto: string }[] = [
  { padrao: /nu\s?bank|\bnu\b/i, sigla: "nu", fundo: "#820AD1", texto: "#FFFFFF" },
  { padrao: /\bc6\b/i, sigla: "C6", fundo: "#1F1F1F", texto: "#F2D27A" },
  { padrao: /\binter\b/i, sigla: "in", fundo: "#FF7A00", texto: "#FFFFFF" },
  { padrao: /ita[uú]/i, sigla: "it", fundo: "#EC7000", texto: "#FFFFFF" },
  { padrao: /bradesco/i, sigla: "bd", fundo: "#CC092F", texto: "#FFFFFF" },
  { padrao: /santander/i, sigla: "st", fundo: "#EC0000", texto: "#FFFFFF" },
  { padrao: /banco do brasil|\bbb\b/i, sigla: "BB", fundo: "#FCFC30", texto: "#1E3A8A" },
  { padrao: /caixa/i, sigla: "cx", fundo: "#005CA9", texto: "#FFFFFF" },
  { padrao: /mercado\s?pago/i, sigla: "mp", fundo: "#00B1EA", texto: "#FFFFFF" },
  { padrao: /picpay/i, sigla: "pp", fundo: "#11C76F", texto: "#FFFFFF" },
  { padrao: /xp\b/i, sigla: "XP", fundo: "#111111", texto: "#FFFFFF" },
  { padrao: /btg/i, sigla: "btg", fundo: "#0B2341", texto: "#FFFFFF" },
];

function marcaDa(nome: string) {
  return MARCAS.find((m) => m.padrao.test(nome)) ?? null;
}

function IconeDaConta({ conta }: { conta: ContaDoCartao }) {
  const marca = marcaDa(conta.name);
  if (marca) {
    return (
      <span
        aria-hidden="true"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[11px] font-extrabold"
        style={{ backgroundColor: marca.fundo, color: marca.texto }}
      >
        {marca.sigla}
      </span>
    );
  }
  const Icone =
    conta.account_type === "cash"
      ? Banknote
      : conta.account_type === "investment"
        ? TrendingUp
        : conta.account_type === "savings"
          ? PiggyBank
          : Landmark;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]",
        conta.account_type === "cash"
          ? "bg-success-soft text-success"
          : "bg-primary-soft text-primary"
      )}
    >
      <Icone className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Quantas linhas cabem no cartao; o resto fica para "Ver todas as contas". */
const MAXIMO = 6;

/**
 * "CONTAS & CARTÕES" DO INICIO (reformulacao 12/2026).
 *
 * Contas de dinheiro em cima, divisoria com o micro-titulo CARTÕES e os
 * cartoes embaixo, com o selo do banco. A pilula "Faturas" soma o que os
 * cartoes devem hoje (`current_balance` de cada cartao, o mesmo numero da
 * linha). O saldo em conta do periodo saiu daqui para o rodape do "Fluxo do
 * mês" -- `saldoEmConta`/`tituloDoSaldo`/`notaDoSaldo` continuam aceitos para
 * nao quebrar quem chama, e a nota vira a dica do titulo.
 */
export function ContasEFaturas({
  contas,
  notaDoSaldo,
  notaDaLista,
  moeda,
}: {
  contas: readonly ContaDoCartao[];
  saldoEmConta?: number | null;
  tituloDoSaldo?: string;
  notaDoSaldo?: string;
  notaDaLista: string;
  moeda: (valor: number) => string;
}) {
  const ehCartao = (c: ContaDoCartao) => c.account_type === "credit_card";
  const dinheiro = contas.filter((c) => !ehCartao(c));
  const cartoes = contas.filter(ehCartao);
  const visiveis = [...dinheiro, ...cartoes].slice(0, MAXIMO);
  const contasVisiveis = visiveis.filter((c) => !ehCartao(c));
  const cartoesVisiveis = visiveis.filter(ehCartao);
  const sobram = contas.length - visiveis.length;
  const faturas = cartoes.reduce((s, c) => s + Number(c.current_balance ?? 0), 0);

  const linha = (conta: ContaDoCartao) => {
    const valor = Number(conta.current_balance ?? 0);
    return (
      <li key={conta.id} className="flex items-center gap-3 py-1.5">
        {ehCartao(conta) ? (
          <BancoBadge nome={conta.name} />
        ) : (
          <IconeDaConta conta={conta} />
        )}
        <span className="min-w-0 flex-1 break-words text-sm font-medium">
          {conta.name}
        </span>
        <span
          className={cn(
            "shrink-0 text-sm font-semibold tabular-nums",
            valor < 0 && !ehCartao(conta) && "text-destructive"
          )}
        >
          {moeda(valor)}
        </span>
      </li>
    );
  };

  return (
    <CartaoDoPainel
      titulo="Contas & Cartões"
      extra={<LinkDoRodape href="/dashboard/contas">Gerenciar</LinkDoRodape>}
      rodape={
        <p className="text-[11px] text-muted-foreground" title={notaDoSaldo}>
          {notaDaLista}
          {sobram > 0 && (
            <>
              {" · "}
              <a href="/dashboard/contas" className="font-medium text-primary hover:underline">
                +{sobram} {sobram === 1 ? "conta" : "contas"}
              </a>
            </>
          )}
        </p>
      }
    >
      {cartoes.length > 0 && (
        <span className="mb-2 inline-flex items-center rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground tabular-nums">
          Faturas:&nbsp;
          <span className="font-semibold text-foreground">{moeda(faturas)}</span>
        </span>
      )}
      {visiveis.length > 0 ? (
        <>
          {contasVisiveis.length > 0 && <ul>{contasVisiveis.map(linha)}</ul>}
          {cartoesVisiveis.length > 0 && (
            <>
              <p className="mb-1 mt-2 border-t border-divisoria pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Cartões
              </p>
              <ul>{cartoesVisiveis.map(linha)}</ul>
            </>
          )}
        </>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">
          Nenhuma conta cadastrada ainda.
        </p>
      )}
    </CartaoDoPainel>
  );
}
