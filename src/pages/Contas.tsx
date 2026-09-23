import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Landmark,
  Plus,
  Pencil,
  Trash2,
  Search,
  Building2,
  Wallet,
  Coins,
  Loader2,
  AlertCircle,
  FileText,
  CreditCard,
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
import { useToast } from '@/hooks/use-toast'
import { contasService } from '@/services/contas'
import type { ContaBancaria, TipoContaBancaria } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

export default function Contas() {
  const { toast } = useToast()

  const [contas, setContas] = useState<ContaBancaria[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ContaBancaria | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ContaBancaria | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [nome, setNome] = useState('')
  const [instituicao, setInstituicao] = useState('')
  const [tipo, setTipo] = useState<TipoContaBancaria>('banco')
  const [observacao, setObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isContaDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      return Boolean(nome.trim() || instituicao.trim() || tipo !== 'banco' || observacao.trim())
    }
    return (
      nome.trim() !== (itemEmEdicao.nome || '').trim() ||
      instituicao.trim() !== (itemEmEdicao.instituicao || '').trim() ||
      tipo !== (itemEmEdicao.tipo || 'banco') ||
      observacao.trim() !== (itemEmEdicao.observacao || '').trim()
    )
  }, [modalAberto, itemEmEdicao, nome, instituicao, tipo, observacao])

  const tentarFecharModal = () => {
    if (isContaDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const carregarContas = useCallback(async () => {
    try {
      const records = await contasService.listar()
      setContas(records)
    } catch (err) {
      console.error('Erro ao listar contas:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as contas e caixas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarContas()
  }, [carregarContas])

  useRealtime<ContaBancaria>('contas', () => {
    carregarContas()
  })

  // Abrir modal para novo cadastro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setNome('')
    setInstituicao('')
    setTipo('banco')
    setObservacao('')
    setModalAberto(true)
  }

  // Atalho rápido para criar Caixa
  const handleNovoCaixa = () => {
    setItemEmEdicao(null)
    setNome('Caixa da Empresa')
    setInstituicao('Caixa Interno')
    setTipo('caixa')
    setObservacao('Controle de numerário em dinheiro físico da empresa.')
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: ContaBancaria) => {
    setItemEmEdicao(item)
    setNome(item.nome)
    setInstituicao(item.instituicao)
    setTipo(item.tipo || 'banco')
    setObservacao(item.observacao || '')
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim() || !instituicao.trim()) {
      toast({
        title: 'Campos obrigatórios',
        description: 'Por favor, preencha o nome da conta e a instituição.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        nome: nome.trim(),
        instituicao: instituicao.trim(),
        tipo,
        observacao: observacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await contasService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Conta atualizada!',
          description: 'Os dados da conta bancária/caixa foram salvos com sucesso.',
        })
      } else {
        await contasService.criar(payload)
        toast({
          title: 'Conta cadastrada!',
          description: 'Nova conta bancária/caixa adicionada com sucesso.',
        })
      }

      setModalAberto(false)
      await carregarContas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar conta',
        description: error?.message || 'Falha ao salvar informações no banco de dados.',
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
      await contasService.excluir(itemParaExcluir.id)
      toast({
        title: 'Conta excluída!',
        description: 'A conta bancária/caixa foi removida do sistema.',
      })
      setItemParaExcluir(null)
      await carregarContas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir conta',
        description:
          error?.message ||
          'Não foi possível excluir a conta. Verifique se existem lançamentos vinculados.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const contasFiltradas = useMemo(() => {
    return contas.filter((c) => {
      if (filtroTipo !== 'todos') {
        const cTipo = c.tipo || 'banco'
        if (cTipo !== filtroTipo) return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(termo)
        const matchInst = (c.instituicao || '').toLowerCase().includes(termo)
        const matchObs = (c.observacao || '').toLowerCase().includes(termo)
        if (!matchNome && !matchInst && !matchObs) return false
      }
      return true
    })
  }, [contas, filtroTipo, busca])

  // Contadores
  const totalGeral = contas.length
  const totalBancos = contas.filter((c) => (c.tipo || 'banco') === 'banco').length
  const totalCaixa = contas.filter((c) => c.tipo === 'caixa').length

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando contas e caixas...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header Principal */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Landmark className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Contas & Caixa</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cadastro de contas bancárias e caixas da empresa para destino e custódia de recebimentos
          </p>
        </div>
        <div className="flex items-center gap-2">
          {totalCaixa === 0 && (
            <Button
              variant="outline"
              onClick={handleNovoCaixa}
              className="border-[#00A3A1] text-[#00A3A1] hover:bg-[#00A3A1]/10 text-xs sm:text-sm h-10 px-3.5 shadow-xs"
            >
              <Coins className="h-4 w-4 mr-1.5" />+ Criar Caixa da Empresa
            </Button>
          )}
          <Button
            onClick={handleNovo}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Nova Conta
          </Button>
        </div>
      </div>

      {/* Cards de Métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total de Contas
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalGeral}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Contas e caixas cadastrados</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Landmark className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Contas Bancárias
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalBancos}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Bancos e instituições digitais</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Caixa da Empresa
              </span>
              <p className="text-2xl font-bold text-[#00A3A1] mt-1">{totalCaixa}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Numerário e dinheiro físico</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Wallet className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Busca e Filtro */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por nome da conta, instituição bancária ou observações..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtro por Tipo */}
            <div className="flex items-center gap-2">
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo de conta" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Tipos
                  </SelectItem>
                  <SelectItem value="banco" className="text-xs">
                    Contas Bancárias
                  </SelectItem>
                  <SelectItem value="caixa" className="text-xs">
                    Caixa da Empresa
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>
      {/* Tabela de Contas */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-3 px-4 text-left">Tipo</th>
                <th className="py-3 px-4 text-left">Nome da Conta</th>
                <th className="py-3 px-4 text-left">Instituição</th>
                <th className="py-3 px-4 text-left">Observações / Detalhes</th>
                <th className="py-3 px-4 text-center">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-12 text-center text-slate-400">
                    Nenhuma conta cadastrada ou encontrada para a busca informada.
                  </td>
                </tr>
              ) : (
                contasFiltradas.map((c) => {
                  const isCaixa = c.tipo === 'caixa'
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tipo */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={`text-[10px] font-bold px-2 py-0.5 border-0 ${
                            isCaixa
                              ? 'bg-[#00A3A1]/15 text-[#00A3A1]'
                              : 'bg-[#0F4C81]/15 text-[#0F4C81]'
                          }`}
                        >
                          {isCaixa ? (
                            <span className="flex items-center gap-1">
                              <Wallet className="h-3 w-3" />
                              Caixa
                            </span>
                          ) : (
                            <span className="flex items-center gap-1">
                              <Building2 className="h-3 w-3" />
                              Banco
                            </span>
                          )}
                        </Badge>
                      </td>

                      {/* Nome */}
                      <td className="py-3 px-4 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          {isCaixa ? (
                            <Coins className="h-4 w-4 text-[#00A3A1] shrink-0" />
                          ) : (
                            <CreditCard className="h-4 w-4 text-[#0F4C81] shrink-0" />
                          )}
                          <span>{c.nome}</span>
                        </div>
                      </td>

                      {/* Instituição */}
                      <td className="py-3 px-4 text-slate-700 font-medium whitespace-nowrap">
                        {c.instituicao}
                      </td>

                      {/* Observações */}
                      <td className="py-3 px-4 text-slate-500">
                        {c.observacao ? (
                          <div className="flex items-start gap-1 max-w-md">
                            <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="truncate" title={c.observacao}>
                              {c.observacao}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">-</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(c)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded"
                            title="Editar conta"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(c)}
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

      {/* Diálogo de confirmação de descarte de conta */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* MODAL CRIAR / EDITAR */}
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
          className="sm:max-w-md bg-white border-[#E5E9F0]"
          onPointerDownOutside={(e) => {
            if (isContaDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isContaDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {itemEmEdicao ? 'Editar Conta / Caixa' : 'Cadastrar Nova Conta'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Informe o nome de identificação da conta, instituição correspondente e tipo (banco
                ou caixa físico).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Nome da Conta */}
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  Nome da Conta *
                </Label>
                <Input
                  id="nome"
                  placeholder="Ex.: Banco do Brasil — CC, Caixa da Empresa, Nubank PJ..."
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Instituição e Tipo */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="instituicao" className="text-xs font-semibold text-slate-700">
                    Instituição *
                  </Label>
                  <Input
                    id="instituicao"
                    placeholder="Ex.: Banco do Brasil, Caixa Interno, Nubank..."
                    value={instituicao}
                    onChange={(e) => setInstituicao(e.target.value)}
                    className="bg-slate-50 border-[#E5E9F0]"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="tipo" className="text-xs font-semibold text-slate-700">
                    Tipo de Conta *
                  </Label>
                  <Select value={tipo} onValueChange={(val: TipoContaBancaria) => setTipo(val)}>
                    <SelectTrigger id="tipo" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="banco" className="text-xs">
                        Banco (Conta Bancária)
                      </SelectItem>
                      <SelectItem value="caixa" className="text-xs">
                        Caixa (Dinheiro da Empresa)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Observações */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-700">
                  Observações / Dados adicionais (opcional)
                </Label>
                <Textarea
                  id="observacao"
                  placeholder="Agência, conta, chave PIX principal ou responsáveis pelo manuseio..."
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0] resize-none h-20"
                />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModal}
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
              Deseja realmente excluir a conta{' '}
              <strong className="text-slate-700">"{itemParaExcluir?.nome}"</strong> (
              {itemParaExcluir?.instituicao})? Certifique-se de que nenhum lançamento dependa dela.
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
