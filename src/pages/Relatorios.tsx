import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  FileText,
  Printer,
  FileDown,
  RefreshCw,
  Calendar,
  Filter,
  DollarSign,
  Handshake,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Users,
  Building2,
  Loader2,
  Layers,
  ArrowUpCircle,
  ArrowDownCircle,
  FileSpreadsheet,
} from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useRealtime } from '@/hooks/use-realtime'
import { contasPagarService, contasReceberService } from '@/services/financeiro'
import { acordosService } from '@/services/acordos'
import { devedoresService } from '@/services/devedores'
import { exportarRelatorioTabularPdf } from '@/lib/pdfRelatoriosTabulares'
import {
  formatarMoeda,
  formatarData,
  SETORES,
  type AcordoRenegociacao,
  type ContaPagar,
  type ContaReceber,
  type Devedor,
  type Setor,
} from '@/types/financeiro'

type TabRelatorio = 'renegociacoes' | 'contas_receber' | 'contas_pagar' | 'devedores'

export default function Relatorios() {
  const { toast } = useToast()
  const { emitente } = useConfiguracoes()
  const { selectedMonth } = useMonthFilter()

  // Aba ativa
  const [activeTab, setActiveTab] = useState<TabRelatorio>('renegociacoes')

  // Intervalo de datas padrão (baseado no mês selecionado)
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

  // Filtros Globais / Período
  const [dataInicio, setDataInicio] = useState<string>(defaultDates.inicio)
  const [dataFim, setDataFim] = useState<string>(defaultDates.fim)

  // Filtros Específicos por Relatório
  const [filtroStatusReneg, setFiltroStatusReneg] = useState<string>('todos')
  const [filtroStatusCR, setFiltroStatusCR] = useState<string>('todos')
  const [filtroSetorCR, setFiltroSetorCR] = useState<string>('todos')
  const [filtroStatusCP, setFiltroStatusCP] = useState<string>('todos')
  const [filtroSetorCP, setFiltroSetorCP] = useState<string>('todos')
  const [filtroStatusDev, setFiltroStatusDev] = useState<string>('todos')

  // Dados carregados
  const [acordos, setAcordos] = useState<AcordoRenegociacao[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [devedores, setDevedores] = useState<Devedor[]>([])

  const [loading, setLoading] = useState<boolean>(true)
  const [atualizando, setAtualizando] = useState<boolean>(false)
  const [exportandoPdf, setExportandoPdf] = useState<boolean>(false)

  // Sincroniza período ao mudar mês global
  useEffect(() => {
    const [y, m] = selectedMonth.split('-').map(Number)
    const year = y || 2026
    const month = m || 9
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
    setDataInicio(`${year}-${String(month).padStart(2, '0')}-01`)
    setDataFim(`${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`)
  }, [selectedMonth])

  // Função principal de carregamento
  const carregarDados = useCallback(async () => {
    if (!dataInicio || !dataFim) return
    setAtualizando(true)
    try {
      const pbFilter = `data_vencimento >= '${dataInicio} 00:00:00.000Z' && data_vencimento <= '${dataFim} 23:59:59.999Z'`

      const [acordosList, crList, cpList, devList] = await Promise.all([
        acordosService.listar(),
        contasReceberService.listar({ filter: pbFilter }),
        contasPagarService.listar({ filter: pbFilter }),
        devedoresService.listar(),
      ])

      setAcordos(acordosList)
      setContasReceber(crList)
      setContasPagar(cpList)
      setDevedores(devList)
    } catch (err) {
      console.error('Erro ao buscar dados dos relatórios:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível buscar as informações para os relatórios.',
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

  // Subscrições em tempo real
  useRealtime<AcordoRenegociacao>('acordos_renegociacao', () => carregarDados())
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())
  useRealtime<ContaPagar>('contas_pagar', () => carregarDados())
  useRealtime<Devedor>('devedores', () => carregarDados())

  // Formatação de período para cabeçalho
  const periodoStrAmigavel = useMemo(() => {
    if (!dataInicio || !dataFim) return '-'
    const formatarIso = (iso: string) => {
      const [y, m, d] = iso.split('-')
      return `${d}/${m}/${y}`
    }
    return `${formatarIso(dataInicio)} a ${formatarIso(dataFim)}`
  }, [dataInicio, dataFim])

  // =========================================================================
  // 1. RELATÓRIO DE RENEGOCIAÇÕES (Filtrado por data do acordo ou created + status)
  // =========================================================================
  const acordosFiltrados = useMemo(() => {
    return acordos.filter((ac) => {
      const dataRef = (ac.data_acordo || ac.created || '').slice(0, 10)
      if (dataRef && (dataRef < dataInicio || dataRef > dataFim)) {
        return false
      }
      if (filtroStatusReneg !== 'todos' && ac.status !== filtroStatusReneg) {
        return false
      }
      return true
    })
  }, [acordos, dataInicio, dataFim, filtroStatusReneg])

  const totaisRenegociacoes = useMemo(() => {
    const totalRenegociado = acordosFiltrados.reduce(
      (sum, a) => sum + Number(a.valor_renegociado || 0),
      0,
    )
    const totalOriginal = acordosFiltrados.reduce(
      (sum, a) => sum + Number(a.valor_total_original || 0),
      0,
    )
    const totalEntrada = acordosFiltrados.reduce((sum, a) => sum + Number(a.valor_entrada || 0), 0)
    const totalParcelas = acordosFiltrados.reduce(
      (sum, a) => sum + Number(a.numero_parcelas || 0),
      0,
    )
    return {
      quantidade: acordosFiltrados.length,
      totalRenegociado,
      totalOriginal,
      totalEntrada,
      totalParcelas,
    }
  }, [acordosFiltrados])

  // =========================================================================
  // 2. RELATÓRIO DE CONTAS A RECEBER (Período de vencimento + status + setor)
  // =========================================================================
  const contasReceberFiltradas = useMemo(() => {
    return contasReceber.filter((c) => {
      if (filtroStatusCR !== 'todos' && c.status !== filtroStatusCR) {
        return false
      }
      if (filtroSetorCR !== 'todos' && c.setor !== filtroSetorCR) {
        return false
      }
      return true
    })
  }, [contasReceber, filtroStatusCR, filtroSetorCR])

  const totaisContasReceber = useMemo(() => {
    const totalValor = contasReceberFiltradas.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const totalRecebido = contasReceberFiltradas.reduce((sum, c) => {
      if (c.status === 'recebido') {
        const valRec =
          c.valor_recebido !== undefined && c.valor_recebido !== null
            ? Number(c.valor_recebido)
            : Number(c.valor || 0)
        return sum + valRec
      }
      if (
        c.total_recebido !== undefined &&
        c.total_recebido !== null &&
        Number(c.total_recebido) > 0
      ) {
        return sum + Number(c.total_recebido)
      }
      return sum
    }, 0)
    const totalPendente = contasReceberFiltradas
      .filter((c) => (c.status || 'pendente') === 'pendente')
      .reduce((sum, c) => {
        const saldo =
          c.saldo_restante !== undefined && c.saldo_restante !== null
            ? Number(c.saldo_restante)
            : Number(c.valor || 0)
        return sum + saldo
      }, 0)
    const totalRenegociada = contasReceberFiltradas
      .filter((c) => c.status === 'renegociada')
      .reduce((sum, c) => sum + Number(c.valor || 0), 0)

    return {
      quantidade: contasReceberFiltradas.length,
      totalValor,
      totalRecebido,
      totalPendente,
      totalRenegociada,
    }
  }, [contasReceberFiltradas])

  // =========================================================================
  // 3. RELATÓRIO DE CONTAS A PAGAR (Período de vencimento + status + setor)
  // =========================================================================
  const contasPagarFiltradas = useMemo(() => {
    return contasPagar.filter((c) => {
      if (filtroStatusCP !== 'todos' && c.status !== filtroStatusCP) {
        return false
      }
      if (filtroSetorCP !== 'todos' && c.setor !== filtroSetorCP) {
        return false
      }
      return true
    })
  }, [contasPagar, filtroStatusCP, filtroSetorCP])

  const totaisContasPagar = useMemo(() => {
    const totalValor = contasPagarFiltradas.reduce((sum, c) => sum + Number(c.valor || 0), 0)
    const totalPago = contasPagarFiltradas
      .filter((c) => c.status === 'pago')
      .reduce((sum, c) => {
        const valPago =
          c.valor_pago !== undefined && c.valor_pago !== null
            ? Number(c.valor_pago)
            : Number(c.valor || 0)
        return sum + valPago
      }, 0)
    const totalPendente = contasPagarFiltradas
      .filter((c) => (c.status || 'pendente') === 'pendente')
      .reduce((sum, c) => sum + Number(c.valor || 0), 0)

    return {
      quantidade: contasPagarFiltradas.length,
      totalValor,
      totalPago,
      totalPendente,
    }
  }, [contasPagarFiltradas])

  // =========================================================================
  // 4. RELATÓRIO DE DEVEDORES (Status)
  // =========================================================================
  const devedoresFiltrados = useMemo(() => {
    return devedores.filter((d) => {
      if (filtroStatusDev !== 'todos' && d.status !== filtroStatusDev) {
        return false
      }
      return true
    })
  }, [devedores, filtroStatusDev])

  const totaisDevedores = useMemo(() => {
    const totalAberto = devedoresFiltrados.reduce(
      (sum, d) => sum + Number(d.valor_em_aberto || 0),
      0,
    )
    const totalGeral = devedoresFiltrados.reduce((sum, d) => sum + Number(d.valor_total || 0), 0)
    const totalParcelasAberto = devedoresFiltrados.reduce(
      (sum, d) => sum + Number(d.parcelas_em_aberto || 0),
      0,
    )

    // Valor em atraso: devedores cujo status seja 'Em atraso' ou vencimento < hoje com valor aberto > 0
    const hojeIso = new Date().toISOString().slice(0, 10)
    const totalAtraso = devedoresFiltrados
      .filter((d) => {
        if (d.status === 'Em atraso') return true
        if (d.data_vencimento && d.data_vencimento.slice(0, 10) < hojeIso) {
          return Number(d.valor_em_aberto || 0) > 0
        }
        return false
      })
      .reduce((sum, d) => sum + Number(d.valor_em_aberto || 0), 0)

    return {
      quantidade: devedoresFiltrados.length,
      totalAberto,
      totalAtraso,
      totalGeral,
      totalParcelasAberto,
    }
  }, [devedoresFiltrados])

  // Impressão nativa do navegador (@media print)
  const handleImprimir = () => {
    window.print()
  }

  // Exportar para PDF estilizado via html2canvas + jsPDF
  const handleExportarPdf = async () => {
    setExportandoPdf(true)
    try {
      let config: {
        tituloRelatorio: string
        subtitulo: string
        tabelaElementId: string
        nomeArquivoBase: string
        orientacao?: 'portrait' | 'landscape'
      }

      switch (activeTab) {
        case 'renegociacoes':
          config = {
            tituloRelatorio: 'Relatório de Renegociações de Dívidas',
            subtitulo: `Acordos firmados no período de ${periodoStrAmigavel} &bull; Total de ${totaisRenegociacoes.quantidade} acordo(s)`,
            tabelaElementId: 'tabela-relatorio-renegociacoes',
            nomeArquivoBase: 'Relatorio_Renegociacoes',
            orientacao: 'landscape',
          }
          break
        case 'contas_receber':
          config = {
            tituloRelatorio: 'Relatório de Contas a Receber',
            subtitulo: `Lançamentos a receber com vencimento de ${periodoStrAmigavel} &bull; Total: ${formatarMoeda(totaisContasReceber.totalValor)}`,
            tabelaElementId: 'tabela-relatorio-contas-receber',
            nomeArquivoBase: 'Relatorio_Contas_Receber',
            orientacao: 'landscape',
          }
          break
        case 'contas_pagar':
          config = {
            tituloRelatorio: 'Relatório de Contas a Pagar',
            subtitulo: `Lançamentos a pagar com vencimento de ${periodoStrAmigavel} &bull; Total: ${formatarMoeda(totaisContasPagar.totalValor)}`,
            tabelaElementId: 'tabela-relatorio-contas-pagar',
            nomeArquivoBase: 'Relatorio_Contas_Pagar',
            orientacao: 'landscape',
          }
          break
        case 'devedores':
          config = {
            tituloRelatorio: 'Relatório Consolidado de Devedores',
            subtitulo: `Posição financeira da carteira de devedores &bull; ${totaisDevedores.quantidade} devedor(es) cadastrado(s)`,
            tabelaElementId: 'tabela-relatorio-devedores',
            nomeArquivoBase: 'Relatorio_Devedores',
            orientacao: 'landscape',
          }
          break
      }

      await exportarRelatorioTabularPdf({
        ...config,
        periodoStr: activeTab === 'devedores' ? undefined : periodoStrAmigavel,
        emitente,
      })

      toast({
        title: 'PDF exportado com sucesso',
        description: 'O download do relatório foi concluído.',
      })
    } catch (err) {
      console.error('Erro ao exportar PDF do relatório:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o arquivo PDF. Tente novamente.',
        variant: 'destructive',
      })
    } finally {
      setExportandoPdf(false)
    }
  }

  // Estilos de badge
  const badgeStatusAcordo = (status: string) => {
    switch (status) {
      case 'Ativo':
        return 'bg-blue-100 text-blue-800 border-blue-300 font-bold'
      case 'Em atraso':
        return 'bg-rose-500 text-white font-extrabold'
      case 'Concluído':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
      case 'Cancelado':
        return 'bg-slate-200 text-slate-700 font-medium'
      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  const badgeStatusConta = (status: string) => {
    switch (status) {
      case 'recebido':
      case 'pago':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
      case 'renegociada':
        return 'bg-purple-100 text-purple-800 border-purple-300 font-bold'
      case 'pendente':
      default:
        return 'bg-amber-100 text-amber-900 border-amber-300 font-semibold'
    }
  }

  const badgeStatusDevedor = (status: string) => {
    switch (status) {
      case 'Em atraso':
        return 'bg-rose-500 text-white font-extrabold'
      case 'Negociando':
        return 'bg-blue-100 text-blue-800 border-blue-300 font-bold'
      case 'Pago/Quitado':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
      case 'Em aberto':
      default:
        return 'bg-amber-100 text-amber-900 border-amber-300 font-semibold'
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[450px]">
        <Loader2 className="h-9 w-9 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm font-medium text-slate-600">Carregando módulo de relatórios...</p>
        <p className="text-xs text-slate-400 mt-1">Consolidando bases financeiras Infolegis</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* CABEÇALHO DO MÓDULO DE RELATÓRIOS (Não impresso no modo print seletivo) */}
      <div className="bg-white p-5 sm:p-6 rounded-xl border border-[#E5E9F0] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
        <div className="flex items-start sm:items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
            <FileText className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Área de Relatórios Financeiros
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
              Consolidação de Renegociações, Contas a Receber, Contas a Pagar e Devedores com
              impressão e exportação PDF
            </p>
          </div>
        </div>

        {/* Botões de Ação Principais */}
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={carregarDados}
            disabled={atualizando}
            className="h-9 text-xs border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 mr-1.5 text-slate-500 ${atualizando ? 'animate-spin' : ''}`}
            />
            Atualizar
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleImprimir}
            className="h-9 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-700 border-slate-300 shadow-2xs"
          >
            <Printer className="h-3.5 w-3.5 mr-1.5 text-slate-600" />
            Imprimir
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleExportarPdf}
            disabled={exportandoPdf}
            className="h-9 text-xs font-bold bg-[#0F4C81] hover:bg-[#0C3D68] text-white shadow-sm"
          >
            {exportandoPdf ? (
              <>
                <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                Exportando...
              </>
            ) : (
              <>
                <FileDown className="h-3.5 w-3.5 mr-1.5" />
                Exportar PDF
              </>
            )}
          </Button>
        </div>
      </div>

      {/* ÁREA EM ABAS */}
      <Tabs
        value={activeTab}
        onValueChange={(val) => setActiveTab(val as TabRelatorio)}
        className="w-full space-y-5"
      >
        <TabsList className="bg-slate-100 p-1 rounded-xl h-auto flex flex-wrap gap-1 border border-[#E5E9F0] print:hidden">
          <TabsTrigger
            value="renegociacoes"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white font-bold text-xs py-2 px-3.5 rounded-lg flex items-center gap-1.5"
          >
            <Handshake className="h-3.5 w-3.5" />
            1. Relatório de Renegociações
          </TabsTrigger>
          <TabsTrigger
            value="contas_receber"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white font-bold text-xs py-2 px-3.5 rounded-lg flex items-center gap-1.5"
          >
            <ArrowUpCircle className="h-3.5 w-3.5" />
            2. Relatório de Contas a Receber
          </TabsTrigger>
          <TabsTrigger
            value="contas_pagar"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white font-bold text-xs py-2 px-3.5 rounded-lg flex items-center gap-1.5"
          >
            <ArrowDownCircle className="h-3.5 w-3.5" />
            3. Relatório de Contas a Pagar
          </TabsTrigger>
          <TabsTrigger
            value="devedores"
            className="data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white font-bold text-xs py-2 px-3.5 rounded-lg flex items-center gap-1.5"
          >
            <Users className="h-3.5 w-3.5" />
            4. Relatório de Devedores
          </TabsTrigger>
        </TabsList>

        {/* =========================================================================
            ABA 1: RELATÓRIO DE RENEGOCIAÇÕES
        ========================================================================= */}
        <TabsContent value="renegociacoes" className="space-y-4 outline-none">
          {/* Barra de Filtros */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs print:hidden">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Data Inicial:
                  </Label>
                  <Input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Data Final:
                  </Label>
                  <Input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Status do Acordo:
                  </Label>
                  <Select value={filtroStatusReneg} onValueChange={setFiltroStatusReneg}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Status
                      </SelectItem>
                      <SelectItem value="Ativo" className="text-xs">
                        Ativo
                      </SelectItem>
                      <SelectItem value="Em atraso" className="text-xs">
                        Em atraso
                      </SelectItem>
                      <SelectItem value="Concluído" className="text-xs">
                        Concluído
                      </SelectItem>
                      <SelectItem value="Cancelado" className="text-xs">
                        Cancelado
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Total de Acordos
                </span>
                <p className="text-xl font-bold text-[#0F4C81] mt-0.5">
                  {totaisRenegociacoes.quantidade}
                </p>
                <p className="text-[10px] text-slate-500">No período selecionado</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Dívida Original
                </span>
                <p className="text-lg font-bold text-slate-700 mt-0.5">
                  {formatarMoeda(totaisRenegociacoes.totalOriginal)}
                </p>
                <p className="text-[10px] text-slate-500">Valor das contas originais</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-emerald-700 uppercase block">
                  Entradas Recebidas
                </span>
                <p className="text-lg font-bold text-emerald-600 mt-0.5">
                  {formatarMoeda(totaisRenegociacoes.totalEntrada)}
                </p>
                <p className="text-[10px] text-emerald-700">Entradas negociadas</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-[#0F4C81] uppercase block">
                  Total Renegociado
                </span>
                <p className="text-xl font-extrabold text-[#0F4C81] mt-0.5">
                  {formatarMoeda(totaisRenegociacoes.totalRenegociado)}
                </p>
                <p className="text-[10px] text-slate-500">
                  {totaisRenegociacoes.totalParcelas} parcelas computadas
                </p>
              </CardContent>
            </Card>
          </div>

          {/* Tabela do Relatório */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 bg-[#0F4C81]/5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-[#0F4C81] uppercase tracking-wide">
                  Relatório de Acordos de Renegociação
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Período: <strong>{periodoStrAmigavel}</strong> &bull; Exibindo{' '}
                  {acordosFiltrados.length} registro(s)
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-white text-[#0F4C81] border-[#0F4C81]/30 text-xs font-semibold"
              >
                {totaisRenegociacoes.quantidade} acordos
              </Badge>
            </CardHeader>

            <div id="tabela-relatorio-renegociacoes" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0F4C81] text-white font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 text-left w-36">Número do Acordo</th>
                    <th className="py-2.5 px-3 text-left">Devedor</th>
                    <th className="py-2.5 px-3 text-center w-28">Data</th>
                    <th className="py-2.5 px-3 text-right w-28">Entrada</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor Total</th>
                    <th className="py-2.5 px-3 text-center w-28">Parcelas</th>
                    <th className="py-2.5 px-3 text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {acordosFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhum acordo de renegociação localizado no período com os filtros
                        selecionados.
                      </td>
                    </tr>
                  ) : (
                    acordosFiltrados.map((ac) => (
                      <tr key={ac.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-2.5 px-3 font-mono font-bold text-[#0F4C81]">
                          <span className="bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                            {ac.codigo}
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <strong className="text-slate-800 block">{ac.devedor_nome}</strong>
                          {ac.devedor_cpf_cnpj && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              Doc: {ac.devedor_cpf_cnpj}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-center text-slate-500 whitespace-nowrap">
                          {ac.data_acordo ? formatarData(ac.data_acordo) : formatarData(ac.created)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-medium text-emerald-700 whitespace-nowrap">
                          {Number(ac.valor_entrada || 0) > 0
                            ? formatarMoeda(Number(ac.valor_entrada))
                            : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-[#0F4C81] whitespace-nowrap">
                          {formatarMoeda(ac.valor_renegociado)}
                        </td>
                        <td className="py-2.5 px-3 text-center font-semibold text-slate-700 whitespace-nowrap">
                          {ac.numero_parcelas}x
                        </td>
                        <td className="py-2.5 px-3 text-center whitespace-nowrap">
                          <Badge className={badgeStatusAcordo(ac.status)}>{ac.status}</Badge>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-[#0F4C81] font-bold text-slate-800">
                  <tr>
                    <td colSpan={3} className="py-3 px-3 text-right uppercase">
                      Totais Consolidados:
                    </td>
                    <td className="py-3 px-3 text-right text-emerald-700 whitespace-nowrap">
                      {formatarMoeda(totaisRenegociacoes.totalEntrada)}
                    </td>
                    <td className="py-3 px-3 text-right text-[#0F4C81] whitespace-nowrap text-sm">
                      {formatarMoeda(totaisRenegociacoes.totalRenegociado)}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-700 whitespace-nowrap">
                      {totaisRenegociacoes.totalParcelas} parcelas
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {totaisRenegociacoes.quantidade} acordo(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* =========================================================================
            ABA 2: RELATÓRIO DE CONTAS A RECEBER
        ========================================================================= */}
        <TabsContent value="contas_receber" className="space-y-4 outline-none">
          {/* Barra de Filtros */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs print:hidden">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Vencimento Inicial:
                  </Label>
                  <Input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Vencimento Final:
                  </Label>
                  <Input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Status da Conta:
                  </Label>
                  <Select value={filtroStatusCR} onValueChange={setFiltroStatusCR}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Status
                      </SelectItem>
                      <SelectItem value="pendente" className="text-xs">
                        Pendente
                      </SelectItem>
                      <SelectItem value="recebido" className="text-xs">
                        Recebido
                      </SelectItem>
                      <SelectItem value="renegociada" className="text-xs">
                        Renegociada
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Setor:
                  </Label>
                  <Select value={filtroSetorCR} onValueChange={setFiltroSetorCR}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Setores
                      </SelectItem>
                      {Object.entries(SETORES).map(([key, item]) => (
                        <SelectItem key={key} value={key} className="text-xs">
                          {item.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Total Geral a Receber
                </span>
                <p className="text-xl font-bold text-[#0F4C81] mt-0.5">
                  {formatarMoeda(totaisContasReceber.totalValor)}
                </p>
                <p className="text-[10px] text-slate-500">
                  {totaisContasReceber.quantidade} lançamento(s)
                </p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-emerald-700 uppercase block">
                  Já Recebido
                </span>
                <p className="text-lg font-bold text-emerald-600 mt-0.5">
                  {formatarMoeda(totaisContasReceber.totalRecebido)}
                </p>
                <p className="text-[10px] text-emerald-700">Valores liquidados</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-amber-700 uppercase block">
                  Pendente em Aberto
                </span>
                <p className="text-lg font-bold text-amber-600 mt-0.5">
                  {formatarMoeda(totaisContasReceber.totalPendente)}
                </p>
                <p className="text-[10px] text-amber-700">Aguardando recebimento</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-purple-700 uppercase block">
                  Renegociado (RENEG)
                </span>
                <p className="text-lg font-bold text-purple-600 mt-0.5">
                  {formatarMoeda(totaisContasReceber.totalRenegociada)}
                </p>
                <p className="text-[10px] text-purple-700">Migrado para acordo</p>
              </CardContent>
            </Card>
          </div>

          {/* Tabela do Relatório */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 bg-[#0F4C81]/5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-[#0F4C81] uppercase tracking-wide">
                  Relatório Detalhado de Contas a Receber
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Período de Vencimento: <strong>{periodoStrAmigavel}</strong> &bull;{' '}
                  {contasReceberFiltradas.length} conta(s) encontrada(s)
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-white text-[#0F4C81] border-[#0F4C81]/30 text-xs font-semibold"
              >
                {totaisContasReceber.quantidade} itens
              </Badge>
            </CardHeader>

            <div id="tabela-relatorio-contas-receber" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0F4C81] text-white font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Cliente</th>
                    <th className="py-2.5 px-3 text-left">Descrição</th>
                    <th className="py-2.5 px-3 text-left w-36">Setor</th>
                    <th className="py-2.5 px-3 text-center w-28">Vencimento</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor</th>
                    <th className="py-2.5 px-3 text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contasReceberFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhuma conta a receber encontrada no período com os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    contasReceberFiltradas.map((c) => {
                      const nomeCli = c.expand?.cliente?.nome || c.origem || 'Não informado'
                      const setorLabel =
                        c.setor && SETORES[c.setor as Setor]?.nome
                          ? SETORES[c.setor as Setor].nome
                          : c.setor || 'Geral'

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {nomeCli}
                            {c.expand?.cliente?.cpf_cnpj && (
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {c.expand.cliente.cpf_cnpj}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <span>{c.descricao}</span>
                            {c.identificador_titulo && (
                              <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1 py-0.5 rounded ml-1.5">
                                {c.identificador_titulo}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{setorLabel}</td>
                          <td className="py-2.5 px-3 text-center text-slate-600 whitespace-nowrap">
                            {c.data_vencimento ? formatarData(c.data_vencimento) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap">
                            {formatarMoeda(c.valor)}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge className={badgeStatusConta(c.status)}>{c.status}</Badge>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-[#0F4C81] font-bold text-slate-800">
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-right uppercase">
                      Totais Consolidados:
                    </td>
                    <td className="py-3 px-3 text-right text-[#0F4C81] whitespace-nowrap text-sm">
                      {formatarMoeda(totaisContasReceber.totalValor)}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {totaisContasReceber.quantidade} conta(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* =========================================================================
            ABA 3: RELATÓRIO DE CONTAS A PAGAR
        ========================================================================= */}
        <TabsContent value="contas_pagar" className="space-y-4 outline-none">
          {/* Barra de Filtros */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs print:hidden">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Vencimento Inicial:
                  </Label>
                  <Input
                    type="date"
                    value={dataInicio}
                    onChange={(e) => setDataInicio(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Vencimento Final:
                  </Label>
                  <Input
                    type="date"
                    value={dataFim}
                    onChange={(e) => setDataFim(e.target.value)}
                    className="h-8 text-xs bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Status da Conta:
                  </Label>
                  <Select value={filtroStatusCP} onValueChange={setFiltroStatusCP}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Status
                      </SelectItem>
                      <SelectItem value="pendente" className="text-xs">
                        Pendente
                      </SelectItem>
                      <SelectItem value="pago" className="text-xs">
                        Pago
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Building2 className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Setor:
                  </Label>
                  <Select value={filtroSetorCP} onValueChange={setFiltroSetorCP}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Setores
                      </SelectItem>
                      {Object.entries(SETORES).map(([key, item]) => (
                        <SelectItem key={key} value={key} className="text-xs">
                          {item.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Total de Despesas do Período
                </span>
                <p className="text-xl font-bold text-rose-600 mt-0.5">
                  {formatarMoeda(totaisContasPagar.totalValor)}
                </p>
                <p className="text-[10px] text-slate-500">
                  {totaisContasPagar.quantidade} conta(s) a pagar
                </p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-emerald-700 uppercase block">
                  Total Pago / Quitado
                </span>
                <p className="text-lg font-bold text-emerald-600 mt-0.5">
                  {formatarMoeda(totaisContasPagar.totalPago)}
                </p>
                <p className="text-[10px] text-emerald-700">Compromissos liquidados</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-indigo-700 uppercase block">
                  Pendente em Aberto (A Pagar)
                </span>
                <p className="text-lg font-bold text-indigo-600 mt-0.5">
                  {formatarMoeda(totaisContasPagar.totalPendente)}
                </p>
                <p className="text-[10px] text-indigo-700">A vencer ou vencidas</p>
              </CardContent>
            </Card>
          </div>

          {/* Tabela do Relatório */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 bg-[#0F4C81]/5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-[#0F4C81] uppercase tracking-wide">
                  Relatório Detalhado de Contas a Pagar
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Período de Vencimento: <strong>{periodoStrAmigavel}</strong> &bull;{' '}
                  {contasPagarFiltradas.length} despesa(s) encontrada(s)
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-white text-[#0F4C81] border-[#0F4C81]/30 text-xs font-semibold"
              >
                {totaisContasPagar.quantidade} itens
              </Badge>
            </CardHeader>

            <div id="tabela-relatorio-contas-pagar" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0F4C81] text-white font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Fornecedor</th>
                    <th className="py-2.5 px-3 text-left">Descrição</th>
                    <th className="py-2.5 px-3 text-left w-36">Setor</th>
                    <th className="py-2.5 px-3 text-center w-28">Vencimento</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor</th>
                    <th className="py-2.5 px-3 text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {contasPagarFiltradas.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-400">
                        Nenhuma conta a pagar encontrada no período com os filtros aplicados.
                      </td>
                    </tr>
                  ) : (
                    contasPagarFiltradas.map((c) => {
                      const nomeForn = c.expand?.fornecedor?.nome || c.origem || 'Não informado'
                      const setorLabel =
                        c.setor && SETORES[c.setor as Setor]?.nome
                          ? SETORES[c.setor as Setor].nome
                          : c.setor || 'Geral'

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {nomeForn}
                            {c.expand?.fornecedor?.cpf_cnpj && (
                              <span className="text-[10px] text-slate-400 font-mono block">
                                {c.expand.fornecedor.cpf_cnpj}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            <span>{c.descricao}</span>
                            {c.numero_documento && (
                              <span className="font-mono text-[10px] bg-slate-100 text-slate-600 px-1 py-0.5 rounded ml-1.5">
                                Doc: {c.numero_documento}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{setorLabel}</td>
                          <td className="py-2.5 px-3 text-center text-slate-600 whitespace-nowrap">
                            {c.data_vencimento ? formatarData(c.data_vencimento) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-rose-600 whitespace-nowrap">
                            {formatarMoeda(c.valor)}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge className={badgeStatusConta(c.status)}>{c.status}</Badge>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-[#0F4C81] font-bold text-slate-800">
                  <tr>
                    <td colSpan={4} className="py-3 px-3 text-right uppercase">
                      Totais Consolidados:
                    </td>
                    <td className="py-3 px-3 text-right text-rose-600 whitespace-nowrap text-sm">
                      {formatarMoeda(totaisContasPagar.totalValor)}
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {totaisContasPagar.quantidade} conta(s)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </TabsContent>

        {/* =========================================================================
            ABA 4: RELATÓRIO DE DEVEDORES
        ========================================================================= */}
        <TabsContent value="devedores" className="space-y-4 outline-none">
          {/* Barra de Filtros */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs print:hidden">
            <CardContent className="p-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <Label className="text-xs font-semibold text-slate-700 flex items-center gap-1 mb-1.5">
                    <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
                    Status do Devedor:
                  </Label>
                  <Select value={filtroStatusDev} onValueChange={setFiltroStatusDev}>
                    <SelectTrigger className="h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Status
                      </SelectItem>
                      <SelectItem value="Em atraso" className="text-xs">
                        Em atraso
                      </SelectItem>
                      <SelectItem value="Em aberto" className="text-xs">
                        Em aberto
                      </SelectItem>
                      <SelectItem value="Negociando" className="text-xs">
                        Negociando
                      </SelectItem>
                      <SelectItem value="Pago/Quitado" className="text-xs">
                        Pago/Quitado
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="text-xs text-slate-500 pb-2">
                  Listagem completa dos devedores cadastrados no sistema com status, valor em
                  aberto, valor em atraso e parcelas pendentes.
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                  Devedores Listados
                </span>
                <p className="text-xl font-bold text-[#0F4C81] mt-0.5">
                  {totaisDevedores.quantidade}
                </p>
                <p className="text-[10px] text-slate-500">Cadastros encontrados</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-amber-700 uppercase block">
                  Valor em Aberto
                </span>
                <p className="text-lg font-bold text-amber-600 mt-0.5">
                  {formatarMoeda(totaisDevedores.totalAberto)}
                </p>
                <p className="text-[10px] text-amber-700">Saldo não liquidado</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-rose-700 uppercase block">
                  Valor em Atraso
                </span>
                <p className="text-lg font-bold text-rose-600 mt-0.5">
                  {formatarMoeda(totaisDevedores.totalAtraso)}
                </p>
                <p className="text-[10px] text-rose-700">Vencidos sem quitação</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-3.5">
                <span className="text-[10px] font-semibold text-[#0F4C81] uppercase block">
                  Parcelas em Aberto
                </span>
                <p className="text-xl font-extrabold text-[#0F4C81] mt-0.5">
                  {totaisDevedores.totalParcelasAberto}
                </p>
                <p className="text-[10px] text-slate-500">Parcelas pendentes</p>
              </CardContent>
            </Card>
          </div>

          {/* Tabela do Relatório */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
            <CardHeader className="p-4 border-b border-slate-100 bg-[#0F4C81]/5 flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm font-bold text-[#0F4C81] uppercase tracking-wide">
                  Relatório Consolidado de Devedores
                </CardTitle>
                <CardDescription className="text-xs text-slate-500">
                  Exibindo {devedoresFiltrados.length} devedor(es) cadastrado(s)
                </CardDescription>
              </div>
              <Badge
                variant="outline"
                className="bg-white text-[#0F4C81] border-[#0F4C81]/30 text-xs font-semibold"
              >
                {totaisDevedores.quantidade} cadastros
              </Badge>
            </CardHeader>

            <div id="tabela-relatorio-devedores" className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-[#0F4C81] text-white font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 text-left">Nome do Devedor</th>
                    <th className="py-2.5 px-3 text-left w-32">CPF / CNPJ</th>
                    <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor em Aberto</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor em Atraso</th>
                    <th className="py-2.5 px-3 text-center w-28">Parcelas em Aberto</th>
                    <th className="py-2.5 px-3 text-center w-28">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {devedoresFiltrados.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-400">
                        Nenhum devedor encontrado com os filtros selecionados.
                      </td>
                    </tr>
                  ) : (
                    devedoresFiltrados.map((dev) => {
                      const hojeIso = new Date().toISOString().slice(0, 10)
                      const isAtrasado =
                        dev.status === 'Em atraso' ||
                        (dev.data_vencimento &&
                          dev.data_vencimento.slice(0, 10) < hojeIso &&
                          Number(dev.valor_em_aberto || 0) > 0)

                      const valorAtrasoItem = isAtrasado ? Number(dev.valor_em_aberto || 0) : 0

                      return (
                        <tr key={dev.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800">
                            {dev.nome}
                            {dev.telefone && (
                              <span className="text-[10px] text-slate-400 block">
                                Tel: {dev.telefone}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {dev.cpf_cnpj || '-'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600 whitespace-nowrap">
                            {dev.tipo}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-slate-800 whitespace-nowrap">
                            {formatarMoeda(dev.valor_em_aberto || 0)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold text-rose-600 whitespace-nowrap">
                            {valorAtrasoItem > 0 ? formatarMoeda(valorAtrasoItem) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center font-bold text-[#0F4C81] whitespace-nowrap">
                            {dev.parcelas_em_aberto || 0}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge className={badgeStatusDevedor(dev.status)}>{dev.status}</Badge>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t-2 border-[#0F4C81] font-bold text-slate-800">
                  <tr>
                    <td colSpan={3} className="py-3 px-3 text-right uppercase">
                      Totais Consolidados:
                    </td>
                    <td className="py-3 px-3 text-right text-amber-700 whitespace-nowrap text-sm">
                      {formatarMoeda(totaisDevedores.totalAberto)}
                    </td>
                    <td className="py-3 px-3 text-right text-rose-600 whitespace-nowrap text-sm">
                      {formatarMoeda(totaisDevedores.totalAtraso)}
                    </td>
                    <td className="py-3 px-3 text-center text-[#0F4C81] whitespace-nowrap">
                      {totaisDevedores.totalParcelasAberto} parcelas
                    </td>
                    <td className="py-3 px-3 text-center text-slate-600">
                      {totaisDevedores.quantidade} devedor(es)
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
