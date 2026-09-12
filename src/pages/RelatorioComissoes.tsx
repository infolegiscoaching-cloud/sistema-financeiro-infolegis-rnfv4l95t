import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Percent,
  Calendar as CalendarIcon,
  Search,
  Filter,
  DollarSign,
  TrendingUp,
  Award,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  FileText,
  UserCheck,
  ChevronDown,
  ChevronUp,
  Download,
  AlertCircle,
  Sparkles,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { comissoesService } from '@/services/comissoes'
import { colaboradoresService } from '@/services/colaboradores'
import { recibosService } from '@/services/recibos'
import { ReciboModal } from '@/components/ReciboModal'
import { useRealtime } from '@/hooks/use-realtime'
import {
  TIPOS_COMISSAO,
  formatarMoeda,
  formatarData,
  type Comissao,
  type Colaborador,
  type TipoComissao,
  type StatusComissao,
  type Recibo,
} from '@/types/financeiro'

type AtalhoPeriodo = 'mes_atual' | 'mes_anterior' | 'ano_atual' | 'personalizado'

export default function RelatorioComissoes() {
  const { toast } = useToast()
  const { selectedMonth } = useMonthFilter()

  // Determinar datas iniciais padrão baseadas no mês do contexto
  const defaultDates = useMemo(() => {
    const [y, m] = (selectedMonth || '2026-09').split('-').map(Number)
    const year = y || 2026
    const month = m || 9
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    return {
      inicio: `${year}-${String(month).padStart(2, '0')}-01`,
      fim: `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
    }
  }, [selectedMonth])

  const [dataInicio, setDataInicio] = useState<string>(defaultDates.inicio)
  const [dataFim, setDataFim] = useState<string>(defaultDates.fim)
  const [atalhoAtivo, setAtalhoAtivo] = useState<AtalhoPeriodo>('mes_atual')

  // Dados
  const [comissoes, setComissoes] = useState<Comissao[]>([])
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)
  const [atualizandoStatusId, setAtualizandoStatusId] = useState<string | null>(null)

  // Filtros da listagem
  const [busca, setBusca] = useState('')
  const [filtroColaborador, setFiltroColaborador] = useState<string>('todos')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')

  // Recibo Modal
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Atualizar quando o mês do contexto mudar e estiver em "mes_atual"
  useEffect(() => {
    if (atalhoAtivo === 'mes_atual') {
      const [y, m] = selectedMonth.split('-').map(Number)
      const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate()
      setDataInicio(`${y}-${String(m).padStart(2, '0')}-01`)
      setDataFim(`${y}-${String(m).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`)
    }
  }, [selectedMonth, atalhoAtivo])

  // Aplicar atalhos rápidos de período
  const aplicarAtalho = (atalho: AtalhoPeriodo) => {
    setAtalhoAtivo(atalho)
    const [refY, refM] = selectedMonth.split('-').map(Number)
    const refYear = refY || 2026
    const refMonth = refM || 9

    if (atalho === 'mes_atual') {
      const lastDay = new Date(Date.UTC(refYear, refMonth, 0)).getUTCDate()
      setDataInicio(`${refYear}-${String(refMonth).padStart(2, '0')}-01`)
      setDataFim(
        `${refYear}-${String(refMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      )
    } else if (atalho === 'mes_anterior') {
      let prevMonth = refMonth - 1
      let prevYear = refYear
      if (prevMonth < 1) {
        prevMonth = 12
        prevYear -= 1
      }
      const lastDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate()
      setDataInicio(`${prevYear}-${String(prevMonth).padStart(2, '0')}-01`)
      setDataFim(
        `${prevYear}-${String(prevMonth).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`,
      )
    } else if (atalho === 'ano_atual') {
      setDataInicio(`${refYear}-01-01`)
      setDataFim(`${refYear}-12-31`)
    }
  }

  // Carregar dados
  const carregarDados = useCallback(async () => {
    if (!dataInicio || !dataFim) return
    setAtualizando(true)
    try {
      // Filtrar por data da comissão no período (data >= início 00:00:00 e <= fim 23:59:59)
      const pbFilter = `data >= '${dataInicio} 00:00:00.000Z' && data <= '${dataFim} 23:59:59.999Z'`
      const [comissoesList, colaboradoresList] = await Promise.all([
        comissoesService.listar({ filter: pbFilter, sort: '-data' }),
        colaboradoresService.listar(),
      ])
      setComissoes(comissoesList)
      setColaboradores(colaboradoresList)
    } catch (err) {
      console.error('Erro ao carregar relatório de comissões:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar as comissões do período.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [dataInicio, dataFim, toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Realtime
  useRealtime<Comissao>('comissoes', () => {
    carregarDados()
  })
  useRealtime<Colaborador>('colaboradores', () => {
    carregarDados()
  })

  // Mapa de colaboradores para resolução rápida por ID
  const colaboradoresMap = useMemo(() => {
    const map = new Map<string, Colaborador>()
    colaboradores.forEach((c) => map.set(c.id, c))
    return map
  }, [colaboradores])

  // Alternar status da comissão (Pendente <-> Pago)
  const handleAlternarStatus = async (item: Comissao) => {
    const statusAtual = item.status === 'Pago' ? 'Pago' : 'Pendente'
    const novoStatus: StatusComissao = statusAtual === 'Pago' ? 'Pendente' : 'Pago'

    setAtualizandoStatusId(item.id)
    try {
      const atualizada = await comissoesService.alternarStatus(item.id, novoStatus)
      setComissoes((prev) => prev.map((c) => (c.id === item.id ? { ...c, ...atualizada } : c)))

      toast({
        title:
          novoStatus === 'Pago' ? 'Comissão marcada como PAGA' : 'Comissão marcada como PENDENTE',
        description:
          novoStatus === 'Pago'
            ? `Pagamento de ${formatarMoeda(item.valor_comissao)} registrado com sucesso.`
            : `Comissão retornada ao status pendente de pagamento.`,
      })

      // Se marcou como Pago e ainda não existe recibo, oferece visualização ou abre recibo opcionalmente
      if (novoStatus === 'Pago') {
        const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
        const colabNome = colab ? colab.nome : 'Colaborador'
        try {
          const recExistente = await recibosService.buscarPorReferencia(item.id)
          if (!recExistente) {
            // Cria recibo vinculado automaticamente para facilitar a quitação
            await recibosService.criar({
              tipo: 'Vinculado',
              origem: 'Comissão',
              natureza: 'Saída',
              referencia_id: item.id,
              nome_pessoa: colabNome,
              documento: '',
              valor: item.valor_comissao,
              data: item.data || new Date().toISOString(),
              descricao: `Pagamento de comissão referente a ${item.tipo}${item.observacao ? ` - ${item.observacao}` : ''}`,
              forma_pagamento: 'PIX / Folha',
              observacao: 'Recibo oficial de quitação emitido pelo Relatório de Comissões.',
            })
          }
        } catch (recErr) {
          console.warn('Nota: Recibo não gerado automaticamente:', recErr)
        }
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao alterar status',
        description: error?.message || 'Não foi possível atualizar o status no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setAtualizandoStatusId(null)
    }
  }

  // Visualizar / Imprimir recibo
  const handleVerRecibo = async (item: Comissao) => {
    try {
      let rec = await recibosService.buscarPorReferencia(item.id)
      if (!rec) {
        const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
        const colabNome = colab ? colab.nome : 'Colaborador'
        rec = await recibosService.criar({
          tipo: 'Vinculado',
          origem: 'Comissão',
          natureza: 'Saída',
          referencia_id: item.id,
          nome_pessoa: colabNome,
          documento: '',
          valor: item.valor_comissao,
          data: item.data || new Date().toISOString(),
          descricao: `Pagamento de comissão referente a ${item.tipo}${item.observacao ? ` - ${item.observacao}` : ''}`,
          forma_pagamento: 'PIX / Folha',
          observacao: 'Recibo de quitação de comissão.',
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível carregar o recibo desta comissão.',
        variant: 'destructive',
      })
    }
  }

  // Totais do Período
  const totalGeralComissoes = useMemo(() => {
    return comissoes.reduce((acc, c) => acc + (c.valor_comissao || 0), 0)
  }, [comissoes])

  const totalGeralVendas = useMemo(() => {
    return comissoes.reduce((acc, c) => acc + (c.valor_venda || 0), 0)
  }, [comissoes])

  const totalPago = useMemo(() => {
    return comissoes
      .filter((c) => c.status === 'Pago')
      .reduce((acc, c) => acc + (c.valor_comissao || 0), 0)
  }, [comissoes])

  const totalPendente = useMemo(() => {
    return comissoes
      .filter((c) => c.status !== 'Pago')
      .reduce((acc, c) => acc + (c.valor_comissao || 0), 0)
  }, [comissoes])

  const qtdPagas = useMemo(() => {
    return comissoes.filter((c) => c.status === 'Pago').length
  }, [comissoes])

  const qtdPendentes = useMemo(() => {
    return comissoes.filter((c) => c.status !== 'Pago').length
  }, [comissoes])

  // Estrutura do breakdown por colaborador no período
  interface BreakdownColaborador {
    colaborador: Colaborador
    vendaCurso: number
    vendaTreinamento: number
    indicacaoCliente: number
    vendaServicoContabil: number
    totalComissao: number
    totalVendas: number
    totalPago: number
    totalPendente: number
    quantidade: number
  }

  const breakdownPorColaborador = useMemo<BreakdownColaborador[]>(() => {
    const mapa = new Map<
      string,
      {
        vendaCurso: number
        vendaTreinamento: number
        indicacaoCliente: number
        vendaServicoContabil: number
        totalComissao: number
        totalVendas: number
        totalPago: number
        totalPendente: number
        quantidade: number
      }
    >()

    comissoes.forEach((c) => {
      const colabId = c.colaborador
      const atual = mapa.get(colabId) || {
        vendaCurso: 0,
        vendaTreinamento: 0,
        indicacaoCliente: 0,
        vendaServicoContabil: 0,
        totalComissao: 0,
        totalVendas: 0,
        totalPago: 0,
        totalPendente: 0,
        quantidade: 0,
      }

      const valorComissao = c.valor_comissao || 0
      const valorVenda = c.valor_venda || 0

      if (c.tipo === 'Venda de Curso') atual.vendaCurso += valorComissao
      else if (c.tipo === 'Venda de Treinamento') atual.vendaTreinamento += valorComissao
      else if (c.tipo === 'Indicação de Cliente') atual.indicacaoCliente += valorComissao
      else if (c.tipo === 'Venda de Serviço Contábil') atual.vendaServicoContabil += valorComissao

      atual.totalComissao += valorComissao
      atual.totalVendas += valorVenda
      atual.quantidade += 1

      if (c.status === 'Pago') {
        atual.totalPago += valorComissao
      } else {
        atual.totalPendente += valorComissao
      }

      mapa.set(colabId, atual)
    })

    const lista: BreakdownColaborador[] = []
    mapa.forEach((val, colabId) => {
      const colab = colaboradoresMap.get(colabId)
      if (colab) {
        lista.push({
          colaborador: colab,
          ...val,
        })
      }
    })

    // Ordenar do maior total geral de comissão para o menor
    return lista.sort((a, b) => b.totalComissao - a.totalComissao)
  }, [comissoes, colaboradoresMap])

  // Totais por tipo de comissão somando todos os colaboradores
  const totaisPorTipo = useMemo(() => {
    const res = {
      vendaCurso: 0,
      vendaTreinamento: 0,
      indicacaoCliente: 0,
      vendaServicoContabil: 0,
    }
    comissoes.forEach((c) => {
      const valor = c.valor_comissao || 0
      if (c.tipo === 'Venda de Curso') res.vendaCurso += valor
      else if (c.tipo === 'Venda de Treinamento') res.vendaTreinamento += valor
      else if (c.tipo === 'Indicação de Cliente') res.indicacaoCliente += valor
      else if (c.tipo === 'Venda de Serviço Contábil') res.vendaServicoContabil += valor
    })
    return res
  }, [comissoes])

  // Filtragem da tabela de comissões
  const comissoesFiltradas = useMemo(() => {
    return comissoes.filter((c) => {
      // Filtro Colaborador
      if (filtroColaborador !== 'todos' && c.colaborador !== filtroColaborador) {
        return false
      }
      // Filtro Tipo
      if (filtroTipo !== 'todos' && c.tipo !== filtroTipo) {
        return false
      }
      // Filtro Status
      if (filtroStatus !== 'todos') {
        const itemStatus = c.status === 'Pago' ? 'Pago' : 'Pendente'
        if (itemStatus !== filtroStatus) return false
      }
      // Busca textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const colab = c.expand?.colaborador || colaboradoresMap.get(c.colaborador)
        const matchColab = (colab?.nome || '').toLowerCase().includes(termo)
        const matchCargo = (colab?.cargo || '').toLowerCase().includes(termo)
        const matchTipo = (c.tipo || '').toLowerCase().includes(termo)
        const matchObs = (c.observacao || '').toLowerCase().includes(termo)
        const matchValor = String(c.valor_comissao || '').includes(termo)
        if (!matchColab && !matchCargo && !matchTipo && !matchObs && !matchValor) {
          return false
        }
      }
      return true
    })
  }, [comissoes, filtroColaborador, filtroTipo, filtroStatus, busca, colaboradoresMap])

  const formatarDataAmigavel = (dataIso: string) => {
    if (!dataIso) return '-'
    const [y, m, d] = dataIso.split('-')
    return `${d}/${m}/${y}`
  }

  const getTipoBadge = (tipo: TipoComissao) => {
    switch (tipo) {
      case 'Venda de Curso':
        return (
          <Badge className="bg-[#EA580C] hover:bg-[#EA580C] text-white font-medium text-[11px]">
            Venda de Curso
          </Badge>
        )
      case 'Venda de Treinamento':
        return (
          <Badge className="bg-[#00A3A1] hover:bg-[#00A3A1] text-white font-medium text-[11px]">
            Venda de Treinamento
          </Badge>
        )
      case 'Indicação de Cliente':
        return (
          <Badge className="bg-[#7C3AED] hover:bg-[#7C3AED] text-white font-medium text-[11px]">
            Indicação de Cliente
          </Badge>
        )
      case 'Venda de Serviço Contábil':
        return (
          <Badge className="bg-[#0F4C81] hover:bg-[#0F4C81] text-white font-medium text-[11px]">
            Serviço Contábil
          </Badge>
        )
      default:
        return <Badge variant="outline">{tipo}</Badge>
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px]">
        <Loader2 className="h-9 w-9 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-600">
          Carregando relatório de comissões por período...
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Buscando registros e consolidando totais por colaborador
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. SELETOR DE PERÍODO & CABEÇALHO */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-[#E5E9F0] shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center shrink-0">
              <Percent className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                  Relatório de Comissões por Período
                </h2>
                {atualizando && (
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-slate-50 text-slate-500 border-slate-200"
                  >
                    <Loader2 className="h-3 w-3 animate-spin mr-1" />
                    Atualizando
                  </Badge>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Fechamento de comissões por colaborador, tipo de venda/indicação e controle de
                quitação
              </p>
            </div>
          </div>

          {/* Atalhos Rápidos de Período (Mês Atual, Mês Anterior, Ano Atual) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant={atalhoAtivo === 'mes_atual' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('mes_atual')}
              className={
                atalhoAtivo === 'mes_atual'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-3 font-medium'
                  : 'text-xs h-8 px-3 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Mês Atual
            </Button>
            <Button
              type="button"
              variant={atalhoAtivo === 'mes_anterior' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('mes_anterior')}
              className={
                atalhoAtivo === 'mes_anterior'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-3 font-medium'
                  : 'text-xs h-8 px-3 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Mês Anterior
            </Button>
            <Button
              type="button"
              variant={atalhoAtivo === 'ano_atual' ? 'default' : 'outline'}
              size="sm"
              onClick={() => aplicarAtalho('ano_atual')}
              className={
                atalhoAtivo === 'ano_atual'
                  ? 'bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-8 px-3 font-medium'
                  : 'text-xs h-8 px-3 text-slate-600 border-[#E5E9F0] hover:bg-slate-50'
              }
            >
              Ano Atual
            </Button>
          </div>
        </div>

        {/* Inputs de Data Inicial e Final */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <Label
                htmlFor="dataInicioComissao"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap flex items-center gap-1.5"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-[#0F4C81]" />
                Data Inicial:
              </Label>
              <Input
                id="dataInicioComissao"
                type="date"
                value={dataInicio}
                onChange={(e) => {
                  setDataInicio(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="w-36 h-8 text-xs bg-slate-50/70 border-[#E5E9F0]"
              />
            </div>

            <span className="text-slate-400 text-xs hidden sm:inline">&agrave;</span>

            <div className="flex items-center gap-2">
              <Label
                htmlFor="dataFimComissao"
                className="text-xs font-semibold text-slate-700 whitespace-nowrap flex items-center gap-1.5"
              >
                <CalendarIcon className="h-3.5 w-3.5 text-[#00A3A1]" />
                Data Final:
              </Label>
              <Input
                id="dataFimComissao"
                type="date"
                value={dataFim}
                onChange={(e) => {
                  setDataFim(e.target.value)
                  setAtalhoAtivo('personalizado')
                }}
                className="w-36 h-8 text-xs bg-slate-50/70 border-[#E5E9F0]"
              />
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={() => carregarDados()}
              className="h-8 text-xs border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
              title="Recarregar relatório"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 mr-1.5 text-slate-500 ${atualizando ? 'animate-spin' : ''}`}
              />
              Filtrar
            </Button>
          </div>

          <Badge
            variant="outline"
            className="w-fit bg-[#0F4C81]/5 text-[#0F4C81] border-[#0F4C81]/20 font-medium text-[11px] py-1 px-3"
          >
            Intervalo: {formatarDataAmigavel(dataInicio)} a {formatarDataAmigavel(dataFim)}
          </Badge>
        </div>
      </div>

      {/* 2. CARDS DE RESUMO (Total Geral, Total Pendente, Total Pago, Quantidade de Comissões) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Geral de Comissões */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#00A3A1] hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Total Geral do Período
              </p>
              <CardTitle className="text-2xl font-bold text-[#00A3A1] mt-1">
                {formatarMoeda(totalGeralComissoes)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Percent className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2 mt-0.5">
              <span>Volume Vendas Gerador:</span>
              <span className="font-semibold text-slate-700">
                {formatarMoeda(totalGeralVendas)}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Total Pendente */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-amber-500 hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider">
                Total Pendente
              </p>
              <CardTitle className="text-2xl font-bold text-amber-600 mt-1">
                {formatarMoeda(totalPendente)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Clock className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2 mt-0.5">
              <span>Aguardando pagamento:</span>
              <span className="font-semibold text-amber-700">
                {qtdPendentes} {qtdPendentes === 1 ? 'comissão' : 'comissões'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Total Pago */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-emerald-600 hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                Total Pago
              </p>
              <CardTitle className="text-2xl font-bold text-emerald-600 mt-1">
                {formatarMoeda(totalPago)}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2 mt-0.5">
              <span>Quitadas no período:</span>
              <span className="font-semibold text-emerald-700">
                {qtdPagas} {qtdPagas === 1 ? 'comissão' : 'comissões'}
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Quantidade de Comissões e Equipe */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#0F4C81] hover:shadow-sm transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <div>
              <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                Qtd. de Comissões
              </p>
              <CardTitle className="text-2xl font-bold text-[#0F4C81] mt-1">
                {comissoes.length}
              </CardTitle>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-between text-xs text-slate-500 border-t border-slate-100 pt-2 mt-0.5">
              <span>Colaboradores comissionados:</span>
              <span className="font-semibold text-[#0F4C81]">
                {breakdownPorColaborador.length} membros
              </span>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. SEÇÃO "COMISSÕES POR COLABORADOR" (Breakdown por tipo + Total Geral de cada colaborador) */}
      <Card className="border-[#E5E9F0] bg-white shadow-sm overflow-hidden">
        <CardHeader className="p-5 border-b border-slate-100 bg-slate-50/50">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                  <Award className="h-4 w-4" />
                </div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Comissões por Colaborador & Tipo
                </CardTitle>
              </div>
              <CardDescription className="text-xs text-slate-500 mt-1">
                Breakdown por tipo de comissão (Curso, Treinamento, Indicação e Serviço Contábil) e
                total geral por colaborador
              </CardDescription>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <span className="text-xs font-semibold text-slate-600 bg-white px-3 py-1.5 rounded-lg border border-[#E5E9F0]">
                {breakdownPorColaborador.length}{' '}
                {breakdownPorColaborador.length === 1 ? 'colaborador' : 'colaboradores'} no período
              </span>
            </div>
          </div>
        </CardHeader>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-3 px-4 text-left">Colaborador / Setor</th>
                <th className="py-3 px-3 text-right text-[#EA580C]">Venda de Curso</th>
                <th className="py-3 px-3 text-right text-[#00A3A1]">Venda de Treinamento</th>
                <th className="py-3 px-3 text-right text-[#7C3AED]">Indicação Cliente</th>
                <th className="py-3 px-3 text-right text-[#0F4C81]">Serviço Contábil</th>
                <th className="py-3 px-4 text-right text-slate-900 font-bold">
                  Total Geral Colaborador
                </th>
                <th className="py-3 px-3 text-right text-emerald-700">Pago</th>
                <th className="py-3 px-3 text-right text-amber-700">Pendente</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {breakdownPorColaborador.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-slate-400">
                    <Percent className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-400" />
                    Nenhuma comissão registrada no período de {formatarDataAmigavel(
                      dataInicio,
                    )} a{' '}
                    {formatarDataAmigavel(dataFim)}.
                  </td>
                </tr>
              ) : (
                breakdownPorColaborador.map((b, idx) => (
                  <tr key={b.colaborador.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Colaborador */}
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="flex items-center gap-2.5">
                        <div className="h-7 w-7 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-[11px] uppercase shrink-0">
                          {b.colaborador.nome.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {b.colaborador.nome}
                            <span className="ml-2 text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                              #{idx + 1}
                            </span>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {b.colaborador.cargo} &bull; {b.colaborador.setor}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Venda de Curso */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700">
                      {b.vendaCurso > 0 ? (
                        <span className="text-[#EA580C] font-semibold">
                          {formatarMoeda(b.vendaCurso)}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Venda de Treinamento */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700">
                      {b.vendaTreinamento > 0 ? (
                        <span className="text-[#00A3A1] font-semibold">
                          {formatarMoeda(b.vendaTreinamento)}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Indicação de Cliente */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700">
                      {b.indicacaoCliente > 0 ? (
                        <span className="text-[#7C3AED] font-semibold">
                          {formatarMoeda(b.indicacaoCliente)}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Serviço Contábil */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium text-slate-700">
                      {b.vendaServicoContabil > 0 ? (
                        <span className="text-[#0F4C81] font-semibold">
                          {formatarMoeda(b.vendaServicoContabil)}
                        </span>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Total Geral do Colaborador */}
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <span className="font-bold text-slate-900 text-sm">
                        {formatarMoeda(b.totalComissao)}
                      </span>
                      <span className="block text-[10px] text-slate-400 font-normal">
                        {b.quantidade} {b.quantidade === 1 ? 'comissão' : 'comissões'} &bull;{' '}
                        {formatarMoeda(b.totalVendas)} vendas
                      </span>
                    </td>

                    {/* Pago */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-emerald-600 font-medium">
                      {b.totalPago > 0 ? (
                        formatarMoeda(b.totalPago)
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Pendente */}
                    <td className="py-3.5 px-3 text-right whitespace-nowrap text-amber-600 font-medium">
                      {b.totalPendente > 0 ? (
                        formatarMoeda(b.totalPendente)
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* Linha de Total Geral Somando Todos os Colaboradores */}
            {breakdownPorColaborador.length > 0 && (
              <tfoot className="bg-slate-50 font-bold border-t-2 border-[#E5E9F0] text-slate-800">
                <tr>
                  <td className="py-3.5 px-4">TOTAL GERAL DO PERÍODO</td>
                  <td className="py-3.5 px-3 text-right text-[#EA580C] text-sm">
                    {formatarMoeda(totaisPorTipo.vendaCurso)}
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#00A3A1] text-sm">
                    {formatarMoeda(totaisPorTipo.vendaTreinamento)}
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#7C3AED] text-sm">
                    {formatarMoeda(totaisPorTipo.indicacaoCliente)}
                  </td>
                  <td className="py-3.5 px-3 text-right text-[#0F4C81] text-sm">
                    {formatarMoeda(totaisPorTipo.vendaServicoContabil)}
                  </td>
                  <td className="py-3.5 px-4 text-right text-slate-900 text-base">
                    {formatarMoeda(totalGeralComissoes)}
                  </td>
                  <td className="py-3.5 px-3 text-right text-emerald-700 text-sm">
                    {formatarMoeda(totalPago)}
                  </td>
                  <td className="py-3.5 px-3 text-right text-amber-700 text-sm">
                    {formatarMoeda(totalPendente)}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Card>

      {/* 4. FILTROS & LISTAGEM DETALHADA DAS COMISSÕES DO PERÍODO COM TOGGLE PAGO/PENDENTE */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por colaborador, tipo de comissão, cargo ou observação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro por Colaborador */}
              <Select value={filtroColaborador} onValueChange={setFiltroColaborador}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Colaboradores
                  </SelectItem>
                  {colaboradores.map((colab) => (
                    <SelectItem key={colab.id} value={colab.id} className="text-xs">
                      {colab.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtro por Tipo */}
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo de Comissão" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Tipos
                  </SelectItem>
                  {TIPOS_COMISSAO.map((tp) => (
                    <SelectItem key={tp} value={tp} className="text-xs">
                      {tp}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtro por Status */}
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[140px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Status
                  </SelectItem>
                  <SelectItem value="Pendente" className="text-xs">
                    Pendentes
                  </SelectItem>
                  <SelectItem value="Pago" className="text-xs">
                    Pagos
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Lançamentos */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="p-4 border-b border-[#E5E9F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <FileText className="h-4 w-4 text-[#0F4C81]" />
              Listagem de Comissões do Período ({comissoesFiltradas.length} encontradas)
            </h3>
            <p className="text-[11px] text-slate-500">
              Clique no botão de status para alternar entre Pago e Pendente e controlar as baixas
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="py-2.5 px-3 text-left w-24">Data</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[180px]">Colaborador</th>
                <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor Venda</th>
                <th className="py-2.5 px-3 text-center w-20 whitespace-nowrap">%</th>
                <th className="py-2.5 px-3 text-right text-slate-900 font-bold w-24 whitespace-nowrap">
                  Comissão
                </th>
                <th className="py-2.5 px-3 text-center w-28">Status / Quitação</th>
                <th className="py-2.5 px-3 text-left min-w-[120px]">Observação</th>
                <th className="py-2.5 px-3 text-right w-24">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9F0]">
              {comissoesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-slate-400">
                    <Percent className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-400" />
                    Nenhuma comissão encontrada para os filtros aplicados.
                  </td>
                </tr>
              ) : (
                comissoesFiltradas.map((item) => {
                  const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
                  const isPago = item.status === 'Pago'
                  const isAtualizandoEste = atualizandoStatusId === item.id

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Data */}
                      <td className="py-2.5 px-3 font-medium text-slate-600 whitespace-nowrap">
                        {formatarData(item.data)}
                      </td>

                      {/* Colaborador */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-[11px] uppercase shrink-0">
                            {colab?.nome ? colab.nome.charAt(0) : '?'}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 leading-snug">
                              {colab ? colab.nome : 'Colaborador não identificado'}
                            </p>
                            <span className="text-[11px] text-slate-400 block">
                              {colab?.cargo || 'Setor não informado'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Tipo */}
                      <td className="py-2.5 px-3 whitespace-nowrap">{getTipoBadge(item.tipo)}</td>

                      {/* Valor Venda */}
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 whitespace-nowrap text-xs">
                        {formatarMoeda(item.valor_venda)}
                      </td>

                      {/* % */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {item.percentual !== null &&
                        item.percentual !== undefined &&
                        item.percentual > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold text-[11px]">
                            {item.percentual}%
                          </span>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Fixo</span>
                        )}
                      </td>

                      {/* Valor Comissão */}
                      <td className="py-2.5 px-3 text-right font-bold text-[#00A3A1] whitespace-nowrap text-xs sm:text-sm">
                        {formatarMoeda(item.valor_comissao)}
                      </td>

                      {/* Status com Botão / Toggle */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={isAtualizandoEste}
                          onClick={() => handleAlternarStatus(item)}
                          className={`h-7 px-2 rounded-full text-xs font-semibold border transition-all ${
                            isPago
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 hover:bg-emerald-100'
                              : 'bg-amber-50 text-amber-700 border-amber-300 hover:bg-amber-100'
                          }`}
                          title={`Clique para alternar para ${isPago ? 'Pendente' : 'Pago'}`}
                        >
                          {isAtualizandoEste ? (
                            <Loader2 className="h-3 w-3 animate-spin mr-1" />
                          ) : isPago ? (
                            <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                          ) : (
                            <Clock className="h-3 w-3 mr-1 text-amber-600" />
                          )}
                          {isPago ? 'Pago' : 'Pendente'}
                        </Button>
                      </td>

                      {/* Observação */}
                      <td className="py-2.5 px-3 text-slate-500 break-words">
                        {item.observacao ? (
                          <span title={item.observacao} className="leading-snug block">
                            {item.observacao}
                          </span>
                        ) : (
                          <span className="text-slate-300 italic">-</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleVerRecibo(item)}
                          className="h-7 px-2 text-[11px] text-[#0F4C81] bg-blue-50/70 border-blue-200 hover:bg-blue-100 font-semibold shrink-0"
                          title="Visualizar e Imprimir Recibo oficial"
                        >
                          <FileText className="h-3 w-3 mr-1" />
                          Recibo
                        </Button>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />
    </div>
  )
}
