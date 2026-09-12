import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  Building,
  User,
  Phone,
  Mail,
  MapPin,
  FileText,
  Loader2,
  AlertCircle,
  FileSpreadsheet,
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
import { clientesService } from '@/services/clientes'
import type { Cliente, TipoCliente } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

export default function Clientes() {
  const { toast } = useToast()

  const [clientes, setClientes] = useState<Cliente[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Cliente | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Cliente | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<TipoCliente>('pj')
  const [cpfCnpj, setCpfCnpj] = useState('')
  const [telefone, setTelefone] = useState('')
  const [email, setEmail] = useState('')
  const [endereco, setEndereco] = useState('')
  const [observacao, setObservacao] = useState('')

  const carregarClientes = useCallback(async () => {
    try {
      const records = await clientesService.listar()
      setClientes(records)
    } catch (err) {
      console.error('Erro ao listar clientes:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os clientes e empresas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarClientes()
  }, [carregarClientes])

  useRealtime<Cliente>('clientes', () => {
    carregarClientes()
  })

  // Formatador de CPF/CNPJ enquanto digita
  const handleCpfCnpjChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '')
    if (tipo === 'pf') {
      // Formata CPF: 000.000.000-00 (máximo 11 dígitos)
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
      // Formata CNPJ: 00.000.000/0000-00 (máximo 14 dígitos)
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
  const handleEditar = (item: Cliente) => {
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
        description: 'Por favor, informe o nome ou a razão social do cliente.',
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
        await clientesService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Cliente atualizado!',
          description: 'Os dados do cliente foram alterados com sucesso.',
        })
      } else {
        await clientesService.criar(payload)
        toast({
          title: 'Cliente cadastrado!',
          description: 'Novo cliente/empresa adicionado com sucesso ao sistema.',
        })
      }

      setModalAberto(false)
      await carregarClientes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar cliente',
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
      await clientesService.excluir(itemParaExcluir.id)
      toast({
        title: 'Cliente excluído!',
        description: 'O cadastro do cliente foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarClientes()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover cliente.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const clientesFiltrados = useMemo(() => {
    return clientes.filter((c) => {
      if (filtroTipo !== 'todos' && c.tipo !== filtroTipo) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(termo)
        const matchDoc = (c.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchEmail = (c.email || '').toLowerCase().includes(termo)
        const matchTel = (c.telefone || '').toLowerCase().includes(termo)
        const matchEnd = (c.endereco || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDoc && !matchEmail && !matchTel && !matchEnd) {
          return false
        }
      }
      return true
    })
  }, [clientes, filtroTipo, busca])

  // Contadores
  const totalGeral = clientes.length
  const totalEmpresas = clientes.filter((c) => c.tipo === 'pj').length
  const totalPF = clientes.filter((c) => c.tipo === 'pf').length

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando clientes e empresas...</p>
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
              <Users className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Clientes e Empresas</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão cadastral de pessoas físicas e jurídicas para emissão de honorários, cursos e
            serviços
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Novo Cliente / Empresa
        </Button>
      </div>

      {/* Cards de Métricas Cadastrais */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total de Cadastros
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalGeral}</p>
              <p className="text-[11px] text-slate-500 mt-0.5">Base ativa no sistema</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Users className="h-5 w-5" />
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
              <p className="text-[11px] text-slate-500 mt-0.5">Pessoas jurídicas cadastradas</p>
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
              <p className="text-[11px] text-slate-500 mt-0.5">Alunos e clientes individuais</p>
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
                placeholder="Buscar por nome/razão social, CPF/CNPJ, e-mail, telefone ou endereço..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtro por Tipo */}
            <div className="flex items-center gap-2">
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[180px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo de cliente" />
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

      {/* Tabela de Clientes */}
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
              {clientesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Users className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    Nenhum cliente ou empresa encontrado para os critérios de busca.
                  </td>
                </tr>
              ) : (
                clientesFiltrados.map((c) => {
                  const isPJ = c.tipo === 'pj'
                  return (
                    <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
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
                          {c.nome}
                        </div>
                        {c.observacao && (
                          <p
                            className="text-[11px] text-slate-400 mt-0.5 block break-words"
                            title={c.observacao}
                          >
                            <span className="font-medium text-slate-500">Obs:</span> {c.observacao}
                          </p>
                        )}
                      </td>

                      {/* CPF / CNPJ */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {c.cpf_cnpj ? (
                          <span className="font-mono bg-slate-50 px-1.5 py-0.5 rounded border border-slate-100 text-[11px]">
                            {c.cpf_cnpj}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Não informado</span>
                        )}
                      </td>

                      {/* Contato */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="space-y-0.5">
                          {c.telefone ? (
                            <div className="flex items-center gap-1.5 text-slate-700">
                              <Phone className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px]">{c.telefone}</span>
                            </div>
                          ) : null}
                          {c.email ? (
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <Mail className="h-3 w-3 text-slate-400 shrink-0" />
                              <span className="text-[11px] break-all">{c.email}</span>
                            </div>
                          ) : null}
                          {!c.telefone && !c.email && (
                            <span className="text-slate-400 italic text-[11px]">Sem contato</span>
                          )}
                        </div>
                      </td>

                      {/* Endereço */}
                      <td className="py-2.5 px-3 break-words">
                        {c.endereco ? (
                          <div className="flex items-start gap-1.5 text-slate-600 text-[11px]">
                            <MapPin className="h-3.5 w-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="leading-snug" title={c.endereco}>
                              {c.endereco}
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
                            onClick={() => handleEditar(c)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar cliente"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(c)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir cliente"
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

      {/* MODAL CRIAR / EDITAR CLIENTE */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-lg bg-white border-[#E5E9F0] max-h-[90vh] overflow-y-auto">
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Users className="h-5 w-5 text-[#0F4C81]" />
                {itemEmEdicao ? 'Editar Cliente / Empresa' : 'Cadastrar Novo Cliente / Empresa'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha os dados do cliente ou empresa. O cadastro ficará disponível no módulo de
                Contas a Receber.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seletor Tipo (Pessoa Física ou Empresa) */}
              <div className="space-y-1.5">
                <Label htmlFor="tipo" className="text-xs font-semibold text-slate-700">
                  Tipo de Cadastro *
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setTipo('pj')}
                    className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      tipo === 'pj'
                        ? 'bg-[#0F4C81] text-white border-[#0F4C81] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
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
                        ? 'bg-[#0F4C81] text-white border-[#0F4C81] shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    <User className="h-4 w-4" />
                    Pessoa Física
                  </button>
                </div>
              </div>

              {/* Nome ou Razão Social */}
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  {tipo === 'pj' ? 'Razão Social ou Nome Fantasia *' : 'Nome Completo *'}
                </Label>
                <Input
                  id="nome"
                  placeholder={
                    tipo === 'pj'
                      ? 'Ex.: ACME Soluções Contábeis Ltda'
                      : 'Ex.: João da Silva Pereira'
                  }
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Grid CPF/CNPJ e Telefone */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cpfCnpj" className="text-xs font-semibold text-slate-700">
                    {tipo === 'pj' ? 'CNPJ' : 'CPF'}
                  </Label>
                  <Input
                    id="cpfCnpj"
                    placeholder={tipo === 'pj' ? '00.000.000/0000-00' : '000.000.000-00'}
                    value={cpfCnpj}
                    onChange={handleCpfCnpjChange}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="telefone" className="text-xs font-semibold text-slate-700">
                    Telefone / Celular
                  </Label>
                  <Input
                    id="telefone"
                    placeholder="(00) 00000-0000"
                    value={telefone}
                    onChange={handleTelefoneChange}
                    className="bg-slate-50 border-[#E5E9F0]"
                  />
                </div>
              </div>

              {/* E-mail */}
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs font-semibold text-slate-700">
                  E-mail de Contato
                </Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="contato@cliente.com.br"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                />
              </div>

              {/* Endereço */}
              <div className="space-y-1.5">
                <Label htmlFor="endereco" className="text-xs font-semibold text-slate-700">
                  Endereço Completo
                </Label>
                <Input
                  id="endereco"
                  placeholder="Ex.: Rua, Número, Bairro, Cidade - UF, CEP"
                  value={endereco}
                  onChange={(e) => setEndereco(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                />
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <Label htmlFor="observacao" className="text-xs font-semibold text-slate-700">
                  Observações Internas
                </Label>
                <Textarea
                  id="observacao"
                  rows={3}
                  placeholder="Anotações comerciais, detalhes do contrato, histórico..."
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0] text-xs resize-none"
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 border-t border-slate-100">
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
                  'Salvar Cliente'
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
                Confirmar Exclusão de Cliente
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-500">
              Deseja realmente remover o cliente{' '}
              <strong className="text-slate-700">"{itemParaExcluir?.nome}"</strong>? Esta ação
              removerá os dados do cadastro no banco de dados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#E5E9F0]">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="text-xs bg-rose-600 hover:bg-rose-700 text-white"
            >
              Excluir Cliente
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
