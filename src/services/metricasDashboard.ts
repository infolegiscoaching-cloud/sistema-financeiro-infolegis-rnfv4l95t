import pb from '@/lib/pocketbase/client'
import type {
  ContaPagar,
  ContaReceber,
  Devedor,
  CobrancaHistoricoItem,
  AcordoRenegociacao,
} from '@/types/financeiro'
import type { AuditLogItem, UserSystemRecord } from '@/types/usuarios'
import { usersService } from './users'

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
  async calcularPainelDecisao(mesReferencia?: string): Promise<MetricasPainelDecisao> {
    const hojeIso = new Date().toISOString().slice(0, 10)
    const mesAtualChave = mesReferencia || hojeIso.slice(0, 7)
    const mesAnteriorChave = obterMesAnterior(mesAtualChave)

    // Busca todas as contas a receber, contas a pagar e devedores
    const [contasReceber, contasPagar, devedores] = await Promise.all([
      pb.collection('contas_receber').getFullList<ContaReceber>({
        sort: '-data_vencimento',
      }),
      pb.collection('contas_pagar').getFullList<ContaPagar>({
        sort: '-data_vencimento',
      }),
      pb.collection('devedores').getFullList<Devedor>(),
    ])

    // Filtrar fora lançamentos automáticos de vales para não distorcer o fluxo de decisão
    const crLimpo = contasReceber.filter(
      (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
    )
    const cpLimpo = contasPagar.filter(
      (c) =>
        !c.origem_vale &&
        c.tipo_lancamento !== 'vale_adiantamento' &&
        c.tipo_saida !== 'vale' &&
        c.tipo_saida !== 'adiantamento',
    )

    // 1. Total a receber pendente (geral)
    const crPendentes = crLimpo.filter((c) => (c.status || 'pendente') === 'pendente')
    const totalReceberPendente = crPendentes.reduce((acc, c) => acc + Number(c.valor || 0), 0)
    const qtdReceberPendente = crPendentes.length

    // 2. Total a pagar pendente (geral)
    const cpPendentes = cpLimpo.filter((c) => (c.status || 'pendente') === 'pendente')
    const totalPagarPendente = cpPendentes.reduce((acc, c) => acc + Number(c.valor || 0), 0)
    const qtdPagarPendente = cpPendentes.length

    // 3. Inadimplência:
    // Valor total em atraso = contas a receber com vencimento passado (data < hoje) e status pendente
    const titulosEmAtraso = crPendentes.filter((c) => {
      const venc = (c.data_vencimento || '').slice(0, 10)
      return venc && venc < hojeIso
    })
    const valorTotalAtraso = titulosEmAtraso.reduce((acc, c) => acc + Number(c.valor || 0), 0)
    const qtdTitulosAtraso = titulosEmAtraso.length

    // Quantidade e valor de devedores em atraso (coleção devedores com status "Em atraso")
    const devedoresAtraso = devedores.filter((d) => d.status === 'Em atraso')
    const qtdDevedoresAtraso = devedoresAtraso.length
    const valorDevedoresAtraso = devedoresAtraso.reduce(
      (acc, d) => acc + Number(d.valor_em_aberto || d.valor_total || 0),
      0,
    )

    // 4. Contas a vencer: quanto entra nos próximos 7, 15 e 30 dias (contas a receber pendentes com vencimento nessas janelas)
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)

    const calcularJanela = (diasMax: number) => {
      const limite = new Date(hoje)
      limite.setDate(limite.getDate() + diasMax)
      const limiteIso = limite.toISOString().slice(0, 10)

      const itens = crPendentes.filter((c) => {
        const venc = (c.data_vencimento || '').slice(0, 10)
        return venc && venc >= hojeIso && venc <= limiteIso
      })
      const soma = itens.reduce((acc, c) => acc + Number(c.valor || 0), 0)
      return { soma, qtd: itens.length }
    }

    const j7 = calcularJanela(7)
    const j15 = calcularJanela(15)
    const j30 = calcularJanela(30)

    // 5. Comparação Mês atual vs Mês anterior:
    // - Contas pagas no mês: total recebido no mês atual (contas a receber com status "recebido" e data_recebimento ou data_vencimento no mês)
    const crRecebidasMesAtual = crLimpo.filter((c) => {
      if (c.status !== 'recebido') return false
      const mesRec = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesRec === mesAtualChave
    })
    const totalRecebidoMesAtual = crRecebidasMesAtual.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    const crRecebidasMesAnterior = crLimpo.filter((c) => {
      if (c.status !== 'recebido') return false
      const mesRec = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesRec === mesAnteriorChave
    })
    const totalRecebidoMesAnterior = crRecebidasMesAnterior.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    // - Contas pagas no mês: total de despesas pagas no mês (contas_pagar com status 'pago')
    const cpPagasMesAtual = cpLimpo.filter((c) => {
      if (c.status !== 'pago') return false
      const mesPg = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesPg === mesAtualChave
    })
    const totalPagoMesAtual = cpPagasMesAtual.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const cpPagasMesAnterior = cpLimpo.filter((c) => {
      if (c.status !== 'pago') return false
      const mesPg = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesPg === mesAnteriorChave
    })
    const totalPagoMesAnterior = cpPagasMesAnterior.reduce(
      (acc, c) => acc + Number(c.valor || 0),
      0,
    )

    // - Contas a pagar do mês (com vencimento no mês e status pendente)
    const cpMesAtual = cpLimpo.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAtualChave && c.status === 'pendente',
    )
    const totalPagarMesAtual = cpMesAtual.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const cpMesAnterior = cpLimpo.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave && c.status === 'pendente',
    )
    const totalPagarMesAnterior = cpMesAnterior.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    // - Contas a receber do mês (com vencimento no mês, pendentes)
    const crMesAtual = crLimpo.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAtualChave && c.status === 'pendente',
    )
    const totalReceberMesAtual = crMesAtual.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const crMesAnterior = crLimpo.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave && c.status === 'pendente',
    )
    const totalReceberMesAnterior = crMesAnterior.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    // Variações
    const varRecebido = calcularVariacao(totalRecebidoMesAtual, totalRecebidoMesAnterior)
    const varPago = calcularVariacao(totalPagoMesAtual, totalPagoMesAnterior)
    const varAPagar = calcularVariacao(totalPagarMesAtual, totalPagarMesAnterior)
    const varAReceber = calcularVariacao(totalReceberMesAtual, totalReceberMesAnterior)

    return {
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
    const hojeIso = new Date().toISOString().slice(0, 10)
    const mesAtualChave = mesReferencia || hojeIso.slice(0, 7)
    const mesAnteriorChave = obterMesAnterior(mesAtualChave)
    const authRecord = pb.authStore.record

    // 1. Carrega usuários do sistema
    const usuarios = await usersService.listar()

    // 2. Carrega acordos de renegociação
    const acordos = await pb.collection('acordos_renegociacao').getFullList<AcordoRenegociacao>()

    // 3. Carrega histórico de cobranças
    const cobrancas = await pb
      .collection('cobrancas_historico')
      .getFullList<CobrancaHistoricoItem>()

    // 4. Carrega registros de auditoria
    const logsAuditoria = await pb.collection('audit_log').getFullList<AuditLogItem>({
      sort: '-created',
    })

    // 5. Carrega contas a receber com status recebido (para conferir quitações)
    const contasRecebidas = await pb.collection('contas_receber').getFullList<ContaReceber>({
      filter: "status = 'recebido'",
    })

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
