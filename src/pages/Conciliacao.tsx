import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import {
  Scale,
  Landmark,
  Building2,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Clock,
  ArrowUpCircle,
  ArrowDownCircle,
  Search,
  Filter,
  RefreshCw,
  Check,
  X,
  FileText,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Info,
  Calendar,
  Layers,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasPagarService, contasReceberService, conciliacaoService } from '@/services/financeiro'
import { contasService } from '@/services/contas'
import type { ContaPagar, ContaReceber, ContaBancaria } from '@/types/financeiro'
import { SETORES, formatarMoeda, formatarData } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Conciliacao() {
  const { currentOption, selectedMonth } = useMonthFilter()
  const { toast } = useToast()

  // Estados de dados
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([])
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizandoItem, setAtualizandoItem] = useState<string | null>(null)

  // Filtros
  const [contaSelecionadaId, setContaSelecionadaId] = useState<string>('todas')
  const [filtroConciliacao, setFiltroConciliacao] = useState<
    'todos' | 'conciliados' | 'nao_conciliados'
  >('todos')
  const [busca, setBusca] = useState('')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Modal para vincular conta bancária quando o lançamento não tem conta vinculada
  const [modalVincularContaAberto, setModalVincularContaAberto] = useState(false)
  const [itemParaVincular, setItemParaVincular] = useState<{
    tipo: 'pagar' | 'receber'
    item: ContaPagar | ContaReceber
  } | null>(null)
  const [contaEscolhidaParaVincular, setContaEscolhidaParaVincular] = useState<string>('')
  const [salvandoVinculo, setSalvandoVinculo] = useState(false)

  // Carregar dados de forma otimizada por período
  const carregarDados = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true)
        }
        const mesParaBuscar = apenasMesSelecionado ? selectedMonth : undefined
        const [contasList, pagarList, receberList] = await Promise.all([
          contasService.listar(),
          contasPagarService.listarPorMes(mesParaBuscar),
          contasReceberService.listarPorMes(mesParaBuscar),
        ])
        setContasBancarias(contasList)
        setContasPagar(pagarList)
        setContasReceber(receberList)
      } catch (err) {
        console.error('Erro ao carregar dados para conciliação:', err)
        toast({
          title: 'Erro ao carregar dados',
          description: 'Não foi possível carregar as contas e os lançamentos para conciliação.',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    },
    [apenasMesSelecionado, selectedMonth, toast],
  )

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Subscrições realtime com debouncing centralizado via useRealtime:
  // Evita rajadas de recarregamento quando múltiplas atualizações acontecem.
  const timerRealtimeRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scheduleRealtimeRefresh = useCallback(() => {
    if (timerRealtimeRef.current) clearTimeout(timerRealtimeRef.current)
    timerRealtimeRef.current = setTimeout(() => {
      carregarDados(true)
    }, 1200)
  }, [carregarDados])

  useEffect(() => {
    return () => {
      if (timerRealtimeRef.current) clearTimeout(timerRealtimeRef.current)
    }
  }, [])

  useRealtime<ContaBancaria>('contas', scheduleRealtimeRefresh)
  useRealtime<ContaPagar>('contas_pagar', scheduleRealtimeRefresh)
  useRealtime<ContaReceber>('contas_receber', scheduleRealtimeRefresh)

  // Conta bancária selecionada atual
  const contaAtiva = useMemo(() => {
    if (contaSelecionadaId === 'todas') return null
    return contasBancarias.find((c) => c.id === contaSelecionadaId) || null
  }, [contaSelecionadaId, contasBancarias])

  // Toggle de conciliação para Contas a Receber (Entradas)
  const handleToggleConciliarReceber = async (item: ContaReceber) => {
    // Se o item não tem conta vinculada e vai ser conciliado, pede para vincular a uma conta se estiver em "todas"
    if (!item.conciliado && !item.conta && contaSelecionadaId === 'todas') {
      setItemParaVincular({ tipo: 'receber', item })
      setContaEscolhidaParaVincular(contasBancarias[0]?.id || '')
      setModalVincularContaAberto(true)
      return
    }

    const novoEstado = !item.conciliado
    setAtualizandoItem(item.id)

    try {
      // Se não tem conta mas estamos com uma conta selecionada no filtro, atribui ela
      if (!item.conta && contaSelecionadaId !== 'todas' && novoEstado) {
        await contasReceberService.atualizar(item.id, {
          conta: contaSelecionadaId,
          conciliado: novoEstado,
          data_conciliacao: novoEstado ? new Date().toISOString() : null,
        })
      } else {
        await contasReceberService.alternarConciliacao(item.id, novoEstado)
      }

      toast({
        title: novoEstado ? 'Lançamento conciliado!' : 'Conciliação desfeita',
        description: `Receita "${item.descricao}" marcada como ${novoEstado ? 'conciliada' : 'não conciliada'}.`,
      })
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao atualizar conciliação',
        description: error?.message || 'Falha ao salvar o estado de conciliação no banco.',
        variant: 'destructive',
      })
    } finally {
      setAtualizandoItem(null)
    }
  }

  // Toggle de conciliação para Contas a Pagar (Saídas)
  const handleToggleConciliarPagar = async (item: ContaPagar) => {
    // Se o item não tem conta vinculada e vai ser conciliado e estamos em "todas", pede para vincular
    if (!item.conciliado && !item.conta && contaSelecionadaId === 'todas') {
      setItemParaVincular({ tipo: 'pagar', item })
      setContaEscolhidaParaVincular(contasBagarPadrao())
      setModalVincularContaAberto(true)
      return
    }

    const novoEstado = !item.conciliado
    setAtualizandoItem(item.id)

    try {
      // Se não tem conta mas estamos com uma conta selecionada no filtro, atribui ela
      if (!item.conta && contaSelecionadaId !== 'todas' && novoEstado) {
        await contasPagarService.atualizar(item.id, {
          conta: contaSelecionadaId,
          conciliado: novoEstado,
          data_conciliacao: novoEstado ? new Date().toISOString() : null,
        })
      } else {
        await contasPagarService.alternarConciliacao(item.id, novoEstado)
      }

      toast({
        title: novoEstado ? 'Lançamento conciliado!' : 'Conciliação desfeita',
        description: `Pagamento "${item.descricao}" marcado como ${novoEstado ? 'conciliado' : 'não conciliado'}.`,
      })
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao atualizar conciliação',
        description: error?.message || 'Falha ao salvar o estado de conciliação no banco.',
        variant: 'destructive',
      })
    } finally {
      setAtualizandoItem(null)
    }
  }

  const contasBagarPadrao = () => {
    return contasBancarias[0]?.id || ''
  }

  // Salvar vinculação de conta antes de conciliar
  const handleConfirmarVinculoEConciliar = async () => {
    if (!itemParaVincular || !contaEscolhidaParaVincular) return
    setSalvandoVinculo(true)
    try {
      if (itemParaVincular.tipo === 'receber') {
        await contasReceberService.atualizar(itemParaVincular.item.id, {
          conta: contaEscolhidaParaVincular,
          conciliado: true,
          data_conciliacao: new Date().toISOString(),
        })
      } else {
        await contasPagarService.atualizar(itemParaVincular.item.id, {
          conta: contaEscolhidaParaVincular,
          conciliado: true,
          data_conciliacao: new Date().toISOString(),
        })
      }

      toast({
        title: 'Conta vinculada e conciliada!',
        description: `O lançamento foi associado à conta e marcado como conciliado com sucesso.`,
      })
      setModalVincularContaAberto(false)
      setItemParaVincular(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao vincular e conciliar',
        description: error?.message || 'Falha ao processar.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoVinculo(false)
    }
  }

  // Conciliar todos os pendentes visíveis de uma vez (operação em lote via servidor)
  const [conciliandoLote, setConciliandoLote] = useState(false)
  const handleConciliarTodosVisiveis = async (tipo: 'entradas' | 'saidas' | 'todos') => {
    const itensReceberParaConciliar =
      tipo === 'entradas' || tipo === 'todos' ? receitasFiltradas.filter((r) => !r.conciliado) : []
    const itensPagarParaConciliar =
      tipo === 'saidas' || tipo === 'todos' ? despesasFiltradas.filter((p) => !p.conciliado) : []

    const totalParaConciliar = itensReceberParaConciliar.length + itensPagarParaConciliar.length
    if (totalParaConciliar === 0) {
      toast({
        title: 'Tudo conciliado',
        description: 'Não há lançamentos pendentes de conciliação com os filtros atuais.',
      })
      return
    }

    setConciliandoLote(true)
    try {
      const defaultContaId =
        contaSelecionadaId !== 'todas' ? contaSelecionadaId : contasBancarias[0]?.id || null

      const res = await conciliacaoService.conciliarEmLote({
        receber: itensReceberParaConciliar.map((r) => ({
          id: r.id,
          conta: r.conta || defaultContaId || undefined,
        })),
        pagar: itensPagarParaConciliar.map((p) => ({
          id: p.id,
          conta: p.conta || defaultContaId || undefined,
        })),
        defaultContaId,
      })

      if (res.success) {
        toast({
          title: 'Conciliação em lote realizada!',
          description: `${res.totalConciliados} lançamento(s) conciliado(s) com sucesso no servidor.`,
        })
      } else {
        toast({
          title: 'Aviso na conciliação em lote',
          description: res.error || 'Alguns lançamentos podem não ter sido conciliados.',
          variant: 'destructive',
        })
      }
      await carregarDados(true)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro na conciliação em lote',
        description:
          error?.message || 'Não foi possível executar a conciliação em lote no servidor.',
        variant: 'destructive',
      })
    } finally {
      setConciliandoLote(false)
    }
  }

  // Filtragem básica de receitas (Entradas)
  const receitasFiltradas = useMemo(() => {
    return contasReceber.filter((r) => {
      // Filtro mês
      if (
        apenasMesSelecionado &&
        r.data_vencimento &&
        !r.data_vencimento.startsWith(selectedMonth)
      ) {
        return false
      }
      // Filtro por conta bancária
      if (contaSelecionadaId !== 'todas') {
        if (r.conta !== contaSelecionadaId) return false
      }
      // Filtro de estado de conciliação
      if (filtroConciliacao === 'conciliados' && !r.conciliado) return false
      if (filtroConciliacao === 'nao_conciliados' && r.conciliado) return false
      // Filtro textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = (r.descricao || '').toLowerCase().includes(termo)
        const matchOrigem = (r.origem || '').toLowerCase().includes(termo)
        const matchCliente = (r.expand?.cliente?.nome || '').toLowerCase().includes(termo)
        const matchConta = (r.expand?.conta?.nome || '').toLowerCase().includes(termo)
        if (!matchDesc && !matchOrigem && !matchCliente && !matchConta) return false
      }
      return true
    })
  }, [
    contasReceber,
    apenasMesSelecionado,
    selectedMonth,
    contaSelecionadaId,
    filtroConciliacao,
    busca,
  ])

  // Filtragem básica de despesas (Saídas)
  const despesasFiltradas = useMemo(() => {
    return contasPagar.filter((p) => {
      // Filtro mês
      if (
        apenasMesSelecionado &&
        p.data_vencimento &&
        !p.data_vencimento.startsWith(selectedMonth)
      ) {
        return false
      }
      // Filtro por conta bancária
      if (contaSelecionadaId !== 'todas') {
        if (p.conta !== contaSelecionadaId) return false
      }
      // Filtro de estado de conciliação
      if (filtroConciliacao === 'conciliados' && !p.conciliado) return false
      if (filtroConciliacao === 'nao_conciliados' && p.conciliado) return false
      // Filtro textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = (p.descricao || '').toLowerCase().includes(termo)
        const matchForn = (p.expand?.fornecedor?.nome || '').toLowerCase().includes(termo)
        const matchConta = (p.expand?.conta?.nome || '').toLowerCase().includes(termo)
        if (!matchDesc && !matchForn && !matchConta) return false
      }
      return true
    })
  }, [
    contasPagar,
    apenasMesSelecionado,
    selectedMonth,
    contaSelecionadaId,
    filtroConciliacao,
    busca,
  ])

  // Cálculos consolidados no período e conta selecionada (independente do filtro de conciliação/busca)
  const metricasBase = useMemo(() => {
    const baseReceitas = contasReceber.filter((r) => {
      if (apenasMesSelecionado && r.data_vencimento && !r.data_vencimento.startsWith(selectedMonth))
        return false
      if (contaSelecionadaId !== 'todas' && r.conta !== contaSelecionadaId) return false
      return true
    })

    const baseDespesas = contasPagar.filter((p) => {
      if (apenasMesSelecionado && p.data_vencimento && !p.data_vencimento.startsWith(selectedMonth))
        return false
      if (contaSelecionadaId !== 'todas' && p.conta !== contaSelecionadaId) return false
      return true
    })

    // Entradas
    const totalEntradas = baseReceitas.reduce((acc, r) => acc + Number(r.valor || 0), 0)
    const entradasConciliadas = baseReceitas
      .filter((r) => r.conciliado)
      .reduce((acc, r) => acc + Number(r.valor || 0), 0)
    const entradasNaoConciliadas = baseReceitas
      .filter((r) => !r.conciliado)
      .reduce((acc, r) => acc + Number(r.valor || 0), 0)

    // Saídas
    const totalSaidas = baseDespesas.reduce((acc, p) => acc + Number(p.valor || 0), 0)
    const saidasConciliadas = baseDespesas
      .filter((p) => p.conciliado)
      .reduce((acc, p) => acc + Number(p.valor || 0), 0)
    const saidasNaoConciliadas = baseDespesas
      .filter((p) => !p.conciliado)
      .reduce((acc, p) => acc + Number(p.valor || 0), 0)

    // Saldos
    // Saldo Sistema = Total Entradas Lançadas - Total Saídas Lançadas
    const saldoSistema = totalEntradas - totalSaidas
    // Saldo Conciliado = Entradas que já entraram na conta conciliadas - Saídas pagas conciliadas
    const saldoConciliado = entradasConciliadas - saidasConciliadas
    // Diferença / Divergência a Conciliar
    const divergenciaPendente = saldoSistema - saldoConciliado

    // Contadores de itens
    const qtdEntradasTotal = baseReceitas.length
    const qtdEntradasConciliadas = baseReceitas.filter((r) => r.conciliado).length
    const qtdEntradasNaoConciliadas = qtdEntradasTotal - qtdEntradasConciliadas

    const qtdSaidasTotal = baseDespesas.length
    const qtdSaidasConciliadas = baseDespesas.filter((p) => p.conciliado).length
    const qtdSaidasNaoConciliadas = qtdSaidasTotal - qtdSaidasConciliadas

    const totalLançamentos = qtdEntradasTotal + qtdSaidasTotal
    const totalConciliados = qtdEntradasConciliadas + qtdSaidasConciliadas
    const percentualConciliado =
      totalLançamentos > 0 ? (totalConciliados / totalLançamentos) * 100 : 100

    return {
      totalEntradas,
      entradasConciliadas,
      entradasNaoConciliadas,
      totalSaidas,
      saidasConciliadas,
      saidasNaoConciliadas,
      saldoSistema,
      saldoConciliado,
      divergenciaPendente,
      qtdEntradasTotal,
      qtdEntradasConciliadas,
      qtdEntradasNaoConciliadas,
      qtdSaidasTotal,
      qtdSaidasConciliadas,
      qtdSaidasNaoConciliadas,
      totalLançamentos,
      totalConciliados,
      percentualConciliado,
    }
  }, [contasReceber, contasPagar, apenasMesSelecionado, selectedMonth, contaSelecionadaId])

  // Lista de divergências / pendências para a seção de auditoria
  const divergencias = useMemo(() => {
    const pendenciasReceber = contasReceber.filter((r) => {
      if (apenasMesSelecionado && r.data_vencimento && !r.data_vencimento.startsWith(selectedMonth))
        return false
      if (contaSelecionadaId !== 'todas' && r.conta !== contaSelecionadaId) return false
      return !r.conciliado
    })

    const pendenciasPagar = contasPagar.filter((p) => {
      if (apenasMesSelecionado && p.data_vencimento && !p.data_vencimento.startsWith(selectedMonth))
        return false
      if (contaSelecionadaId !== 'todas' && p.conta !== contaSelecionadaId) return false
      return !p.conciliado
    })

    return {
      receber: pendenciasReceber,
      pagar: pendenciasPagar,
      totalQtd: pendenciasReceber.length + pendenciasPagar.length,
      totalValor:
        pendenciasReceber.reduce((sum, r) => sum + Number(r.valor || 0), 0) +
        pendenciasPagar.reduce((sum, p) => sum + Number(p.valor || 0), 0),
    }
  }, [contasReceber, contasPagar, apenasMesSelecionado, selectedMonth, contaSelecionadaId])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <RefreshCw className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">
          Carregando módulo de conciliação bancária...
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12 font-sans">
      {/* 1. CABEÇALHO PRINCIPAL DA CONCILIAÇÃO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-[#0F4C81] text-white flex items-center justify-center shadow-xs">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-800">Conciliação Bancária & Caixa</h2>
                <Badge className="bg-[#00A3A1] text-white text-[10px] font-semibold uppercase tracking-wider">
                  Auditoria
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Confronto e validação entre lançamentos do sistema (entradas e saídas) e extratos
                das contas bancárias
              </p>
            </div>
          </div>
        </div>

        {/* Ações Rápidas no Cabeçalho */}
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            disabled={conciliandoLote}
            onClick={() => handleConciliarTodosVisiveis('todos')}
            className="text-xs h-9 border-[#0F4C81] text-[#0F4C81] hover:bg-[#0F4C81]/5 font-medium shadow-xs"
          >
            {conciliandoLote ? (
              <RefreshCw className="h-3.5 w-3.5 mr-1.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5 mr-1.5" />
            )}
            Conciliar Todos Visíveis
          </Button>
          <Button
            variant="default"
            size="sm"
            disabled={conciliandoLote}
            onClick={() => carregarDados()}
            className="text-xs h-9 bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium shadow-xs"
          >
            <RefreshCw className="h-3.5 w-3.5 mr-1.5" />
            Atualizar Dados
          </Button>
        </div>
      </div>

      {/* 2. BARRA DE FILTROS: SELETOR DE CONTA, PERÍODO E STATUS DE CONCILIAÇÃO */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            {/* Seletor de Conta Bancária */}
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-[#0F4C81]" />
                Conta / Caixa:
              </span>
              <Select value={contaSelecionadaId} onValueChange={setContaSelecionadaId}>
                <SelectTrigger className="h-9 text-xs bg-slate-50 border-[#E5E9F0] focus:ring-[#0F4C81]">
                  <SelectValue placeholder="Selecione uma conta bancária" />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#E5E9F0]">
                  <SelectItem value="todas" className="text-xs font-medium">
                    Todas as Contas e Caixas ({contasBancarias.length})
                  </SelectItem>
                  {contasBancarias.map((conta) => (
                    <SelectItem key={conta.id} value={conta.id} className="text-xs">
                      <div className="flex items-center gap-2">
                        {conta.tipo === 'caixa' ? (
                          <Wallet className="h-3.5 w-3.5 text-[#00A3A1]" />
                        ) : (
                          <Building2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                        )}
                        <span>{conta.nome}</span>
                        <span className="text-[10px] text-slate-400">({conta.instituicao})</span>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Filtro de Mês Ativo & Conciliação */}
            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Botão de Toggle Mês Selecionado vs Todos os Meses */}
              <Button
                variant={apenasMesSelecionado ? 'secondary' : 'outline'}
                size="sm"
                onClick={() => setApenasMesSelecionado(!apenasMesSelecionado)}
                className={`text-xs h-9 ${
                  apenasMesSelecionado
                    ? 'bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/30 font-semibold'
                    : 'text-slate-600 border-[#E5E9F0]'
                }`}
              >
                <Calendar className="h-3.5 w-3.5 mr-1.5" />
                {apenasMesSelecionado ? `Mês: ${currentOption.label}` : 'Todos os Períodos'}
              </Button>

              {/* Filtro Status de Conciliação */}
              <Select
                value={filtroConciliacao}
                onValueChange={(val: 'todos' | 'conciliados' | 'nao_conciliados') =>
                  setFiltroConciliacao(val)
                }
              >
                <SelectTrigger className="w-[170px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Status conciliação" />
                </SelectTrigger>
                <SelectContent className="bg-white border-[#E5E9F0]">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Lançamentos
                  </SelectItem>
                  <SelectItem value="conciliados" className="text-xs text-emerald-700 font-medium">
                    Apenas Conciliados
                  </SelectItem>
                  <SelectItem
                    value="nao_conciliados"
                    className="text-xs text-amber-700 font-medium"
                  >
                    Apenas Não Conciliados
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Busca Textual */}
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Buscar lançamento..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-8 text-xs bg-slate-50 border-[#E5E9F0] h-9"
                />
              </div>
            </div>
          </div>

          {/* Tag de identificação da conta selecionada */}
          {contaAtiva && (
            <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <div className="flex items-center gap-2">
                <Badge
                  variant="outline"
                  className="bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/20 font-semibold"
                >
                  Conta Filtrada: {contaAtiva.nome}
                </Badge>
                <span className="text-slate-400">&bull;</span>
                <span className="text-[11px] text-slate-500">
                  {contaAtiva.observacao || contaAtiva.instituicao}
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setContaSelecionadaId('todas')}
                className="h-6 text-[11px] text-[#0F4C81] hover:underline p-0"
              >
                Ver todas as contas
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 3. CARDS DE INDICADORES: TOTAIS CONCILIADOS E NÃO CONCILIADOS NO PERÍODO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Card 1: Entradas Conciliadas */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-emerald-500" />
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Entradas Conciliadas
              </span>
              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] px-1.5 py-0">
                {metricasBase.qtdEntradasConciliadas}/{metricasBase.qtdEntradasTotal}
              </Badge>
            </div>
            <CardTitle className="text-2xl font-bold text-emerald-700 mt-1">
              {formatarMoeda(metricasBase.entradasConciliadas)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs text-slate-500">
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span>Ainda não conciliadas:</span>
              <span className="font-semibold text-amber-700">
                {formatarMoeda(metricasBase.entradasNaoConciliadas)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Saídas Conciliadas */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-rose-500" />
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Saídas Conciliadas
              </span>
              <Badge className="bg-rose-50 text-rose-700 border border-rose-200 text-[10px] px-1.5 py-0">
                {metricasBase.qtdSaidasConciliadas}/{metricasBase.qtdSaidasTotal}
              </Badge>
            </div>
            <CardTitle className="text-2xl font-bold text-rose-700 mt-1">
              {formatarMoeda(metricasBase.saidasConciliadas)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs text-slate-500">
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span>Ainda não conciliadas:</span>
              <span className="font-semibold text-amber-700">
                {formatarMoeda(metricasBase.saidasNaoConciliadas)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Saldo Real Conciliado na Conta */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#0F4C81]" />
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#0F4C81] uppercase tracking-wider flex items-center gap-1.5">
                <Scale className="h-3.5 w-3.5" />
                Saldo Conciliado
              </span>
              <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/20 text-[10px] px-1.5 py-0">
                Efetivado
              </Badge>
            </div>
            <CardTitle
              className={`text-2xl font-bold mt-1 ${
                metricasBase.saldoConciliado >= 0 ? 'text-[#0F4C81]' : 'text-rose-600'
              }`}
            >
              {formatarMoeda(metricasBase.saldoConciliado)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs text-slate-500">
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span>Saldo Previsto Sistema:</span>
              <span className="font-semibold text-slate-700">
                {formatarMoeda(metricasBase.saldoSistema)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Divergência / Pendências */}
        <Card
          className={`border shadow-xs relative overflow-hidden ${
            divergencias.totalQtd === 0
              ? 'border-emerald-200 bg-emerald-50/20'
              : 'border-amber-200 bg-amber-50/20'
          }`}
        >
          <div
            className={`absolute top-0 left-0 right-0 h-1 ${
              divergencias.totalQtd === 0 ? 'bg-emerald-500' : 'bg-amber-500'
            }`}
          />
          <CardHeader className="p-4 pb-2">
            <div className="flex items-center justify-between">
              <span
                className={`text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1.5 ${
                  divergencias.totalQtd === 0 ? 'text-emerald-700' : 'text-amber-800'
                }`}
              >
                {divergencias.totalQtd === 0 ? (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                )}
                Divergências / Pendentes
              </span>
              <Badge
                className={`text-[10px] px-1.5 py-0 ${
                  divergencias.totalQtd === 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {divergencias.totalQtd} pendente(s)
              </Badge>
            </div>
            <CardTitle
              className={`text-2xl font-bold mt-1 ${
                divergencias.totalQtd === 0 ? 'text-emerald-700' : 'text-amber-800'
              }`}
            >
              {formatarMoeda(divergencias.totalValor)}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-1 text-xs text-slate-500">
            <div className="flex items-center justify-between pt-2 border-t border-slate-200/50">
              <span>Taxa de conciliação:</span>
              <span className="font-bold text-slate-800">
                {metricasBase.percentualConciliado.toFixed(0)}%
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 4. PAINEL DE CONFRONTO E DIVERGÊNCIAS — DESTAQUE VISUAL PARA AUDITORIA */}
      {divergencias.totalQtd > 0 && (
        <Card className="border-amber-200 bg-amber-50/40 shadow-xs">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 rounded-lg bg-amber-500/10 text-amber-700 flex items-center justify-center shrink-0 mt-0.5">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-amber-900">
                    Atenção: Existem {divergencias.totalQtd} lançamento(s) aguardando conciliação
                    com o extrato bancário
                  </h4>
                  <p className="text-xs text-amber-800/80 mt-0.5">
                    Divergência financeira total de{' '}
                    <strong className="font-semibold text-amber-950">
                      {formatarMoeda(divergencias.totalValor)}
                    </strong>{' '}
                    ({divergencias.receber.length} entradas e {divergencias.pagar.length} saídas
                    ainda não validadas). Clique no botão de conciliar ao lado de cada registro após
                    conferir com o extrato.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-end md:self-center">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={conciliandoLote}
                  onClick={() => setFiltroConciliacao('nao_conciliados')}
                  className="text-xs h-8 bg-white border-amber-300 text-amber-900 hover:bg-amber-100/60 shadow-xs"
                >
                  Filtrar Pendências
                </Button>
                <Button
                  size="sm"
                  disabled={conciliandoLote}
                  onClick={() => handleConciliarTodosVisiveis('todos')}
                  className="text-xs h-8 bg-amber-600 hover:bg-amber-700 text-white shadow-xs"
                >
                  {conciliandoLote ? (
                    <RefreshCw className="h-3.5 w-3.5 mr-1 animate-spin" />
                  ) : (
                    <Check className="h-3.5 w-3.5 mr-1" />
                  )}
                  Validar Tudo
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* 5. VISÃO LADO A LADO: LANÇAMENTOS DO SISTEMA (ENTRADAS & SAÍDAS) E CONTAS */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* COLUNA ESQUERDA: ENTRADAS / CONTAS A RECEBER */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm flex flex-col">
          <CardHeader className="p-4 sm:p-5 border-b border-[#E5E9F0] bg-emerald-50/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                  <ArrowUpCircle className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-slate-800">
                    Entradas / Recebimentos
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Valores recebidos a conciliar com os créditos da conta
                  </CardDescription>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 font-medium block">Total Filtrado</span>
                <span className="text-sm font-bold text-emerald-700">
                  {formatarMoeda(receitasFiltradas.reduce((s, r) => s + Number(r.valor || 0), 0))}
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex-1 flex flex-col">
            <div className="divide-y divide-slate-100 max-h-[580px] overflow-y-auto">
              {receitasFiltradas.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-400 text-xs">
                  Nenhuma entrada encontrada para os filtros selecionados.
                </div>
              ) : (
                receitasFiltradas.map((item) => {
                  const isConciliado = !!item.conciliado
                  const contaNome = item.expand?.conta?.nome || 'Sem conta definida'
                  const clienteNome =
                    item.expand?.cliente?.nome || item.origem || 'Origem não informada'
                  const emProgresso = atualizandoItem === item.id

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 transition-colors flex items-center justify-between gap-3 ${
                        isConciliado
                          ? 'bg-white hover:bg-slate-50/70'
                          : 'bg-amber-50/20 hover:bg-amber-50/40'
                      }`}
                    >
                      {/* Detalhes do Lançamento */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-semibold text-xs text-slate-800 truncate max-w-[220px]">
                            {item.descricao}
                          </span>
                          {/* Badge de Conciliação */}
                          {isConciliado ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px] px-2 py-0 border-0 flex items-center gap-1 font-medium">
                              <Check className="h-3 w-3 text-emerald-600" /> Conciliado
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-amber-300 bg-amber-50 text-amber-800 text-[10px] px-2 py-0 font-medium"
                            >
                              Não conciliado
                            </Badge>
                          )}
                          {/* Setor */}
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 border-slate-200 text-slate-500"
                          >
                            {SETORES[item.setor]?.nome || item.setor}
                          </Badge>
                        </div>

                        {/* Metadados: Cliente / Conta / Data */}
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                          <span className="text-slate-600 truncate">{clienteNome}</span>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1 text-slate-500 font-medium">
                            <Landmark className="h-3 w-3 text-slate-400" />
                            {contaNome}
                          </span>
                          <span>&bull;</span>
                          <span>Venc: {formatarData(item.data_vencimento)}</span>
                          {item.data_recebimento && (
                            <span className="text-emerald-600">
                              (Recebido em {formatarData(item.data_recebimento)})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Valor + Botão de Toggle */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="block text-sm font-bold text-emerald-700">
                            +{formatarMoeda(item.valor)}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase">
                            {item.tipo_pagamento || 'Crédito'}
                          </span>
                        </div>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="sm"
                              variant={isConciliado ? 'outline' : 'default'}
                              disabled={emProgresso}
                              onClick={() => handleToggleConciliarReceber(item)}
                              className={`h-8 px-2.5 text-xs font-semibold transition-all ${
                                isConciliado
                                  ? 'border-emerald-300 text-emerald-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200'
                                  : 'bg-[#00A3A1] hover:bg-[#008f8d] text-white shadow-xs'
                              }`}
                            >
                              {emProgresso ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : isConciliado ? (
                                <>
                                  <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                  Ok
                                </>
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5 mr-1" />
                                  Conciliar
                                </>
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {isConciliado
                              ? 'Clique para desmarcar como conciliado'
                              : 'Clique para confirmar a conciliação com o extrato'}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Rodapé da Coluna com Resumo */}
            <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] flex items-center justify-between text-xs text-slate-600 mt-auto">
              <span>
                {receitasFiltradas.filter((r) => r.conciliado).length} de {receitasFiltradas.length}{' '}
                conciliados
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={conciliandoLote}
                onClick={() => handleConciliarTodosVisiveis('entradas')}
                className="h-7 text-xs text-[#0F4C81] hover:bg-slate-200/60 p-1 font-semibold"
              >
                {conciliandoLote ? 'Conciliando...' : 'Conciliar todas entradas'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* COLUNA DIREITA: SAÍDAS / CONTAS A PAGAR */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm flex flex-col">
          <CardHeader className="p-4 sm:p-5 border-b border-[#E5E9F0] bg-rose-50/30">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center">
                  <ArrowDownCircle className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle className="text-base font-bold text-slate-800">
                    Saídas / Pagamentos
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Valores debitados a conciliar com os débitos da conta
                  </CardDescription>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[11px] text-slate-400 font-medium block">Total Filtrado</span>
                <span className="text-sm font-bold text-rose-700">
                  {formatarMoeda(despesasFiltradas.reduce((s, p) => s + Number(p.valor || 0), 0))}
                </span>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0 flex-1 flex flex-col">
            <div className="divide-y divide-slate-100 max-h-[580px] overflow-y-auto">
              {despesasFiltradas.length === 0 ? (
                <div className="py-12 px-4 text-center text-slate-400 text-xs">
                  Nenhuma saída encontrada para os filtros selecionados.
                </div>
              ) : (
                despesasFiltradas.map((item) => {
                  const isConciliado = !!item.conciliado
                  const contaNome = item.expand?.conta?.nome || 'Sem conta definida'
                  const fornecedorNome = item.expand?.fornecedor?.nome || 'Fornecedor não informado'
                  const emProgresso = atualizandoItem === item.id

                  return (
                    <div
                      key={item.id}
                      className={`p-3.5 transition-colors flex items-center justify-between gap-3 ${
                        isConciliado
                          ? 'bg-white hover:bg-slate-50/70'
                          : 'bg-amber-50/20 hover:bg-amber-50/40'
                      }`}
                    >
                      {/* Detalhes do Lançamento */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className="font-semibold text-xs text-slate-800 truncate max-w-[220px]">
                            {item.descricao}
                          </span>
                          {/* Badge de Conciliação */}
                          {isConciliado ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px] px-2 py-0 border-0 flex items-center gap-1 font-medium">
                              <Check className="h-3 w-3 text-emerald-600" /> Conciliado
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="border-amber-300 bg-amber-50 text-amber-800 text-[10px] px-2 py-0 font-medium"
                            >
                              Não conciliado
                            </Badge>
                          )}
                          {/* Setor */}
                          <Badge
                            variant="outline"
                            className="text-[10px] px-1.5 py-0 border-slate-200 text-slate-500"
                          >
                            {SETORES[item.setor]?.nome || item.setor}
                          </Badge>
                        </div>

                        {/* Metadados: Fornecedor / Conta / Data */}
                        <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                          <span className="text-slate-600 truncate">{fornecedorNome}</span>
                          <span>&bull;</span>
                          <span className="flex items-center gap-1 text-slate-500 font-medium">
                            <Landmark className="h-3 w-3 text-slate-400" />
                            {contaNome}
                          </span>
                          <span>&bull;</span>
                          <span>Venc: {formatarData(item.data_vencimento)}</span>
                          {item.data_pagamento && (
                            <span className="text-rose-600">
                              (Pago em {formatarData(item.data_pagamento)})
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Valor + Botão de Toggle */}
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right">
                          <span className="block text-sm font-bold text-rose-700">
                            -{formatarMoeda(item.valor)}
                          </span>
                          <span className="text-[10px] text-slate-400 uppercase">
                            {item.tipo_saida || 'Débito'}
                          </span>
                        </div>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="sm"
                              variant={isConciliado ? 'outline' : 'default'}
                              disabled={emProgresso}
                              onClick={() => handleToggleConciliarPagar(item)}
                              className={`h-8 px-2.5 text-xs font-semibold transition-all ${
                                isConciliado
                                  ? 'border-emerald-300 text-emerald-700 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200'
                                  : 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white shadow-xs'
                              }`}
                            >
                              {emProgresso ? (
                                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                              ) : isConciliado ? (
                                <>
                                  <Check className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                  Ok
                                </>
                              ) : (
                                <>
                                  <Check className="h-3.5 w-3.5 mr-1" />
                                  Conciliar
                                </>
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {isConciliado
                              ? 'Clique para desmarcar como conciliado'
                              : 'Clique para confirmar a conciliação com o extrato'}
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </div>
                  )
                })
              )}
            </div>

            {/* Rodapé da Coluna com Resumo */}
            <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] flex items-center justify-between text-xs text-slate-600 mt-auto">
              <span>
                {despesasFiltradas.filter((p) => p.conciliado).length} de {despesasFiltradas.length}{' '}
                conciliados
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={conciliandoLote}
                onClick={() => handleConciliarTodosVisiveis('saidas')}
                className="h-7 text-xs text-[#0F4C81] hover:bg-slate-200/60 p-1 font-semibold"
              >
                {conciliandoLote ? 'Conciliando...' : 'Conciliar todas saídas'}
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 6. MODAL PARA VINCULAR CONTA BANCÁRIA AO CONCILIAR (CASO O LANÇAMENTO NÃO TENHA CONTA) */}
      <Dialog open={modalVincularContaAberto} onOpenChange={setModalVincularContaAberto}>
        <DialogContent className="max-w-md bg-white">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Landmark className="h-5 w-5 text-[#0F4C81]" />
              Vincular Conta Bancária para Conciliação
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              O lançamento selecionado ainda não possui uma conta bancária ou caixa associado.
              Escolha em qual conta este valor transitou:
            </DialogDescription>
          </DialogHeader>

          {itemParaVincular && (
            <div className="space-y-4 py-2">
              <div className="p-3 bg-slate-50 rounded-lg border border-slate-100 text-xs space-y-1">
                <p className="font-semibold text-slate-800">{itemParaVincular.item.descricao}</p>
                <div className="flex items-center justify-between text-slate-500">
                  <span>
                    Valor:{' '}
                    <strong className="text-slate-800">
                      {formatarMoeda(itemParaVincular.item.valor)}
                    </strong>
                  </span>
                  <span>Vencimento: {formatarData(itemParaVincular.item.data_vencimento)}</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1.5">
                  Conta de Destino / Origem:
                </label>
                <Select
                  value={contaEscolhidaParaVincular}
                  onValueChange={setContaEscolhidaParaVincular}
                >
                  <SelectTrigger className="h-10 text-xs bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione a conta bancária" />
                  </SelectTrigger>
                  <SelectContent className="bg-white border-[#E5E9F0]">
                    {contasBancarias.map((conta) => (
                      <SelectItem key={conta.id} value={conta.id} className="text-xs">
                        <div className="flex items-center gap-2">
                          {conta.tipo === 'caixa' ? (
                            <Wallet className="h-3.5 w-3.5 text-[#00A3A1]" />
                          ) : (
                            <Building2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                          )}
                          <span>{conta.nome}</span>
                          <span className="text-[10px] text-slate-400">({conta.instituicao})</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setModalVincularContaAberto(false)}
              className="text-xs"
            >
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={salvandoVinculo || !contaEscolhidaParaVincular}
              onClick={handleConfirmarVinculoEConciliar}
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-medium"
            >
              {salvandoVinculo ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin mr-1.5" />
              ) : (
                <Check className="h-3.5 w-3.5 mr-1.5" />
              )}
              Confirmar e Conciliar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
