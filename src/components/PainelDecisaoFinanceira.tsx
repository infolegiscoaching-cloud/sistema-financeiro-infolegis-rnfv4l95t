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
  // Renderizador de variação com setas e badges translúcidos dark premium
  const renderVariacao = (
    percent: number,
    direcao: 'up' | 'down' | 'equal',
    invertido = false, // Para despesas, subir pode ser negativo
  ) => {
    if (direcao === 'equal' || percent === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-800/60 border border-slate-700/50 px-2 py-0.5 rounded-md tabular-nums">
          <Minus className="h-3 w-3 text-slate-400" />
          0% vs. anterior
        </span>
      )
    }

    const subiu = direcao === 'up'
    const ehBom = invertido ? !subiu : subiu

    return (
      <span
        className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums ${
          ehBom
            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
            : 'bg-rose-500/10 text-rose-400 border border-rose-500/30'
        }`}
      >
        {subiu ? (
          <ArrowUpRight className="h-3.5 w-3.5 text-current" />
        ) : (
          <ArrowDownRight className="h-3.5 w-3.5 text-current" />
        )}
        {subiu ? '+' : '-'}
        {percent}% vs. {metricas.mesAnterior.label}
      </span>
    )
  }

  return (
    <div className="space-y-6">
      {/* Cabeçalho da Área 1 com Badge de Referência */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#222736] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-[#D4AF37] ring-4 ring-[#D4AF37]/20 animate-pulse" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-100 tracking-tight">
              Área 1 &bull; Painel de Decisão Financeira
            </h3>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Métricas estratégicas para liquidez, inadimplência e projeção de entradas a curto prazo.
          </p>
        </div>
        <Badge
          variant="outline"
          className="self-start sm:self-auto bg-[#0B0C11] border-[#222736] text-[#D4AF37] text-xs px-2.5 py-1"
        >
          <CalendarDays className="h-3.5 w-3.5 mr-1.5 text-[#D4AF37]" />
          Referência: {periodoLabel}
        </Badge>
      </div>

      {/* 1. TOP CARDS DE DECISÃO FINANCEIRA: Total a Receber, Total a Pagar, Inadimplência Geral */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Total a Receber Pendente Geral */}
        <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-1.5">
                Total a Receber Pendente
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-500 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs bg-[#151821] border-[#222736] text-slate-200">
                    Soma de todas as contas a receber com status &quot;pendente&quot; no sistema
                    (coleção contas_receber).
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-slate-100 mt-1 tracking-tight tabular-nums">
                {formatarMoeda(metricas.totalReceberPendente)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-400 flex items-center justify-center border border-emerald-500/20">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2.5 mt-2">
              <span className="font-medium text-slate-400">
                {metricas.qtdReceberPendente}{' '}
                {metricas.qtdReceberPendente === 1 ? 'título pendente' : 'títulos pendentes'}
              </span>
              <span className="text-[11px] text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                Receita em Aberto
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Total a Pagar Pendente Geral */}
        <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-rose-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-rose-400 uppercase tracking-wider flex items-center gap-1.5">
                Total a Pagar Pendente
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-500 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs bg-[#151821] border-[#222736] text-slate-200">
                    Soma de todas as contas a pagar com status &quot;pendente&quot; registradas
                    (coleção contas_pagar).
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-slate-100 mt-1 tracking-tight tabular-nums">
                {formatarMoeda(metricas.totalPagarPendente)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-lg bg-rose-500/10 text-rose-400 flex items-center justify-center border border-rose-500/20">
              <ArrowDownCircle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2.5 mt-2">
              <span className="font-medium text-slate-400">
                {metricas.qtdPagarPendente}{' '}
                {metricas.qtdPagarPendente === 1 ? 'obrigação pendente' : 'obrigações pendentes'}
              </span>
              <span className="text-[11px] text-rose-400 font-semibold bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/20">
                Obrigações Ativas
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Inadimplência (Valor em Atraso + Devedores em Atraso) */}
        <Card className="border-[#222736] shadow-sm hover:border-[#353C50] transition-all bg-[#151821] relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500" />
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4">
            <div>
              <p className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                Inadimplência Geral
                <Tooltip>
                  <TooltipTrigger asChild>
                    <HelpCircle className="h-3.5 w-3.5 text-slate-500 cursor-pointer" />
                  </TooltipTrigger>
                  <TooltipContent className="text-xs max-w-xs bg-[#151821] border-[#222736] text-slate-200">
                    Valor total em atraso e devedores cadastrados em atraso.
                  </TooltipContent>
                </Tooltip>
              </p>
              <CardTitle className="text-2xl sm:text-3xl font-black text-rose-400 mt-1 tracking-tight tabular-nums">
                {formatarMoeda(metricas.valorTotalAtraso)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-lg bg-amber-500/10 text-amber-400 flex items-center justify-center border border-amber-500/20">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-center justify-between text-xs text-slate-400 border-t border-[#222736] pt-2.5 mt-2">
              <span className="flex items-center gap-1.5 font-medium text-slate-300">
                <Users2 className="h-3.5 w-3.5 text-amber-400" />
                <strong className="text-amber-400">{metricas.qtdDevedoresAtraso}</strong> devedores
                em atraso
              </span>
              <span className="text-[11px] text-amber-400 font-semibold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                {metricas.qtdTitulosAtraso} títulos vencidos
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 2. CONTAS A VENCER: Projeção de entradas nos próximos 7, 15 e 30 dias */}
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardHeader className="pb-3 pt-4 px-5 border-b border-[#222736]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] flex items-center justify-center border border-[#D4AF37]/20">
                <Clock className="h-4 w-4" />
              </div>
              <div>
                <CardTitle className="text-sm sm:text-base font-bold text-slate-100">
                  Contas a Vencer — Projeção de Entradas
                </CardTitle>
                <CardDescription className="text-xs text-slate-400">
                  Previsão de caixa nos próximos períodos com base nos títulos a receber pendentes
                </CardDescription>
              </div>
            </div>
            <Badge
              variant="outline"
              className="text-[11px] bg-[#0B0C11] text-[#D4AF37] border-[#222736] font-semibold"
            >
              Fluxo a Curto Prazo
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Próximos 7 Dias */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarDays className="h-4 w-4" />
                  Próximos 7 Dias
                </span>
                <Badge className="bg-amber-500/15 text-amber-400 border-amber-500/30 text-[10px] font-bold">
                  {metricas.qtdVencer7Dias} {metricas.qtdVencer7Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-amber-400 mt-2 tracking-tight tabular-nums">
                {formatarMoeda(metricas.aVencer7Dias)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Entradas imediatas com vencimento na primeira semana
              </p>
            </div>

            {/* Próximos 15 Dias */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarCheck2 className="h-4 w-4 text-[#D4AF37]" />
                  Próximos 15 Dias
                </span>
                <Badge className="bg-[#151821] text-[#D4AF37] border-[#222736] text-[10px] font-bold">
                  {metricas.qtdVencer15Dias} {metricas.qtdVencer15Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-slate-100 mt-2 tracking-tight tabular-nums">
                {formatarMoeda(metricas.aVencer15Dias)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Previsão de entradas na primeira quinzena
              </p>
            </div>

            {/* Próximos 30 Dias */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] transition-shadow">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F3E5AB] uppercase tracking-wider flex items-center gap-1.5">
                  <CalendarRange className="h-4 w-4 text-[#D4AF37]" />
                  Próximos 30 Dias
                </span>
                <Badge className="bg-[#151821] text-emerald-400 border-[#222736] text-[10px] font-bold">
                  {metricas.qtdVencer30Dias} {metricas.qtdVencer30Dias === 1 ? 'título' : 'títulos'}
                </Badge>
              </div>
              <p className="text-2xl font-black text-slate-100 mt-2 tracking-tight tabular-nums">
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
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardHeader className="pb-3 pt-4 px-5 border-b border-[#222736]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <CardTitle className="text-sm sm:text-base font-bold text-slate-100 flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#D4AF37]" />
                Comparativo Mensal: {metricas.mesAtual.label} vs. {metricas.mesAnterior.label}
              </CardTitle>
              <CardDescription className="text-xs text-slate-400">
                Análise de variação percentual dos principais fluxos financeiros entre o mês
                corrente e o mês anterior
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="bg-[#0B0C11] text-[#D4AF37] border-[#222736] text-[11px] font-semibold"
              >
                {metricas.mesAtual.chave} vs. {metricas.mesAnterior.chave}
              </Badge>
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Indicador 1: Contas Pagas no Mês (Despesas quitadas) */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col justify-between hover:border-[#353C50] transition-colors">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Contas Pagas no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-teal-500/10 text-[#00A3A1] border border-teal-500/20 flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-slate-100 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(metricas.mesAtual.totalPago)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {metricas.mesAtual.qtdPago}{' '}
                  {metricas.mesAtual.qtdPago === 1 ? 'despesa paga' : 'despesas pagas'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#222736] flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-200 tabular-nums font-mono">
                    {formatarMoeda(metricas.mesAnterior.totalPago)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.pagoPercent,
                    metricas.variacoes.pagoDirecao,
                    true,
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 2: Total Recebido no Mês (Receitas quitadas) */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col justify-between hover:border-[#353C50] transition-colors">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Total Recebido no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-emerald-400 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(metricas.mesAtual.totalRecebido)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {metricas.mesAtual.qtdRecebido}{' '}
                  {metricas.mesAtual.qtdRecebido === 1 ? 'receita quitada' : 'receitas quitadas'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#222736] flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-200 tabular-nums font-mono">
                    {formatarMoeda(metricas.mesAnterior.totalRecebido)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.recebidoPercent,
                    metricas.variacoes.recebidoDirecao,
                    false,
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 3: Contas a Pagar no Mês */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col justify-between hover:border-[#353C50] transition-colors">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    A Pagar no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center">
                    <ArrowDownCircle className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-rose-400 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(metricas.mesAtual.totalAPagar)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {metricas.mesAtual.qtdAPagar}{' '}
                  {metricas.mesAtual.qtdAPagar === 1 ? 'conta pendente' : 'contas pendentes'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#222736] flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-200 tabular-nums font-mono">
                    {formatarMoeda(metricas.mesAnterior.totalAPagar)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Variação:</span>
                  {renderVariacao(
                    metricas.variacoes.aPagarPercent,
                    metricas.variacoes.aPagarDirecao,
                    true, // Aumentar despesas é negativo
                  )}
                </div>
              </div>
            </div>

            {/* Indicador 4: Contas a Receber no Mês */}
            <div className="p-4 rounded-xl border border-[#222736] bg-[#0B0C11] flex flex-col justify-between hover:border-[#353C50] transition-colors">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    A Receber no Mês
                  </span>
                  <div className="h-7 w-7 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center justify-center">
                    <ArrowUpCircle className="h-4 w-4" />
                  </div>
                </div>

                <p className="text-xl sm:text-2xl font-black text-sky-400 tracking-tight tabular-nums font-mono">
                  {formatarMoeda(metricas.mesAtual.totalAReceber)}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {metricas.mesAtual.qtdAReceber}{' '}
                  {metricas.mesAtual.qtdAReceber === 1 ? 'receita pendente' : 'receitas pendentes'}
                </p>
              </div>

              <div className="mt-4 pt-3 border-t border-[#222736] flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <span>Mês anterior:</span>
                  <span className="font-semibold text-slate-200 tabular-nums font-mono">
                    {formatarMoeda(metricas.mesAnterior.totalAReceber)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-400">Variação:</span>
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
