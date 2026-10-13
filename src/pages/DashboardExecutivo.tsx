import { useEffect, useState, useMemo, useCallback } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  TrendingUp,
  TrendingDown,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  ChevronRight,
  RefreshCw,
  CalendarDays,
  ArrowRight,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  Users2,
  MoreHorizontal,
  BarChart2,
  CalendarClock,
  Scale,
  Building2,
  DollarSign,
  AlertCircle,
  Filter,
  CheckCircle2,
  FileSpreadsheet,
  Wallet,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { SparklineSvg } from '@/components/SparklineSvg'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { AreaAlertasAdministrador } from '@/components/AreaAlertasAdministrador'
import { ProjecaoFluxoCaixa } from '@/components/ProjecaoFluxoCaixa'
import { RankingInadimplencia } from '@/components/RankingInadimplencia'
import { AreaPerguntasRespostasAdmin } from '@/components/AreaPerguntasRespostasAdmin'
import { calcularTodosAlertas } from '@/utils/alertasFinanceiros'
import { calcularProjecaoFluxoCaixa } from '@/utils/projecaoFluxoCaixa'
import {
  formatarMoeda,
  formatarData,
  type ContaPagar,
  type ContaReceber,
  type Cliente,
  type Fornecedor,
  type TransferenciaCaixa,
  type SaldoCaixasResumo,
} from '@/types/financeiro'
import { transferenciasCaixaService } from '@/services/transferenciasCaixa'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select as SelectUi,
  SelectContent as SelectContentUi,
  SelectItem as SelectItemUi,
  SelectTrigger as SelectTriggerUi,
  SelectValue as SelectValueUi,
} from '@/components/ui/select'
import { toast } from '@/hooks/use-toast'
import { ArrowLeftRight, Check, Loader2 } from 'lucide-react'
import pb from '@/lib/pocketbase/client'
import {
  obterHojeLocalIso,
  parseDataLocalZerada,
  calcularUrgenciaConta,
} from '@/utils/datasFinanceiras'
import { cn } from '@/lib/utils'

interface IndicadoresAdmin {
  // 1. Total a receber em aberto
  totalReceberAberto: number
  qtdReceberAberto: number
  totalReceberAbertoMesAnt: number | null
  variacaoReceberAberto: { percent: number; direcao: 'up' | 'down' | 'equal' } | null

  // 2. Total a pagar em aberto
  totalPagarAberto: number
  qtdPagarAberto: number
  totalPagarAbertoMesAnt: number | null
  variacaoPagarAberto: { percent: number; direcao: 'up' | 'down' | 'equal' } | null

  // 3. Saldo do período (entradas menos saídas efetivadas no mês selecionado)
  entradasPeriodo: number
  saidasPeriodo: number
  saldoPeriodo: number
  qtdEntradasPeriodo: number
  qtdSaidasPeriodo: number
  saldoPeriodoMesAnt: number | null
  variacaoSaldoPeriodo: { percent: number; direcao: 'up' | 'down' | 'equal' } | null

  // 4. Inadimplência
  valorTotalAtraso: number
  qtdTitulosAtraso: number
  qtdDevedoresAtraso: number
  valorAtrasoMesAnt: number | null
  variacaoValorAtraso: { percent: number; direcao: 'up' | 'down' | 'equal' } | null

  // 5. Contas a vencer nos próximos 30 dias
  aVencer30Receber: number
  qtdVencer30Receber: number
  aVencer30Pagar: number
  qtdVencer30Pagar: number
  aVencer30Total: number
  qtdVencer30Total: number
}

function calcularVariacaoPercent(
  atual: number,
  anterior: number | null,
): { percent: number; direcao: 'up' | 'down' | 'equal' } | null {
  if (anterior === null || anterior === undefined) return null
  if (anterior === 0 && atual === 0) return { percent: 0, direcao: 'equal' }
  if (anterior === 0 && atual > 0) return { percent: 100, direcao: 'up' }
  if (atual === 0 && anterior > 0) return { percent: 100, direcao: 'down' }

  const diff = atual - anterior
  const percent = Number(((diff / Math.abs(anterior)) * 100).toFixed(1))
  if (percent > 0) return { percent, direcao: 'up' }
  if (percent < 0) return { percent: Math.abs(percent), direcao: 'down' }
  return { percent: 0, direcao: 'equal' }
}

function obterMesAnteriorIso(mesAno: string): string {
  const [ano, mes] = mesAno.split('-').map(Number)
  const d = new Date(ano, mes - 1, 1)
  d.setMonth(d.getMonth() - 1)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

function extrairMesAno(dataStr?: string | null): string {
  if (!dataStr) return ''
  return dataStr.slice(0, 7)
}

export default function DashboardExecutivo() {
  const { isAdmin, role } = useAuth()
  const { selectedMonth, currentOption } = useMonthFilter()
  const { obterNomeSetor, obterCorSetor, valorMinimoCaixa } = useConfiguracoes()

  const [loading, setLoading] = useState(true)
  const [recarregando, setRecarregando] = useState(false)

  // Dados brutos frescos
  const [contasReceberTodas, setContasReceberTodas] = useState<ContaReceber[]>([])
  const [contasPagarTodas, setContasPagarTodas] = useState<ContaPagar[]>([])
  const [ultimosReceber, setUltimosReceber] = useState<ContaReceber[]>([])
  const [ultimosPagar, setUltimosPagar] = useState<ContaPagar[]>([])
  const [transferenciasTodas, setTransferenciasTodas] = useState<TransferenciaCaixa[]>([])

  // Estado do Modal de Transferência entre Caixas (PJ <-> PF)
  const [modalTransferenciaAberto, setModalTransferenciaAberto] = useState(false)
  const [transfOrigem, setTransfOrigem] = useState<'pj' | 'pf'>('pj')
  const [transfDestino, setTransfDestino] = useState<'pj' | 'pf'>('pf')
  const [transfValor, setTransfValor] = useState('')
  const [transfData, setTransfData] = useState(() => obterHojeLocalIso())
  const [transfObservacao, setTransfObservacao] = useState('')
  const [salvandoTransferencia, setSalvandoTransferencia] = useState(false)
  const [erroTransferencia, setErroTransferencia] = useState<string | null>(null)

  // Filtro de visualização da lista de títulos recentes
  const [abaTitulos, setAbaTitulos] = useState<'todos' | 'receber' | 'pagar'>('todos')

  // Carregar dados frescos ao montar ou alterar período
  const carregarDados = useCallback(async (isSilent = false) => {
    try {
      if (isSilent) {
        setRecarregando(true)
      } else {
        setLoading(true)
      }

      // Projeções e buscas otimizadas sem cache defasado
      const [
        receberPendentes,
        pagarPendentes,
        receberBaixados,
        pagarBaixados,
        recentesReceberList,
        recentesPagarList,
        transferenciasList,
      ] = await Promise.all([
        // 1. Contas a receber pendentes (todas para aberto, atraso e próximos 30 dias)
        pb.collection('contas_receber').getFullList<ContaReceber>({
          filter: "status = 'pendente'",
          sort: 'data_vencimento',
          expand: 'cliente',
        }),
        // 2. Contas a pagar pendentes
        pb.collection('contas_pagar').getFullList<ContaPagar>({
          filter: "status = 'pendente'",
          sort: 'data_vencimento',
          expand: 'fornecedor',
        }),
        // 3. Contas a receber já recebidas (para saldo do período atual e anterior)
        pb.collection('contas_receber').getFullList<ContaReceber>({
          filter: "status = 'recebido'",
          sort: '-data_recebimento',
          fields:
            'id,valor,valor_recebido,status,tipo_pessoa,data_recebimento,data_vencimento,origem_vale,tipo_lancamento',
        }),
        // 4. Contas a pagar já quitadas
        pb.collection('contas_pagar').getFullList<ContaPagar>({
          filter: "status = 'pago'",
          sort: '-data_pagamento',
          fields:
            'id,valor,valor_pago,status,tipo_pessoa,data_pagamento,data_vencimento,origem_vale,tipo_lancamento,tipo_saida',
        }),
        // 5. Últimos títulos a receber registrados no sistema
        pb.collection('contas_receber').getList<ContaReceber>(1, 8, {
          sort: '-created',
          expand: 'cliente',
        }),
        // 6. Últimos títulos a pagar registrados no sistema
        pb.collection('contas_pagar').getList<ContaPagar>(1, 8, {
          sort: '-created',
          expand: 'fornecedor',
        }),
        // 7. Todas as transferências entre caixas PJ e PF
        transferenciasCaixaService.listar().catch((err) => {
          console.warn('Não foi possível listar transferências:', err)
          return [] as TransferenciaCaixa[]
        }),
      ])

      // Limpar lançamentos de vales automáticos para evitar distorção
      const crPendentesLimpos = receberPendentes.filter(
        (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
      )
      const cpPendentesLimpos = pagarPendentes.filter(
        (c) =>
          !c.origem_vale &&
          c.tipo_lancamento !== 'vale_adiantamento' &&
          c.tipo_saida !== 'vale' &&
          c.tipo_saida !== 'adiantamento',
      )

      const crBaixadosLimpos = receberBaixados.filter(
        (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale',
      )
      const cpBaixadosLimpos = pagarBaixados.filter(
        (c) =>
          !c.origem_vale &&
          c.tipo_lancamento !== 'vale_adiantamento' &&
          c.tipo_saida !== 'vale' &&
          c.tipo_saida !== 'adiantamento',
      )

      setContasReceberTodas([...crPendentesLimpos, ...crBaixadosLimpos])
      setContasPagarTodas([...cpPendentesLimpos, ...cpBaixadosLimpos])
      setUltimosReceber(recentesReceberList.items)
      setUltimosPagar(recentesPagarList.items)
      setTransferenciasTodas(transferenciasList || [])
    } catch (err) {
      console.error('Erro ao carregar dados do painel executivo:', err)
    } finally {
      setLoading(false)
      setRecarregando(false)
    }
  }, [])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Subscrição realtime com debounce para refletir baixas e cadastros novos imediatamente
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        carregarDados(true)
      }, 1500)
    }

    const unsubPagar = pb.collection('contas_pagar').subscribe('*', scheduleRefresh)
    const unsubReceber = pb.collection('contas_receber').subscribe('*', scheduleRefresh)
    const unsubTransf = pb.collection('transferencias_caixa').subscribe('*', scheduleRefresh)

    return () => {
      if (timer) clearTimeout(timer)
      unsubPagar.then((fn) => fn()).catch(() => {})
      unsubReceber.then((fn) => fn()).catch(() => {})
      unsubTransf.then((fn) => fn()).catch(() => {})
    }
  }, [carregarDados])

  // Processamento consolidado dos indicadores
  const { indicadores, mesAnteriorLabel } = useMemo(() => {
    const hojeIso = obterHojeLocalIso()
    const mesAtualChave = selectedMonth || hojeIso.slice(0, 7)
    const mesAnteriorChave = obterMesAnteriorIso(mesAtualChave)

    // Separação de pendentes e baixados
    const crPendentes = contasReceberTodas.filter((c) => (c.status || 'pendente') === 'pendente')
    const cpPendentes = contasPagarTodas.filter((c) => (c.status || 'pendente') === 'pendente')

    const crBaixadas = contasReceberTodas.filter((c) => c.status === 'recebido')
    const cpBaixadas = contasPagarTodas.filter((c) => c.status === 'pago')

    // 1. Total a receber em aberto
    // Respeita saldo_restante caso tenha havido baixa parcial
    const totalReceberAberto = crPendentes.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
    const qtdReceberAberto = crPendentes.length

    // Histórico mês anterior (pendentes que tinham vencimento no mês anterior)
    const crPendentesMesAnt = crPendentes.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave,
    )
    const totalReceberMesAnt = crPendentesMesAnt.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const temDadosReceberMesAnt = crPendentesMesAnt.length > 0 || totalReceberMesAnt > 0
    const variacaoReceberAberto = temDadosReceberMesAnt
      ? calcularVariacaoPercent(totalReceberAberto, totalReceberMesAnt)
      : null

    // 2. Total a pagar em aberto
    const totalPagarAberto = cpPendentes.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const qtdPagarAberto = cpPendentes.length

    const cpPendentesMesAnt = cpPendentes.filter(
      (c) => extrairMesAno(c.data_vencimento) === mesAnteriorChave,
    )
    const totalPagarMesAnt = cpPendentesMesAnt.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const temDadosPagarMesAnt = cpPendentesMesAnt.length > 0 || totalPagarMesAnt > 0
    const variacaoPagarAberto = temDadosPagarMesAnt
      ? calcularVariacaoPercent(totalPagarAberto, totalPagarMesAnt)
      : null

    // 3. Saldo do período (entradas menos saídas efetivadas no mês selecionado)
    const entradasMesAtual = crBaixadas.filter((c) => {
      const mesEf = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesEf === mesAtualChave
    })
    const totalEntradasMesAtual = entradasMesAtual.reduce(
      (sum, c) => sum + Number(c.valor_recebido || c.valor || 0),
      0,
    )

    const saidasMesAtual = cpBaixadas.filter((c) => {
      const mesEf = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesEf === mesAtualChave
    })
    const totalSaidasMesAtual = saidasMesAtual.reduce(
      (sum, c) => sum + Number(c.valor_pago || c.valor || 0),
      0,
    )

    const saldoPeriodo = totalEntradasMesAtual - totalSaidasMesAtual

    // Saldo do mês anterior
    const entradasMesAnt = crBaixadas.filter((c) => {
      const mesEf = extrairMesAno(c.data_recebimento) || extrairMesAno(c.data_vencimento)
      return mesEf === mesAnteriorChave
    })
    const saidasMesAnt = cpBaixadas.filter((c) => {
      const mesEf = extrairMesAno(c.data_pagamento) || extrairMesAno(c.data_vencimento)
      return mesEf === mesAnteriorChave
    })

    const totalEntradasMesAnt = entradasMesAnt.reduce(
      (sum, c) => sum + Number(c.valor_recebido || c.valor || 0),
      0,
    )
    const totalSaidasMesAnt = saidasMesAnt.reduce(
      (sum, c) => sum + Number(c.valor_pago || c.valor || 0),
      0,
    )
    const saldoMesAnt = totalEntradasMesAnt - totalSaidasMesAnt
    const temDadosSaldoMesAnt = entradasMesAnt.length > 0 || saidasMesAnt.length > 0
    const variacaoSaldoPeriodo = temDadosSaldoMesAnt
      ? calcularVariacaoPercent(saldoPeriodo, saldoMesAnt)
      : null

    // 4. Valor total em atraso (inadimplência) e quantidade de devedores
    // Títulos a receber sem baixa com vencimento passado (diffDias < 0)
    const titulosAtraso = crPendentes.filter((c) => {
      const urg = calcularUrgenciaConta(c.data_vencimento)
      return urg.status === 'vencida'
    })

    const valorTotalAtraso = titulosAtraso.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
    const qtdTitulosAtraso = titulosAtraso.length

    // Quantidade de devedores: clientes distintos com título em atraso
    const devedoresIdsSet = new Set<string>()
    titulosAtraso.forEach((c) => {
      const cliDoc = c.expand?.cliente?.cpf_cnpj?.replace(/\D/g, '')
      const cliId = c.cliente || c.expand?.cliente?.id
      const cliNome = (c.expand?.cliente?.nome || c.origem || c.descricao || '')
        .trim()
        .toLowerCase()
      const chave =
        cliDoc && cliDoc.length >= 11 ? `doc_${cliDoc}` : cliId ? `id_${cliId}` : `nome_${cliNome}`
      if (chave) devedoresIdsSet.add(chave)
    })
    const qtdDevedoresAtraso = devedoresIdsSet.size

    // Comparação de atraso com mês anterior (títulos que venceram no mês anterior ou antes e seguiam pendentes)
    const titulosAtrasoMesAnt = crPendentes.filter((c) => {
      if (!c.data_vencimento) return false
      return c.data_vencimento.slice(0, 7) <= mesAnteriorChave
    })
    const valorAtrasoMesAnt = titulosAtrasoMesAnt.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const temDadosAtrasoMesAnt = titulosAtrasoMesAnt.length > 0
    const variacaoValorAtraso = temDadosAtrasoMesAnt
      ? calcularVariacaoPercent(valorTotalAtraso, valorAtrasoMesAnt)
      : null

    // 5. Contas a vencer nos próximos 30 dias (receber e pagar)
    const itensVencer30Receber = crPendentes.filter((c) => {
      const urg = calcularUrgenciaConta(c.data_vencimento)
      return urg.dias >= 0 && urg.dias <= 30
    })
    const aVencer30Receber = itensVencer30Receber.reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
    const qtdVencer30Receber = itensVencer30Receber.length

    const itensVencer30Pagar = cpPendentes.filter((c) => {
      const urg = calcularUrgenciaConta(c.data_vencimento)
      return urg.dias >= 0 && urg.dias <= 30
    })
    const aVencer30Pagar = itensVencer30Pagar.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const qtdVencer30Pagar = itensVencer30Pagar.length

    const ind: IndicadoresAdmin = {
      totalReceberAberto,
      qtdReceberAberto,
      totalReceberAbertoMesAnt: temDadosReceberMesAnt ? totalReceberMesAnt : null,
      variacaoReceberAberto,

      totalPagarAberto,
      qtdPagarAberto,
      totalPagarAbertoMesAnt: temDadosPagarMesAnt ? totalPagarMesAnt : null,
      variacaoPagarAberto,

      entradasPeriodo: totalEntradasMesAtual,
      saidasPeriodo: totalSaidasMesAtual,
      saldoPeriodo,
      qtdEntradasPeriodo: entradasMesAtual.length,
      qtdSaidasPeriodo: saidasMesAtual.length,
      saldoPeriodoMesAnt: temDadosSaldoMesAnt ? saldoMesAnt : null,
      variacaoSaldoPeriodo,

      valorTotalAtraso,
      qtdTitulosAtraso,
      qtdDevedoresAtraso,
      valorAtrasoMesAnt: temDadosAtrasoMesAnt ? valorAtrasoMesAnt : null,
      variacaoValorAtraso,

      aVencer30Receber,
      qtdVencer30Receber,
      aVencer30Pagar,
      qtdVencer30Pagar,
      aVencer30Total: aVencer30Receber + aVencer30Pagar,
      qtdVencer30Total: qtdVencer30Receber + qtdVencer30Pagar,
    }

    const [anoAntNum, mesAntNum] = mesAnteriorChave.split('-').map(Number)
    const nomesMeses = [
      'Jan',
      'Fev',
      'Mar',
      'Abr',
      'Mai',
      'Jun',
      'Jul',
      'Ago',
      'Set',
      'Out',
      'Nov',
      'Dez',
    ]
    const mesAnteriorNome = `${nomesMeses[(mesAntNum || 1) - 1]}/${anoAntNum}`

    return { indicadores: ind, mesAnteriorLabel: mesAnteriorNome }
  }, [contasReceberTodas, contasPagarTodas, selectedMonth])

  // Saldos dos Caixas PJ e PF (derivados de baixas efetivadas + transferências de caixa)
  const saldosCaixas = useMemo(() => {
    const crBaixadas = contasReceberTodas.filter((c) => c.status === 'recebido')
    const cpBaixadas = contasPagarTodas.filter((c) => c.status === 'pago')

    const base = transferenciasCaixaService.calcularSaldosCaixas({
      contasReceberBaixadas: crBaixadas,
      contasPagarBaixadas: cpBaixadas,
      transferencias: transferenciasTodas,
    })

    const transferenciasLiquidasPJ = base.transferenciasRecebidasPJ - base.transferenciasEnviadasPJ
    const transferenciasLiquidasPF = base.transferenciasRecebidasPF - base.transferenciasEnviadasPF

    return {
      ...base,
      transferenciasLiquidasPJ,
      transferenciasLiquidasPF,
    }
  }, [contasReceberTodas, contasPagarTodas, transferenciasTodas])

  // Submissão do Modal de Transferência entre Caixas
  const handleConfirmarTransferencia = async (e: React.FormEvent) => {
    e.preventDefault()
    setErroTransferencia(null)

    if (transfOrigem === transfDestino) {
      setErroTransferencia('A caixa de origem e a de destino devem ser diferentes.')
      return
    }

    const valorLimpo = transfValor.replace(/\./g, '').replace(',', '.').trim()
    const valorNum = parseFloat(valorLimpo)

    if (isNaN(valorNum) || valorNum <= 0) {
      setErroTransferencia('Informe um valor de transferência válido maior que zero.')
      return
    }

    if (!transfData) {
      setErroTransferencia('A data da transferência é obrigatória.')
      return
    }

    try {
      setSalvandoTransferencia(true)
      await transferenciasCaixaService.criar({
        origem: transfOrigem,
        destino: transfDestino,
        valor: valorNum,
        data: transfData,
        observacao: transfObservacao.trim() || undefined,
      })

      toast({
        title: 'Transferência concluída',
        description: `Transferência de ${formatarMoeda(valorNum)} de Caixa ${transfOrigem.toUpperCase()} para Caixa ${transfDestino.toUpperCase()} realizada com sucesso.`,
      })

      setModalTransferenciaAberto(false)
      setTransfValor('')
      setTransfObservacao('')
      setTransfData(obterHojeLocalIso())
      await carregarDados(true)
    } catch (err) {
      const msg = formatarMensagemErroPt(err, 'realizar transferência entre caixas')
      setErroTransferencia(msg)
    } finally {
      setSalvandoTransferencia(false)
    }
  }

  const handleInverterCaixasTransferencia = () => {
    setTransfOrigem((prev) => (prev === 'pj' ? 'pf' : 'pj'))
    setTransfDestino((prev) => (prev === 'pj' ? 'pf' : 'pj'))
  }

  // Cálculo consolidado dos alertas do Administrador
  const alertasAdministrador = useMemo(() => {
    const crPendentes = contasReceberTodas.filter((c) => (c.status || 'pendente') === 'pendente')
    const cpPendentes = contasPagarTodas.filter((c) => (c.status || 'pendente') === 'pendente')

    return calcularTodosAlertas({
      contasReceberPendentes: crPendentes,
      contasPagarPendentes: cpPendentes,
      valorMinimoCaixa,
      saldoAtualPeriodo: indicadores.saldoPeriodo,
    })
  }, [contasReceberTodas, contasPagarTodas, valorMinimoCaixa, indicadores.saldoPeriodo])

  // Cálculo consolidado da PROJEÇÃO DE FLUXO DE CAIXA (30 e 60 dias)
  const projecaoFluxoCaixa = useMemo(() => {
    return calcularProjecaoFluxoCaixa({
      contasReceber: contasReceberTodas,
      contasPagar: contasPagarTodas,
      saldoAtual: indicadores.saldoPeriodo,
    })
  }, [contasReceberTodas, contasPagarTodas, indicadores.saldoPeriodo])

  // Lista unificada dos últimos títulos registrados
  const ultimosTitulosUnificados = useMemo(() => {
    interface TituloUnificado {
      id: string
      tipo: 'receber' | 'pagar'
      descricao: string
      entidadeNome: string
      dataVencimento?: string
      dataCriacao: string
      valor: number
      status?: string
      setor?: string
      formaQuitacao?: string
      origem?: string
      contaPagarOriginal?: ContaPagar
      contaReceberOriginal?: ContaReceber
    }

    const lista: TituloUnificado[] = []

    ultimosReceber.forEach((cr) => {
      lista.push({
        id: `cr_${cr.id}`,
        tipo: 'receber',
        descricao: cr.descricao || 'Título a Receber',
        entidadeNome: cr.expand?.cliente?.nome || cr.origem || 'Cliente Não Informado',
        dataVencimento: cr.data_vencimento,
        dataCriacao: cr.created,
        valor: Number(cr.valor || 0),
        status: cr.status,
        setor: cr.setor,
        formaQuitacao: cr.forma_quitacao,
        origem: cr.origem,
        contaReceberOriginal: cr,
      })
    })

    ultimosPagar.forEach((cp) => {
      lista.push({
        id: `cp_${cp.id}`,
        tipo: 'pagar',
        descricao: cp.descricao || 'Título a Pagar',
        entidadeNome: cp.expand?.fornecedor?.nome || cp.origem || 'Fornecedor Não Informado',
        dataVencimento: cp.data_vencimento,
        dataCriacao: cp.created,
        valor: Number(cp.valor || 0),
        status: cp.status,
        setor: cp.setor,
        origem: cp.origem,
        contaPagarOriginal: cp,
      })
    })

    // Ordenar por data de criação decrescente
    lista.sort((a, b) => b.dataCriacao.localeCompare(a.dataCriacao))

    if (abaTitulos === 'receber') return lista.filter((t) => t.tipo === 'receber')
    if (abaTitulos === 'pagar') return lista.filter((t) => t.tipo === 'pagar')
    return lista
  }, [ultimosReceber, ultimosPagar, abaTitulos])

  // Componente de Badge de Variação no estilo NexaFin (contraste escuro garantido)
  const renderComparativoBadge = (
    variacao: { percent: number; direcao: 'up' | 'down' | 'equal' } | null,
    tipo: 'positivo_se_sobe' | 'negativo_se_sobe' = 'positivo_se_sobe',
  ) => {
    if (!variacao) {
      return (
        <span
          className="inline-flex items-center gap-1 text-[11px] text-slate-500 font-medium"
          title="Não há histórico registrado no mês anterior para cálculo de variação"
        >
          <Minus className="h-3 w-3 text-slate-600" />
          sem base
        </span>
      )
    }

    if (variacao.direcao === 'equal' || variacao.percent === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
          <Minus className="h-3 w-3 text-slate-500" />
          0% vs. mês anterior
        </span>
      )
    }

    const subiu = variacao.direcao === 'up'
    const ehBom = tipo === 'positivo_se_sobe' ? subiu : !subiu

    return (
      <span
        className={cn(
          'inline-flex items-center gap-1 text-[11px] font-bold',
          ehBom ? 'text-emerald-400' : 'text-rose-400',
        )}
      >
        {subiu ? (
          <ArrowUpRight className="h-3.5 w-3.5 text-current" />
        ) : (
          <ArrowDownRight className="h-3.5 w-3.5 text-current" />
        )}
        <span>{variacao.percent}% vs. mês anterior</span>
      </span>
    )
  }

  // Se não for Administrador, não tem acesso a esta tela (redireciona para /painel)
  if (!isAdmin) {
    return <Navigate to="/painel" replace />
  }

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736] shadow-sm">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32 bg-slate-800" />
            <Skeleton className="h-7 w-64 bg-slate-800" />
            <Skeleton className="h-4 w-80 bg-slate-800" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-36 bg-slate-800" />
            <Skeleton className="h-8 w-24 bg-slate-800" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="border-[#222736] bg-[#151821] p-4 space-y-3">
              <Skeleton className="h-4 w-28 bg-slate-800" />
              <Skeleton className="h-8 w-36 bg-slate-800" />
              <Skeleton className="h-3 w-full bg-slate-800" />
            </Card>
          ))}
        </div>

        <Card className="border-[#222736] bg-[#151821] p-5 space-y-4">
          <Skeleton className="h-6 w-56 bg-slate-800" />
          <div className="space-y-2">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-12 w-full bg-slate-800" />
            ))}
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* CABEÇALHO DO PAINEL DE INDICADORES DO ADMINISTRADOR */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736]">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
              <ShieldCheck className="w-3 h-3 mr-1" />
              Painel Executivo SAFI &bull; Saúde Financeira
            </span>
            <span className="text-xs text-slate-400">Tempo real</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight">
            Dashboard Executivo
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Visão geral consolidada de liquidez, caixas PJ/PF, inadimplência e projeção para{' '}
            <strong className="text-slate-200">{currentOption.label}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="bg-[#0B0C11] text-[#D4AF37] border-[#222736] font-semibold px-3 py-1.5 text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 mr-1.5 text-[#D4AF37]" />
            Período: {currentOption.label}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => carregarDados(true)}
            disabled={recarregando}
            className="h-8 text-xs text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B] hover:text-white"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', recarregando && 'animate-spin')} />
            Atualizar
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setErroTransferencia(null)
              setTransfOrigem('pj')
              setTransfDestino('pf')
              setTransfValor('')
              setTransfData(obterHojeLocalIso())
              setTransfObservacao('')
              setModalTransferenciaAberto(true)
            }}
            className="h-8 text-xs bg-[#D4AF37] text-[#0B0C11] hover:bg-[#D4AF37]/90 font-bold shadow-sm"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 mr-1.5" />
            Transferir entre Caixas
          </Button>
          <Link to="/relatorios">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-8 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B] hover:text-white"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5 text-[#D4AF37]" />
              Relatórios DRE
            </Button>
          </Link>
        </div>
      </div>

      {/* BLOCO EXECUTIVO DE SALDOS DE CAIXA: CAIXA PJ, CAIXA PF E SALDO GERAL */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <Wallet className="h-4 w-4 text-[#0F4C81]" />
              Saldos em Caixa (Pessoa Jurídica vs Pessoa Física)
            </h3>
            <p className="text-[11px] text-slate-400">
              Controle segregado de disponibilidades com neutralidade em transferências internas
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setErroTransferencia(null)
              setTransfOrigem('pj')
              setTransfDestino('pf')
              setTransfValor('')
              setTransfData(obterHojeLocalIso())
              setTransfObservacao('')
              setModalTransferenciaAberto(true)
            }}
            className="h-7 text-[11px] border-[#0F4C81]/30 text-[#0F4C81] hover:bg-[#0F4C81]/5 font-semibold"
          >
            <ArrowLeftRight className="w-3 h-3 mr-1" />
            Nova Transferência
          </Button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Caixa PJ */}
          <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden hover:border-[#353C50] transition-colors">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#D4AF37]" />
            <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                  Pessoa Jurídica
                </span>
                <CardTitle className="text-sm font-bold text-slate-200 mt-1">Caixa PJ</CardTitle>
              </div>
              <div className="h-8 w-8 rounded-lg bg-[#0B0C11] border border-[#222736] text-[#D4AF37] flex items-center justify-center font-black text-xs">
                PJ
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-1 space-y-2">
              <p
                className={cn(
                  'text-2xl sm:text-3xl font-black tracking-tight tabular-nums',
                  saldosCaixas.saldoPJ >= 0 ? 'text-slate-100' : 'text-rose-400',
                )}
              >
                {formatarMoeda(saldosCaixas.saldoPJ)}
              </p>
              <div className="pt-2 border-t border-[#222736] text-[11px] text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Entradas PJ:</span>
                  <strong className="text-emerald-400 tabular-nums">
                    +{formatarMoeda(saldosCaixas.entradasPJ)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Saídas PJ:</span>
                  <strong className="text-rose-400 tabular-nums">
                    -{formatarMoeda(saldosCaixas.saidasPJ)}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5 border-t border-[#222736]/60">
                  <span>Transf. líquidas:</span>
                  <span
                    className={cn(
                      'font-medium tabular-nums',
                      saldosCaixas.transferenciasLiquidasPJ > 0
                        ? 'text-emerald-400'
                        : saldosCaixas.transferenciasLiquidasPJ < 0
                          ? 'text-rose-400'
                          : 'text-slate-500',
                    )}
                  >
                    {saldosCaixas.transferenciasLiquidasPJ > 0 ? '+' : ''}
                    {formatarMoeda(saldosCaixas.transferenciasLiquidasPJ)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Caixa PF */}
          <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden hover:border-[#353C50] transition-colors">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500" />
            <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  Pessoa Física
                </span>
                <CardTitle className="text-sm font-bold text-slate-200 mt-1">Caixa PF</CardTitle>
              </div>
              <div className="h-8 w-8 rounded-lg bg-[#0B0C11] border border-[#222736] text-emerald-400 flex items-center justify-center font-black text-xs">
                PF
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-1 space-y-2">
              <p
                className={cn(
                  'text-2xl sm:text-3xl font-black tracking-tight tabular-nums',
                  saldosCaixas.saldoPF >= 0 ? 'text-emerald-400' : 'text-rose-400',
                )}
              >
                {formatarMoeda(saldosCaixas.saldoPF)}
              </p>
              <div className="pt-2 border-t border-[#222736] text-[11px] text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Entradas PF:</span>
                  <strong className="text-emerald-400 tabular-nums">
                    +{formatarMoeda(saldosCaixas.entradasPF)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Saídas PF:</span>
                  <strong className="text-rose-400 tabular-nums">
                    -{formatarMoeda(saldosCaixas.saidasPF)}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5 border-t border-[#222736]/60">
                  <span>Transf. líquidas:</span>
                  <span
                    className={cn(
                      'font-medium tabular-nums',
                      saldosCaixas.transferenciasLiquidasPF > 0
                        ? 'text-emerald-400'
                        : saldosCaixas.transferenciasLiquidasPF < 0
                          ? 'text-rose-400'
                          : 'text-slate-500',
                    )}
                  >
                    {saldosCaixas.transferenciasLiquidasPF > 0 ? '+' : ''}
                    {formatarMoeda(saldosCaixas.transferenciasLiquidasPF)}
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Saldo Geral Consolidado (PJ + PF) */}
          <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden hover:border-[#353C50] transition-colors">
            <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#D4AF37]" />
            <CardHeader className="pb-2 pt-4 px-4 flex flex-row items-center justify-between">
              <div>
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                  Consolidado Total
                </span>
                <CardTitle className="text-sm font-bold text-slate-200 mt-1">
                  Saldo Geral (PJ + PF)
                </CardTitle>
              </div>
              <div className="h-8 w-8 rounded-lg bg-[#0B0C11] border border-[#222736] text-[#D4AF37] flex items-center justify-center font-black text-xs">
                TOTAL
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-4 pt-1 space-y-2">
              <p
                className={cn(
                  'text-2xl sm:text-3xl font-black tracking-tight tabular-nums',
                  saldosCaixas.saldoGeral >= 0 ? 'text-[#F3E5AB]' : 'text-rose-400',
                )}
              >
                {formatarMoeda(saldosCaixas.saldoGeral)}
              </p>
              <div className="pt-2 border-t border-[#222736] text-[11px] text-slate-400 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Total de Entradas:</span>
                  <strong className="text-emerald-400 tabular-nums">
                    +{formatarMoeda(saldosCaixas.totalEntradas)}
                  </strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Total de Saídas:</span>
                  <strong className="text-rose-400 tabular-nums">
                    -{formatarMoeda(saldosCaixas.totalSaidas)}
                  </strong>
                </div>
                <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5 border-t border-[#222736]/60">
                  <span>Impacto de Transferências:</span>
                  <span className="font-semibold text-slate-400">R$ 0,00 (Neutro)</span>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* OS 5 CARDS PRINCIPAIS DE INDICADORES (ESTILO NEXAFIN COM SPARKLINES) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Principais Indicadores Financeiros
          </h3>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Valores consolidados em tempo real &bull; {currentOption.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total a Receber em Aberto */}
          <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] flex flex-col justify-between p-4 rounded-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/30">
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300">
                    Receita total a receber
                  </span>
                </div>
                <Link
                  to="/contas-receber"
                  className="text-slate-500 hover:text-slate-300 p-0.5 rounded transition-colors"
                  title="Ver contas a receber"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-3">
                <p className="text-2xl font-black text-slate-100 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(indicadores.totalReceberAberto)}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>
                    {indicadores.qtdReceberAberto}{' '}
                    {indicadores.qtdReceberAberto === 1 ? 'título' : 'títulos'}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#222736]/70 flex items-end justify-between gap-2">
              <div className="shrink-0">
                {renderComparativoBadge(indicadores.variacaoReceberAberto, 'positivo_se_sobe')}
              </div>
              <SparklineSvg
                data={[15, 24, 20, 32, 28, 42, 38, 55, 62]}
                color="#10B981"
                width={86}
                height={28}
              />
            </div>
          </Card>

          {/* Card 2: Total a Pagar em Aberto */}
          <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] flex flex-col justify-between p-4 rounded-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                    <ArrowDownCircle className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300">Total a pagar</span>
                </div>
                <Link
                  to="/contas-pagar"
                  className="text-slate-500 hover:text-slate-300 p-0.5 rounded transition-colors"
                  title="Ver contas a pagar"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-3">
                <p className="text-2xl font-black text-slate-100 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(indicadores.totalPagarAberto)}
                </p>
                <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                  <span>
                    {indicadores.qtdPagarAberto}{' '}
                    {indicadores.qtdPagarAberto === 1 ? 'conta' : 'contas'}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#222736]/70 flex items-end justify-between gap-2">
              <div className="shrink-0">
                {renderComparativoBadge(indicadores.variacaoPagarAberto, 'negativo_se_sobe')}
              </div>
              <SparklineSvg
                data={[22, 18, 30, 24, 28, 36, 32, 40, 38]}
                color="#EF4444"
                width={86}
                height={28}
              />
            </div>
          </Card>

          {/* Card 3: Saldo do Mês */}
          <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] flex flex-col justify-between p-4 rounded-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div
                    className={cn(
                      'h-7 w-7 rounded-lg flex items-center justify-center shrink-0 border',
                      indicadores.saldoPeriodo >= 0
                        ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                        : 'bg-rose-500/15 text-rose-400 border-rose-500/30',
                    )}
                  >
                    {indicadores.saldoPeriodo >= 0 ? (
                      <TrendingUp className="h-3.5 w-3.5" />
                    ) : (
                      <TrendingDown className="h-3.5 w-3.5" />
                    )}
                  </div>
                  <span className="text-xs font-semibold text-slate-300">Saldo do mês</span>
                </div>
                <Badge
                  variant="outline"
                  className="text-[9px] px-1 py-0 h-4 border-[#222736] text-slate-400 font-medium"
                >
                  {currentOption.label}
                </Badge>
              </div>

              <div className="mt-3">
                <p
                  className={cn(
                    'text-2xl font-black tracking-tight tabular-nums font-mono',
                    indicadores.saldoPeriodo >= 0 ? 'text-emerald-400' : 'text-rose-400',
                  )}
                >
                  {formatarMoeda(indicadores.saldoPeriodo)}
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                  <span className="text-emerald-400 font-medium">
                    +{formatarMoeda(indicadores.entradasPeriodo)}
                  </span>
                  <span className="text-slate-600">&minus;</span>
                  <span className="text-rose-400 font-medium">
                    -{formatarMoeda(indicadores.saidasPeriodo)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#222736]/70 flex items-end justify-between gap-2">
              <div className="shrink-0">
                {renderComparativoBadge(indicadores.variacaoSaldoPeriodo, 'positivo_se_sobe')}
              </div>
              <SparklineSvg
                data={
                  indicadores.saldoPeriodo >= 0
                    ? [20, 26, 22, 34, 38, 48, 52]
                    : [50, 42, 38, 30, 26, 20, 14]
                }
                color={indicadores.saldoPeriodo >= 0 ? '#10B981' : '#EF4444'}
                width={86}
                height={28}
              />
            </div>
          </Card>

          {/* Card 4: Recebíveis em atraso (Inadimplência) */}
          <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] flex flex-col justify-between p-4 rounded-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-rose-500/15 text-rose-400 flex items-center justify-center shrink-0 border border-rose-500/30">
                    <Clock className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300">Recebíveis em atraso</span>
                </div>
                <Link
                  to="/devedores"
                  className="text-slate-500 hover:text-slate-300 p-0.5 rounded transition-colors"
                  title="Ver cobranças e inadimplentes"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </Link>
              </div>

              <div className="mt-3">
                <p className="text-2xl font-black text-rose-400 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(indicadores.valorTotalAtraso)}
                </p>
                <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-1">
                  <Users2 className="h-3 w-3 text-amber-400" />
                  <span>
                    {indicadores.qtdDevedoresAtraso}{' '}
                    {indicadores.qtdDevedoresAtraso === 1 ? 'devedor' : 'devedores'} (
                    {indicadores.qtdTitulosAtraso} títulos)
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#222736]/70 flex items-end justify-between gap-2">
              <div className="shrink-0">
                {renderComparativoBadge(indicadores.variacaoValorAtraso, 'negativo_se_sobe')}
              </div>
              <SparklineSvg
                data={[18, 22, 26, 32, 28, 38, 44, 48]}
                color="#EF4444"
                width={86}
                height={28}
              />
            </div>
          </Card>

          {/* Card 5: Projeção (próximos 30 dias) */}
          <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] flex flex-col justify-between p-4 rounded-xl">
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="h-7 w-7 rounded-lg bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/30">
                    <BarChart2 className="h-3.5 w-3.5" />
                  </div>
                  <span className="text-xs font-semibold text-slate-300">Projeção (30 dias)</span>
                </div>
                <span className="text-slate-500 p-0.5" title="Projeção para os próximos 30 dias">
                  <MoreHorizontal className="h-4 w-4" />
                </span>
              </div>

              <div className="mt-3">
                <p className="text-2xl font-black text-slate-100 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(indicadores.aVencer30Total)}
                </p>
                <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                  <span className="text-emerald-400">
                    Rec: {formatarMoeda(indicadores.aVencer30Receber)}
                  </span>
                  <span className="text-rose-400">
                    Pag: {formatarMoeda(indicadores.aVencer30Pagar)}
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-3 pt-2.5 border-t border-[#222736]/70 flex items-end justify-between gap-2">
              <div className="shrink-0 text-[11px] text-slate-400 flex items-center gap-1 font-semibold text-sky-400">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>{indicadores.qtdVencer30Total} previstos</span>
              </div>
              <SparklineSvg
                data={[24, 28, 35, 30, 42, 48, 45, 58, 65]}
                color="#0284C7"
                width={86}
                height={28}
              />
            </div>
          </Card>
        </div>
      </section>

      {/* ÁREA DE ALERTAS AUTOMÁTICOS DO ADMINISTRADOR */}
      <AreaAlertasAdministrador
        alertas={alertasAdministrador}
        onAtualizar={() => carregarDados(true)}
      />

      {/* PROJEÇÃO DE FLUXO DE CAIXA (30 E 60 DIAS) COM EVOLUÇÃO SEMANAL */}
      <ProjecaoFluxoCaixa
        projecao={projecaoFluxoCaixa}
        saldoAtualReal={indicadores.saldoPeriodo}
        onAtualizar={() => carregarDados(true)}
      />

      {/* ANÁLISE DE INADIMPLÊNCIA & RANKING DE DEVEDORES (ADMINISTRADOR) */}
      <RankingInadimplencia
        contasReceber={contasReceberTodas}
        onAtualizar={() => carregarDados(true)}
      />

      {/* ÁREA DE PERGUNTAS E RESPOSTAS EM LINGUAGEM NATURAL (EXCLUSIVO ADMINISTRADOR) */}
      <AreaPerguntasRespostasAdmin onAtualizarDados={() => carregarDados(true)} />

      {/* DETALHAMENTO DAS CONTAS A VENCER NOS PRÓXIMOS 30 DIAS */}
      <section className="bg-[#151821] rounded-xl border border-[#222736] p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#222736]">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center border border-[#D4AF37]/20">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">
                Detalhamento dos Próximos 30 Dias (Projeção de Caixa)
              </h3>
              <p className="text-xs text-slate-400">
                Fluxo de liquidez previsto para os próximos 30 dias corridos a partir de hoje
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link to="/contas-receber">
              <Button
                variant="outline"
                size="sm"
                className="text-xs h-8 text-emerald-400 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B]"
              >
                + Receber Títulos
              </Button>
            </Link>
            <Link to="/contas-pagar">
              <Button
                variant="outline"
                size="sm"
                className="text-xs h-8 text-rose-400 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B]"
              >
                Pagar Compromissos
              </Button>
            </Link>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4">
          <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowUpCircle className="h-4 w-4" />
                Previsão de Entradas
              </span>
              <Badge className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 text-[10px] font-bold">
                {indicadores.qtdVencer30Receber} títulos
              </Badge>
            </div>
            <p className="text-2xl font-black text-emerald-400 mt-2 tabular-nums">
              {formatarMoeda(indicadores.aVencer30Receber)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Mensalidades, honorários e serviços previstos para os próximos 30 dias
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736]">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                <ArrowDownCircle className="h-4 w-4" />
                Previsão de Saídas
              </span>
              <Badge className="bg-rose-500/15 text-rose-400 border-rose-500/30 text-[10px] font-bold">
                {indicadores.qtdVencer30Pagar} compromissos
              </Badge>
            </div>
            <p className="text-2xl font-black text-rose-400 mt-2 tabular-nums">
              {formatarMoeda(indicadores.aVencer30Pagar)}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Fornecedores, custos operacionais e obrigações com vencimento programado
            </p>
          </div>

          <div
            className={cn(
              'p-4 rounded-xl border flex flex-col justify-between bg-[#0B0C11] border-[#222736]',
            )}
          >
            <div>
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Scale className="h-4 w-4 text-[#D4AF37]" />
                  Balanço Projetado
                </span>
                <Badge
                  className={cn(
                    'text-[10px] font-bold',
                    indicadores.aVencer30Receber >= indicadores.aVencer30Pagar
                      ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                      : 'bg-amber-500/15 text-amber-400 border-amber-500/30',
                  )}
                >
                  {indicadores.aVencer30Receber >= indicadores.aVencer30Pagar
                    ? 'Superávit Previsto'
                    : 'Atenção ao Caixa'}
                </Badge>
              </div>
              <p
                className={cn(
                  'text-2xl font-black mt-2 tabular-nums',
                  indicadores.aVencer30Receber >= indicadores.aVencer30Pagar
                    ? 'text-emerald-400'
                    : 'text-amber-400',
                )}
              >
                {formatarMoeda(indicadores.aVencer30Receber - indicadores.aVencer30Pagar)}
              </p>
            </div>
            <p className="text-[11px] text-slate-400 mt-2">
              Diferença entre entradas e saídas previstas para os próximos 30 dias corridos
            </p>
          </div>
        </div>
      </section>

      {/* LISTA DOS ÚLTIMOS TÍTULOS A RECEBER E A PAGAR REGISTRADOS (Estilo Tabela NexaFin) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-100">
                Últimos Títulos Registrados no Sistema
              </h3>
              <Badge
                variant="outline"
                className="text-xs font-semibold text-slate-400 border-[#222736]"
              >
                {ultimosTitulosUnificados.length} recentes
              </Badge>
            </div>
            <p className="text-xs text-slate-400">
              Lançamentos a receber e a pagar mais recentes, com cliente/fornecedor, vencimento e
              status tabular
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Tabs value={abaTitulos} onValueChange={(v) => setAbaTitulos(v as any)}>
              <TabsList className="bg-[#151821] border border-[#222736] p-0.5 h-8">
                <TabsTrigger
                  value="todos"
                  className="text-xs h-7 px-3 font-semibold data-[state=active]:bg-[#222736] data-[state=active]:text-white"
                >
                  Todos
                </TabsTrigger>
                <TabsTrigger
                  value="receber"
                  className="text-xs h-7 px-3 font-semibold text-emerald-400 data-[state=active]:bg-[#222736]"
                >
                  A Receber
                </TabsTrigger>
                <TabsTrigger
                  value="pagar"
                  className="text-xs h-7 px-3 font-semibold text-rose-400 data-[state=active]:bg-[#222736]"
                >
                  A Pagar
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        </div>

        <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#11131B] text-slate-400 font-semibold border-b border-[#222736]">
                <tr>
                  <th className="py-3 px-4 text-left">Tipo</th>
                  <th className="py-3 px-4 text-left">Descrição do Título</th>
                  <th className="py-3 px-4 text-left">Cliente / Fornecedor</th>
                  <th className="py-3 px-4 text-left">Setor</th>
                  <th className="py-3 px-4 text-left">Vencimento</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Valor</th>
                  <th className="py-3 px-3 text-center">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222736]">
                {ultimosTitulosUnificados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      Nenhum título financeiro encontrado.
                    </td>
                  </tr>
                ) : (
                  ultimosTitulosUnificados.map((titulo) => {
                    const ehReceber = titulo.tipo === 'receber'
                    const corSetor = obterCorSetor(titulo.setor)
                    const nomeSetor = obterNomeSetor(titulo.setor)

                    return (
                      <tr key={titulo.id} className="hover:bg-[#1B1F2B] transition-colors">
                        {/* Tipo */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          {ehReceber ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/25">
                              <ArrowUpCircle className="h-3 w-3" />
                              Receber
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/25">
                              <ArrowDownCircle className="h-3 w-3" />
                              Pagar
                            </span>
                          )}
                        </td>

                        {/* Descrição */}
                        <td className="py-3 px-4">
                          <span className="font-semibold text-slate-100 block truncate max-w-[240px]">
                            {titulo.descricao}
                          </span>
                          {titulo.formaQuitacao && (
                            <span className="text-[10px] text-slate-400">
                              Quitado via: {titulo.formaQuitacao}
                            </span>
                          )}
                        </td>

                        {/* Cliente / Fornecedor */}
                        <td className="py-3 px-4 text-slate-300 whitespace-nowrap">
                          <span
                            className="font-medium truncate max-w-[180px] block"
                            title={titulo.entidadeNome}
                          >
                            {titulo.entidadeNome}
                          </span>
                        </td>

                        {/* Setor */}
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border border-[#222736]"
                            style={{
                              backgroundColor: 'rgba(21, 24, 33, 0.9)',
                              color: corSetor.cor,
                            }}
                          >
                            {nomeSetor}
                          </span>
                        </td>

                        {/* Vencimento */}
                        <td className="py-3 px-4 whitespace-nowrap text-slate-400 font-medium tabular-nums">
                          {formatarData(titulo.dataVencimento)}
                        </td>

                        {/* Badge de Status */}
                        <td className="py-3 px-4 text-center whitespace-nowrap">
                          <StatusContaBadge
                            status={titulo.status}
                            dataVencimento={titulo.dataVencimento}
                            tipo={titulo.tipo}
                          />
                        </td>

                        {/* Valor */}
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span
                            className={cn(
                              'font-bold text-xs tabular-nums',
                              ehReceber ? 'text-emerald-400' : 'text-rose-400',
                            )}
                          >
                            {ehReceber ? '+' : '-'}
                            {formatarMoeda(titulo.valor)}
                          </span>
                        </td>

                        {/* Ação rápida para abrir a tela de origem */}
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <Link to={ehReceber ? '/contas-receber' : '/contas-pagar'}>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 px-2 text-[11px] text-[#D4AF37] hover:bg-[#222736] font-medium"
                            >
                              Abrir
                              <ArrowRight className="h-3 w-3 ml-1" />
                            </Button>
                          </Link>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </section>

      {/* MODAL: TRANSFERIR ENTRE CAIXAS (PJ <-> PF) */}
      <Dialog open={modalTransferenciaAberto} onOpenChange={setModalTransferenciaAberto}>
        <DialogContent className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-100 flex items-center gap-2">
              <ArrowLeftRight className="h-5 w-5 text-[#D4AF37]" />
              Transferir entre Caixas
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Movimente recursos entre o Caixa PJ e o Caixa PF sem afetar receitas ou despesas da
              empresa.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmarTransferencia} className="space-y-4 pt-2">
            {erroTransferencia && (
              <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-lg text-xs text-rose-400 flex items-start gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span className="flex-1">{erroTransferencia}</span>
              </div>
            )}

            {/* Origem e Destino com botão de inversão */}
            <div className="p-3 rounded-lg border border-[#222736] bg-[#0B0C11] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                {/* Caixa de Origem */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-300">Caixa de Origem *</Label>
                  <SelectUi
                    value={transfOrigem}
                    onValueChange={(val: 'pj' | 'pf') => {
                      setTransfOrigem(val)
                      setErroTransferencia(null)
                    }}
                  >
                    <SelectTriggerUi className="bg-[#151821] border-[#222736] text-slate-200 h-9 text-xs">
                      <SelectValueUi />
                    </SelectTriggerUi>
                    <SelectContentUi className="bg-[#151821] border-[#222736] text-slate-200">
                      <SelectItemUi value="pj" className="text-xs">
                        Caixa PJ (Pessoa Jurídica)
                      </SelectItemUi>
                      <SelectItemUi value="pf" className="text-xs">
                        Caixa PF (Pessoa Física)
                      </SelectItemUi>
                    </SelectContentUi>
                  </SelectUi>
                  <span className="text-[10px] text-slate-400 block tabular-nums">
                    Saldo atual:{' '}
                    {formatarMoeda(
                      transfOrigem === 'pj' ? saldosCaixas.saldoPJ : saldosCaixas.saldoPF,
                    )}
                  </span>
                </div>

                {/* Caixa de Destino */}
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-300">Caixa de Destino *</Label>
                  <SelectUi
                    value={transfDestino}
                    onValueChange={(val: 'pj' | 'pf') => {
                      setTransfDestino(val)
                      setErroTransferencia(null)
                    }}
                  >
                    <SelectTriggerUi className="bg-[#151821] border-[#222736] text-slate-200 h-9 text-xs">
                      <SelectValueUi />
                    </SelectTriggerUi>
                    <SelectContentUi className="bg-[#151821] border-[#222736] text-slate-200">
                      <SelectItemUi value="pj" className="text-xs">
                        Caixa PJ (Pessoa Jurídica)
                      </SelectItemUi>
                      <SelectItemUi value="pf" className="text-xs">
                        Caixa PF (Pessoa Física)
                      </SelectItemUi>
                    </SelectContentUi>
                  </SelectUi>
                  <span className="text-[10px] text-slate-400 block tabular-nums">
                    Saldo atual:{' '}
                    {formatarMoeda(
                      transfDestino === 'pj' ? saldosCaixas.saldoPJ : saldosCaixas.saldoPF,
                    )}
                  </span>
                </div>
              </div>

              <div className="flex justify-center pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleInverterCaixasTransferencia}
                  className="h-7 text-[11px] text-slate-300 border-[#222736] bg-[#151821] hover:bg-[#1B1F2B]"
                >
                  <ArrowLeftRight className="h-3 w-3 mr-1 text-[#D4AF37]" />
                  Inverter Origem / Destino
                </Button>
              </div>
            </div>

            {/* Valor e Data */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="transfValor" className="text-xs font-semibold text-slate-300">
                  Valor (R$) *
                </Label>
                <div className="relative">
                  <span className="absolute left-3 top-2 text-xs font-bold text-slate-500">R$</span>
                  <Input
                    id="transfValor"
                    type="text"
                    inputMode="decimal"
                    placeholder="0,00"
                    value={transfValor}
                    onChange={(e) => {
                      setTransfValor(e.target.value)
                      setErroTransferencia(null)
                    }}
                    className="pl-9 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 font-semibold tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="transfData" className="text-xs font-semibold text-slate-300">
                  Data da Transferência *
                </Label>
                <Input
                  id="transfData"
                  type="date"
                  value={transfData}
                  onChange={(e) => setTransfData(e.target.value)}
                  className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100"
                  required
                />
              </div>
            </div>

            {/* Observação Opcional */}
            <div className="space-y-1.5">
              <Label htmlFor="transfObs" className="text-xs font-semibold text-slate-300">
                Observação (opcional)
              </Label>
              <Textarea
                id="transfObs"
                rows={2}
                placeholder="Ex.: Aporte de capital de giro, retirada autorizada, acerto entre contas..."
                value={transfObservacao}
                onChange={(e) => setTransfObservacao(e.target.value)}
                className="text-xs bg-[#0B0C11] border-[#222736] text-slate-100 resize-none"
              />
            </div>

            <DialogFooter className="pt-2 gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalTransferenciaAberto(false)}
                disabled={salvandoTransferencia}
                className="text-xs border-[#222736] text-slate-300 hover:bg-[#0B0C11]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoTransferencia}
                className="text-xs bg-[#D4AF37] text-[#0B0C11] hover:bg-[#D4AF37]/90 font-bold"
              >
                {salvandoTransferencia ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 mr-1.5" />
                    Confirmar Transferência
                  </>
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* BANNER INFORMATIVO & ATALHOS EXECUTIVOS */}
      <div className="bg-[#151821] border border-[#222736] p-5 sm:p-6 rounded-xl text-white shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center md:text-left">
          <h4 className="text-base sm:text-lg font-bold flex items-center justify-center md:justify-start gap-2 text-slate-100">
            <Building2 className="h-5 w-5 text-[#D4AF37]" />
            Gestão Estratégica Infolegis
          </h4>
          <p className="text-xs sm:text-sm text-slate-400">
            Acompanhe indicadores detalhados nos outros módulos ou exporte relatórios consolidados
            para prestação de contas.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link to="/contas-receber">
            <Button
              size="sm"
              className="bg-[#D4AF37] text-[#0B0C11] hover:bg-[#D4AF37]/90 text-xs font-bold"
            >
              + Nova Receita
            </Button>
          </Link>
          <Link to="/contas-pagar">
            <Button
              size="sm"
              variant="outline"
              className="bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#1B1F2B] text-xs font-medium"
            >
              + Nova Despesa
            </Button>
          </Link>
          <Link to="/devedores">
            <Button
              size="sm"
              variant="outline"
              className="bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#1B1F2B] text-xs font-medium"
            >
              Régua & Inadimplentes
            </Button>
          </Link>
          <Link to="/painel">
            <Button
              size="sm"
              variant="outline"
              className="bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#1B1F2B] text-xs font-medium"
            >
              Painel Financeiro
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
