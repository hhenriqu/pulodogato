import { Banknote, Landmark, PiggyBank, TrendingUp } from "lucide-react";
import { CartaoDoPainel, LinkDoRodape } from "@/components/dashboard/CartaoDoPainel";
import { NumeroIndisponivel } from "@/components/SemRede";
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
const MAXIMO = 5;

/**
 * "MINHAS CONTAS & FATURAS" na Visao Geral.
 *
 * O NUMERO GRANDE e o saldo em conta do periodo (lib/saldo-em-conta.ts) -- o
 * dinheiro fora do cartao --, com o rotulo que diz se ele e de hoje ou do fim
 * do periodo. A LISTA e o saldo de HOJE de cada conta, cartoes por ultimo e
 * separados: o saldo do cartao e divida, e misturar as duas listas fazia o
 * negativo do cartao parecer conta no vermelho.
 */
export function ContasEFaturas({
  contas,
  saldoEmConta,
  tituloDoSaldo,
  notaDoSaldo,
  notaDaLista,
  moeda,
}: {
  contas: readonly ContaDoCartao[];
  /** `null` = a rota nao respondeu: o numero vira "indisponivel", nao zero. */
  saldoEmConta: number | null;
  tituloDoSaldo: string;
  notaDoSaldo: string;
  /** "Saldo de hoje" ou "Saldo de hoje — não é do período escolhido". */
  notaDaLista: string;
  moeda: (valor: number) => string;
}) {
  const ehCartao = (c: ContaDoCartao) => c.account_type === "credit_card";
  const dinheiro = contas.filter((c) => !ehCartao(c));
  const cartoes = contas.filter(ehCartao);
  const visiveis = [...dinheiro, ...cartoes].slice(0, MAXIMO);
  const sobram = contas.length - visiveis.length;

  return (
    <CartaoDoPainel
      titulo="Minhas Contas & Faturas"
      rodape={
        <LinkDoRodape href="/dashboard/contas">
          {sobram > 0 ? `Ver todas as ${contas.length} contas` : "Ver todas as contas"}
        </LinkDoRodape>
      }
    >
      <p className="text-xs text-muted-foreground">{tituloDoSaldo}</p>
      <p
        className={cn(
          "text-2xl font-bold tracking-tight",
          saldoEmConta !== null && saldoEmConta < 0 && "text-destructive"
        )}
      >
        {saldoEmConta !== null ? (
          <>
            {moeda(saldoEmConta)}{" "}
            <span className="text-base font-semibold text-muted-foreground">em conta</span>
          </>
        ) : (
          <NumeroIndisponivel />
        )}
      </p>
      <p className="mt-0.5 text-xs text-muted-foreground">{notaDoSaldo}</p>

      {visiveis.length > 0 ? (
        <ul className="mt-4 space-y-3">
          {visiveis.map((conta, i) => {
            const valor = Number(conta.current_balance ?? 0);
            const primeiroCartao = ehCartao(conta) && (i === 0 || !ehCartao(visiveis[i - 1]));
            return (
              <li key={conta.id}>
                {primeiroCartao && i > 0 && (
                  <p className="mb-2 border-t pt-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Cartões de crédito
                  </p>
                )}
                <div className="flex items-center gap-3">
                  <IconeDaConta conta={conta} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">
                    {conta.name}
                  </span>
                  <span className="text-right">
                    <span
                      className={cn(
                        "block text-sm font-semibold",
                        valor < 0 && "text-destructive"
                      )}
                    >
                      {moeda(valor)}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {ehCartao(conta)
                        ? "Usado no cartão"
                        : valor < 0
                          ? "Saldo negativo"
                          : "Disponível"}
                    </span>
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-muted-foreground">
          Nenhuma conta cadastrada ainda.
        </p>
      )}
      <p className="mt-3 text-[11px] text-muted-foreground">{notaDaLista}</p>
    </CartaoDoPainel>
  );
}
