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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center">
              <Percent className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">Controle de Comissões</h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Gestão, cálculo automático e fechamento de comissões por colaborador e período
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 font-bold text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Lançar Comissão
        </Button>
      </div>

      {/* Barra de Filtro de Período */}
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardContent className="p-4 flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-400 flex items-center gap-1.5 mr-2">
              <CalendarIcon className="h-4 w-4 text-[#D4AF37]" />
              Período:
            </span>
            <Button
              variant={modoPeriodo === 'mensal' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setModoPeriodo('mensal')}
              className={
                modoPeriodo === 'mensal'
                  ? 'bg-[#D4AF37] text-slate-950 font-bold text-xs h-8 hover:bg-[#b8952b]'
                  : 'text-xs h-8 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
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
                  ? 'bg-[#D4AF37] text-slate-950 font-bold text-xs h-8 hover:bg-[#b8952b]'
                  : 'text-xs h-8 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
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
                  ? 'bg-[#D4AF37] text-slate-950 font-bold text-xs h-8 hover:bg-[#b8952b]'
                  : 'text-xs h-8 text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
              }
            >
              Personalizado
            </Button>
          </div>

          {modoPeriodo === 'mensal' && (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">Trocar mês:</span>
              <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                <SelectTrigger className="w-[180px] h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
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
                <span className="text-xs text-slate-400">De:</span>
                <Input
                  type="date"
                  value={dataInicioPersonalizada}
                  onChange={(e) => setDataInicioPersonalizada(e.target.value)}
                  className="h-8 text-xs w-[135px] bg-[#0B0C11] border-[#222736] text-slate-200"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400">Até:</span>
                <Input
                  type="date"
                  value={dataFimPersonalizada}
                  onChange={(e) => setDataFimPersonalizada(e.target.value)}
                  className="h-8 text-xs w-[135px] bg-[#0B0C11] border-[#222736] text-slate-200"
                />
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Cards de Métricas e Totais do Período */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-emerald-500" />
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Total de Comissões
              </span>
              <p className="text-2xl font-black text-emerald-400 mt-1 tabular-nums font-mono">
                {formatarMoeda(totalGeralComissoes)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                A pagar no período ({totalRegistros} lançamentos)
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
              <Percent className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-sky-500" />
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Volume Total de Vendas
              </span>
              <p className="text-2xl font-black text-slate-100 mt-1 tabular-nums font-mono">
                {formatarMoeda(totalGeralVendas)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Vendas e serviços geradores de comissão
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center justify-center">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-0.5 bg-amber-500" />
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Colaboradores Comissionados
              </span>
              <p className="text-2xl font-black text-[#D4AF37] mt-1 tabular-nums font-mono">
                {resumoPorColaborador.length}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Equipe com comissões geradas no período
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
              <Award className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* SEÇÃO / LISTA: COMISSÕES POR COLABORADOR NO PERÍODO */}
      <Card className="border-[#222736] bg-[#151821] shadow-sm overflow-hidden">
        <div className="p-4 border-b border-[#222736] flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-[#151821]">
          <div>
            <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
              <Award className="h-4 w-4 text-[#D4AF37]" />
              Comissões por Colaborador no Período
            </h3>
            <p className="text-[11px] text-slate-400">
              Total acumulado de comissões e volume de vendas de cada membro da equipe
            </p>
          </div>
          <span className="text-xs font-semibold text-slate-300 bg-[#0B0C11] px-2.5 py-1 rounded-md border border-[#222736] self-start sm:self-auto tabular-nums">
            {resumoPorColaborador.length} colaboradores no período
          </span>
        </div>

        <div className="p-4">
          {resumoPorColaborador.length === 0 ? (
            <div className="py-6 text-center text-slate-500 text-xs">
              Nenhuma comissão registrada no período selecionado.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {resumoPorColaborador.map((item, idx) => (
                <div
                  key={item.colaborador.id}
                  className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] hover:border-emerald-500/40 transition-all relative"
                >
                  <div className="flex items-start justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center font-bold text-xs uppercase shrink-0">
                        {item.colaborador.nome.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-200 truncate">
                          {item.colaborador.nome}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {item.colaborador.cargo} &bull; {item.colaborador.setor}
                        </p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#151821] text-slate-300 border border-[#222736]">
                      #{idx + 1}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222736] text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                        Comissão a Pagar
                      </span>
                      <span className="font-bold text-emerald-400 text-sm font-mono tabular-nums">
                        {formatarMoeda(item.totalComissao)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 block uppercase tracking-wider">
                        Vendas ({item.quantidade})
                      </span>
                      <span className="font-semibold text-slate-200 font-mono tabular-nums">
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
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Buscar por colaborador, cargo, tipo de comissão ou observação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 placeholder:text-slate-500 h-9"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro por Colaborador */}
              <Select value={filtroColaborador} onValueChange={setFiltroColaborador}>
                <SelectTrigger className="w-[190px] h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Filtrar por colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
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
                <SelectTrigger className="w-[190px] h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Filtrar por tipo" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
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
      <Card className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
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
            <tbody className="divide-y divide-[#222736]">
              {comissoesFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    <Percent className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-500" />
                    Nenhum registro de comissão encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                comissoesFiltradas.map((item) => {
                  const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
                  return (
                    <tr key={item.id} className="hover:bg-[#1a1f2b] transition-colors">
                      <td className="py-2.5 px-3 font-medium text-slate-300 whitespace-nowrap font-mono">
                        {formatarData(item.data)}
                      </td>
                      <td className="py-2.5 px-3 break-words">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center font-bold text-[11px] uppercase shrink-0">
                            {colab?.nome ? colab.nome.charAt(0) : '?'}
                          </div>
                          <div>
                            <p className="font-semibold text-slate-200 leading-snug">
                              {colab ? colab.nome : 'Colaborador não encontrado'}
                            </p>
                            <span className="text-[11px] text-slate-400 block">
                              {colab?.cargo || 'Setor não informado'}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">{getTipoBadge(item.tipo)}</td>
                      <td className="py-2.5 px-3 text-right font-medium text-slate-300 whitespace-nowrap text-xs font-mono tabular-nums">
                        {formatarMoeda(item.valor_venda)}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {item.percentual !== null &&
                        item.percentual !== undefined &&
                        item.percentual > 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-semibold text-[11px] font-mono tabular-nums">
                            {item.percentual}%
                          </span>
                        ) : (
                          <span className="text-slate-500 italic text-[11px]">Fixo</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-emerald-400 whitespace-nowrap text-xs sm:text-sm font-mono tabular-nums">
                        {formatarMoeda(item.valor_comissao)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 break-words">
                        {item.observacao ? (
                          <span title={item.observacao} className="leading-snug block">
                            {item.observacao}
                          </span>
                        ) : (
                          <span className="text-slate-600 italic">-</span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleVerReciboComissao(item)}
                            className="h-7 px-2 text-[11px] text-[#D4AF37] bg-[#0B0C11] border-[#222736] hover:bg-[#151821] font-semibold shrink-0"
                            title="Ver e Imprimir Recibo desta comissão"
                          >
                            Recibo
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(item)}
                            className="h-7 w-7 text-slate-400 hover:text-[#D4AF37] hover:bg-[#0B0C11] rounded shrink-0"
                            title="Editar comissão"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(item)}
                            className="h-7 w-7 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded shrink-0"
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
          preventClose={isComissaoDirty}
          onCloseAttempt={tentarFecharModal}
          className="max-w-lg bg-[#151821] border-[#222736] text-slate-100"
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-100">
              {itemEmEdicao ? 'Editar Registro de Comissão' : 'Lançar Nova Comissão'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Informe os dados da venda. O sistema calcula a comissão em tempo real ao preencher o
              percentual ou permite inserir um valor fixo direto.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvar} className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold text-slate-300">Colaborador *</Label>
              <Select value={formColaborador} onValueChange={setFormColaborador}>
                <SelectTrigger className="mt-1 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Selecione o colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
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
                <Label className="text-xs font-semibold text-slate-300">Tipo de Comissão *</Label>
                <Select value={formTipo} onValueChange={(val) => setFormTipo(val as TipoComissao)}>
                  <SelectTrigger className="mt-1 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    {TIPOS_COMISSAO.map((tp) => (
                      <SelectItem key={tp} value={tp} className="text-xs">
                        {tp}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Data do Evento *</Label>
                <Input
                  type="date"
                  value={formData}
                  onChange={(e) => setFormData(e.target.value)}
                  className="mt-1 text-xs bg-[#0B0C11] border-[#222736] text-slate-200"
                  required
                />
              </div>
            </div>

            {/* Bloco de Valores com Cálculo Automático */}
            <div className="p-3.5 rounded-lg bg-[#0B0C11] border border-[#222736] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-[#D4AF37]" />
                  Valores & Cálculo Automático
                </span>
                <span className="text-[11px] text-slate-400">
                  Cálculo em tempo real (Venda × % / 100)
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    Valor da Venda (R$) *
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 2400.00"
                    value={formValorVenda}
                    onChange={handleValorVendaChange}
                    className="mt-1 text-xs font-medium bg-[#151821] border-[#222736] text-slate-100"
                    required
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">Percentual (%)</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max="100"
                    placeholder="Ex: 10"
                    value={formPercentual}
                    onChange={handlePercentualChange}
                    className="mt-1 text-xs font-medium bg-[#151821] border-[#222736] text-slate-100"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-emerald-400">
                    Valor da Comissão (R$) *
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 240.00"
                    value={formValorComissao}
                    onChange={handleValorComissaoChange}
                    className="mt-1 text-xs font-bold text-emerald-400 bg-[#151821] border-emerald-500/40 focus:border-emerald-500"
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
              <Label className="text-xs font-semibold text-slate-300">Observações</Label>
              <Textarea
                placeholder="Detalhes da venda, número de contrato, aluno matriculado ou notas..."
                value={formObservacao}
                onChange={(e) => setFormObservacao(e.target.value)}
                className="mt-1 text-xs resize-none bg-[#0B0C11] border-[#222736] text-slate-200 placeholder:text-slate-500"
                rows={3}
              />
            </div>

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModal}
                className="text-xs h-9 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 font-bold text-xs h-9"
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
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-100">
              Confirmar exclusão de comissão?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Tem certeza que deseja excluir esta comissão no valor de{' '}
              <strong className="text-rose-400 font-mono">
                {formatarMoeda(itemParaExcluir?.valor_comissao || 0)}
              </strong>
              ? Esta ação removerá o registro financeiro de forma permanente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-9 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821]">
              Cancelar
            </AlertDialogCancel>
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
