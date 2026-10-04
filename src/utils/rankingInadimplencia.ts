/**
 * Utilitários e regras de negócio para a Análise de Inadimplência e Ranking de Devedores
 * Painel Executivo / Dashboard do Administrador.
 *
 * Critérios:
 * 1. Considerar apenas títulos vencidos e pendentes de contas a receber.
 * 2. Ignorar quitados (status 'recebido'), cancelados ('cancelado') e renegociados ('renegociada').
 * 3. Respeitar baixas parciais usando saldo_restante (fallback para valor).
 * 4. Ignorar lançamentos operacionais de vales/adiantamentos (origem_vale, tipo_lancamento estorno_vale/vale_adiantamento, etc.).
 * 5. Consolidar por devedor único (CPF/CNPJ limpo, clienteId ou nome normalizado).
 * 6. Ordenar por padrão pelos mais antigos em atraso primeiro (maior dias_atraso / menor data_vencimento).
 * 7. Calcular percentual que cada devedor representa do total inadimplente (peso no caixa).
 * 8. Suportar filtro por período (todos os vencidos, últimos 30/60/90 dias ou intervalo customizado de datas).
 */

import type { ContaReceber, Cliente } from '@/types/financeiro'
import { parseDataLocalZerada } from '@/utils/datasFinanceiras'
import { obterSaldoPendenteReceber } from '@/utils/alertasFinanceiros'

export type PeriodoFiltroInadimplencia = 'todos' | '30d' | '60d' | '90d' | 'custom'

export interface FiltroRankingInadimplenciaOptions {
  periodo?: PeriodoFiltroInadimplencia
  dataInicio?: string // YYYY-MM-DD
  dataFim?: string // YYYY-MM-DD
  dataBase?: Date
}

export interface ItemTituloVencido {
  id: string
  descricao: string
  dataVencimento: string
  valorOriginal: number
  valorPendente: number
  diasAtraso: number
  setor?: string
  curso?: string
  identificadorTitulo?: string
  formaQuitacao?: string
  contaReceberOriginal: ContaReceber
}

export interface DevedorRankingItem {
  idChave: string
  clienteId?: string
  nome: string
  documento?: string
  telefone?: string
  whatsapp?: string
  email?: string
  tipoCliente?: 'pf' | 'pj'
  clienteOriginal?: Cliente

  // Valores financeiros
  valorTotalDevido: number // soma de tudo que o devedor deve em aberto (mesmo se filtrado ou apenas vencido)
  valorVencido: number // soma dos títulos vencidos considerados no filtro
  quantidadeTitulosVencidos: number // número de títulos vencidos considerados
  maiorDiasAtraso: number // dias de atraso do título mais antigo
  dataTituloMaisAntigo?: string // data do título mais antigo em atraso
  dataTituloMaisRecente?: string // data do título mais recente em atraso

  // Peso percentual
  pesoPercentual: number // % sobre o total geral de inadimplência filtrado (0 a 100)

  // Lista dos títulos vencidos do cliente
  titulosVencidos: ItemTituloVencido[]
}

export interface ResultadoRankingInadimplencia {
  ranking: DevedorRankingItem[]
  totalInadimplente: number
  quantidadeDevedores: number
  quantidadeTotalTitulosVencidos: number
  maiorAtrasoGeralDias: number
  ticketMedioPorDevedor: number
  periodoAplicado: PeriodoFiltroInadimplencia
}

/**
 * Normaliza o CPF/CNPJ removendo caracteres não numéricos
 */
export function normalizarDocumento(doc?: string | null): string {
  if (!doc) return ''
  return doc.replace(/\D/g, '')
}

/**
 * Cria uma chave determinística para agrupar títulos do mesmo devedor
 */
export function gerarChaveDevedor(
  nome: string,
  doc?: string | null,
  clienteId?: string | null,
): string {
  const docLimpo = normalizarDocumento(doc)
  if (docLimpo.length >= 11) {
    return `doc_${docLimpo}`
  }
  if (clienteId && clienteId.trim() && clienteId !== 'nenhum') {
    return `cli_${clienteId.trim()}`
  }
  const nomeLimpo = (nome || '').trim().toLowerCase()
  return `nome_${nomeLimpo || 'sem_nome'}`
}

/**
 * Avalia se um título a receber é elegível para a análise de inadimplência:
 * - Status pendente
 * - Não cancelado / não renegociado / não recebido
 * - Não é vale nem adiantamento
 * - Possui data de vencimento válida e vencida (< dataBase)
 * - Saldo pendente > 0
 */
export function isContaReceberInadimplente(
  conta: Partial<ContaReceber>,
  dataBase: Date = new Date(),
): boolean {
  // Ignorar quitados, cancelados ou renegociados
  const status = (conta.status || '').toLowerCase()
  if (status === 'recebido' || status === 'cancelado' || status === 'renegociada') {
    return false
  }

  // Ignorar vales e adiantamentos operacionais
  if (
    conta.origem_vale ||
    conta.tipo_lancamento === 'estorno_vale' ||
    conta.tipo_lancamento === 'vale_adiantamento'
  ) {
    return false
  }

  // Verifica data de vencimento
  if (!conta.data_vencimento) {
    return false
  }

  const dataVenc = parseDataLocalZerada(conta.data_vencimento)
  if (!dataVenc) {
    return false
  }

  // Data de referência zerada na meia-noite
  const hoje = new Date(dataBase.getFullYear(), dataBase.getMonth(), dataBase.getDate(), 0, 0, 0, 0)
  const diffMs = dataVenc.getTime() - hoje.getTime()
  const diffDias = Math.round(diffMs / 86400000)

  // Vencida = diffDias < 0
  if (diffDias >= 0) {
    return false
  }

  // Verifica saldo restante
  const saldo = obterSaldoPendenteReceber(conta)
  return saldo > 0
}

/**
 * Calcula a quantidade de dias em atraso de uma data em relação à data base
 */
export function calcularDiasAtraso(dataVencimentoStr: string, dataBase: Date = new Date()): number {
  const dataVenc = parseDataLocalZerada(dataVencimentoStr)
  if (!dataVenc) return 0

  const hoje = new Date(dataBase.getFullYear(), dataBase.getMonth(), dataBase.getDate(), 0, 0, 0, 0)
  const diffMs = hoje.getTime() - dataVenc.getTime()
  const diffDias = Math.floor(diffMs / 86400000)
  return diffDias > 0 ? diffDias : 0
}

/**
 * Verifica se a data de vencimento atende o filtro de período selecionado
 */
export function tituloAtendeFiltroPeriodo(
  dataVencimentoStr: string,
  options: FiltroRankingInadimplenciaOptions,
): boolean {
  const dataRef = options.dataBase || new Date()
  const diasAtraso = calcularDiasAtraso(dataVencimentoStr, dataRef)

  const periodo = options.periodo || 'todos'

  if (periodo === '30d') {
    // Vencidos nos últimos 30 dias (1 até 30 dias de atraso)
    return diasAtraso >= 1 && diasAtraso <= 30
  }

  if (periodo === '60d') {
    // Vencidos nos últimos 60 dias (1 até 60 dias de atraso)
    return diasAtraso >= 1 && diasAtraso <= 60
  }

  if (periodo === '90d') {
    // Vencidos nos últimos 90 dias (1 até 90 dias de atraso)
    return diasAtraso >= 1 && diasAtraso <= 90
  }

  if (periodo === 'custom') {
    const dataIso = dataVencimentoStr.slice(0, 10)
    if (options.dataInicio && dataIso < options.dataInicio) {
      return false
    }
    if (options.dataFim && dataIso > options.dataFim) {
      return false
    }
    return true
  }

  // 'todos'
  return true
}

/**
 * Calcula o Ranking dos Devedores para o Administrador com consolidação,
 * ordenação por títulos mais antigos primeiro e percentual do total inadimplente.
 */
export function calcularRankingInadimplencia(
  contasReceber: ContaReceber[],
  options: FiltroRankingInadimplenciaOptions = {},
): ResultadoRankingInadimplencia {
  const dataRef = options.dataBase || new Date()
  const periodo = options.periodo || 'todos'

  // Mapa de agrupamento por devedor único
  const devedoresMap = new Map<
    string,
    {
      idChave: string
      clienteId?: string
      nome: string
      documento?: string
      telefone?: string
      whatsapp?: string
      email?: string
      tipoCliente?: 'pf' | 'pj'
      clienteOriginal?: Cliente
      titulosVencidos: ItemTituloVencido[]
      valorTotalDevido: number
    }
  >()

  // 1. Filtrar contas elegíveis e agrupar por devedor
  for (const cr of contasReceber) {
    // Valida se está inadimplente
    if (!isContaReceberInadimplente(cr, dataRef)) {
      continue
    }

    // Valida filtro de período sobre a data de vencimento
    if (!tituloAtendeFiltroPeriodo(cr.data_vencimento, options)) {
      continue
    }

    const clienteObj = cr.expand?.cliente
    const clienteId = cr.cliente || clienteObj?.id
    const docCliente = clienteObj?.cpf_cnpj || clienteObj?.cnpj || clienteObj?.cpf
    const nomeCliente = clienteObj?.nome || cr.origem || cr.descricao || 'Cliente Não Identificado'

    const chave = gerarChaveDevedor(nomeCliente, docCliente, clienteId)
    const valorPendente = obterSaldoPendenteReceber(cr)
    const diasAtraso = calcularDiasAtraso(cr.data_vencimento, dataRef)

    const itemTitulo: ItemTituloVencido = {
      id: cr.id,
      descricao: cr.descricao || 'Título a Receber',
      dataVencimento: cr.data_vencimento,
      valorOriginal: Number(cr.valor || 0),
      valorPendente,
      diasAtraso,
      setor: cr.setor,
      curso: cr.curso,
      identificadorTitulo: cr.identificador_titulo,
      formaQuitacao: cr.forma_quitacao,
      contaReceberOriginal: cr,
    }

    if (!devedoresMap.has(chave)) {
      devedoresMap.set(chave, {
        idChave: chave,
        clienteId: clienteId || undefined,
        nome: nomeCliente,
        documento: docCliente || undefined,
        telefone: clienteObj?.telefone,
        whatsapp: clienteObj?.whatsapp || clienteObj?.telefone,
        email: clienteObj?.email,
        tipoCliente: clienteObj?.tipo,
        clienteOriginal: clienteObj,
        titulosVencidos: [itemTitulo],
        valorTotalDevido: valorPendente,
      })
    } else {
      const dev = devedoresMap.get(chave)!
      dev.titulosVencidos.push(itemTitulo)
      dev.valorTotalDevido += valorPendente
      // Atualiza contato/cliente se ainda não havia
      if (!dev.documento && docCliente) dev.documento = docCliente
      if (!dev.telefone && clienteObj?.telefone) dev.telefone = clienteObj.telefone
      if (!dev.whatsapp && (clienteObj?.whatsapp || clienteObj?.telefone)) {
        dev.whatsapp = clienteObj?.whatsapp || clienteObj?.telefone
      }
      if (!dev.email && clienteObj?.email) dev.email = clienteObj.email
      if (!dev.clienteOriginal && clienteObj) dev.clienteOriginal = clienteObj
      if (!dev.clienteId && clienteId) dev.clienteId = clienteId
    }
  }

  // 2. Calcular total geral inadimplente
  let totalInadimplente = 0
  let quantidadeTotalTitulosVencidos = 0
  let maiorAtrasoGeralDias = 0

  const rankingBruto: DevedorRankingItem[] = []

  for (const [, dev] of devedoresMap) {
    // Ordenar os títulos do devedor do mais antigo para o mais recente
    dev.titulosVencidos.sort((a, b) => {
      const cmpData = a.dataVencimento.localeCompare(b.dataVencimento)
      if (cmpData !== 0) return cmpData
      return b.valorPendente - a.valorPendente
    })

    const tituloMaisAntigo = dev.titulosVencidos[0]
    const tituloMaisRecente = dev.titulosVencidos[dev.titulosVencidos.length - 1]
    const maiorDiasAtraso = tituloMaisAntigo ? tituloMaisAntigo.diasAtraso : 0
    const valorVencido = dev.titulosVencidos.reduce((sum, t) => sum + t.valorPendente, 0)
    const quantidadeTitulosVencidos = dev.titulosVencidos.length

    totalInadimplente += valorVencido
    quantidadeTotalTitulosVencidos += quantidadeTitulosVencidos
    if (maiorDiasAtraso > maiorAtrasoGeralDias) {
      maiorAtrasoGeralDias = maiorDiasAtraso
    }

    rankingBruto.push({
      idChave: dev.idChave,
      clienteId: dev.clienteId,
      nome: dev.nome,
      documento: dev.documento,
      telefone: dev.telefone,
      whatsapp: dev.whatsapp,
      email: dev.email,
      tipoCliente: dev.tipoCliente,
      clienteOriginal: dev.clienteOriginal,
      valorTotalDevido: valorVencido,
      valorVencido,
      quantidadeTitulosVencidos,
      maiorDiasAtraso,
      dataTituloMaisAntigo: tituloMaisAntigo?.dataVencimento,
      dataTituloMaisRecente: tituloMaisRecente?.dataVencimento,
      pesoPercentual: 0, // calculado no próximo passo
      titulosVencidos: dev.titulosVencidos,
    })
  }

  // 3. Calcular percentual de cada devedor sobre o total (peso no caixa)
  const ranking = rankingBruto.map((dev) => {
    const peso =
      totalInadimplente > 0 ? Number(((dev.valorVencido / totalInadimplente) * 100).toFixed(1)) : 0
    return {
      ...dev,
      pesoPercentual: peso,
    }
  })

  // 4. Ordenar PELOS MAIS ANTIGOS EM ATRASO PRIMEIRO (maior dias de atraso / data mais antiga primeiro)
  // Desempate: quem deve mais
  ranking.sort((a, b) => {
    if (b.maiorDiasAtraso !== a.maiorDiasAtraso) {
      return b.maiorDiasAtraso - a.maiorDiasAtraso // mais dias de atraso vem na frente
    }
    const dataA = a.dataTituloMaisAntigo || ''
    const dataB = b.dataTituloMaisAntigo || ''
    const cmpData = dataA.localeCompare(dataB)
    if (cmpData !== 0) return cmpData
    return b.valorVencido - a.valorVencido
  })

  const quantidadeDevedores = ranking.length
  const ticketMedioPorDevedor =
    quantidadeDevedores > 0 ? totalInadimplente / quantidadeDevedores : 0

  return {
    ranking,
    totalInadimplente,
    quantidadeDevedores,
    quantidadeTotalTitulosVencidos,
    maiorAtrasoGeralDias,
    ticketMedioPorDevedor,
    periodoAplicado: periodo,
  }
}
