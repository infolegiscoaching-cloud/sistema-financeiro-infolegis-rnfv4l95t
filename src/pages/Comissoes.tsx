import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Percent,
  Plus,
  Pencil,
  Trash2,
  Search,
  DollarSign,
  TrendingUp,
  Calendar as CalendarIcon,
  UserCheck,
  Loader2,
  FileText,
  Building2,
  Award,
  Filter,
  CheckCircle2,
  Sparkles,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { comissoesService } from '@/services/comissoes'
import { colaboradoresService } from '@/services/colaboradores'
import { recibosService } from '@/services/recibos'
import { ReciboModal } from '@/components/ReciboModal'
import {
  TIPOS_COMISSAO,
  formatarMoeda,
  formatarData,
  type Comissao,
  type Colaborador,
  type TipoComissao,
  type Recibo,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Comissoes() {
  const { toast } = useToast()
  const { selectedMonth, setSelectedMonth, options, currentOption } = useMonthFilter()

  const [comissoes, setComissoes] = useState<Comissao[]>([])
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros de visualização
  const [busca, setBusca] = useState('')
  const [filtroColaborador, setFiltroColaborador] = useState<string>('todos')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')

  // Controle de período: 'mensal' (usa MonthFilterContext) ou 'todos' ou 'personalizado'
  const [modoPeriodo, setModoPeriodo] = useState<'mensal' | 'todos' | 'personalizado'>('mensal')
  const [dataInicioPersonalizada, setDataInicioPersonalizada] = useState('')
  const [dataFimPersonalizada, setDataFimPersonalizada] = useState('')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Comissao | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Comissao | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Recibo Modal
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Formulário de Registro / Edição
  const [formColaborador, setFormColaborador] = useState('')
  const [formTipo, setFormTipo] = useState<TipoComissao>('Venda de Curso')
  const [formValorVenda, setFormValorVenda] = useState('')
  const [formPercentual, setFormPercentual] = useState('')
  const [formValorComissao, setFormValorComissao] = useState('')
  const [formData, setFormData] = useState('')
  const [formObservacao, setFormObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isComissaoDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      return Boolean(
        formValorVenda.trim() ||
        formPercentual !== '10' ||
        formValorComissao.trim() ||
        formObservacao.trim() ||
        (colaboradores.length > 0 && formColaborador !== colaboradores[0].id) ||
        formTipo !== 'Venda de Curso',
      )
    }
    const dataInicial = itemEmEdicao.data ? itemEmEdicao.data.split('T')[0] : ''
    return (
      formColaborador !== itemEmEdicao.colaborador ||
      formTipo !== (itemEmEdicao.tipo || 'Venda de Curso') ||
      formValorVenda.trim() !== String(itemEmEdicao.valor_venda || '') ||
      formPercentual.trim() !== String(itemEmEdicao.percentual ?? '10') ||
      formValorComissao.trim() !== String(itemEmEdicao.valor_comissao || '') ||
      formData !== dataInicial ||
      formObservacao.trim() !== (itemEmEdicao.observacao || '').trim()
    )
  }, [
    modalAberto,
    itemEmEdicao,
    colaboradores,
    formColaborador,
    formTipo,
    formValorVenda,
    formPercentual,
    formValorComissao,
    formData,
    formObservacao,
  ])

  const tentarFecharModal = () => {
    if (isComissaoDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  // Carregar dados
  const carregarDados = useCallback(async () => {
    try {
      const [comissoesList, colaboradoresList] = await Promise.all([
        comissoesService.listar(),
        colaboradoresService.listar(),
      ])
      setComissoes(comissoesList)
      setColaboradores(colaboradoresList)
    } catch (err) {
      console.error('Erro ao carregar dados de comissões:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os dados de comissões e colaboradores.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Realtime em ambas as coleções
  useRealtime<Comissao>('comissoes', () => {
    carregarDados()
  })
  useRealtime<Colaborador>('colaboradores', () => {
    carregarDados()
  })

  // CÁLCULO AUTOMÁTICO EM TEMPO REAL:
  // Quando o valor da venda muda ou o percentual muda, calcula automaticamente valor_comissao se percentual foi preenchido.
  const handleValorVendaChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setFormValorVenda(val)

    const numVenda = parseFloat(val.replace(',', '.')) || 0
    const numPerc = parseFloat(formPercentual.replace(',', '.'))
    if (!isNaN(numPerc) && numPerc > 0 && numVenda > 0) {
      const calc = (numVenda * numPerc) / 100
      setFormValorComissao(calc.toFixed(2))
    }
  }

  const handlePercentualChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setFormPercentual(val)

    if (val.trim() === '') {
      // Se limpou o percentual, não apaga o valor da comissão se já estiver lá, mas deixa o usuário editar livre
      return
    }

    const numPerc = parseFloat(val.replace(',', '.'))
    const numVenda = parseFloat(formValorVenda.replace(',', '.')) || 0
    if (!isNaN(numPerc) && numVenda > 0) {
      const calc = (numVenda * numPerc) / 100
      setFormValorComissao(calc.toFixed(2))
    }
  }

  // Se o usuário digita no valor da comissão diretamente, permitimos ajuste manual livre.
  const handleValorComissaoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormValorComissao(e.target.value)
  }

  // Abrir modal para nova comissão
  const handleNovo = () => {
    setItemEmEdicao(null)
    setFormColaborador(colaboradores.length > 0 ? colaboradores[0].id : '')
    setFormTipo('Venda de Curso')
    setFormValorVenda('')
    setFormPercentual('10')
    setFormValorComissao('')
    // Data atual padrão no formato YYYY-MM-DD
    const hoje = new Date().toISOString().split('T')[0]
    setFormData(hoje)
    setFormObservacao('')
    setModalAberto(true)
  }

  // Gerar ou abrir recibo da comissão
  const handleVerReciboComissao = async (item: Comissao) => {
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
          observacao: 'Recibo oficial de quitação de comissão de vendas/serviços.',
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo de comissão:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível gerar ou visualizar o recibo da comissão.',
        variant: 'destructive',
      })
    }
  }

  // Abrir modal para editar
  const handleEditar = (item: Comissao) => {
    setItemEmEdicao(item)
    setFormColaborador(item.colaborador)
    setFormTipo(item.tipo || 'Venda de Curso')
    setFormValorVenda(item.valor_venda ? String(item.valor_venda) : '')
    setFormPercentual(
      item.percentual !== null && item.percentual !== undefined && item.percentual > 0
        ? String(item.percentual)
        : '',
    )
    setFormValorComissao(item.valor_comissao ? String(item.valor_comissao) : '')
    setFormData(item.data ? item.data.split('T')[0] : '')
    setFormObservacao(item.observacao || '')
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formColaborador) {
      toast({
        title: 'Selecione o colaborador',
        description: 'É necessário vincular a comissão a um colaborador cadastrado.',
        variant: 'destructive',
      })
      return
    }

    const valorVendaNum = parseFloat(formValorVenda.replace(',', '.'))
    if (isNaN(valorVendaNum) || valorVendaNum < 0) {
      toast({
        title: 'Valor de venda inválido',
        description: 'Informe um valor numérico válido para o valor da venda.',
        variant: 'destructive',
      })
      return
    }

    const valorComissaoNum = parseFloat(formValorComissao.replace(',', '.'))
    if (isNaN(valorComissaoNum) || valorComissaoNum < 0) {
      toast({
        title: 'Valor da comissão inválido',
        description: 'Informe o valor da comissão ou digite o percentual para cálculo automático.',
        variant: 'destructive',
      })
      return
    }

    if (!formData) {
      toast({
        title: 'Data obrigatória',
        description: 'Informe a data da comissão.',
        variant: 'destructive',
      })
      return
    }

    const percNum = formPercentual.trim() ? parseFloat(formPercentual.replace(',', '.')) : null

    setSalvando(true)
    try {
      const payload = {
        colaborador: formColaborador,
        tipo: formTipo,
        valor_venda: valorVendaNum,
        percentual: percNum !== null && !isNaN(percNum) ? percNum : null,
        valor_comissao: valorComissaoNum,
        data: `${formData} 12:00:00.000Z`,
        observacao: formObservacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await comissoesService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Comissão atualizada!',
          description: 'O lançamento da comissão foi atualizado com sucesso.',
        })
      } else {
        await comissoesService.criar(payload)
        toast({
          title: 'Comissão registrada!',
          description: 'Nova comissão adicionada com sucesso ao colaborador.',
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar comissão',
        description: error?.message || 'Falha ao gravar informações no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Confirmar exclusão
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await comissoesService.excluir(itemParaExcluir.id)
      toast({
        title: 'Comissão excluída!',
        description: 'O registro de comissão foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover comissão.',
        variant: 'destructive',
      })
    }
  }

  // Mapa de colaboradores para consulta rápida por ID
  const colaboradoresMap = useMemo(() => {
    const map = new Map<string, Colaborador>()
    colaboradores.forEach((c) => map.set(c.id, c))
    return map
  }, [colaboradores])

  // Filtragem por período (mensal, todos ou personalizado)
  const comissoesNoPeriodo = useMemo(() => {
    return comissoes.filter((c) => {
      if (!c.data) return false
      const dataStr = c.data.split('T')[0] // 'YYYY-MM-DD'

      if (modoPeriodo === 'mensal') {
        // selectedMonth é 'YYYY-MM'
        return dataStr.startsWith(selectedMonth)
      } else if (modoPeriodo === 'personalizado') {
        if (dataInicioPersonalizada && dataStr < dataInicioPersonalizada) return false
        if (dataFimPersonalizada && dataStr > dataFimPersonalizada) return false
        return true
      }
      return true // 'todos'
    })
  }, [comissoes, modoPeriodo, selectedMonth, dataInicioPersonalizada, dataFimPersonalizada])

  // Filtragem adicional por busca, colaborador e tipo
  const comissoesFiltradas = useMemo(() => {
    return comissoesNoPeriodo.filter((c) => {
      // Filtro Colaborador
      if (filtroColaborador !== 'todos' && c.colaborador !== filtroColaborador) {
        return false
      }
      // Filtro Tipo
      if (filtroTipo !== 'todos' && c.tipo !== filtroTipo) {
        return false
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
  }, [comissoesNoPeriodo, filtroColaborador, filtroTipo, busca, colaboradoresMap])

  // Totais e Métricas no período selecionado
  const totalGeralVendas = useMemo(() => {
    return comissoesNoPeriodo.reduce((acc, c) => acc + (c.valor_venda || 0), 0)
  }, [comissoesNoPeriodo])

  const totalGeralComissoes = useMemo(() => {
    return comissoesNoPeriodo.reduce((acc, c) => acc + (c.valor_comissao || 0), 0)
  }, [comissoesNoPeriodo])

  const totalRegistros = comissoesNoPeriodo.length

  // Resumo/Agrupamento por Colaborador no Período
  interface ResumoColaborador {
    colaborador: Colaborador
    totalComissao: number
    totalVendas: number
    quantidade: number
  }

  const resumoPorColaborador = useMemo<ResumoColaborador[]>(() => {
    const mapa = new Map<
      string,
      { totalComissao: number; totalVendas: number; quantidade: number }
    >()

    comissoesNoPeriodo.forEach((c) => {
      const colabId = c.colaborador
      const atual = mapa.get(colabId) || { totalComissao: 0, totalVendas: 0, quantidade: 0 }
      mapa.set(colabId, {
        totalComissao: atual.totalComissao + (c.valor_comissao || 0),
        totalVendas: atual.totalVendas + (c.valor_venda || 0),
        quantidade: atual.quantidade + 1,
      })
    })

    const lista: ResumoColaborador[] = []
    mapa.forEach((val, colabId) => {
      const colab = colaboradoresMap.get(colabId)
      if (colab) {
        lista.push({
          colaborador: colab,
          totalComissao: val.totalComissao,
          totalVendas: val.totalVendas,
          quantidade: val.quantidade,
        })
      }
    })

    // Ordena do maior valor de comissão para o menor
    return lista.sort((a, b) => b.totalComissao - a.totalComissao)
  }, [comissoesNoPeriodo, colaboradoresMap])

  // Badge para o Tipo de Comissão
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
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando painel de comissões...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Percent className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Controle de Comissões</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão, cálculo automático e fechamento de comissões por colaborador e período
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Lançar Comissão
        </Button>
      </div>

      {/* Barra de Filtro de Período */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600 flex items-center gap-1.5 mr-2">
              <CalendarIcon className="h-4 w-4 text-[#0F4C81]" />
              Período:
            </span>
            <Button
              variant={modoPeriodo === 'mensal' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setModoPeriodo('mensal')}
              className={
                modoPeriodo === 'mensal'
                  ? 'bg-[#0F4C81] text-white text-xs h-8'
                  : 'text-xs h-8 text-slate-600 border-[#E5E9F0]'
              }
            >
              Mês Selecionado ({currentOption.label})
            </Button>
            <Button
              variant={modoPeriodo === 'todos' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setModoPeriodo('todos')}
              className={
                modoPeriodo === 'todos'
                  ? 'bg-[#0F4C81] text-white text-xs h-8'
                  : 'text-xs h-8 text-slate-600 border-[#E5E9F0]'
              }
            >
              Todo o Histórico
            </Button>
            <Button
              variant={modoPeriodo === 'personalizado' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setModoPeriodo('personalizado')}
              className={
                modoPeriodo === 'personalizado'
                  ? 'bg-[#0F4C81] text-white text-xs h-8'
                  : 'text-xs h-8 text-slate-600 border-[#E5E9F0]'
              }
            >
              Personalizado
            </Button>
          </div>

          {modoPeriodo === 'mensal' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Trocar mês:</span>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-[180px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {options.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value} className="text-xs">
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {modoPeriodo === 'personalizado' && (
            <div className="flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">De:</span>
                <Input
                  type="date"
                  value={dataInicioPersonalizada}
                  onChange={(e) => setDataInicioPersonalizada(e.target.value)}
                  className="h-8 text-xs w-[135px] bg-slate-50 border-[#E5E9F0]"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-500">Até:</span>
                <Input
                  type="date"
                  value={dataFimPersonalizada}
                  onChange={(e) => setDataFimPersonalizada(e.target.value)}
                  className="h-8 text-xs w-[135px] bg-slate-50 border-[#E5E9F0]"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cards de Métricas e Totais do Período */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#00A3A1]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total de Comissões
              </span>
              <p className="text-2xl font-bold text-[#00A3A1] mt-1">
                {formatarMoeda(totalGeralComissoes)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                A pagar no período ({totalRegistros} lançamentos)
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Percent className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#0F4C81]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Volume Total de Vendas
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">
                {formatarMoeda(totalGeralVendas)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Vendas e serviços geradores de comissão
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-[#EA580C]">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Colaboradores Comissionados
              </span>
              <p className="text-2xl font-bold text-[#EA580C] mt-1">
                {resumoPorColaborador.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Equipe com comissões geradas no período
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SEÇÃO / LISTA: COMISSÕES POR COLABORADOR NO PERÍODO */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs overflow-hidden">
        <div className="p-4 border-b border-[#E5E9F0] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-slate-50/50">
          <div>
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <Award className="h-4 w-4 text-[#0F4C81]" />
              Comissões por Colaborador no Período
            </h3>
            <p className="text-[11px] text-slate-500">
              Total acumulado de comissões e volume de vendas de cada membro da equipe
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-600 bg-white px-2.5 py-1 rounded-md border border-[#E5E9F0] self-start sm:self-auto">
            {resumoPorColaborador.length} colaboradores no período
          </span>
        </div>

        <div className="p-4">
          {resumoPorColaborador.length === 0 ? (
            <div className="py-6 text-center text-slate-400 text-xs">
              Nenhuma comissão registrada no período selecionado.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {resumoPorColaborador.map((item, idx) => (
                <div
                  key={item.colaborador.id}
                  className="p-3.5 rounded-xl border border-[#E5E9F0] bg-white hover:border-[#00A3A1]/50 hover:shadow-xs transition-all relative"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-xs uppercase shrink-0">
                        {item.colaborador.nome.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-800 truncate">
                          {item.colaborador.nome}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {item.colaborador.cargo} &bull; {item.colaborador.setor}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">
                        Comissão a Pagar
                      </span>
                      <span className="font-bold text-[#00A3A1] text-sm">
                        {formatarMoeda(item.totalComissao)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block uppercase">
                        Vendas ({item.quantidade})
                      </span>
                      <span className="font-semibold text-slate-700">
                        {formatarMoeda(item.totalVendas)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>

      {/* Barra de Busca e Filtros da Tabela */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por colaborador, cargo, tipo de comissão ou observação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro por Colaborador */}
              <Select value={filtroColaborador} onValueChange={setFiltroColaborador}>
                <SelectTrigger className="w-[190px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Filtrar por colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Colaboradores
                  </SelectItem>
                  {colaboradores.map((colab) => (
                    <SelectItem key={colab.id} value={colab.id} className="text-xs">
                      {colab.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtro por Tipo de Comissão */}
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[190px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Filtrar por tipo" />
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
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Lançamentos de Comissões */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left w-24">Data</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[180px]">Colaborador</th>
                <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor Venda</th>
                <th className="py-2.5 px-3 text-center w-20 whitespace-nowrap">%</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Comissão</th>
                <th className="py-2.5 px-3 text-left min-w-[120px]">Observações</th>
                <th className="py-2.5 px-3 text-right w-36">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9F0]">
              {comissoesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-400">
                    <Percent className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    Nenhum registro de comissão encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                comissoesFiltradas.map((item) => {
                  const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-2.5 px-3 font-medium text-slate-600 whitespace-nowrap">
                        {formatarData(item.data)}
                      </td>
                      <td className="py-2.5 px-3 break-words">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-[11px] uppercase shrink-0">
                            {colab?.nome ? colab.nome.charAt(0) : '?'}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-800 leading-snug">
                              {colab ? colab.nome : 'Colaborador não encontrado'}
                            </p>
                            <span className="text-[11px] text-slate-400 block">
                              {colab?.cargo || 'Setor não informado'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{getTipoBadge(item.tipo)}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-700 whitespace-nowrap text-xs">
                        {formatarMoeda(item.valor_venda)}
                      </td>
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
                      <td className="py-2.5 px-3 text-right font-bold text-[#00A3A1] whitespace-nowrap text-xs sm:text-sm">
                        {formatarMoeda(item.valor_comissao)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 break-words">
                        {item.observacao ? (
                          <span title={item.observacao} className="leading-snug block">
                            {item.observacao}
                          </span>
                        ) : (
                          <span className="text-slate-300 italic">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVerReciboComissao(item)}
                            className="h-7 px-2 text-[11px] text-[#0F4C81] bg-blue-50/70 border-blue-200 hover:bg-blue-100 font-semibold shrink-0"
                            title="Ver e Imprimir Recibo desta comissão"
                          >
                            Recibo
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(item)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar comissão"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(item)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir comissão"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Diálogo de confirmação de descarte de comissão */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* Modal de Cadastro / Edição com Cálculo Automático */}
      <Dialog
        open={modalAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModal()
          } else {
            setModalAberto(true)
          }
        }}
      >
        <DialogContent
          className="max-w-lg bg-white"
          onPointerDownOutside={(e) => {
            if (isComissaoDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isComissaoDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-800">
              {itemEmEdicao ? 'Editar Registro de Comissão' : 'Lançar Nova Comissão'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Informe os dados da venda. O sistema calcula a comissão em tempo real ao preencher o
              percentual ou permite inserir um valor fixo direto.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvar} className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold text-slate-700">Colaborador *</Label>
              <Select value={formColaborador} onValueChange={setFormColaborador}>
                <SelectTrigger className="mt-1 text-xs bg-white border-[#E5E9F0]">
                  <SelectValue placeholder="Selecione o colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {colaboradores.map((colab) => (
                    <SelectItem key={colab.id} value={colab.id} className="text-xs">
                      {colab.nome} — {colab.cargo} ({colab.setor})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-xs font-semibold text-slate-700">Tipo de Comissão *</Label>
                <Select value={formTipo} onValueChange={(val) => setFormTipo(val as TipoComissao)}>
                  <SelectTrigger className="mt-1 text-xs bg-white border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {TIPOS_COMISSAO.map((tp) => (
                      <SelectItem key={tp} value={tp} className="text-xs">
                        {tp}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Data do Evento *</Label>
                <Input
                  type="date"
                  value={formData}
                  onChange={(e) => setFormData(e.target.value)}
                  className="mt-1 text-xs"
                  required
                />
              </div>
            </div>

            {/* Bloco de Valores com Cálculo Automático */}
            <div className="p-3.5 rounded-lg bg-slate-50 border border-[#E5E9F0] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#00A3A1]" />
                  Valores & Cálculo Automático
                </span>
                <span className="text-[11px] text-slate-400">
                  Cálculo em tempo real (Venda × % / 100)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">
                    Valor da Venda (R$) *
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 2400.00"
                    value={formValorVenda}
                    onChange={handleValorVendaChange}
                    className="mt-1 text-xs font-medium"
                    required
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-700">Percentual (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="Ex: 10"
                    value={formPercentual}
                    onChange={handlePercentualChange}
                    className="mt-1 text-xs font-medium"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-[#00A3A1]">
                    Valor da Comissão (R$) *
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 240.00"
                    value={formValorComissao}
                    onChange={handleValorComissaoChange}
                    className="mt-1 text-xs font-bold text-[#00A3A1] border-[#00A3A1]/40 focus:border-[#00A3A1]"
                    required
                  />
                </div>
              </div>

              <p className="text-[10px] text-slate-400">
                * Dica: informe o percentual para cálculo automático ou preencha diretamente o valor
                da comissão para comissões fixas/bônus.
              </p>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700">Observações</Label>
              <Textarea
                placeholder="Detalhes da venda, número de contrato, aluno matriculado ou notas..."
                value={formObservacao}
                onChange={(e) => setFormObservacao(e.target.value)}
                className="mt-1 text-xs resize-none"
                rows={3}
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModal}
                className="text-xs h-9"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-9"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : itemEmEdicao ? (
                  'Salvar Alterações'
                ) : (
                  'Registrar Comissão'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Confirmação de Exclusão */}
      <AlertDialog
        open={Boolean(itemParaExcluir)}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-800">
              Confirmar exclusão de comissão?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Tem certeza que deseja excluir esta comissão no valor de{' '}
              <strong className="text-rose-600">
                {formatarMoeda(itemParaExcluir?.valor_comissao || 0)}
              </strong>
              ? Esta ação removerá o registro financeiro de forma permanente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-9">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-9"
            >
              Excluir Comissão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />
    </div>
  )
}
