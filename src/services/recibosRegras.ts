/**
 * Utilitário para resolver o valor oficial de um recibo a partir de uma conta a receber.
 * Regra: Quando a conta possui `valor_recebido` maior que zero, utiliza o valor recebido/pago
 * (essencial para contas liquidadas com descontos, tarifas ou acréscimos).
 * Caso contrário, utiliza o valor nominal da conta como fallback.
 */
export function calcularValorReciboContaReceber(conta: {
  valor: number
  valor_recebido?: number | null
}): number {
  const numRecebido =
    conta.valor_recebido !== undefined && conta.valor_recebido !== null
      ? Number(conta.valor_recebido)
      : 0
  if (!isNaN(numRecebido) && numRecebido > 0) {
    return numRecebido
  }
  const valorNominal = Number(conta.valor || 0)
  return !isNaN(valorNominal) ? valorNominal : 0
}
