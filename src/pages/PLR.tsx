import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import {
  PieChart,
  Plus,
  Pencil,
  Trash2,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Calendar as CalendarIcon,
  UserCheck,
  Loader2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Info,
  Scale,
  Sparkles,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { plrPeriodosService, plrDistribuicoesService } from '@/services/plr'
import { colaboradoresService } from '@/services/colaboradores'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import { recibosService } from '@/services/recibos'
import { ReciboModal } from '@/components/ReciboModal'
import {
  formatarMoeda,
  formatarData,
  type PLRPeriodo,
  type PLRDistribuicao,
  type Colaborador,
  type StatusPLRDistribuicao,
  type ContaReceber,
  type ContaPagar,
  type Recibo,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function PLR() {
  const { toast } = useToast()
  const { selectedMonth, currentOption } = useMonthFilter()

  // Alternador de escopo de período: por padrão focado no mês selecionado no cabeçalho
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Estados principais
  const [periodos, setPeriodos] = useState<PLRPeriodo[]>([])
  const [periodoAtivoId, setPeriodoAtivoId] = useState<string>('')
  const [distribuicoes, setDistribuicoes] = useState<PLRDistribuicao[]>([])
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros de listagem de distribuições
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')

  // Modais de Período
  const [modalPeriodoAberto, setModalPeriodoAberto] = useState(false)
  const [periodoEmEdicao, setPeriodoEmEdicao] = useState<PLRPeriodo | null>(null)
  const [periodoParaExcluir, setPeriodoParaExcluir] = useState<PLRPeriodo | null>(null)
  const [salvandoPeriodo, setSalvandoPeriodo] = useState(false)
  const [formPeriodoNome, setFormPeriodoNome] = useState('')
  const [formPeriodoDataInicio, setFormPeriodoDataInicio] = useState('')
  const [formPeriodoDataFim, setFormPeriodoDataFim] = useState('')
  const [formPeriodoLucroManual, setFormPeriodoLucroManual] = useState('')

  // Modais de Distribuição
  const [modalDistribuicaoAberto, setModalDistribuicaoAberto] = useState(false)
  const [distribuicaoEmEdicao, setDistribuicaoEmEdicao] = useState<PLRDistribuicao | null>(null)
  const [distribuicaoParaExcluir, setDistribuicaoParaExcluir] = useState<PLRDistribuicao | null>(
    null,
  )
  const [salvandoDistribuicao, setSalvandoDistribuicao] = useState(false)

  // Recibo Modal
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)
  const [formDistColaborador, setFormDistColaborador] = useState('')
  const [formDistPercentual, setFormDistPercentual] = useState('')
  const [formDistValor, setFormDistValor] = useState('')
  const [formDistObservacao, setFormDistObservacao] = useState('')
  const [formDistStatus, setFormDistStatus] = useState<StatusPLRDistribuicao>('Pendente')

  // Estados de confirmação de descarte
  const [confirmarDescartePeriodoAberto, setConfirmarDescartePeriodoAberto] = useState(false)
  const [confirmarDescarteDistribuicaoAberto, setConfirmarDescarteDistribuicaoAberto] =
    useState(false)

  // Carregar dados de forma otimizada por período e mês
  const carregarDados = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true)
        }

        // 1. Carrega colaboradores e períodos (por mês ou todos os períodos)
        const [periodosList, colabList] = await Promise.all([
          apenasMesSelecionado
            ? plrPeriodosService.listarPorMes(selectedMonth)
            : plrPeriodosService.listar(),
          colaboradoresService.listar(),
        ])

        setPeriodos(periodosList)
        setColaboradores(colabList)

        // Determinar qual período deve ficar ativo
        let idAtivo = periodoAtivoId
        if (!idAtivo || !periodosList.some((p) => p.id === idAtivo)) {
          idAtivo = periodosList.length > 0 ? periodosList[0].id : ''
          setPeriodoAtivoId(idAtivo)
        }

        // 2. Carrega as contas a pagar e receber estritamente para o período ativo ou mês selecionado
        // Isso evita baixar a coleção inteira com milhares de registros históricos no primeiro load.
        const periodoFoco = periodosList.find((p) => p.id === idAtivo)
        let pagarPromise: Promise<ContaPagar[]>
        let receberPromise: Promise<ContaReceber[]>

        if (periodoFoco?.data_inicio && periodoFoco?.data_fim) {
          pagarPromise = contasPagarService.listarPorIntervalo(
            periodoFoco.data_inicio,
            periodoFoco.data_fim,
          )
          receberPromise = contasReceberService.listarPorIntervalo(
            periodoFoco.data_inicio,
            periodoFoco.data_fim,
          )
        } else {
          // Quando não há período configurado ou em modo mês selecionado, busca apenas o mês ativo
          pagarPromise = contasPagarService.listarPorMes(selectedMonth)
          receberPromise = contasReceberService.listarPorMes(selectedMonth)
        }

        const [pagarList, receberList] = await Promise.all([pagarPromise, receberPromise])
        setContasPagar(pagarList)
        setContasReceber(receberList)
      } catch (err) {
        console.error('Erro ao carregar dados do PLR:', err)
        toast({
          title: 'Erro ao carregar',
          description: 'Não foi possível carregar os dados de PLR do sistema.',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    },
    [apenasMesSelecionado, selectedMonth, periodoAtivoId, toast],
  )

  // Carregar distribuições do período ativo
  const carregarDistribuicoes = useCallback(async (periodoId: string) => {
    if (!periodoId) {
      setDistribuicoes([])
      return
    }
    try {
      const dists = await plrDistribuicoesService.listar(periodoId)
      setDistribuicoes(dists)
    } catch (err) {
      console.error('Erro ao listar distribuições:', err)
    }
  }, [])

  // Atualizar lançamentos ao trocar de período ativo
  const carregarLancamentosParaPeriodo = useCallback(
    async (p: PLRPeriodo | null) => {
      try {
        if (p?.data_inicio && p?.data_fim) {
          const [pagarList, receberList] = await Promise.all([
            contasPagarService.listarPorIntervalo(p.data_inicio, p.data_fim),
            contasReceberService.listarPorIntervalo(p.data_inicio, p.data_fim),
          ])
          setContasPagar(pagarList)
          setContasReceber(receberList)
        } else {
          const [pagarList, receberList] = await Promise.all([
            contasPagarService.listarPorMes(selectedMonth),
            contasReceberService.listarPorMes(selectedMonth),
          ])
          setContasPagar(pagarList)
          setContasReceber(receberList)
        }
      } catch (err) {
        console.error('Erro ao recarregar lançamentos do período:', err)
      }
    },
    [selectedMonth],
  )

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useEffect(() => {
    if (periodoAtivoId) {
      carregarDistribuicoes(periodoAtivoId)
      const p = periodos.find((item) => item.id === periodoAtivoId) || null
      if (p) {
        carregarLancamentosParaPeriodo(p)
      }
    } else {
      setDistribuicoes([])
    }
  }, [periodoAtivoId, carregarDistribuicoes, periodos, carregarLancamentosParaPeriodo])

  // Subscrições realtime com debouncing centralizado via CollectionHub:
  // Evita rajadas de recarregamento e estouro de taxa quando ocorrem múltiplos eventos.
  const timerRealtimeRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scheduleRealtimeRefresh = useCallback(() => {
    if (timerRealtimeRef.current) clearTimeout(timerRealtimeRef.current)
    timerRealtimeRef.current = setTimeout(() => {
      carregarDados(true)
      if (periodoAtivoId) {
        carregarDistribuicoes(periodoAtivoId)
      }
    }, 1200)
  }, [carregarDados, periodoAtivoId, carregarDistribuicoes])

  useEffect(() => {
    return () => {
      if (timerRealtimeRef.current) clearTimeout(timerRealtimeRef.current)
    }
  }, [])

  useRealtime<PLRPeriodo>('plr_periodos', scheduleRealtimeRefresh)
  useRealtime<PLRDistribuicao>('plr_distribuicoes', scheduleRealtimeRefresh)
  useRealtime<Colaborador>('colaboradores', scheduleRealtimeRefresh)
  useRealtime<ContaPagar>('contas_pagar', scheduleRealtimeRefresh)
  useRealtime<ContaReceber>('contas_receber', scheduleRealtimeRefresh)

  // Período selecionado atualmente
  const periodoAtivo = useMemo(() => {
    return periodos.find((p) => p.id === periodoAtivoId) || null
  }, [periodos, periodoAtivoId])

  // Mapas para colaboradores
  const colaboradoresMap = useMemo(() => {
    const map = new Map<string, Colaborador>()
    colaboradores.forEach((c) => map.set(c.id, c))
    return map
  }, [colaboradores])

  // Cálculo financeiro do período ativo (Receitas - Despesas com lançamentos cadastrados)
  // Utiliza TODOS os lançamentos com data no período
  const dadosFinanceirosPeriodo = useMemo(() => {
    if (!periodoAtivo?.data_inicio || !periodoAtivo?.data_fim) {
      return {
        totalReceitas: 0,
        totalDespesas: 0,
        lucroCalculado: 0,
        lucroVigente: 0,
        temLucroManual: false,
        quantidadeReceitas: 0,
        quantidadeDespesas: 0,
      }
    }

    const dataIniStr = periodoAtivo.data_inicio.split('T')[0]
    const dataFimStr = periodoAtivo.data_fim.split('T')[0]

    // Receitas: contas_receber (campo data_vencimento ou data_recebimento — padrão: data_vencimento)
    const receitasNoPeriodo = contasReceber.filter((r) => {
      const dataStr = (r.data_recebimento || r.data_vencimento || '').split('T')[0]
      return dataStr >= dataIniStr && dataStr <= dataFimStr
    })

    // Despesas: contas_pagar (campo data_vencimento)
    const despesasNoPeriodo = contasPagar.filter((p) => {
      const dataStr = (p.data_pagamento || p.data_vencimento || '').split('T')[0]
      return dataStr >= dataIniStr && dataStr <= dataFimStr
    })

    const totalReceitas = receitasNoPeriodo.reduce((acc, r) => acc + (r.valor || 0), 0)
    const totalDespesas = despesasNoPeriodo.reduce((acc, p) => acc + (p.valor || 0), 0)
    const lucroCalculado = totalReceitas - totalDespesas

    const manualVal = periodoAtivo.lucro_distribuivel
    const temLucroManual = manualVal !== null && manualVal !== undefined && manualVal > 0
    const lucroVigente = temLucroManual ? (manualVal as number) : Math.max(0, lucroCalculado)

    return {
      totalReceitas,
      totalDespesas,
      lucroCalculado,
      lucroVigente,
      temLucroManual,
      quantidadeReceitas: receitasNoPeriodo.length,
      quantidadeDespesas: despesasNoPeriodo.length,
    }
  }, [periodoAtivo, contasReceber, contasPagar])

  // Métricas de distribuição do período
  const metricasDistribuicao = useMemo(() => {
    const totalDistribuido = distribuicoes.reduce((acc, d) => acc + (d.valor || 0), 0)
    const lucroVigente = dadosFinanceirosPeriodo.lucroVigente
    const saldoRestante = lucroVigente - totalDistribuido
    const percentualDistribuido = lucroVigente > 0 ? (totalDistribuido / lucroVigente) * 100 : 0

    const totalPago = distribuicoes
      .filter((d) => d.status === 'Pago')
      .reduce((acc, d) => acc + (d.valor || 0), 0)

    const totalPendente = distribuicoes
      .filter((d) => d.status === 'Pendente')
      .reduce((acc, d) => acc + (d.valor || 0), 0)

    const colaboradoresContemplados = distribuicoes.length

    return {
      totalDistribuido,
      saldoRestante,
      percentualDistribuido,
      totalPago,
      totalPendente,
      colaboradoresContemplados,
      estouro: saldoRestante < -0.01,
    }
  }, [distribuicoes, dadosFinanceirosPeriodo.lucroVigente])

  // Colaboradores que ainda não têm distribuição no período (para evitar duplicidade no novo cadastro)
  const colaboradoresDisponiveis = useMemo(() => {
    const colabsJaInseridos = new Set(
      distribuicoes
        .filter((d) => !distribuicaoEmEdicao || d.id !== distribuicaoEmEdicao.id)
        .map((d) => d.colaborador),
    )
    return colaboradores.filter((c) => !colabsJaInseridos.has(c.id))
  }, [colaboradores, distribuicoes, distribuicaoEmEdicao])

  const isPeriodoDirty = useMemo(() => {
    if (!modalPeriodoAberto) return false
    if (!periodoEmEdicao) {
      const hoje = new Date()
      const ano = hoje.getFullYear()
      const mes = String(hoje.getMonth() + 1).padStart(2, '0')
      const dtIniPadrao = `${ano}-${mes}-01`
      const ultimoDia = new Date(ano, hoje.getMonth() + 1, 0).getDate()
      const dtFimPadrao = `${ano}-${mes}-${String(ultimoDia).padStart(2, '0')}`
      return Boolean(
        formPeriodoNome.trim() ||
        (formPeriodoDataInicio && formPeriodoDataInicio !== dtIniPadrao) ||
        (formPeriodoDataFim && formPeriodoDataFim !== dtFimPadrao) ||
        formPeriodoLucroManual.trim(),
      )
    }
    const dtIniEdicao = periodoEmEdicao.data_inicio ? periodoEmEdicao.data_inicio.split('T')[0] : ''
    const dtFimEdicao = periodoEmEdicao.data_fim ? periodoEmEdicao.data_fim.split('T')[0] : ''
    const lucroEdicao =
      periodoEmEdicao.lucro_distribuivel !== null &&
      periodoEmEdicao.lucro_distribuivel !== undefined &&
      periodoEmEdicao.lucro_distribuivel > 0
        ? String(periodoEmEdicao.lucro_distribuivel)
        : ''
    return (
      formPeriodoNome.trim() !== (periodoEmEdicao.nome || '').trim() ||
      formPeriodoDataInicio !== dtIniEdicao ||
      formPeriodoDataFim !== dtFimEdicao ||
      formPeriodoLucroManual.trim() !== lucroEdicao.trim()
    )
  }, [
    modalPeriodoAberto,
    periodoEmEdicao,
    formPeriodoNome,
    formPeriodoDataInicio,
    formPeriodoDataFim,
    formPeriodoLucroManual,
  ])

  const tentarFecharModalPeriodo = () => {
    if (isPeriodoDirty) {
      setConfirmarDescartePeriodoAberto(true)
    } else {
      setModalPeriodoAberto(false)
    }
  }

  const isDistribuicaoDirty = useMemo(() => {
    if (!modalDistribuicaoAberto) return false
    if (!distribuicaoEmEdicao) {
      const colabInicial = colaboradoresDisponiveis.length > 0 ? colaboradoresDisponiveis[0].id : ''
      return Boolean(
        (formDistColaborador && formDistColaborador !== colabInicial) ||
        formDistPercentual.trim() ||
        formDistValor.trim() ||
        formDistObservacao.trim() ||
        formDistStatus !== 'Pendente',
      )
    }
    const percEdicao =
      distribuicaoEmEdicao.percentual !== null &&
      distribuicaoEmEdicao.percentual !== undefined &&
      distribuicaoEmEdicao.percentual > 0
        ? String(distribuicaoEmEdicao.percentual)
        : ''
    const valEdicao = distribuicaoEmEdicao.valor ? String(distribuicaoEmEdicao.valor) : ''
    return (
      formDistColaborador !== distribuicaoEmEdicao.colaborador ||
      formDistPercentual.trim() !== percEdicao.trim() ||
      formDistValor.trim() !== valEdicao.trim() ||
      formDistObservacao.trim() !== (distribuicaoEmEdicao.observacao || '').trim() ||
      formDistStatus !== (distribuicaoEmEdicao.status || 'Pendente')
    )
  }, [
    modalDistribuicaoAberto,
    distribuicaoEmEdicao,
    colaboradoresDisponiveis,
    formDistColaborador,
    formDistPercentual,
    formDistValor,
    formDistObservacao,
    formDistStatus,
  ])

  const tentarFecharModalDistribuicao = () => {
    if (isDistribuicaoDirty) {
      setConfirmarDescarteDistribuicaoAberto(true)
    } else {
      setModalDistribuicaoAberto(false)
    }
  }

  // CÁLCULO AUTOMÁTICO EM TEMPO REAL NO MODAL DE DISTRIBUIÇÃO:
  // Ao digitar o percentual, calcula automaticamente o valor (percentual * lucro vigente / 100)
  const handlePercentualChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setFormDistPercentual(val)

    if (val.trim() === '') {
      return
    }

    const percNum = parseFloat(val.replace(',', '.'))
    const base = dadosFinanceirosPeriodo.lucroVigente
    if (!isNaN(percNum) && base > 0) {
      const calc = (base * percNum) / 100
      setFormDistValor(calc.toFixed(2))
    }
  }

  // Ao digitar o valor diretamente, calcula o percentual proporcional se houver base > 0
  const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setFormDistValor(val)

    const valorNum = parseFloat(val.replace(',', '.'))
    const base = dadosFinanceirosPeriodo.lucroVigente
    if (!isNaN(valorNum) && base > 0) {
      const calcPerc = (valorNum / base) * 100
      setFormDistPercentual(calcPerc.toFixed(2))
    }
  }

  // Abrir modal de novo período
  const handleNovoPeriodo = () => {
    setPeriodoEmEdicao(null)
    setFormPeriodoNome('')
    const hoje = new Date()
    const ano = hoje.getFullYear()
    const mes = String(hoje.getMonth() + 1).padStart(2, '0')
    setFormPeriodoDataInicio(`${ano}-${mes}-01`)
    const ultimoDia = new Date(ano, hoje.getMonth() + 1, 0).getDate()
    setFormPeriodoDataFim(`${ano}-${mes}-${String(ultimoDia).padStart(2, '0')}`)
    setFormPeriodoLucroManual('')
    setModalPeriodoAberto(true)
  }

  // Abrir modal para editar período
  const handleEditarPeriodo = (p: PLRPeriodo) => {
    setPeriodoEmEdicao(p)
    setFormPeriodoNome(p.nome || '')
    setFormPeriodoDataInicio(p.data_inicio ? p.data_inicio.split('T')[0] : '')
    setFormPeriodoDataFim(p.data_fim ? p.data_fim.split('T')[0] : '')
    setFormPeriodoLucroManual(
      p.lucro_distribuivel !== null &&
        p.lucro_distribuivel !== undefined &&
        p.lucro_distribuivel > 0
        ? String(p.lucro_distribuivel)
        : '',
    )
    setModalPeriodoAberto(true)
  }

  // Salvar período (criar/editar)
  const handleSalvarPeriodo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formPeriodoDataInicio || !formPeriodoDataFim) {
      toast({
        title: 'Datas obrigatórias',
        description: 'Informe a data inicial e a data final do período de PLR.',
        variant: 'destructive',
      })
      return
    }

    if (formPeriodoDataInicio > formPeriodoDataFim) {
      toast({
        title: 'Período inválido',
        description: 'A data inicial não pode ser posterior à data final.',
        variant: 'destructive',
      })
      return
    }

    const lucroManualNum = formPeriodoLucroManual.trim()
      ? parseFloat(formPeriodoLucroManual.replace(',', '.'))
      : null

    if (lucroManualNum !== null && (isNaN(lucroManualNum) || lucroManualNum < 0)) {
      toast({
        title: 'Valor manual inválido',
        description: 'Informe um valor numérico válido para o lucro distribuível.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoPeriodo(true)
    try {
      const payload = {
        nome: formPeriodoNome.trim() || undefined,
        data_inicio: `${formPeriodoDataInicio} 00:00:00.000Z`,
        data_fim: `${formPeriodoDataFim} 23:59:59.000Z`,
        lucro_distribuivel: lucroManualNum,
      }

      if (periodoEmEdicao) {
        const atualizado = await plrPeriodosService.atualizar(periodoEmEdicao.id, payload)
        toast({
          title: 'Período atualizado!',
          description: 'As alterações no período de PLR foram salvas com sucesso.',
        })
        setPeriodoAtivoId(atualizado.id)
      } else {
        const criado = await plrPeriodosService.criar(payload)
        toast({
          title: 'Período criado!',
          description: 'Novo período de PLR registrado com sucesso.',
        })
        setPeriodoAtivoId(criado.id)
      }

      setModalPeriodoAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar período',
        description: error?.message || 'Falha ao gravar informações do período.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPeriodo(false)
    }
  }

  // Excluir período
  const handleConfirmarExclusaoPeriodo = async () => {
    if (!periodoParaExcluir) return
    try {
      await plrPeriodosService.excluir(periodoParaExcluir.id)
      toast({
        title: 'Período excluído!',
        description: 'O período e suas distribuições vinculadas foram removidos.',
      })
      setPeriodoParaExcluir(null)
      const restantes = periodos.filter((p) => p.id !== periodoParaExcluir.id)
      setPeriodoAtivoId(restantes.length > 0 ? restantes[0].id : '')
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir período',
        description: error?.message || 'Falha ao remover o período selecionado.',
        variant: 'destructive',
      })
    }
  }

  // Abrir modal de nova distribuição
  const handleNovaDistribuicao = () => {
    if (!periodoAtivoId) {
      toast({
        title: 'Nenhum período ativo',
        description: 'Crie ou selecione um período de PLR antes de cadastrar distribuições.',
        variant: 'destructive',
      })
      return
    }

    if (colaboradoresDisponiveis.length === 0) {
      toast({
        title: 'Todos os colaboradores já cadastrados',
        description: 'Todos os colaboradores cadastrados já possuem distribuição neste período.',
      })
      return
    }

    setDistribuicaoEmEdicao(null)
    setFormDistColaborador(colaboradoresDisponiveis[0].id)
    setFormDistPercentual('')
    setFormDistValor('')
    setFormDistObservacao('')
    setFormDistStatus('Pendente')
    setModalDistribuicaoAberto(true)
  }

  // Abrir modal para editar distribuição
  const handleEditarDistribuicao = (d: PLRDistribuicao) => {
    setDistribuicaoEmEdicao(d)
    setFormDistColaborador(d.colaborador)
    setFormDistPercentual(
      d.percentual !== null && d.percentual !== undefined && d.percentual > 0
        ? String(d.percentual)
        : '',
    )
    setFormDistValor(d.valor ? String(d.valor) : '')
    setFormDistObservacao(d.observacao || '')
    setFormDistStatus(d.status || 'Pendente')
    setModalDistribuicaoAberto(true)
  }

  // Salvar distribuição com VALIDAÇÃO RIGOROSA DE TETO:
  // Garante que a soma das distribuições não ultrapasse o valor total disponível
  const handleSalvarDistribuicao = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!periodoAtivoId) return

    if (!formDistColaborador) {
      toast({
        title: 'Colaborador obrigatório',
        description: 'Selecione um colaborador cadastrado para receber a distribuição.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(formDistValor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor ou percentual positivo para a distribuição de PLR.',
        variant: 'destructive',
      })
      return
    }

    const percNum = formDistPercentual.trim()
      ? parseFloat(formDistPercentual.replace(',', '.'))
      : null

    const lucroDisponivel = dadosFinanceirosPeriodo.lucroVigente

    // Soma das outras distribuições do mesmo período (excluindo a atual se estiver em edição)
    const somaOutras = distribuicoes
      .filter((d) => !distribuicaoEmEdicao || d.id !== distribuicaoEmEdicao.id)
      .reduce((acc, d) => acc + (d.valor || 0), 0)

    const novaSomaTotal = somaOutras + valorNum

    // Validação: a soma não pode ultrapassar o lucro total disponível
    if (lucroDisponivel > 0 && novaSomaTotal > lucroDisponivel + 0.01) {
      const excesso = novaSomaTotal - lucroDisponivel
      toast({
        title: 'Limite de distribuição excedido!',
        description: `A soma das distribuições (${formatarMoeda(novaSomaTotal)}) ultrapassa o valor disponível (${formatarMoeda(lucroDisponivel)}) em ${formatarMoeda(excesso)}. Ajuste o valor ou percentual.`,
        variant: 'destructive',
      })
      return
    }

    if (percNum !== null && !isNaN(percNum)) {
      const somaOutrosPerc = distribuicoes
        .filter((d) => !distribuicaoEmEdicao || d.id !== distribuicaoEmEdicao.id)
        .reduce((acc, d) => acc + (d.percentual || 0), 0)

      const novoPercTotal = somaOutrosPerc + percNum
      if (novoPercTotal > 100.01) {
        toast({
          title: 'Percentual total acima de 100%',
          description: `A soma dos percentuais (${novoPercTotal.toFixed(2)}%) ultrapassa 100%. Ajuste para que a soma fique no limite.`,
          variant: 'destructive',
        })
        return
      }
    }

    setSalvandoDistribuicao(true)
    try {
      const payload = {
        periodo: periodoAtivoId,
        colaborador: formDistColaborador,
        percentual: percNum !== null && !isNaN(percNum) ? percNum : null,
        valor: valorNum,
        observacao: formDistObservacao.trim() || undefined,
        status: formDistStatus,
      }

      if (distribuicaoEmEdicao) {
        await plrDistribuicoesService.atualizar(distribuicaoEmEdicao.id, payload)
        toast({
          title: 'Distribuição atualizada!',
          description: 'A distribuição de PLR foi alterada com sucesso.',
        })
      } else {
        await plrDistribuicoesService.criar(payload)
        toast({
          title: 'Distribuição registrada!',
          description: 'Participação de PLR vinculada ao colaborador com sucesso.',
        })
      }

      setModalDistribuicaoAberto(false)
      await carregarDistribuicoes(periodoAtivoId)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar distribuição',
        description: error?.message || 'Falha ao salvar a distribuição de PLR.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoDistribuicao(false)
    }
  }

  // Gerar ou abrir recibo da distribuição de PLR
  const handleVerReciboPLR = async (item: PLRDistribuicao) => {
    try {
      let rec = await recibosService.buscarPorReferencia(item.id)
      if (!rec) {
        const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
        const colabNome = colab ? colab.nome : 'Colaborador'
        const periodoNome = periodoAtivo?.nome || 'Exercício'
        rec = await recibosService.criar({
          tipo: 'Vinculado',
          origem: 'PLR',
          natureza: 'Saída',
          referencia_id: item.id,
          nome_pessoa: colabNome,
          documento: '',
          valor: item.valor,
          data: new Date().toISOString(),
          descricao: `Participação nos Lucros e Resultados (PLR) - ${periodoNome}${item.percentual ? ` (Quota: ${item.percentual}%)` : ''}`,
          forma_pagamento: 'Transferência Bancária / Folha',
          observacao: item.observacao || 'Recibo de quitação de distribuição de lucros PLR.',
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo de PLR:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível gerar ou visualizar o recibo de PLR.',
        variant: 'destructive',
      })
    }
  }

  // Alternar status Pendente / Pago
  const handleAlternarStatus = async (item: PLRDistribuicao) => {
    try {
      const novo = await plrDistribuicoesService.alternarStatus(item.id, item.status)
      toast({
        title: `Status alterado para ${novo.status}`,
        description: `Distribuição de ${novo.expand?.colaborador?.nome || 'colaborador'} marcada como ${novo.status.toLowerCase()}.`,
      })

      // Se passou para Pago, gerar o recibo automaticamente se não existir
      if (novo.status === 'Pago') {
        try {
          const recExistente = await recibosService.buscarPorReferencia(item.id)
          if (!recExistente) {
            const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
            const colabNome = colab ? colab.nome : 'Colaborador'
            const periodoNome = periodoAtivo?.nome || 'Exercício'
            const novoRecibo = await recibosService.criar({
              tipo: 'Vinculado',
              origem: 'PLR',
              natureza: 'Saída',
              referencia_id: item.id,
              nome_pessoa: colabNome,
              documento: '',
              valor: item.valor,
              data: new Date().toISOString(),
              descricao: `Participação nos Lucros e Resultados (PLR) - ${periodoNome}${item.percentual ? ` (Quota: ${item.percentual}%)` : ''}`,
              forma_pagamento: 'Transferência Bancária / Folha',
              observacao: item.observacao || 'Recibo de distribuição de lucros PLR.',
            })
            setReciboSelecionado(novoRecibo)
            setReciboModalAberto(true)
          }
        } catch (recErr) {
          console.warn('Erro ao gerar recibo de PLR:', recErr)
        }
      }

      if (periodoAtivoId) await carregarDistribuicoes(periodoAtivoId)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao alternar status',
        description: error?.message || 'Não foi possível alterar o status da distribuição.',
        variant: 'destructive',
      })
    }
  }

  // Excluir distribuição
  const handleConfirmarExclusaoDistribuicao = async () => {
    if (!distribuicaoParaExcluir) return
    try {
      await plrDistribuicoesService.excluir(distribuicaoParaExcluir.id)
      toast({
        title: 'Distribuição excluída!',
        description: 'O registro de distribuição foi removido.',
      })
      setDistribuicaoParaExcluir(null)
      if (periodoAtivoId) await carregarDistribuicoes(periodoAtivoId)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover a distribuição.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem na tabela de distribuições
  const distribuicoesFiltradas = useMemo(() => {
    return distribuicoes.filter((d) => {
      // Filtro status
      if (filtroStatus !== 'todos' && d.status !== filtroStatus) {
        return false
      }
      // Busca
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const colab = d.expand?.colaborador || colaboradoresMap.get(d.colaborador)
        const matchColab = (colab?.nome || '').toLowerCase().includes(termo)
        const matchCargo = (colab?.cargo || '').toLowerCase().includes(termo)
        const matchSetor = (colab?.setor || '').toLowerCase().includes(termo)
        const matchObs = (d.observacao || '').toLowerCase().includes(termo)
        const matchValor = String(d.valor || '').includes(termo)
        if (!matchColab && !matchCargo && !matchSetor && !matchObs && !matchValor) {
          return false
        }
      }
      return true
    })
  }, [distribuicoes, filtroStatus, busca, colaboradoresMap])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="h-10 w-10 animate-spin text-[#0F4C81]" />
        <p className="text-sm font-medium text-slate-500">
          Carregando controle de PLR e lançamentos financeiros...
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 pb-12">
      {/* CABEÇALHO DA TELA & SELEÇÃO DE PERÍODO */}
      <div className="bg-white border border-[#E5E9F0] rounded-xl p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 flex items-center justify-center text-[#0F4C81]">
                <PieChart className="h-5 w-5" />
              </div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Participação nos Lucros e Resultados (PLR)
              </h2>
            </div>
            <p className="text-xs text-slate-500">
              Defina períodos de apuração, acompanhe o lucro real auferido e distribua as quotas aos
              colaboradores com validação de teto.
            </p>
          </div>

          {/* BARRA DE SELEÇÃO E AÇÕES DE PERÍODO */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Alternador de período: Mês Selecionado vs Todos os Períodos */}
            <Button
              type="button"
              variant={apenasMesSelecionado ? 'secondary' : 'outline'}
              size="sm"
              onClick={() => setApenasMesSelecionado(!apenasMesSelecionado)}
              className={`h-9 text-xs transition-colors font-medium ${
                apenasMesSelecionado
                  ? 'bg-blue-50 text-[#0F4C81] border border-blue-200 hover:bg-blue-100 font-semibold'
                  : 'text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
              title="Alternar entre períodos do mês selecionado e todo o histórico"
            >
              <CalendarIcon className="h-3.5 w-3.5 mr-1 text-[#0F4C81]" />
              {apenasMesSelecionado
                ? `Mês: ${currentOption.label}`
                : 'Todos os Períodos Históricos'}
            </Button>

            <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5">
              <CalendarIcon className="h-4 w-4 text-[#0F4C81]" />
              <span className="text-xs font-semibold text-slate-600 hidden sm:inline">
                Período:
              </span>
              {periodos.length > 0 ? (
                <Select value={periodoAtivoId} onValueChange={setPeriodoAtivoId}>
                  <SelectTrigger className="border-0 bg-transparent h-7 p-0 focus:ring-0 text-xs font-bold text-slate-800 w-[180px] sm:w-[220px] shadow-none">
                    <SelectValue placeholder="Selecione o período" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#E5E9F0]">
                    {periodos.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-xs">
                        {p.nome ||
                          `Período ${formatarData(p.data_inicio)} a ${formatarData(p.data_fim)}`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <span className="text-xs text-slate-400">Nenhum período criado</span>
              )}
            </div>

            {periodoAtivo && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleEditarPeriodo(periodoAtivo)}
                  className="h-9 text-xs border-slate-200 hover:border-[#0F4C81] text-slate-700"
                  title="Editar período atual"
                >
                  <Pencil className="h-3.5 w-3.5 mr-1" />
                  Editar
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPeriodoParaExcluir(periodoAtivo)}
                  className="h-9 text-xs border-rose-200 hover:border-rose-400 text-rose-600 hover:bg-rose-50"
                  title="Excluir período atual"
                >
                  <Trash2 className="h-3.5 w-3.5 mr-1" />
                  Excluir
                </Button>
              </>
            )}

            <Button
              onClick={handleNovoPeriodo}
              size="sm"
              className="h-9 bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-semibold shadow-sm"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Novo Período
            </Button>
          </div>
        </div>

        {/* Informações complementares do período ativo */}
        {periodoAtivo && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <div className="flex items-center gap-4 flex-wrap">
              <span className="inline-flex items-center gap-1.5 font-medium">
                <CalendarIcon className="h-3.5 w-3.5 text-slate-400" />
                Vigência:{' '}
                <strong className="text-slate-800">
                  {formatarData(periodoAtivo.data_inicio)} até {formatarData(periodoAtivo.data_fim)}
                </strong>
              </span>
              {dadosFinanceirosPeriodo.temLucroManual ? (
                <Badge
                  variant="outline"
                  className="bg-amber-50 text-amber-700 border-amber-200 text-[11px] gap-1"
                >
                  <SlidersHorizontal className="h-3 w-3" />
                  Lucro Estipulado Manualmente
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="bg-blue-50 text-[#0F4C81] border-blue-200 text-[11px] gap-1"
                >
                  <Sparkles className="h-3 w-3" />
                  Lucro Calculado dos Lançamentos (Receitas − Despesas)
                </Badge>
              )}
            </div>

            <div className="text-slate-400 text-[11px]">
              Lançamentos no intervalo: {dadosFinanceirosPeriodo.quantidadeReceitas} receitas e{' '}
              {dadosFinanceirosPeriodo.quantidadeDespesas} despesas
            </div>
          </div>
        )}
      </div>

      {/* ALERTA DE ESTOURO SE HOUVER */}
      {metricasDistribuicao.estouro && (
        <div className="bg-rose-50 border border-rose-300 rounded-xl p-4 flex items-start gap-3 text-rose-900 shadow-xs">
          <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <p className="font-bold text-sm text-rose-700">Atenção: Limite de PLR Excedido!</p>
            <p>
              O total distribuído aos colaboradores (
              <strong>{formatarMoeda(metricasDistribuicao.totalDistribuido)}</strong>) excede o
              valor disponível para este período (
              <strong>{formatarMoeda(dadosFinanceirosPeriodo.lucroVigente)}</strong>) em{' '}
              <strong className="text-rose-700">
                {formatarMoeda(Math.abs(metricasDistribuicao.saldoRestante))}
              </strong>
              . Ajuste as quotas das distribuições para manter a conformidade financeira.
            </p>
          </div>
        </div>
      )}

      {/* CARDS DE APURAÇÃO DO LUCRO E DISTRIBUIÇÃO */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* CARD 1: APURAÇÃO CONTÁBIL (Receitas x Despesas) */}
        <Card className="border-[#E5E9F0] shadow-xs">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wider">
                Lucro Apurado (Período)
              </span>
              <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <Scale className="h-4 w-4" />
              </div>
            </div>
            <div>
              <div
                className={`text-2xl font-bold tracking-tight ${
                  dadosFinanceirosPeriodo.lucroCalculado >= 0 ? 'text-slate-900' : 'text-rose-600'
                }`}
              >
                {formatarMoeda(dadosFinanceirosPeriodo.lucroCalculado)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1 space-y-0.5">
                <div className="flex justify-between">
                  <span className="text-emerald-600 flex items-center gap-1">
                    <TrendingUp className="h-3 w-3" /> Receitas:
                  </span>
                  <span className="font-medium text-slate-700">
                    {formatarMoeda(dadosFinanceirosPeriodo.totalReceitas)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-rose-600 flex items-center gap-1">
                    <TrendingDown className="h-3 w-3" /> Despesas:
                  </span>
                  <span className="font-medium text-slate-700">
                    {formatarMoeda(dadosFinanceirosPeriodo.totalDespesas)}
                  </span>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* CARD 2: LUCRO VIGENTE / BASE DE DISTRIBUIÇÃO */}
        <Card className="border-[#E5E9F0] shadow-xs bg-linear-to-br from-white to-slate-50/50">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#0F4C81]">
                Base Distribuível Vigente
              </span>
              <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <DollarSign className="h-4 w-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-[#0F4C81] tracking-tight">
                {formatarMoeda(dadosFinanceirosPeriodo.lucroVigente)}
              </div>
              <p className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
                {dadosFinanceirosPeriodo.temLucroManual ? (
                  <>
                    <SlidersHorizontal className="h-3 w-3 text-amber-500" />
                    Valor manual fixado pelo gestor
                  </>
                ) : (
                  <>
                    <Sparkles className="h-3 w-3 text-[#00A3A1]" />
                    Base integral do lucro contábil apurado
                  </>
                )}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* CARD 3: TOTAL DISTRIBUÍDO */}
        <Card className="border-[#E5E9F0] shadow-xs">
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wider">
                Total Distribuído
              </span>
              <div className="h-8 w-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
                <PieChart className="h-4 w-4" />
              </div>
            </div>
            <div>
              <div className="text-2xl font-bold text-slate-900 tracking-tight">
                {formatarMoeda(metricasDistribuicao.totalDistribuido)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                <span>{metricasDistribuicao.percentualDistribuido.toFixed(1)}% do disponível</span>
                <span className="font-medium text-slate-700">
                  {metricasDistribuicao.colaboradoresContemplados} colaborador(es)
                </span>
              </div>
              {/* Barra de progresso visual */}
              <div className="w-full h-1.5 bg-slate-100 rounded-full mt-2 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    metricasDistribuicao.estouro
                      ? 'bg-rose-500'
                      : metricasDistribuicao.percentualDistribuido > 95
                        ? 'bg-amber-500'
                        : 'bg-[#0F4C81]'
                  }`}
                  style={{
                    width: `${Math.min(100, Math.max(0, metricasDistribuicao.percentualDistribuido))}%`,
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* CARD 4: SALDO RESTANTE */}
        <Card
          className={`border shadow-xs ${
            metricasDistribuicao.estouro ? 'border-rose-300 bg-rose-50/40' : 'border-[#E5E9F0]'
          }`}
        >
          <CardContent className="p-4 space-y-2">
            <div className="flex items-center justify-between text-slate-500">
              <span className="text-xs font-semibold uppercase tracking-wider">
                Saldo Restante a Distribuir
              </span>
              <div
                className={`h-8 w-8 rounded-lg flex items-center justify-center ${
                  metricasDistribuicao.estouro
                    ? 'bg-rose-100 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {metricasDistribuicao.estouro ? (
                  <AlertTriangle className="h-4 w-4" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
              </div>
            </div>
            <div>
              <div
                className={`text-2xl font-bold tracking-tight ${
                  metricasDistribuicao.estouro ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {formatarMoeda(metricasDistribuicao.saldoRestante)}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mt-1">
                <span>
                  {metricasDistribuicao.saldoRestante >= 0 ? 'Margem livre' : 'Excesso a reduzir'}
                </span>
                <span className="text-slate-600">
                  {(100 - metricasDistribuicao.percentualDistribuido).toFixed(1)}% restante
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SEÇÃO PRINCIPAL: DISTRIBUIÇÕES POR COLABORADOR */}
      <div className="bg-white border border-[#E5E9F0] rounded-xl shadow-xs overflow-hidden">
        {/* Barra de título da tabela e filtros */}
        <div className="p-4 sm:p-5 border-b border-[#E5E9F0] flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#0F4C81]" />
              Distribuição por Colaborador
            </h3>
            <p className="text-xs text-slate-500">
              Listagem de quotas atribuídas, percentuais aplicados e status de quitação.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Campo de Busca */}
            <div className="relative w-full sm:w-56">
              <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input
                placeholder="Buscar colaborador..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-8 h-9 text-xs border-slate-200"
              />
            </div>

            {/* Filtro Status */}
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-[120px] h-9 text-xs border-slate-200">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todos
                </SelectItem>
                <SelectItem value="Pendente" className="text-xs">
                  Pendente
                </SelectItem>
                <SelectItem value="Pago" className="text-xs">
                  Pago
                </SelectItem>
              </SelectContent>
            </Select>

            {/* Botão Adicionar Distribuição */}
            <Button
              onClick={handleNovaDistribuicao}
              disabled={!periodoAtivo}
              size="sm"
              className="h-9 bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-semibold shadow-xs"
            >
              <Plus className="h-4 w-4 mr-1.5" />
              Nova Distribuição
            </Button>
          </div>
        </div>

        {/* TABELA DE DISTRIBUIÇÕES */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50/75 border-b border-[#E5E9F0] text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <th className="py-2.5 px-3 min-w-[150px]">Colaborador / Cargo</th>
                <th className="py-2.5 px-3 w-28">Setor</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Percentual</th>
                <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">Valor Efetivo</th>
                <th className="py-2.5 px-3 text-center w-24">Status</th>
                <th className="py-2.5 px-3 min-w-[120px]">Observações</th>
                <th className="py-2.5 px-3 text-right w-36">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {distribuicoesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <UserCheck className="h-10 w-10 mx-auto text-slate-300 mb-2 stroke-[1.5]" />
                    <p className="font-semibold text-slate-600">Nenhuma distribuição encontrada</p>
                    <p className="text-[11px] text-slate-400 mt-1 max-w-sm mx-auto">
                      {busca || filtroStatus !== 'todos'
                        ? 'Nenhum resultado corresponde aos filtros aplicados.'
                        : 'Clique em "Nova Distribuição" para definir as quotas dos colaboradores para este período.'}
                    </p>
                  </td>
                </tr>
              ) : (
                distribuicoesFiltradas.map((d) => {
                  const colab = d.expand?.colaborador || colaboradoresMap.get(d.colaborador)
                  const isPago = d.status === 'Pago'
                  return (
                    <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Colaborador */}
                      <td className="py-2.5 px-3 font-medium text-slate-900 break-words">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-xs shrink-0">
                            {colab?.nome ? colab.nome.charAt(0).toUpperCase() : 'C'}
                          </div>
                          <div>
                            <div className="font-bold text-slate-900 leading-snug">
                              {colab?.nome || 'Colaborador não identificado'}
                            </div>
                            <div className="text-[11px] text-slate-400 block">
                              {colab?.cargo || 'Cargo não informado'}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Setor */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {colab?.setor ? (
                          <Badge
                            variant="secondary"
                            className="text-[10px] font-semibold bg-slate-100 text-slate-700 py-0"
                          >
                            {colab.setor}
                          </Badge>
                        ) : (
                          <span className="text-slate-400">-</span>
                        )}
                      </td>

                      {/* Percentual */}
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 whitespace-nowrap text-xs">
                        {d.percentual !== null && d.percentual !== undefined && d.percentual > 0 ? (
                          <span className="font-semibold text-[#0F4C81]">
                            {Number(d.percentual).toFixed(2)}%
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Fixo / Manual</span>
                        )}
                      </td>

                      {/* Valor */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <span className="font-bold text-slate-900 text-xs sm:text-sm">
                          {formatarMoeda(d.valor)}
                        </span>
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleAlternarStatus(d)}
                          className="inline-block transition-transform active:scale-95 cursor-pointer focus:outline-none"
                          title="Clique para alternar entre Pendente e Pago"
                        >
                          <Badge
                            className={`text-[10px] font-semibold cursor-pointer py-0 px-2 border ${
                              isPago
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                            }`}
                          >
                            {isPago ? (
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Pago
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" /> Pendente
                              </span>
                            )}
                          </Badge>
                        </button>
                      </td>

                      {/* Observações */}
                      <td className="py-2.5 px-3 text-slate-500 break-words">
                        {d.observacao ? (
                          <span className="leading-snug block">{d.observacao}</span>
                        ) : (
                          <span className="text-slate-400 italic">Sem observações</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVerReciboPLR(d)}
                            className="h-7 px-2 text-[11px] text-[#0F4C81] bg-blue-50/70 border-blue-200 hover:bg-blue-100 font-semibold shrink-0"
                            title="Ver e Imprimir Recibo desta distribuição de PLR"
                          >
                            Recibo
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditarDistribuicao(d)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 rounded shrink-0"
                            title="Editar distribuição"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setDistribuicaoParaExcluir(d)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir distribuição"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* RODAPÉ E SUMÁRIO DA TABELA */}
        <div className="bg-slate-50/80 p-4 border-t border-[#E5E9F0] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-4 flex-wrap">
            <span>
              Total de Colaboradores:{' '}
              <strong className="text-slate-800">{distribuicoes.length}</strong>
            </span>
            <span>&bull;</span>
            <span>
              Pagos:{' '}
              <strong className="text-emerald-700">
                {distribuicoes.filter((d) => d.status === 'Pago').length} (
                {formatarMoeda(metricasDistribuicao.totalPago)})
              </strong>
            </span>
            <span>&bull;</span>
            <span>
              Pendentes:{' '}
              <strong className="text-amber-700">
                {distribuicoes.filter((d) => d.status === 'Pendente').length} (
                {formatarMoeda(metricasDistribuicao.totalPendente)})
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-3 font-semibold">
            <span className="text-slate-500">Total Distribuído:</span>
            <span className="text-base text-slate-900 font-bold">
              {formatarMoeda(metricasDistribuicao.totalDistribuido)}
            </span>
          </div>
        </div>
      </div>

      {/* Diálogo de confirmação de descarte de período de PLR */}
      <ConfirmarDescarteDialog
        open={confirmarDescartePeriodoAberto}
        onConfirm={() => {
          setConfirmarDescartePeriodoAberto(false)
          setModalPeriodoAberto(false)
        }}
        onCancel={() => setConfirmarDescartePeriodoAberto(false)}
      />

      {/* Diálogo de confirmação de descarte de distribuição de PLR */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteDistribuicaoAberto}
        onConfirm={() => {
          setConfirmarDescarteDistribuicaoAberto(false)
          setModalDistribuicaoAberto(false)
        }}
        onCancel={() => setConfirmarDescarteDistribuicaoAberto(false)}
      />

      {/* MODAL: NOVO / EDITAR PERÍODO */}
      <Dialog
        open={modalPeriodoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalPeriodo()
          } else {
            setModalPeriodoAberto(true)
          }
        }}
      >
        <DialogContent
          className="max-w-md bg-white"
          onPointerDownOutside={(e) => {
            if (isPeriodoDirty) {
              e.preventDefault()
              tentarFecharModalPeriodo()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isPeriodoDirty) {
              e.preventDefault()
              tentarFecharModalPeriodo()
            }
          }}
        >
          <form onSubmit={handleSalvarPeriodo}>
            <DialogHeader>
              <DialogTitle className="text-slate-900 font-bold">
                {periodoEmEdicao ? 'Editar Período de PLR' : 'Novo Período de PLR'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Defina o intervalo de datas para apuração dos lançamentos contábeis e
                (opcionalmente) o valor de lucro a distribuir.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Nome do Período */}
              <div className="space-y-1.5">
                <Label htmlFor="periodo_nome" className="text-xs font-semibold text-slate-700">
                  Nome do Período <span className="text-slate-400 font-normal">(Opcional)</span>
                </Label>
                <Input
                  id="periodo_nome"
                  placeholder="Ex.: 3º Trimestre 2026, Exercício Anual 2026"
                  value={formPeriodoNome}
                  onChange={(e) => setFormPeriodoNome(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              {/* Datas de Início e Fim */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="periodo_inicio" className="text-xs font-semibold text-slate-700">
                    Data Inicial *
                  </Label>
                  <Input
                    id="periodo_inicio"
                    type="date"
                    required
                    value={formPeriodoDataInicio}
                    onChange={(e) => setFormPeriodoDataInicio(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="periodo_fim" className="text-xs font-semibold text-slate-700">
                    Data Final *
                  </Label>
                  <Input
                    id="periodo_fim"
                    type="date"
                    required
                    value={formPeriodoDataFim}
                    onChange={(e) => setFormPeriodoDataFim(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              {/* Lucro Distribuível Manual */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="periodo_lucro" className="text-xs font-semibold text-slate-700">
                    Lucro a Distribuir (R$){' '}
                    <span className="text-slate-400 font-normal">(Opcional)</span>
                  </Label>
                </div>
                <Input
                  id="periodo_lucro"
                  type="text"
                  placeholder="Deixe em branco para usar o lucro real das receitas menos despesas"
                  value={formPeriodoLucroManual}
                  onChange={(e) => setFormPeriodoLucroManual(e.target.value)}
                  className="h-9 text-xs"
                />
                <p className="text-[11px] text-slate-500 leading-tight">
                  Se deixado em branco ou 0, o sistema usará o lucro contábil auferido
                  automaticamente no período (Receitas − Despesas).
                </p>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={tentarFecharModalPeriodo}
                disabled={salvandoPeriodo}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoPeriodo}
                className="bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-semibold"
              >
                {salvandoPeriodo ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Período'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL: NOVA / EDITAR DISTRIBUIÇÃO */}
      <Dialog
        open={modalDistribuicaoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalDistribuicao()
          } else {
            setModalDistribuicaoAberto(true)
          }
        }}
      >
        <DialogContent
          className="max-w-md bg-white"
          onPointerDownOutside={(e) => {
            if (isDistribuicaoDirty) {
              e.preventDefault()
              tentarFecharModalDistribuicao()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isDistribuicaoDirty) {
              e.preventDefault()
              tentarFecharModalDistribuicao()
            }
          }}
        >
          <form onSubmit={handleSalvarDistribuicao}>
            <DialogHeader>
              <DialogTitle className="text-slate-900 font-bold">
                {distribuicaoEmEdicao ? 'Editar Distribuição de PLR' : 'Nova Distribuição de PLR'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Selecione o colaborador e informe o percentual ou o valor da quota de PLR.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seleção de Colaborador */}
              <div className="space-y-1.5">
                <Label htmlFor="dist_colaborador" className="text-xs font-semibold text-slate-700">
                  Colaborador *
                </Label>
                {distribuicaoEmEdicao ? (
                  <div className="p-2.5 rounded-md border border-slate-200 bg-slate-50 text-slate-800 font-medium">
                    {distribuicaoEmEdicao.expand?.colaborador?.nome ||
                      colaboradoresMap.get(distribuicaoEmEdicao.colaborador)?.nome ||
                      'Colaborador'}
                  </div>
                ) : (
                  <Select value={formDistColaborador} onValueChange={setFormDistColaborador}>
                    <SelectTrigger id="dist_colaborador" className="h-9 text-xs">
                      <SelectValue placeholder="Selecione um colaborador" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {colaboradoresDisponiveis.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.nome} ({c.cargo} &bull; {c.setor})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Informação da Base Disponível de Referência */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Base Disponível Vigente:
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {formatarMoeda(dadosFinanceirosPeriodo.lucroVigente)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Saldo Não Distribuído:
                  </span>
                  <span
                    className={`font-bold text-sm ${
                      metricasDistribuicao.saldoRestante < 0 ? 'text-rose-600' : 'text-emerald-700'
                    }`}
                  >
                    {formatarMoeda(
                      distribuicaoEmEdicao
                        ? metricasDistribuicao.saldoRestante + (distribuicaoEmEdicao.valor || 0)
                        : metricasDistribuicao.saldoRestante,
                    )}
                  </span>
                </div>
              </div>

              {/* Percentual e Valor */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="dist_percentual" className="text-xs font-semibold text-slate-700">
                    Percentual (%)
                  </Label>
                  <Input
                    id="dist_percentual"
                    type="text"
                    placeholder="Ex.: 15"
                    value={formDistPercentual}
                    onChange={handlePercentualChange}
                    className="h-9 text-xs font-medium"
                  />
                  <span className="text-[10px] text-slate-400">Calcula o valor na hora</span>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="dist_valor" className="text-xs font-semibold text-slate-700">
                    Valor a Receber (R$) *
                  </Label>
                  <Input
                    id="dist_valor"
                    type="text"
                    required
                    placeholder="0,00"
                    value={formDistValor}
                    onChange={handleValorChange}
                    className="h-9 text-xs font-bold text-[#0F4C81]"
                  />
                  <span className="text-[10px] text-slate-400">Editável livremente</span>
                </div>
              </div>

              {/* Status */}
              <div className="space-y-1.5">
                <Label htmlFor="dist_status" className="text-xs font-semibold text-slate-700">
                  Status de Pagamento
                </Label>
                <Select
                  value={formDistStatus}
                  onValueChange={(val: StatusPLRDistribuicao) => setFormDistStatus(val)}
                >
                  <SelectTrigger id="dist_status" className="h-9 text-xs">
                    <SelectValue placeholder="Selecione o status" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="Pendente" className="text-xs">
                      Pendente
                    </SelectItem>
                    <SelectItem value="Pago" className="text-xs">
                      Pago
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="dist_obs" className="text-xs font-semibold text-slate-700">
                  Observações / Justificativa
                </Label>
                <Textarea
                  id="dist_obs"
                  rows={2}
                  placeholder="Metas atingidas, indicadores de desempenho, etc."
                  value={formDistObservacao}
                  onChange={(e) => setFormDistObservacao(e.target.value)}
                  className="text-xs"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={tentarFecharModalDistribuicao}
                disabled={salvandoDistribuicao}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoDistribuicao}
                className="bg-[#0F4C81] hover:bg-[#0c3c66] text-white text-xs font-semibold"
              >
                {salvandoDistribuicao ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Distribuição'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE PERÍODO */}
      <AlertDialog
        open={!!periodoParaExcluir}
        onOpenChange={(open) => !open && setPeriodoParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900 font-bold">
              Excluir este período de PLR?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Esta ação removerá o período{' '}
              <strong>{periodoParaExcluir?.nome || 'selecionado'}</strong> e todas as distribuições
              de colaboradores vinculadas a ele. Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusaoPeriodo}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Excluir Período
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO DE DISTRIBUIÇÃO */}
      <AlertDialog
        open={!!distribuicaoParaExcluir}
        onOpenChange={(open) => !open && setDistribuicaoParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-slate-900 font-bold">
              Excluir distribuição de PLR?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Deseja remover a quota de PLR no valor de{' '}
              <strong>{formatarMoeda(distribuicaoParaExcluir?.valor || 0)}</strong> deste
              colaborador?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusaoDistribuicao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Excluir Distribuição
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />
    </div>
  )
}
