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
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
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
import { StatusContaBadge } from '@/components/StatusContaBadge'

export default function Index() {
  const { selectedMonth, currentOption } = useMonthFilter()
  const { isAdmin } = useAuth()
  const { setores, setoresLista, obterNomeSetor, obterCorSetor } = useConfiguracoes()
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [metricasDecisao, setMetricasDecisao] = useState<MetricasPainelDecisao | null>(null)
  const [operadorLogado, setOperadorLogado] = useState<MetricasOperadorItem | null>(null)
  const [todosOperadores, setTodosOperadores] = useState<MetricasOperadorItem[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingGestao, setLoadingGestao] = useState(false)
  const [recarregando, setRecarregando] = useState(false)
  const [abaAtiva, setAbaAtiva] = useState<string>('decisao')

  // Carrega os dados principais do painel priorizando o Painel de Decisão para exibição imediata
  const carregarDados = useCallback(
    async (isSilent = false, forcarAtualizacao = false) => {
      try {
        if (isSilent) {
          setRecarregando(true)
        } else {
          setLoading(true)
        }

        // 1. Prioriza o cálculo do Painel de Decisão e contas do mês para os cards aparecerem já
        const metricasPromise = metricasDashboardService.calcularPainelDecisao(
          selectedMonth,
          forcarAtualizacao,
        )
        const pagarPromise = contasPagarService.listarPorMes(selectedMonth)
        const receberPromise = contasReceberService.listarPorMes(selectedMonth)

        const [metricas, pagar, receber] = await Promise.all([
          metricasPromise,
          pagarPromise,
          receberPromise,
        ])

        setMetricasDecisao(metricas)
        setContasPagar(pagar)
        setContasReceber(receber)
        setLoading(false)

        // 2. Pré-aquece indicadores de gestão em segundo plano sem travar o painel
        metricasDashboardService
          .calcularIndicadoresGestao(selectedMonth)
          .then((gestao) => {
            setOperadorLogado(gestao.operadorLogado)
            setTodosOperadores(gestao.operadores)
          })
          .catch((err) => {
            console.warn('Pré-carregamento em segundo plano dos operadores:', err)
          })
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
        metricasDashboardService.calcularPainelDecisao(selectedMonth, true),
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

  // Agregação otimizada em passada única para Contas a Receber e Contas a Pagar do Mês
  // Consolida simultaneamente:
  // 1. Filtragem de vales e por mês
  // 2. Totais (totalReceberMes, totalPagarMes, saldoCaixa)
  // 3. Agrupamento de receitas e despesas por setor e subdivisões
  const dadosConsolidadosMes = useMemo(() => {
    // 1. Contas a Pagar do mês + Total + Despesas por setor
    const contasPagarFiltradas: ContaPagar[] = []
    let totalPagar = 0
    const setoresDespesas: Record<string, number> = {}

    // Inicializa setores ativos para despesas
    for (let i = 0; i < setoresLista.length; i++) {
      setoresDespesas[setoresLista[i].id] = 0
    }

    for (let i = 0; i < contasPagar.length; i++) {
      const c = contasPagar[i]
      if (!c.data_vencimento || !c.data_vencimento.startsWith(selectedMonth)) continue
      if (
        c.origem_vale ||
        c.tipo_lancamento === 'vale_adiantamento' ||
        c.tipo_saida === 'vale' ||
        c.tipo_saida === 'adiantamento'
      ) {
        continue
      }

      contasPagarFiltradas.push(c)
      const val = Number(c.valor || 0)
      totalPagar += val

      const setorKey = c.setor || 'outros'
      setoresDespesas[setorKey] = (setoresDespesas[setorKey] || 0) + val
    }

    const maxDespesa = Math.max(...Object.values(setoresDespesas), 1)

    // 2. Contas a Receber do mês + Total + Receitas por setor e subdivisão
    const contasReceberFiltradas: ContaReceber[] = []
    let totalReceber = 0

    const setoresData: Record<
      string,
      {
        id: string
        nome: string
        cor: string
        corBg: string
        corBadge: string
        subdivisoesCadastradas: string[]
        total: number
        subdivisoes: Record<string, number>
      }
    > = {}

    for (let i = 0; i < setoresLista.length; i++) {
      const s = setoresLista[i]
      const subsIniciais: Record<string, number> = {}
      for (let j = 0; j < s.subdivisoes.length; j++) {
        subsIniciais[s.subdivisoes[j]] = 0
      }
      setoresData[s.id] = {
        id: s.id,
        nome: s.nome,
        cor: s.cor,
        corBg: s.corBg,
        corBadge: s.corBadge,
        subdivisoesCadastradas: [...s.subdivisoes],
        total: 0,
        subdivisoes: subsIniciais,
      }
    }

    for (let i = 0; i < contasReceber.length; i++) {
      const item = contasReceber[i]
      if (!item.data_vencimento || !item.data_vencimento.startsWith(selectedMonth)) continue
      if (item.origem_vale || item.tipo_lancamento === 'estorno_vale') continue

      contasReceberFiltradas.push(item)

      // Total a receber (saldo restante quando pendente, ou valor nominal)
      if ((item.status || 'pendente') === 'pendente') {
        const saldo =
          item.saldo_restante !== undefined && item.saldo_restante !== null
            ? Number(item.saldo_restante)
            : Number(item.valor || 0)
        totalReceber += saldo
      } else {
        totalReceber += Number(item.valor || 0)
      }

      // Agrupamento de receitas por setor e subdivisões
      const setorKey = item.setor || 'outros'
      if (!setoresData[setorKey]) {
        const corInfo = obterCorSetor(setorKey)
        setoresData[setorKey] = {
          id: setorKey,
          nome: obterNomeSetor(setorKey),
          cor: corInfo.cor,
          corBg: corInfo.corBg,
          corBadge: corInfo.corBadge,
          subdivisoesCadastradas: [],
          total: 0,
          subdivisoes: {},
        }
      }

      const valorNum = Number(item.valor || 0)
      setoresData[setorKey].total += valorNum

      const sub =
        setorKey === 'cursos_treinamentos' && item.curso ? item.curso : item.origem || 'Geral'

      if (setoresData[setorKey].subdivisoes[sub] !== undefined) {
        setoresData[setorKey].subdivisoes[sub] += valorNum
      } else {
        setoresData[setorKey].subdivisoes[sub] = valorNum
      }
    }

    return {
      contasPagarDoMes: contasPagarFiltradas,
      contasReceberDoMes: contasReceberFiltradas,
      totalPagarMes: totalPagar,
      totalReceberMes: totalReceber,
      saldoCaixa: totalReceber - totalPagar,
      receitasAgrupadas: setoresData,
      despesasAgrupadas: {
        valores: setoresDespesas,
        maxDespesa,
      },
    }
  }, [contasPagar, contasReceber, selectedMonth, setoresLista, obterCorSetor, obterNomeSetor])

  const {
    contasPagarDoMes,
    contasReceberDoMes,
    totalPagarMes,
    totalReceberMes,
    saldoCaixa,
    receitasAgrupadas,
    despesasAgrupadas,
  } = dadosConsolidadosMes

  if (loading) {
    return (
      <div className="space-y-8 animate-fade-in pb-12">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736] shadow-sm">
          <div className="space-y-2">
            <Skeleton className="h-4 w-32 bg-[#222736]" />
            <Skeleton className="h-7 w-64 bg-[#222736]" />
            <Skeleton className="h-4 w-80 bg-[#222736]" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-36 bg-[#222736]" />
            <Skeleton className="h-8 w-24 bg-[#222736]" />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((i) => (
            <Card key={i} className="border-[#222736] bg-[#151821] p-5 space-y-3">
              <Skeleton className="h-4 w-28 bg-[#222736]" />
              <Skeleton className="h-8 w-36 bg-[#222736]" />
              <Skeleton className="h-3 w-full bg-[#222736]" />
            </Card>
          ))}
        </div>

        <div className="space-y-4">
          <Skeleton className="h-5 w-48 bg-[#222736]" />
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <Card key={i} className="border-[#222736] bg-[#151821] p-4 space-y-3">
                <Skeleton className="h-4 w-24 bg-[#222736]" />
                <Skeleton className="h-6 w-32 bg-[#222736]" />
                <Skeleton className="h-3 w-full bg-[#222736]" />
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
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736] shadow-sm">
        <div>
          <div className="flex items-center gap-2.5">
            <h2 className="text-xl font-bold text-slate-100 tracking-tight">
              Painel Financeiro & Decisão Estratégica
            </h2>
            <Badge
              variant="outline"
              className="bg-[#D4AF37]/10 text-[#D4AF37] border-[#D4AF37]/30 font-semibold px-2 py-0.5 text-[11px]"
            >
              Infolegis
            </Badge>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Painel de decisão financeira com análise preditiva, fluxo de caixa e gestão de
            desempenho por operador.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className="bg-[#0B0C11] text-[#D4AF37] border-[#222736] font-semibold px-3 py-1.5 text-xs"
          >
            <CalendarDays className="w-3.5 h-3.5 mr-1.5 text-[#D4AF37]" />
            Mês Ativo: {currentOption.label}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            onClick={() => carregarDados(true, true)}
            disabled={recarregando}
            className="h-8 text-xs text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B]"
          >
            <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${recarregando ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
      </div>

      {/* Navegação por Abas: Decisão Financeira (Área 1), Desempenho por Operador (Área 2) e Visão Setorial */}
      <Tabs value={abaAtiva} onValueChange={setAbaAtiva} className="w-full">
        <TabsList className="bg-[#151821] border border-[#222736] p-1 h-auto flex flex-wrap gap-1 rounded-xl shadow-sm">
          <TabsTrigger
            value="decisao"
            className="data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37] text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all text-slate-400"
          >
            <Compass className="h-4 w-4" />
            <span>Painel de Decisão Financeira</span>
            <Badge className="bg-[#D4AF37] text-[#0B0C11] text-[10px] px-1.5 py-0 h-4 ml-1">
              Área 1
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="gestao"
            className="data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37] text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all text-slate-400"
          >
            <Award className="h-4 w-4" />
            <span>Indicador por Operador</span>
            <Badge className="bg-[#222736] text-slate-200 text-[10px] px-1.5 py-0 h-4 ml-1">
              Área 2
            </Badge>
          </TabsTrigger>

          <TabsTrigger
            value="setorial"
            className="data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37] text-xs py-2 px-3.5 font-semibold rounded-lg flex items-center gap-2 transition-all text-slate-400"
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
            <Card className="border-[#222736] bg-[#151821] p-12 text-center shadow-sm">
              <div className="flex flex-col items-center justify-center space-y-3">
                <Loader2 className="h-8 w-8 animate-spin text-[#D4AF37]" />
                <p className="text-sm font-semibold text-slate-200">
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
            <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all relative overflow-hidden bg-[#151821]">
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-[#D4AF37]" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    Saldo do Mês
                  </p>
                  <CardTitle
                    className={cn(
                      'text-2xl sm:text-3xl font-extrabold mt-1 tracking-tight tabular-nums',
                      saldoCaixa >= 0 ? 'text-emerald-400' : 'text-rose-400',
                    )}
                  >
                    {formatarMoeda(saldoCaixa)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center border border-[#D4AF37]/20">
                  <Wallet className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-[#222736] mt-2">
                  <span className="flex items-center gap-1 font-medium">
                    <TrendingUp className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Entradas (-) Saídas
                  </span>
                  <span className="text-slate-500 font-normal">Mês de {currentOption.label}</span>
                </div>
              </CardContent>
            </Card>

            {/* Card 2: Contas a Pagar do Mês */}
            <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all relative overflow-hidden bg-[#151821]">
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-rose-500" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-rose-400 uppercase tracking-wider">
                    Contas a Pagar do Mês
                  </p>
                  <CardTitle className="text-2xl sm:text-3xl font-extrabold text-rose-400 mt-1 tracking-tight tabular-nums">
                    {formatarMoeda(totalPagarMes)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20">
                  <ArrowDownCircle className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-[#222736] mt-2">
                  <span className="text-slate-300 font-medium">
                    {contasPagarDoMes.length}{' '}
                    {contasPagarDoMes.length === 1 ? 'conta listada' : 'contas listadas'}
                  </span>
                  <span className="text-slate-500 font-normal">
                    Vencimento em {currentOption.label}
                  </span>
                </div>
              </CardContent>
            </Card>

            {/* Card 3: Contas a Receber do Mês */}
            <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all relative overflow-hidden bg-[#151821]">
              <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500" />
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <div>
                  <p className="text-xs font-semibold text-emerald-400 uppercase tracking-wider">
                    Contas a Receber do Mês
                  </p>
                  <CardTitle className="text-2xl sm:text-3xl font-extrabold text-emerald-400 mt-1 tracking-tight tabular-nums">
                    {formatarMoeda(totalReceberMes)}
                  </CardTitle>
                </div>
                <div className="h-12 w-12 rounded-xl bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
                  <ArrowUpCircle className="h-6 w-6" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between text-xs text-slate-400 pt-2 border-t border-[#222736] mt-2">
                  <span className="text-slate-300 font-medium">
                    {contasReceberDoMes.length}{' '}
                    {contasReceberDoMes.length === 1 ? 'receita listada' : 'receitas listadas'}
                  </span>
                  <span className="text-slate-500 font-normal">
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
              {Object.values(receitasAgrupadas).map((setorData) => {
                const subChaves = Object.keys(setorData.subdivisoes)
                const corSetor = setorData.cor || '#D4AF37'

                return (
                  <Card
                    key={setorData.id}
                    className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all flex flex-col justify-between bg-[#151821] overflow-hidden"
                  >
                    <div className="h-0.5 w-full" style={{ backgroundColor: corSetor }} />
                    <CardHeader className="pb-3 border-b border-[#222736]">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div
                            className="h-8 w-8 rounded-lg flex items-center justify-center font-bold text-xs border border-[#222736]"
                            style={{
                              backgroundColor: 'rgba(21, 24, 33, 0.9)',
                              color: corSetor,
                            }}
                          >
                            {setorData.id === 'contabil' ? (
                              <Calculator className="h-4 w-4" />
                            ) : setorData.id === 'marketing' ? (
                              <Megaphone className="h-4 w-4" />
                            ) : setorData.id === 'cursos_treinamentos' ? (
                              <GraduationCap className="h-4 w-4" />
                            ) : setorData.id === 'certificado_digital' ? (
                              <ShieldCheck className="h-4 w-4" />
                            ) : (
                              <BarChart3 className="h-4 w-4" />
                            )}
                          </div>
                          <div>
                            <CardTitle className="text-sm font-bold text-slate-100">
                              {setorData.nome}
                            </CardTitle>
                            <CardDescription className="text-[11px] text-slate-400">
                              {subChaves.length} subdivisão(ões)
                            </CardDescription>
                          </div>
                        </div>
                      </div>
                      <div className="mt-3">
                        <span className="text-xs text-slate-400 font-medium">Total do mês</span>
                        <p
                          className="text-xl font-extrabold tabular-nums"
                          style={{ color: corSetor }}
                        >
                          {formatarMoeda(setorData.total)}
                        </p>
                      </div>
                    </CardHeader>
                    <CardContent className="pt-4 flex-1 space-y-2">
                      <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                        Subdivisões de Origem
                      </p>
                      {subChaves.length === 0 ? (
                        <div className="text-xs text-slate-500 italic py-2">
                          Sem movimentação no mês
                        </div>
                      ) : (
                        subChaves.slice(0, 6).map((sub) => {
                          const val = setorData.subdivisoes[sub] || 0
                          return (
                            <div
                              key={sub}
                              className="flex items-center justify-between text-xs py-1.5 px-2 rounded-md bg-[#0B0C11] border border-[#222736]"
                            >
                              <span className="text-slate-300 font-medium truncate max-w-[150px]">
                                {sub}
                              </span>
                              <span className="font-bold text-slate-100 tabular-nums">
                                {formatarMoeda(val)}
                              </span>
                            </div>
                          )
                        })
                      )}
                      {subChaves.length > 6 && (
                        <p className="text-[10px] text-slate-500 text-center">
                          +{subChaves.length - 6} outras subdivisões
                        </p>
                      )}
                    </CardContent>
                  </Card>
                )
              })}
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
              {setoresLista.map((info) => {
                const setorKey = info.id
                const gasto = despesasAgrupadas.valores[setorKey] || 0
                const percentual = Math.round((gasto / despesasAgrupadas.maxDespesa) * 100)

                return (
                  <Card key={setorKey} className="border-[#222736] shadow-sm bg-[#151821]">
                    <CardContent className="p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: info.cor || '#D4AF37' }}
                          />
                          <span className="text-xs font-semibold text-slate-200">{info.nome}</span>
                        </div>
                        <Badge
                          variant="outline"
                          className="text-[11px] border-[#222736] text-slate-400 font-medium"
                        >
                          {percentual}% do pico
                        </Badge>
                      </div>
                      <div>
                        <span className="text-2xl font-bold text-slate-100 tabular-nums">
                          {formatarMoeda(gasto)}
                        </span>
                        <p className="text-[11px] text-slate-400 mt-0.5">Gasto acumulado no mês</p>
                      </div>
                      <div className="space-y-1">
                        <Progress value={percentual} className="h-2 bg-[#0B0C11]" />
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
            <Card className="border-[#222736] shadow-sm bg-[#151821]">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-[#222736]">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowDownCircle className="h-4 w-4 text-rose-400" />
                    <CardTitle className="text-base font-bold text-slate-100">
                      Contas a Pagar do Mês
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-400 mt-0.5">
                    Total a pagar no mês:{' '}
                    <strong className="text-rose-400 font-semibold tabular-nums">
                      {formatarMoeda(totalPagarMes)}
                    </strong>
                  </CardDescription>
                </div>
                <Link to="/contas-pagar">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B]"
                  >
                    Gerenciar
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {contasPagarDoMes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nenhuma conta a pagar encontrada para {currentOption.label}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#11131B] text-slate-400 font-semibold border-b border-[#222736]">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Data</th>
                          <th className="py-2.5 px-4 text-left">Descrição</th>
                          <th className="py-2.5 px-4 text-left">Fornecedor</th>
                          <th className="py-2.5 px-4 text-left">Status</th>
                          <th className="py-2.5 px-4 text-left">Setor</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {contasPagarDoMes.map((conta) => {
                          return (
                            <tr key={conta.id} className="hover:bg-[#1B1F2B] transition-colors">
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-400 font-medium tabular-nums">
                                {formatarData(conta.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-4 text-slate-200 font-medium">
                                {conta.descricao}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-300">
                                {conta.expand?.fornecedor?.nome ? (
                                  <span
                                    className="truncate max-w-[130px] block"
                                    title={conta.expand.fornecedor.nome}
                                  >
                                    {conta.expand.fornecedor.nome}
                                  </span>
                                ) : (
                                  <span className="text-slate-500 italic text-[10px]">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <StatusContaBadge
                                  status={conta.status}
                                  dataVencimento={conta.data_vencimento}
                                  tipo="pagar"
                                />
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                {(() => {
                                  const corInfo = obterCorSetor(conta.setor)
                                  const nomeSetor = obterNomeSetor(conta.setor)
                                  return (
                                    <span
                                      className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold border border-[#222736]"
                                      style={{
                                        backgroundColor: 'rgba(21, 24, 33, 0.9)',
                                        color: corInfo.cor,
                                      }}
                                    >
                                      {nomeSetor}
                                    </span>
                                  )
                                })()}
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-rose-400 whitespace-nowrap tabular-nums">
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
            <Card className="border-[#222736] shadow-sm bg-[#151821]">
              <CardHeader className="flex flex-row items-center justify-between pb-3 border-b border-[#222736]">
                <div>
                  <div className="flex items-center gap-2">
                    <ArrowUpCircle className="h-4 w-4 text-emerald-400" />
                    <CardTitle className="text-base font-bold text-slate-100">
                      Contas a Receber do Mês
                    </CardTitle>
                  </div>
                  <CardDescription className="text-xs text-slate-400 mt-0.5">
                    Total a receber no mês:{' '}
                    <strong className="text-emerald-400 font-semibold tabular-nums">
                      {formatarMoeda(totalReceberMes)}
                    </strong>
                  </CardDescription>
                </div>
                <Link to="/contas-receber">
                  <Button
                    variant="outline"
                    size="sm"
                    className="text-xs h-7 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B]"
                  >
                    Gerenciar
                  </Button>
                </Link>
              </CardHeader>
              <CardContent className="p-0">
                {contasReceberDoMes.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500">
                    Nenhuma conta a receber encontrada para {currentOption.label}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#11131B] text-slate-400 font-semibold border-b border-[#222736]">
                        <tr>
                          <th className="py-2.5 px-4 text-left">Data</th>
                          <th className="py-2.5 px-4 text-left">Descrição</th>
                          <th className="py-2.5 px-4 text-left">Status</th>
                          <th className="py-2.5 px-4 text-left">Setor / Origem</th>
                          <th className="py-2.5 px-4 text-right">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {contasReceberDoMes.map((conta) => {
                          return (
                            <tr key={conta.id} className="hover:bg-[#1B1F2B] transition-colors">
                              <td className="py-2.5 px-4 whitespace-nowrap text-slate-400 font-medium tabular-nums">
                                {formatarData(conta.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-4 text-slate-200 font-medium">
                                {conta.descricao}
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <StatusContaBadge
                                  status={conta.status}
                                  dataVencimento={conta.data_vencimento}
                                  tipo="receber"
                                />
                              </td>
                              <td className="py-2.5 px-4 whitespace-nowrap">
                                <div className="flex flex-col">
                                  {(() => {
                                    const corInfo = obterCorSetor(conta.setor)
                                    const nomeSetor = obterNomeSetor(conta.setor)
                                    return (
                                      <span
                                        className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold w-fit border border-[#222736]"
                                        style={{
                                          backgroundColor: 'rgba(21, 24, 33, 0.9)',
                                          color: corInfo.cor,
                                        }}
                                      >
                                        {nomeSetor}
                                      </span>
                                    )
                                  })()}
                                  <span className="text-[10px] text-slate-400 font-medium mt-0.5">
                                    {conta.setor === 'cursos_treinamentos' && conta.curso
                                      ? `🎓 ${conta.curso}`
                                      : conta.origem}
                                  </span>
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-right font-bold text-emerald-400 whitespace-nowrap tabular-nums">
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
