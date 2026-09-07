import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  ArrowUpCircle,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  Loader2,
  AlertCircle,
  Building2,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  Calculator,
  Coins,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Link } from 'react-router-dom'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasReceberService } from '@/services/financeiro'
import { clientesService } from '@/services/clientes'
import type { ContaReceber, Cliente, Setor } from '@/types/financeiro'
import { SETORES, formatarMoeda, formatarData } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function ContasReceber() {
  const { currentOption, selectedMonth } = useMonthFilter()
  const { toast } = useToast()

  const [receitas, setReceitas] = useState<ContaReceber[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [filtroCliente, setFiltroCliente] = useState<string>('todos')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ContaReceber | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ContaReceber | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [descricao, setDescricao] = useState('')
  const [setor, setSetor] = useState<Setor>('contabil')
  const [clienteId, setClienteId] = useState<string>('nenhum')
  const [origem, setOrigem] = useState('')
  const [valor, setValor] = useState<string>('')
  const [dataVencimento, setDataVencimento] = useState<string>('')

  const carregarDados = useCallback(async () => {
    try {
      const [recordsReceber, recordsClientes] = await Promise.all([
        contasReceberService.listar(),
        clientesService.listar(),
      ])
      setReceitas(recordsReceber)
      setClientes(recordsClientes)
    } catch (err) {
      console.error('Erro ao listar dados:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as contas a receber ou clientes.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<ContaReceber>('contas_receber', () => {
    carregarDados()
  })
  useRealtime<Cliente>('clientes', () => {
    carregarDados()
  })

  // Ao alterar o setor no modal, seleciona a primeira subdivisão correspondente
  const handleSetorChange = (novoSetor: Setor) => {
    setSetor(novoSetor)
    const subdivisoes = SETORES[novoSetor]?.subdivisoes || []
    if (subdivisoes.length > 0) {
      setOrigem(subdivisoes[0])
    } else {
      setOrigem('')
    }
  }

  // Abrir modal para novo registro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setDescricao('')
    setSetor('contabil')
    setClienteId('nenhum')
    setOrigem(SETORES.contabil.subdivisoes[0])
    setValor('')
    const today = new Date().toISOString().slice(0, 10)
    const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
    setDataVencimento(defaultData)
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: ContaReceber) => {
    setItemEmEdicao(item)
    setDescricao(item.descricao)
    setSetor(item.setor)
    setClienteId(item.cliente || 'nenhum')
    setOrigem(item.origem)
    setValor(String(item.valor))
    const d = item.data_vencimento ? item.data_vencimento.slice(0, 10) : ''
    setDataVencimento(d)
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!descricao || !origem || !valor || !dataVencimento) {
      toast({
        title: 'Campos incompletos',
        description: 'Por favor, preencha descrição, setor, origem, valor e data.',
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
        origem,
        valor: valorNum,
        data_vencimento: `${dataVencimento} 12:00:00.000Z`,
        cliente: clienteId !== 'nenhum' ? clienteId : undefined,
      }

      if (itemEmEdicao) {
        await contasReceberService.atualizar(itemEmEdicao.id, {
          ...payload,
          cliente: clienteId !== 'nenhum' ? clienteId : null,
        })
        toast({
          title: 'Receita atualizada!',
          description: 'A receita foi editada com sucesso.',
        })
      } else {
        await contasReceberService.criar(payload)
        toast({
          title: 'Receita cadastrada!',
          description: 'Nova receita registrada com sucesso.',
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Falha ao salvar receita.',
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
      await contasReceberService.excluir(itemParaExcluir.id)
      toast({
        title: 'Receita excluída!',
        description: 'O registro foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover receita.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const receitasFiltradas = useMemo(() => {
    return receitas.filter((r) => {
      if (
        apenasMesSelecionado &&
        r.data_vencimento &&
        !r.data_vencimento.startsWith(selectedMonth)
      ) {
        return false
      }
      if (filtroSetor !== 'todos' && r.setor !== filtroSetor) {
        return false
      }
      if (filtroCliente !== 'todos') {
        if (filtroCliente === 'sem_cliente' && r.cliente) return false
        if (filtroCliente !== 'sem_cliente' && r.cliente !== filtroCliente) return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const clienteNome = r.expand?.cliente?.nome?.toLowerCase() || ''
        const matchDesc = r.descricao.toLowerCase().includes(termo)
        const matchOrigem = r.origem.toLowerCase().includes(termo)
        const matchSetor = SETORES[r.setor]?.nome.toLowerCase().includes(termo)
        const matchCliente = clienteNome.includes(termo)
        if (!matchDesc && !matchOrigem && !matchSetor && !matchCliente) return false
      }
      return true
    })
  }, [receitas, apenasMesSelecionado, selectedMonth, filtroSetor, filtroCliente, busca])

  // Totalizadores
  const totalReceitas = useMemo(() => {
    return receitasFiltradas.reduce((acc, r) => acc + Number(r.valor || 0), 0)
  }, [receitasFiltradas])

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
        <p className="text-sm text-slate-500">Carregando contas a receber...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Contas a Receber</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão de receitas por setor e origens de cursos, consultorias e certificado digital
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Nova Receita
        </Button>
      </div>

      {/* Mini Cards de Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total a Receber
            </span>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              {formatarMoeda(totalReceitas)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {receitasFiltradas.length} entradas listadas
            </p>
          </CardContent>
        </Card>

        {Object.values(SETORES).map((s) => {
          const totalSetor = receitasFiltradas
            .filter((r) => r.setor === s.id)
            .reduce((sum, r) => sum + Number(r.valor || 0), 0)

          return (
            <Card key={s.id} className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">{s.nome}</span>
                <p className="text-lg font-bold text-slate-800 mt-1">{formatarMoeda(totalSetor)}</p>
                <div className="flex items-center gap-1 text-[11px] text-slate-400 mt-0.5">
                  <Coins className="h-3 w-3" />
                  Receita do setor
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>

      {/* Barra de Filtros */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por descrição, cliente, setor ou origem..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtros em linha */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-[150px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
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

              <Select value={filtroCliente} onValueChange={setFiltroCliente}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Cliente" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Clientes
                  </SelectItem>
                  <SelectItem value="sem_cliente" className="text-xs">
                    Sem cliente vinculado
                  </SelectItem>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.nome} ({c.tipo === 'pj' ? 'PJ' : 'PF'})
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
                <th className="py-3 px-4 text-left">Vencimento / Data</th>
                <th className="py-3 px-4 text-left">Descrição da Receita</th>
                <th className="py-3 px-4 text-left">Cliente / Empresa</th>
                <th className="py-3 px-4 text-left">Setor</th>
                <th className="py-3 px-4 text-left">Origem / Subdivisão</th>
                <th className="py-3 px-4 text-right">Valor (R$)</th>
                <th className="py-3 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receitasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Nenhuma conta a receber encontrada para os filtros atuais.
                  </td>
                </tr>
              ) : (
                receitasFiltradas.map((r) => {
                  const setorInfo = SETORES[r.setor]
                  const clienteVinculado = r.expand?.cliente
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600 font-medium">
                        {formatarData(r.data_vencimento)}
                      </td>
                      <td className="py-3 px-4 text-slate-900 font-medium">{r.descricao}</td>
                      {/* Cliente */}
                      <td className="py-3 px-4">
                        {clienteVinculado ? (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center justify-center h-4 w-4 rounded-full text-[9px] font-bold ${
                                clienteVinculado.tipo === 'pj'
                                  ? 'bg-[#0F4C81]/15 text-[#0F4C81]'
                                  : 'bg-[#00A3A1]/15 text-[#00A3A1]'
                              }`}
                              title={clienteVinculado.tipo === 'pj' ? 'Empresa' : 'Pessoa Física'}
                            >
                              {clienteVinculado.tipo === 'pj' ? 'PJ' : 'PF'}
                            </span>
                            <span
                              className="font-semibold text-slate-800 text-[11px] truncate max-w-[170px]"
                              title={clienteVinculado.nome}
                            >
                              {clienteVinculado.nome}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">
                            Geral / Não atribuído
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold"
                          style={{
                            backgroundColor: `${setorInfo?.cor}15`,
                            color: setorInfo?.cor || '#0F4C81',
                          }}
                        >
                          {getSetorIcon(r.setor)}
                          {setorInfo?.nome || r.setor}
                        </span>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-semibold text-slate-700 bg-slate-100 px-2 py-0.5 rounded text-[11px]">
                          {r.setor === 'certificado_digital'
                            ? 'Certificado Digital'
                            : `${setorInfo?.nome} — ${r.origem}`}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-bold text-emerald-600 whitespace-nowrap text-sm">
                        {formatarMoeda(r.valor)}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(r)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded"
                            title="Editar receita"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(r)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded"
                            title="Excluir receita"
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

      {/* MODAL CRIAR / EDITAR */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-md bg-white border-[#E5E9F0]">
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {itemEmEdicao ? 'Editar Conta a Receber' : 'Cadastrar Nova Conta a Receber'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha os dados da receita indicando o setor e a origem específica do recurso.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold text-slate-700">
                  Descrição da receita *
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex.: Honorários Cliente ALFA, Turma 12 Inglês..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Cliente Selecionado */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cliente" className="text-xs font-semibold text-slate-700">
                    Cliente ou Empresa vinculada (opcional)
                  </Label>
                  <Link
                    to="/clientes"
                    target="_blank"
                    className="text-[11px] text-[#0F4C81] hover:underline font-medium"
                  >
                    + Gerenciar clientes
                  </Link>
                </div>
                <Select value={clienteId} onValueChange={setClienteId}>
                  <SelectTrigger id="cliente" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione o cliente (ou deixe sem)" />
                  </SelectTrigger>
                  <SelectContent className="bg-white max-h-60">
                    <SelectItem value="nenhum" className="text-xs text-slate-500">
                      Nenhum cliente (venda avulsa / geral)
                    </SelectItem>
                    {clientes.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.nome} &bull; {c.tipo === 'pj' ? 'Empresa (PJ)' : 'Pessoa Física (PF)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="setor" className="text-xs font-semibold text-slate-700">
                    Setor de Origem *
                  </Label>
                  <Select value={setor} onValueChange={(val: Setor) => handleSetorChange(val)}>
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

                <div className="space-y-1.5">
                  <Label htmlFor="origem" className="text-xs font-semibold text-slate-700">
                    Origem / Subdivisão *
                  </Label>
                  <Select value={origem} onValueChange={setOrigem}>
                    <SelectTrigger id="origem" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione a origem" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {(SETORES[setor]?.subdivisoes || []).map((sub) => (
                        <SelectItem key={sub} value={sub} className="text-xs">
                          {sub}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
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
                    Data Prevista / Vencimento *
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
                  'Salvar Receita'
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
              Deseja realmente excluir a receita{' '}
              <strong className="text-slate-700">"{itemParaExcluir?.descricao}"</strong> no valor de{' '}
              <strong className="text-slate-700">
                {formatarMoeda(itemParaExcluir?.valor || 0)}
              </strong>
              ? Esta ação removerá o registro do sistema.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#E5E9F0]">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              Excluir Receita
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
