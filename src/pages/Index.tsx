import { useEffect, useState, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  BarChart3,
  TrendingDown,
  Calculator,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  ChevronRight,
  Loader2,
  CalendarDays,
  TrendingUp,
  Compass,
  Award,
  RefreshCw,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useAuth } from '@/contexts/AuthContext'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import {
  metricasDashboardService,
  type MetricasPainelDecisao,
  type MetricasOperadorItem,
} from '@/services/metricasDashboard'
import { PainelDecisaoFinanceira } from '@/components/PainelDecisaoFinanceira'
import { IndicadorGestaoOperador } from '@/components/IndicadorGestaoOperador'
import type { ContaPagar, ContaReceber, Setor } from '@/types/financeiro'
import { SETORES, formatarMoeda, formatarData } from '@/types/financeiro'
import pb from '@/lib/pocketbase/client'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { calcularUrgenciaConta } from '@/utils/datasFinanceiras'

export default function Index() {
  const { selectedMonth, currentOption } = useMonthFilter()
  const { isAdmin } = useAuth()
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [metricasDecisao, setMetricasDecisao] = useState<MetricasPainelDecisao | null>(null)
  const [operadorLogado, setOperadorLogado] = useState<MetricasOperadorItem | null>(null)
  const [todosOperadores, setTodosOperadores] = useState<MetricasOperadorItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingGestao, setLoadingGestao] = useState(false)
  const [recarregando, setRecarregando] = useState(false)
  const [abaAtiva, setAbaAtiva] = useState<string>('decisao')

  // Carrega os dados principais do painel (contas do mês + decisão financeira)
  // Sem carregar audit_log pesado de imediato!
  const carregarDados = useCallback(
    async (isSilent = false) => {
      try {
        if (isSilent) {
          setRecarregando(true)
        } else {
          setLoading(true)
        }

        const [pagar, receber, metricas] = await Promise.all([
          contasPagarService.listarPorMes(selectedMonth),
          contasReceberService.listarPorMes(selectedMonth),
          metricasDashboardService.calcularPainelDecisao(selectedMonth),
        ])

        setContasPagar(pagar)
        setContasReceber(receber)
        setMetricasDecisao(metricas)
      } catch (err) {
        console.error('Erro ao carregar dados do painel:', err)
      } finally {
        setLoading(false)
        setRecarregando(false)
      }
    },
    [selectedMonth],
  )

  // Carregamento LAZY dos indicadores de gestão por operador apenas quando a aba "gestao" é acionada
  const carregarGestaoSeNecessario = useCallback(async () => {
    if (todosOperadores.length > 0 && !recarregando) return
    try {
      setLoadingGestao(true)
      const gestao = await metricasDashboardService.calcularIndicadoresGestao(selectedMonth)
      setOperadorLogado(gestao.operadorLogado)
      setTodosOperadores(gestao.operadores)
    } catch (err) {
      console.error('Erro ao carregar indicadores de gestão:', err)
    } finally {
      setLoadingGestao(false)
    }
  }, [selectedMonth, todosOperadores.length, recarregando])

  // Limpar cache de operadores ao mudar mês selecionado
  useEffect(() => {
    setTodosOperadores([])
    setOperadorLogado(null)
  }, [selectedMonth])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Se o usuário alternar para a aba 'gestao', dispara a busca lazy
  useEffect(() => {
    if (abaAtiva === 'gestao') {
      carregarGestaoSeNecessario()
    }
  }, [abaAtiva, carregarGestaoSeNecessario])

  // Realtime seletivo com debounce:
  // Em vez de redisparar as 4 chamadas pesadas de uma vez, atualiza apenas as listas do mês corrente
  // e as métricas do painel em segundo plano (silent), sem congelar a tela nem remontar componentes
  const atualizarRealtimeSilencioso = useCallback(async () => {
    try {
      const [pagar, receber, metricas] = await Promise.all([
        contasPagarService.listarPorMes(selectedMonth),
        contasReceberService.listarPorMes(selectedMonth),
        metricasDashboardService.calcularPainelDecisao(selectedMonth),
      ])
      setContasPagar(pagar)
      setContasReceber(receber)
      setMetricasDecisao(metricas)

      // Se a aba de gestão estiver aberta pelo usuário, recarrega também
      if (abaAtiva === 'gestao') {
        const gestao = await metricasDashboardService.calcularIndicadoresGestao(selectedMonth)
        setOperadorLogado(gestao.operadorLogado)
        setTodosOperadores(gestao.operadores)
      }
    } catch (err) {
      console.warn('Erro ao sincronizar realtime em segundo plano:', err)
    }
  }, [selectedMonth, abaAtiva])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | null = null
    const scheduleRefresh = () => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        atualizarRealtimeSilencioso()
      }, 1500)
    }

    const unsubPagar = pb.collection('contas_pagar').subscribe('*', scheduleRefresh)
    const unsubReceber = pb.collection('contas_receber').subscribe('*', scheduleRefresh)

    return () => {
      if (timer) clearTimeout(timer)
      unsubPagar.then((fn) => fn()).catch(() => {})
      unsubReceber.then((fn) => fn()).catch(() => {})
    }
  }, [atualizarRealtimeSilencioso])

  // Filtrar contas pelo mês selecionado (selectedMonth no formato "YYYY-MM")
  // Excluir lançamentos automáticos de vales/adiantamentos para não distorcer receitas/despesas operacionais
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

  // Cálculos de totais do mês
  const totalReceberMes = useMemo(() => {
    return contasReceberDoMes.reduce((sum, item) => sum + Number(item.valor || 0), 0)
  }, [contasReceberDoMes])

  const totalPagarMes = useMemo(() => {
    return contasPagarDoMes.reduce((sum, item) => sum + Number(item.valor || 0), 0)
  }, [contasPagarDoMes])

  // Saldo do Caixa (Entradas - Saídas)
  const saldoCaixa = useMemo(() => {
    return totalReceberMes - totalPagarMes
  }, [totalReceberMes, totalPagarMes])

  // Agrupamento de Receitas por Setor e Subdivisões
  const receitasAgrupadas = useMemo(() => {
    const setoresData: Record<
      Setor,
      {
        total: number
        subdivisoes: Record<string, number>
      }
    > = {
      contabil: {
        total: 0,
        subdivisoes: {
          Honorários: 0,
          Consultoria: 0,
          'Serviços Contábeis': 0,
        },
      },
      marketing: {
        total: 0,
        subdivisoes: {
          'Serviços de Marketing': 0,
        },
      },
      cursos_treinamentos: {
        total: 0,
        subdivisoes: {
          'Curso de Inglês': 0,
          'Curso de Informática': 0,
          'Empreendedorismo e Negócios': 0,
          'Assistente Administrativo': 0,
          Treinamentos: 0,
          Palestras: 0,
        },
      },
      certificado_digital: {
        total: 0,
        subdivisoes: {
          'Certificado Digital': 0,
        },
      },
    }

    contasReceberDoMes.forEach((item) => {
      const setorKey = item.setor
      if (setoresData[setorKey]) {
        setoresData[setorKey].total += Number(item.valor || 0)
        // Usar item.curso quando for setor cursos_treinamentos, ou fallback para origem
        const sub =
          setorKey === 'cursos_treinamentos' && item.curso ? item.curso : item.origem || 'Outros'

        if (setoresData[setorKey].subdivisoes[sub] !== undefined) {
          setoresData[setorKey].subdivisoes[sub] += Number(item.valor || 0)
        } else {
          setoresData[setorKey].subdivisoes[sub] = Number(item.valor || 0)
        }
      }
    })

    return setoresData
  }, [contasReceberDoMes])

  // Agrupamento de Despesas por Setor
  const despesasAgrupadas = useMemo(() => {
    const setoresDespesas: Record<Setor, number> = {
      contabil: 0,
      marketing: 0,
      cursos_treinamentos: 0,
      certificado_digital: 0,
    }

    contasPagarDoMes.forEach((item) => {
      const setorKey = item.setor
      if (setoresDespesas[setorKey] !== undefined) {
        setoresDespesas[setorKey] += Number(item.valor || 0)
      }
    })

    const maxDespesa = Math.max(...Object.values(setoresDespesas), 1)

    return {
      valores: setoresDespesas,
      maxDespesa,
    }
  }, [contasPagarDoMes])

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in pb-12">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-7 w-64" />
            <Skeleton className="h-4 w-80" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-36" />
            <Skeleton className="h-8 w-24" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="border-[#E5E9F0] bg-white p-5 space-y-3">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-8 w-36" />
              <Skeleton className="h-3 w-full" />
            </Card>
          ))}
        </div>

        <div className="space-y-4">
          <Skeleton className="h-5 w-48" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="border-[#E5E9F0] bg-white p-4 space-y-3">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-6 w-32" />
                <Skeleton className="h-3 w-full" />
              </Card>
            ))}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-8 animate-fade-in pb-12">
      {/* Banner e Seletor de Abas Principais do Dashboard */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-800 tracking-tight">
              Painel Financeiro & Decisão Estratégica
            </h2>
            <Badge
              variant="outline"
              className="bg-[#00A3A1]/10 text-[#00A3A1] border-[#00A3A1]/30 font-semibold px-2 py-0.5 text-[11px]"
            >
              Infolegis
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Painel de decisão financeira com análise preditiva, fluxo de caixa e gestão de
            desempenho por operador.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-semibold px-3 py-1.5 text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 mr-1.5 text-[#0F4C81]" />
            Mês Ativo: {currentOption.label}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => carregarDados(true)}
            disabled={recarregando}
            className="h-8 text-xs text-slate-600 border-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${recarregando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Navegação por Abas: Decisão Financeira (Área 1), Desempenho por Operador (Área 2) e Visão Setorial */}
      <Tabs value={abaAtiva} onValueChange={setAbaAtiva} className="w-full">
        <TabsList className="bg-white border border-[#E5E9F0] p-1 h-auto flex flex-wrap gap-1 rounded-xl shadow-2xs">
          <TabsTrigger
            value="decisao"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all"
          >
            <Compass className="h-4 w-4" />
            <span>Painel de Decisão Financeira</span>
            <Badge className="bg-[#00A3A1] text-white text-[10px] px-1.5 py-0 h-4 ml-1">
              Área 1
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="gestao"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all"
          >
            <Award className="h-4 w-4" />
            <span>Indicador por Operador</span>
            <Badge className="bg-blue-600 text-white text-[10px] px-1.5 py-0 h-4 ml-1">
              Área 2
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="setorial"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all"
          >
            <BarChart3 className="h-4 w-4" />
            <span>Visão Setorial & Caixa</span>
          </TabsTrigger>
        </TabsList>

        {/* CONTEÚDO DA ABA 1: Painel de Decisão Financeira */}
        <TabsContent value="decisao" className="mt-6 space-y-6 focus-visible:outline-none">
          {metricasDecisao && (
            <PainelDecisaoFinanceira
              metricas={metricasDecisao}
              periodoLabel={currentOption.label}
            />
          )}
        </TabsContent>

        {/* CONTEÚDO DA ABA 2: Indicador de Gestão por Operador */}
        <TabsContent value="gestao" className="mt-6 space-y-6 focus-visible:outline-none">
          {loadingGestao ? (
            <Card className="border-[#E5E9F0] bg-white p-12 text-center shadow-xs">
              <div className="flex flex-col items-center justify-center space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#0F4C81]" />
                <p className="text-sm font-semibold text-slate-700">
                  Calculando indicadores de gestão por operador...
                </p>
                <p className="text-xs text-slate-400 max-w-md">
                  Processando histórico de cobranças, acordos e baixas do período.
                </p>
              </div>
            </Card>
          ) : (
            <IndicadorGestaoOperador
              operadorLogado={operadorLogado}
              operadores={todosOperadores}
              isAdmin={isAdmin}
              periodoLabel={currentOption.label}
            />
          )}
        </TabsContent>

        {/* CONTEÚDO DA ABA 3: Visão Setorial & Caixa Consolidada */}
        <TabsContent value="setorial" className="mt-6 space-y-8 focus-visible:outline-none">
          {/* 1. TOP CARDS DE RESUMO (3 CARDS) */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {/* Card 1: Saldo Atual do Caixa */}
            <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
              <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-[#0F4C81] to-[#00A3A1]" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                    Saldo Atual do Caixa
                  </p>
                  <CardTitle className="text-2xl sm:text-3xl font-extrabold text-[#0F4C81] mt-1 tracking-tight">
                    {formatarMoeda(saldoCaixa)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shadow-xs">
                  <Wallet className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 mt-2">
                  <span className="flex items-center gap-1 font-medium">
                    <TrendingUp className="h-3.5 w-3.5 text-[#00A3A1]" />
                    Entradas (-) Saídas
                  </span>
                  <span className="text-slate-400 font-normal">Mês de {currentOption.label}</span>
                </div>
              </CardContent>
            </Card>

            {/* Card 2: Contas a Pagar do Mês */}
            <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
              <div className="absolute top-0 left-0 right-0 h-1 bg-[#DC2626]" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
                    Contas a Pagar do Mês
                  </p>
                  <CardTitle className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-1 tracking-tight">
                    {formatarMoeda(totalPagarMes)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shadow-xs">
                  <ArrowDownCircle className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 mt-2">
                  <span className="text-slate-600 font-medium">
                    {contasPagarDoMes.length}{' '}
                    {contasPagarDoMes.length === 1 ? 'conta listada' : 'contas listadas'}
                  </span>
                  <span className="text-slate-400 font-normal">
                    Vencimento em {currentOption.label}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Card 3: Contas a Receber do Mês */}
            <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-0.5 relative overflow-hidden bg-white">
              <div className="absolute top-0 left-0 right-0 h-1 bg-[#16A34A]" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
                    Contas a Receber do Mês
                  </p>
                  <CardTitle className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1 tracking-tight">
                    {formatarMoeda(totalReceberMes)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-xs">
                  <ArrowUpCircle className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100 mt-2">
                  <span className="text-slate-600 font-medium">
                    {contasReceberDoMes.length}{' '}
                    {contasReceberDoMes.length === 1 ? 'receita listada' : 'receitas listadas'}
                  </span>
                  <span className="text-slate-400 font-normal">
                    Previsão para {currentOption.label}
                  </span>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* 2. RECEITAS POR SETOR DA EMPRESA */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                  <BarChart3 className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-800">
                    Receitas por Setor da Empresa
                  </h3>
                  <p className="text-xs text-slate-500">
                    Valores discriminados por setor e subdivisões de cursos e serviços
                  </p>
                </div>
              </div>
              <Link to="/contas-receber">
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-xs text-[#0F4C81] hover:text-[#0F4C81] hover:bg-[#0F4C81]/5 font-semibold"
                >
                  Ver todas receitas
                  <ChevronRight className="h-3.5 w-3.5 ml-1" />
                </Button>
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              {/* Setor 1: Contábil */}
              <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                        <Calculator className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-800">
                          Setor Contábil
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-400">
                          Honorários e consultoria
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-xs text-slate-400 font-medium">Total do mês</span>
                    <p className="text-xl font-extrabold text-[#0F4C81]">
                      {formatarMoeda(receitasAgrupadas.contabil.total)}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 flex-1 space-y-2.5">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Subdivisões de Origem
                  </p>
                  {SETORES.contabil.subdivisoes.map((sub) => {
                    const val = receitasAgrupadas.contabil.subdivisoes[sub] || 0
                    return (
                      <div
                        key={sub}
                        className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md bg-slate-50/70 border border-slate-100/70"
                      >
                        <span className="text-slate-600 font-medium">{sub}</span>
                        <span className="font-bold text-slate-800">{formatarMoeda(val)}</span>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>

              {/* Setor 2: Marketing */}
              <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center">
                        <Megaphone className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-800">
                          Setor Marketing
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-400">
                          Serviços de comunicação
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-xs text-slate-400 font-medium">Total do mês</span>
                    <p className="text-xl font-extrabold text-[#7C3AED]">
                      {formatarMoeda(receitasAgrupadas.marketing.total)}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 flex-1 space-y-2.5">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Subdivisões de Origem
                  </p>
                  {SETORES.marketing.subdivisoes.map((sub) => {
                    const val = receitasAgrupadas.marketing.subdivisoes[sub] || 0
                    return (
                      <div
                        key={sub}
                        className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md bg-slate-50/70 border border-slate-100/70"
                      >
                        <span className="text-slate-600 font-medium">{sub}</span>
                        <span className="font-bold text-slate-800">{formatarMoeda(val)}</span>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>

              {/* Setor 3: Cursos e Treinamentos */}
              <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center">
                        <GraduationCap className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-800">
                          Cursos & Treinamentos
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-400">
                          Capacitações corporativas
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-xs text-slate-400 font-medium">Total do mês</span>
                    <p className="text-xl font-extrabold text-[#EA580C]">
                      {formatarMoeda(receitasAgrupadas.cursos_treinamentos.total)}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 flex-1 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Subdivisões de Origem
                  </p>
                  {SETORES.cursos_treinamentos.subdivisoes.map((sub) => {
                    const val = receitasAgrupadas.cursos_treinamentos.subdivisoes[sub] || 0
                    return (
                      <div
                        key={sub}
                        className="flex items-center justify-between text-xs py-1 px-2 rounded-md bg-slate-50/70 border border-slate-100/70"
                      >
                        <span className="text-slate-600 font-medium truncate max-w-[150px]">
                          {sub}
                        </span>
                        <span className="font-bold text-slate-800">{formatarMoeda(val)}</span>
                      </div>
                    )
                  })}
                </CardContent>
              </Card>

              {/* Setor 4: Certificado Digital */}
              <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 hover:-translate-y-1 flex flex-col justify-between bg-white">
                <CardHeader className="pb-3 border-b border-slate-100">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 rounded-lg bg-[#059669]/10 text-[#059669] flex items-center justify-center">
                        <ShieldCheck className="h-4 w-4" />
                      </div>
                      <div>
                        <CardTitle className="text-sm font-bold text-slate-800">
                          Certificado Digital
                        </CardTitle>
                        <CardDescription className="text-[11px] text-slate-400">
                          Prestação de serviço própria
                        </CardDescription>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3">
                    <span className="text-xs text-slate-400 font-medium">Total do mês</span>
                    <p className="text-xl font-extrabold text-[#059669]">
                      {formatarMoeda(receitasAgrupadas.certificado_digital.total)}
                    </p>
                  </div>
                </CardHeader>
                <CardContent className="pt-4 flex-1 space-y-3">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                    Origem do Item
                  </p>
                  <div className="p-3 bg-emerald-50/60 border border-emerald-100 rounded-lg">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-emerald-800 font-semibold">Certificado Digital</span>
                      <span className="font-bold text-emerald-700">
                        {formatarMoeda(receitasAgrupadas.certificado_digital.total)}
                      </span>
                    </div>
                    <p className="text-[11px] text-emerald-600/80 mt-1">
                      Item com prestação própria independente de subdivisões.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* 3. DESPESAS POR SETOR */}
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                <TrendingDown className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-800">
                  Despesas por Setor
                </h3>
                <p className="text-xs text-slate-500">
                  Total gasto e proporção de despesas de cada setor da Infolegis no mês
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {(
                ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'] as Setor[]
              ).map((setorKey) => {
                const info = SETORES[setorKey]
                const gasto = despesasAgrupadas.valores[setorKey] || 0
                const percentual = Math.round((gasto / despesasAgrupadas.maxDespesa) * 100)

                return (
                  <Card key={setorKey} className="border-[#E5E9F0] shadow-xs bg-white">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-slate-700">{info.nome}</span>
                        <Badge
                          variant="outline"
                          className="text-[11px] border-slate-200 text-slate-500 font-medium"
                        >
                          {percentual}% do pico
                        </Badge>
                      </div>
                      <div>
                        <span className="text-2xl font-bold text-slate-900">
                          {formatarMoeda(gasto)}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">Gasto acumulado no mês</p>
                      </div>
                      <div className="space-y-1">
                        <Progress value={percentual} className="h-2 bg-slate-100" />
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          </section>

          {/* 4. LISTAS DO MÊS: CONTAS A PAGAR E CONTAS A RECEBER */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Contas a Pagar do Mês */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowDownCircle className="h-4 w-4 text-rose-600" />
                    <CardTitle className="text-base font-bold text-slate-800">
                      Contas a Pagar do Mês
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500 mt-0.5">
                    Total a pagar no mês:{' '}
                    <strong className="text-rose-600 font-semibold">
                      {formatarMoeda(totalPagarMes)}
                    </strong>
                  </CardDescription>
                </div>
                <Link to="/contas-pagar">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 text-[#0F4C81] border-[#0F4C81]/20 hover:bg-[#0F4C81]/5"
                  >
                    Gerenciar
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {contasPagarDoMes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Nenhuma conta a pagar encontrada para {currentOption.label}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-100">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Data</th>
                          <th className="py-2.5 px-4 text-left">Descrição</th>
                          <th className="py-2.5 px-4 text-left">Fornecedor</th>
                          <th className="py-2.5 px-4 text-left">Status</th>
                          <th className="py-2.5 px-4 text-left">Setor</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {contasPagarDoMes.map((conta) => {
                          const urg = calcularUrgenciaConta(conta.data_vencimento)
                          const estaPaga = conta.status === 'pago'
                          return (
                            <tr key={conta.id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-500 font-medium">
                                {formatarData(conta.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-4 text-slate-800 font-medium">
                                {conta.descricao}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-600">
                                {conta.expand?.fornecedor?.nome ? (
                                  <span
                                    className="truncate max-w-[130px] block"
                                    title={conta.expand.fornecedor.nome}
                                  >
                                    {conta.expand.fornecedor.nome}
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic text-[10px]">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                {estaPaga ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-semibold">
                                    Pago
                                  </Badge>
                                ) : (
                                  <Badge
                                    className={cn('text-[10px] font-semibold', urg.badgeClass)}
                                  >
                                    {urg.textoBadge}
                                  </Badge>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <span
                                  className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold"
                                  style={{
                                    backgroundColor: `${SETORES[conta.setor]?.cor}15`,
                                    color: SETORES[conta.setor]?.cor || '#0F4C81',
                                  }}
                                >
                                  {SETORES[conta.setor]?.nome || conta.setor}
                                </span>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-rose-600 whitespace-nowrap">
                                {formatarMoeda(conta.valor)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Contas a Receber do Mês */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                    <CardTitle className="text-base font-bold text-slate-800">
                      Contas a Receber do Mês
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-500 mt-0.5">
                    Total a receber no mês:{' '}
                    <strong className="text-emerald-600 font-semibold">
                      {formatarMoeda(totalReceberMes)}
                    </strong>
                  </CardDescription>
                </div>
                <Link to="/contas-receber">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 text-[#0F4C81] border-[#0F4C81]/20 hover:bg-[#0F4C81]/5"
                  >
                    Gerenciar
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {contasReceberDoMes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400">
                    Nenhuma conta a receber encontrada para {currentOption.label}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-100">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Data</th>
                          <th className="py-2.5 px-4 text-left">Descrição</th>
                          <th className="py-2.5 px-4 text-left">Status</th>
                          <th className="py-2.5 px-4 text-left">Setor / Origem</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {contasReceberDoMes.map((conta) => {
                          const urg = calcularUrgenciaConta(conta.data_vencimento)
                          const estaRecebido = conta.status === 'recebido'
                          return (
                            <tr key={conta.id} className="hover:bg-slate-50/60 transition-colors">
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-500 font-medium">
                                {formatarData(conta.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-4 text-slate-800 font-medium">
                                {conta.descricao}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                {estaRecebido ? (
                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-200 text-[10px] font-semibold">
                                    Recebido
                                  </Badge>
                                ) : (
                                  <Badge
                                    className={cn('text-[10px] font-semibold', urg.badgeClass)}
                                  >
                                    {urg.textoBadge}
                                  </Badge>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col">
                                  <span
                                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold w-fit"
                                    style={{
                                      backgroundColor: `${SETORES[conta.setor]?.cor}15`,
                                      color: SETORES[conta.setor]?.cor || '#0F4C81',
                                    }}
                                  >
                                    {SETORES[conta.setor]?.nome || conta.setor}
                                  </span>
                                  <span className="text-[10px] text-slate-500 font-medium mt-0.5">
                                    {conta.setor === 'cursos_treinamentos' && conta.curso
                                      ? `🎓 ${conta.curso}`
                                      : conta.origem}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-emerald-600 whitespace-nowrap">
                                {formatarMoeda(conta.valor)}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
