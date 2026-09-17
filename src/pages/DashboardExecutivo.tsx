import { useEffect, useState, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  TrendingUp,
  TrendingDown,
  ArrowDownCircle,
  ArrowUpCircle,
  AlertTriangle,
  Clock,
  ShieldCheck,
  Calculator,
  Megaphone,
  GraduationCap,
  ChevronRight,
  Wallet,
  Percent,
  Calendar,
  Building2,
  CheckCircle2,
  AlertCircle,
  Info,
  CalendarDays,
  ArrowRight,
  Banknote,
  Receipt,
  FileSpreadsheet,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import { valesService } from '@/services/vales'
import { comissoesService } from '@/services/comissoes'
import { recibosService } from '@/services/recibos'
import type {
  ContaPagar,
  ContaReceber,
  ValeAdiantamento,
  Comissao,
  Recibo,
  Setor,
} from '@/types/financeiro'
import { SETORES, formatarMoeda, formatarData } from '@/types/financeiro'
import pb from '@/lib/pocketbase/client'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

export default function DashboardExecutivo() {
  const { selectedMonth, currentOption } = useMonthFilter()

  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [vales, setVales] = useState<ValeAdiantamento[]>([])
  const [comissoes, setComissoes] = useState<Comissao[]>([])
  const [recibos, setRecibos] = useState<Recibo[]>([])
  const [loading, setLoading] = useState(true)

  // Carregar dados por período de forma altamente otimizada:
  // Contas a pagar e receber são buscadas pelo mês selecionado (selectedMonth)
  // em vez de baixar o histórico completo de dezenas de milhares de registros.
  const carregarDados = useCallback(
    async (isSilent = false) => {
      try {
        if (!isSilent) {
          setLoading(true)
        }
        const [pagar, receber, valesList, comissoesList, recibosList] = await Promise.all([
          contasPagarService.listarPorMes(selectedMonth),
          contasReceberService.listarPorMes(selectedMonth),
          valesService.listar(),
          comissoesService.listar(),
          recibosService.listar(),
        ])
        setContasPagar(pagar)
        setContasReceber(receber)
        setVales(valesList)
        setComissoes(comissoesList)
        setRecibos(recibosList)
      } catch (err) {
        console.error('Erro ao carregar dados do Dashboard Executivo:', err)
      } finally {
        setLoading(false)
      }
    },
    [selectedMonth],
  )

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Subscrição Realtime única debounced: quando qualquer entidade financeira mudar,
  // agenda uma única atualização após 1,5s em vez de refazer buscas em rajada.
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

    return () => {
      if (timer) clearTimeout(timer)
      unsubPagar.then((fn) => fn()).catch(() => {})
      unsubReceber.then((fn) => fn()).catch(() => {})
    }
  }, [carregarDados])

  // IDs de comissões que já possuem recibo de quitação gerado
  const comissoesComReciboIds = useMemo(() => {
    const set = new Set<string>()
    recibos.forEach((r) => {
      if (r.origem === 'Comissão' && r.referencia_id) {
        set.add(r.referencia_id)
      }
    })
    return set
  }, [recibos])

  // Filtragem operacional do mês atual (exclui lançamentos automáticos de vales para evitar distorção)
  const contasPagarDoMes = useMemo(() => {
    return contasPagar.filter((c) => {
      if (!c.data_vencimento) return false
      if (
        c.origem_vale ||
        c.tipo_lancamento === 'vale_adiantamento' ||
        c.tipo_saida === 'vale' ||
        c.tipo_saida === 'adiantamento'
      ) {
        return false
      }
      return c.data_vencimento.startsWith(selectedMonth)
    })
  }, [contasPagar, selectedMonth])

  const contasReceberDoMes = useMemo(() => {
    return contasReceber.filter((c) => {
      if (!c.data_vencimento) return false
      if (c.origem_vale || c.tipo_lancamento === 'estorno_vale') {
        return false
      }
      return c.data_vencimento.startsWith(selectedMonth)
    })
  }, [contasReceber, selectedMonth])

  // 1. CARDS DE RESUMO DO TOPO
  const totalReceitas = useMemo(() => {
    return contasReceberDoMes.reduce((sum, item) => sum + Number(item.valor || 0), 0)
  }, [contasReceberDoMes])

  const totalDespesas = useMemo(() => {
    return contasPagarDoMes.reduce((sum, item) => sum + Number(item.valor || 0), 0)
  }, [contasPagarDoMes])

  const resultadoLiquido = useMemo(() => {
    return totalReceitas - totalDespesas
  }, [totalReceitas, totalDespesas])

  // Vales pendentes de desconto (status = 'Pendente')
  // Exibimos todos os vales pendentes ativos da empresa (com contagem no mês atual para referência)
  const valesPendentes = useMemo(() => {
    return vales.filter((v) => v.status === 'Pendente')
  }, [vales])

  const totalValesPendentes = useMemo(() => {
    return valesPendentes.reduce((sum, v) => sum + Number(v.valor || 0), 0)
  }, [valesPendentes])

  // Comissões a pagar / pendentes de quitação
  // Comissões registradas sem recibo emitido ou do mês
  const comissoesPendentes = useMemo(() => {
    return comissoes.filter((c) => !comissoesComReciboIds.has(c.id))
  }, [comissoes, comissoesComReciboIds])

  const totalComissoesPendentes = useMemo(() => {
    return comissoesPendentes.reduce((sum, c) => sum + Number(c.valor_comissao || 0), 0)
  }, [comissoesPendentes])

  // 2. FLUXO DE CAIXA: Entradas e saídas recentes (realizadas e/ou recentes)
  const entradasRecentes = useMemo(() => {
    return contasReceber
      .filter(
        (c) => !c.origem_vale && c.tipo_lancamento !== 'estorno_vale' && c.status === 'recebido',
      )
      .sort((a, b) => {
        const dataA = a.data_recebimento || a.data_vencimento || ''
        const dataB = b.data_recebimento || b.data_vencimento || ''
        return dataB.localeCompare(dataA)
      })
      .slice(0, 6)
  }, [contasReceber])

  const saidasRecentes = useMemo(() => {
    return contasPagar
      .filter(
        (c) =>
          !c.origem_vale &&
          c.tipo_lancamento !== 'vale_adiantamento' &&
          c.tipo_saida !== 'vale' &&
          c.tipo_saida !== 'adiantamento' &&
          c.status === 'pago',
      )
      .sort((a, b) => {
        const dataA = a.data_pagamento || a.data_vencimento || ''
        const dataB = b.data_pagamento || b.data_vencimento || ''
        return dataB.localeCompare(dataA)
      })
      .slice(0, 6)
  }, [contasPagar])

  const totalRecebidoMes = useMemo(() => {
    return contasReceberDoMes
      .filter((c) => c.status === 'recebido')
      .reduce((sum, c) => sum + Number(c.valor || 0), 0)
  }, [contasReceberDoMes])

  const totalPagoMes = useMemo(() => {
    return contasPagarDoMes
      .filter((c) => c.status === 'pago')
      .reduce((sum, c) => sum + Number(c.valor || 0), 0)
  }, [contasPagarDoMes])

  // 3. ALERTAS DE VENCIMENTO EM DESTAQUE COM NÍVEL DE URGÊNCIA
  // Utiliza a data de hoje como referência (normalizada para 00:00:00 UTC)
  const calcularUrgencia = useCallback((dataStr: string) => {
    if (!dataStr) {
      return {
        dias: 0,
        nivel: 'normal' as const,
        textoBadge: 'Sem data',
        corClass: 'bg-slate-100 text-slate-600 border-slate-200',
        badgeClass: 'bg-slate-100 text-slate-700',
      }
    }
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)

    const [ano, mes, dia] = dataStr.split('T')[0].split('-').map(Number)
    const dataVenc = new Date(ano, (mes || 1) - 1, dia || 1)
    dataVenc.setHours(0, 0, 0, 0)

    const diffTempo = dataVenc.getTime() - hoje.getTime()
    const diffDias = Math.ceil(diffTempo / (1000 * 60 * 60 * 24))

    if (diffDias < 0) {
      const diasAtraso = Math.abs(diffDias)
      return {
        dias: diffDias,
        nivel: 'vencida' as const,
        textoBadge: diasAtraso === 1 ? 'Vencida há 1 dia' : `Vencida há ${diasAtraso} dias`,
        corClass: 'border-l-4 border-l-red-500 bg-red-50/50 hover:bg-red-50/80',
        badgeClass: 'bg-red-500 text-white font-semibold',
      }
    }
    if (diffDias === 0) {
      return {
        dias: 0,
        nivel: 'hoje' as const,
        textoBadge: 'Vence hoje!',
        corClass: 'border-l-4 border-l-amber-500 bg-amber-50/60 hover:bg-amber-50/90',
        badgeClass: 'bg-amber-500 text-white font-semibold animate-pulse',
      }
    }
    if (diffDias <= 7) {
      return {
        dias: diffDias,
        nivel: 'urgente' as const,
        textoBadge: diffDias === 1 ? 'Vence amanhã' : `Vence em ${diffDias} dias`,
        corClass: 'border-l-4 border-l-amber-400 bg-amber-50/40 hover:bg-amber-50/70',
        badgeClass: 'bg-amber-100 text-amber-800 border border-amber-300 font-semibold',
      }
    }
    return {
      dias: diffDias,
      nivel: 'normal' as const,
      textoBadge: `Vence em ${diffDias} dias`,
      corClass: 'border-l-4 border-l-[#0F4C81] bg-slate-50/60 hover:bg-slate-100/70',
      badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    }
  }, [])

  // Contas a Receber pendentes (vencidas ou vencendo nos próximos dias)
  const alertasReceber = useMemo(() => {
    return contasReceber
      .filter((c) => {
        if (c.origem_vale || c.tipo_lancamento === 'estorno_vale') return false
        return (c.status || 'pendente') === 'pendente'
      })
      .map((conta) => ({
        ...conta,
        urgencia: calcularUrgencia(conta.data_vencimento),
      }))
      .sort((a, b) => a.urgencia.dias - b.urgencia.dias)
      .slice(0, 5)
  }, [contasReceber, calcularUrgencia])

  // Contas a Pagar pendentes (vencidas ou com vencimento próximo)
  const alertasPagar = useMemo(() => {
    return contasPagar
      .filter((c) => {
        if (
          c.origem_vale ||
          c.tipo_lancamento === 'vale_adiantamento' ||
          c.tipo_saida === 'vale' ||
          c.tipo_saida === 'adiantamento'
        ) {
          return false
        }
        return (c.status || 'pendente') === 'pendente'
      })
      .map((conta) => ({
        ...conta,
        urgencia: calcularUrgencia(conta.data_vencimento),
      }))
      .sort((a, b) => a.urgencia.dias - b.urgencia.dias)
      .slice(0, 5)
  }, [contasPagar, calcularUrgencia])

  // 4. RESUMO POR SETOR (Contábil, Marketing, Cursos e Treinamentos, Certificado Digital)
  const setoresResumo = useMemo(() => {
    const setoresKeys: Setor[] = [
      'contabil',
      'marketing',
      'cursos_treinamentos',
      'certificado_digital',
    ]

    return setoresKeys.map((setorKey) => {
      const recs = contasReceberDoMes.filter((r) => r.setor === setorKey)
      const pags = contasPagarDoMes.filter((p) => p.setor === setorKey)

      const receitas = recs.reduce((sum, r) => sum + Number(r.valor || 0), 0)
      const despesas = pags.reduce((sum, p) => sum + Number(p.valor || 0), 0)
      const resultado = receitas - despesas
      const margem = receitas > 0 ? (resultado / receitas) * 100 : despesas > 0 ? -100 : 0

      return {
        key: setorKey,
        info: SETORES[setorKey],
        receitas,
        despesas,
        resultado,
        margem,
        qtdReceitas: recs.length,
        qtdDespesas: pags.length,
      }
    })
  }, [contasReceberDoMes, contasPagarDoMes])

  // Ícone por setor
  const renderIconSetor = (setorKey: Setor) => {
    switch (setorKey) {
      case 'contabil':
        return <Calculator className="h-5 w-5 text-[#0F4C81]" />
      case 'marketing':
        return <Megaphone className="h-5 w-5 text-[#7C3AED]" />
      case 'cursos_treinamentos':
        return <GraduationCap className="h-5 w-5 text-[#EA580C]" />
      case 'certificado_digital':
        return <ShieldCheck className="h-5 w-5 text-[#059669]" />
      default:
        return <Building2 className="h-5 w-5 text-slate-600" />
    }
  }

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in pb-12">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-80" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-36" />
          </div>
        </div>

        <div className="space-y-3">
          <Skeleton className="h-4 w-48" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Card key={i} className="border-[#E5E9F0] bg-white p-4 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-8 w-32" />
                <Skeleton className="h-3 w-full" />
              </Card>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="border-[#E5E9F0] bg-white p-5 space-y-4">
            <Skeleton className="h-6 w-48" />
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </Card>
          <Card className="border-[#E5E9F0] bg-white p-5 space-y-4">
            <Skeleton className="h-6 w-48" />
            <div className="space-y-2">
              {[1, 2, 3, 4].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          </Card>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* CABEÇALHO DO DASHBOARD EXECUTIVO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[#0F4C81]/10 text-[#0F4C81]">
              Visão Executiva &bull; Infolegis
            </span>
            <span className="text-xs text-slate-400">Tempo real</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-[#1F3864] tracking-tight">
            Dashboard Executivo
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Painel consolidado dos principais indicadores financeiros para tomada de decisão em{' '}
            <strong className="text-slate-700">{currentOption.label}</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-semibold px-3 py-1.5 text-xs shadow-2xs"
          >
            <CalendarDays className="w-3.5 h-3.5 mr-1.5" />
            Período: {currentOption.label}
          </Badge>
          <Link to="/relatorios">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-8 text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/5"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 mr-1.5" />
              Relatórios Detalhados
            </Button>
          </Link>
        </div>
      </div>

      {/* 1. TOP CARDS DE RESUMO DO PERÍODO ATUAL (5 CARDS) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
            Indicadores Consolidados do Período
          </h3>
          <span className="text-[11px] text-slate-400">
            Base: lançamentos de {currentOption.label}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {/* Card 1: Total de Receitas */}
          <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#16A34A]" />
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                  Total Receitas
                </p>
                <CardTitle className="text-xl sm:text-2xl font-black text-emerald-600 tracking-tight">
                  {formatarMoeda(totalReceitas)}
                </CardTitle>
              </div>
              <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <ArrowUpCircle className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-3 pt-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span className="text-slate-600 font-medium">
                  {contasReceberDoMes.length}{' '}
                  {contasReceberDoMes.length === 1 ? 'receita' : 'receitas'}
                </span>
                <span className="text-emerald-700 font-semibold">
                  Recebido: {formatarMoeda(totalRecebidoMes)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Card 2: Total de Despesas */}
          <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#DC2626]" />
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">
                  Total Despesas
                </p>
                <CardTitle className="text-xl sm:text-2xl font-black text-rose-600 tracking-tight">
                  {formatarMoeda(totalDespesas)}
                </CardTitle>
              </div>
              <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <ArrowDownCircle className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-3 pt-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span className="text-slate-600 font-medium">
                  {contasPagarDoMes.length} {contasPagarDoMes.length === 1 ? 'despesa' : 'despesas'}
                </span>
                <span className="text-rose-700 font-semibold">
                  Pago: {formatarMoeda(totalPagoMes)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Card 3: Resultado (Receita - Despesa) */}
          <Card
            className={cn(
              'border shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white',
              resultadoLiquido >= 0 ? 'border-emerald-200' : 'border-rose-200',
            )}
          >
            <div
              className={cn(
                'absolute top-0 left-0 right-0 h-1',
                resultadoLiquido >= 0 ? 'bg-emerald-500' : 'bg-rose-500',
              )}
            />
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  Resultado Líquido
                </p>
                <CardTitle
                  className={cn(
                    'text-xl sm:text-2xl font-black tracking-tight',
                    resultadoLiquido >= 0 ? 'text-emerald-700' : 'text-rose-700',
                  )}
                >
                  {formatarMoeda(resultadoLiquido)}
                </CardTitle>
              </div>
              <div
                className={cn(
                  'h-10 w-10 rounded-xl flex items-center justify-center shrink-0',
                  resultadoLiquido >= 0
                    ? 'bg-emerald-50 text-emerald-600'
                    : 'bg-rose-50 text-rose-600',
                )}
              >
                {resultadoLiquido >= 0 ? (
                  <TrendingUp className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-3 pt-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span className="font-medium text-slate-600">Receitas − Despesas</span>
                <span
                  className={cn(
                    'font-bold text-[10px] px-1.5 py-0.5 rounded',
                    resultadoLiquido >= 0
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-rose-100 text-rose-800',
                  )}
                >
                  {resultadoLiquido >= 0 ? 'Superávit' : 'Déficit'}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Card 4: Vales Pendentes de Desconto */}
          <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#0F4C81]" />
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-[#0F4C81] uppercase tracking-wider">
                  Vales Pendentes
                </p>
                <CardTitle className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
                  {formatarMoeda(totalValesPendentes)}
                </CardTitle>
              </div>
              <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
                <Wallet className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-3 pt-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span className="text-slate-600 font-medium">
                  {valesPendentes.length} {valesPendentes.length === 1 ? 'pendente' : 'pendentes'}
                </span>
                <Link
                  to="/vales"
                  className="text-[#0F4C81] hover:underline font-semibold flex items-center gap-0.5"
                >
                  Ver vales
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </CardContent>
          </Card>

          {/* Card 5: Comissões a Pagar / Pendentes */}
          <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
            <div className="absolute top-0 left-0 right-0 h-1 bg-[#7C3AED]" />
            <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
              <div className="space-y-0.5">
                <p className="text-[11px] font-bold text-[#7C3AED] uppercase tracking-wider">
                  Comissões a Pagar
                </p>
                <CardTitle className="text-xl sm:text-2xl font-black text-[#7C3AED] tracking-tight">
                  {formatarMoeda(totalComissoesPendentes)}
                </CardTitle>
              </div>
              <div className="h-10 w-10 rounded-xl bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center shrink-0">
                <Percent className="h-5 w-5" />
              </div>
            </CardHeader>
            <CardContent className="px-4 pb-3 pt-0">
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                <span className="text-slate-600 font-medium">
                  {comissoesPendentes.length}{' '}
                  {comissoesPendentes.length === 1 ? 'a quitar' : 'a quitar'}
                </span>
                <Link
                  to="/comissoes"
                  className="text-[#7C3AED] hover:underline font-semibold flex items-center gap-0.5"
                >
                  Ver comissões
                  <ChevronRight className="h-3 w-3" />
                </Link>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 2. ALERTAS DE VENCIMENTO EM DESTAQUE (URGÊNCIA COM CORES) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Alertas de Vencimento
              </h3>
              <p className="text-xs text-slate-500">
                Contas a receber e a pagar que requerem atenção prioritária por data de vencimento
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-red-500" /> Vencida
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-500" /> Vence hoje
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Até 7 dias
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Alertas: Contas a Receber (Vencidas ou Próximas) */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                <div>
                  <CardTitle className="text-sm font-bold text-slate-800">
                    Contas a Receber — Atenção Prioritária
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Cobranças pendentes ordenadas por vencimento
                  </CardDescription>
                </div>
              </div>
              <Link to="/contas-receber">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#0F4C81] hover:bg-[#0F4C81]/5 h-7"
                >
                  Ver todas
                  <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {alertasReceber.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2">
                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  <p>Nenhuma conta a receber pendente no momento. Cobranças em dia!</p>
                </div>
              ) : (
                alertasReceber.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      'p-3.5 transition-colors flex items-center justify-between gap-3',
                      item.urgencia.corClass,
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-slate-800 truncate">
                          {item.descricao}
                        </span>
                        <Badge
                          className={cn(
                            'text-[10px] px-2 py-0.2 rounded',
                            item.urgencia.badgeClass,
                          )}
                        >
                          {item.urgencia.textoBadge}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                        <span>Vencimento: {formatarData(item.data_vencimento)}</span>
                        <span>&bull;</span>
                        <span
                          className="font-medium inline-block px-1.5 py-0.2 rounded"
                          style={{
                            backgroundColor: `${SETORES[item.setor]?.cor}15`,
                            color: SETORES[item.setor]?.cor || '#0F4C81',
                          }}
                        >
                          {SETORES[item.setor]?.nome || item.setor}
                        </span>
                        {item.origem && <span className="text-slate-400">({item.origem})</span>}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-sm text-emerald-600 block">
                        {formatarMoeda(item.valor)}
                      </span>
                      <Link to="/contas-receber">
                        <span className="text-[10px] text-[#0F4C81] hover:underline font-semibold cursor-pointer">
                          Receber
                        </span>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Alertas: Contas a Pagar (Vencidas ou Próximas) */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div className="flex items-center gap-2">
                <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                <div>
                  <CardTitle className="text-sm font-bold text-slate-800">
                    Contas a Pagar — Atenção Prioritária
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Compromissos pendentes ordenados por vencimento
                  </CardDescription>
                </div>
              </div>
              <Link to="/contas-pagar">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#0F4C81] hover:bg-[#0F4C81]/5 h-7"
                >
                  Ver todas
                  <ArrowRight className="h-3 w-3 ml-1" />
                </Button>
              </Link>
            </CardHeader>
            <CardContent className="p-0 divide-y divide-slate-100">
              {alertasPagar.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 flex flex-col items-center justify-center gap-2">
                  <CheckCircle2 className="h-6 w-6 text-emerald-500" />
                  <p>Nenhuma conta a pagar pendente no momento. Obrigações em dia!</p>
                </div>
              ) : (
                alertasPagar.map((item) => (
                  <div
                    key={item.id}
                    className={cn(
                      'p-3.5 transition-colors flex items-center justify-between gap-3',
                      item.urgencia.corClass,
                    )}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-semibold text-xs text-slate-800 truncate">
                          {item.descricao}
                        </span>
                        <Badge
                          className={cn(
                            'text-[10px] px-2 py-0.2 rounded',
                            item.urgencia.badgeClass,
                          )}
                        >
                          {item.urgencia.textoBadge}
                        </Badge>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                        <span>Vencimento: {formatarData(item.data_vencimento)}</span>
                        <span>&bull;</span>
                        <span
                          className="font-medium inline-block px-1.5 py-0.2 rounded"
                          style={{
                            backgroundColor: `${SETORES[item.setor]?.cor}15`,
                            color: SETORES[item.setor]?.cor || '#0F4C81',
                          }}
                        >
                          {SETORES[item.setor]?.nome || item.setor}
                        </span>
                        {item.expand?.fornecedor?.nome && (
                          <span className="text-slate-400">({item.expand.fornecedor.nome})</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-sm text-rose-600 block">
                        {formatarMoeda(item.valor)}
                      </span>
                      <Link to="/contas-pagar">
                        <span className="text-[10px] text-rose-600 hover:underline font-semibold cursor-pointer">
                          Pagar
                        </span>
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 3. FLUXO DE CAIXA: ENTRADAS E SAÍDAS RECENTES */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Banknote className="h-4 w-4 text-[#00A3A1]" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Fluxo de Caixa — Entradas & Saídas Recentes
              </h3>
              <p className="text-xs text-slate-500">
                Movimentações efetivadas recentemente no caixa e contas bancárias da Infolegis
              </p>
            </div>
          </div>
          <Link to="/contas">
            <Button
              variant="outline"
              size="sm"
              className="text-xs text-[#0F4C81] border-[#0F4C81]/20 hover:bg-[#0F4C81]/5 h-8"
            >
              Ver Caixa Completo
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Entradas Recentes (Recebidas) */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                  <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                  Últimas Entradas Realizadas
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Recebimentos baixados no caixa
                </CardDescription>
              </div>
              <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                +{formatarMoeda(entradasRecentes.reduce((s, i) => s + Number(i.valor || 0), 0))}
              </span>
            </CardHeader>
            <CardContent className="p-0">
              {entradasRecentes.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Nenhuma entrada confirmada recente.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {entradasRecentes.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-slate-800 truncate">{item.descricao}</p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                          <span>{formatarData(item.data_recebimento || item.data_vencimento)}</span>
                          <span>&bull;</span>
                          <span
                            className="font-medium"
                            style={{ color: SETORES[item.setor]?.cor || '#0F4C81' }}
                          >
                            {SETORES[item.setor]?.nome || item.setor}
                          </span>
                          {item.tipo_pagamento && (
                            <span className="text-slate-400 uppercase text-[10px]">
                              ({item.tipo_pagamento})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-extrabold text-emerald-600 block">
                          +{formatarMoeda(item.valor)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 font-medium">
                          <CheckCircle2 className="h-3 w-3" /> Recebido
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Saídas Recentes (Pagas) */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white">
            <CardHeader className="pb-3 border-b border-slate-100 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-rose-700 flex items-center gap-1.5">
                  <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                  Últimas Saídas Pagas
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Despesas quitadas no caixa
                </CardDescription>
              </div>
              <span className="text-xs font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                -{formatarMoeda(saidasRecentes.reduce((s, i) => s + Number(i.valor || 0), 0))}
              </span>
            </CardHeader>
            <CardContent className="p-0">
              {saidasRecentes.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  Nenhuma saída paga recente.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {saidasRecentes.map((item) => (
                    <div
                      key={item.id}
                      className="p-3.5 hover:bg-slate-50/70 transition-colors flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <p className="font-semibold text-slate-800 truncate">{item.descricao}</p>
                        <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                          <span>{formatarData(item.data_pagamento || item.data_vencimento)}</span>
                          <span>&bull;</span>
                          <span
                            className="font-medium"
                            style={{ color: SETORES[item.setor]?.cor || '#0F4C81' }}
                          >
                            {SETORES[item.setor]?.nome || item.setor}
                          </span>
                          {item.expand?.fornecedor?.nome && (
                            <span className="text-slate-400 truncate max-w-[120px]">
                              ({item.expand.fornecedor.nome})
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="font-extrabold text-rose-600 block">
                          -{formatarMoeda(item.valor)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                          <CheckCircle2 className="h-3 w-3 text-slate-400" /> Quitado
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* 4. RESUMO POR SETOR (Contábil, Marketing, Cursos e Treinamentos, Certificado Digital) */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900">
                Desempenho por Setor da Empresa
              </h3>
              <p className="text-xs text-slate-500">
                Receitas, despesas e resultado de cada área de negócio da Infolegis em{' '}
                {currentOption.label}
              </p>
            </div>
          </div>
          <Link to="/painel">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-[#0F4C81] hover:bg-[#0F4C81]/5"
            >
              Ver Subdivisões no Painel
              <ChevronRight className="h-3.5 w-3.5 ml-1" />
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {setoresResumo.map((setor) => {
            const ehSuperavit = setor.resultado >= 0
            return (
              <Card
                key={setor.key}
                className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 bg-white flex flex-col justify-between"
              >
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div
                        className="h-9 w-9 rounded-lg flex items-center justify-center"
                        style={{ backgroundColor: `${setor.info.cor}15` }}
                      >
                        {renderIconSetor(setor.key)}
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-800">
                          {setor.info.nome}
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-400">
                          {setor.qtdReceitas} {setor.qtdReceitas === 1 ? 'receita' : 'receitas'}{' '}
                          &bull; {setor.qtdDespesas}{' '}
                          {setor.qtdDespesas === 1 ? 'despesa' : 'despesas'}
                        </CardDescription>
                      </div>
                    </div>
                  </div>

                  {/* Resultado do Setor em destaque */}
                  <div className="mt-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-medium">Resultado Líquido</span>
                      <span
                        className={cn(
                          'text-[10px] font-bold px-1.5 py-0.2 rounded',
                          ehSuperavit
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-rose-100 text-rose-800',
                        )}
                      >
                        {ehSuperavit ? 'Lucro' : 'Prejuízo'}
                      </span>
                    </div>
                    <p
                      className={cn(
                        'text-lg font-black mt-0.5 tracking-tight',
                        ehSuperavit ? 'text-emerald-700' : 'text-rose-700',
                      )}
                    >
                      {formatarMoeda(setor.resultado)}
                    </p>
                  </div>
                </CardHeader>

                <CardContent className="pt-3 pb-4 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    {/* Linha Receitas */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                        Receitas
                      </span>
                      <span className="font-bold text-emerald-600">
                        {formatarMoeda(setor.receitas)}
                      </span>
                    </div>

                    {/* Linha Despesas */}
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <span className="h-2 w-2 rounded-full bg-rose-500" />
                        Despesas
                      </span>
                      <span className="font-bold text-rose-600">
                        {formatarMoeda(setor.despesas)}
                      </span>
                    </div>

                    {/* Barra de Proporção Receita vs Despesa */}
                    <div className="pt-1">
                      <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden flex">
                        <div
                          className="bg-emerald-500 h-full"
                          style={{
                            width: `${
                              setor.receitas + setor.despesas > 0
                                ? Math.min(
                                    100,
                                    (setor.receitas / (setor.receitas + setor.despesas)) * 100,
                                  )
                                : 50
                            }%`,
                          }}
                        />
                        <div
                          className="bg-rose-500 h-full"
                          style={{
                            width: `${
                              setor.receitas + setor.despesas > 0
                                ? Math.min(
                                    100,
                                    (setor.despesas / (setor.receitas + setor.despesas)) * 100,
                                  )
                                : 50
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Margem Operacional</span>
                    <span
                      className={cn(
                        'font-bold',
                        setor.margem >= 0 ? 'text-emerald-700' : 'text-rose-700',
                      )}
                    >
                      {setor.receitas > 0 ? `${setor.margem.toFixed(1)}%` : '0%'}
                    </span>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      </section>

      {/* 5. AÇÕES RÁPIDAS & LINKS DO SISTEMA */}
      <div className="bg-gradient-to-r from-[#0F4C81] to-[#1F3864] p-5 sm:p-6 rounded-xl text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="space-y-1 text-center md:text-left">
          <h4 className="text-base sm:text-lg font-bold flex items-center justify-center md:justify-start gap-2">
            <Receipt className="h-5 w-5 text-[#00A3A1]" />
            Acesso Rápido aos Módulos Financeiros
          </h4>
          <p className="text-xs sm:text-sm text-slate-200">
            Navegue pelos módulos para lançar novas receitas, contas a pagar, comissões ou gerar
            recibos.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link to="/contas-receber">
            <Button
              size="sm"
              className="bg-white text-[#0F4C81] hover:bg-slate-100 text-xs font-bold"
            >
              + Nova Receita
            </Button>
          </Link>
          <Link to="/contas-pagar">
            <Button
              size="sm"
              variant="outline"
              className="bg-transparent border-white text-white hover:bg-white/10 text-xs font-medium"
            >
              + Nova Despesa
            </Button>
          </Link>
          <Link to="/painel">
            <Button
              size="sm"
              variant="outline"
              className="bg-transparent border-white/50 text-white hover:bg-white/10 text-xs font-medium"
            >
              Painel Financeiro Geral
            </Button>
          </Link>
        </div>
      </div>
    </div>
  )
}
