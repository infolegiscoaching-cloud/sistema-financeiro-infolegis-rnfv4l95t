import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  UserCheck,
  Loader2,
  DollarSign,
  AlertCircle,
  Calendar as CalendarIcon,
  RotateCcw,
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
import { valesService } from '@/services/vales'
import { colaboradoresService } from '@/services/colaboradores'
import { contasService } from '@/services/contas'
import type {
  ValeAdiantamento,
  Colaborador,
  ContaBancaria,
  TipoValeAdiantamento,
  StatusValeAdiantamento,
} from '@/types/financeiro'
import {
  TIPOS_VALE_ADIANTAMENTO,
  STATUS_VALE_ADIANTAMENTO,
  formatarMoeda,
  formatarData,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Vales() {
  const { toast } = useToast()
  const { selectedMonth, options, currentOption } = useMonthFilter()

  const [vales, setVales] = useState<ValeAdiantamento[]>([])
  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [contas, setContas] = useState<ContaBancaria[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroColaborador, setFiltroColaborador] = useState<string>('todos')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroConta, setFiltroConta] = useState<string>('todos')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Modais de CRUD
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ValeAdiantamento | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ValeAdiantamento | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [formColaborador, setFormColaborador] = useState('')
  const [formTipo, setFormTipo] = useState<TipoValeAdiantamento>('Adiantamento')
  const [formValor, setFormValor] = useState('')
  const [formData, setFormData] = useState('')
  const [formStatus, setFormStatus] = useState<StatusValeAdiantamento>('Pendente')
  const [formConta, setFormConta] = useState('')
  const [formObservacao, setFormObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  // Carregar dados
  const carregarDados = useCallback(async () => {
    try {
      const [valesList, colaboradoresList, contasList] = await Promise.all([
        valesService.listar(),
        colaboradoresService.listar(),
        contasService.listar(),
      ])
      setVales(valesList)
      setColaboradores(colaboradoresList)
      setContas(contasList)
    } catch (err) {
      console.error('Erro ao carregar dados de vales e adiantamentos:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar vales, adiantamentos, colaboradores ou contas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Realtime
  useRealtime<ValeAdiantamento>('vales_adiantamentos', () => {
    carregarDados()
  })
  useRealtime<Colaborador>('colaboradores', () => {
    carregarDados()
  })
  useRealtime<ContaBancaria>('contas', () => {
    carregarDados()
  })

  // Mapa de colaboradores e contas
  const colaboradoresMap = useMemo(() => {
    const map = new Map<string, Colaborador>()
    colaboradores.forEach((c) => map.set(c.id, c))
    return map
  }, [colaboradores])

  const contasMap = useMemo(() => {
    const map = new Map<string, ContaBancaria>()
    contas.forEach((c) => map.set(c.id, c))
    return map
  }, [contas])

  // Conta padrão Caixa da Empresa
  const contaCaixaPadraoId = useMemo(() => {
    const caixa = contas.find((c) => c.tipo === 'caixa')
    if (caixa) return caixa.id
    return contas[0]?.id || ''
  }, [contas])

  const isValeDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      const hoje = new Date().toISOString().split('T')[0]
      const colabInicial = colaboradores.length > 0 ? colaboradores[0].id : ''
      return Boolean(
        (formColaborador && formColaborador !== colabInicial) ||
        formTipo !== 'Adiantamento' ||
        formValor.trim() ||
        (formData && formData !== hoje) ||
        formStatus !== 'Pendente' ||
        (formConta && formConta !== contaCaixaPadraoId) ||
        formObservacao.trim(),
      )
    }
    const dataInicial = itemEmEdicao.data ? itemEmEdicao.data.split('T')[0] : ''
    return (
      formColaborador !== itemEmEdicao.colaborador ||
      formTipo !== (itemEmEdicao.tipo || 'Adiantamento') ||
      formValor.trim() !== String(itemEmEdicao.valor || '') ||
      formData !== dataInicial ||
      formStatus !== (itemEmEdicao.status || 'Pendente') ||
      formConta !== (itemEmEdicao.conta || '') ||
      formObservacao.trim() !== (itemEmEdicao.observacao || '').trim()
    )
  }, [
    modalAberto,
    itemEmEdicao,
    colaboradores,
    contaCaixaPadraoId,
    formColaborador,
    formTipo,
    formValor,
    formData,
    formStatus,
    formConta,
    formObservacao,
  ])

  const tentarFecharModal = () => {
    if (isValeDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  // Abrir modal Novo
  const handleNovo = () => {
    setItemEmEdicao(null)
    setFormColaborador(colaboradores.length > 0 ? colaboradores[0].id : '')
    setFormTipo('Adiantamento')
    setFormValor('')
    const hoje = new Date().toISOString().split('T')[0]
    setFormData(hoje)
    setFormStatus('Pendente')
    setFormConta(contaCaixaPadraoId)
    setFormObservacao('')
    setModalAberto(true)
  }

  // Abrir modal Editar
  const handleEditar = (item: ValeAdiantamento) => {
    setItemEmEdicao(item)
    setFormColaborador(item.colaborador)
    setFormTipo(item.tipo || 'Adiantamento')
    setFormValor(item.valor ? String(item.valor) : '')
    setFormData(item.data ? item.data.split('T')[0] : '')
    setFormStatus(item.status || 'Pendente')
    setFormConta(item.conta || contaCaixaPadraoId)
    setFormObservacao(item.observacao || '')
    setModalAberto(true)
  }

  // Salvar
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formColaborador) {
      toast({
        title: 'Colaborador obrigatório',
        description: 'Selecione o colaborador para o lançamento.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(formValor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor numérico positivo.',
        variant: 'destructive',
      })
      return
    }

    if (!formData) {
      toast({
        title: 'Data obrigatória',
        description: 'Informe a data do lançamento.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        colaborador: formColaborador,
        tipo: formTipo,
        valor: valorNum,
        data: `${formData} 12:00:00.000Z`,
        status: formStatus,
        conta: formConta || contaCaixaPadraoId,
        observacao: formObservacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await valesService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Lançamento atualizado!',
          description: 'Vale ou adiantamento alterado com sucesso.',
        })
      } else {
        await valesService.criar(payload)
        toast({
          title: 'Lançamento criado!',
          description: 'Novo vale ou adiantamento registrado para o colaborador.',
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Falha ao salvar lançamento.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Alternar status (Pendente / Descontado)
  const handleAlternarStatus = async (item: ValeAdiantamento) => {
    try {
      const updated = await valesService.alternarStatus(item.id, item.status)
      toast({
        title: `Status alterado para ${updated.status}`,
        description: `Lançamento de ${item.tipo} marcado como ${updated.status.toLowerCase()}.`,
      })
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao alterar status',
        description: error?.message || 'Falha ao atualizar status.',
        variant: 'destructive',
      })
    }
  }

  // Excluir
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await valesService.excluir(itemParaExcluir.id)
      toast({
        title: 'Lançamento excluído!',
        description: 'Registro removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover lançamento.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const valesFiltrados = useMemo(() => {
    return vales.filter((v) => {
      // Período
      if (apenasMesSelecionado && v.data && !v.data.startsWith(selectedMonth)) {
        return false
      }
      // Colaborador
      if (filtroColaborador !== 'todos' && v.colaborador !== filtroColaborador) {
        return false
      }
      // Tipo
      if (filtroTipo !== 'todos' && v.tipo !== filtroTipo) {
        return false
      }
      // Status
      if (filtroStatus !== 'todos' && v.status !== filtroStatus) {
        return false
      }
      // Conta/Caixa
      if (filtroConta !== 'todos') {
        const cId = v.conta || ''
        if (cId !== filtroConta) return false
      }
      // Busca
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const colab = v.expand?.colaborador || colaboradoresMap.get(v.colaborador)
        const contaObj = v.expand?.conta || (v.conta ? contasMap.get(v.conta) : undefined)
        const matchColab = (colab?.nome || '').toLowerCase().includes(termo)
        const matchCargo = (colab?.cargo || '').toLowerCase().includes(termo)
        const matchSetor = (colab?.setor || '').toLowerCase().includes(termo)
        const matchTipo = (v.tipo || '').toLowerCase().includes(termo)
        const matchObs = (v.observacao || '').toLowerCase().includes(termo)
        const matchConta = (contaObj?.nome || '').toLowerCase().includes(termo)
        const matchValor = String(v.valor || '').includes(termo)
        if (
          !matchColab &&
          !matchCargo &&
          !matchSetor &&
          !matchTipo &&
          !matchObs &&
          !matchConta &&
          !matchValor
        ) {
          return false
        }
      }
      return true
    })
  }, [
    vales,
    apenasMesSelecionado,
    selectedMonth,
    filtroColaborador,
    filtroTipo,
    filtroStatus,
    filtroConta,
    busca,
    colaboradoresMap,
    contasMap,
  ])

  // Métricas do recorte filtrado
  const totalLancado = useMemo(() => {
    return valesFiltrados.reduce((acc, v) => acc + (v.valor || 0), 0)
  }, [valesFiltrados])

  const totalPendente = useMemo(() => {
    return valesFiltrados
      .filter((v) => v.status === 'Pendente')
      .reduce((acc, v) => acc + (v.valor || 0), 0)
  }, [valesFiltrados])

  const totalDescontado = useMemo(() => {
    return valesFiltrados
      .filter((v) => v.status === 'Descontado')
      .reduce((acc, v) => acc + (v.valor || 0), 0)
  }, [valesFiltrados])

  const colaboradoresComVales = useMemo(() => {
    const set = new Set<string>()
    valesFiltrados.forEach((v) => set.add(v.colaborador))
    return set.size
  }, [valesFiltrados])

  // Saldos por colaborador no recorte filtrado
  interface SaldoColaborador {
    colaborador: Colaborador
    totalLancado: number
    totalPendente: number
    totalDescontado: number
    quantidade: number
  }

  const saldosPorColaborador = useMemo<SaldoColaborador[]>(() => {
    const map = new Map<
      string,
      { totalLancado: number; totalPendente: number; totalDescontado: number; quantidade: number }
    >()

    valesFiltrados.forEach((v) => {
      const atual = map.get(v.colaborador) || {
        totalLancado: 0,
        totalPendente: 0,
        totalDescontado: 0,
        quantidade: 0,
      }
      map.set(v.colaborador, {
        totalLancado: atual.totalLancado + (v.valor || 0),
        totalPendente: atual.totalPendente + (v.status === 'Pendente' ? v.valor || 0 : 0),
        totalDescontado: atual.totalDescontado + (v.status === 'Descontado' ? v.valor || 0 : 0),
        quantidade: atual.quantidade + 1,
      })
    })

    const lista: SaldoColaborador[] = []
    map.forEach((dados, colabId) => {
      const colab = colaboradoresMap.get(colabId)
      if (colab) {
        lista.push({
          colaborador: colab,
          ...dados,
        })
      }
    })

    return lista.sort((a, b) => b.totalPendente - a.totalPendente)
  }, [valesFiltrados, colaboradoresMap])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando vales e adiantamentos...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Vales e Adiantamentos</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Controle dedicado de saídas para colaboradores, controle de saldos em aberto e histórico
            de descontos em folha
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Novo Lançamento
        </Button>
      </div>

      {/* Cards de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total Lançado ({apenasMesSelecionado ? currentOption.label : 'Geral'})
            </span>
            <p className="text-xl font-bold text-slate-900">{formatarMoeda(totalLancado)}</p>
            <p className="text-[11px] text-slate-500">
              {valesFiltrados.length} lançamentos no filtro
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-amber-600 uppercase">
              Saldo Pendente a Descontar
            </span>
            <p className="text-xl font-bold text-amber-600">{formatarMoeda(totalPendente)}</p>
            <p className="text-[11px] text-slate-500">
              {valesFiltrados.filter((v) => v.status === 'Pendente').length} adiantamento(s) em
              aberto
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-emerald-600 uppercase">
              Total Já Descontado / Liquidado
            </span>
            <p className="text-xl font-bold text-emerald-600">{formatarMoeda(totalDescontado)}</p>
            <p className="text-[11px] text-slate-500">
              {valesFiltrados.filter((v) => v.status === 'Descontado').length} abatido(s) em folha
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 space-y-1">
            <span className="text-[11px] font-semibold text-[#0F4C81] uppercase">
              Colaboradores com Vales
            </span>
            <p className="text-xl font-bold text-[#0F4C81]">{colaboradoresComVales}</p>
            <p className="text-[11px] text-slate-500">De {colaboradores.length} cadastrados</p>
          </CardContent>
        </Card>
      </div>

      {/* Saldo Consolidado por Colaborador */}
      {saldosPorColaborador.length > 0 && (
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <div className="p-4 border-b border-[#E5E9F0] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserCheck className="h-4 w-4 text-[#0F4C81]" />
              <h3 className="text-sm font-bold text-slate-800">
                Saldos em Aberto por Colaborador no Período
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              {saldosPorColaborador.length} colaborador(es) com lançamentos
            </span>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {saldosPorColaborador.map((item) => (
              <div
                key={item.colaborador.id}
                className="p-3 rounded-lg border border-[#E5E9F0] bg-slate-50/60 hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-slate-800 text-xs truncate">
                      {item.colaborador.nome}
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">
                      {item.colaborador.cargo} &bull; {item.colaborador.setor}
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className={`text-[10px] ml-2 shrink-0 ${
                      item.totalPendente > 0
                        ? 'bg-amber-50 text-amber-700 border-amber-200'
                        : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    }`}
                  >
                    {item.totalPendente > 0 ? 'Pendente' : 'Quitado'}
                  </Badge>
                </div>
                <div className="mt-2 pt-2 border-t border-slate-200/60 grid grid-cols-3 gap-1 text-center">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Lançado</span>
                    <span className="text-xs font-semibold text-slate-700">
                      {formatarMoeda(item.totalLancado)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-amber-600 block font-medium">
                      A Descontar
                    </span>
                    <span className="text-xs font-bold text-amber-600">
                      {formatarMoeda(item.totalPendente)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-emerald-600 block">Descontado</span>
                    <span className="text-xs font-semibold text-emerald-600">
                      {formatarMoeda(item.totalDescontado)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Barra de Filtros e Busca */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por colaborador, cargo, setor, tipo ou observação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            <Button
              variant={apenasMesSelecionado ? 'default' : 'outline'}
              size="sm"
              onClick={() => setApenasMesSelecionado(!apenasMesSelecionado)}
              className={
                apenasMesSelecionado
                  ? 'h-9 text-xs bg-[#0F4C81] text-white hover:bg-[#0C3D68]'
                  : 'h-9 text-xs border-[#E5E9F0] text-slate-600 hover:bg-slate-100'
              }
            >
              <Filter className="h-3.5 w-3.5 mr-1" />
              {apenasMesSelecionado ? `Apenas ${currentOption.label}` : 'Ver Todos os Meses'}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
            {/* Filtro Colaborador */}
            <Select value={filtroColaborador} onValueChange={setFiltroColaborador}>
              <SelectTrigger className="w-[180px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Colaborador" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todos os Colaboradores
                </SelectItem>
                {colaboradores.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Filtro Tipo */}
            <Select value={filtroTipo} onValueChange={setFiltroTipo}>
              <SelectTrigger className="w-[140px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Tipo" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todos os Tipos
                </SelectItem>
                {TIPOS_VALE_ADIANTAMENTO.map((t) => (
                  <SelectItem key={t} value={t} className="text-xs">
                    {t}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Filtro Status */}
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-[140px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todos os Status
                </SelectItem>
                {STATUS_VALE_ADIANTAMENTO.map((s) => (
                  <SelectItem key={s} value={s} className="text-xs">
                    {s}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Filtro Conta/Caixa */}
            <Select value={filtroConta} onValueChange={setFiltroConta}>
              <SelectTrigger className="w-[170px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                <SelectValue placeholder="Conta / Caixa" />
              </SelectTrigger>
              <SelectContent className="bg-white">
                <SelectItem value="todos" className="text-xs">
                  Todas as Contas / Caixas
                </SelectItem>
                {contas.map((c) => (
                  <SelectItem key={c.id} value={c.id} className="text-xs">
                    {c.nome} ({c.tipo === 'caixa' ? 'Caixa' : 'Banco'})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* TABELA DE VALES E ADIANTAMENTOS */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left w-24">Data</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[180px]">Colaborador</th>
                <th className="py-2.5 px-3 text-left w-24">Setor</th>
                <th className="py-2.5 px-3 text-center w-24">Tipo</th>
                <th className="py-2.5 px-3 text-left w-28">Origem Caixa</th>
                <th className="py-2.5 px-3 text-center w-24">Status</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor (R$)</th>
                <th className="py-2.5 px-3 text-left min-w-[120px]">Observação</th>
                <th className="py-2.5 px-3 text-center w-28">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {valesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Nenhum vale ou adiantamento encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                valesFiltrados.map((item) => {
                  const colab = item.expand?.colaborador || colaboradoresMap.get(item.colaborador)
                  const contaObj =
                    item.expand?.conta || (item.conta ? contasMap.get(item.conta) : undefined)
                  const isPendente = item.status === 'Pendente'

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Data */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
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
                              {colab?.cargo || 'Cargo não informado'}
                            </span>
                          </div>
                        </div>
                      </td>

                      {/* Setor */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                          {colab?.setor || '-'}
                        </span>
                      </td>

                      {/* Tipo */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={
                            item.tipo === 'Adiantamento'
                              ? 'bg-amber-50 text-amber-700 border-amber-200 text-[10px] py-0'
                              : 'bg-purple-50 text-purple-700 border-purple-200 text-[10px] py-0'
                          }
                        >
                          {item.tipo}
                        </Badge>
                      </td>

                      {/* Conta de Origem no Caixa */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full shrink-0 ${
                              contaObj?.tipo === 'caixa' ? 'bg-[#00A3A1]' : 'bg-[#0F4C81]'
                            }`}
                          />
                          <span className="text-[11px] font-medium text-slate-700 truncate max-w-[120px]">
                            {contaObj?.nome || 'Caixa'}
                          </span>
                        </div>
                      </td>

                      {/* Status */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleAlternarStatus(item)}
                          className="inline-block transition-transform active:scale-95 cursor-pointer focus:outline-none"
                          title="Clique para alternar entre Pendente e Descontado (gera/reverte estorno no caixa)"
                        >
                          <Badge
                            className={`text-[10px] font-semibold cursor-pointer py-0 px-2 border ${
                              isPendente
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 hover:bg-emerald-500/25'
                            }`}
                          >
                            {isPendente ? (
                              <span className="flex items-center gap-1">
                                <Clock className="h-3 w-3" /> Pendente
                              </span>
                            ) : (
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="h-3 w-3" /> Descontado
                              </span>
                            )}
                          </Badge>
                        </button>
                      </td>

                      {/* Valor */}
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 whitespace-nowrap text-xs sm:text-sm">
                        {formatarMoeda(item.valor)}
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
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleAlternarStatus(item)}
                            className="h-7 w-7 text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 rounded shrink-0"
                            title={isPendente ? 'Marcar como Descontado' : 'Reverter para Pendente'}
                          >
                            {isPendente ? (
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                              <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                            )}
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(item)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar lançamento"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(item)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir lançamento"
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

      {/* Diálogo de confirmação de descarte de vale */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* Modal de Cadastro / Edição */}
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
          preventClose={isValeDirty}
          onCloseAttempt={tentarFecharModal}
          className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100">
                {itemEmEdicao ? 'Editar Vale / Adiantamento' : 'Novo Vale ou Adiantamento'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Registre uma concessão direta ao colaborador sem necessidade de vínculo com contas a
                pagar.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Colaborador */}
              <div className="space-y-1.5">
                <Label htmlFor="colaborador" className="text-xs font-semibold text-slate-300">
                  Colaborador *
                </Label>
                <Select value={formColaborador} onValueChange={setFormColaborador}>
                  <SelectTrigger
                    id="colaborador"
                    className="bg-[#0B0C11] border-[#222736] text-slate-100"
                  >
                    <SelectValue placeholder="Selecione o colaborador" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    {colaboradores.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs text-slate-200">
                        {c.nome} &bull; {c.cargo} ({c.setor})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Tipo e Status */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tipo" className="text-xs font-semibold text-slate-300">
                    Tipo *
                  </Label>
                  <Select
                    value={formTipo}
                    onValueChange={(val: TipoValeAdiantamento) => setFormTipo(val)}
                  >
                    <SelectTrigger
                      id="tipo"
                      className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    >
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      {TIPOS_VALE_ADIANTAMENTO.map((t) => (
                        <SelectItem key={t} value={t} className="text-xs text-slate-200">
                          {t}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="status" className="text-xs font-semibold text-slate-300">
                    Status Inicial *
                  </Label>
                  <Select
                    value={formStatus}
                    onValueChange={(val: StatusValeAdiantamento) => setFormStatus(val)}
                  >
                    <SelectTrigger
                      id="status"
                      className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    >
                      <SelectValue placeholder="Selecione o status" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      {STATUS_VALE_ADIANTAMENTO.map((s) => (
                        <SelectItem key={s} value={s} className="text-xs text-slate-200">
                          {s}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Conta / Caixa de Saída */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="conta" className="text-xs font-semibold text-slate-300">
                    Conta / Caixa de Origem (Saída imediata) *
                  </Label>
                  <span className="text-[10px] text-teal-400 font-medium">
                    Reflete no saldo do caixa
                  </span>
                </div>
                <Select value={formConta} onValueChange={setFormConta}>
                  <SelectTrigger
                    id="conta"
                    className="bg-[#0B0C11] border-[#222736] text-slate-100"
                  >
                    <SelectValue placeholder="Selecione a conta de saída" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    {contas.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs text-slate-200">
                        {c.nome} {c.tipo === 'caixa' ? '(Caixa Físico)' : `(${c.instituicao})`}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Valor e Data */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="valor" className="text-xs font-semibold text-slate-300">
                    Valor (R$) *
                  </Label>
                  <Input
                    id="valor"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 250.00"
                    value={formValor}
                    onChange={(e) => setFormValor(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="data" className="text-xs font-semibold text-slate-300">
                    Data do Lançamento *
                  </Label>
                  <Input
                    id="data"
                    type="date"
                    value={formData}
                    onChange={(e) => setFormData(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    required
                  />
                </div>
              </div>

              {/* Informação sobre o reflexo no caixa */}
              <div className="p-2.5 rounded-lg bg-teal-500/10 border border-teal-500/20 text-[11px] text-teal-300 space-y-1">
                <div className="flex items-center gap-1 font-semibold text-teal-300">
                  <Sparkles className="h-3.5 w-3.5 text-teal-400" />
                  Sincronização com o Caixa
                </div>
                <p className="text-teal-200/90 text-[10px] leading-relaxed">
                  Ao confirmar, uma <strong className="text-teal-100">saída automática</strong> será
                  debitada da conta selecionada. Quando o vale for marcado como{' '}
                  <strong className="text-teal-100">Descontado</strong>, o sistema registrará uma
                  <strong className="text-teal-100"> entrada de estorno</strong> para recompor o
                  caixa.
                </p>
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-300">
                  Motivo / Observação
                </Label>
                <Textarea
                  id="observacao"
                  placeholder="Ex: Adiantamento solicitado por motivo médico, vale transporte extra, etc."
                  value={formObservacao}
                  onChange={(e) => setFormObservacao(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 resize-none"
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModal}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : itemEmEdicao ? (
                  'Salvar Alterações'
                ) : (
                  'Confirmar Lançamento'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de Exclusão */}
      <AlertDialog
        open={!!itemParaExcluir}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-500">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Confirmar Exclusão
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente excluir este lançamento de {itemParaExcluir?.tipo} no valor de{' '}
              <strong className="text-slate-200">
                {formatarMoeda(itemParaExcluir?.valor || 0)}
              </strong>
              ? Esta ação removerá o registro do histórico do colaborador.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
            >
              Excluir Registro
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
