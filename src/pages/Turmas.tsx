import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  GraduationCap,
  Plus,
  Pencil,
  Trash2,
  Search,
  BookOpen,
  Award,
  Users,
  CheckCircle2,
  XCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'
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
import { Switch } from '@/components/ui/switch'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { turmasService, type TurmaInput } from '@/services/turmas'
import { alunosService } from '@/services/alunos'
import {
  CURSOS_OPCOES,
  formatarData,
  type Turma,
  type Aluno,
  type TipoTurma,
} from '@/types/financeiro'

export default function Turmas() {
  const { toast } = useToast()

  const [turmas, setTurmas] = useState<Turma[]>([])
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroTipo, setFiltroTipo] = useState<string>('todos')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')

  // Modais de CRUD
  const [modalAberto, setModalAberto] = useState(false)
  const [turmaEmEdicao, setTurmaEmEdicao] = useState<Turma | null>(null)
  const [turmaParaExcluir, setTurmaParaExcluir] = useState<Turma | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário
  const [nome, setNome] = useState('')
  const [tipo, setTipo] = useState<TipoTurma>('curso')
  const [curso, setCurso] = useState<string>(CURSOS_OPCOES[0])
  const [cursoLivre, setCursoLivre] = useState(false)
  const [cursoCustom, setCursoCustom] = useState('')
  const [ativa, setAtiva] = useState(true)
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isTurmaDirty = useMemo(() => {
    if (!modalAberto) return false
    const cursoFinal = cursoLivre ? cursoCustom.trim() : curso
    if (!turmaEmEdicao) {
      return Boolean(nome.trim() || tipo !== 'curso' || cursoLivre || cursoCustom.trim() || !ativa)
    }
    return (
      nome.trim() !== (turmaEmEdicao.nome || '').trim() ||
      tipo !== turmaEmEdicao.tipo ||
      cursoFinal !== (turmaEmEdicao.curso || '') ||
      ativa !== (turmaEmEdicao.ativa !== false)
    )
  }, [modalAberto, turmaEmEdicao, nome, tipo, curso, cursoLivre, cursoCustom, ativa])

  const tentarFecharModal = () => {
    if (isTurmaDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const carregarDados = useCallback(async () => {
    try {
      const [listaTurmas, listaAlunos] = await Promise.all([
        turmasService.listar(),
        alunosService.listar(),
      ])
      setTurmas(listaTurmas)
      setAlunos(listaAlunos)
    } catch (err) {
      console.error('Erro ao carregar turmas e alunos:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as turmas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<Turma>('turmas', () => {
    carregarDados()
  })
  useRealtime<Aluno>('alunos', () => {
    carregarDados()
  })

  // Mapeamento de contagem de alunos por turma
  const contagemAlunos = useMemo(() => {
    const mapa: Record<string, { total: number; matriculados: number; pendentes: number }> = {}
    alunos.forEach((a) => {
      const tId = a.turma
      if (!mapa[tId]) {
        mapa[tId] = { total: 0, matriculados: 0, pendentes: 0 }
      }
      mapa[tId].total++
      if (a.status === 'matriculado') {
        mapa[tId].matriculados++
      } else {
        mapa[tId].pendentes++
      }
    })
    return mapa
  }, [alunos])

  // Indicadores dos cards superiores
  const metricas = useMemo(() => {
    const total = turmas.length
    const ativas = turmas.filter((t) => t.ativa !== false).length
    const inativas = total - ativas
    const totalMatriculados = alunos.filter((a) => a.status === 'matriculado').length
    return { total, ativas, inativas, totalMatriculados }
  }, [turmas, alunos])

  // Filtragem
  const turmasFiltradas = useMemo(() => {
    return turmas.filter((t) => {
      if (filtroTipo !== 'todos' && t.tipo !== filtroTipo) {
        return false
      }
      if (filtroStatus === 'ativas' && t.ativa === false) {
        return false
      }
      if (filtroStatus === 'inativas' && t.ativa !== false) {
        return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchNome = (t.nome || '').toLowerCase().includes(termo)
        const matchCurso = (t.curso || '').toLowerCase().includes(termo)
        const matchTipo = (t.tipo === 'treinamento' ? 'treinamento' : 'curso').includes(termo)
        if (!matchNome && !matchCurso && !matchTipo) return false
      }
      return true
    })
  }, [turmas, filtroTipo, filtroStatus, busca])

  // Abrir modal novo
  const handleNovo = () => {
    setTurmaEmEdicao(null)
    setNome('')
    setTipo('curso')
    setCurso(CURSOS_OPCOES[0])
    setCursoLivre(false)
    setCursoCustom('')
    setAtiva(true)
    setModalAberto(true)
  }

  // Abrir modal editar
  const handleEditar = (t: Turma) => {
    setTurmaEmEdicao(t)
    setNome(t.nome)
    setTipo(t.tipo)
    const ehPadrao = CURSOS_OPCOES.includes(t.curso as (typeof CURSOS_OPCOES)[number])
    if (ehPadrao) {
      setCurso(t.curso)
      setCursoLivre(false)
      setCursoCustom('')
    } else {
      setCursoLivre(true)
      setCursoCustom(t.curso)
    }
    setAtiva(t.ativa !== false)
    setModalAberto(true)
  }

  // Salvar
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome da turma.',
        variant: 'destructive',
      })
      return
    }

    const cursoFinal = cursoLivre ? cursoCustom.trim() : curso
    if (!cursoFinal) {
      toast({
        title: 'Curso ou treinamento obrigatório',
        description: 'Selecione ou digite o nome do curso/treinamento correspondente.',
        variant: 'destructive',
      })
      return
    }

    setSalvando(true)
    try {
      const payload: TurmaInput = {
        nome: nome.trim(),
        tipo,
        curso: cursoFinal,
        ativa,
      }

      if (turmaEmEdicao) {
        await turmasService.atualizar(turmaEmEdicao.id, payload)
        toast({
          title: 'Turma atualizada',
          description: 'Os dados da turma foram atualizados com sucesso.',
        })
      } else {
        await turmasService.criar(payload)
        toast({
          title: 'Turma cadastrada',
          description: 'Nova turma criada com sucesso.',
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Falha ao salvar a turma.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Excluir
  const handleConfirmarExclusao = async () => {
    if (!turmaParaExcluir) return
    const alunosVinculados = contagemAlunos[turmaParaExcluir.id]?.total || 0
    if (alunosVinculados > 0) {
      toast({
        title: 'Não é possível excluir',
        description: `Esta turma possui ${alunosVinculados} aluno(s) vinculados. Remova ou transfira os alunos antes de excluir.`,
        variant: 'destructive',
      })
      setTurmaParaExcluir(null)
      return
    }

    try {
      await turmasService.excluir(turmaParaExcluir.id)
      toast({
        title: 'Turma excluída',
        description: 'A turma foi removida com sucesso.',
      })
      setTurmaParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao excluir a turma.',
        variant: 'destructive',
      })
    }
  }

  // Alternar ativação rápida
  const handleAlternarStatus = async (t: Turma) => {
    try {
      await turmasService.alternarStatus(t.id, t.ativa !== false)
      await carregarDados()
      toast({
        title: 'Status atualizado',
        description: `Turma "${t.nome}" ${t.ativa !== false ? 'desativada' : 'ativada'}.`,
      })
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao alterar status',
        description: 'Não foi possível atualizar o status da turma.',
        variant: 'destructive',
      })
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">Carregando turmas...</p>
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
              <GraduationCap className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Turmas de Cursos e Treinamentos</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Cadastre e gerencie as turmas ativas de cursos regulares e treinamentos corporativos da
            Infolegis
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/relatorio-turma">
            <Button
              variant="outline"
              className="text-xs sm:text-sm h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50 shadow-xs"
            >
              <GraduationCap className="h-4 w-4 mr-1.5 text-[#00A3A1]" />
              Relat. por Turma
            </Button>
          </Link>
          <Link to="/alunos">
            <Button
              variant="outline"
              className="text-xs sm:text-sm h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50 shadow-xs"
            >
              <Users className="h-4 w-4 mr-1.5 text-[#0F4C81]" />
              Ver Alunos
            </Button>
          </Link>
          <Button
            onClick={handleNovo}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Nova Turma
          </Button>
        </div>
      </div>

      {/* Mini Cards de Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total de Turmas
            </span>
            <p className="text-2xl font-bold text-[#0F4C81] mt-1">{metricas.total}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Cadastradas no sistema</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-600 uppercase">
                Turmas Ativas
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{metricas.ativas}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Abertas para matrículas</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                Turmas Inativas
              </span>
              <XCircle className="h-4 w-4 text-slate-400" />
            </div>
            <p className="text-2xl font-bold text-slate-600 mt-1">{metricas.inativas}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Concluídas ou pausadas</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#00A3A1] uppercase">
                Alunos Matriculados
              </span>
              <Users className="h-4 w-4 text-[#00A3A1]" />
            </div>
            <p className="text-2xl font-bold text-[#00A3A1] mt-1">{metricas.totalMatriculados}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Com matrícula confirmada</p>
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
                placeholder="Buscar por nome da turma ou nome do curso/treinamento..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtros */}
            <div className="flex flex-wrap items-center gap-2">
              <Select value={filtroTipo} onValueChange={setFiltroTipo}>
                <SelectTrigger className="w-[150px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Tipos
                  </SelectItem>
                  <SelectItem value="curso" className="text-xs">
                    Cursos
                  </SelectItem>
                  <SelectItem value="treinamento" className="text-xs">
                    Treinamentos
                  </SelectItem>
                </SelectContent>
              </Select>

              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[140px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todas
                  </SelectItem>
                  <SelectItem value="ativas" className="text-xs">
                    Apenas Ativas
                  </SelectItem>
                  <SelectItem value="inativas" className="text-xs">
                    Apenas Inativas
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Lista de Turmas */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Turma</th>
                <th className="py-2.5 px-3 text-left w-28">Tipo</th>
                <th className="py-2.5 px-3 text-left min-w-[140px]">Curso / Treinamento</th>
                <th className="py-2.5 px-3 text-center w-36">Alunos</th>
                <th className="py-2.5 px-3 text-center w-24">Situação</th>
                <th className="py-2.5 px-3 text-left w-28">Criação</th>
                <th className="py-2.5 px-3 text-center w-28">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {turmasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Nenhuma turma encontrada. Clique em <strong>Nova Turma</strong> para cadastrar a
                    primeira.
                  </td>
                </tr>
              ) : (
                turmasFiltradas.map((t) => {
                  const cont = contagemAlunos[t.id] || { total: 0, matriculados: 0, pendentes: 0 }
                  const isAtiva = t.ativa !== false

                  return (
                    <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Nome da Turma */}
                      <td className="py-2.5 px-3 font-semibold text-slate-900 break-words">
                        <div className="flex items-center gap-2">
                          <div className="h-7 w-7 rounded-md bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center shrink-0">
                            {t.tipo === 'treinamento' ? (
                              <Award className="h-3.5 w-3.5" />
                            ) : (
                              <BookOpen className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <span className="leading-snug">{t.nome}</span>
                        </div>
                      </td>

                      {/* Tipo */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {t.tipo === 'treinamento' ? (
                          <Badge className="bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold py-0">
                            Treinamento
                          </Badge>
                        ) : (
                          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold py-0">
                            Curso
                          </Badge>
                        )}
                      </td>

                      {/* Curso / Treinamento */}
                      <td className="py-2.5 px-3 font-medium text-slate-700 break-words">
                        <span className="inline-flex items-center gap-1 bg-[#EA580C]/10 text-[#EA580C] px-2 py-0.5 rounded text-[11px] font-semibold">
                          🎓 {t.curso}
                        </span>
                      </td>

                      {/* Alunos */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                          <Users className="h-3 w-3 text-slate-500 shrink-0" />
                          <span className="font-bold text-emerald-600">{cont.matriculados}</span>
                          <span className="text-slate-400">/</span>
                          <span>{cont.total}</span>
                          {cont.pendentes > 0 && (
                            <span className="text-[10px] text-amber-600 font-semibold ml-0.5 bg-amber-50 px-1 rounded">
                              {cont.pendentes} pend.
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Situação */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => handleAlternarStatus(t)}
                          className="focus:outline-none"
                          title="Clique para alternar o status da turma"
                        >
                          {isAtiva ? (
                            <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-0 text-[10px] font-semibold gap-1 cursor-pointer py-0 px-2">
                              <CheckCircle2 className="h-3 w-3" />
                              Ativa
                            </Badge>
                          ) : (
                            <Badge className="bg-slate-100 text-slate-600 hover:bg-slate-200 border-0 text-[10px] font-semibold gap-1 cursor-pointer py-0 px-2">
                              <XCircle className="h-3 w-3" />
                              Inativa
                            </Badge>
                          )}
                        </button>
                      </td>

                      {/* Data de Criação */}
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {formatarData(t.created)}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          <Link to={`/alunos?turma=${t.id}`} title="Ver alunos desta turma">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 text-slate-500 hover:text-[#00A3A1] hover:bg-[#00A3A1]/10 rounded shrink-0"
                            >
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </Link>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(t)}
                            className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                            title="Editar turma"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setTurmaParaExcluir(t)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir turma"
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

      {/* Confirmação de descarte: Turma */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* MODAL: CRIAR / EDITAR TURMA */}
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
            if (isTurmaDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isTurmaDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {turmaEmEdicao ? 'Editar Turma' : 'Cadastrar Nova Turma'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha o nome da turma, escolha se é curso ou treinamento e indique o curso
                correspondente.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Nome da Turma */}
              <div className="space-y-1.5">
                <Label htmlFor="nome" className="text-xs font-semibold text-slate-700">
                  Nome da Turma *
                </Label>
                <Input
                  id="nome"
                  placeholder="Ex.: Turma Inglês Noturno 2026.2, Turma Informática Prática"
                  value={nome}
                  onChange={(e) => setNome(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Tipo: Curso ou Treinamento */}
              <div className="space-y-1.5">
                <Label htmlFor="tipo" className="text-xs font-semibold text-slate-700">
                  Tipo da Turma *
                </Label>
                <Select value={tipo} onValueChange={(val: TipoTurma) => setTipo(val)}>
                  <SelectTrigger id="tipo" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    <SelectItem value="curso" className="text-xs">
                      Curso
                    </SelectItem>
                    <SelectItem value="treinamento" className="text-xs">
                      Treinamento
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Nome do Curso ou Treinamento Correspondente */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cursoSelect" className="text-xs font-semibold text-[#EA580C]">
                    Nome do Curso ou Treinamento Correspondente *
                  </Label>
                  <button
                    type="button"
                    onClick={() => setCursoLivre(!cursoLivre)}
                    className="text-[11px] text-[#0F4C81] hover:underline font-medium"
                  >
                    {cursoLivre ? 'Escolher da lista' : 'Digitar outro nome'}
                  </button>
                </div>

                {!cursoLivre ? (
                  <Select value={curso} onValueChange={setCurso}>
                    <SelectTrigger id="cursoSelect" className="bg-orange-50/40 border-orange-200">
                      <SelectValue placeholder="Selecione o curso correspondente" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {CURSOS_OPCOES.map((c) => (
                        <SelectItem key={c} value={c} className="text-xs">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="cursoCustom"
                    placeholder="Ex.: Oratória Jurídica, Workshop de Vendas..."
                    value={cursoCustom}
                    onChange={(e) => setCursoCustom(e.target.value)}
                    className="bg-orange-50/40 border-orange-200"
                    required
                  />
                )}
                <p className="text-[11px] text-slate-400">
                  Este curso será utilizado na descrição das contas a receber e na subdivisão do
                  setor Cursos e Treinamentos.
                </p>
              </div>

              {/* Situação Ativa / Inativa */}
              <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                <div>
                  <Label className="text-xs font-semibold text-slate-700">Turma Ativa</Label>
                  <p className="text-[11px] text-slate-400">
                    Turmas ativas ficam disponíveis para inclusão de novos alunos.
                  </p>
                </div>
                <Switch checked={ativa} onCheckedChange={setAtiva} />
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
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-medium"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  'Salvar Turma'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      <AlertDialog
        open={Boolean(turmaParaExcluir)}
        onOpenChange={(open) => !open && setTurmaParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white border-[#E5E9F0]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-800">
              Confirmar exclusão da turma?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Você está prestes a excluir a turma{' '}
              <strong className="text-slate-700 font-semibold">{turmaParaExcluir?.nome}</strong>.
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              Excluir Turma
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
