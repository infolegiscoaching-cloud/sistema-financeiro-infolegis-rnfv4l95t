import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  CalendarClock,
  ArrowUpCircle,
  ArrowDownCircle,
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  AlertCircle,
  CheckCircle2,
  Calendar,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Wallet,
  Scale,
  ShieldCheck,
  Building2,
  Clock,
  Info,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { formatarMoeda, formatarData } from '@/types/financeiro'
import {
  ResultadoProjecaoFluxoCaixa,
  SemanaProjecao,
  ItemProjecaoTitulo,
} from '@/utils/projecaoFluxoCaixa'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { cn } from '@/lib/utils'

export interface ProjecaoFluxoCaixaProps {
  projecao: ResultadoProjecaoFluxoCaixa
  saldoAtualReal: number
  onAtualizar?: () => void
}

export function ProjecaoFluxoCaixa({
  projecao,
  saldoAtualReal,
  onAtualizar,
}: ProjecaoFluxoCaixaProps) {
  const { obterNomeSetor, obterCorSetor } = useConfiguracoes()

  // Semana selecionada para expansão de detalhes ou null
  const [semanaAberta, setSemanaAberta] = useState<number | null>(() => {
    // Abre por padrão a primeira semana negativa se houver, ou a semana 1
    return projecao.primeiraSemanaNegativa?.numeroSemana ?? 1
  })

  // Filtro de visualização dos títulos da semana expandida
  const [filtroTipoTitulo, setFiltroTipoTitulo] = useState<'todos' | 'receber' | 'pagar'>('todos')

  const toggleSemana = (num: number) => {
    setSemanaAberta((prev) => (prev === num ? null : num))
  }

  const semanaSelecionada = useMemo(() => {
    if (!semanaAberta) return null
    return projecao.semanas.find((s) => s.numeroSemana === semanaAberta) || null
  }, [projecao.semanas, semanaAberta])

  return (
    <section className="space-y-6">
      {/* CABEÇALHO DA SEÇÃO DE PROJEÇÃO DE FLUXO DE CAIXA */}
      <div className="bg-white rounded-xl border border-[#E5E9F0] p-5 shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0 mt-0.5">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[#0F4C81]/10 text-[#0F4C81] border border-[#0F4C81]/20">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  Exclusivo Administrador
                </span>
                {projecao.temSaldoNegativoNoPeriodo ? (
                  <Badge className="bg-rose-100 text-rose-800 border-rose-300 text-[11px] font-bold">
                    <AlertTriangle className="w-3 h-3 mr-1 text-rose-600" />
                    {projecao.totalSemanasNegativas}{' '}
                    {projecao.totalSemanasNegativas === 1
                      ? 'semana com saldo negativo'
                      : 'semanas com saldo negativo'}
                  </Badge>
                ) : (
                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[11px] font-bold">
                    <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                    Caixa Projetado Positivo
                  </Badge>
                )}
              </div>
              <h3 className="text-lg font-black text-[#1F3864] tracking-tight mt-1">
                Projeção de Fluxo de Caixa (30 e 60 Dias)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Evolução prevista do caixa a partir do saldo atual, contas a receber (entradas) e
                contas a pagar (saídas) com títulos pendentes não quitados.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-start md:self-center">
            <div className="bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 text-right">
              <span className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider block">
                Saldo Atual Base
              </span>
              <span
                className={cn(
                  'text-sm font-black',
                  saldoAtualReal >= 0 ? 'text-emerald-700' : 'text-rose-700',
                )}
              >
                {formatarMoeda(saldoAtualReal)}
              </span>
            </div>
          </div>
        </div>

        {/* ALERTA PREVENTIVO QUANDO HOUVER SALDO NEGATIVO PROJETADO */}
        {projecao.temSaldoNegativoNoPeriodo && projecao.primeiraSemanaNegativa && (
          <div className="mt-4 p-3.5 rounded-xl bg-rose-50 border-l-4 border-l-rose-500 border border-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 mt-0.5">
                <AlertCircle className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-bold text-rose-900">
                  Atenção ao Caixa: Saldo negativo previsto a partir da{' '}
                  <span className="underline font-black">
                    {projecao.primeiraSemanaNegativa.rotulo}
                  </span>
                </p>
                <p className="text-[11px] text-rose-700 mt-0.5">
                  O saldo acumulado atinge{' '}
                  <strong className="font-black">
                    {formatarMoeda(projecao.primeiraSemanaNegativa.saldoAcumuladoProjetado)}
                  </strong>{' '}
                  ao fim deste período. O menor saldo projetado será de{' '}
                  <strong className="font-black text-rose-900">
                    {formatarMoeda(projecao.menorSaldoProjetado.valor)}
                  </strong>{' '}
                  ({projecao.menorSaldoProjetado.rotuloSemana}).
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
              <Link to="/devedores">
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs bg-white text-rose-700 border-rose-300 hover:bg-rose-100 font-semibold"
                >
                  Cobranças & Ações
                </Button>
              </Link>
            </div>
          </div>
        )}

        {/* 1. OS DOIS CARDS DE RESUMO: 30 DIAS E 60 DIAS */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-5">
          {/* BLOCO 1: PROJEÇÃO 30 DIAS */}
          <Card
            className={cn(
              'border shadow-xs relative overflow-hidden bg-white transition-all',
              projecao.projecao30Dias.saldoNegativo ? 'border-rose-300' : 'border-[#E5E9F0]',
            )}
          >
            <div
              className={cn(
                'absolute top-0 left-0 right-0 h-1.5',
                projecao.projecao30Dias.saldoNegativo ? 'bg-rose-500' : 'bg-[#0F4C81]',
              )}
            />
            <CardHeader className="pb-3 pt-4 px-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#0F4C81] flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Horizonte Próximo
                  </span>
                  <CardTitle className="text-xl font-black text-[#1F3864] mt-0.5">
                    Projeção para os Próximos 30 Dias
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Títulos pendentes com vencimento nos próximos 30 dias corridos
                  </CardDescription>
                </div>
                <Badge
                  className={cn(
                    'text-xs font-bold px-2.5 py-1',
                    projecao.projecao30Dias.saldoNegativo
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300',
                  )}
                >
                  {projecao.projecao30Dias.saldoNegativo ? 'Caixa Negativo' : 'Caixa Positivo'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="px-5 pb-5 pt-0 space-y-4">
              {/* Linhas de Entradas e Saídas */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
                  <div className="flex items-center justify-between text-[11px] text-emerald-800 font-semibold mb-1">
                    <span className="flex items-center gap-1">
                      <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
                      Entradas Previstas
                    </span>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100/80 px-1.5 py-0.2 rounded">
                      {projecao.projecao30Dias.qtdReceber} títulos
                    </span>
                  </div>
                  <p className="text-lg font-black text-emerald-700">
                    +{formatarMoeda(projecao.projecao30Dias.entradasPrevistas)}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-200/80">
                  <div className="flex items-center justify-between text-[11px] text-rose-800 font-semibold mb-1">
                    <span className="flex items-center gap-1">
                      <ArrowDownCircle className="h-3.5 w-3.5 text-rose-600" />
                      Saídas Previstas
                    </span>
                    <span className="text-[10px] text-rose-700 font-bold bg-rose-100/80 px-1.5 py-0.2 rounded">
                      {projecao.projecao30Dias.qtdPagar} contas
                    </span>
                  </div>
                  <p className="text-lg font-black text-rose-700">
                    -{formatarMoeda(projecao.projecao30Dias.saidasPrevistas)}
                  </p>
                </div>
              </div>

              {/* Saldo Projetado ao Final dos 30 Dias */}
              <div
                className={cn(
                  'p-4 rounded-xl border flex items-center justify-between',
                  projecao.projecao30Dias.saldoNegativo
                    ? 'bg-rose-50/80 border-rose-300 text-rose-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800',
                )}
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Saldo Projetado ao Final de 30 Dias
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span
                      className={cn(
                        'text-2xl font-black tracking-tight',
                        projecao.projecao30Dias.saldoNegativo ? 'text-rose-700' : 'text-[#0F4C81]',
                      )}
                    >
                      {formatarMoeda(projecao.projecao30Dias.saldoProjetadoFinal)}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      (Saldo atual + entradas &minus; saídas)
                    </span>
                  </div>
                </div>

                <div
                  className={cn(
                    'h-11 w-11 rounded-xl flex items-center justify-center shrink-0 shadow-2xs',
                    projecao.projecao30Dias.saldoNegativo
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-[#0F4C81]/10 text-[#0F4C81]',
                  )}
                >
                  {projecao.projecao30Dias.saldoNegativo ? (
                    <TrendingDown className="h-6 w-6" />
                  ) : (
                    <TrendingUp className="h-6 w-6" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>
                  Fluxo líquido do período:{' '}
                  <strong
                    className={cn(
                      'font-bold',
                      projecao.projecao30Dias.fluxoLiquidoPrevisto >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700',
                    )}
                  >
                    {projecao.projecao30Dias.fluxoLiquidoPrevisto >= 0 ? '+' : ''}
                    {formatarMoeda(projecao.projecao30Dias.fluxoLiquidoPrevisto)}
                  </strong>
                </span>
                <span className="text-[11px] text-slate-400">
                  {projecao.projecao30Dias.qtdTotal} movimentações
                </span>
              </div>
            </CardContent>
          </Card>

          {/* BLOCO 2: PROJEÇÃO 60 DIAS */}
          <Card
            className={cn(
              'border shadow-xs relative overflow-hidden bg-white transition-all',
              projecao.projecao60Dias.saldoNegativo ? 'border-rose-300' : 'border-[#E5E9F0]',
            )}
          >
            <div
              className={cn(
                'absolute top-0 left-0 right-0 h-1.5',
                projecao.projecao60Dias.saldoNegativo ? 'bg-rose-500' : 'bg-[#00A3A1]',
              )}
            />
            <CardHeader className="pb-3 pt-4 px-5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#00A3A1] flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#00A3A1]" />
                    Médio Prazo
                  </span>
                  <CardTitle className="text-xl font-black text-[#1F3864] mt-0.5">
                    Projeção para os Próximos 60 Dias
                  </CardTitle>
                  <CardDescription className="text-xs text-slate-500">
                    Visão estratégica do caixa cobrindo os próximos 60 dias corridos
                  </CardDescription>
                </div>
                <Badge
                  className={cn(
                    'text-xs font-bold px-2.5 py-1',
                    projecao.projecao60Dias.saldoNegativo
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-300',
                  )}
                >
                  {projecao.projecao60Dias.saldoNegativo ? 'Caixa Negativo' : 'Caixa Positivo'}
                </Badge>
              </div>
            </CardHeader>

            <CardContent className="px-5 pb-5 pt-0 space-y-4">
              {/* Linhas de Entradas e Saídas */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200/80">
                  <div className="flex items-center justify-between text-[11px] text-emerald-800 font-semibold mb-1">
                    <span className="flex items-center gap-1">
                      <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-600" />
                      Entradas Previstas
                    </span>
                    <span className="text-[10px] text-emerald-700 font-bold bg-emerald-100/80 px-1.5 py-0.2 rounded">
                      {projecao.projecao60Dias.qtdReceber} títulos
                    </span>
                  </div>
                  <p className="text-lg font-black text-emerald-700">
                    +{formatarMoeda(projecao.projecao60Dias.entradasPrevistas)}
                  </p>
                </div>

                <div className="p-3 rounded-lg bg-rose-50/70 border border-rose-200/80">
                  <div className="flex items-center justify-between text-[11px] text-rose-800 font-semibold mb-1">
                    <span className="flex items-center gap-1">
                      <ArrowDownCircle className="h-3.5 w-3.5 text-rose-600" />
                      Saídas Previstas
                    </span>
                    <span className="text-[10px] text-rose-700 font-bold bg-rose-100/80 px-1.5 py-0.2 rounded">
                      {projecao.projecao60Dias.qtdPagar} contas
                    </span>
                  </div>
                  <p className="text-lg font-black text-rose-700">
                    -{formatarMoeda(projecao.projecao60Dias.saidasPrevistas)}
                  </p>
                </div>
              </div>

              {/* Saldo Projetado ao Final dos 60 Dias */}
              <div
                className={cn(
                  'p-4 rounded-xl border flex items-center justify-between',
                  projecao.projecao60Dias.saldoNegativo
                    ? 'bg-rose-50/80 border-rose-300 text-rose-950'
                    : 'bg-slate-50 border-slate-200 text-slate-800',
                )}
              >
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                    Saldo Projetado ao Final de 60 Dias
                  </span>
                  <div className="flex items-baseline gap-2 mt-0.5">
                    <span
                      className={cn(
                        'text-2xl font-black tracking-tight',
                        projecao.projecao60Dias.saldoNegativo ? 'text-rose-700' : 'text-[#0F4C81]',
                      )}
                    >
                      {formatarMoeda(projecao.projecao60Dias.saldoProjetadoFinal)}
                    </span>
                    <span className="text-[11px] text-slate-500 font-medium">
                      (Saldo atual + entradas &minus; saídas)
                    </span>
                  </div>
                </div>

                <div
                  className={cn(
                    'h-11 w-11 rounded-xl flex items-center justify-center shrink-0 shadow-2xs',
                    projecao.projecao60Dias.saldoNegativo
                      ? 'bg-rose-100 text-rose-700'
                      : 'bg-[#00A3A1]/10 text-[#00A3A1]',
                  )}
                >
                  {projecao.projecao60Dias.saldoNegativo ? (
                    <TrendingDown className="h-6 w-6" />
                  ) : (
                    <TrendingUp className="h-6 w-6" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                <span>
                  Fluxo líquido do período:{' '}
                  <strong
                    className={cn(
                      'font-bold',
                      projecao.projecao60Dias.fluxoLiquidoPrevisto >= 0
                        ? 'text-emerald-700'
                        : 'text-rose-700',
                    )}
                  >
                    {projecao.projecao60Dias.fluxoLiquidoPrevisto >= 0 ? '+' : ''}
                    {formatarMoeda(projecao.projecao60Dias.fluxoLiquidoPrevisto)}
                  </strong>
                </span>
                <span className="text-[11px] text-slate-400">
                  {projecao.projecao60Dias.qtdTotal} movimentações
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* 2. DETALHAMENTO SEMANAL (SEMANAS CORRIDAS DENTRO DOS 60 DIAS) */}
      <Card className="border-[#E5E9F0] shadow-xs bg-white overflow-hidden">
        <CardHeader className="pb-3 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[#0F4C81]" />
                <CardTitle className="text-base font-bold text-slate-900">
                  Detalhamento Semanal da Evolução do Caixa (60 Dias)
                </CardTitle>
                <Badge
                  variant="outline"
                  className="text-xs font-semibold text-slate-500 border-slate-200"
                >
                  {projecao.semanas.length} semanas corridas
                </Badge>
              </div>
              <CardDescription className="text-xs text-slate-500 mt-0.5">
                Valores por semana com destaque em vermelho para períodos com{' '}
                <strong className="text-rose-700 font-semibold">saldo projetado negativo</strong>.
                Clique em uma semana para ver os títulos individuais.
              </CardDescription>
            </div>

            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <span className="h-3 w-3 rounded bg-rose-50 border border-rose-300 inline-block" />
                Saldo Negativo
              </span>
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 ml-2">
                <span className="h-3 w-3 rounded bg-emerald-50 border border-emerald-300 inline-block" />
                Saldo Positivo
              </span>
            </div>
          </div>
        </CardHeader>

        {/* TABELA DE SEMANAS */}
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 text-left">Semana / Período</th>
                <th className="py-3 px-4 text-right text-emerald-700">Entradas Previstas</th>
                <th className="py-3 px-4 text-right text-rose-700">Saídas Previstas</th>
                <th className="py-3 px-4 text-right">Resultado da Semana</th>
                <th className="py-3 px-4 text-right">Saldo Projetado Acumulado</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-3 text-center">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projecao.semanas.map((sem) => {
                const isAberta = semanaAberta === sem.numeroSemana
                const ehNegativa = sem.saldoNegativo

                return (
                  <tr
                    key={sem.numeroSemana}
                    onClick={() => toggleSemana(sem.numeroSemana)}
                    className={cn(
                      'cursor-pointer transition-colors border-b border-[#222736]',
                      ehNegativa
                        ? 'bg-rose-950/20 hover:bg-rose-900/30 border-l-4 border-l-rose-500'
                        : 'hover:bg-[#1B1F2B] border-l-4 border-l-transparent',
                      isAberta && !ehNegativa && 'bg-[#1B1F2B] border-l-[#D4AF37]',
                    )}
                  >
                    {/* Semana / Período */}
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={cn(
                            'h-6 w-6 rounded-md flex items-center justify-center font-bold text-xs',
                            ehNegativa
                              ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                              : 'bg-[#1B1F2B] text-slate-200 border border-[#222736]',
                          )}
                        >
                          {sem.numeroSemana}
                        </span>
                        <div>
                          <span
                            className={cn(
                              'font-bold block',
                              ehNegativa ? 'text-rose-300' : 'text-slate-100',
                            )}
                          >
                            Semana {sem.numeroSemana}
                          </span>
                          <span className="text-[11px] text-slate-400">{sem.diasInicioFim}</span>
                        </div>
                      </div>
                    </td>

                    {/* Entradas */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="font-bold text-emerald-400 block">
                        +{formatarMoeda(sem.entradasPrevistas)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {sem.qtdReceber} {sem.qtdReceber === 1 ? 'título' : 'títulos'}
                      </span>
                    </td>

                    {/* Saídas */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span className="font-bold text-rose-400 block">
                        -{formatarMoeda(sem.saidasPrevistas)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {sem.qtdPagar} {sem.qtdPagar === 1 ? 'conta' : 'contas'}
                      </span>
                    </td>

                    {/* Resultado da semana */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={cn(
                          'font-bold block',
                          sem.resultadoSemana >= 0 ? 'text-emerald-400' : 'text-rose-400',
                        )}
                      >
                        {sem.resultadoSemana >= 0 ? '+' : ''}
                        {formatarMoeda(sem.resultadoSemana)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {sem.resultadoSemana >= 0 ? 'Superávit líquido' : 'Déficit líquido'}
                      </span>
                    </td>

                    {/* Saldo Projetado Acumulado */}
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <span
                        className={cn(
                          'font-black text-sm block',
                          ehNegativa ? 'text-rose-400' : 'text-slate-100',
                        )}
                      >
                        {formatarMoeda(sem.saldoAcumuladoProjetado)}
                      </span>
                      <span className="text-[10px] text-slate-400">ao fim da semana</span>
                    </td>

                    {/* Status com Destaque */}
                    <td className="py-3 px-4 text-center whitespace-nowrap">
                      {ehNegativa ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-300 bg-rose-500/15 border border-rose-500/30 px-2 py-0.5 rounded-md shadow-2xs">
                          <AlertTriangle className="h-3 w-3 text-rose-400" />
                          Saldo Negativo
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 rounded-md">
                          <CheckCircle2 className="h-3 w-3 text-emerald-400" />
                          Positivo
                        </span>
                      )}
                    </td>

                    {/* Ação de Expansão */}
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0 text-slate-400 hover:text-slate-100"
                        title={isAberta ? 'Ocultar detalhes' : 'Ver títulos desta semana'}
                      >
                        {isAberta ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {/* DETALHES DOS TÍTULOS DA SEMANA SELECIONADA */}
        {semanaSelecionada && (
          <div className="p-5 border-t border-[#222736] bg-[#11131B] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold text-slate-100">
                    Títulos Previstos para a {semanaSelecionada.rotulo}
                  </h4>
                  <Badge
                    className={cn(
                      'text-[10px] font-bold',
                      semanaSelecionada.saldoNegativo
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                        : 'bg-sky-500/15 text-sky-300 border-sky-500/30',
                    )}
                  >
                    Saldo Projetado: {formatarMoeda(semanaSelecionada.saldoAcumuladoProjetado)}
                  </Badge>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  Lista detalhada dos títulos de entrada e saída com vencimento neste intervalo
                </p>
              </div>

              {/* Botões de Filtro */}
              <div className="flex items-center gap-1 bg-[#151821] p-1 rounded-lg border border-[#222736]">
                <Button
                  size="sm"
                  variant={filtroTipoTitulo === 'todos' ? 'default' : 'ghost'}
                  onClick={() => setFiltroTipoTitulo('todos')}
                  className={cn(
                    'h-7 text-xs px-2.5',
                    filtroTipoTitulo === 'todos' && 'bg-[#D4AF37] text-[#0B0C11] font-bold',
                  )}
                >
                  Todos ({semanaSelecionada.qtdReceber + semanaSelecionada.qtdPagar})
                </Button>
                <Button
                  size="sm"
                  variant={filtroTipoTitulo === 'receber' ? 'default' : 'ghost'}
                  onClick={() => setFiltroTipoTitulo('receber')}
                  className={cn(
                    'h-7 text-xs px-2.5 text-emerald-300',
                    filtroTipoTitulo === 'receber' && 'bg-emerald-600 text-white font-bold',
                  )}
                >
                  Entradas ({semanaSelecionada.qtdReceber})
                </Button>
                <Button
                  size="sm"
                  variant={filtroTipoTitulo === 'pagar' ? 'default' : 'ghost'}
                  onClick={() => setFiltroTipoTitulo('pagar')}
                  className={cn(
                    'h-7 text-xs px-2.5 text-rose-300',
                    filtroTipoTitulo === 'pagar' && 'bg-rose-600 text-white font-bold',
                  )}
                >
                  Saídas ({semanaSelecionada.qtdPagar})
                </Button>
              </div>
            </div>

            {/* TABELA DE TÍTULOS DA SEMANA */}
            {(() => {
              const titulosExibicao: ItemProjecaoTitulo[] = []
              if (filtroTipoTitulo === 'todos' || filtroTipoTitulo === 'receber') {
                titulosExibicao.push(...semanaSelecionada.titulosReceber)
              }
              if (filtroTipoTitulo === 'todos' || filtroTipoTitulo === 'pagar') {
                titulosExibicao.push(...semanaSelecionada.titulosPagar)
              }
              titulosExibicao.sort((a, b) => a.dataVencimento.localeCompare(b.dataVencimento))

              if (titulosExibicao.length === 0) {
                return (
                  <div className="bg-[#151821] p-6 rounded-lg border border-[#222736] text-center text-xs text-slate-400">
                    Nenhum título previsto para esta semana com o filtro selecionado.
                  </div>
                )
              }

              return (
                <div className="bg-[#151821] rounded-lg border border-[#222736] overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-[#11131B] text-slate-400 font-semibold border-b border-[#222736]">
                      <tr>
                        <th className="py-2.5 px-3 text-left">Tipo</th>
                        <th className="py-2.5 px-3 text-left">Descrição</th>
                        <th className="py-2.5 px-3 text-left">Cliente / Fornecedor</th>
                        <th className="py-2.5 px-3 text-left">Setor</th>
                        <th className="py-2.5 px-3 text-left">Vencimento</th>
                        <th className="py-2.5 px-3 text-right">Valor</th>
                        <th className="py-2.5 px-2 text-center">Origem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222736]">
                      {titulosExibicao.map((t) => {
                        const ehReceber = t.tipo === 'receber'
                        const corSetor = obterCorSetor(t.setor)
                        const nomeSetor = obterNomeSetor(t.setor)

                        return (
                          <tr key={t.id} className="hover:bg-[#1B1F2B]">
                            <td className="py-2 px-3 whitespace-nowrap">
                              {ehReceber ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded border border-emerald-500/30">
                                  <ArrowUpCircle className="h-3 w-3 text-emerald-400" />
                                  Receber
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-300 bg-rose-500/15 px-2 py-0.5 rounded border border-rose-500/30">
                                  <ArrowDownCircle className="h-3 w-3 text-rose-400" />
                                  Pagar
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-3 text-slate-200 font-medium truncate max-w-[220px]">
                              {t.descricao}
                            </td>
                            <td className="py-2 px-3 text-slate-300 truncate max-w-[160px]">
                              {t.entidadeNome}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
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
                            <td className="py-2 px-3 whitespace-nowrap text-slate-300 font-medium">
                              {formatarData(t.dataVencimento)}
                              <span className="text-[10px] text-slate-400 ml-1">
                                (em {t.diasAteVencimento}d)
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <span
                                className={cn(
                                  'font-bold',
                                  ehReceber ? 'text-emerald-400' : 'text-rose-400',
                                )}
                              >
                                {ehReceber ? '+' : '-'}
                                {formatarMoeda(t.valor)}
                              </span>
                            </td>
                            <td className="py-2 px-2 text-center whitespace-nowrap">
                              <Link to={ehReceber ? '/contas-receber' : '/contas-pagar'}>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 px-1.5 text-[11px] text-[#D4AF37] hover:bg-[#222736]"
                                >
                                  Ver <ChevronRight className="h-3 w-3 ml-0.5" />
                                </Button>
                              </Link>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )
            })()}
          </div>
        )}
      </Card>
    </section>
  )
}
