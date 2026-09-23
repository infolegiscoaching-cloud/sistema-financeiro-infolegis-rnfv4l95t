import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  UserCheck,
  Plus,
  Pencil,
  Trash2,
  Search,
  Building2,
  Briefcase,
  FileText,
  Loader2,
  Users,
  GraduationCap,
  Sparkles,
  ShieldCheck,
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
import { colaboradoresService } from '@/services/colaboradores'
import { SETORES_COLABORADOR, type Colaborador, type SetorColaborador } from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'

export default function Colaboradores() {
  const { toast } = useToast()

  const [colaboradores, setColaboradores] = useState<Colaborador[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')

  // Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Colaborador | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Colaborador | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [nome, setNome] = useState('')
  const [cargo, setCargo] = useState('')
  const [setor, setSetor] = useState<SetorColaborador>('Contábil')
  const [observacao, setObservacao] = useState('')
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isColaboradorDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      return Boolean(nome.trim() || cargo.trim() || setor !== 'Contábil' || observacao.trim())
    }
    return (
      nome.trim() !== (itemEmEdicao.nome || '').trim() ||
      cargo.trim() !== (itemEmEdicao.cargo || '').trim() ||
      setor !== (itemEmEdicao.setor || 'Contábil') ||
      observacao.trim() !== (itemEmEdicao.observacao || '').trim()
    )
  }, [modalAberto, itemEmEdicao, nome, cargo, setor, observacao])

  const tentarFecharModal = () => {
    if (isColaboradorDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const carregarColaboradores = useCallback(async () => {
    try {
      const records = await colaboradoresService.listar()
      setColaboradores(records)
    } catch (err) {
      console.error('Erro ao listar colaboradores:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os colaboradores cadastrados.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarColaboradores()
  }, [carregarColaboradores])

  useRealtime<Colaborador>('colaboradores', () => {
    carregarColaboradores()
  })

  // Abrir modal para novo cadastro
  const handleNovo = () => {
    setItemEmEdicao(null)
    setNome('')
    setCargo('')
    setSetor('Contábil')
    setObservacao('')
    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: Colaborador) => {
    setItemEmEdicao(item)
    setNome(item.nome)
    setCargo(item.cargo)
    setSetor(item.setor || 'Contábil')
    setObservacao(item.observacao || '')
    setModalAberto(true)
  }

  // Salvar registro
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Por favor, informe o nome completo do colaborador.',
        variant: 'destructive',
      })
      return
    }
    if (!cargo.trim()) {
      toast({
        title: 'Cargo obrigatório',
        description: 'Por favor, informe a função ou cargo do colaborador.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload = {
        nome: nome.trim(),
        cargo: cargo.trim(),
        setor,
        observacao: observacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await colaboradoresService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Colaborador atualizado!',
          description: 'Os dados do colaborador foram alterados com sucesso.',
        })
      } else {
        await colaboradoresService.criar(payload)
        toast({
          title: 'Colaborador cadastrado!',
          description: 'Novo colaborador adicionado com sucesso à equipe.',
        })
      }

      setModalAberto(false)
      await carregarColaboradores()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar colaborador',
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
      await colaboradoresService.excluir(itemParaExcluir.id)
      toast({
        title: 'Colaborador excluído!',
        description: 'O cadastro do colaborador foi removido com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarColaboradores()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description:
          error?.message || 'Falha ao remover colaborador. Verifique se há comissões associadas.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem
  const colaboradoresFiltrados = useMemo(() => {
    return colaboradores.filter((c) => {
      if (filtroSetor !== 'todos' && c.setor !== filtroSetor) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(termo)
        const matchCargo = (c.cargo || '').toLowerCase().includes(termo)
        const matchSetor = (c.setor || '').toLowerCase().includes(termo)
        const matchObs = (c.observacao || '').toLowerCase().includes(termo)
        if (!matchNome && !matchCargo && !matchSetor && !matchObs) {
          return false
        }
      }
      return true
    })
  }, [colaboradores, filtroSetor, busca])

  // Contadores por setor
  const totalGeral = colaboradores.length
  const totalContabil = colaboradores.filter((c) => c.setor === 'Contábil').length
  const totalMarketing = colaboradores.filter((c) => c.setor === 'Marketing').length
  const totalCursos = colaboradores.filter((c) => c.setor === 'Cursos e Treinamentos').length
  const totalCertificado = colaboradores.filter((c) => c.setor === 'Certificado Digital').length

  const getSetorBadge = (st: SetorColaborador) => {
    switch (st) {
      case 'Contábil':
        return <Badge className="bg-[#0F4C81] text-white hover:bg-[#0F4C81]">Contábil</Badge>
      case 'Marketing':
        return <Badge className="bg-[#7C3AED] text-white hover:bg-[#7C3AED]">Marketing</Badge>
      case 'Cursos e Treinamentos':
        return (
          <Badge className="bg-[#EA580C] text-white hover:bg-[#EA580C]">
            Cursos e Treinamentos
          </Badge>
        )
      case 'Certificado Digital':
        return (
          <Badge className="bg-[#059669] text-white hover:bg-[#059669]">Certificado Digital</Badge>
        )
      default:
        return <Badge variant="outline">{st}</Badge>
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500">Carregando colaboradores da Infolegis...</p>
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
              <UserCheck className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Cadastro de Colaboradores</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão da equipe de vendas, instrutores, consultores contábeis e certificadores da
            Infolegis
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2" />
          Novo Colaborador
        </Button>
      </div>

      {/* Cards de Métricas Cadastrais por Setor */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Total Geral
              </span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalGeral}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Colaboradores ativos</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">Contábil</span>
              <p className="text-2xl font-bold text-[#0F4C81] mt-1">{totalContabil}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Fiscal & societário</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Building2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">Marketing</span>
              <p className="text-2xl font-bold text-[#7C3AED] mt-1">{totalMarketing}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Tráfego e captação</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#7C3AED]/10 text-[#7C3AED] flex items-center justify-center">
              <Sparkles className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">Cursos</span>
              <p className="text-2xl font-bold text-[#EA580C] mt-1">{totalCursos}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Vendas e docentes</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#EA580C]/10 text-[#EA580C] flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs col-span-2 sm:col-span-1">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-semibold text-slate-400 uppercase">
                Certificado
              </span>
              <p className="text-2xl font-bold text-[#059669] mt-1">{totalCertificado}</p>
              <p className="text-[10px] text-slate-500 mt-0.5">Agentes de registro</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-[#059669]/10 text-[#059669] flex items-center justify-center">
              <ShieldCheck className="h-5 w-5" />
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
                placeholder="Buscar por nome, cargo, setor ou observação..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtro por Setor */}
            <div className="flex items-center gap-2">
              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-[200px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Setor do colaborador" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Setores
                  </SelectItem>
                  {SETORES_COLABORADOR.map((st) => (
                    <SelectItem key={st} value={st} className="text-xs">
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Tabela de Colaboradores */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left min-w-[160px]">Colaborador</th>
                <th className="py-2.5 px-3 text-left min-w-[140px]">Cargo / Função</th>
                <th className="py-2.5 px-3 text-left w-32">Setor</th>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Observações</th>
                <th className="py-2.5 px-3 text-right w-24">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E9F0]">
              {colaboradoresFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-400">
                    <UserCheck className="h-8 w-8 mx-auto mb-2 opacity-40" />
                    Nenhum colaborador encontrado com os filtros aplicados.
                  </td>
                </tr>
              ) : (
                colaboradoresFiltrados.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-3 break-words">
                      <div className="flex items-center gap-2.5">
                        <div className="h-8 w-8 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-xs uppercase shrink-0">
                          {item.nome.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-800 text-xs sm:text-sm leading-snug">
                            {item.nome}
                          </p>
                          <span className="text-[11px] text-slate-400 sm:hidden block">
                            {item.cargo}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-700 break-words">
                      <div className="flex items-center gap-1.5">
                        <Briefcase className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="leading-snug">{item.cargo}</span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">{getSetorBadge(item.setor)}</td>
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
                          variant="ghost"
                          size="icon"
                          onClick={() => handleEditar(item)}
                          className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                          title="Editar colaborador"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setItemParaExcluir(item)}
                          className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                          title="Excluir colaborador"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Diálogo de confirmação de descarte de colaborador */}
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
          className="max-w-md bg-white"
          onPointerDownOutside={(e) => {
            if (isColaboradorDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isColaboradorDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
        >
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-800">
              {itemEmEdicao ? 'Editar Colaborador' : 'Novo Colaborador'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Preencha os dados do colaborador para vincular às comissões e rotinas da empresa.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvar} className="space-y-4 py-2">
            <div>
              <Label className="text-xs font-semibold text-slate-700">Nome Completo *</Label>
              <Input
                placeholder="Ex: Lucas Gabriel Pinheiro"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700">Cargo / Função *</Label>
              <Input
                placeholder="Ex: Consultor Comercial de Cursos"
                value={cargo}
                onChange={(e) => setCargo(e.target.value)}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700">Setor *</Label>
              <Select value={setor} onValueChange={(val) => setSetor(val as SetorColaborador)}>
                <SelectTrigger className="mt-1 text-xs bg-white border-[#E5E9F0]">
                  <SelectValue placeholder="Selecione o setor" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {SETORES_COLABORADOR.map((st) => (
                    <SelectItem key={st} value={st} className="text-xs">
                      {st}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-700">Observações</Label>
              <Textarea
                placeholder="Anotações internas, especialidades, metas ou histórico..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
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
                  'Cadastrar Colaborador'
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
              Confirmar exclusão de colaborador?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Tem certeza que deseja excluir o cadastro de{' '}
              <strong className="text-slate-800">{itemParaExcluir?.nome}</strong>? Esta ação não
              poderá ser desfeita se não houver registros vinculados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-9">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-9"
            >
              Excluir Colaborador
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
