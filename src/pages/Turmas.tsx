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
  BookMarked,
  Power,
  Coins,
  FileText,
  FileCheck,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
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
import { useAuth } from '@/contexts/AuthContext'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { GerarDocumentosLoteModal } from '@/components/GerarDocumentosLoteModal'
import { turmasService, type TurmaInput } from '@/services/turmas'
import { alunosService } from '@/services/alunos'
import {
  cursosTreinamentosService,
  type CursoTreinamentoInput,
} from '@/services/cursosTreinamentos'
import {
  CURSOS_OPCOES,
  formatarData,
  formatarMoeda,
  type Turma,
  type Aluno,
  type TipoTurma,
  type CursoTreinamentoCatalogo,
  type TipoItemCatalogo,
} from '@/types/financeiro'

export default function Turmas() {
  const { toast } = useToast()
  const { isAdmin } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  const abaAtiva = searchParams.get('aba') || 'turmas'
  const setAbaAtiva = (novaAba: string) => {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (novaAba === 'turmas') {
          next.delete('aba')
        } else {
          next.set('aba', novaAba)
        }
        return next
      },
      { replace: true },
    )
  }

  // Dados principais
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [catalogoCursos, setCatalogoCursos] = useState<CursoTreinamentoCatalogo[]>([])
  const [loading, setLoading] = useState(true)

  // Filtros Turmas
  const [buscaTurma, setBuscaTurma] = useState('')
  const [filtroTipoTurma, setFiltroTipoTurma] = useState<string>('todos')
  const [filtroStatusTurma, setFiltroStatusTurma] = useState<string>('todos')

  // Filtros Catálogo
  const [buscaCatalogo, setBuscaCatalogo] = useState('')
  const [filtroTipoCatalogo, setFiltroTipoCatalogo] = useState<string>('todos')
  const [filtroStatusCatalogo, setFiltroStatusCatalogo] = useState<string>('todos')

  // Modais de Turma
  const [modalTurmaAberto, setModalTurmaAberto] = useState(false)
  const [turmaEmEdicao, setTurmaEmEdicao] = useState<Turma | null>(null)
  const [turmaParaExcluir, setTurmaParaExcluir] = useState<Turma | null>(null)
  const [salvandoTurma, setSalvandoTurma] = useState(false)

  // Modal de Geração de Documentos em Lote por Turma
  const [modalDocumentosLoteAberto, setModalDocumentosLoteAberto] = useState(false)
  const [turmaParaDocumentosLote, setTurmaParaDocumentosLote] = useState<Turma | null>(null)

  // Formulário Turma
  const [nomeTurma, setNomeTurma] = useState('')
  const [tipoTurma, setTipoTurma] = useState<TipoTurma>('curso')
  const [cursoTurma, setCursoTurma] = useState<string>(CURSOS_OPCOES[0])
  const [cursoTurmaLivre, setCursoTurmaLivre] = useState(false)
  const [cursoTurmaCustom, setCursoTurmaCustom] = useState('')
  const [ativaTurma, setAtivaTurma] = useState(true)
  const [descarteTurmaAberto, setDescarteTurmaAberto] = useState(false)

  // Modais de Curso/Treinamento do Catálogo
  const [modalCatalogoAberto, setModalCatalogoAberto] = useState(false)
  const [itemCatalogoEmEdicao, setItemCatalogoEmEdicao] = useState<CursoTreinamentoCatalogo | null>(
    null,
  )
  const [itemParaDesativar, setItemParaDesativar] = useState<CursoTreinamentoCatalogo | null>(null)
  const [salvandoCatalogo, setSalvandoCatalogo] = useState(false)

  // Formulário Curso/Treinamento
  const [nomeCatalogo, setNomeCatalogo] = useState('')
  const [tipoCatalogo, setTipoCatalogo] = useState<TipoItemCatalogo>('Curso')
  const [valorPadraoCatalogo, setValorPadraoCatalogo] = useState('')
  const [ativoCatalogo, setAtivoCatalogo] = useState(true)
  const [descricaoCatalogo, setDescricaoCatalogo] = useState('')
  const [descarteCatalogoAberto, setDescarteCatalogoAberto] = useState(false)

  // Dirty check Turma
  const isTurmaDirty = useMemo(() => {
    if (!modalTurmaAberto) return false
    const cursoFinal = cursoTurmaLivre ? cursoTurmaCustom.trim() : cursoTurma
    if (!turmaEmEdicao) {
      return Boolean(
        nomeTurma.trim() ||
        tipoTurma !== 'curso' ||
        cursoTurmaLivre ||
        cursoTurmaCustom.trim() ||
        !ativaTurma,
      )
    }
    return (
      nomeTurma.trim() !== (turmaEmEdicao.nome || '').trim() ||
      tipoTurma !== turmaEmEdicao.tipo ||
      cursoFinal !== (turmaEmEdicao.curso || '') ||
      ativaTurma !== (turmaEmEdicao.ativa !== false)
    )
  }, [
    modalTurmaAberto,
    turmaEmEdicao,
    nomeTurma,
    tipoTurma,
    cursoTurma,
    cursoTurmaLivre,
    cursoTurmaCustom,
    ativaTurma,
  ])

  // Dirty check Catálogo
  const isCatalogoDirty = useMemo(() => {
    if (!modalCatalogoAberto) return false
    if (!itemCatalogoEmEdicao) {
      return Boolean(
        nomeCatalogo.trim() ||
        tipoCatalogo !== 'Curso' ||
        valorPadraoCatalogo.trim() ||
        !ativoCatalogo ||
        descricaoCatalogo.trim(),
      )
    }
    const valAtual =
      itemCatalogoEmEdicao.valor_padrao !== undefined && itemCatalogoEmEdicao.valor_padrao !== null
        ? String(itemCatalogoEmEdicao.valor_padrao)
        : ''
    return (
      nomeCatalogo.trim() !== (itemCatalogoEmEdicao.nome || '').trim() ||
      tipoCatalogo !== itemCatalogoEmEdicao.tipo ||
      valorPadraoCatalogo.trim() !== valAtual ||
      ativoCatalogo !== (itemCatalogoEmEdicao.ativo !== false) ||
      descricaoCatalogo.trim() !== (itemCatalogoEmEdicao.descricao || '').trim()
    )
  }, [
    modalCatalogoAberto,
    itemCatalogoEmEdicao,
    nomeCatalogo,
    tipoCatalogo,
    valorPadraoCatalogo,
    ativoCatalogo,
    descricaoCatalogo,
  ])

  const tentarFecharModalTurma = () => {
    if (isTurmaDirty) {
      setDescarteTurmaAberto(true)
    } else {
      setModalTurmaAberto(false)
    }
  }

  const tentarFecharModalCatalogo = () => {
    if (isCatalogoDirty) {
      setDescarteCatalogoAberto(true)
    } else {
      setModalCatalogoAberto(false)
    }
  }

  // Carregar dados
  const carregarDados = useCallback(async () => {
    try {
      const [listaTurmas, listaAlunos, listaCatalogo] = await Promise.all([
        turmasService.listar(),
        alunosService.listar(),
        cursosTreinamentosService.listar(),
      ])
      setTurmas(listaTurmas)
      setAlunos(listaAlunos)
      setCatalogoCursos(listaCatalogo)
    } catch (err) {
      console.error('Erro ao carregar turmas, alunos ou catálogo:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as informações.',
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
  useRealtime<CursoTreinamentoCatalogo>('cursos_treinamentos', () => {
    carregarDados()
  })

  // Lista unificada de opções de curso/treinamento (combina catálogo ativo + constantes legadas para compatibilidade)
  const opcoesCursosParaTurma = useMemo(() => {
    const nomes = new Set<string>()
    catalogoCursos.forEach((c) => {
      if (c.ativo !== false && c.nome) {
        nomes.add(c.nome)
      }
    })
    CURSOS_OPCOES.forEach((c) => nomes.add(c))
    return Array.from(nomes)
  }, [catalogoCursos])

  // Contagem de alunos por turma
  const contagemAlunosTurma = useMemo(() => {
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

  // Contagem de alunos vinculados a cada curso do catálogo
  // Normaliza comparações para que a turma existente "Capacitação Assistente Administrativo 2026"
  // (cujo curso é "Assistente Administrativo") se conecte ao catálogo
  const estatisticasPorCursoCatalogo = useMemo(() => {
    const mapa: Record<
      string,
      {
        totalTurmas: number
        turmasNomes: string[]
        alunosMatriculados: number
        totalAlunos: number
      }
    > = {}

    catalogoCursos.forEach((c) => {
      mapa[c.id] = { totalTurmas: 0, turmasNomes: [], alunosMatriculados: 0, totalAlunos: 0 }
    })

    const normalizar = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()

    // Para cada turma, achar curso correspondente no catálogo
    turmas.forEach((t) => {
      const tCursoNorm = normalizar(t.curso || '')
      const match = catalogoCursos.find((c) => {
        const cNomeNorm = normalizar(c.nome)
        return (
          cNomeNorm === tCursoNorm ||
          cNomeNorm.includes(tCursoNorm) ||
          tCursoNorm.includes(cNomeNorm) ||
          (tCursoNorm.includes('assistente') && cNomeNorm.includes('assistente'))
        )
      })

      if (match) {
        const est = mapa[match.id]
        if (est) {
          est.totalTurmas++
          est.turmasNomes.push(t.nome)
          const cont = contagemAlunosTurma[t.id]
          if (cont) {
            est.alunosMatriculados += cont.matriculados
            est.totalAlunos += cont.total
          }
        }
      }
    })

    return mapa
  }, [catalogoCursos, turmas, contagemAlunosTurma])

  // Métricas cards turmas
  const metricasTurmas = useMemo(() => {
    const total = turmas.length
    const ativas = turmas.filter((t) => t.ativa !== false).length
    const inativas = total - ativas
    const totalMatriculados = alunos.filter((a) => a.status === 'matriculado').length
    return { total, ativas, inativas, totalMatriculados }
  }, [turmas, alunos])

  // Métricas cards catálogo
  const metricasCatalogo = useMemo(() => {
    const total = catalogoCursos.length
    const ativos = catalogoCursos.filter((c) => c.ativo !== false).length
    const inativos = total - ativos
    const cursos = catalogoCursos.filter((c) => c.tipo === 'Curso').length
    const treinamentos = catalogoCursos.filter((c) => c.tipo === 'Treinamento').length
    return { total, ativos, inativos, cursos, treinamentos }
  }, [catalogoCursos])

  // Filtragem Turmas
  const turmasFiltradas = useMemo(() => {
    return turmas.filter((t) => {
      if (filtroTipoTurma !== 'todos' && t.tipo !== filtroTipoTurma) {
        return false
      }
      if (filtroStatusTurma === 'ativas' && t.ativa === false) {
        return false
      }
      if (filtroStatusTurma === 'inativas' && t.ativa !== false) {
        return false
      }
      if (buscaTurma.trim()) {
        const termo = buscaTurma.toLowerCase()
        const matchNome = (t.nome || '').toLowerCase().includes(termo)
        const matchCurso = (t.curso || '').toLowerCase().includes(termo)
        const matchTipo = (t.tipo === 'treinamento' ? 'treinamento' : 'curso').includes(termo)
        if (!matchNome && !matchCurso && !matchTipo) return false
      }
      return true
    })
  }, [turmas, filtroTipoTurma, filtroStatusTurma, buscaTurma])

  // Filtragem Catálogo
  const catalogoFiltrado = useMemo(() => {
    return catalogoCursos.filter((c) => {
      if (filtroTipoCatalogo !== 'todos' && c.tipo !== filtroTipoCatalogo) {
        return false
      }
      if (filtroStatusCatalogo === 'ativos' && c.ativo === false) {
        return false
      }
      if (filtroStatusCatalogo === 'inativos' && c.ativo !== false) {
        return false
      }
      if (buscaCatalogo.trim()) {
        const termo = buscaCatalogo.toLowerCase()
        const matchNome = (c.nome || '').toLowerCase().includes(termo)
        const matchDesc = (c.descricao || '').toLowerCase().includes(termo)
        const matchTipo = (c.tipo || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDesc && !matchTipo) return false
      }
      return true
    })
  }, [catalogoCursos, filtroTipoCatalogo, filtroStatusCatalogo, buscaCatalogo])

  // ==================== TURMAS CRUD ====================
  const handleNovaTurma = () => {
    setTurmaEmEdicao(null)
    setNomeTurma('')
    setTipoTurma('curso')
    setCursoTurma(opcoesCursosParaTurma[0] || CURSOS_OPCOES[0])
    setCursoTurmaLivre(false)
    setCursoTurmaCustom('')
    setAtivaTurma(true)
    setModalTurmaAberto(true)
  }

  const handleEditarTurma = (t: Turma) => {
    setTurmaEmEdicao(t)
    setNomeTurma(t.nome)
    setTipoTurma(t.tipo)
    const ehOpcaoConhecida = opcoesCursosParaTurma.includes(t.curso)
    if (ehOpcaoConhecida) {
      setCursoTurma(t.curso)
      setCursoTurmaLivre(false)
      setCursoTurmaCustom('')
    } else {
      setCursoTurmaLivre(true)
      setCursoTurmaCustom(t.curso)
    }
    setAtivaTurma(t.ativa !== false)
    setModalTurmaAberto(true)
  }

  const handleSalvarTurma = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nomeTurma.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome da turma.',
        variant: 'destructive',
      })
      return
    }

    const cursoFinal = cursoTurmaLivre ? cursoTurmaCustom.trim() : cursoTurma
    if (!cursoFinal) {
      toast({
        title: 'Curso ou treinamento obrigatório',
        description: 'Selecione ou digite o nome do curso/treinamento correspondente.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoTurma(true)
    try {
      const payload: TurmaInput = {
        nome: nomeTurma.trim(),
        tipo: tipoTurma,
        curso: cursoFinal,
        ativa: ativaTurma,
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

      setModalTurmaAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Falha ao salvar a turma.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoTurma(false)
    }
  }

  const handleConfirmarExclusaoTurma = async () => {
    if (!turmaParaExcluir) return
    const alunosVinculados = contagemAlunosTurma[turmaParaExcluir.id]?.total || 0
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

  const handleAlternarStatusTurma = async (t: Turma) => {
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

  // ==================== CATÁLOGO CRUD ====================
  const handleNovoCursoCatalogo = () => {
    setItemCatalogoEmEdicao(null)
    setNomeCatalogo('')
    setTipoCatalogo('Curso')
    setValorPadraoCatalogo('')
    setAtivoCatalogo(true)
    setDescricaoCatalogo('')
    setModalCatalogoAberto(true)
  }

  const handleEditarCatalogo = (c: CursoTreinamentoCatalogo) => {
    setItemCatalogoEmEdicao(c)
    setNomeCatalogo(c.nome)
    setTipoCatalogo(c.tipo)
    setValorPadraoCatalogo(
      c.valor_padrao !== undefined && c.valor_padrao !== null ? String(c.valor_padrao) : '',
    )
    setAtivoCatalogo(c.ativo !== false)
    setDescricaoCatalogo(c.descricao || '')
    setModalCatalogoAberto(true)
  }

  const handleSalvarCatalogo = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!nomeCatalogo.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do curso ou treinamento.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = valorPadraoCatalogo.trim()
      ? parseFloat(valorPadraoCatalogo.replace(',', '.'))
      : 0
    if (isNaN(valorNum) || valorNum < 0) {
      toast({
        title: 'Valor inválido',
        description: 'O valor padrão deve ser um número válido (maior ou igual a zero).',
        variant: 'destructive',
      })
      return
    }

    setSalvandoCatalogo(true)
    try {
      const payload: CursoTreinamentoInput = {
        nome: nomeCatalogo.trim(),
        tipo: tipoCatalogo,
        valor_padrao: valorNum,
        ativo: ativoCatalogo,
        descricao: descricaoCatalogo.trim(),
      }

      if (itemCatalogoEmEdicao) {
        await cursosTreinamentosService.atualizar(itemCatalogoEmEdicao.id, payload)
        toast({
          title: 'Item atualizado',
          description: `"${payload.nome}" foi atualizado com sucesso no catálogo.`,
        })
      } else {
        await cursosTreinamentosService.criar(payload)
        toast({
          title: 'Item cadastrado',
          description: `"${payload.nome}" foi adicionado com sucesso ao catálogo.`,
        })
      }

      setModalCatalogoAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar item do catálogo',
        description: error?.message || 'Falha ao salvar no catálogo.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoCatalogo(false)
    }
  }

  // Desativar item (regra: desativar NÃO é excluir)
  const handleConfirmarDesativacao = async () => {
    if (!itemParaDesativar) return
    try {
      const isAtivoAtual = itemParaDesativar.ativo !== false
      await cursosTreinamentosService.alternarStatus(itemParaDesativar.id, isAtivoAtual)
      toast({
        title: isAtivoAtual ? 'Curso/Treinamento Desativado' : 'Curso/Treinamento Reativado',
        description: isAtivoAtual
          ? `"${itemParaDesativar.nome}" foi desativado. Ele não aparecerá no formulário de novas matrículas, mas todos os alunos já matriculados permanecem intactos.`
          : `"${itemParaDesativar.nome}" foi reativado e volta a estar disponível para matrículas.`,
      })
      setItemParaDesativar(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao alterar situação',
        description: error?.message || 'Falha ao alterar situação do item.',
        variant: 'destructive',
      })
    }
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">Carregando turmas e catálogo...</p>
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
            <h2 className="text-xl font-bold text-slate-800">Turmas, Cursos e Treinamentos</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gerencie o catálogo de cursos e treinamentos da Infolegis e as turmas abertas para
            matrículas
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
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
          {abaAtiva === 'catalogo' ? (
            <Button
              onClick={handleNovoCursoCatalogo}
              disabled={!isAdmin}
              title={
                !isAdmin
                  ? 'Apenas administradores podem cadastrar cursos e treinamentos'
                  : undefined
              }
              className="bg-[#EA580C] hover:bg-[#c2410c] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              Novo Curso / Treinamento
            </Button>
          ) : (
            <Button
              onClick={handleNovaTurma}
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
            >
              <Plus className="h-4 w-4 mr-2" />
              Nova Turma
            </Button>
          )}
        </div>
      </div>

      {/* Tabs principais da tela */}
      <Tabs value={abaAtiva} onValueChange={setAbaAtiva} className="space-y-6">
        <TabsList className="bg-white border border-[#E5E9F0] p-1 h-12 rounded-xl shadow-2xs gap-1">
          <TabsTrigger
            value="turmas"
            className="text-xs sm:text-sm font-semibold h-10 px-4 gap-2 data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white rounded-lg"
          >
            <GraduationCap className="h-4 w-4" />
            Turmas Ativas
            <Badge
              variant="secondary"
              className="ml-1 text-[10px] py-0 px-1.5 bg-slate-100 text-slate-700 data-[state=active]:bg-white/20 data-[state=active]:text-white"
            >
              {turmas.length}
            </Badge>
          </TabsTrigger>
          <TabsTrigger
            value="catalogo"
            className="text-xs sm:text-sm font-semibold h-10 px-4 gap-2 data-[state=active]:bg-[#EA580C] data-[state=active]:text-white rounded-lg"
          >
            <BookMarked className="h-4 w-4" />
            Cursos e Treinamentos
            <Badge
              variant="secondary"
              className="ml-1 text-[10px] py-0 px-1.5 bg-orange-100 text-[#EA580C] data-[state=active]:bg-white/20 data-[state=active]:text-white"
            >
              {catalogoCursos.length}
            </Badge>
          </TabsTrigger>
        </TabsList>

        {/* ===================== ABA 1: TURMAS ===================== */}
        <TabsContent value="turmas" className="space-y-6 focus-visible:outline-hidden">
          {/* Mini Cards de Indicadores Turmas */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">
                  Total de Turmas
                </span>
                <p className="text-2xl font-bold text-[#0F4C81] mt-1">{metricasTurmas.total}</p>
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
                <p className="text-2xl font-bold text-emerald-600 mt-1">{metricasTurmas.ativas}</p>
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
                <p className="text-2xl font-bold text-slate-600 mt-1">{metricasTurmas.inativas}</p>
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
                <p className="text-2xl font-bold text-[#00A3A1] mt-1">
                  {metricasTurmas.totalMatriculados}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Com matrícula confirmada</p>
              </CardContent>
            </Card>
          </div>

          {/* Barra de Filtros e Busca */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs">
            <CardContent className="p-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Buscar por nome da turma ou nome do curso/treinamento..."
                    value={buscaTurma}
                    onChange={(e) => setBuscaTurma(e.target.value)}
                    className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select value={filtroTipoTurma} onValueChange={setFiltroTipoTurma}>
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

                  <Select value={filtroStatusTurma} onValueChange={setFiltroStatusTurma}>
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

          {/* Tabela de Turmas */}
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
                        Nenhuma turma encontrada. Clique em <strong>Nova Turma</strong> para
                        cadastrar a primeira.
                      </td>
                    </tr>
                  ) : (
                    turmasFiltradas.map((t) => {
                      const cont = contagemAlunosTurma[t.id] || {
                        total: 0,
                        matriculados: 0,
                        pendentes: 0,
                      }
                      const isAtiva = t.ativa !== false

                      return (
                        <tr key={t.id} className="hover:bg-slate-50/70 transition-colors">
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

                          <td className="py-2.5 px-3 font-medium text-slate-700 break-words">
                            <span className="inline-flex items-center gap-1 bg-[#EA580C]/10 text-[#EA580C] px-2 py-0.5 rounded text-[11px] font-semibold">
                              🎓 {t.curso}
                            </span>
                          </td>

                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-medium">
                              <Users className="h-3 w-3 text-slate-500 shrink-0" />
                              <span className="font-bold text-emerald-600">
                                {cont.matriculados}
                              </span>
                              <span className="text-slate-400">/</span>
                              <span>{cont.total}</span>
                              {cont.pendentes > 0 && (
                                <span className="text-[10px] text-amber-600 font-semibold ml-0.5 bg-amber-50 px-1 rounded">
                                  {cont.pendentes} pend.
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleAlternarStatusTurma(t)}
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

                          <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                            {formatarData(t.created)}
                          </td>

                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setTurmaParaDocumentosLote(t)
                                  setModalDocumentosLoteAberto(true)
                                }}
                                className="h-7 px-2 text-[11px] font-semibold text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/5 hover:bg-[#D4AF37]/15 rounded shrink-0 gap-1"
                                title="Gerar Ficha, Contrato e Termo em lote para os alunos desta turma"
                              >
                                <FileCheck className="h-3.5 w-3.5 text-[#D4AF37]" />
                                <span className="hidden sm:inline">Docs em Lote</span>
                              </Button>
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
                                onClick={() => handleEditarTurma(t)}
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
        </TabsContent>

        {/* ===================== ABA 2: CATÁLOGO DE CURSOS E TREINAMENTOS ===================== */}
        <TabsContent value="catalogo" className="space-y-6 focus-visible:outline-hidden">
          {/* Mini Cards Catálogo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <span className="text-[11px] font-semibold text-slate-400 uppercase">
                  Catálogo Completo
                </span>
                <p className="text-2xl font-bold text-[#EA580C] mt-1">{metricasCatalogo.total}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">Cursos & Treinamentos</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-emerald-600 uppercase">
                    Disponíveis para Matrícula
                  </span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                </div>
                <p className="text-2xl font-bold text-emerald-600 mt-1">
                  {metricasCatalogo.ativos}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Ativos no formulário</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-500 uppercase">
                    Desativados (Histórico)
                  </span>
                  <XCircle className="h-4 w-4 text-slate-400" />
                </div>
                <p className="text-2xl font-bold text-slate-600 mt-1">
                  {metricasCatalogo.inativos}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">Matrículas preservadas</p>
              </CardContent>
            </Card>

            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#0F4C81] uppercase">
                    Distribuição
                  </span>
                  <BookOpen className="h-4 w-4 text-[#0F4C81]" />
                </div>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-2xl font-bold text-[#0F4C81]">
                    {metricasCatalogo.cursos}
                  </span>
                  <span className="text-xs text-slate-400">cursos /</span>
                  <span className="text-2xl font-bold text-purple-700">
                    {metricasCatalogo.treinamentos}
                  </span>
                  <span className="text-xs text-slate-400">trein.</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">Grade cadastrada</p>
              </CardContent>
            </Card>
          </div>

          {/* Banner explicativo de desativação x exclusão */}
          <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3 text-xs">
            <div className="h-7 w-7 rounded-lg bg-amber-500/20 text-amber-300 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
              <Power className="h-4 w-4" />
            </div>
            <div>
              <p className="font-semibold text-amber-300">
                Regra de Preservação Histórica do Catálogo
              </p>
              <p className="text-slate-300 mt-0.5 leading-relaxed">
                Neste catálogo, cursos e treinamentos{' '}
                <strong className="text-amber-200">nunca são excluídos</strong>, apenas{' '}
                <strong className="text-amber-200">desativados</strong>. Um item desativado deixa
                imediatamente de aparecer no formulário de matrículas e no bloco de cursos
                adicionais, mas todas as turmas, matrículas passadas e parcelas a receber vinculadas
                permanecem 100% íntegras.
              </p>
            </div>
          </div>

          {/* Barra de Filtros Catálogo */}
          <Card className="border-[#E5E9F0] bg-white shadow-xs">
            <CardContent className="p-4">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Buscar por nome do curso ou treinamento..."
                    value={buscaCatalogo}
                    onChange={(e) => setBuscaCatalogo(e.target.value)}
                    className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <Select value={filtroTipoCatalogo} onValueChange={setFiltroTipoCatalogo}>
                    <SelectTrigger className="w-[150px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Tipo" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Tipos
                      </SelectItem>
                      <SelectItem value="Curso" className="text-xs">
                        Apenas Cursos
                      </SelectItem>
                      <SelectItem value="Treinamento" className="text-xs">
                        Apenas Treinamentos
                      </SelectItem>
                    </SelectContent>
                  </Select>

                  <Select value={filtroStatusCatalogo} onValueChange={setFiltroStatusCatalogo}>
                    <SelectTrigger className="w-[140px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Situação" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todas
                      </SelectItem>
                      <SelectItem value="ativos" className="text-xs">
                        Apenas Ativos
                      </SelectItem>
                      <SelectItem value="inativos" className="text-xs">
                        Apenas Desativados
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tabela do Catálogo */}
          <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
                  <tr>
                    <th className="py-2.5 px-3 text-left min-w-[200px]">Curso / Treinamento</th>
                    <th className="py-2.5 px-3 text-left w-32">Tipo</th>
                    <th className="py-2.5 px-3 text-right w-32">Valor Padrão</th>
                    <th className="py-2.5 px-3 text-center w-36">Vínculo & Turmas</th>
                    <th className="py-2.5 px-3 text-center w-28">Situação</th>
                    <th className="py-2.5 px-3 text-center w-28">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {catalogoFiltrado.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        Nenhum curso ou treinamento encontrado.
                      </td>
                    </tr>
                  ) : (
                    catalogoFiltrado.map((c) => {
                      const isAtivo = c.ativo !== false
                      const est = estatisticasPorCursoCatalogo[c.id] || {
                        totalTurmas: 0,
                        turmasNomes: [],
                        alunosMatriculados: 0,
                        totalAlunos: 0,
                      }

                      return (
                        <tr key={c.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3 px-3 break-words">
                            <div className="flex items-start gap-2.5">
                              <div
                                className={`h-8 w-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                  c.tipo === 'Treinamento'
                                    ? 'bg-purple-100 text-purple-700'
                                    : 'bg-orange-100 text-[#EA580C]'
                                }`}
                              >
                                {c.tipo === 'Treinamento' ? (
                                  <Award className="h-4 w-4" />
                                ) : (
                                  <BookOpen className="h-4 w-4" />
                                )}
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 text-sm leading-snug">
                                  {c.nome}
                                </div>
                                {c.descricao && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 leading-normal">
                                    {c.descricao}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            {c.tipo === 'Treinamento' ? (
                              <Badge className="bg-purple-50 text-purple-700 border border-purple-200 text-[10px] font-semibold py-0.5">
                                Treinamento
                              </Badge>
                            ) : (
                              <Badge className="bg-orange-50 text-[#EA580C] border border-orange-200 text-[10px] font-semibold py-0.5">
                                Curso
                              </Badge>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            <span className="font-extrabold text-slate-900 text-sm">
                              {formatarMoeda(c.valor_padrao || 0)}
                            </span>
                            <div className="text-[10px] text-slate-400">sugerido no formulário</div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex flex-col items-center">
                              <span className="text-xs font-semibold text-slate-700">
                                {est.totalTurmas > 0
                                  ? `${est.totalTurmas} turma(s) vinculada(s)`
                                  : 'Sem turma ativa'}
                              </span>
                              {est.alunosMatriculados > 0 && (
                                <span className="text-[10px] text-emerald-700 font-medium bg-emerald-50 px-1.5 py-0.5 rounded mt-0.5">
                                  👥 {est.alunosMatriculados} aluno(s)
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setItemParaDesativar(c)}
                              disabled={!isAdmin}
                              className="focus:outline-none"
                              title={
                                !isAdmin
                                  ? 'Apenas administradores podem desativar ou reativar cursos'
                                  : isAtivo
                                    ? 'Clique para desativar este curso'
                                    : 'Clique para reativar este curso'
                              }
                            >
                              {isAtivo ? (
                                <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-0 text-[10px] font-semibold gap-1 cursor-pointer py-0.5 px-2">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Ativo
                                </Badge>
                              ) : (
                                <Badge className="bg-slate-100 text-slate-600 hover:bg-slate-200 border-0 text-[10px] font-semibold gap-1 cursor-pointer py-0.5 px-2">
                                  <XCircle className="h-3 w-3" />
                                  Desativado
                                </Badge>
                              )}
                            </button>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <div className="flex items-center justify-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEditarCatalogo(c)}
                                disabled={!isAdmin}
                                className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-[#0F4C81]/10 rounded shrink-0"
                                title={
                                  isAdmin
                                    ? 'Editar curso/treinamento'
                                    : 'Apenas administradores podem editar'
                                }
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => setItemParaDesativar(c)}
                                disabled={!isAdmin}
                                className={`h-7 w-7 rounded shrink-0 ${
                                  isAtivo
                                    ? 'text-slate-500 hover:text-amber-700 hover:bg-amber-50'
                                    : 'text-slate-500 hover:text-emerald-700 hover:bg-emerald-50'
                                }`}
                                title={
                                  isAdmin
                                    ? isAtivo
                                      ? 'Desativar do catálogo'
                                      : 'Reativar no catálogo'
                                    : 'Apenas administradores podem desativar/reativar'
                                }
                              >
                                <Power className="h-3.5 w-3.5" />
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
        </TabsContent>
      </Tabs>

      {/* Confirmação de descarte: Turma */}
      <ConfirmarDescarteDialog
        open={descarteTurmaAberto}
        onConfirm={() => {
          setDescarteTurmaAberto(false)
          setModalTurmaAberto(false)
        }}
        onCancel={() => setDescarteTurmaAberto(false)}
      />

      {/* Confirmação de descarte: Catálogo */}
      <ConfirmarDescarteDialog
        open={descarteCatalogoAberto}
        onConfirm={() => {
          setDescarteCatalogoAberto(false)
          setModalCatalogoAberto(false)
        }}
        onCancel={() => setDescarteCatalogoAberto(false)}
      />

      {/* MODAL: CRIAR / EDITAR TURMA */}
      <Dialog
        open={modalTurmaAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalTurma()
          } else {
            setModalTurmaAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isTurmaDirty}
          onCloseAttempt={tentarFecharModalTurma}
          className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <form onSubmit={handleSalvarTurma}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100">
                {turmaEmEdicao ? 'Editar Turma' : 'Cadastrar Nova Turma'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Preencha o nome da turma, escolha se é curso ou treinamento e selecione o curso do
                catálogo.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="nomeTurma" className="text-xs font-semibold text-slate-300">
                  Nome da Turma *
                </Label>
                <Input
                  id="nomeTurma"
                  placeholder="Ex.: Turma Inglês Noturno 2026.2, Turma Informática Prática"
                  value={nomeTurma}
                  onChange={(e) => setNomeTurma(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tipoTurma" className="text-xs font-semibold text-slate-300">
                  Tipo da Turma *
                </Label>
                <Select value={tipoTurma} onValueChange={(val: TipoTurma) => setTipoTurma(val)}>
                  <SelectTrigger
                    id="tipoTurma"
                    className="bg-[#0B0C11] border-[#222736] text-slate-100"
                  >
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    <SelectItem value="curso" className="text-xs text-slate-200">
                      Curso
                    </SelectItem>
                    <SelectItem value="treinamento" className="text-xs text-slate-200">
                      Treinamento
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cursoSelect" className="text-xs font-semibold text-[#EA580C]">
                    Nome do Curso ou Treinamento Correspondente *
                  </Label>
                  <button
                    type="button"
                    onClick={() => setCursoTurmaLivre(!cursoTurmaLivre)}
                    className="text-[11px] text-sky-400 hover:underline font-medium"
                  >
                    {cursoTurmaLivre ? 'Escolher do catálogo' : 'Digitar outro nome'}
                  </button>
                </div>

                {!cursoTurmaLivre ? (
                  <Select value={cursoTurma} onValueChange={setCursoTurma}>
                    <SelectTrigger
                      id="cursoSelect"
                      className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    >
                      <SelectValue placeholder="Selecione o curso correspondente" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100 max-h-56">
                      {opcoesCursosParaTurma.map((c) => (
                        <SelectItem key={c} value={c} className="text-xs text-slate-200">
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id="cursoTurmaCustom"
                    placeholder="Ex.: Oratória Jurídica, Workshop de Vendas..."
                    value={cursoTurmaCustom}
                    onChange={(e) => setCursoTurmaCustom(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    required
                  />
                )}
                <p className="text-[11px] text-slate-400">
                  Vinculado ao catálogo de Cursos e Treinamentos para relatórios e contas a receber.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#222736]">
                <div>
                  <Label className="text-xs font-semibold text-slate-300">Turma Ativa</Label>
                  <p className="text-[11px] text-slate-400">
                    Turmas ativas ficam disponíveis para inclusão de novos alunos.
                  </p>
                </div>
                <Switch checked={ativaTurma} onCheckedChange={setAtivaTurma} />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalTurma}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoTurma}
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-medium"
              >
                {salvandoTurma ? (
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

      {/* MODAL: CRIAR / EDITAR ITEM DO CATÁLOGO */}
      <Dialog
        open={modalCatalogoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalCatalogo()
          } else {
            setModalCatalogoAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isCatalogoDirty}
          onCloseAttempt={tentarFecharModalCatalogo}
          className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <form onSubmit={handleSalvarCatalogo}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100">
                {itemCatalogoEmEdicao
                  ? 'Editar Curso / Treinamento'
                  : 'Cadastrar Novo Curso / Treinamento'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Cadastre ou edite as definições do curso no catálogo geral da Infolegis.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label htmlFor="nomeCatalogo" className="text-xs font-semibold text-slate-300">
                  Nome do Curso ou Treinamento *
                </Label>
                <Input
                  id="nomeCatalogo"
                  placeholder="Ex.: Curso de Assistente Administrativo 2026 | 2ª turma"
                  value={nomeCatalogo}
                  onChange={(e) => setNomeCatalogo(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tipoCatalogo" className="text-xs font-semibold text-slate-300">
                    Tipo *
                  </Label>
                  <Select
                    value={tipoCatalogo}
                    onValueChange={(val: TipoItemCatalogo) => setTipoCatalogo(val)}
                  >
                    <SelectTrigger
                      id="tipoCatalogo"
                      className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    >
                      <SelectValue placeholder="Selecione" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="Curso" className="text-xs text-slate-200">
                        Curso
                      </SelectItem>
                      <SelectItem value="Treinamento" className="text-xs text-slate-200">
                        Treinamento
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="valorPadrao" className="text-xs font-semibold text-slate-300">
                    Valor Padrão (R$)
                  </Label>
                  <Input
                    id="valorPadrao"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex.: 2598,00"
                    value={valorPadraoCatalogo}
                    onChange={(e) => setValorPadraoCatalogo(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="descricaoCatalogo" className="text-xs font-semibold text-slate-300">
                  Descrição / Ementa Resumida
                </Label>
                <Input
                  id="descricaoCatalogo"
                  placeholder="Ex.: Formação profissional em rotinas administrativas..."
                  value={descricaoCatalogo}
                  onChange={(e) => setDescricaoCatalogo(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#222736]">
                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    Disponível para Novas Matrículas
                  </Label>
                  <p className="text-[11px] text-slate-400">
                    Quando ativo, aparece como opção no formulário de novos alunos.
                  </p>
                </div>
                <Switch checked={ativoCatalogo} onCheckedChange={setAtivoCatalogo} />
              </div>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalCatalogo}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoCatalogo}
                className="bg-[#EA580C] hover:bg-[#c2410c] text-white text-xs font-medium"
              >
                {salvandoCatalogo ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : (
                  'Salvar no Catálogo'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* DIÁLOGO: CONFIRMAÇÃO DE DESATIVAÇÃO DO ITEM DO CATÁLOGO (NÃO É EXCLUIR) */}
      <AlertDialog
        open={Boolean(itemParaDesativar)}
        onOpenChange={(open) => !open && setItemParaDesativar(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
              <Power className="h-5 w-5 text-amber-400" />
              {itemParaDesativar?.ativo !== false
                ? 'Desativar do catálogo de matrículas?'
                : 'Reativar no catálogo de matrículas?'}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-300 leading-relaxed">
              {itemParaDesativar?.ativo !== false ? (
                <>
                  Você está desativando{' '}
                  <strong className="text-slate-100">{itemParaDesativar?.nome}</strong>.
                  <br />
                  <br />
                  <span className="text-amber-200 bg-amber-500/10 p-2.5 rounded-lg block border border-amber-500/30 leading-relaxed">
                    🛡️ <strong className="text-amber-300">Atenção:</strong> esta ação{' '}
                    <strong className="text-amber-300">NÃO EXCLUI</strong> registros. Alunos já
                    matriculados, turmas e histórico financeiro permanecerão intactos. O curso
                    apenas deixará de aparecer nas opções de matrículas adicionais e novos alunos.
                  </span>
                </>
              ) : (
                <>
                  Deseja reativar{' '}
                  <strong className="text-slate-100">{itemParaDesativar?.nome}</strong>? Ele voltará
                  a ficar disponível imediatamente no formulário de matrículas.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarDesativacao}
              className={
                itemParaDesativar?.ativo !== false
                  ? 'bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold'
              }
            >
              {itemParaDesativar?.ativo !== false
                ? 'Confirmar Desativação'
                : 'Confirmar Reativação'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO DE TURMA */}
      <AlertDialog
        open={Boolean(turmaParaExcluir)}
        onOpenChange={(open) => !open && setTurmaParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-100">
              Confirmar exclusão da turma?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Você está prestes a excluir a turma{' '}
              <strong className="text-slate-200 font-semibold">{turmaParaExcluir?.nome}</strong>.
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusaoTurma}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Excluir Turma
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL DE GERAÇÃO DE DOCUMENTOS EM LOTE POR TURMA */}
      <GerarDocumentosLoteModal
        aberto={modalDocumentosLoteAberto}
        onOpenChange={(aberto) => {
          setModalDocumentosLoteAberto(aberto)
          if (!aberto) setTurmaParaDocumentosLote(null)
        }}
        turma={turmaParaDocumentosLote}
        alunos={alunos}
        onConcluido={async () => {
          await carregarDados()
        }}
      />
    </div>
  )
}
