/**
 * Utilitários e regras de negócio para a PROJEÇÃO DE FLUXO DE CAIXA do Administrador
 * Infolegis - React + Vite + TS + Tailwind
 *
 * Requisitos:
 * 1. Projeção para 30 e 60 dias com entradas previstas, saídas previstas e saldo projetado
 *    (saldo atual + entradas - saídas) ao final de cada período.
 * 2. Detalhamento SEMANAL dentro do período de 60 dias (semanas corridas de 7 dias a partir de hoje),
 *    mostrando: entradas, saídas, resultado da semana e saldo acumulado projetado ao fim da semana.
 * 3. Destaque visual/indicador para semanas com saldo acumulado projetado NEGATIVO.
 * 4. Considerar apenas títulos não quitados (pendentes ou em aberto; ignorar quitados/recebidos/pagos e renegociados).
 * 5. Respeitar baixas parciais de contas a receber usando saldo_restante (mesma regra de alertasFinanceiros).
 * 6. Ignorar lançamentos de vales automáticos e estornos conforme convenção do painel.
 */

import type { ContaPagar, ContaReceber } from '@/types/financeiro'
import { calcularUrgenciaConta, parseDataLocalZerada } from '@/utils/datasFinanceiras'
import { obterSaldoPendenteReceber, obterSaldoPendentePagar } from '@/utils/alertasFinanceiros'

export interface ItemProjecaoTitulo {
  id: string
  tipo: 'receber' | 'pagar'
  descricao: string
  entidadeNome: string
  dataVencimento: string
  valor: number
  diasAteVencimento: number
  setor?: string
  numeroSemana: number // 1 a 9 (semana em que vence)
}

export interface SemanaProjecao {
  numeroSemana: number // 1, 2, 3, ... (até 9 para cobrir 60 dias: 8 semanas de 7d + 1 de 4d)
  dataInicio: string // YYYY-MM-DD
  dataFim: string // YYYY-MM-DD
  rotulo: string // ex: "Semana 1 (15/10 a 21/10)"
  diasInicioFim: string // ex: "15/10 - 21/10"
  entradasPrevistas: number
  saidasPrevistas: number
  resultadoSemana: number // entradas - saidas da semana
  saldoAcumuladoProjetado: number // saldo inicial + somatório das semanas até esta
  saldoNegativo: boolean // true se saldoAcumuladoProjetado < 0
  qtdReceber: number
  qtdPagar: number
  titulosReceber: ItemProjecaoTitulo[]
  titulosPagar: ItemProjecaoTitulo[]
}

export interface ResumoPeriodoProjecao {
  dias: 30 | 60
  entradasPrevistas: number
  saidasPrevistas: number
  fluxoLiquidoPrevisto: number // entradas - saídas
  saldoProjetadoFinal: number // saldoAtual + entradas - saídas
  saldoNegativo: boolean // se saldoProjetadoFinal < 0
  qtdReceber: number
  qtdPagar: number
  qtdTotal: number
}

export interface ResultadoProjecaoFluxoCaixa {
  saldoAtualBase: number
  dataReferencia: string // YYYY-MM-DD
  projecao30Dias: ResumoPeriodoProjecao
  projecao60Dias: ResumoPeriodoProjecao
  semanas: SemanaProjecao[]
  totalSemanasNegativas: number
  primeiraSemanaNegativa: SemanaProjecao | null
  temSaldoNegativoNoPeriodo: boolean
  menorSaldoProjetado: {
    valor: number
    semanaNumero: number
    rotuloSemana: string
  }
}

/**
 * Formata um objeto Date para YYYY-MM-DD local
 */
export function formatarDataIso(data: Date): string {
  const y = data.getFullYear()
  const m = String(data.getMonth() + 1).padStart(2, '0')
  const d = String(data.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/**
 * Formata uma data local para exibição curta: DD/MM
 */
export function formatarDiaMesCurto(data: Date): string {
  const d = String(data.getDate()).padStart(2, '0')
  const m = String(data.getMonth() + 1).padStart(2, '0')
  return `${d}/${m}`
}

/**
 * Adiciona N dias corridos a uma data
 */
function adicionarDias(data: Date, dias: number): Date {
  const res = new Date(data.getFullYear(), data.getMonth(), data.getDate(), 0, 0, 0, 0)
  res.setDate(res.getDate() + dias)
  return res
}

/**
 * Determina se uma conta a receber é elegível para projeção de fluxo de caixa futuro.
 * Critérios rigorosos alinhados com o painel e os alertas:
 * - Deve ter data de vencimento válida
 * - Não deve ser vale nem estorno de vale
 * - Status deve ser pendente (não pode ser 'recebido' nem 'renegociada' nem 'cancelado')
 */
export function isContaReceberElegivelProjecao(conta: Partial<ContaReceber>): boolean {
  if (!conta.data_vencimento) return false
  if (conta.origem_vale) return false
  if (conta.tipo_lancamento === 'estorno_vale') return false

  const status = (conta.status || 'pendente').toLowerCase()
  if (
    status === 'recebido' ||
    status === 'renegociada' ||
    status === 'cancelada' ||
    status === 'cancelado'
  ) {
    return false
  }

  return true
}

/**
 * Determina se uma conta a pagar é elegível para projeção de fluxo de caixa futuro.
 * Critérios rigorosos alinhados com o painel e os alertas:
 * - Deve ter data de vencimento válida
 * - Não deve ser vale/adiantamento operacional
 * - Status deve ser pendente (não pode ser 'pago' nem 'cancelado')
 */
export function isContaPagarElegivelProjecao(conta: Partial<ContaPagar>): boolean {
  if (!conta.data_vencimento) return false
  if (conta.origem_vale) return false
  if (conta.tipo_lancamento === 'vale_adiantamento') return false
  if (conta.tipo_saida === 'vale' || conta.tipo_saida === 'adiantamento') return false

  const status = (conta.status || 'pendente').toLowerCase()
  if (status === 'pago' || status === 'cancelada' || status === 'cancelado') {
    return false
  }

  return true
}

export interface ParametrosCalculoProjecao {
  contasReceber: ContaReceber[]
  contasPagar: ContaPagar[]
  saldoAtual: number
  dataBase?: Date
}

/**
 * Calcula a projeção completa de fluxo de caixa para 30 e 60 dias com quebra semanal corrida.
 */
export function calcularProjecaoFluxoCaixa(
  params: ParametrosCalculoProjecao,
): ResultadoProjecaoFluxoCaixa {
  const dataRef = params.dataBase ? new Date(params.dataBase) : new Date()
  const dataBaseLimpa = new Date(
    dataRef.getFullYear(),
    dataRef.getMonth(),
    dataRef.getDate(),
    0,
    0,
    0,
    0,
  )
  const saldoAtualBase = Number(params.saldoAtual || 0)

  // 1. Filtrar títulos elegíveis futuros (vencendo entre hoje e hoje + 60 dias)
  const titulosReceber60: Array<ItemProjecaoTitulo & { contaOriginal: ContaReceber }> = []
  const titulosPagar60: Array<ItemProjecaoTitulo & { contaOriginal: ContaPagar }> = []

  for (const cr of params.contasReceber) {
    if (!isContaReceberElegivelProjecao(cr)) continue
    const urg = calcularUrgenciaConta(cr.data_vencimento, dataBaseLimpa)
    // Janela futura: 0 a 60 dias corridos
    if (urg.dias >= 0 && urg.dias <= 60) {
      const valor = obterSaldoPendenteReceber(cr)
      if (valor <= 0) continue

      // Determinar semana (1 a 9)
      const numeroSemana = Math.floor(urg.dias / 7) + 1

      titulosReceber60.push({
        id: `cr_${cr.id}`,
        tipo: 'receber',
        descricao: cr.descricao || 'Título a Receber',
        entidadeNome: cr.expand?.cliente?.nome || cr.origem || 'Cliente Não Informado',
        dataVencimento: cr.data_vencimento,
        valor,
        diasAteVencimento: urg.dias,
        setor: cr.setor,
        numeroSemana,
        contaOriginal: cr,
      })
    }
  }

  for (const cp of params.contasPagar) {
    if (!isContaPagarElegivelProjecao(cp)) continue
    const urg = calcularUrgenciaConta(cp.data_vencimento, dataBaseLimpa)
    if (urg.dias >= 0 && urg.dias <= 60) {
      const valor = obterSaldoPendentePagar(cp)
      if (valor <= 0) continue

      const numeroSemana = Math.floor(urg.dias / 7) + 1

      titulosPagar60.push({
        id: `cp_${cp.id}`,
        tipo: 'pagar',
        descricao: cp.descricao || 'Conta a Pagar',
        entidadeNome: cp.expand?.fornecedor?.nome || cp.origem || 'Fornecedor Não Informado',
        dataVencimento: cp.data_vencimento,
        valor,
        diasAteVencimento: urg.dias,
        setor: cp.setor,
        numeroSemana,
        contaOriginal: cp,
      })
    }
  }

  // 2. Resumos para 30 dias e 60 dias
  const titulosReceber30 = titulosReceber60.filter((t) => t.diasAteVencimento <= 30)
  const titulosPagar30 = titulosPagar60.filter((t) => t.diasAteVencimento <= 30)

  const entradas30 = titulosReceber30.reduce((acc, t) => acc + t.valor, 0)
  const saidas30 = titulosPagar30.reduce((acc, t) => acc + t.valor, 0)
  const fluxoLiquido30 = entradas30 - saidas30
  const saldoFinal30 = saldoAtualBase + fluxoLiquido30

  const projecao30Dias: ResumoPeriodoProjecao = {
    dias: 30,
    entradasPrevistas: entradas30,
    saidasPrevistas: saidas30,
    fluxoLiquidoPrevisto: fluxoLiquido30,
    saldoProjetadoFinal: saldoFinal30,
    saldoNegativo: saldoFinal30 < 0,
    qtdReceber: titulosReceber30.length,
    qtdPagar: titulosPagar30.length,
    qtdTotal: titulosReceber30.length + titulosPagar30.length,
  }

  const entradas60 = titulosReceber60.reduce((acc, t) => acc + t.valor, 0)
  const saidas60 = titulosPagar60.reduce((acc, t) => acc + t.valor, 0)
  const fluxoLiquido60 = entradas60 - saidas60
  const saldoFinal60 = saldoAtualBase + fluxoLiquido60

  const projecao60Dias: ResumoPeriodoProjecao = {
    dias: 60,
    entradasPrevistas: entradas60,
    saidasPrevistas: saidas60,
    fluxoLiquidoPrevisto: fluxoLiquido60,
    saldoProjetadoFinal: saldoFinal60,
    saldoNegativo: saldoFinal60 < 0,
    qtdReceber: titulosReceber60.length,
    qtdPagar: titulosPagar60.length,
    qtdTotal: titulosReceber60.length + titulosPagar60.length,
  }

  // 3. Montagem das semanas corridas cobrindo os 60 dias (9 blocos de até 7 dias)
  // Semana 1: d0 a d6 (7 dias)
  // Semana 2: d7 a d13 (7 dias)
  // ...
  // Semana 8: d49 a d55 (7 dias)
  // Semana 9: d56 a d60 (5 dias: d56, 57, 58, 59, 60)
  const semanas: SemanaProjecao[] = []
  let saldoAcumulado = saldoAtualBase

  let totalSemanasNegativas = 0
  let primeiraSemanaNegativa: SemanaProjecao | null = null

  let menorSaldoValor = saldoFinal60
  let menorSaldoSemanaNum = 0
  let menorSaldoRotulo = ''

  const TOTAL_SEMANAS = 9

  for (let s = 1; s <= TOTAL_SEMANAS; s++) {
    const offsetInicio = (s - 1) * 7
    // A última semana vai até o dia 60 (offsetFim = 60)
    const offsetFim = Math.min(s * 7 - 1, 60)

    const dtInicio = adicionarDias(dataBaseLimpa, offsetInicio)
    const dtFim = adicionarDias(dataBaseLimpa, offsetFim)

    const dtInicioIso = formatarDataIso(dtInicio)
    const dtFimIso = formatarDataIso(dtFim)

    const rotuloCurto = `${formatarDiaMesCurto(dtInicio)} a ${formatarDiaMesCurto(dtFim)}`
    const rotuloCompleto = `Semana ${s} (${rotuloCurto})`

    // Filtrar títulos que vencem exatamente nesta semana [offsetInicio, offsetFim]
    const titulosRecSemana = titulosReceber60.filter(
      (t) => t.diasAteVencimento >= offsetInicio && t.diasAteVencimento <= offsetFim,
    )
    const titulosPagSemana = titulosPagar60.filter(
      (t) => t.diasAteVencimento >= offsetInicio && t.diasAteVencimento <= offsetFim,
    )

    // Ordenar títulos internamente pelo vencimento mais próximo
    titulosRecSemana.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))
    titulosPagSemana.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))

    const entradasSemana = titulosRecSemana.reduce((acc, t) => acc + t.valor, 0)
    const saidasSemana = titulosPagSemana.reduce((acc, t) => acc + t.valor, 0)
    const resultadoSemana = entradasSemana - saidasSemana

    saldoAcumulado += resultadoSemana
    const semanaNegativa = saldoAcumulado < 0

    if (semanaNegativa) {
      totalSemanasNegativas++
    }

    if (s === 1 || saldoAcumulado < menorSaldoValor) {
      menorSaldoValor = saldoAcumulado
      menorSaldoSemanaNum = s
      menorSaldoRotulo = rotuloCompleto
    }

    const semanaObj: SemanaProjecao = {
      numeroSemana: s,
      dataInicio: dtInicioIso,
      dataFim: dtFimIso,
      rotulo: rotuloCompleto,
      diasInicioFim: rotuloCurto,
      entradasPrevistas: entradasSemana,
      saidasPrevistas: saidasSemana,
      resultadoSemana,
      saldoAcumuladoProjetado: saldoAcumulado,
      saldoNegativo: semanaNegativa,
      qtdReceber: titulosRecSemana.length,
      qtdPagar: titulosPagSemana.length,
      titulosReceber: titulosRecSemana,
      titulosPagar: titulosPagSemana,
    }

    if (semanaNegativa && !primeiraSemanaNegativa) {
      primeiraSemanaNegativa = semanaObj
    }

    semanas.push(semanaObj)
  }

  return {
    saldoAtualBase,
    dataReferencia: formatarDataIso(dataBaseLimpa),
    projecao30Dias,
    projecao60Dias,
    semanas,
    totalSemanasNegativas,
    primeiraSemanaNegativa,
    temSaldoNegativoNoPeriodo: totalSemanasNegativas > 0 || saldoFinal30 < 0 || saldoFinal60 < 0,
    menorSaldoProjetado: {
      valor: menorSaldoValor,
      semanaNumero: menorSaldoSemanaNum,
      rotuloSemana: menorSaldoRotulo,
    },
  }
}
