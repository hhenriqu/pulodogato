"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * O SELETOR DE MES EM PORTUGUES (avaliacao de UX, 12/2026).
 *
 * Substitui o `<input type="month">`. O nativo escreve o mes no idioma do
 * NAVEGADOR, nao no do app: no Chrome em ingles a tela de Cartoes dizia
 * "December 2026" no meio de tudo em portugues, e no Safari do iPhone o
 * controle abria uma roda de datas inteira para escolher um mes.
 *
 * Mesmo contrato do nativo -- `value` e `onChange` em "AAAA-MM" -- para trocar
 * um pelo outro sem mexer em quem le o valor. As setas andam um mes; e o mesmo
 * desenho "‹ dezembro de 2026 ›" do seletor de periodo do cabecalho.
 */
const MESES = [
  "janeiro",
  "fevereiro",
  "março",
  "abril",
  "maio",
  "junho",
  "julho",
  "agosto",
  "setembro",
  "outubro",
  "novembro",
  "dezembro",
];

export function rotuloDoMes(valor: string): string {
  const [ano, mes] = valor.split("-").map(Number);
  if (!ano || !mes || mes < 1 || mes > 12) return valor;
  return `${MESES[mes - 1]} de ${ano}`;
}

export function somarMeses(valor: string, meses: number): string {
  const [ano, mes] = valor.split("-").map(Number);
  if (!ano || !mes) return valor;
  const total = ano * 12 + (mes - 1) + meses;
  const novoAno = Math.floor(total / 12);
  const novoMes = (total % 12) + 1;
  return `${novoAno}-${String(novoMes).padStart(2, "0")}`;
}

export function SeletorDeMes({
  id,
  value,
  onChange,
  className,
}: {
  id?: string;
  value: string;
  onChange: (valor: string) => void;
  className?: string;
}) {
  return (
    <div
      id={id}
      role="group"
      data-mes={value}
      className={cn(
        "inline-flex h-9 items-center rounded-[10px] border bg-card",
        className
      )}
    >
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-[10px]"
        aria-label="Mês anterior"
        onClick={() => onChange(somarMeses(value, -1))}
      >
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span
        aria-live="polite"
        className="inline-block min-w-[8.5rem] px-1 text-center text-sm font-semibold tabular-nums first-letter:uppercase"
      >
        {rotuloDoMes(value)}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-9 w-9 rounded-[10px]"
        aria-label="Próximo mês"
        onClick={() => onChange(somarMeses(value, 1))}
      >
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
