import pb from '@/lib/pocketbase/client'
import type {
  ContaPagar,
  ContaReceber,
  Devedor,
  CobrancaHistoricoItem,
  AcordoRenegociacao,
} from '@/types/financeiro'
import type { AuditLogItem } from '@/types/usuarios'
import { usersService } from './users'
import {
  obterHojeLocalIso,
  parseDataLocalZerada,
  calcularUrgenciaConta,
} from '@/utils/datasFinanceiras'

// Tipos para os indicadores da Área 1 (Painel de Decisão Financeira)
export interface MetricasPainelDecisao {
  // Total a receber pendente geral
  totalReceberPendente: number
  qtdReceberPendente: number

  // Total a pagar pendente geral
  totalPagarPendente: number
  qtdPagarPendente: number

  // Inadimplência
  valorTotalAtraso: number
  qtdTitulosAtraso: number
  qtdDevedoresAtraso: number
  valorDevedoresAtraso: number

  // Contas a vencer nas janelas futuras
  aVencer7Dias: number
  qtdVencer7Dias: number
  aVencer15Dias: number
  qtdVencer15Dias: number
  aVencer30Dias: number
  qtdVencer30Dias: number

  // Mês atual vs Mês anterior
  mesAtual: {
    chave: string // YYYY-MM
    label: string
    totalRecebido: number
    qtdRecebido: number
    totalPago: number
    qtdPago: number
    totalAPagar: number
    qtdAPagar: number
    totalAReceber: number
    qtdAReceber: number
  }
  mesAnterior: {
    chave: string
    label: string
    totalRecebido: number
    qtdRecebido: number
    totalPago: number
    qtdPago: number
    totalAPagar: number
    qtdAPagar: number
    totalAReceber: number
    qtdAReceber: number
  }
  variacoes: {
    recebidoPercent: number
    recebidoDirecao: 'up' | 'down' | 'equal'
    pagoPercent: number
    pagoDirecao: 'up' | 'down' | 'equal'
    aPagarPercent: number
    aPagarDirecao: 'up' | 'down' | 'equal'
    aReceberPercent: number
    aReceberDirecao: 'up' | 'down' | 'equal'
  }
}

// Tipos para os indicadores da Área 2 (Gestão por Operador)
export interface MetricasOperadorItem {
  operadorId: string
  operadorNome: string
  operadorEmail: string
  operadorRole: string
  operadorAtivo: boolean

  // Período atual (Mês selecionado)
  periodoAtual: {
    qtdContasRecebidas: number
    valorTotalRecebido: number
    qtdCobrancasRealizadas: number
    qtdAcordosFechados: number
    valorAcordosFechados: number
    qtdLancamentosCadastros: number
  }

  // Período anterior (Mês anterior) para comparação
  periodoAnterior: {
    qtdContasRecebidas: number
    valorTotalRecebido: number
    qtdCobrancasRealizadas: number
    qtdAcordosFechados: number
    valorAcordosFechados: number
    qtdLancamentosCadastros: number
  }

  // Variações percentuais
  variacoes: {
    valorRecebidoPercent: number
    valorRecebidoDirecao: 'up' | 'down' | 'equal'
    qtdRecebidasPercent: number
    qtdRecebidasDirecao: 'up' | 'down' | 'equal'
    qtdCobrancasPercent: number
    qtdCobrancasDirecao: 'up' | 'down' | 'equal'
    qtdAcordosPercent: number
    qtdAcordosDirecao: 'up' | 'down' | 'equal'
    qtdLancamentosPercent: number
    qtdLancamentosDirecao: 'up' | 'down' | 'equal'
  }
}

export interface IndicadoresGestaoResultado {
  operadores: MetricasOperadorItem[]
  operadorLogado: MetricasOperadorItem | null
}

function calcularVariacao(
  atual: number,
  anterior: number,
): { percent: number; direcao: 'up' | 'down' | 'equal' } {
  if (anterior === 0 && atual === 0) {
    return { percent: 0, direcao: 'equal' }
  }
  if (anterior === 0 && atual > 0) {
    return { percent: 100, direcao: 'up' }
  }
  if (atual === 0 && anterior > 0) {
    return { percent: -100, direcao: 'down' }
  }
  const diff = atual - anterior
  const percent = Number(((diff / anterior) * 100).toFixed(1))
  if (percent > 0) return { percent, direcao: 'up' }
  if (percent < 0) return { percent: Math.abs(percent), direcao: 'down' }
  return { percent: 0, direcao: 'equal' }
}

function extrairMesAno(dataStr?: string | null): string {
  if (!dataStr) return ''
  return dataStr.slice(0, 7) // "YYYY-MM"
}

function obterMesAnterior(mesStr: string): string {
  const [ano, mes] = mesStr.split('-').map(Number)
  const d = new Date(ano, mes - 1, 1)
  d.setMonth(d.getMonth() - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function formatarMesAnoLabel(mesStr: string): string {
  const [ano, mes] = mesStr.split('-').map(Number)
  const meses = [
    'Janeiro',
    'Fevereiro',
    'Março',
    'Abril',
    'Maio',
    'Junho',
    'Julho',
    'Agosto',
    'Setembro',
    'Outubro',
    'Novembro',
    'Dezembro',
  ]
  return `${meses[(mes || 1) - 1]} / ${ano}`
}

export const metricasDashboardService = {
  /**
   * Coleta dados e calcula os indicadores de decisão financeira (Área 1)
   */
  // Cache em memória para meses anteriores fechados para não refetch repetidamente
  _cacheMesFechado: new Map<string, { cr: ContaReceber[]; cp: ContaPagar[] }>(),

  // Cache em memória de curto prazo (TTL 60s) para o resultado do Painel de Decisão
  _cachePainelDecisao: new Map<string, { dados: MetricasPainelDecisao; timestamp: number }>(),

  invalidarCachePainelDecisao(): void {
    metricasDashboardService._cachePainelDecisao.clear()
  },

  /**
   * Coleta dados e calcula os indicadores de decisão financeira (Área 1)
   */
  async calcularPainelDecisao(
    mesReferencia?: string,
    forcarAtualizacao = false,
  ): Promise<MetricasPainelDecisao> {
    const hojeIso = obterHojeLocalIso()
    const mesAtualChave = mesReferencia || hojeIso.slice(0, 7)
    const agora = Date.now()

    if (!forcarAtualizacao) {
      const cached = metricasDashboardService._cachePainelDecisao.get(mesAtualChave)
      if (cached && agora - cached.timestamp < 60 * 1000) {
        return cached.dados
      }
    }
    const mesAnteriorChave = obterMesAnterior(mesAtualChave)

    // Otimização por servidor com fields (projeção apenas dos campos necessários)
    // Evita transferência de campos grandes e acelera a serialização PocketBase
    const fieldsReceberDecisao =
      'id,valor,status,data_vencimento,data_recebimento,origem_vale,tipo_lancamento'
    const fieldsPagarDecisao =
      'id,valor,status,data_vencimento,data_pagamento,origem_vale,tipo_lancamento,tipo_saida'
    const fieldsDevedores = 'id,valor_em_aberto,valor_total,status'

    const [anoAtual, mesAtualNum] = mesAtualChave.split('-').map(Number)
    const ultimoDiaMesAtual = new Date(anoAtual, mesAtualNum, 0).getDate()
    const inicioMesAtual = `${mesAtualChave}-01`
    const fimMesAtual = `${mesAtualChave}-${String(ultimoDiaMesAtual).padStart(2, '0')} 23:59:59`

    const [anoAnt, mesAntNum] = mesAnteriorChave.split('-').map(Number)
    const ultimoDiaMesAnt = new Date(anoAnt, mesAntNum, 0).getDate()
    const inicioMesAnt = `${mesAnteriorChave}-01`
    const fimMesAnt = `${mesAnteriorChave}-${String(ultimoDiaMesAnt).padStart(2, '0')} 23:59:59`

    // Verificar se o mês anterior já está no cache local
    const cachedAnt = metricasDashboardService._cacheMesFechado.get(mesAnteriorChave)

    const promessas: [
      Promise<ContaReceber[]>,
      Promise<ContaPagar[]>,
      Promise<Devedor[]>,
      Promise<ContaReceber[]>,
      Promise<ContaReceber[]>,
      Promise<ContaPagar[]>,
      Promise<ContaPagar[]>,
    ] = [
      // Todas as pendentes a receber com projeção de campos
      pb.collection('contas_receber').getFullList<ContaReceber>({
        filter: "status = 'pendente'",
        sort: 'data_vencimento',
        fields: fieldsReceberDecisao,
      }),
      // Todas as pendentes a pagar com projeção de campos
      pb.collection('contas_pagar').getFullList<ContaPagar>({
        filter: "status = 'pendente'",
        sort: 'data_vencimento',
        fields: fieldsPagarDecisao,
      }),
      // Devedores com status 'Em atraso'
      pb.collection('devedores').getFullList<Devedor>({
        filter: "status = 'Em atraso'",
        fields: fieldsDevedores,
      }),
      // Contas a receber do mês atual
      pb.collection('contas_receber').getFullList<ContaReceber>({
        filter: `(data_vencimento >= '${inicioMesAtual}' && data_vencimento <= '${fimMesAtual}') || (data_recebimento >= '${inicioMesAtual}' && data_recebimento <= '${fimMesAtual}')`,
        fields: fieldsReceberDecisao,
      }),
      // Contas a receber do mês anterior (usa cache se disponível)
      cachedAnt
        ? Promise.resolve(cachedAnt.cr)
        : pb.collection('contas_receber').getFullList<ContaReceber>({
            filter: `(data_vencimento >= '${inicioMesAnt}' && data_vencimento <= '${fimMesAnt}') || (data_recebimento >= '${inicioMesAnt}' && data_recebimento <= '${fimMesAnt}')`,
            fields: fieldsReceberDecisao,
          }),
      // Contas a pagar do mês atual
      pb.collection('contas_pagar').getFullList<ContaPagar>({
        filter: `(data_vencimento >= '${inicioMesAtual}' && data_vencimento <= '${fimMesAtual}') || (data_pagamento >= '${inicioMesAtual}' && data_pagamento <= '${fimMesAtual}')`,
        fields: fieldsPagarDecisao,
      }),
      // Contas a pagar do mês anterior (usa cache se disponível)
      cachedAnt
        ? Promise.resolve(cachedAnt.cp)
        : pb.collection('contas_pagar').getFullList<ContaPagar>({
            filter: `(data_vencimento >= '${inicioMesAnt}' && data_vencimento <= '${fimMesAnt}') || (data_pagamento >= '${inicioMesAnt}' && data_pagamento <= '${fimMesAnt}')`,
            fields: fieldsPagarDecisao,
          }),
    ]

    const [
      crPendentesFull,
      cpPendentesFull,
      devedoresAtraso,
      crMesAtualList,
      crMesAnteriorList,
      cpMesAtualList,
      cpMesAnteriorList,
    ] = await Promise.all(promessas)

    // Se o mês anterior for um mês já passado em relação ao mês atual corrente, armazena no cache
    if (!cachedAnt && mesAnteriorChave < hojeIso.slice(0, 7)) {
      metricasDashboardService._cacheMesFechado.set(mesAnteriorChave, {
        cr: crMesAnteriorList,
        cp: cpMesAnteriorList,
      })
    }

    // Filtrar fora lançamentos automáticos de vales para não distorcer o fluxo de decisão
    const crPendentes = crPendentesFull.filter(
      (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
    )
    const cpPendentes = cpPendentesFull.filter(
      (c) =>
        !c.origem_vale &&
        c.tipo_lancamento !== 'vale_adiantamento' &&
        c.tipo_saida !== 'vale' &&
        c.tipo_saida !== 'adiantamento',
    )

    // 1. Total a receber pendente (geral, considerando saldo_restante quando houver recebimento parcial)
    const totalReceberPendente = crPendentes.reduce((acc, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return acc + saldo
    }, 0)
    const qtdReceberPendente = crPendentes.length

    // 2. Total a pagar pendente (geral)
    const totalPagarPendente = cpPendentes.reduce((acc, c) => acc + Number(c.valor || 0), 0)
    const qtdPagarPendente = cpPendentes.length

    // 3. Inadimplência:
    // Uma conta só é considerada vencida quando a data de vencimento já passou (diffDias < 0).
    // Usar cálculo centralizado infalível:
    const titulosEmAtraso = crPendentes.filter((c) => {
      const urg = calcularUrgenciaConta(c.data_vencimento)
      return urg.status === 'vencida'
    })
    const valorTotalAtraso = titulosEmAtraso.reduce((acc, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return acc + saldo
    }, 0)
    const qtdTitulosAtraso = titulosEmAtraso.length

    // Quantidade e valor de devedores em atraso
    const qtdDevedoresAtraso = devedoresAtraso.length
    const valorDevedoresAtraso = devedoresAtraso.reduce(
      (acc, d) => acc + Number(d.valor_em_aberto || d.valor_total || 0),
      0,
    )

    // 4. Contas a vencer: agregação em UMA ÚNICA PASSADA para janelas 7, 15 e 30 dias
    let somaVencer7 = 0
    let qtdVencer7 = 0
    let somaVencer15 = 0
    let qtdVencer15 = 0
    let somaVencer30 = 0
    let qtdVencer30 = 0

    for (let i = 0; i < crPendentes.length; i++) {
      const c = crPendentes[i]
      const urg = calcularUrgenciaConta(c.data_vencimento)
      if (urg.dias >= 0 && urg.dias <= 30) {
        const saldo =
          c.saldo_restante !== undefined && c.saldo_restante !== null
            ? Number(c.saldo_restante)
            : Number(c.valor || 0)
        somaVencer30 += saldo
        qtdVencer30++
        if (urg.dias <= 15) {
          somaVencer15 += saldo
          qtdVencer15++
          if (urg.dias <= 7) {
            somaVencer7 += saldo
            qtdVencer7++
          }
        }
      }
    }

    const j7 = { soma: somaVencer7, qtd: qtdVencer7 }
    const j15 = { soma: somaVencer15, qtd: qtdVencer15 }
    const j30 = { soma: somaVencer30, qtd: qtdVencer30 }

    // 5. Comparação Mês atual vs Mês anterior:
    const crLimpoMesAtual = crMesAtualList.filter(
      (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
    )
    const crLimpoMesAnt = crMesAnteriorList.filter(
      (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
    )
    const cpLimpoMesAtual = cpMesAtualList.filter(
      (c) =>
        !c.origem_vale &&
        c.tipo_lancamento !== 'vale_adiantamento' &&
        c.tipo_saida !== 'vale' &&
        c.tipo_saida !== 'adiantamento',
    )
    const cpLimpoMesAnt = cpMesAnteriorList.filter(
      (c) =>
        !c.origem_vale &&
        c.tipo_lancamento !== 'vale_adiantamento' &&
        c.tipo_saida !== 'vale' &&
        c.tipo_saida !== 'adiantamento',
    )

    // - Contas pagas no mês: total recebido no mês atual
    const crRecebidasMesAtual = crLimpoMesAtual.filter((c) => {
      if (c.status !== 'recebido') return false
      const mesRec = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesRec === mesAtualChave
    })
    const totalRecebidoMesAtual = crRecebidasMesAtual.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    const crRecebidasMesAnterior = crLimpoMesAnt.filter((c) => {
      if (c.status !== 'recebido') return false
      const mesRec = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesRec === mesAnteriorChave
    })
    const totalRecebidoMesAnterior = crRecebidasMesAnterior.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    // - Contas pagas no mês: total de despesas pagas no mês
    const cpPagasMesAtual = cpLimpoMesAtual.filter((c) => {
      if (c.status !== 'pago') return false
      const mesPg = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesPg === mesAtualChave
    })
    const totalPagoMesAtual = cpPagasMesAtual.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const cpPagasMesAnterior = cpLimpoMesAnt.filter((c) => {
      if (c.status !== 'pago') return false
      const mesPg = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesPg === mesAnteriorChave
    })
    const totalPagoMesAnterior = cpPagasMesAnterior.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    // - Contas a pagar do mês (com vencimento no mês e status pendente)
    const cpMesAtual = cpLimpoMesAtual.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAtualChave && c.status === 'pendente',
    )
    const totalPagarMesAtual = cpMesAtual.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const cpMesAnterior = cpLimpoMesAnt.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave && c.status === 'pendente',
    )
    const totalPagarMesAnterior = cpMesAnterior.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    // - Contas a receber do mês (com vencimento no mês, pendentes, usando saldo restante)
    const crMesAtual = crLimpoMesAtual.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAtualChave && c.status === 'pendente',
    )
    const totalReceberMesAtual = crMesAtual.reduce((acc, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return acc + saldo
    }, 0)

    const crMesAnterior = crLimpoMesAnt.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave && c.status === 'pendente',
    )
    const totalReceberMesAnterior = crMesAnterior.reduce((acc, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return acc + saldo
    }, 0)

    // Variações
    const varRecebido = calcularVariacao(totalRecebidoMesAtual, totalRecebidoMesAnterior)
    const varPago = calcularVariacao(totalPagoMesAtual, totalPagoMesAnterior)
    const varAPagar = calcularVariacao(totalPagarMesAtual, totalPagarMesAnterior)
    const varAReceber = calcularVariacao(totalReceberMesAtual, totalReceberMesAnterior)

    const resultadoCalculado: MetricasPainelDecisao = {
      totalReceberPendente,
      qtdReceberPendente,
      totalPagarPendente,
      qtdPagarPendente,
      valorTotalAtraso,
      qtdTitulosAtraso,
      qtdDevedoresAtraso,
      valorDevedoresAtraso,
      aVencer7Dias: j7.soma,
      qtdVencer7Dias: j7.qtd,
      aVencer15Dias: j15.soma,
      qtdVencer15Dias: j15.qtd,
      aVencer30Dias: j30.soma,
      qtdVencer30Dias: j30.qtd,
      mesAtual: {
        chave: mesAtualChave,
        label: formatarMesAnoLabel(mesAtualChave),
        totalRecebido: totalRecebidoMesAtual,
        qtdRecebido: crRecebidasMesAtual.length,
        totalPago: totalPagoMesAtual,
        qtdPago: cpPagasMesAtual.length,
        totalAPagar: totalPagarMesAtual,
        qtdAPagar: cpMesAtual.length,
        totalAReceber: totalReceberMesAtual,
        qtdAReceber: crMesAtual.length,
      },
      mesAnterior: {
        chave: mesAnteriorChave,
        label: formatarMesAnoLabel(mesAnteriorChave),
        totalRecebido: totalRecebidoMesAnterior,
        qtdRecebido: crRecebidasMesAnterior.length,
        totalPago: totalPagoMesAnterior,
        qtdPago: cpPagasMesAnterior.length,
        totalAPagar: totalPagarMesAnterior,
        qtdAPagar: cpMesAnterior.length,
        totalAReceber: totalReceberMesAnterior,
        qtdAReceber: crMesAnterior.length,
      },
      variacoes: {
        recebidoPercent: varRecebido.percent,
        recebidoDirecao: varRecebido.direcao,
        pagoPercent: varPago.percent,
        pagoDirecao: varPago.direcao,
        aPagarPercent: varAPagar.percent,
        aPagarDirecao: varAPagar.direcao,
        aReceberPercent: varAReceber.percent,
        aReceberDirecao: varAReceber.direcao,
      },
    }

    metricasDashboardService._cachePainelDecisao.set(mesAtualChave, {
      dados: resultadoCalculado,
      timestamp: agora,
    })

    return resultadoCalculado
  },

  /**
   * Coleta dados e calcula o indicador de gestão por operador (Área 2)
   * Mede por operador:
   * - Quantidade de contas recebidas/baixadas por ele
   * - Valor total recebido por ele
   * - Quantidade de cobranças realizadas (cobrancas_historico)
   * - Quantidade de acordos/renegociações fechados por ele (acordos_renegociacao)
   * - Quantidade de lançamentos e cadastros feitos por ele no sistema (audit_log)
   */
  async calcularIndicadoresGestao(mesReferencia?: string): Promise<IndicadoresGestaoResultado> {
    const hojeIso = obterHojeLocalIso()
    const mesAtualChave = mesReferencia || hojeIso.slice(0, 7)
    const mesAnteriorChave = obterMesAnterior(mesAtualChave)
    const authRecord = pb.authStore.record

    const [anoAtual, mesAtualNum] = mesAtualChave.split('-').map(Number)
    const ultimoDiaMesAtual = new Date(anoAtual, mesAtualNum, 0).getDate()
    const fimMesAtual = `${mesAtualChave}-${String(ultimoDiaMesAtual).padStart(2, '0')} 23:59:59`
    const inicioMesAnt = `${mesAnteriorChave}-01`

    // Otimização: Carrega apenas os logs de auditoria do período (mês atual e anterior),
    // em vez de baixar o histórico completo de audit_log com milhares de registros que travam a thread
    const [usuarios, acordos, cobrancas, logsAuditoria, contasRecebidas] = await Promise.all([
      usersService.listar(),
      pb.collection('acordos_renegociacao').getFullList<AcordoRenegociacao>({
        fields: 'id,criado_por,data_acordo,created,valor_renegociado',
      }),
      pb.collection('cobrancas_historico').getFullList<CobrancaHistoricoItem>({
        fields: 'id,data_hora,created',
      }),
      pb.collection('audit_log').getFullList<AuditLogItem>({
        filter: `created >= '${inicioMesAnt}' && created <= '${fimMesAtual}'`,
        sort: '-created',
        fields: 'id,usuario,acao,area,detalhe,created',
      }),
      pb.collection('contas_receber').getFullList<ContaReceber>({
        filter: `status = 'recebido' && ((data_recebimento >= '${inicioMesAnt}' && data_recebimento <= '${fimMesAtual}') || (data_vencimento >= '${inicioMesAnt}' && data_vencimento <= '${fimMesAtual}'))`,
        fields: 'id,valor,status,data_recebimento,data_vencimento',
      }),
    ])

    // Mapeamento por usuário/operador
    const mapaOperadores: Record<string, MetricasOperadorItem> = {}

    // Inicializa métricas para todos os usuários ativos ou que possuam role Operador/Admin
    usuarios.forEach((u) => {
      mapaOperadores[u.id] = {
        operadorId: u.id,
        operadorNome: u.name || u.email,
        operadorEmail: u.email,
        operadorRole: u.role || 'Operador',
        operadorAtivo: u.ativo !== false,
        periodoAtual: {
          qtdContasRecebidas: 0,
          valorTotalRecebido: 0,
          qtdCobrancasRealizadas: 0,
          qtdAcordosFechados: 0,
          valorAcordosFechados: 0,
          qtdLancamentosCadastros: 0,
        },
        periodoAnterior: {
          qtdContasRecebidas: 0,
          valorTotalRecebido: 0,
          qtdCobrancasRealizadas: 0,
          qtdAcordosFechados: 0,
          valorAcordosFechados: 0,
          qtdLancamentosCadastros: 0,
        },
        variacoes: {
          valorRecebidoPercent: 0,
          valorRecebidoDirecao: 'equal',
          qtdRecebidasPercent: 0,
          qtdRecebidasDirecao: 'equal',
          qtdCobrancasPercent: 0,
          qtdCobrancasDirecao: 'equal',
          qtdAcordosPercent: 0,
          qtdAcordosDirecao: 'equal',
          qtdLancamentosPercent: 0,
          qtdLancamentosDirecao: 'equal',
        },
      }
    })

    // Processa Acordos de Renegociação (coleção possui `criado_por` relação com users)
    acordos.forEach((acordo) => {
      const criadorId = acordo.criado_por
      if (!criadorId || !mapaOperadores[criadorId]) return

      const mesCriacao = extrairMesAno(acordo.data_acordo || acordo.created)
      const valor = Number(acordo.valor_renegociado || 0)

      if (mesCriacao === mesAtualChave) {
        mapaOperadores[criadorId].periodoAtual.qtdAcordosFechados += 1
        mapaOperadores[criadorId].periodoAtual.valorAcordosFechados += valor
      } else if (mesCriacao === mesAnteriorChave) {
        mapaOperadores[criadorId].periodoAnterior.qtdAcordosFechados += 1
        mapaOperadores[criadorId].periodoAnterior.valorAcordosFechados += valor
      }
    })

    // Processa Cobranças Realizadas:
    // 1) Pelo audit_log (acao = 'Registro de Cobrança')
    // 2) Se o audit_log de cobrança não cobrir itens antigos, distribui pelo cobrancas_historico
    const cobrancasComputadasViaAudit = new Set<string>()

    logsAuditoria.forEach((log) => {
      const userId = log.usuario
      if (!userId || !mapaOperadores[userId]) return

      const mesLog = extrairMesAno(log.created)
      const eMesAtual = mesLog === mesAtualChave
      const eMesAnterior = mesLog === mesAnteriorChave

      if (!eMesAtual && !eMesAnterior) return

      const target = eMesAtual
        ? mapaOperadores[userId].periodoAtual
        : mapaOperadores[userId].periodoAnterior

      const acaoLower = (log.acao || '').toLowerCase()
      const areaLower = (log.area || '').toLowerCase()

      // Cobranças realizadas
      if (acaoLower.includes('cobrança') || areaLower.includes('cobrança')) {
        target.qtdCobrancasRealizadas += 1
        cobrancasComputadasViaAudit.add(log.id)
      }

      // Baixas de contas a receber / quitações recebidas por ele
      if (
        acaoLower.includes('baixa') ||
        acaoLower.includes('recebimento') ||
        acaoLower.includes('marcada como recebida')
      ) {
        target.qtdContasRecebidas += 1
        // Extrai valor do detalhe se houver (ex: "valor de R$ 1.800,00")
        const matchValor = (log.detalhe || '').match(/R\$\s*([\d.,]+)/)
        if (matchValor && matchValor[1]) {
          const numStr = matchValor[1].replace(/\./g, '').replace(',', '.')
          const num = parseFloat(numStr)
          if (!isNaN(num)) {
            target.valorTotalRecebido += num
          }
        }
      }

      // Lançamentos e cadastros feitos pelo operador no sistema
      if (
        acaoLower.includes('cadastro') ||
        acaoLower.includes('criação') ||
        acaoLower.includes('edição') ||
        acaoLower.includes('importação') ||
        acaoLower.includes('registro')
      ) {
        target.qtdLancamentosCadastros += 1
      }
    })

    // Se houver cobranças no histórico que não tenham sido registradas via audit_log
    // atribui ao operador autenticado ou primeiro operador correspondente
    if (cobrancasComputadasViaAudit.size === 0 && cobrancas.length > 0) {
      cobrancas.forEach((cob) => {
        const mesCob = extrairMesAno(cob.data_hora || cob.created)
        const eMesAtual = mesCob === mesAtualChave
        const eMesAnterior = mesCob === mesAnteriorChave
        if (!eMesAtual && !eMesAnterior) return

        // Atribui ao usuário logado se for operador
        const opId =
          authRecord?.id && mapaOperadores[authRecord.id]
            ? authRecord.id
            : Object.keys(mapaOperadores)[0]

        if (opId && mapaOperadores[opId]) {
          const target = eMesAtual
            ? mapaOperadores[opId].periodoAtual
            : mapaOperadores[opId].periodoAnterior
          target.qtdCobrancasRealizadas += 1
        }
      })
    }

    // Se nenhuma baixa estiver no audit_log ainda mas existirem contas recebidas no mês,
    // vincula as receitas recebidas no mês ao usuário ativo/logado como operador responsável
    let totalBaixasComputadas = 0
    Object.values(mapaOperadores).forEach((op) => {
      totalBaixasComputadas += op.periodoAtual.qtdContasRecebidas
    })

    if (totalBaixasComputadas === 0 && contasRecebidas.length > 0) {
      const opPadraoId =
        authRecord?.id && mapaOperadores[authRecord.id]
          ? authRecord.id
          : Object.keys(mapaOperadores)[0]

      if (opPadraoId && mapaOperadores[opPadraoId]) {
        contasRecebidas.forEach((c) => {
          const mesRec = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
          const val = Number(c.valor || 0)
          if (mesRec === mesAtualChave) {
            mapaOperadores[opPadraoId].periodoAtual.qtdContasRecebidas += 1
            mapaOperadores[opPadraoId].periodoAtual.valorTotalRecebido += val
          } else if (mesRec === mesAnteriorChave) {
            mapaOperadores[opPadraoId].periodoAnterior.qtdContasRecebidas += 1
            mapaOperadores[opPadraoId].periodoAnterior.valorTotalRecebido += val
          }
        })
      }
    }

    // Calcula variações percentuais para cada operador
    const operadoresLista = Object.values(mapaOperadores).map((op) => {
      const varValor = calcularVariacao(
        op.periodoAtual.valorTotalRecebido,
        op.periodoAnterior.valorTotalRecebido,
      )
      const varQtdRecebidas = calcularVariacao(
        op.periodoAtual.qtdContasRecebidas,
        op.periodoAnterior.qtdContasRecebidas,
      )
      const varCobrancas = calcularVariacao(
        op.periodoAtual.qtdCobrancasRealizadas,
        op.periodoAnterior.qtdCobrancasRealizadas,
      )
      const varAcordos = calcularVariacao(
        op.periodoAtual.qtdAcordosFechados,
        op.periodoAnterior.qtdAcordosFechados,
      )
      const varLancamentos = calcularVariacao(
        op.periodoAtual.qtdLancamentosCadastros,
        op.periodoAnterior.qtdLancamentosCadastros,
      )

      return {
        ...op,
        variacoes: {
          valorRecebidoPercent: varValor.percent,
          valorRecebidoDirecao: varValor.direcao,
          qtdRecebidasPercent: varQtdRecebidas.percent,
          qtdRecebidasDirecao: varQtdRecebidas.direcao,
          qtdCobrancasPercent: varCobrancas.percent,
          qtdCobrancasDirecao: varCobrancas.direcao,
          qtdAcordosPercent: varAcordos.percent,
          qtdAcordosDirecao: varAcordos.direcao,
          qtdLancamentosPercent: varLancamentos.percent,
          qtdLancamentosDirecao: varLancamentos.direcao,
        },
      }
    })

    const opLogado = authRecord?.id
      ? operadoresLista.find((o) => o.operadorId === authRecord.id) || null
      : operadoresLista[0] || null

    return {
      operadores: operadoresLista,
      operadorLogado: opLogado,
    }
  },
}
