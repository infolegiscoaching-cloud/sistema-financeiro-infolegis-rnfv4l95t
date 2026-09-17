import { useState, useMemo } from 'react'
import {
  UserCheck,
  Award,
  ArrowUpRight,
  ArrowDownRight,
  Minus,
  CheckCircle2,
  DollarSign,
  PhoneCall,
  Handshake,
  Layers,
  TrendingUp,
  ArrowUpDown,
  Search,
  Sparkles,
  Shield,
  HelpCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { formatarMoeda } from '@/types/financeiro'
import type { MetricasOperadorItem } from '@/services/metricasDashboard'

interface IndicadorGestaoOperadorProps {
  operadorLogado: MetricasOperadorItem | null
  operadores: MetricasOperadorItem[]
  isAdmin: boolean
  periodoLabel: string
}

type OrdenacaoRanking =
  | 'valorRecebido'
  | 'qtdContasRecebidas'
  | 'qtdCobrancas'
  | 'qtdAcordos'
  | 'qtdLancamentos'

export function IndicadorGestaoOperador({
  operadorLogado,
  operadores,
  isAdmin,
  periodoLabel,
}: IndicadorGestaoOperadorProps) {
  const [busca, setBusca] = useState('')
  const [ordenacao, setOrdenacao] = useState<OrdenacaoRanking>('valorRecebido')
  const [direcaoAsc, setDirecaoAsc] = useState(false)

  const renderVariacao = (percent: number, direcao: 'up' | 'down' | 'equal') => {
    if (direcao === 'equal' || percent === 0) {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
          <Minus className="h-3 w-3" />
          0%
        </span>
      )
    }

    const subiu = direcao === 'up'
    return (
      <span
        className={`inline-flex items-center gap-0.5 text-[11px] font-bold ${
          subiu ? 'text-emerald-600' : 'text-rose-600'
        }`}
      >
        {subiu ? (
          <ArrowUpRight className="h-3.5 w-3.5" />
        ) : (
          <ArrowDownRight className="h-3.5 w-3.5" />
        )}
        {subiu ? '+' : '-'}
        {percent}%
      </span>
    )
  }

  // Operadores ordenados e filtrados para o ranking de gestão (Admin)
  const operadoresOrdenados = useMemo(() => {
    return [...operadores]
      .filter((op) => {
        if (!busca.trim()) return true
        const termo = busca.toLowerCase()
        return (
          op.operadorNome.toLowerCase().includes(termo) ||
          op.operadorEmail.toLowerCase().includes(termo)
        )
      })
      .sort((a, b) => {
        let valA = 0
        let valB = 0
        switch (ordenacao) {
          case 'valorRecebido':
            valA = a.periodoAtual.valorTotalRecebido
            valB = b.periodoAtual.valorTotalRecebido
            break
          case 'qtdContasRecebidas':
            valA = a.periodoAtual.qtdContasRecebidas
            valB = b.periodoAtual.qtdContasRecebidas
            break
          case 'qtdCobrancas':
            valA = a.periodoAtual.qtdCobrancasRealizadas
            valB = b.periodoAtual.qtdCobrancasRealizadas
            break
          case 'qtdAcordos':
            valA = a.periodoAtual.qtdAcordosFechados
            valB = b.periodoAtual.qtdAcordosFechados
            break
          case 'qtdLancamentos':
            valA = a.periodoAtual.qtdLancamentosCadastros
            valB = b.periodoAtual.qtdLancamentosCadastros
            break
        }
        return direcaoAsc ? valA - valB : valB - valA
      })
  }, [operadores, busca, ordenacao, direcaoAsc])

  const alternarOrdenacao = (criterio: OrdenacaoRanking) => {
    if (ordenacao === criterio) {
      setDirecaoAsc(!direcaoAsc)
    } else {
      setOrdenacao(criterio)
      setDirecaoAsc(false)
    }
  }

  return (
    <div className="space-y-6">
      {/* 1. PAINEL DE GESTÃO DO PRÓPRIO OPERADOR LOGADO */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 pb-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0F4C81] ring-4 ring-[#0F4C81]/20 animate-pulse" />
              <h3 className="text-base sm:text-lg font-extrabold text-[#1F3864] tracking-tight">
                Área 2 &bull; Seu Desempenho Operacional ({periodoLabel})
              </h3>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Acompanhamento individual das baixas, cobranças, acordos e cadastros efetuados pelo
              seu usuário.
            </p>
          </div>
          {operadorLogado && (
            <div className="flex items-center gap-2">
              <Badge
                variant="outline"
                className="bg-blue-50/70 border-blue-200 text-[#0F4C81] text-xs px-2.5 py-1 font-semibold flex items-center gap-1.5"
              >
                <UserCheck className="h-3.5 w-3.5" />
                Operador: {operadorLogado.operadorNome}
              </Badge>
            </div>
          )}
        </div>

        {operadorLogado ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
            {/* 1. Valor Total Recebido */}
            <Card className="border-[#E5E9F0] bg-white shadow-2xs hover:shadow-xs transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Valor Recebido
                  </span>
                  <div className="h-7 w-7 rounded-md bg-emerald-50 text-emerald-600 flex items-center justify-center">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-emerald-600 mt-2 tracking-tight">
                  {formatarMoeda(operadorLogado.periodoAtual.valorTotalRecebido)}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-400 text-[11px]">vs. mês anterior:</span>
                  {renderVariacao(
                    operadorLogado.variacoes.valorRecebidoPercent,
                    operadorLogado.variacoes.valorRecebidoDirecao,
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 2. Contas Baixadas/Recebidas */}
            <Card className="border-[#E5E9F0] bg-white shadow-2xs hover:shadow-xs transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Contas Baixadas
                  </span>
                  <div className="h-7 w-7 rounded-md bg-teal-50 text-[#00A3A1] flex items-center justify-center">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-slate-800 mt-2 tracking-tight">
                  {operadorLogado.periodoAtual.qtdContasRecebidas}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-400 text-[11px]">vs. mês anterior:</span>
                  {renderVariacao(
                    operadorLogado.variacoes.qtdRecebidasPercent,
                    operadorLogado.variacoes.qtdRecebidasDirecao,
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 3. Cobranças Realizadas */}
            <Card className="border-[#E5E9F0] bg-white shadow-2xs hover:shadow-xs transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Cobranças Feitas
                  </span>
                  <div className="h-7 w-7 rounded-md bg-amber-50 text-amber-600 flex items-center justify-center">
                    <PhoneCall className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-slate-800 mt-2 tracking-tight">
                  {operadorLogado.periodoAtual.qtdCobrancasRealizadas}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-400 text-[11px]">vs. mês anterior:</span>
                  {renderVariacao(
                    operadorLogado.variacoes.qtdCobrancasPercent,
                    operadorLogado.variacoes.qtdCobrancasDirecao,
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 4. Acordos Fechados */}
            <Card className="border-[#E5E9F0] bg-white shadow-2xs hover:shadow-xs transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Acordos Fechados
                  </span>
                  <div className="h-7 w-7 rounded-md bg-blue-50 text-[#0F4C81] flex items-center justify-center">
                    <Handshake className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-slate-800 mt-2 tracking-tight">
                  {operadorLogado.periodoAtual.qtdAcordosFechados}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-400 text-[11px]">vs. mês anterior:</span>
                  {renderVariacao(
                    operadorLogado.variacoes.qtdAcordosPercent,
                    operadorLogado.variacoes.qtdAcordosDirecao,
                  )}
                </div>
              </CardContent>
            </Card>

            {/* 5. Lançamentos / Cadastros */}
            <Card className="border-[#E5E9F0] bg-white shadow-2xs hover:shadow-xs transition-shadow">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Cadastros & Atos
                  </span>
                  <div className="h-7 w-7 rounded-md bg-indigo-50 text-indigo-600 flex items-center justify-center">
                    <Layers className="h-4 w-4" />
                  </div>
                </div>
                <p className="text-xl sm:text-2xl font-black text-slate-800 mt-2 tracking-tight">
                  {operadorLogado.periodoAtual.qtdLancamentosCadastros}
                </p>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100 text-xs">
                  <span className="text-slate-400 text-[11px]">vs. mês anterior:</span>
                  {renderVariacao(
                    operadorLogado.variacoes.qtdLancamentosPercent,
                    operadorLogado.variacoes.qtdLancamentosDirecao,
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        ) : (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
            Nenhum operador identificado no momento. Faça login para registrar seu desempenho.
          </div>
        )}
      </div>

      {/* 2. PAINEL DE GESTÃO DA EQUIPE (RANKING) — APENAS ADMINISTRADOR */}
      {isAdmin && (
        <Card className="border-[#E5E9F0] bg-white shadow-xs mt-8">
          <CardHeader className="pb-3 pt-5 px-5 border-b border-slate-100">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <div className="h-8 w-8 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shadow-xs">
                    <Award className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base font-extrabold text-[#1F3864]">
                      Painel de Gestão & Ranking por Operador
                    </CardTitle>
                    <CardDescription className="text-xs text-slate-500">
                      Comparativo de eficiência entre operadores — visível exclusivamente para
                      Administradores
                    </CardDescription>
                  </div>
                </div>
              </div>

              {/* Barra de busca e total */}
              <div className="flex items-center gap-2.5">
                <div className="relative w-48 sm:w-64">
                  <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <Input
                    placeholder="Filtrar operador..."
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    className="h-8 pl-8 text-xs bg-slate-50/50"
                  />
                </div>
                <Badge
                  variant="outline"
                  className="bg-slate-100 text-slate-700 font-semibold text-xs h-8 px-2.5"
                >
                  {operadoresOrdenados.length}{' '}
                  {operadoresOrdenados.length === 1 ? 'operador' : 'operadores'}
                </Badge>
              </div>
            </div>
          </CardHeader>

          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-slate-50/70">
                  <TableRow>
                    <TableHead className="w-12 text-center text-xs font-bold text-slate-500">
                      #
                    </TableHead>
                    <TableHead className="text-xs font-bold text-slate-600">Operador</TableHead>
                    <TableHead
                      className="text-right text-xs font-bold text-slate-600 cursor-pointer hover:text-[#0F4C81]"
                      onClick={() => alternarOrdenacao('valorRecebido')}
                    >
                      <div className="inline-flex items-center gap-1 justify-end">
                        <span>Valor Recebido</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="text-center text-xs font-bold text-slate-600 cursor-pointer hover:text-[#0F4C81]"
                      onClick={() => alternarOrdenacao('qtdContasRecebidas')}
                    >
                      <div className="inline-flex items-center gap-1 justify-center">
                        <span>Contas Baixadas</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="text-center text-xs font-bold text-slate-600 cursor-pointer hover:text-[#0F4C81]"
                      onClick={() => alternarOrdenacao('qtdCobrancas')}
                    >
                      <div className="inline-flex items-center gap-1 justify-center">
                        <span>Cobranças</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="text-center text-xs font-bold text-slate-600 cursor-pointer hover:text-[#0F4C81]"
                      onClick={() => alternarOrdenacao('qtdAcordos')}
                    >
                      <div className="inline-flex items-center gap-1 justify-center">
                        <span>Acordos Fechados</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="text-center text-xs font-bold text-slate-600 cursor-pointer hover:text-[#0F4C81]"
                      onClick={() => alternarOrdenacao('qtdLancamentos')}
                    >
                      <div className="inline-flex items-center gap-1 justify-center">
                        <span>Cadastros/Atos</span>
                        <ArrowUpDown className="h-3 w-3 text-slate-400" />
                      </div>
                    </TableHead>
                  </TableRow>
                </TableHeader>

                <TableBody>
                  {operadoresOrdenados.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-28 text-center text-xs text-slate-400">
                        Nenhum operador encontrado com os critérios pesquisados.
                      </TableCell>
                    </TableRow>
                  ) : (
                    operadoresOrdenados.map((op, index) => {
                      const ehLogado = operadorLogado?.operadorId === op.operadorId
                      const ehTop1 = index === 0
                      const ehTop2 = index === 1
                      const ehTop3 = index === 2

                      return (
                        <TableRow
                          key={op.operadorId}
                          className={`hover:bg-slate-50/70 transition-colors ${
                            ehLogado ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          {/* Posição no Ranking */}
                          <TableCell className="text-center">
                            {ehTop1 ? (
                              <Badge className="bg-amber-400 text-amber-950 font-black text-xs px-2 shadow-xs">
                                1º
                              </Badge>
                            ) : ehTop2 ? (
                              <Badge className="bg-slate-300 text-slate-800 font-bold text-xs px-2">
                                2º
                              </Badge>
                            ) : ehTop3 ? (
                              <Badge className="bg-amber-700/80 text-white font-bold text-xs px-2">
                                3º
                              </Badge>
                            ) : (
                              <span className="text-xs font-medium text-slate-400">
                                {index + 1}º
                              </span>
                            )}
                          </TableCell>

                          {/* Nome e Role do Operador */}
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="h-8 w-8 border border-slate-200 bg-slate-100">
                                <AvatarFallback className="text-[11px] font-bold text-[#0F4C81] bg-blue-50">
                                  {op.operadorNome ? op.operadorNome.charAt(0).toUpperCase() : 'O'}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-xs font-bold text-slate-800 truncate">
                                    {op.operadorNome}
                                  </span>
                                  {ehLogado && (
                                    <Badge className="bg-[#00A3A1] text-white text-[9px] px-1.5 py-0 h-4">
                                      Você
                                    </Badge>
                                  )}
                                </div>
                                <span className="text-[11px] text-slate-400 truncate block">
                                  {op.operadorEmail} &bull; {op.operadorRole}
                                </span>
                              </div>
                            </div>
                          </TableCell>

                          {/* Valor Total Recebido */}
                          <TableCell className="text-right">
                            <span className="text-xs font-black text-emerald-600 block">
                              {formatarMoeda(op.periodoAtual.valorTotalRecebido)}
                            </span>
                            <div className="flex items-center justify-end">
                              {renderVariacao(
                                op.variacoes.valorRecebidoPercent,
                                op.variacoes.valorRecebidoDirecao,
                              )}
                            </div>
                          </TableCell>

                          {/* Contas Recebidas / Baixadas */}
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className="bg-slate-50 text-slate-700 text-xs font-semibold px-2"
                            >
                              {op.periodoAtual.qtdContasRecebidas}
                            </Badge>
                          </TableCell>

                          {/* Cobranças Realizadas */}
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className="bg-amber-50 text-amber-800 border-amber-200 text-xs font-semibold px-2"
                            >
                              {op.periodoAtual.qtdCobrancasRealizadas}
                            </Badge>
                          </TableCell>

                          {/* Acordos Fechados */}
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className="bg-blue-50 text-[#0F4C81] border-blue-200 text-xs font-semibold px-2"
                            >
                              {op.periodoAtual.qtdAcordosFechados}
                            </Badge>
                          </TableCell>

                          {/* Lançamentos e Cadastros */}
                          <TableCell className="text-center">
                            <Badge
                              variant="outline"
                              className="bg-indigo-50 text-indigo-700 border-indigo-200 text-xs font-semibold px-2"
                            >
                              {op.periodoAtual.qtdLancamentosCadastros}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
