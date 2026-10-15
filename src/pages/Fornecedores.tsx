import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Truck,
  Plus,
  Pencil,
  Trash2,
  Search,
  Building,
  User,
  Phone,
  Mail,
  MapPin,
  Loader2,
  AlertCircle,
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
import { fornecedoresService } from '@/services/fornecedores'
import type { Fornecedor, TipoFornecedor } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Fornecedores() {
  const { toast } = useToast()

  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Fornecedor | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Fornecedor | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<TipoFornecedor>('pj')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [endereco, setEndereco] = useState('')
  const [observacao, setObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isFornecedorDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      return Boolean(
        nome.trim() ||
        tipo !== 'pj' ||
        cpfCnpj.trim() ||
        telefone.trim() ||
        email.trim() ||
        endereco.trim() ||
        observacao.trim(),
      )
    }
    return (
      nome.trim() !== (itemEmEdicao.nome || '').trim() ||
      tipo !== (itemEmEdicao.tipo || 'pj') ||
      cpfCnpj.trim() !== (itemEmEdicao.cpf_cnpj || '').trim() ||
      telefone.trim() !== (itemEmEdicao.telefone || '').trim() ||
      email.trim() !== (itemEmEdicao.email || '').trim() ||
      endereco.trim() !== (itemEmEdicao.endereco || '').trim() ||
      observacao.trim() !== (itemEmEdicao.observacao || '').trim()
    )
  }, [modalAberto, itemEmEdicao, nome, tipo, cpfCnpj, telefone, email, endereco, observacao])

  const tentarFecharModal = () => {
    if (isFornecedorDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const carregarFornecedores = useCallback(async () => {
    try {
      const records = await fornecedoresService.listar()
      setFornecedores(records)
    } catch (err) {
      console.error('Erro ao listar fornecedores:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os fornecedores cadastrados.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarFornecedores()
  }, [carregarFornecedores])

  useRealtime<Fornecedor>('fornecedores', () => {
    carregarFornecedores()
  })

  // Formatador de CPF/CNPJ enquanto digita
  const handleCpfCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '')
    if (tipo === 'pf') {
      const digits = raw.slice(0, 11)
      let formatted = digits
      if (digits.length > 9) {
        formatted = digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{1,2})$/, '$1.$2.$3-$4')
      } else if (digits.length > 6) {
        formatted = digits.replace(/^(\d{3})(\d{3})(\d{1,3})$/, '$1.$2.$3')
      } else if (digits.length > 3) {
        formatted = digits.replace(/^(\d{3})(\d{1,3})$/, '$1.$2')
      }
      setCpfCnpj(formatted)
    } else {
      const digits = raw.slice(0, 14)
      let formatted = digits
      if (digits.length > 12) {
        formatted = digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, '$1.$2.$3/$4-$5')
      } else if (digits.length > 8) {
        formatted = digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4})$/, '$1.$2.$3/$4')
      } else if (digits.length > 5) {
        formatted = digits.replace(/^(\d{2})(\d{3})(\d{1,3})$/, '$1.$2.$3')
      } else if (digits.length > 2) {
        formatted = digits.replace(/^(\d{2})(\d{1,3})$/, '$1.$2')
      }
      setCpfCnpj(formatted)
    }
  }

  // Formatador de telefone brasileiro: (61) 98765-4321 ou (61) 3321-4001
  const handleTelefoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 11)
    let formatted = raw
    if (raw.length > 10) {
      formatted = raw.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    } else if (raw.length > 6) {
      formatted = raw.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3')
    } else if (raw.length > 2) {
      formatted = raw.replace(/^(\d{2})(\d{0,5})$/, '($1) $2')
    }
    setTelefone(formatted)
  }

  // Abrir modal para novo cadastro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setNome('')
    setTipo('pj')
    setCpfCnpj('')
    setTelefone('')
    setEmail('')
    setEndereco('')
    setObservacao('')
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: Fornecedor) => {
    setItemEmEdicao(item)
    setNome(item.nome)
    setTipo(item.tipo || 'pj')
    setCpfCnpj(item.cpf_cnpj || '')
    setTelefone(item.telefone || '')
    setEmail(item.email || '')
    setEndereco(item.endereco || '')
    setObservacao(item.observacao || '')
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe o nome ou a razão social do fornecedor.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        nome: nome.trim(),
        tipo,
        cpf_cnpj: cpfCnpj.trim() || undefined,
        telefone: telefone.trim() || undefined,
        email: email.trim() || undefined,
        endereco: endereco.trim() || undefined,
        observacao: observacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await fornecedoresService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Fornecedor atualizado!',
          description: 'Os dados do fornecedor foram alterados com sucesso.',
        })
      } else {
        await fornecedoresService.criar(payload)
        toast({
          title: 'Fornecedor cadastrado!',
          description: 'Novo fornecedor adicionado com sucesso ao sistema.',
        })
      }

      setModalAberto(false)
      await carregarFornecedores()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar fornecedor',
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
      await fornecedoresService.excluir(itemParaExcluir.id)
      toast({
        title: 'Fornecedor excluído!',
        description: 'O cadastro do fornecedor foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarFornecedores()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description:
          error?.message || 'Falha ao remover fornecedor. Verifique se há vínculos pendentes.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const fornecedoresFiltrados = useMemo(() => {
    return fornecedores.filter((f) => {
      if (filtroTipo !== 'todos' && f.tipo !== filtroTipo) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (f.nome || '').toLowerCase().includes(termo)
        const matchDoc = (f.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchEmail = (f.email || '').toLowerCase().includes(termo)
        const matchTel = (f.telefone || '').toLowerCase().includes(termo)
        const matchEnd = (f.endereco || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDoc && !matchEmail && !matchTel && !matchEnd) {
          return false
        }
      }
      return true
    })
  }, [fornecedores, filtroTipo, busca])

  // Contadores
  const totalGeral = fornecedores.length
  const totalEmpresas = fornecedores.filter((f) => f.tipo === 'pj').length
  const totalPF = fornecedores.filter((f) => f.tipo === 'pf').length

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando fornecedores...</p>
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
              <Truck className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Fornecedores</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão cadastral de fornecedores de serviços, materiais, softwares e consultorias da
            Infolegis
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Novo Fornecedor
        </Button>
      </div>

      {/* Cards de Métricas Cadastrais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total de Fornecedores
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalGeral}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Parceiros ativos no sistema</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Empresas (PJ)
              </span>
              <p className="text-2xl font-bold text-[#00A3A1] mt-1">{totalEmpresas}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Pessoas jurídicas fornecedoras</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Building className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Pessoas Físicas (PF)
              </span>
              <p className="text-2xl font-bold text-slate-700 mt-1">{totalPF}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Autônomos e prestadores individuais
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center">
              <User className="h-5 w-5" />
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
                placeholder="Buscar por razão social, nome fantasia, CPF/CNPJ, e-mail, telefone ou endereço..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtro por Tipo */}
            <div className="flex items-center gap-2">
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo de fornecedor" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Tipos
                  </SelectItem>
                  <SelectItem value="pj" className="text-xs">
                    Empresas (PJ)
                  </SelectItem>
                  <SelectItem value="pf" className="text-xs">
                    Pessoas Físicas (PF)
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Fornecedores */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                <th className="py-2.5 px-3 text-left min-w-[160px]">Nome / Razão Social</th>
                <th className="py-2.5 px-3 text-left w-36">CPF / CNPJ</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[200px]">Contato</th>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Endereço</th>
                <th className="py-2.5 px-3 text-center w-24">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fornecedoresFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Truck className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    Nenhum fornecedor encontrado para os critérios de busca.
                  </td>
                </tr>
              ) : (
                fornecedoresFiltrados.map((f) => {
                  const isPJ = f.tipo === 'pj'
                  return (
                    <tr key={f.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Tipo */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <Badge
                          variant="outline"
                          className={
                            isPJ
                              ? 'bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/30 font-semibold text-[10px] px-2 py-0.5'
                              : 'bg-[#00A3A1]/10 text-[#00A3A1] border-[#00A3A1]/30 font-semibold text-[10px] px-2 py-0.5'
                          }
                        >
                          {isPJ ? (
                            <>
                              <Building className="h-3 w-3 mr-1" />
                              Empresa
                            </>
                          ) : (
                            <>
                              <User className="h-3 w-3 mr-1" />
                              PF
                            </>
                          )}
                        </Badge>
                      </td>

                      {/* Nome / Razão Social */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="font-semibold text-slate-900 text-xs sm:text-sm leading-snug">
                          {f.nome}
                        </div>
                        {f.observacao && (
                          <p
                            className="text-[11px] text-slate-400 mt-0.5 block break-words"
                            title={f.observacao}
                          >
                            <span className="font-medium text-slate-500">Obs:</span> {f.observacao}
                          </p>
                        )}
                      </td>

                      {/* CPF / CNPJ */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {f.cpf_cnpj ? (
                          <span className="font-mono bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 text-[11px]">
                            {f.cpf_cnpj}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Não informado</span>
                        )}
                      </td>

                      {/* Contato */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="space-y-0.5">
                          {f.telefone ? (
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px]">{f.telefone}</span>
                            </div>
                          ) : null}
                          {f.email ? (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px] break-all">{f.email}</span>
                            </div>
                          ) : null}
                          {!f.telefone && !f.email && (
                            <span className="text-slate-400 italic text-[11px]">Sem contato</span>
                          )}
                        </div>
                      </td>

                      {/* Endereço */}
                      <td className="py-2.5 px-3 break-words">
                        {f.endereco ? (
                          <div className="flex items-start gap-1.5 text-slate-600 text-[11px]">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="leading-snug" title={f.endereco}>
                              {f.endereco}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Não informado</span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(f)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar fornecedor"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(f)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir fornecedor"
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

      {/* Diálogo de confirmação de descarte de fornecedor */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* MODAL CRIAR / EDITAR FORNECEDOR */}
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
          preventClose={isFornecedorDirty}
          onCloseAttempt={tentarFecharModal}
          className="sm:max-w-lg bg-[#151821] border-[#222736] text-slate-100 max-h-[90vh] overflow-y-auto shadow-2xl"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
                <Truck className="h-5 w-5 text-sky-400" />
                {itemEmEdicao ? 'Editar Fornecedor' : 'Cadastrar Novo Fornecedor'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Preencha os dados cadastrais do fornecedor. O registro ficará disponível para
                vínculo em Contas a Pagar.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seletor Tipo (Pessoa Física ou Empresa) */}
              <div className="space-y-1.5">
                <Label htmlFor="tipo" className="text-xs font-semibold text-slate-300">
                  Tipo de Fornecedor *
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTipo('pj')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pj'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 shadow-xs'
                        : 'bg-[#0B0C11] text-slate-300 border-[#222736] hover:bg-[#1a1f2e]'
                    }`}
                  >
                    <Building className="h-4 w-4" />
                    Empresa (Pessoa Jurídica)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo('pf')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pf'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/50 shadow-xs'
                        : 'bg-[#0B0C11] text-slate-300 border-[#222736] hover:bg-[#1a1f2e]'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    Pessoa Física
                  </button>
                </div>
              </div>

              {/* Nome ou Razão Social */}
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-300">
                  {tipo === 'pj' ? 'Razão Social ou Nome Fantasia *' : 'Nome Completo *'}
                </Label>
                <Input
                  id="nome"
                  placeholder={
                    tipo === 'pj'
                      ? 'Ex.: TechHost Cloud & Infraestrutura Ltda'
                      : 'Ex.: Roberto Mendes'
                  }
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  required
                />
              </div>

              {/* Grid CPF/CNPJ e Telefone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cpfCnpj" className="text-xs font-semibold text-slate-300">
                    {tipo === 'pj' ? 'CNPJ' : 'CPF'}
                  </Label>
                  <Input
                    id="cpfCnpj"
                    placeholder={tipo === 'pj' ? '00.000.000/0000-00' : '000.000.000-00'}
                    value={cpfCnpj}
                    onChange={handleCpfCnpjChange}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="telefone" className="text-xs font-semibold text-slate-300">
                    Telefone / Celular
                  </Label>
                  <Input
                    id="telefone"
                    placeholder="(00) 00000-0000"
                    value={telefone}
                    onChange={handleTelefoneChange}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              {/* E-mail */}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-300">
                  E-mail de Contato / Financeiro
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="financeiro@fornecedor.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              {/* Endereço */}
              <div className="space-y-1.5">
                <Label htmlFor="endereco" className="text-xs font-semibold text-slate-300">
                  Endereço Comercial
                </Label>
                <Input
                  id="endereco"
                  placeholder="Ex.: Rua, Número, Bairro, Cidade - UF, CEP"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-300">
                  Observações Internas
                </Label>
                <Textarea
                  id="observacao"
                  rows={3}
                  placeholder="Detalhes de contrato, chave PIX, dados bancários ou prazos habituais..."
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 text-xs resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-[#222736]">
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
                ) : (
                  'Salvar Fornecedor'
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
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <div className="flex items-center gap-2 text-rose-500">
              <AlertCircle className="h-5 w-5" />
              <AlertDialogTitle className="text-base font-bold text-slate-100">
                Confirmar Exclusão de Fornecedor
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente remover o fornecedor{' '}
              <strong className="text-slate-200">"{itemParaExcluir?.nome}"</strong>? Esta ação
              removerá os dados cadastrais do banco de dados.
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
              Excluir Fornecedor
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
