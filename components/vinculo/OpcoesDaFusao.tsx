"use client";

// ---------------------------------------------------------------------------
// AS DUAS OPCOES DA FUSAO (090), IGUAIS NOS DOIS DIALOGOS DO VINCULO
// ---------------------------------------------------------------------------
// "Trazer nome, categoria e grupo": o lancamento importado ("Pix Carlos...",
// Familia, sem grupo) passa a ser o Aluguel do grupo Casa. "Reconhecer da
// proxima vez": a conta fixa guarda o nome do lancamento como apelido, e a
// proxima importacao ja sabe o que ele e. As duas comecam marcadas porque e
// isso que "fundir" quer dizer; desmarcar volta ao vinculo de antes.
// ---------------------------------------------------------------------------

import { Switch } from "@/components/ui/switch";

export interface EscolhasDaFusao {
  adotar: boolean;
  lembrar: boolean;
}

export const FUSAO_PADRAO: EscolhasDaFusao = { adotar: true, lembrar: true };

/** O corpo que a rota `POST .../{id}/vincular` le. */
export function corpoDaFusao(transacaoId: string, escolhas: EscolhasDaFusao) {
  return {
    transaction_id: transacaoId,
    adotar_dados_da_prevista: escolhas.adotar,
    lembrar_apelido: escolhas.lembrar,
  };
}

export function OpcoesDaFusao({
  escolhas,
  aoMudar,
  desabilitado,
}: {
  escolhas: EscolhasDaFusao;
  aoMudar: (e: EscolhasDaFusao) => void;
  desabilitado?: boolean;
}) {
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm">
      <label className="flex items-start justify-between gap-3">
        <span>
          Trazer nome, categoria e grupo da conta prevista
          <span className="block text-xs text-muted-foreground">
            O lançamento mantém valor, data e conta; a divisão do grupo é refeita.
          </span>
        </span>
        <Switch
          checked={escolhas.adotar}
          disabled={desabilitado}
          onCheckedChange={(v) => aoMudar({ ...escolhas, adotar: Boolean(v) })}
        />
      </label>
      <label className="flex items-start justify-between gap-3">
        <span>
          Reconhecer este nome da próxima vez
          <span className="block text-xs text-muted-foreground">
            A conta fixa guarda o nome do lançamento, e a importação de extrato a reconhece.
          </span>
        </span>
        <Switch
          checked={escolhas.lembrar}
          disabled={desabilitado}
          onCheckedChange={(v) => aoMudar({ ...escolhas, lembrar: Boolean(v) })}
        />
      </label>
    </div>
  );
}
