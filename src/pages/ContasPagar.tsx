import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  ArrowDownCircle,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  Building2,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  Calculator,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasPagarService } from '@/services/financeiro'
import type { ContaPagar, Setor, StatusConta } from '@/types/financeiro'
import { SETORES, formatarMoeda, formatarData } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function ContasPagar() {
  const { currentOption, selectedMonth } = useMonthFilter()
  const { toast } = useToast()

  const [contas, setContas] = useState<ContaPagar[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Estados dos Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ContaPagar | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ContaPagar | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [descricao, setDescricao] = useState('')
  const [setor, setSetor] = useState<Setor>('contabil')
  const [valor, setValor] = useState<string>('')
  const [dataVencimento, setDataVencimento] = useState<string>('')
  const [status, setStatus] = useState<StatusConta>('pendente')

  const carregarContas = useCallback(async () => {
    try {
      const records = await contasPagarService.listar()
      setContas(records)
    } catch (err) {
      console.error('Erro ao listar contas a pagar:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as contas a pagar.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarContas()
  }, [carregarContas])

  useRealtime<ContaPagar>('contas_pagar', () => {
    carregarContas()
  })

  // Abrir modal para novo item
  const handleNovo = () => {
    setItemEmEdicao(null)
    setDescricao('')
    setSetor('contabil')
    setValor('')
    // Data default no mês selecionado
    const today = new Date().toISOString().slice(0, 10)
    const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
    setDataVencimento(defaultData)
    setStatus('pendente')
    setModalAberto(true)
  }

  // Abrir modal para edição
  const handleEditar = (conta: ContaPagar) => {
    setItemEmEdicao(conta)
    setDescricao(conta.descricao)
    setSetor(conta.setor)
    setValor(String(conta.valor))
    const d = conta.data_vencimento ? conta.data_vencimento.slice(0, 10) : ''
    setDataVencimento(d)
    setStatus(conta.status || 'pendente')
    setModalAberto(true)
  }

  // Salvar formulário (criar ou atualizar)
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!descricao || !valor || !dataVencimento) {
      toast({
        title: 'Campos incompletos',
        description: 'Preencha descrição, valor e data de vencimento.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(valor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor numérico maior que zero.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        descricao,
        setor,
        valor: valorNum,
        data_vencimento: `${dataVencimento} 12:00:00.000Z`,
        status,
      }

      if (itemEmEdicao) {
        await contasPagarService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Conta atualizada!',
          description: 'A conta a pagar foi editada com sucesso.',
        })
      } else {
        await contasPagarService.criar(payload)
        toast({
          title: 'Conta cadastrada com sucesso!',
          description: 'A nova despesa já foi adicionada ao sistema.',
        })
      }

      setModalAberto(false)
      await carregarContas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Houve uma falha ao salvar a conta.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Excluir conta
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await contasPagarService.excluir(itemParaExcluir.id)
      toast({
        title: 'Conta excluída!',
        description: 'A conta foi removida do sistema.',
      })
      setItemParaExcluir(null)
      await carregarContas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Não foi possível excluir o registro.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem de contas
  const contasFiltradas = useMemo(() => {
    return contas.filter((c) => {
      // Filtro mês
      if (
        apenasMesSelecionado &&
        c.data_vencimento &&
        !c.data_vencimento.startsWith(selectedMonth)
      ) {
        return false
      }
      // Filtro status
      if (filtroStatus !== 'todos' && c.status !== filtroStatus) {
        return false
      }
      // Filtro setor
      if (filtroSetor !== 'todos' && c.setor !== filtroSetor) {
        return false
      }
      // Filtro busca textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = c.descricao.toLowerCase().includes(termo)
        const matchSetor = SETORES[c.setor]?.nome.toLowerCase().includes(termo)
        if (!matchDesc && !matchSetor) return false
      }
      return true
    })
  }, [contas, apenasMesSelecionado, selectedMonth, filtroStatus, filtroSetor, busca])

  // Total do recorte filtrado
  const totalFiltrado = useMemo(() => {
    return contasFiltradas.reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  const totalPago = useMemo(() => {
    return contasFiltradas
      .filter((c) => c.status === 'pago')
      .reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  const totalPendente = useMemo(() => {
    return contasFiltradas
      .filter((c) => c.status !== 'pago')
      .reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  const getSetorIcon = (s: Setor) => {
    switch (s) {
      case 'contabil':
        return <Calculator className="h-3.5 w-3.5 mr-1" />
      case 'marketing':
        return <Megaphone className="h-3.5 w-3.5 mr-1" />
      case 'cursos_treinamentos':
        return <GraduationCap className="h-3.5 w-3.5 mr-1" />
      case 'certificado_digital':
        return <ShieldCheck className="h-3.5 w-3.5 mr-1" />
      default:
        return <Building2 className="h-3.5 w-3.5 mr-1" />
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando contas a pagar...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header com Ação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowDownCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Contas a Pagar</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão detalhada de despesas operacionais por setor da Infolegis
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nova Conta
        </Button>
      </div>

      {/* Mini Cards de Resumo Rápido */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total Selecionado
            </span>
            <p className="text-xl font-bold text-slate-900 mt-1">{formatarMoeda(totalFiltrado)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {contasFiltradas.length} obrigações listadas
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-emerald-600 uppercase">
              Total Liquidado (Pago)
            </span>
            <p className="text-xl font-bold text-emerald-600 mt-1">{formatarMoeda(totalPago)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Comprovantes quitados</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-rose-600 uppercase">
              Pendente de Pagamento
            </span>
            <p className="text-xl font-bold text-rose-600 mt-1">{formatarMoeda(totalPendente)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">A vencer / Em aberto</p>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros e Busca */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por descrição ou setor..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtros em linha */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[130px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Status" />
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

              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-[160px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Setor" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Setores
                  </SelectItem>
                  {Object.values(SETORES).map((s) => (
                    <SelectItem key={s.id} value={s.id} className="text-xs">
                      {s.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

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
                {apenasMesSelecionado ? `Apenas ${currentOption.label}` : 'Ver Todos Meses'}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* TABELA COMPLETA */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-4 text-left">Vencimento</th>
                <th className="py-3 px-4 text-left">Descrição da Conta</th>
                <th className="py-3 px-4 text-left">Setor Responsável</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Valor (R$)</th>
                <th className="py-3 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Nenhuma conta a pagar encontrada com os filtros atuais.
                  </td>
                </tr>
              ) : (
                contasFiltradas.map((conta) => {
                  const setorInfo = SETORES[conta.setor]
                  const isPago = conta.status === 'pago'

                  return (
                    <tr key={conta.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-medium">
                        {formatarData(conta.data_vencimento)}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium">{conta.descricao}</td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${setorInfo?.cor}15`,
                            color: setorInfo?.cor || '#0F4C81',
                          }}
                        >
                          {getSetorIcon(conta.setor)}
                          {setorInfo?.nome || conta.setor}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        {isPago ? (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-0 text-[10px] font-semibold gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            Pago
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-0 text-[10px] font-semibold gap-1">
                            <Clock className="h-3 w-3" />
                            Pendente
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-rose-600 whitespace-nowrap text-sm">
                        {formatarMoeda(conta.valor)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(conta)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded"
                            title="Editar conta"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(conta)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Excluir conta"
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

      {/* MODAL DE CRIAÇÃO / EDIÇÃO */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-md bg-white border-[#E5E9F0]">
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {itemEmEdicao ? 'Editar Conta a Pagar' : 'Cadastrar Nova Conta a Pagar'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha os dados da obrigação financeira para controle de despesas.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold text-slate-700">
                  Descrição da despesa *
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex.: Aluguel do escritório, Folha de pagamento..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="setor" className="text-xs font-semibold text-slate-700">
                  Setor responsável *
                </Label>
                <Select value={setor} onValueChange={(val: Setor) => setSetor(val)}>
                  <SelectTrigger id="setor" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione o setor" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {Object.values(SETORES).map((s) => (
                      <SelectItem key={s.id} value={s.id} className="text-xs">
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="valor" className="text-xs font-semibold text-slate-700">
                    Valor (R$) *
                  </Label>
                  <Input
                    id="valor"
                    type="number"
                    step="0.01"
                    placeholder="0,00"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="vencimento" className="text-xs font-semibold text-slate-700">
                    Data de Vencimento *
                  </Label>
                  <Input
                    id="vencimento"
                    type="date"
                    value={dataVencimento}
                    onChange={(e) => setDataVencimento(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="status" className="text-xs font-semibold text-slate-700">
                  Situação do Pagamento
                </Label>
                <Select value={status} onValueChange={(val: StatusConta) => setStatus(val)}>
                  <SelectTrigger id="status" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="pendente" className="text-xs">
                      Pendente
                    </SelectItem>
                    <SelectItem value="pago" className="text-xs">
                      Pago (Quitado)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setModalAberto(false)}
                className="text-xs border-[#E5E9F0]"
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
                ) : (
                  'Salvar Conta'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* CONFIRMAÇÃO DE EXCLUSÃO */}
      <AlertDialog
        open={!!itemParaExcluir}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white border-[#E5E9F0]">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-600">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-800">
                Confirmar Exclusão
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-500">
              Deseja realmente excluir a conta a pagar{' '}
              <strong className="text-slate-700">"{itemParaExcluir?.descricao}"</strong> no valor de{' '}
              <strong className="text-slate-700">
                {formatarMoeda(itemParaExcluir?.valor || 0)}
              </strong>
              ? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#E5E9F0]">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              Excluir Conta
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
