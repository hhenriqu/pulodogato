import {
  ArrowLeftRight,
  Baby,
  BookOpen,
  Car,
  CreditCard,
  Dumbbell,
  Droplet,
  Flame,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  Heart,
  Home,
  Landmark,
  LucideIcon,
  PawPrint,
  PiggyBank,
  Plane,
  Receipt,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Stethoscope,
  Tag,
  TrendingUp,
  Tv,
  Users,
  UtensilsCrossed,
  Wallet,
  Wifi,
  Wrench,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";

export type TomPastel =
  | "azul"
  | "indigo"
  | "ambar"
  | "verde"
  | "rosa"
  | "coral"
  | "violeta"
  | "ceu"
  | "ardosia";

/** Classes de fundo + texto de cada tom pastel (tokens `pastel-*`). */
export const CLASSE_DO_TOM: Record<TomPastel, string> = {
  azul: "bg-pastel-azul text-pastel-azul-foreground",
  indigo: "bg-pastel-indigo text-pastel-indigo-foreground",
  ambar: "bg-pastel-ambar text-pastel-ambar-foreground",
  verde: "bg-pastel-verde text-pastel-verde-foreground",
  rosa: "bg-pastel-rosa text-pastel-rosa-foreground",
  coral: "bg-pastel-coral text-pastel-coral-foreground",
  violeta: "bg-pastel-violeta text-pastel-violeta-foreground",
  ceu: "bg-pastel-ceu text-pastel-ceu-foreground",
  ardosia: "bg-pastel-ardosia text-pastel-ardosia-foreground",
};

/**
 * Palavra-chave do nome -> icone Lucide + tom. A ordem importa: a primeira
 * regra que casa vence ("Recebimento de grupo" e grupo antes de ser receita).
 * Nunca emoji: emoji so aparece quando faz parte do nome digitado.
 */
const REGRAS: [RegExp, LucideIcon, TomPastel][] = [
  [/fatura|cart[aã]o/i, CreditCard, "ardosia"],
  [/transfer/i, ArrowLeftRight, "azul"],
  [/grupo|acerto|rateio|divis/i, Users, "indigo"],
  [/[aá]gua|saneamento|sabesp/i, Droplet, "ceu"],
  [/energia|\bluz\b|el[eé]tric/i, Zap, "ambar"],
  [/\bg[aá]s\b|botij/i, Flame, "coral"],
  [/internet|wi-?fi|banda larga/i, Wifi, "ceu"],
  [/celular|telefon|\bvivo\b|\bclaro\b|\btim\b/i, Smartphone, "azul"],
  [/streaming|netflix|spotify|assinatura|\btv\b/i, Tv, "violeta"],
  [/alugu|condom|iptu|moradia|\bcasa\b/i, Home, "indigo"],
  [/educa|escola|faculdade|curso|usf|mensalidade/i, GraduationCap, "azul"],
  [/livro|leitura/i, BookOpen, "azul"],
  [/sa[uú]de|terapia|psic|m[eé]dic|consulta|exame/i, Heart, "rosa"],
  [/farm[aá]cia|rem[eé]dio|hospital|plano de sa/i, Stethoscope, "rosa"],
  [/academia|esporte|fitness/i, Dumbbell, "verde"],
  [/presente|gift|anivers/i, Gift, "violeta"],
  [/sal[aá]rio|contracheque|holerite|pagamento recebido/i, Landmark, "verde"],
  [/rendimento|investim|dividend|juros|aplica/i, TrendingUp, "verde"],
  [/poupan|reserva|meta/i, PiggyBank, "verde"],
  [/reembolso|empr[eé]stimo|mybank/i, HandCoins, "verde"],
  [/mercado|supermerc|feira|hortifruti|atacad/i, ShoppingCart, "verde"],
  [/restaurante|alimenta|comida|lanche|ifood|padaria|refei/i, UtensilsCrossed, "coral"],
  [/combust|gasolina|posto|etanol/i, Fuel, "ambar"],
  [/transporte|uber|99|[oô]nibus|metr[oô]|carro|ve[ií]culo|estaciona|ped[aá]gio/i, Car, "ardosia"],
  [/viagem|passagem|hotel|a[eé]reo/i, Plane, "ceu"],
  [/roupa|vestu[aá]rio|cal[cç]ado/i, Shirt, "violeta"],
  [/compra|shopping|loja|magazine|amazon/i, ShoppingBag, "violeta"],
  [/pet|veterin|ra[cç][aã]o/i, PawPrint, "ambar"],
  [/beb[eê]|crian[cç]a|filh/i, Baby, "rosa"],
  [/beleza|sal[aã]o|est[eé]tica|cabel/i, Sparkles, "rosa"],
  [/manuten|reforma|conserto/i, Wrench, "ardosia"],
  [/imposto|taxa|tarifa|boleto|conta\b/i, Receipt, "ardosia"],
  [/receita|entrada/i, Wallet, "verde"],
];

const RESERVAS: [LucideIcon, TomPastel][] = [
  [Tag, "azul"],
  [Tag, "violeta"],
  [Tag, "verde"],
  [Tag, "ambar"],
  [Tag, "rosa"],
  [Tag, "ceu"],
];

function hash(texto: string): number {
  let h = 0;
  for (let i = 0; i < texto.length; i++) h = (h * 31 + texto.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** Icone e tom de um nome de categoria/lancamento. Puro, testavel. */
export function iconeDaCategoria(
  ...nomes: (string | null | undefined)[]
): { Icone: LucideIcon; tom: TomPastel } {
  const texto = nomes.filter(Boolean).join(" ");
  for (const [re, Icone, tom] of REGRAS) {
    if (re.test(texto)) return { Icone, tom };
  }
  const [Icone, tom] = RESERVAS[hash(texto || "?") % RESERVAS.length];
  return { Icone, tom };
}

/** Quadrado pastel 32x32 com o icone Lucide da categoria. */
export function CategoryIconBox({
  nome,
  nomeSecundario,
  icone,
  tom,
  tamanho = "md",
  className,
}: {
  /** Nome da categoria (ou do lancamento) usado para escolher o icone. */
  nome?: string | null;
  nomeSecundario?: string | null;
  icone?: LucideIcon;
  tom?: TomPastel;
  tamanho?: "sm" | "md" | "lg";
  className?: string;
}) {
  const escolhido = iconeDaCategoria(nome, nomeSecundario);
  const Icone = icone ?? escolhido.Icone;
  const cor = tom ?? escolhido.tom;
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-lg",
        tamanho === "sm" && "h-7 w-7",
        tamanho === "md" && "h-8 w-8",
        tamanho === "lg" && "h-10 w-10 rounded-xl",
        CLASSE_DO_TOM[cor],
        className
      )}
    >
      <Icone className={tamanho === "lg" ? "h-5 w-5" : "h-4 w-4"} strokeWidth={2} />
    </span>
  );
}
