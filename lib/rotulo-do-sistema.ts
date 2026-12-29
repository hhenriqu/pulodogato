/**
 * ACENTO NOS ROTULOS QUE O SISTEMA GEROU (reformulacao 12/2026).
 *
 * Algumas categorias padrao e as contas previstas geradas a partir delas foram
 * gravadas sem acento ("Agua", "Saude"). Isto corrige SO a palavra inteira que
 * bate com o dicionario abaixo -- texto que o usuario digitou com outras
 * palavras passa intacto, e "Aguardar" nao vira "Águardar".
 */
const COM_ACENTO: Record<string, string> = {
  agua: "Água",
  saude: "Saúde",
  educacao: "Educação",
  alimentacao: "Alimentação",
  salario: "Salário",
  transferencia: "Transferência",
  transferencias: "Transferências",
  cartao: "Cartão",
  cartoes: "Cartões",
  condominio: "Condomínio",
  previdencia: "Previdência",
  manutencao: "Manutenção",
  vestuario: "Vestuário",
  farmacia: "Farmácia",
  combustivel: "Combustível",
  servicos: "Serviços",
  servico: "Serviço",
  eletronicos: "Eletrônicos",
  veiculo: "Veículo",
  doacao: "Doação",
  doacoes: "Doações",
  emprestimo: "Empréstimo",
  investimento: "Investimento",
  pensao: "Pensão",
  agua_e_esgoto: "Água e esgoto",
};

export function comAcento(rotulo: string | null | undefined): string {
  if (!rotulo) return "";
  return rotulo.replace(/[A-Za-zÀ-ÿ]+/g, (palavra) => {
    const chave = palavra.toLowerCase();
    const certo = COM_ACENTO[chave];
    if (!certo) return palavra;
    // So troca quando a palavra veio SEM acento nenhum.
    if (palavra !== palavra.normalize("NFD").replace(/[\u0300-\u036f]/g, "")) {
      return palavra;
    }
    const primeiraMaiuscula = palavra[0] === palavra[0].toUpperCase();
    return primeiraMaiuscula ? certo : certo.toLowerCase();
  });
}
