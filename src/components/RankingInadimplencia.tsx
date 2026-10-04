import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Users2,
  CalendarDays,
  ArrowRight,
  ExternalLink,
  Search,
  Filter,
  Eye,
  TrendingDown,
  Building,
  User,
  Clock,
  ChevronDown,
  Calendar,
  Layers,
  Percent,
  DollarSign,
  ArrowUpDown,
} from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { formatarMoeda, formatarData, type ContaReceber } from '@/types/financeiro'
import {
  calcularRankingInadimplencia,
  type DevedorRankingItem,
  type PeriodoFiltroInadimplencia,
  type ResultadoRankingInadimplencia,
} from '@/utils/rankingInadimplencia'
import { ModalTitulosDevedor } from '@/components/ModalTitulosDevedor'
import { cn } from '@/lib/utils'

export interface RankingInadimplenciaProps {
  contasReceber: ContaReceber[]
  onAtualizar?: () => void
  className?: string
}

export function RankingInadimplencia({
  contasReceber,
  onAtualizar,
  className,
}: RankingInadimplenciaProps) {
  // Filtros de período
  const [periodo, setPeriodo] = useState<PeriodoFiltroInadimplencia>('todos')
  const [dataInicio, setDataInicio] = useState('')
  const [dataFim, setDataFim] = useState('')

  // Busca textual
  const [busca, setBusca] = useState('')

  // Ordenação complementar: 'mais_antigo' (padrão solicitado) ou 'maior_valor'
  const [criterioOrdenacao, setCriterioOrdenacao] = useState<'mais_antigo' | 'maior_valor'>(
    'mais_antigo',
  )

  // Modal de detalhe de títulos do cliente selecionado
  const [modalTitulosAberto, setModalTitulosAberto] = useState(false)
  const [devedorSelecionado, setDevedorSelecionado] = useState<DevedorRankingItem | null>(null)

  // Cálculo consolidado
  const resultado: ResultadoRankingInadimplencia = useMemo(() => {
    return calcularRankingInadimplencia(contasReceber, {
      periodo,
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
    })
  }, [contasReceber, periodo, dataInicio, dataFim])

  // Lista filtrada por busca e ordenada
  const devedoresProcessados = useMemo(() => {
    let lista = [...resultado.ranking]

    // Filtrar por busca (nome, documento, etc.)
    if (busca.trim()) {
      const termo = busca.toLowerCase()
      lista = lista.filter((d) => {
        const nome = d.nome.toLowerCase()
        const doc = (d.documento || '').toLowerCase()
        const tel = (d.whatsapp || d.telefone || '').toLowerCase()
        const email = (d.email || '').toLowerCase()
        return (
          nome.includes(termo) ||
          doc.includes(termo) ||
          tel.includes(termo) ||
          email.includes(termo)
        )
      })
    }

    // Ordenação
    if (criterioOrdenacao === 'maior_valor') {
      lista.sort((a, b) => b.valorVencido - a.valorVencido)
    } else {
      // Padrão: mais antigos em atraso primeiro (maior dias de atraso)
      lista.sort((a, b) => {
        if (b.maiorDiasAtraso !== a.maiorDiasAtraso) {
          return b.maiorDiasAtraso - a.maiorDiasAtraso
        }
        return b.valorVencido - a.valorVencido
      })
    }

    return lista
  }, [resultado.ranking, busca, criterioOrdenacao])

  const abrirModalTitulos = (devedor: DevedorRankingItem) => {
    setDevedorSelecionado(devedor)
    setModalTitulosAberto(true)
  }

  return (
    <section className={cn('space-y-4', className)}>
      {/* CABEÇALHO DO BLOCO */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-amber-500/10 text-amber-700 border border-amber-300/40">
              <AlertTriangle className="w-3 h-3 mr-1 text-amber-600" />
              Gestão de Inadimplência &bull; Ranking Estratégico
            </span>
            <Badge
              variant="outline"
              className="text-[10px] text-slate-500 font-semibold border-slate-200"
            >
              Exclusivo Administrador
            </Badge>
          </div>
          <h3 className="text-lg sm:text-xl font-black text-[#1F3864] tracking-tight">
            Ranking de Devedores &amp; Análise de Inadimplência
          </h3>
          <p className="text-xs sm:text-sm text-slate-500">
            Lista consolidada de devedores ordenada pelos{' '}
            <strong>mais antigos em atraso primeiro</strong>, com indicação do peso no caixa
            (percentual do total inadimplente) e atalho direto para os títulos de cada cliente.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/devedores">
            <Button
              size="sm"
              variant="outline"
              className="h-8 text-xs text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/5 font-semibold flex items-center gap-1.5"
            >
              <span>Ir para Módulo de Devedores</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* CARDS COM TOTALIZADORES DO RECORTE */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total Inadimplente */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-rose-600">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
            <div>
              <span className="text-[10px] font-bold text-rose-700 uppercase">
                Total Inadimplente
              </span>
              <CardTitle className="text-xl font-black text-rose-600 mt-0.5">
                {formatarMoeda(resultado.totalInadimplente)}
              </CardTitle>
            </div>
            <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <TrendingDown className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
            <span>{resultado.quantidadeTotalTitulosVencidos} títulos com quitação atrasada</span>
          </CardContent>
        </Card>

        {/* Quantidade de Devedores */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-amber-500">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
            <div>
              <span className="text-[10px] font-bold text-amber-700 uppercase">
                Devedores Únicos
              </span>
              <CardTitle className="text-xl font-black text-amber-700 mt-0.5">
                {resultado.quantidadeDevedores}{' '}
                {resultado.quantidadeDevedores === 1 ? 'cliente' : 'clientes'}
              </CardTitle>
            </div>
            <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <Users2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
            <span>Consolidados por CPF/CNPJ/Nome</span>
          </CardContent>
        </Card>

        {/* Maior Atraso Registrado */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#0F4C81]">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
            <div>
              <span className="text-[10px] font-bold text-[#0F4C81] uppercase">
                Maior Atraso Registrado
              </span>
              <CardTitle className="text-xl font-black text-[#1F3864] mt-0.5">
                {resultado.maiorAtrasoGeralDias} dias
              </CardTitle>
            </div>
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
            <span>Título mais antigo pendente no filtro</span>
          </CardContent>
        </Card>

        {/* Ticket Médio por Devedor */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#00A3A1]">
          <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
            <div>
              <span className="text-[10px] font-bold text-[#00A3A1] uppercase">
                Ticket Médio Inadimplente
              </span>
              <CardTitle className="text-xl font-black text-[#00A3A1] mt-0.5">
                {formatarMoeda(resultado.ticketMedioPorDevedor)}
              </CardTitle>
            </div>
            <div className="h-8 w-8 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
            <span>Média devida por devedor em atraso</span>
          </CardContent>
        </Card>
      </div>

      {/* BARRA DE FILTROS & CONTROLES */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Filtros rápidos de período */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 uppercase mr-1 flex items-center gap-1">
                <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
                Período:
              </span>
              <Button
                type="button"
                size="sm"
                variant={periodo === 'todos' ? 'default' : 'outline'}
                onClick={() => setPeriodo('todos')}
                className={cn(
                  'h-7 text-xs font-semibold px-2.5',
                  periodo === 'todos'
                    ? 'bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                    : 'text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                Todos os Vencidos
              </Button>
              <Button
                type="button"
                size="sm"
                variant={periodo === '30d' ? 'default' : 'outline'}
                onClick={() => setPeriodo('30d')}
                className={cn(
                  'h-7 text-xs font-semibold px-2.5',
                  periodo === '30d'
                    ? 'bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                    : 'text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                Últimos 30 Dias
              </Button>
              <Button
                type="button"
                size="sm"
                variant={periodo === '60d' ? 'default' : 'outline'}
                onClick={() => setPeriodo('60d')}
                className={cn(
                  'h-7 text-xs font-semibold px-2.5',
                  periodo === '60d'
                    ? 'bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                    : 'text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                Últimos 60 Dias
              </Button>
              <Button
                type="button"
                size="sm"
                variant={periodo === '90d' ? 'default' : 'outline'}
                onClick={() => setPeriodo('90d')}
                className={cn(
                  'h-7 text-xs font-semibold px-2.5',
                  periodo === '90d'
                    ? 'bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                    : 'text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                Últimos 90 Dias
              </Button>
              <Button
                type="button"
                size="sm"
                variant={periodo === 'custom' ? 'default' : 'outline'}
                onClick={() => setPeriodo('custom')}
                className={cn(
                  'h-7 text-xs font-semibold px-2.5',
                  periodo === 'custom'
                    ? 'bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                    : 'text-slate-600 border-slate-200 hover:bg-slate-50',
                )}
              >
                Customizado
              </Button>
            </div>

            {/* Alternância de Critério de Ordenação */}
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-slate-500 font-medium whitespace-nowrap">
                Ordenar por:
              </span>
              <Select
                value={criterioOrdenacao}
                onValueChange={(v) => setCriterioOrdenacao(v as 'mais_antigo' | 'maior_valor')}
              >
                <SelectTrigger className="h-8 text-xs bg-slate-50 border-slate-200 w-[200px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="mais_antigo" className="text-xs font-medium">
                    Mais antigos primeiro (Recomendado)
                  </SelectItem>
                  <SelectItem value="maior_valor" className="text-xs font-medium">
                    Maior valor em atraso
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Linha secundária de filtros: intervalo de datas (se custom) e busca */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 pt-1 border-t border-slate-100">
            {/* Campo de Busca */}
            <div className="relative sm:col-span-2">
              <Search className="h-3.5 w-3.5 absolute left-3 top-2.5 text-slate-400" />
              <Input
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                placeholder="Buscar devedor por nome, CPF/CNPJ, contato..."
                className="h-8 pl-8 text-xs bg-slate-50 border-slate-200"
              />
            </div>

            {/* Campos de Data se período customizado */}
            {periodo === 'custom' ? (
              <>
                <div>
                  <Input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-slate-200"
                    placeholder="Data início"
                  />
                </div>
                <div>
                  <Input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-slate-200"
                    placeholder="Data fim"
                  />
                </div>
              </>
            ) : (
              <div className="sm:col-span-2 flex items-center justify-end text-xs text-slate-500">
                <span>
                  Exibindo <strong>{devedoresProcessados.length}</strong> de{' '}
                  <strong>{resultado.quantidadeDevedores}</strong> devedores no ranking
                </span>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* TABELA PRINCIPAL DO RANKING DE DEVEDORES */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50/90 text-slate-500 font-semibold border-b border-slate-200">
              <tr>
                <th className="py-3 px-3 text-center w-12"># Rank</th>
                <th className="py-3 px-4 text-left">Cliente / Devedor</th>
                <th className="py-3 px-3 text-center">Dias em Atraso</th>
                <th className="py-3 px-3 text-center">Títulos Vencidos</th>
                <th className="py-3 px-4 text-right">Valor Vencido</th>
                <th className="py-3 px-4 text-left min-w-[180px]">Peso no Caixa (% Total)</th>
                <th className="py-3 px-3 text-center w-32">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {devedoresProcessados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <Users2 className="h-8 w-8 text-slate-300" />
                      <p className="font-semibold text-slate-600">
                        Nenhum devedor em atraso encontrado para este período.
                      </p>
                      <p className="text-[11px] text-slate-400">
                        Não existem títulos a receber vencidos sem quitação no recorte selecionado.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                devedoresProcessados.map((devedor, index) => {
                  const isTop3 = index < 3
                  const isPJ =
                    devedor.tipoCliente === 'pj' ||
                    (devedor.documento && devedor.documento.replace(/\D/g, '').length > 11)

                  // Link direto para a tela de devedores com a busca preenchida
                  const linkDevedoresComBusca = `/devedores?busca=${encodeURIComponent(devedor.nome)}`

                  // Cor de gravidade dos dias de atraso
                  const dias = devedor.maiorDiasAtraso
                  const gravidadeAtraso =
                    dias > 60
                      ? 'bg-rose-100 text-rose-800 border-rose-300'
                      : dias > 30
                        ? 'bg-amber-100 text-amber-800 border-amber-300'
                        : 'bg-orange-50 text-orange-700 border-orange-200'

                  return (
                    <tr
                      key={devedor.idChave}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      {/* Posição no Ranking */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center justify-center h-6 w-6 rounded-full text-xs font-black shadow-2xs',
                            index === 0
                              ? 'bg-rose-600 text-white ring-2 ring-rose-200'
                              : index === 1
                                ? 'bg-amber-500 text-white'
                                : index === 2
                                  ? 'bg-[#0F4C81] text-white'
                                  : 'bg-slate-100 text-slate-600 font-bold',
                          )}
                        >
                          {index + 1}º
                        </span>
                      </td>

                      {/* Nome do Cliente & Documento */}
                      <td className="py-3.5 px-4">
                        <div className="flex flex-col">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <button
                              type="button"
                              onClick={() => abrirModalTitulos(devedor)}
                              className="font-bold text-slate-900 hover:text-[#0F4C81] hover:underline text-left text-xs transition-colors cursor-pointer"
                              title="Clique para ver os títulos em atraso deste cliente"
                            >
                              {devedor.nome}
                            </button>
                            <Badge
                              variant="outline"
                              className="text-[9px] px-1 py-0 h-4 border-slate-200 text-slate-500 font-medium"
                            >
                              {isPJ ? 'PJ' : 'PF'}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 font-mono">
                            {devedor.documento ? (
                              <span>Doc: {devedor.documento}</span>
                            ) : (
                              <span>Sem documento</span>
                            )}
                            {(devedor.whatsapp || devedor.telefone) && (
                              <span>&bull; {devedor.whatsapp || devedor.telefone}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Dias em Atraso (título mais antigo) */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center">
                          <Badge className={cn('font-bold text-[10px]', gravidadeAtraso)}>
                            {devedor.maiorDiasAtraso}{' '}
                            {devedor.maiorDiasAtraso === 1 ? 'dia' : 'dias'}
                          </Badge>
                          {devedor.dataTituloMaisAntigo && (
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              desde {formatarData(devedor.dataTituloMaisAntigo)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Número de títulos vencidos */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <Badge
                          variant="secondary"
                          className="bg-slate-100 text-slate-700 hover:bg-slate-200 text-[10px] font-bold"
                        >
                          {devedor.quantidadeTitulosVencidos}{' '}
                          {devedor.quantidadeTitulosVencidos === 1 ? 'título' : 'títulos'}
                        </Badge>
                      </td>

                      {/* Valor Vencido */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className="font-black text-rose-600 text-xs block">
                          {formatarMoeda(devedor.valorVencido)}
                        </span>
                        {devedor.valorTotalDevido > devedor.valorVencido && (
                          <span
                            className="text-[10px] text-slate-400 block"
                            title="Total devido geral incluindo outros períodos"
                          >
                            Total: {formatarMoeda(devedor.valorTotalDevido)}
                          </span>
                        )}
                      </td>

                      {/* Peso no Caixa (Barra de progresso e % numérico) */}
                      <td className="py-3.5 px-4">
                        <div className="space-y-1 max-w-[220px]">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-slate-500 font-medium">Peso no total:</span>
                            <span
                              className={cn(
                                'font-black',
                                devedor.pesoPercentual >= 20
                                  ? 'text-rose-700'
                                  : devedor.pesoPercentual >= 10
                                    ? 'text-amber-700'
                                    : 'text-[#0F4C81]',
                              )}
                            >
                              {devedor.pesoPercentual}%
                            </span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                            <div
                              className={cn(
                                'h-full transition-all duration-300 rounded-full',
                                devedor.pesoPercentual >= 20
                                  ? 'bg-rose-500'
                                  : devedor.pesoPercentual >= 10
                                    ? 'bg-amber-500'
                                    : 'bg-[#00A3A1]',
                              )}
                              style={{
                                width: `${Math.min(100, Math.max(3, devedor.pesoPercentual))}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>

                      {/* Ações Rápidas: Abrir Títulos no Modal ou Ir para a Tela de Devedores */}
                      <td className="py-3.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => abrirModalTitulos(devedor)}
                            className="h-7 px-2 text-[11px] text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/10 font-semibold"
                            title="Ver títulos vencidos deste devedor em modal rápido"
                          >
                            <Eye className="h-3 w-3 mr-1" />
                            Ver Títulos
                          </Button>

                          <Link to={linkDevedoresComBusca}>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[11px] text-slate-600 hover:text-[#0F4C81] hover:bg-slate-100"
                              title="Abrir no Módulo de Cobrança / Devedores com este cliente filtrado"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </Button>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Rodapé informativo */}
        <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-slate-700">Legenda de ordenação:</span>
            <span>Prioridade máxima para quem tem títulos vencidos há mais tempo.</span>
          </div>

          <div className="flex items-center gap-3">
            <span>
              Total Inadimplente:{' '}
              <strong className="text-rose-600 font-bold">
                {formatarMoeda(resultado.totalInadimplente)}
              </strong>
            </span>
            <span>&bull;</span>
            <Link
              to="/devedores"
              className="text-[#0F4C81] hover:underline font-semibold flex items-center gap-1"
            >
              Abrir Régua de Cobrança
              <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
      </Card>

      {/* MODAL DE TÍTULOS DO DEVEDOR SELECIONADO */}
      <ModalTitulosDevedor
        open={modalTitulosAberto}
        onOpenChange={setModalTitulosAberto}
        devedor={devedorSelecionado}
      />
    </section>
  )
}
export default RankingInadimplencia
