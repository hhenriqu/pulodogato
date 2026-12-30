/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        border: "hsl(var(--border))",
        divisoria: "hsl(var(--divisoria))",
        faixa: "hsl(var(--faixa))",
        hero: {
          de: "hsl(var(--hero-de))",
          ate: "hsl(var(--hero-ate))",
          foreground: "hsl(var(--hero-foreground))",
        },
        dica: {
          DEFAULT: "hsl(var(--dica))",
          foreground: "hsl(var(--dica-foreground))",
        },
        atraso: {
          DEFAULT: "hsl(var(--atraso))",
          foreground: "hsl(var(--atraso-foreground))",
        },
        aviso: {
          DEFAULT: "hsl(var(--aviso))",
          foreground: "hsl(var(--aviso-foreground))",
        },
        banco: {
          nubank: "hsl(var(--banco-nubank))",
          c6: "hsl(var(--banco-c6))",
        },
        composicao: {
          fixo: "hsl(var(--composicao-fixo))",
          assinatura: "hsl(var(--composicao-assinatura))",
          parcelado: "hsl(var(--composicao-parcelado))",
          esporadico: "hsl(var(--composicao-esporadico))",
        },
        pastel: Object.fromEntries(
          ["azul", "indigo", "ambar", "verde", "rosa", "coral", "violeta", "ceu", "ardosia"].flatMap(
            (cor) => [
              [cor, `hsl(var(--pastel-${cor}))`],
              [`${cor}-foreground`, `hsl(var(--pastel-${cor}-foreground))`],
            ]
          )
        ),

        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          hover: "hsl(var(--primary-hover))",
          soft: "hsl(var(--primary-soft))",
          borda: "hsl(var(--primary-borda))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
          soft: "hsl(var(--success-soft))",
        },
        progress: "hsl(var(--progress))",
        alerta: {
          DEFAULT: "hsl(var(--alerta))",
          borda: "hsl(var(--alerta-borda))",
          foreground: "hsl(var(--alerta-foreground))",
        },
        coral: {
          DEFAULT: "hsl(var(--coral))",
          foreground: "hsl(var(--coral-foreground))",
        },
        contagem: {
          DEFAULT: "hsl(var(--contagem))",
          foreground: "hsl(var(--contagem-foreground))",
        },
        chart: {
          1: "hsl(var(--chart-1))",
          2: "hsl(var(--chart-2))",
          3: "hsl(var(--chart-3))",
          4: "hsl(var(--chart-4))",
          5: "hsl(var(--chart-5))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        info: {
          DEFAULT: "hsl(var(--info))",
          foreground: "hsl(var(--info-foreground))",
        },
        premium: {
          DEFAULT: "hsl(var(--premium))",
          foreground: "hsl(var(--premium-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
      },
      fontFamily: {
        // A fonte da UI inteira (Plus Jakarta Sans), carregada por next/font em
        // app/layout.tsx; a variavel cai na pilha do sistema se nao carregar.
        sans: ["var(--font-sans)", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        // Sombra difusa e muito leve dos cards do redesenho de 12/2026.
        // Reformulacao 12/2026: uma sombra so, difusa e bem leve.
        cartao: "0 4px 20px -2px rgb(15 23 42 / 0.04)",
        elevada: "0 8px 30px -6px rgb(15 23 42 / 0.12)",
        dica: "0 10px 30px -8px rgb(15 23 42 / 0.35)",
      },
      backgroundImage: {
        hero: "linear-gradient(135deg, hsl(var(--hero-de)) 0%, hsl(var(--hero-ate)) 100%)",
      },
      borderRadius: {
        lg: `var(--radius)`,
        md: `calc(var(--radius) - 2px)`,
        sm: "calc(var(--radius) - 4px)",
      },
    },
  },
  plugins: [require("@tailwindcss/forms")],
};
