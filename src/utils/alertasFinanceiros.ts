/**
 * Utilitários e regras de negócio para geração dos Alertas Automáticos do Administrador
 *
 * Requisitos:
 * a) Vencendo nos próximos 5 dias (0 a 5 dias), contas a receber e a pagar, com data, descrição, valor e cliente/fornecedor.
 * b) Em atraso (vencimento < hoje e pendente), com destaque para as mais antigas primeiro e dias de atraso.
 * c) Caixa baixo quando o saldo projetado dos próximos 7 dias ficar abaixo do valor mínimo configurado.
 */

import type { ContaPagar, ContaReceber } from '@/types/financeiro'
import { calcularUrgenciaConta } from '@/utils/datasFinanceiras'

export type TipoAlerta = 'vencimento' | 'atraso' | 'caixa_baixo'
export type SeveridadeAlerta = 'info' | 'aviso' | 'perigo'

export interface ItemAlertaTitulo {
  id: string
  tipoOperacao: 'receber' | 'pagar'
  descricao: string
  entidadeNome: string // Cliente ou Fornecedor
  dataVencimento: string
  valor: number
  diasDiferenca: number // Para vencimento: 0 a 5. Para atraso: dias em atraso (positivo)
  setor?: string
  linkDestino: string // Rota de destino (/contas-receber ou /contas-pagar)
}

export interface AlertaCaixaBaixoInfo {
  ativo: boolean // Se valor mínimo configurado > 0
  configurado: boolean // se foi definido valor > 0
  valorMinimo: number
  entradasPrevistas7d: number
  saidasPrevistas7d: number
  saldoProjetado7d: number
  saldoAtualPeriodo?: number
  diferenca: number // saldoProjetado - valorMinimo (se negativo, quanto está abaixo)
  disparado: boolean // true se configurado && saldoProjetado < valorMinimo
}

export interface ResumoAlertasFinanceiros {
  // Alertas do tipo (a): Vencendo nos próximos 5 dias
  vencendo5Dias: {
    itens: ItemAlertaTitulo[]
    totalReceber: number
    totalPagar: number
    totalGeral: number
    qtdReceber: number
    qtdPagar: number
    qtdTotal: number
  }
  // Alertas do tipo (b): Em atraso (mais antigas primeiro)
  emAtraso: {
    itens: ItemAlertaTitulo[]
    totalReceber: number
    totalPagar: number
    totalGeral: number
    qtdReceber: number
    qtdPagar: number
    qtdTotal: number
    maiorAtrasoDias: number
  }
  // Alerta do tipo (c): Caixa baixo nos próximos 7 dias
  caixaBaixo: AlertaCaixaBaixoInfo
  // Totalizadores gerais
  totalAlertasCriticos: number
  totalGeralAlertas: number
}

/**
 * Obtém o valor pendente real de uma conta a receber (considera saldo_restante de baixa parcial)
 */
export function obterSaldoPendenteReceber(conta: Partial<ContaReceber>): number {
  if (conta.saldo_restante !== undefined && conta.saldo_restante !== null) {
    return Number(conta.saldo_restante)
  }
  return Number(conta.valor || 0)
}

/**
 * Obtém o valor pendente real de uma conta a pagar
 */
export function obterSaldoPendentePagar(conta: Partial<ContaPagar>): number {
  return Number(conta.valor || 0)
}

/**
 * Calcula a lista de títulos vencendo nos próximos 5 dias (hoje até hoje + 5 dias), ordenados do vencimento mais próximo ao mais distante.
 */
export function calcularTitulosVencendo5Dias(
  contasReceberPendentes: ContaReceber[],
  contasPagarPendentes: ContaPagar[],
  dataBase: Date = new Date(),
): {
  itens: ItemAlertaTitulo[]
  totalReceber: number
  totalPagar: number
  totalGeral: number
  qtdReceber: number
  qtdPagar: number
  qtdTotal: number
} {
  const itens: ItemAlertaTitulo[] = []
  let totalReceber = 0
  let totalPagar = 0
  let qtdReceber = 0
  let qtdPagar = 0

  // 1. Processar contas a receber
  for (const cr of contasReceberPendentes) {
    if (!cr.data_vencimento) continue
    const urg = calcularUrgenciaConta(cr.data_vencimento, dataBase)
    // Janela de 0 a 5 dias (hoje a hoje + 5 dias)
    if (urg.dias >= 0 && urg.dias <= 5) {
      const valor = obterSaldoPendenteReceber(cr)
      totalReceber += valor
      qtdReceber++
      itens.push({
        id: `cr_${cr.id}`,
        tipoOperacao: 'receber',
        descricao: cr.descricao || 'Título a Receber',
        entidadeNome: cr.expand?.cliente?.nome || cr.origem || 'Cliente Não Informado',
        dataVencimento: cr.data_vencimento,
        valor,
        diasDiferenca: urg.dias,
        setor: cr.setor,
        linkDestino: '/contas-receber',
      })
    }
  }

  // 2. Processar contas a pagar
  for (const cp of contasPagarPendentes) {
    if (!cp.data_vencimento) continue
    const urg = calcularUrgenciaConta(cp.data_vencimento, dataBase)
    if (urg.dias >= 0 && urg.dias <= 5) {
      const valor = obterSaldoPendentePagar(cp)
      totalPagar += valor
      qtdPagar++
      itens.push({
        id: `cp_${cp.id}`,
        tipoOperacao: 'pagar',
        descricao: cp.descricao || 'Conta a Pagar',
        entidadeNome: cp.expand?.fornecedor?.nome || cp.origem || 'Fornecedor Não Informado',
        dataVencimento: cp.data_vencimento,
        valor,
        diasDiferenca: urg.dias,
        setor: cp.setor,
        linkDestino: '/contas-pagar',
      })
    }
  }

  // Ordenar por data de vencimento crescente (os que vencem primeiro vêm na frente)
  itens.sort((a, b) => {
    const cmpData = a.dataVencimento.localeCompare(b.dataVencimento)
    if (cmpData !== 0) return cmpData
    return b.valor - a.valor
  })

  return {
    itens,
    totalReceber,
    totalPagar,
    totalGeral: totalReceber + totalPagar,
    qtdReceber,
    qtdPagar,
    qtdTotal: qtdReceber + qtdPagar,
  }
}

/**
 * Calcula a lista de títulos em atraso (vencimento < hoje e pendentes), com destaque para as mais antigas primeiro.
 */
export function calcularTitulosEmAtraso(
  contasReceberPendentes: ContaReceber[],
  contasPagarPendentes: ContaPagar[],
  dataBase: Date = new Date(),
): {
  itens: ItemAlertaTitulo[]
  totalReceber: number
  totalPagar: number
  totalGeral: number
  qtdReceber: number
  qtdPagar: number
  qtdTotal: number
  maiorAtrasoDias: number
} {
  const itens: ItemAlertaTitulo[] = []
  let totalReceber = 0
  let totalPagar = 0
  let qtdReceber = 0
  let qtdPagar = 0
  let maiorAtrasoDias = 0

  // 1. Processar contas a receber em atraso
  for (const cr of contasReceberPendentes) {
    if (!cr.data_vencimento) continue
    const urg = calcularUrgenciaConta(cr.data_vencimento, dataBase)
    if (urg.status === 'vencida') {
      const valor = obterSaldoPendenteReceber(cr)
      const diasAtraso = urg.diasAbs
      if (diasAtraso > maiorAtrasoDias) {
        maiorAtrasoDias = diasAtraso
      }
      totalReceber += valor
      qtdReceber++
      itens.push({
        id: `cr_${cr.id}`,
        tipoOperacao: 'receber',
        descricao: cr.descricao || 'Título a Receber',
        entidadeNome: cr.expand?.cliente?.nome || cr.origem || 'Cliente Não Informado',
        dataVencimento: cr.data_vencimento,
        valor,
        diasDiferenca: diasAtraso,
        setor: cr.setor,
        linkDestino: '/contas-receber',
      })
    }
  }

  // 2. Processar contas a pagar em atraso
  for (const cp of contasPagarPendentes) {
    if (!cp.data_vencimento) continue
    const urg = calcularUrgenciaConta(cp.data_vencimento, dataBase)
    if (urg.status === 'vencida') {
      const valor = obterSaldoPendentePagar(cp)
      const diasAtraso = urg.diasAbs
      if (diasAtraso > maiorAtrasoDias) {
        maiorAtrasoDias = diasAtraso
      }
      totalPagar += valor
      qtdPagar++
      itens.push({
        id: `cp_${cp.id}`,
        tipoOperacao: 'pagar',
        descricao: cp.descricao || 'Conta a Pagar',
        entidadeNome: cp.expand?.fornecedor?.nome || cp.origem || 'Fornecedor Não Informado',
        dataVencimento: cp.data_vencimento,
        valor,
        diasDiferenca: diasAtraso,
        setor: cp.setor,
        linkDestino: '/contas-pagar',
      })
    }
  }

  // Ordenar com destaque para as mais antigas primeiro (data de vencimento mais remota primeiro)
  itens.sort((a, b) => {
    const cmpData = a.dataVencimento.localeCompare(b.dataVencimento)
    if (cmpData !== 0) return cmpData
    return b.valor - a.valor
  })

  return {
    itens,
    totalReceber,
    totalPagar,
    totalGeral: totalReceber + totalPagar,
    qtdReceber,
    qtdPagar,
    qtdTotal: qtdReceber + qtdPagar,
    maiorAtrasoDias,
  }
}

/**
 * Calcula a projeção de liquidez dos próximos 7 dias corridos (a partir de hoje até hoje + 7 dias)
 * e avalia se o saldo projetado (entradas previstas − saídas previstas) fica abaixo do valor mínimo configurado.
 */
export function calcularAlertaCaixaBaixo(
  contasReceberPendentes: ContaReceber[],
  contasPagarPendentes: ContaPagar[],
  valorMinimoConfigurado: number | null | undefined,
  saldoAtualPeriodo = 0,
  dataBase: Date = new Date(),
): AlertaCaixaBaixoInfo {
  const valorMin =
    typeof valorMinimoConfigurado === 'number' &&
    !isNaN(valorMinimoConfigurado) &&
    valorMinimoConfigurado > 0
      ? valorMinimoConfigurado
      : 0

  let entradasPrevistas7d = 0
  let saidasPrevistas7d = 0

  // 1. Entradas previstas nos próximos 7 dias (0 a 7 dias)
  for (const cr of contasReceberPendentes) {
    if (!cr.data_vencimento) continue
    const urg = calcularUrgenciaConta(cr.data_vencimento, dataBase)
    if (urg.dias >= 0 && urg.dias <= 7) {
      entradasPrevistas7d += obterSaldoPendenteReceber(cr)
    }
  }

  // 2. Saídas previstas nos próximos 7 dias (0 a 7 dias)
  for (const cp of contasPagarPendentes) {
    if (!cp.data_vencimento) continue
    const urg = calcularUrgenciaConta(cp.data_vencimento, dataBase)
    if (urg.dias >= 0 && urg.dias <= 7) {
      saidasPrevistas7d += obterSaldoPendentePagar(cp)
    }
  }

  // Saldo projetado do fluxo líquido dos 7 dias corridos
  // (Entradas previstas − Saídas previstas)
  const saldoProjetado7d = entradasPrevistas7d - saidasPrevistas7d

  const configurado = valorMin > 0
  const disparado = configurado && saldoProjetado7d < valorMin
  const diferenca = saldoProjetado7d - valorMin

  return {
    ativo: configurado,
    configurado,
    valorMinimo: valorMin,
    entradasPrevistas7d,
    saidasPrevistas7d,
    saldoProjetado7d,
    saldoAtualPeriodo,
    diferenca,
    disparado,
  }
}

/**
 * Consolida todos os alertas financeiros para o Administrador
 */
export function calcularTodosAlertas(params: {
  contasReceberPendentes: ContaReceber[]
  contasPagarPendentes: ContaPagar[]
  valorMinimoCaixa: number | null | undefined
  saldoAtualPeriodo?: number
  dataBase?: Date
}): ResumoAlertasFinanceiros {
  const dataRef = params.dataBase || new Date()

  const vencendo5Dias = calcularTitulosVencendo5Dias(
    params.contasReceberPendentes,
    params.contasPagarPendentes,
    dataRef,
  )

  const emAtraso = calcularTitulosEmAtraso(
    params.contasReceberPendentes,
    params.contasPagarPendentes,
    dataRef,
  )

  const caixaBaixo = calcularAlertaCaixaBaixo(
    params.contasReceberPendentes,
    params.contasPagarPendentes,
    params.valorMinimoCaixa,
    params.saldoAtualPeriodo,
    dataRef,
  )

  const totalAlertasCriticos = (emAtraso.qtdTotal > 0 ? 1 : 0) + (caixaBaixo.disparado ? 1 : 0)
  const totalGeralAlertas =
    (vencendo5Dias.qtdTotal > 0 ? 1 : 0) +
    (emAtraso.qtdTotal > 0 ? 1 : 0) +
    (caixaBaixo.disparado ? 1 : 0)

  return {
    vencendo5Dias,
    emAtraso,
    caixaBaixo,
    totalAlertasCriticos,
    totalGeralAlertas,
  }
}
