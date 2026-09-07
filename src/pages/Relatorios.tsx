import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  PieChart as PieChartIcon,
  BarChart as BarChartIcon,
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Loader2,
  CalendarDays,
  Percent,
} from 'lucide-react'
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import type { ContaPagar, ContaReceber, Setor } from '@/types/financeiro'
import { SETORES, formatarMoeda } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Relatorios() {
  const { currentOption, selectedMonth } = useMonthFilter()
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [loading, setLoading] = useState(true)

  const carregarDados = useCallback(async () => {
    try {
      const [pagar, receber] = await Promise.all([
        contasPagarService.listar(),
        contasReceberService.listar(),
      ])
      setContasPagar(pagar)
      setContasReceber(receber)
    } catch (err) {
      console.error('Erro ao carregar dados dos relatórios:', err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<ContaPagar>('contas_pagar', () => carregarDados())
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())

  // Filtragem pelo mês selecionado
  const contasPagarMes = useMemo(() => {
    return contasPagar.filter((c) => c.data_vencimento?.startsWith(selectedMonth))
  }, [contasPagar, selectedMonth])

  const contasReceberMes = useMemo(() => {
    return contasReceber.filter((c) => c.data_vencimento?.startsWith(selectedMonth))
  }, [contasReceber, selectedMonth])

  // Totais do mês
  const totalReceitas = useMemo(() => {
    return contasReceberMes.reduce((sum, r) => sum + Number(r.valor || 0), 0)
  }, [contasReceberMes])

  const totalDespesas = useMemo(() => {
    return contasPagarMes.reduce((sum, p) => sum + Number(p.valor || 0), 0)
  }, [contasPagarMes])

  const saldoMes = useMemo(() => {
    return totalReceitas - totalDespesas
  }, [totalReceitas, totalDespesas])

  // 1. Dados para Gráfico de Pizza: Distribuição de receitas por setor no mês
  const dadosPizza = useMemo(() => {
    const setoresKeys: Setor[] = [
      'contabil',
      'marketing',
      'cursos_treinamentos',
      'certificado_digital',
    ]

    return setoresKeys.map((key) => {
      const total = contasReceberMes
        .filter((r) => r.setor === key)
        .reduce((sum, r) => sum + Number(r.valor || 0), 0)

      const percent = totalReceitas > 0 ? (total / totalReceitas) * 100 : 0

      return {
        name: SETORES[key]?.nome || key,
        value: total,
        percent: percent.toFixed(1),
        color: SETORES[key]?.cor || '#0F4C81',
      }
    })
  }, [contasReceberMes, totalReceitas])

  // 2. Dados para Gráfico de Barras: Comparativo Receitas x Despesas por setor
  const dadosBarras = useMemo(() => {
    const setoresKeys: Setor[] = [
      'contabil',
      'marketing',
      'cursos_treinamentos',
      'certificado_digital',
    ]

    return setoresKeys.map((key) => {
      const receita = contasReceberMes
        .filter((r) => r.setor === key)
        .reduce((sum, r) => sum + Number(r.valor || 0), 0)

      const despesa = contasPagarMes
        .filter((p) => p.setor === key)
        .reduce((sum, p) => sum + Number(p.valor || 0), 0)

      return {
        setor: SETORES[key]?.nome || key,
        Receitas: receita,
        Despesas: despesa,
        saldo: receita - despesa,
      }
    })
  }, [contasReceberMes, contasPagarMes])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Gerando relatórios e indicadores...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <BarChartIcon className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Relatórios Financeiros</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Análise gráfica de distribuição de faturamento e comparativo orçamentário por setor
          </p>
        </div>
        <Badge
          variant="outline"
          className="bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-semibold px-3 py-1 text-xs w-fit"
        >
          <CalendarDays className="w-3.5 h-3.5 mr-1.5" />
          Mês Analisado: {currentOption.label}
        </Badge>
      </div>

      {/* Resumo Mensal - 3 Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Saldo Líquido Operacional
              </p>
              <CardTitle className="text-2xl font-bold text-[#0F4C81] mt-1">
                {formatarMoeda(saldoMes)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2 mt-1">
              {saldoMes >= 0
                ? 'Resultado superavitário no mês'
                : 'Atenção: déficit operacional no mês'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-xs font-semibold text-rose-600 uppercase tracking-wider">
                Total a Pagar (Despesas)
              </p>
              <CardTitle className="text-2xl font-bold text-rose-600 mt-1">
                {formatarMoeda(totalDespesas)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowDownCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2 mt-1">
              {contasPagarMes.length} compromissos financeiros
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wider">
                Total a Receber (Receitas)
              </p>
              <CardTitle className="text-2xl font-bold text-emerald-600 mt-1">
                {formatarMoeda(totalReceitas)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-slate-500 border-t border-slate-100 pt-2 mt-1">
              {contasReceberMes.length} faturamentos computados
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Gráficos em Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* GRÁFICO 1: Pizza - Distribuição de Receitas por Setor */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm">
          <CardHeader className="pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <PieChartIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-800">
                  Distribuição de Receitas por Setor
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Participação percentual no faturamento mensal da Infolegis
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={dadosPizza}
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={3}
                    dataKey="value"
                  >
                    {dadosPizza.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(
                      val: number | string | readonly (number | string)[] | undefined,
                    ) => {
                      const num = typeof val === 'number' ? val : Number(val || 0)
                      return [formatarMoeda(num), 'Receita']
                    }}
                  />
                  <Legend
                    verticalAlign="bottom"
                    iconType="circle"
                    formatter={(val) => (
                      <span className="text-xs text-slate-700 font-medium">{val}</span>
                    )}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Tabela de percentuais detalhada */}
            <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {dadosPizza.map((item) => (
                <div key={item.name} className="p-2 rounded-lg bg-slate-50 border border-slate-100">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="text-[11px] font-semibold text-slate-700 truncate">
                      {item.name}
                    </span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 mt-1">{item.percent}%</p>
                  <p className="text-[10px] text-slate-400">{formatarMoeda(item.value)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* GRÁFICO 2: Barras - Comparativo Receitas x Despesas por Setor */}
        <Card className="border-[#E5E9F0] bg-white shadow-sm">
          <CardHeader className="pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="h-7 w-7 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
                <BarChartIcon className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-base font-bold text-slate-800">
                  Receitas x Despesas por Setor
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Comparação direta de faturamento e custos por unidade de negócio
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dadosBarras} margin={{ top: 10, right: 10, left: 0, bottom: 25 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E5E9F0" />
                  <XAxis
                    dataKey="setor"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    interval={0}
                    angle={-15}
                    textAnchor="end"
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickFormatter={(val) =>
                      `R$${val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val}`
                    }
                  />
                  <Tooltip
                    formatter={(
                      val: number | string | readonly (number | string)[] | undefined,
                      name: string | undefined,
                    ) => {
                      const num = typeof val === 'number' ? val : Number(val || 0)
                      return [formatarMoeda(num), name || '']
                    }}
                  />
                  <Legend
                    verticalAlign="top"
                    align="right"
                    iconType="rect"
                    formatter={(val) => (
                      <span className="text-xs text-slate-700 font-medium">{val}</span>
                    )}
                  />
                  <Bar dataKey="Receitas" fill="#16A34A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Despesas" fill="#DC2626" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Balanço por setor */}
            <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-4 gap-2">
              {dadosBarras.map((item) => {
                const superavit = item.saldo >= 0
                return (
                  <div
                    key={item.setor}
                    className="p-2 rounded-lg bg-slate-50 border border-slate-100"
                  >
                    <span className="text-[11px] font-semibold text-slate-700 block truncate">
                      {item.setor}
                    </span>
                    <p
                      className={`text-xs font-bold mt-1 ${
                        superavit ? 'text-emerald-600' : 'text-rose-600'
                      }`}
                    >
                      {superavit ? '+' : ''}
                      {formatarMoeda(item.saldo)}
                    </p>
                    <p className="text-[10px] text-slate-400">Saldo da unidade</p>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
