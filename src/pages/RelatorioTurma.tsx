import { useEffect, useState, useMemo, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  GraduationCap,
  Users,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Filter,
  RefreshCw,
  Loader2,
  DollarSign,
  FileSpreadsheet,
  FileDown,
  ArrowRight,
  BookOpen,
  Award,
  ChevronDown,
  ChevronRight,
  MessageSquare,
  HelpCircle,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { turmasService } from '@/services/turmas'
import { alunosService } from '@/services/alunos'
import { devedoresService } from '@/services/devedores'
import { AvisoCobrancaModal } from '@/components/AvisoCobrancaModal'
import {
  formatarMoeda,
  formatarData,
  type Turma,
  type Aluno,
  type Devedor,
  type ContaReceber,
  type Cliente,
} from '@/types/financeiro'
import { cn } from '@/lib/utils'

export type SituacaoFinanceiraAluno = 'adimplente' | 'inadimplente' | 'pendente_confirmacao'

export interface AlunoRelatorioItem {
  aluno: Aluno
  situacao: SituacaoFinanceiraAluno
  diasAtraso: number
  valorEmAberto: number
  valorTotal: number
  detalhesStatus: string
  devedorVinculado?: Devedor
}

export interface TurmaRelatorioGroup {
  turma: Turma
  alunos: AlunoRelatorioItem[]
  totalAlunos: number
  totalAtivos: number // matriculados
  totalInadimplentes: number
  totalAdimplentes: number
  totalPendentesConfirmacao: number
  valorEmAbertoTotal: number
  valorTotalTurma: number
}

export default function RelatorioTurma() {
  const { toast } = useToast()

  const [turmas, setTurmas] = useState<Turma[]>([])
  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [devedores, setDevedores] = useState<Devedor[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroTurmaId, setFiltroTurmaId] = useState<string>('todas')
  const [filtroSituacao, setFiltroSituacao] = useState<string>('todas')
  const [turmasExpandidas, setTurmasExpandidas] = useState<Record<string, boolean>>({})

  // Aviso de Cobrança Modal (reuso)
  const [avisoModalAberto, setAvisoModalAberto] = useState(false)
  const [avisoContaFake, setAvisoContaFake] = useState<ContaReceber | null>(null)
  const [avisoClienteFake, setAvisoClienteFake] = useState<Cliente | null>(null)

  const carregarDados = useCallback(async () => {
    setAtualizando(true)
    try {
      // Carrega turmas e alunos com retry suave em caso de taxa excedida temporária
      const carregarComRetry = async <T,>(
        fn: () => Promise<T>,
        retries = 2,
        delayMs = 600,
      ): Promise<T> => {
        try {
          return await fn()
        } catch (err) {
          if (retries > 0) {
            await new Promise((res) => setTimeout(res, delayMs))
            return carregarComRetry(fn, retries - 1, delayMs * 1.5)
          }
          throw err
        }
      }

      const [listaTurmas, listaAlunos, listaDevedores] = await Promise.all([
        carregarComRetry(() => turmasService.listar({ sort: 'nome' })),
        carregarComRetry(() => alunosService.listar({ sort: 'nome' })),
        carregarComRetry(() => devedoresService.listar()),
      ])

      setTurmas(listaTurmas)
      setAlunos(listaAlunos)
      setDevedores(listaDevedores)

      // Por padrão expande todas as turmas
      const expandMap: Record<string, boolean> = {}
      listaTurmas.forEach((t) => {
        expandMap[t.id] = true
      })
      setTurmasExpandidas(expandMap)
    } catch (err) {
      console.error('Erro ao carregar dados do relatório por turma:', err)
      toast({
        title: 'Erro ao carregar relatório',
        description: 'Não foi possível buscar as informações de turmas e alunos.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
      setAtualizando(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<Turma>('turmas', () => carregarDados())
  useRealtime<Aluno>('alunos', () => carregarDados())
  useRealtime<Devedor>('devedores', () => carregarDados())

  // Calcular dias de atraso a partir de data ISO
  const calcularDiasAtrasoData = (dataStr?: string): number => {
    if (!dataStr) return 0
    const hoje = new Date()
    hoje.setHours(0, 0, 0, 0)
    const [ano, mes, dia] = dataStr.split('T')[0].split('-').map(Number)
    const venc = new Date(ano, (mes || 1) - 1, dia || 1)
    venc.setHours(0, 0, 0, 0)
    const diffMs = hoje.getTime() - venc.getTime()
    const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24))
    return diffDias > 0 ? diffDias : 0
  }

  // Avaliação da situação financeira de cada aluno
  const avaliarSituacaoAluno = useCallback(
    (aluno: Aluno): AlunoRelatorioItem => {
      // 1. Procurar se existe registro correspondente na base de Devedores
      const alunoNomeNorm = (aluno.nome || '').trim().toLowerCase()
      const alunoCpfClean = (aluno.cpf || '').replace(/\D/g, '')

      const devedorVinculado = devedores.find((d) => {
        if (d.tipo === 'Aluno') {
          if (alunoCpfClean && d.cpf_cnpj && d.cpf_cnpj.replace(/\D/g, '') === alunoCpfClean) {
            return true
          }
          if (alunoNomeNorm && d.nome.trim().toLowerCase() === alunoNomeNorm) {
            return true
          }
        }
        return false
      })

      const hojeIso = new Date().toISOString().slice(0, 10)
      const dataRefVenc = aluno.data_primeira_parcela || aluno.data_vencimento

      let situacao: SituacaoFinanceiraAluno = 'adimplente'
      let diasAtraso = 0
      let valorEmAberto = 0
      let detalhesStatus = 'Em dia'

      if (devedorVinculado) {
        if (devedorVinculado.status === 'Pago/Quitado' || devedorVinculado.valor_em_aberto <= 0) {
          situacao = 'adimplente'
          valorEmAberto = 0
          diasAtraso = 0
          detalhesStatus = 'Dívida quitada'
        } else {
          situacao = 'inadimplente'
          valorEmAberto = Number(devedorVinculado.valor_em_aberto || aluno.valor || 0)
          diasAtraso = calcularDiasAtrasoData(devedorVinculado.data_vencimento || dataRefVenc)
          detalhesStatus = `Inadimplente (${devedorVinculado.parcelas_em_aberto || 1} parc. em atraso)`
        }
      } else {
        // Se aluno está com status 'pendente' de confirmação de matrícula
        if (aluno.status === 'pendente') {
          // Checar se já venceu a data proposta de vencimento/primeira parcela
          if (dataRefVenc && dataRefVenc.slice(0, 10) < hojeIso) {
            situacao = 'inadimplente'
            diasAtraso = calcularDiasAtrasoData(dataRefVenc)
            valorEmAberto = Number(aluno.valor || 0)
            detalhesStatus = 'Vencimento ultrapassado (matrícula não confirmada)'
          } else {
            situacao = 'pendente_confirmacao'
            valorEmAberto = Number(aluno.valor || 0)
            diasAtraso = 0
            detalhesStatus = 'Aguardando confirmação de matrícula'
          }
        } else if (aluno.status === 'matriculado') {
          // Se matriculado mas taxa não paga e vencida, ou se houver atraso na 1a parcela sem devedor
          if (dataRefVenc && dataRefVenc.slice(0, 10) < hojeIso && !aluno.matricula_paga) {
            situacao = 'inadimplente'
            diasAtraso = calcularDiasAtrasoData(dataRefVenc)
            valorEmAberto = Number(aluno.valor || 0)
            detalhesStatus = 'Parcela/mensalidade vencida'
          } else {
            situacao = 'adimplente'
            valorEmAberto = 0
            diasAtraso = 0
            detalhesStatus = 'Matrícula ativa e adimplente'
          }
        }
      }

      return {
        aluno,
        situacao,
        diasAtraso,
        valorEmAberto,
        valorTotal: Number(aluno.valor || 0),
        detalhesStatus,
        devedorVinculado,
      }
    },
    [devedores],
  )

  // Agrupamento por Turma
  const turmasAgrupadas = useMemo((): TurmaRelatorioGroup[] => {
    return turmas.map((turma) => {
      const alunosDaTurma = alunos
        .filter((a) => a.turma === turma.id)
        .map((a) => avaliarSituacaoAluno(a))

      const totalAlunos = alunosDaTurma.length
      const totalAtivos = alunosDaTurma.filter((i) => i.aluno.status === 'matriculado').length
      const totalInadimplentes = alunosDaTurma.filter((i) => i.situacao === 'inadimplente').length
      const totalAdimplentes = alunosDaTurma.filter((i) => i.situacao === 'adimplente').length
      const totalPendentesConfirmacao = alunosDaTurma.filter(
        (i) => i.situacao === 'pendente_confirmacao',
      ).length

      const valorEmAbertoTotal = alunosDaTurma
        .filter((i) => i.situacao === 'inadimplente')
        .reduce((sum, i) => sum + i.valorEmAberto, 0)

      const valorTotalTurma = alunosDaTurma.reduce((sum, i) => sum + i.valorTotal, 0)

      return {
        turma,
        alunos: alunosDaTurma,
        totalAlunos,
        totalAtivos,
        totalInadimplentes,
        totalAdimplentes,
        totalPendentesConfirmacao,
        valorEmAbertoTotal,
        valorTotalTurma,
      }
    })
  }, [turmas, alunos, avaliarSituacaoAluno])

  // Totalizadores Gerais do Relatório
  const totalizadoresGerais = useMemo(() => {
    let totalAlunosGeral = 0
    let totalAtivosGeral = 0
    let totalInadimplentesGeral = 0
    let totalAdimplentesGeral = 0
    let valorEmAbertoGeral = 0

    turmasAgrupadas.forEach((g) => {
      totalAlunosGeral += g.totalAlunos
      totalAtivosGeral += g.totalAtivos
      totalInadimplentesGeral += g.totalInadimplentes
      totalAdimplentesGeral += g.totalAdimplentes
      valorEmAbertoGeral += g.valorEmAbertoTotal
    })

    const taxaInadimplenciaGeral =
      totalAlunosGeral > 0 ? (totalInadimplentesGeral / totalAlunosGeral) * 100 : 0

    return {
      totalAlunosGeral,
      totalAtivosGeral,
      totalInadimplentesGeral,
      totalAdimplentesGeral,
      valorEmAbertoGeral,
      taxaInadimplenciaGeral,
    }
  }, [turmasAgrupadas])

  // Filtragem dos grupos de turma e alunos exibidos
  const turmasFiltradas = useMemo(() => {
    return turmasAgrupadas
      .filter((grupo) => {
        if (filtroTurmaId !== 'todas' && grupo.turma.id !== filtroTurmaId) {
          return false
        }
        return true
      })
      .map((grupo) => {
        const alunosFiltrados = grupo.alunos.filter((item) => {
          if (filtroSituacao !== 'todas' && item.situacao !== filtroSituacao) {
            return false
          }
          if (busca.trim()) {
            const termo = busca.toLowerCase()
            const matchNome = (item.aluno.nome || '').toLowerCase().includes(termo)
            const matchCpf = (item.aluno.cpf || '').toLowerCase().includes(termo)
            const matchEmail = (item.aluno.email || '').toLowerCase().includes(termo)
            const matchTurma = (grupo.turma.nome || '').toLowerCase().includes(termo)
            if (!matchNome && !matchCpf && !matchEmail && !matchTurma) {
              return false
            }
          }
          return true
        })

        return {
          ...grupo,
          alunosFiltrados,
        }
      })
      .filter((grupo) => {
        // Se houver busca ou filtro de situação, esconde turmas sem alunos correspondentes
        if (busca.trim() || filtroSituacao !== 'todas') {
          return grupo.alunosFiltrados.length > 0
        }
        return true
      })
  }, [turmasAgrupadas, filtroTurmaId, filtroSituacao, busca])

  // Alternar expansão de turma
  const alternarExpansaoTurma = (turmaId: string) => {
    setTurmasExpandidas((prev) => ({
      ...prev,
      [turmaId]: !prev[turmaId],
    }))
  }

  // Expandir todas / recolher todas
  const expandirTodas = (expandir: boolean) => {
    const mapa: Record<string, boolean> = {}
    turmas.forEach((t) => {
      mapa[t.id] = expandir
    })
    setTurmasExpandidas(mapa)
  }

  // Abrir aviso de cobrança para um aluno
  const handleAbrirAvisoAluno = (item: AlunoRelatorioItem, nomeTurma: string) => {
    const dataVenc =
      item.devedorVinculado?.data_vencimento ||
      item.aluno.data_primeira_parcela ||
      item.aluno.data_vencimento ||
      new Date().toISOString()

    const contaFake: ContaReceber = {
      id: `aluno_${item.aluno.id}`,
      descricao: `Mensalidade / Curso — ${nomeTurma}`,
      setor: 'cursos_treinamentos',
      origem: nomeTurma,
      curso: item.aluno.expand?.turma?.curso || nomeTurma,
      valor: item.valorEmAberto > 0 ? item.valorEmAberto : item.valorTotal,
      data_vencimento: dataVenc,
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      created: '',
      updated: '',
      expand: {
        cliente: {
          id: `cli_${item.aluno.id}`,
          nome: item.aluno.nome,
          tipo: 'pf',
          cpf_cnpj: item.aluno.cpf,
          telefone: item.aluno.telefone,
          email: item.aluno.email,
          collectionId: 'clientes',
          collectionName: 'clientes',
          created: '',
          updated: '',
        },
      },
    }

    const clienteFake: Cliente = {
      id: `cli_${item.aluno.id}`,
      nome: item.aluno.nome,
      tipo: 'pf',
      cpf_cnpj: item.aluno.cpf,
      telefone: item.aluno.telefone,
      email: item.aluno.email,
      collectionId: 'clientes',
      collectionName: 'clientes',
      created: '',
      updated: '',
    }

    setAvisoContaFake(contaFake)
    setAvisoClienteFake(clienteFake)
    setAvisoModalAberto(true)
  }

  const badgeSituacao = (sit: SituacaoFinanceiraAluno, diasAtraso: number) => {
    if (sit === 'adimplente') {
      return (
        <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
          <CheckCircle2 className="h-3 w-3 mr-1" />
          Adimplente
        </Badge>
      )
    }
    if (sit === 'inadimplente') {
      return (
        <Badge className="bg-rose-500/15 text-rose-400 border border-rose-500/30 font-bold">
          <AlertTriangle className="h-3 w-3 mr-1" />
          Inadimplente ({diasAtraso}d)
        </Badge>
      )
    }
    return (
      <Badge className="bg-amber-500/10 text-amber-400 border border-amber-500/30 font-semibold">
        <Clock className="h-3 w-3 mr-1" />
        Pendente de Confirmação
      </Badge>
    )
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#D4AF37] animate-spin mb-3" />
        <p className="text-sm text-slate-400 font-medium">Carregando relatório por turma...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center">
              <GraduationCap className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">
              Relatório por Turma — Alunos Ativos & Inadimplentes
            </h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Visão consolidada por turma com situação financeira de cada aluno, totalizadores de
            inadimplência e ações imediatas de cobrança
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarDados}
            disabled={atualizando}
            className="text-xs h-10 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] hover:text-slate-100"
          >
            <RefreshCw
              className={cn('h-3.5 w-3.5 mr-1.5', atualizando && 'animate-spin text-[#D4AF37]')}
            />
            Atualizar
          </Button>

          <Link to="/devedores?tab=inadimplentes">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-10 border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] hover:text-slate-100"
            >
              <AlertTriangle className="h-4 w-4 mr-1.5 text-rose-400" />
              Lista de Inadimplentes
            </Button>
          </Link>

          <Link to="/alunos">
            <Button className="bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 font-bold text-xs sm:text-sm h-10 px-4 shadow-sm">
              <Users className="h-4 w-4 mr-2" />
              Gestão de Alunos
            </Button>
          </Link>
        </div>
      </div>

      {/* Cards de Métricas Gerais no Topo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Alunos Ativos (Matriculados)
              </span>
              <p className="text-2xl font-black text-slate-100 mt-1 tabular-nums font-mono">
                {totalizadoresGerais.totalAtivosGeral}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                De um total de {totalizadoresGerais.totalAlunosGeral} inscritos
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-sky-500/10 text-sky-400 border border-sky-500/20 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
                Alunos Adimplentes
              </span>
              <p className="text-2xl font-black text-emerald-400 mt-1 tabular-nums font-mono">
                {totalizadoresGerais.totalAdimplentesGeral}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Com mensalidades em dia</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center justify-center">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
                Alunos Inadimplentes
              </span>
              <p className="text-2xl font-black text-rose-400 mt-1 tabular-nums font-mono">
                {totalizadoresGerais.totalInadimplentesGeral}
              </p>
              <p className="text-[11px] text-rose-400/80 font-medium mt-0.5">
                {totalizadoresGerais.taxaInadimplenciaGeral.toFixed(1)}% da base de alunos
              </p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/20 flex items-center justify-center">
              <AlertTriangle className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#222736] bg-[#151821] shadow-sm">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider">
                Valor Total em Aberto
              </span>
              <p className="text-2xl font-black text-rose-400 mt-1 tabular-nums font-mono">
                {formatarMoeda(totalizadoresGerais.valorEmAbertoGeral)}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">Dívidas ativas de cursos</p>
            </div>
            <div className="h-10 w-10 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20 flex items-center justify-center">
              <DollarSign className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros */}
      <Card className="border-[#222736] bg-[#151821] shadow-sm">
        <CardContent className="p-4">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="relative md:col-span-2">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <Input
                placeholder="Buscar por nome do aluno, CPF ou e-mail..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 placeholder:text-slate-500 h-9"
              />
            </div>

            <div>
              <Select value={filtroTurmaId} onValueChange={setFiltroTurmaId}>
                <SelectTrigger className="w-full h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Filtrar por Turma" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  <SelectItem value="todas" className="text-xs">
                    Todas as Turmas ({turmas.length})
                  </SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Select value={filtroSituacao} onValueChange={setFiltroSituacao}>
                <SelectTrigger className="w-full h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-200">
                  <SelectValue placeholder="Situação financeira" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                  <SelectItem value="todas" className="text-xs">
                    Todas as Situações
                  </SelectItem>
                  <SelectItem value="inadimplente" className="text-xs font-semibold text-rose-400">
                    Apenas Inadimplentes
                  </SelectItem>
                  <SelectItem value="adimplente" className="text-xs text-emerald-400">
                    Apenas Adimplentes
                  </SelectItem>
                  <SelectItem value="pendente_confirmacao" className="text-xs text-amber-400">
                    Pendentes de Confirmação
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#222736] mt-3 text-xs">
            <span className="text-slate-400">
              Listando <strong className="text-slate-200">{turmasFiltradas.length}</strong> turma(s)
              com dados consolidados
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => expandirTodas(true)}
                className="text-xs h-7 text-slate-400 hover:text-[#D4AF37] hover:bg-[#0B0C11]"
              >
                Expandir todas
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => expandirTodas(false)}
                className="text-xs h-7 text-slate-400 hover:text-[#D4AF37] hover:bg-[#0B0C11]"
              >
                Recolher todas
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Listagem de Grupos por Turma */}
      <div className="space-y-4">
        {turmasFiltradas.length === 0 ? (
          <Card className="border-[#222736] bg-[#151821] p-12 text-center text-slate-400">
            Nenhuma turma ou aluno localizado com os filtros selecionados.
          </Card>
        ) : (
          turmasFiltradas.map((grupo) => {
            const expandido = turmasExpandidas[grupo.turma.id] !== false
            const alunosParaMostrar = grupo.alunosFiltrados || grupo.alunos

            return (
              <Card
                key={grupo.turma.id}
                className="border-[#222736] shadow-sm bg-[#151821] overflow-hidden"
              >
                {/* Cabeçalho da Turma */}
                <div
                  onClick={() => alternarExpansaoTurma(grupo.turma.id)}
                  className="p-4 bg-[#151821] hover:bg-[#1a1f2b] cursor-pointer transition-colors border-b border-[#222736] flex flex-col md:flex-row md:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      className="text-slate-400 hover:text-slate-200 focus:outline-none"
                    >
                      {expandido ? (
                        <ChevronDown className="h-5 w-5 text-[#D4AF37]" />
                      ) : (
                        <ChevronRight className="h-5 w-5 text-slate-400" />
                      )}
                    </button>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-slate-100">{grupo.turma.nome}</h3>
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-[#0B0C11] text-slate-300 border-[#222736]"
                        >
                          {grupo.turma.tipo === 'treinamento' ? 'Treinamento' : 'Curso'}
                        </Badge>
                        {grupo.turma.ativa === false && (
                          <Badge
                            variant="outline"
                            className="text-[10px] bg-[#0B0C11] text-slate-400 border-[#222736]"
                          >
                            Inativa
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Curso: <strong className="text-slate-200">{grupo.turma.curso}</strong>
                      </p>
                    </div>
                  </div>

                  {/* Totalizadores da Turma (Chips translúcidos dark premium) */}
                  <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs">
                    <div className="bg-[#0B0C11] px-3 py-1.5 rounded-lg border border-sky-500/20 text-center">
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block tracking-wider">
                        Ativos
                      </span>
                      <span className="font-black text-sky-400 text-sm font-mono tabular-nums">
                        {grupo.totalAtivos}
                      </span>
                    </div>

                    <div className="bg-[#0B0C11] px-3 py-1.5 rounded-lg border border-emerald-500/30 text-center">
                      <span className="text-[10px] text-emerald-400 uppercase font-semibold block tracking-wider">
                        Adimplentes
                      </span>
                      <span className="font-black text-emerald-400 text-sm font-mono tabular-nums">
                        {grupo.totalAdimplentes}
                      </span>
                    </div>

                    <div className="bg-[#0B0C11] px-3 py-1.5 rounded-lg border border-rose-500/30 text-center">
                      <span className="text-[10px] text-rose-400 uppercase font-semibold block tracking-wider">
                        Inadimplentes
                      </span>
                      <span className="font-black text-rose-400 text-sm font-mono tabular-nums">
                        {grupo.totalInadimplentes}
                      </span>
                    </div>

                    <div className="bg-[#0B0C11] px-3 py-1.5 rounded-lg border border-amber-500/30 text-center">
                      <span className="text-[10px] text-amber-400 uppercase font-semibold block tracking-wider">
                        Valor em Aberto
                      </span>
                      <span className="font-black text-rose-500 text-sm font-mono tabular-nums">
                        {formatarMoeda(grupo.valorEmAbertoTotal)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tabela de Alunos da Turma */}
                {expandido && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 font-semibold uppercase tracking-wider text-[11px]">
                        <tr>
                          <th className="py-2.5 px-3 text-left min-w-[150px]">Aluno</th>
                          <th className="py-2.5 px-3 text-left w-36">CPF & Contato</th>
                          <th className="py-2.5 px-3 text-center w-32">Status Matrícula</th>
                          <th className="py-2.5 px-3 text-center w-36">Situação Financeira</th>
                          <th className="py-2.5 px-3 text-center w-28">Dias de Atraso</th>
                          <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">
                            Valor em Aberto
                          </th>
                          <th className="py-2.5 px-3 text-right w-28">Ação</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {alunosParaMostrar.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-6 text-center text-slate-500">
                              Nenhum aluno cadastrado nesta turma com os critérios selecionados.
                            </td>
                          </tr>
                        ) : (
                          alunosParaMostrar.map((item) => (
                            <tr
                              key={item.aluno.id}
                              className={cn(
                                'hover:bg-[#1a1f2b] transition-colors',
                                item.situacao === 'inadimplente' &&
                                  'border-l-4 border-l-rose-500 bg-rose-500/5',
                              )}
                            >
                              <td className="py-2.5 px-3 font-semibold text-slate-200 break-words">
                                <div className="leading-snug">{item.aluno.nome}</div>
                                <span className="text-[11px] font-normal text-slate-400 block break-words">
                                  {item.detalhesStatus}
                                </span>
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-mono text-slate-300">
                                  {item.aluno.cpf || 'Sem CPF'}
                                </div>
                                <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                                  {item.aluno.telefone || item.aluno.email || '-'}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    'text-[10px] py-0 px-2 font-medium',
                                    item.aluno.status === 'matriculado'
                                      ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                                      : 'bg-amber-500/10 text-amber-400 border-amber-500/30',
                                  )}
                                >
                                  {item.aluno.status === 'matriculado' ? 'Matriculado' : 'Pendente'}
                                </Badge>
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                {badgeSituacao(item.situacao, item.diasAtraso)}
                              </td>
                              <td className="py-2.5 px-3 text-center whitespace-nowrap">
                                {item.diasAtraso > 0 ? (
                                  <span className="font-bold text-rose-400 font-mono tabular-nums">
                                    {item.diasAtraso} {item.diasAtraso === 1 ? 'dia' : 'dias'}
                                  </span>
                                ) : (
                                  <span className="text-slate-500">-</span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap font-mono tabular-nums">
                                <span
                                  className={cn(
                                    'font-bold block text-xs sm:text-sm',
                                    item.valorEmAberto > 0
                                      ? 'text-rose-400 font-black'
                                      : 'text-slate-300',
                                  )}
                                >
                                  {formatarMoeda(item.valorEmAberto)}
                                </span>
                                <span className="text-[10px] text-slate-400 block font-sans">
                                  Total: {formatarMoeda(item.valorTotal)}
                                </span>
                              </td>
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                {item.situacao === 'inadimplente' ? (
                                  <Button
                                    size="sm"
                                    onClick={() => handleAbrirAvisoAluno(item, grupo.turma.nome)}
                                    className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-7 px-2.5 font-bold shadow-xs shrink-0"
                                  >
                                    <MessageSquare className="h-3 w-3 mr-1 text-white" />
                                    Cobrar
                                  </Button>
                                ) : (
                                  <Link to={`/alunos?busca=${encodeURIComponent(item.aluno.nome)}`}>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-xs h-7 px-2 text-slate-400 hover:text-[#D4AF37] hover:bg-[#0B0C11] shrink-0"
                                    >
                                      Ver Aluno
                                      <ArrowRight className="h-3 w-3 ml-1" />
                                    </Button>
                                  </Link>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </Card>
            )
          })
        )}
      </div>

      {/* Modal Reusado de Aviso de Cobrança para Alunos Inadimplentes */}
      <AvisoCobrancaModal
        open={avisoModalAberto}
        onOpenChange={setAvisoModalAberto}
        contaPrincipal={avisoContaFake}
        cliente={avisoClienteFake}
      />
    </div>
  )
}
