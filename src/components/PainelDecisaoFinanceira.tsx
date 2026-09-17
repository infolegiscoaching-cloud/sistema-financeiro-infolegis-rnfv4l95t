import {
  TrendingUp,
  TrendingDown,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  ArrowUpCircle,
  ArrowDownCircle,
  AlertTriangle,
  Clock,
  CalendarDays,
  CalendarCheck2,
  CalendarRange,
  Users2,
  DollarSign,
  HelpCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { formatarMoeda } from '@/types/financeiro'
import type { MetricasPainelDecisao } from '@/services/metricasDashboard'

interface PainelDecisaoFinanceiraProps {
  metricas: MetricasPainelDecisao
  periodoLabel: string
}

export function PainelDecisaoFinanceira({ metricas, periodoLabel }: PainelDecisaoFinanceiraProps) {
  // Renderizador de variação com setas e badges
  const renderVariacao = (
    percent: number,
    direcao: 'up' | 'down' | 'equal',
    invertido = false, // Para despesas, subir pode ser negativo
  ) => {
    if (direcao === 'equal' || percent === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md">
          <Minus className="h-3 w-3" />
          0% vs. anterior
        </span>
      )
    }

    const subiu = direcao === 'up'
    const ehBom = invertido ? !subiu : subiu

    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md ${
          ehBom
            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
            : 'bg-rose-50 text-rose-700 border border-rose-200'
        }`}
      >
        {subiu ? (
          <ArrowUpRight className="h-3.5 w-3.5" />
        ) : (
          <ArrowDownRight className="h-3.5 w-3.5" />
        )}
        {subiu ? '+' : '-'}
        {percent}% vs. {metricas.mesAnterior.label}
      </span>
    )
  }

  return (
    <div className="space-y-6">
      {/* Título da seção */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#00A3A1] ring-4 ring-[#00A3A1]/20 animate-pulse" />
            <h3 className="text-base sm:text-lg font-extrabold text-[#1F3864] tracking-tight">
              Área 1 &bull; Painel de Decisão Financeira
            </h3>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Métricas estratégicas para liquidez, inadimplência e projeção de entradas a curto prazo.
          </p>
        </div>
        <Badge
          variant="outline"
          className="self-start sm:self-auto bg-slate-50 border-slate-200 text-slate-600 text-xs px-2.5 py-1"
        >
          <CalendarDays className="h-3.5 w-3.5 mr-1.5 text-[#0F4C81]" />
          Referência: {periodoLabel}
        </Badge>
      </div>

      {/* 1. TOP CARDS DE DECISÃO FINANCEIRA: Total a Receber, Total a Pagar, Inadimplência Geral */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Total a Receber Pendente Geral */}
        <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 bg-white relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#16A34A]" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider flex items-center gap-1.5">
                Total a Receber Pendente
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-400 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs">
                    Soma de todas as contas a receber com status &quot;pendente&quot; no sistema
                    (coleção contas_receber).
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-emerald-600 mt-1 tracking-tight">
                {formatarMoeda(metricas.totalReceberPendente)}
              </CardTitle>
            </div>
            <div className="h-11 w-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shadow-2xs">
              <ArrowUpCircle className="h-6 w-6" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 mt-2">
              <span className="font-medium text-slate-600">
                {metricas.qtdReceberPendente}{' '}
                {metricas.qtdReceberPendente === 1 ? 'título pendente' : 'títulos pendentes'}
              </span>
              <span className="text-[11px] text-emerald-700 font-semibold bg-emerald-50 px-2 py-0.5 rounded">
                Receita em Aberto
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Total a Pagar Pendente Geral */}
        <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 bg-white relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#DC2626]" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                Total a Pagar Pendente
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-400 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs">
                    Soma de todas as contas a pagar com status &quot;pendente&quot; registradas
                    (coleção contas_pagar).
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-rose-600 mt-1 tracking-tight">
                {formatarMoeda(metricas.totalPagarPendente)}
              </CardTitle>
            </div>
            <div className="h-11 w-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shadow-2xs">
              <ArrowDownCircle className="h-6 w-6" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 mt-2">
              <span className="font-medium text-slate-600">
                {metricas.qtdPagarPendente}{' '}
                {metricas.qtdPagarPendente === 1 ? 'obrigação pendente' : 'obrigações pendentes'}
              </span>
              <span className="text-[11px] text-rose-700 font-semibold bg-rose-50 px-2 py-0.5 rounded">
                Obrigações Ativas
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Inadimplência (Valor em Atraso + Devedores em Atraso) */}
        <Card className="border-[#E5E9F0] shadow-sm hover:shadow-md transition-all duration-200 bg-white relative overflow-hidden border-l-4 border-l-amber-500">
          <div className="absolute top-0 left-0 right-0 h-1 bg-amber-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                Inadimplência Geral
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-400 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs">
                    Valor total em atraso (contas a receber com vencimento passado e status
                    pendente) e devedores cadastrados em atraso.
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-amber-600 mt-1 tracking-tight">
                {formatarMoeda(metricas.valorTotalAtraso)}
              </CardTitle>
            </div>
            <div className="h-11 w-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shadow-2xs">
              <AlertTriangle className="h-6 w-6" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2.5 mt-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-700">
                <Users2 className="h-3.5 w-3.5 text-amber-600" />
                <strong className="text-amber-800">{metricas.qtdDevedoresAtraso}</strong> devedores
                em atraso
              </span>
              <span className="text-[11px] text-amber-800 font-semibold bg-amber-50 px-2 py-0.5 rounded">
                {metricas.qtdTitulosAtraso} títulos vencidos
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. CONTAS A VENCER: Projeção de entradas nos próximos 7, 15 e 30 dias */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardHeader className="pb-3 pt-4 px-5 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm sm:text-base font-bold text-slate-800">
                  Contas a Vencer — Projeção de Entradas
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Previsão de caixa nos próximos períodos com base nos títulos a receber pendentes
                </CardDescription>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] bg-teal-50/60 text-[#00A3A1] border-[#00A3A1]/30 font-semibold"
            >
              Fluxo a Curto Prazo
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Próximos 7 Dias */}
            <div className="p-4 rounded-xl border border-amber-200/70 bg-gradient-to-br from-amber-50/50 via-white to-amber-50/20 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4 text-amber-600" />
                  Próximos 7 Dias
                </span>
                <Badge className="bg-amber-100 text-amber-800 border-amber-300 text-[10px] font-bold">
                  {metricas.qtdVencer7Dias} {metricas.qtdVencer7Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-amber-700 mt-2 tracking-tight">
                {formatarMoeda(metricas.aVencer7Dias)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Entradas imediatas com vencimento na primeira semana
              </p>
            </div>

            {/* Próximos 15 Dias */}
            <div className="p-4 rounded-xl border border-[#00A3A1]/30 bg-gradient-to-br from-teal-50/40 via-white to-teal-50/10 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F4C81] uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarCheck2 className="h-4 w-4 text-[#00A3A1]" />
                  Próximos 15 Dias
                </span>
                <Badge className="bg-teal-50 text-[#00A3A1] border-[#00A3A1]/30 text-[10px] font-bold">
                  {metricas.qtdVencer15Dias} {metricas.qtdVencer15Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-[#0F4C81] mt-2 tracking-tight">
                {formatarMoeda(metricas.aVencer15Dias)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Previsão de entradas na primeira quinzena
              </p>
            </div>

            {/* Próximos 30 Dias */}
            <div className="p-4 rounded-xl border border-blue-200/70 bg-gradient-to-br from-blue-50/40 via-white to-blue-50/10 shadow-2xs hover:shadow-xs transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#1F3864] uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarRange className="h-4 w-4 text-[#0F4C81]" />
                  Próximos 30 Dias
                </span>
                <Badge className="bg-blue-50 text-[#0F4C81] border-blue-200 text-[10px] font-bold">
                  {metricas.qtdVencer30Dias} {metricas.qtdVencer30Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-[#1F3864] mt-2 tracking-tight">
                {formatarMoeda(metricas.aVencer30Dias)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Horizonte de faturamento mensal projetado
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* 3. COMPARATIVO: Mês Atual vs Mês Anterior (Contas Pagas no mês, a Pagar e a Receber) */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardHeader className="pb-3 pt-4 px-5 border-b border-slate-100">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm sm:text-base font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#0F4C81]" />
                Comparativo Mensal: {metricas.mesAtual.label} vs. {metricas.mesAnterior.label}
              </CardTitle>
              <CardDescription className="text-xs text-slate-500">
                Análise de variação percentual dos principais fluxos financeiros entre o mês
                corrente e o mês anterior
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge variant="outline" className="bg-slate-50 text-slate-600 text-[11px]">
                {metricas.mesAtual.chave} vs. {metricas.mesAnterior.chave}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Indicador 1: Contas Pagas no Mês (Despesas quitadas) */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    Contas Pagas no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-teal-100/70 text-[#00A3A1] flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-slate-800 tracking-tight">
                  {formatarMoeda(metricas.mesAtual.totalPago)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {metricas.mesAtual.qtdPago}{' '}
                  {metricas.mesAtual.qtdPago === 1 ? 'despesa paga' : 'despesas pagas'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-700">
                    {formatarMoeda(metricas.mesAnterior.totalPago)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.pagoPercent,
                    metricas.variacoes.pagoDirecao,
                    true,
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 2: Total Recebido no Mês (Receitas quitadas) */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    Total Recebido no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-emerald-100/70 text-emerald-700 flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-emerald-700 tracking-tight">
                  {formatarMoeda(metricas.mesAtual.totalRecebido)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {metricas.mesAtual.qtdRecebido}{' '}
                  {metricas.mesAtual.qtdRecebido === 1 ? 'receita quitada' : 'receitas quitadas'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-700">
                    {formatarMoeda(metricas.mesAnterior.totalRecebido)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.recebidoPercent,
                    metricas.variacoes.recebidoDirecao,
                    false,
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 3: Contas a Pagar no Mês */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    A Pagar no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-rose-100/70 text-rose-700 flex items-center justify-center">
                    <ArrowDownCircle className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-rose-600 tracking-tight">
                  {formatarMoeda(metricas.mesAtual.totalAPagar)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {metricas.mesAtual.qtdAPagar}{' '}
                  {metricas.mesAtual.qtdAPagar === 1 ? 'conta pendente' : 'contas pendentes'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-700">
                    {formatarMoeda(metricas.mesAnterior.totalAPagar)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.aPagarPercent,
                    metricas.variacoes.aPagarDirecao,
                    true, // Aumentar despesas é negativo
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 4: Contas a Receber no Mês */}
            <div className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    A Receber no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-blue-100/70 text-[#0F4C81] flex items-center justify-center">
                    <ArrowUpCircle className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-[#0F4C81] tracking-tight">
                  {formatarMoeda(metricas.mesAtual.totalAReceber)}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  {metricas.mesAtual.qtdAReceber}{' '}
                  {metricas.mesAtual.qtdAReceber === 1 ? 'receita pendente' : 'receitas pendentes'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-700">
                    {formatarMoeda(metricas.mesAnterior.totalAReceber)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.aReceberPercent,
                    metricas.variacoes.aReceberDirecao,
                    false,
                  )}
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
