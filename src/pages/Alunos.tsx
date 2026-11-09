import { useState, useEffect, useMemo, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  GraduationCap,
  Calendar,
  CreditCard,
  Coins,
  Receipt,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Check,
  Building2,
  Banknote,
  Sparkles,
} from 'lucide-react'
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
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import {
  alunosService,
  calcularDatasParcelas,
  calcularValoresParcelas,
  labelMeioPagamento,
  type AlunoInput,
} from '@/services/alunos'
import { turmasService } from '@/services/turmas'
import { cursosTreinamentosService } from '@/services/cursosTreinamentos'
import { MatriculaLoteModal } from '@/components/MatriculaLoteModal'
import { DocumentosMatriculaModal } from '@/components/DocumentosMatriculaModal'
import { DetalheMatriculaModal } from '@/components/DetalheMatriculaModal'
import { PainelAssinaturasModal } from '@/components/PainelAssinaturasModal'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import {
  FileText,
  Download,
  PenTool,
  BookMarked,
  Eye,
  ArrowRightLeft,
  UserCheck,
  UserX,
  History,
  Info,
} from 'lucide-react'
import type {
  Aluno,
  Turma,
  FormaPagamentoAluno,
  MeioPagamentoAluno,
  CursoTreinamentoCatalogo,
} from '@/types/financeiro'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  rotuloCondicao,
  type ItemHistoricoCondicao,
} from '@/types/financeiro'
import {
  alterarCondicaoMatricula,
  alunoPassouSerContratante,
  condicaoAtualMatricula,
} from '@/services/alunos'
import { obterStatusDocumentosAluno } from '@/services/documentosLote'
import { useAuth } from '@/contexts/AuthContext'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'

export interface CursoAdicionalSelecionado {
  cursoId: string
  nome: string
  tipo: 'Curso' | 'Treinamento'
  valor: string
  formaPagamento: FormaPagamentoAluno
  meioPagamento: MeioPagamentoAluno
  numeroParcelas: string
  dataVencimento: string
  dataPrimeiraParcela: string
}

// Lista de parcelas sequenciais de 2x até 48x (2, 3, 4, ..., 48)
const OPCOES_PARCELAS = Array.from({ length: 47 }, (_, i) => i + 2)

// Máscaras de CPF e Telefone para formulário
function formatarCpfInput(valor: string): string {
  const digits = valor.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 3) return digits
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9, 11)}`
}

function formatarTelefoneInput(valor: string): string {
  const digits = valor.replace(/\D/g, '').slice(0, 11)
  if (digits.length <= 2) return digits ? `(${digits}` : ''
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`
}

export default function Alunos() {
  const { toast } = useToast()
  const [searchParams] = useSearchParams()

  const [alunos, setAlunos] = useState<Aluno[]>([])
  const [turmas, setTurmas] = useState<Turma[]>([])
  const [catalogoCursos, setCatalogoCursos] = useState<CursoTreinamentoCatalogo[]>([])
  const [loading, setLoading] = useState(true)

  // Cursos adicionais selecionados no cadastro de NOVO aluno
  const [cursosAdicionais, setCursosAdicionais] = useState<CursoAdicionalSelecionado[]>([])

  // Filtros
  const [busca, setBusca] = useState('')
  const [filtroTurma, setFiltroTurma] = useState<string>(searchParams.get('turma') || 'todas')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroForma, setFiltroForma] = useState<string>('todos')
  const [somenteDocumentosPendentes, setSomenteDocumentosPendentes] = useState<boolean>(false)

  // Modais de CRUD
  const [modalAberto, setModalAberto] = useState(false)
  const [alunoEmEdicao, setAlunoEmEdicao] = useState<Aluno | null>(null)
  const [alunoParaExcluir, setAlunoParaExcluir] = useState<Aluno | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Modal de Matrícula em Lote
  const [modalLoteAberto, setModalLoteAberto] = useState(false)

  // Modal de Confirmação de Matrícula
  const [alunoParaConfirmar, setAlunoParaConfirmar] = useState<Aluno | null>(null)
  const [confirmando, setConfirmando] = useState(false)

  // Modal de Detalhes da Matrícula (Contratante atual, Beneficiário, Histórico e Ações)
  const [modalDetalhesAberto, setModalDetalhesAberto] = useState(false)
  const [alunoDetalhes, setAlunoDetalhes] = useState<Aluno | null>(null)

  // Modal de Documentos (Ficha Cadastral, Contrato, Termo de Boletos)
  const [modalDocumentosAberto, setModalDocumentosAberto] = useState(false)
  const [alunoDocumentos, setAlunoDocumentos] = useState<Aluno | null>(null)

  // Modal de Acompanhamento de Assinaturas Digitais (Geral ou por Aluno)
  const [modalPainelAssinaturasAberto, setModalPainelAssinaturasAberto] = useState(false)
  const [alunoFiltroAssinaturas, setAlunoFiltroAssinaturas] = useState<Aluno | null>(null)

  // Confirmação de descarte de alterações
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  // Formulário de Cadastro/Edição
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [email, setEmail] = useState('')
  const [telefone, setTelefone] = useState('')
  const [endereco, setEndereco] = useState('')
  const [naturalidade, setNaturalidade] = useState('')
  const [profissao, setProfissao] = useState('')
  const [dataNascimento, setDataNascimento] = useState('')
  const [estadoCivil, setEstadoCivil] = useState('')

  // Responsável (apenas se menor ou dependente)
  const [menorOuDependente, setMenorOuDependente] = useState(false)
  const [nomeResponsavel, setNomeResponsavel] = useState('')
  const [cpfResponsavel, setCpfResponsavel] = useState('')
  const [rgResponsavel, setRgResponsavel] = useState('')
  const [orgaoExpedidorResponsavel, setOrgaoExpedidorResponsavel] = useState('')
  const [ufOrgaoResponsavel, setUfOrgaoResponsavel] = useState('')
  const [telefoneResponsavel, setTelefoneResponsavel] = useState('')
  const [whatsappResponsavel, setWhatsappResponsavel] = useState('')
  const [emailResponsavel, setEmailResponsavel] = useState('')
  const [enderecoResponsavel, setEnderecoResponsavel] = useState('')

  // Pagamento da Matrícula (separado do curso)
  const [temTaxaMatricula, setTemTaxaMatricula] = useState(false)
  const [valorMatricula, setValorMatricula] = useState('')
  const [meioPagamentoMatricula, setMeioPagamentoMatricula] = useState<MeioPagamentoAluno>('pix')
  const [dataPagamentoMatricula, setDataPagamentoMatricula] = useState('')
  const [matriculaPaga, setMatriculaPaga] = useState(true)

  // Boleto personalizado
  const [numeroInicialBoleto, setNumeroInicialBoleto] = useState('')

  // Vínculo à turma e parcelamento do curso
  const [dataIngresso, setDataIngresso] = useState('')
  const [turmaId, setTurmaId] = useState('')
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamentoAluno>('a_vista')
  const [meioPagamento, setMeioPagamento] = useState<MeioPagamentoAluno>('pix')
  const [valor, setValor] = useState('')
  const [dataVencimento, setDataVencimento] = useState('')
  const [numeroParcelas, setNumeroParcelas] = useState('2')
  const [dataPrimeiraParcela, setDataPrimeiraParcela] = useState('')

  const carregarDados = useCallback(async () => {
    try {
      const [listaAlunos, listaTurmas, listaCatalogo] = await Promise.all([
        alunosService.listar(),
        turmasService.listar(),
        cursosTreinamentosService.listar({ apenasAtivos: true }),
      ])
      setAlunos(listaAlunos)
      setTurmas(listaTurmas)
      setCatalogoCursos(listaCatalogo)
    } catch (err) {
      console.error('Erro ao carregar alunos, turmas ou catálogo:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar os alunos.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<Aluno>('alunos', () => {
    carregarDados()
  })
  useRealtime<Turma>('turmas', () => {
    carregarDados()
  })
  useRealtime<CursoTreinamentoCatalogo>('cursos_treinamentos', () => {
    carregarDados()
  })

  // Sincronizar parâmetro de turma ou aluno para abrir documentos na URL
  useEffect(() => {
    const param = searchParams.get('turma')
    if (param) {
      setFiltroTurma(param)
    }
    const paramAlunoDocs = searchParams.get('docs')
    if (paramAlunoDocs && alunos.length > 0) {
      const encontrado = alunos.find((a) => a.id === paramAlunoDocs)
      if (encontrado) {
        setAlunoDocumentos(encontrado)
        setModalDocumentosAberto(true)
      }
    }
  }, [searchParams, alunos])

  // Ajusta o meio padrão ao trocar a forma de pagamento
  const handleTrocaFormaPagamento = (novaForma: FormaPagamentoAluno) => {
    setFormaPagamento(novaForma)
    if (novaForma === 'a_vista') {
      if (meioPagamento === 'cartao' || meioPagamento === 'boleto') {
        setMeioPagamento('pix')
      }
      if (!dataVencimento) {
        setDataVencimento(new Date().toISOString().slice(0, 10))
      }
    } else {
      if (meioPagamento === 'debito' || meioPagamento === 'pix' || meioPagamento === 'dinheiro') {
        setMeioPagamento('cartao')
      }
      if (!dataPrimeiraParcela) {
        setDataPrimeiraParcela(new Date().toISOString().slice(0, 10))
      }
    }
  }

  // Prévia dinâmica das parcelas no formulário
  const previaParcelasCalculadas = useMemo(() => {
    if (formaPagamento !== 'parcelado') return []
    const valTotal = parseFloat(valor.replace(',', '.'))
    const n = parseInt(numeroParcelas, 10)
    if (isNaN(valTotal) || valTotal <= 0 || isNaN(n) || n < 1 || !dataPrimeiraParcela) {
      return []
    }
    const datas = calcularDatasParcelas(dataPrimeiraParcela, n)
    const valores = calcularValoresParcelas(valTotal, n)
    return datas.map((dt, idx) => ({
      numero: idx + 1,
      total: n,
      data: dt,
      valor: valores[idx],
    }))
  }, [formaPagamento, valor, numeroParcelas, dataPrimeiraParcela])

  // Indicadores de topo
  const metricas = useMemo(() => {
    const total = alunos.length
    const pendentes = alunos.filter((a) => a.status === 'pendente').length
    const matriculados = alunos.filter((a) => a.status === 'matriculado').length
    const comDocPendente = alunos.filter((a) => {
      const st = obterStatusDocumentosAluno(a)
      return st.temPendente
    }).length
    const valorTotalContratado = alunos.reduce((acc, a) => acc + Number(a.valor || 0), 0)
    return { total, pendentes, matriculados, comDocPendente, valorTotalContratado }
  }, [alunos])

  // Filtragem da tabela
  const alunosFiltrados = useMemo(() => {
    return alunos.filter((a) => {
      if (filtroTurma !== 'todas' && a.turma !== filtroTurma) {
        return false
      }
      if (filtroStatus !== 'todos' && a.status !== filtroStatus) {
        return false
      }
      if (filtroForma !== 'todos' && a.forma_pagamento !== filtroForma) {
        return false
      }
      if (somenteDocumentosPendentes) {
        const st = obterStatusDocumentosAluno(a)
        if (!st.temPendente) {
          return false
        }
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const turmaNome = (a.expand?.turma?.nome || '').toLowerCase()
        const turmaCurso = (a.expand?.turma?.curso || '').toLowerCase()
        const matchNome = (a.nome || '').toLowerCase().includes(termo)
        const matchCpf = (a.cpf || '').includes(termo)
        const matchEmail = (a.email || '').toLowerCase().includes(termo)
        const matchTelefone = (a.telefone || '').includes(termo)
        const matchTurma = turmaNome.includes(termo) || turmaCurso.includes(termo)
        if (!matchNome && !matchCpf && !matchEmail && !matchTelefone && !matchTurma) {
          return false
        }
      }
      return true
    })
  }, [alunos, filtroTurma, filtroStatus, filtroForma, somenteDocumentosPendentes, busca])

  // Verificar se o formulário do aluno foi alterado
  const isAlunoDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!alunoEmEdicao) {
      return Boolean(
        nome.trim() ||
        cpf.trim() ||
        email.trim() ||
        telefone.trim() ||
        endereco.trim() ||
        naturalidade.trim() ||
        profissao.trim() ||
        dataNascimento ||
        estadoCivil.trim() ||
        menorOuDependente ||
        temTaxaMatricula ||
        valor.trim() ||
        numeroInicialBoleto.trim(),
      )
    }
    return (
      nome.trim() !== (alunoEmEdicao.nome || '').trim() ||
      cpf.trim() !== (alunoEmEdicao.cpf || '').trim() ||
      email.trim() !== (alunoEmEdicao.email || '').trim() ||
      telefone.trim() !== (alunoEmEdicao.telefone || '').trim() ||
      endereco.trim() !== (alunoEmEdicao.endereco || '').trim() ||
      naturalidade.trim() !== (alunoEmEdicao.naturalidade || '').trim() ||
      profissao.trim() !== (alunoEmEdicao.profissao || '').trim() ||
      turmaId !== alunoEmEdicao.turma ||
      formaPagamento !== alunoEmEdicao.forma_pagamento ||
      meioPagamento !== alunoEmEdicao.meio_pagamento ||
      valor.trim() !== String(alunoEmEdicao.valor || '') ||
      menorOuDependente !== Boolean(alunoEmEdicao.menor_ou_dependente) ||
      temTaxaMatricula !==
        Boolean(alunoEmEdicao.valor_matricula && alunoEmEdicao.valor_matricula > 0)
    )
  }, [
    modalAberto,
    alunoEmEdicao,
    nome,
    cpf,
    email,
    telefone,
    endereco,
    naturalidade,
    profissao,
    turmaId,
    formaPagamento,
    meioPagamento,
    valor,
    menorOuDependente,
    temTaxaMatricula,
    dataNascimento,
    estadoCivil,
    numeroInicialBoleto,
  ])

  const tentarFecharModal = () => {
    if (isAlunoDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  // Adicionar ou remover curso adicional da lista de matrículas adicionais
  const handleToggleCursoAdicional = (itemCatalogo: CursoTreinamentoCatalogo) => {
    const today = new Date().toISOString().slice(0, 10)
    const jaSelecionado = cursosAdicionais.some((c) => c.cursoId === itemCatalogo.id)

    if (jaSelecionado) {
      setCursosAdicionais((prev) => prev.filter((c) => c.cursoId !== itemCatalogo.id))
      return
    }

    // Verificar se já existe matrícula deste aluno (ou na turma principal selecionada) para este curso
    const turmaPrincipalAtual = turmas.find((t) => t.id === turmaId)
    const norm = (s: string) =>
      s
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .trim()
    const cursoCatNorm = norm(itemCatalogo.nome)

    if (turmaPrincipalAtual) {
      const cursoPrincipalNorm = norm(turmaPrincipalAtual.curso || '')
      if (
        cursoPrincipalNorm === cursoCatNorm ||
        cursoPrincipalNorm.includes(cursoCatNorm) ||
        cursoCatNorm.includes(cursoPrincipalNorm)
      ) {
        toast({
          title: 'Curso já selecionado na turma principal',
          description: `O curso "${itemCatalogo.nome}" já corresponde à turma principal selecionada para este aluno.`,
          variant: 'destructive',
        })
        return
      }
    }

    // Verificar se pelo CPF ou nome o aluno já tem matrícula neste curso
    const cpfLimpo = cpf.replace(/\D/g, '')
    const matriculaExistente = alunos.find((a) => {
      const aCpfLimpo = (a.cpf || '').replace(/\D/g, '')
      const mesmoCpf = cpfLimpo && aCpfLimpo && cpfLimpo === aCpfLimpo
      const mesmoNome =
        nome.trim() && a.nome && a.nome.trim().toLowerCase() === nome.trim().toLowerCase()
      if (!mesmoCpf && !mesmoNome) return false

      const t = turmas.find((turma) => turma.id === a.turma)
      if (!t) return false
      const tNorm = norm(t.curso || '')
      return tNorm === cursoCatNorm || tNorm.includes(cursoCatNorm) || cursoCatNorm.includes(tNorm)
    })

    if (matriculaExistente) {
      toast({
        title: 'Matrícula existente',
        description: `O aluno ${nome || 'informado'} já possui uma matrícula registrada para "${itemCatalogo.nome}".`,
        variant: 'destructive',
      })
      return
    }

    const valorSugerido =
      itemCatalogo.valor_padrao !== undefined && itemCatalogo.valor_padrao > 0
        ? String(itemCatalogo.valor_padrao)
        : '0'

    const novoItem: CursoAdicionalSelecionado = {
      cursoId: itemCatalogo.id,
      nome: itemCatalogo.nome,
      tipo: itemCatalogo.tipo || 'Curso',
      valor: valorSugerido,
      formaPagamento: 'a_vista',
      meioPagamento: 'pix',
      numeroParcelas: '2',
      dataVencimento: today,
      dataPrimeiraParcela: today,
    }
    setCursosAdicionais((prev) => [...prev, novoItem])
  }

  const handleAtualizarCursoAdicional = (
    cursoId: string,
    campo: keyof CursoAdicionalSelecionado,
    valorCampo: unknown,
  ) => {
    setCursosAdicionais((prev) =>
      prev.map((item) => {
        if (item.cursoId !== cursoId) return item
        return {
          ...item,
          [campo]: valorCampo,
        }
      }),
    )
  }

  // Abrir modal novo aluno
  const handleNovo = () => {
    const today = new Date().toISOString().slice(0, 10)
    setAlunoEmEdicao(null)
    setNome('')
    setCpf('')
    setEmail('')
    setTelefone('')
    setEndereco('')
    setNaturalidade('')
    setProfissao('')
    setDataNascimento('')
    setEstadoCivil('')
    setMenorOuDependente(false)
    setNomeResponsavel('')
    setCpfResponsavel('')
    setRgResponsavel('')
    setOrgaoExpedidorResponsavel('')
    setUfOrgaoResponsavel('')
    setTelefoneResponsavel('')
    setWhatsappResponsavel('')
    setEmailResponsavel('')
    setEnderecoResponsavel('')
    setTemTaxaMatricula(false)
    setValorMatricula('')
    setMeioPagamentoMatricula('pix')
    setDataPagamentoMatricula(today)
    setMatriculaPaga(true)
    setNumeroInicialBoleto('')
    setDataIngresso('')
    setTurmaId(turmas.length > 0 ? turmas[0].id : '')
    setFormaPagamento('a_vista')
    setMeioPagamento('pix')
    setValor('')
    setDataVencimento(today)
    setNumeroParcelas('2')
    setDataPrimeiraParcela(today)
    setCursosAdicionais([])
    setModalAberto(true)
  }

  // Abrir modal edição aluno
  const handleEditar = (a: Aluno) => {
    const today = new Date().toISOString().slice(0, 10)
    setAlunoEmEdicao(a)
    setNome(a.nome)
    setCpf(a.cpf || '')
    setEmail(a.email || '')
    setTelefone(a.telefone || '')
    setEndereco(a.endereco || '')
    setNaturalidade(a.naturalidade || '')
    setProfissao(a.profissao || '')
    setDataNascimento(a.data_nascimento ? a.data_nascimento.slice(0, 10) : '')
    setEstadoCivil(a.estado_civil || '')
    setMenorOuDependente(Boolean(a.menor_ou_dependente))
    setNomeResponsavel(a.nome_responsavel || '')
    setCpfResponsavel(a.cpf_responsavel || '')
    setRgResponsavel(a.rg_responsavel || '')
    setOrgaoExpedidorResponsavel(a.orgao_expedidor_responsavel || '')
    setUfOrgaoResponsavel(a.uf_orgao_responsavel || '')
    setTelefoneResponsavel(a.telefone_responsavel || '')
    setWhatsappResponsavel(a.whatsapp_responsavel || '')
    setEmailResponsavel(a.email_responsavel || '')
    setEnderecoResponsavel(a.endereco_responsavel || '')

    const temMatr = Boolean(a.valor_matricula && a.valor_matricula > 0)
    setTemTaxaMatricula(temMatr)
    setValorMatricula(a.valor_matricula ? String(a.valor_matricula) : '')
    setMeioPagamentoMatricula(a.meio_pagamento_matricula || 'pix')
    setDataPagamentoMatricula(
      a.data_pagamento_matricula ? a.data_pagamento_matricula.slice(0, 10) : today,
    )
    setMatriculaPaga(a.matricula_paga !== false)
    setNumeroInicialBoleto(a.numero_inicial_boleto || '')

    setDataIngresso(a.data_ingresso ? a.data_ingresso.slice(0, 10) : '')
    setTurmaId(a.turma)
    setFormaPagamento(a.forma_pagamento)
    setMeioPagamento(a.meio_pagamento)
    setValor(String(a.valor))
    setDataVencimento(a.data_vencimento ? a.data_vencimento.slice(0, 10) : today)
    setNumeroParcelas(a.numero_parcelas ? String(a.numero_parcelas) : '2')
    setDataPrimeiraParcela(a.data_primeira_parcela ? a.data_primeira_parcela.slice(0, 10) : today)
    setCursosAdicionais([])
    setModalAberto(true)
  }

  // Salvar Aluno (Novo ou Edição)
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validação estrita dos campos obrigatórios da Ficha Cadastral:
    // Obrigatórios: nome completo, CPF, endereço e contato (telefone).
    // Opcionais: e-mail, naturalidade, profissão, data de nascimento e estado civil.
    if (!nome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome completo do aluno.',
        variant: 'destructive',
      })
      return
    }

    if (!cpf.trim()) {
      toast({
        title: 'CPF obrigatório',
        description: 'O CPF do aluno é obrigatório para concluir o cadastro.',
        variant: 'destructive',
      })
      return
    }

    if (!endereco.trim()) {
      toast({
        title: 'Endereço obrigatório',
        description: 'O endereço do aluno é obrigatório para concluir o cadastro.',
        variant: 'destructive',
      })
      return
    }

    if (!telefone.trim()) {
      toast({
        title: 'Contato obrigatório',
        description: 'Informe o contato (telefone/WhatsApp) do aluno.',
        variant: 'destructive',
      })
      return
    }

    if (!turmaId) {
      toast({
        title: 'Turma obrigatória',
        description: 'Selecione uma turma para vincular o aluno.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(valor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor numérico válido e maior que zero.',
        variant: 'destructive',
      })
      return
    }

    if (formaPagamento === 'a_vista' && !dataVencimento) {
      toast({
        title: 'Data de vencimento obrigatória',
        description: 'Para pagamento à vista, informe a data de vencimento.',
        variant: 'destructive',
      })
      return
    }

    if (formaPagamento === 'parcelado') {
      const numP = parseInt(numeroParcelas, 10)
      if (isNaN(numP) || numP < 1) {
        toast({
          title: 'Número de parcelas inválido',
          description: 'Informe um número de parcelas válido (mínimo 1).',
          variant: 'destructive',
        })
        return
      }
      if (!dataPrimeiraParcela) {
        toast({
          title: 'Data da primeira parcela obrigatória',
          description: 'Para pagamento parcelado, informe a data da primeira parcela.',
          variant: 'destructive',
        })
        return
      }
    }

    // Validar dados dos cursos adicionais (se houver)
    if (!alunoEmEdicao && cursosAdicionais.length > 0) {
      for (const cad of cursosAdicionais) {
        const vNum = parseFloat(cad.valor.replace(',', '.'))
        if (isNaN(vNum) || vNum < 0) {
          toast({
            title: `Valor inválido em ${cad.nome}`,
            description: 'Informe um valor numérico válido para o curso adicional.',
            variant: 'destructive',
          })
          return
        }
        if (cad.formaPagamento === 'parcelado') {
          const numP = parseInt(cad.numeroParcelas, 10)
          if (isNaN(numP) || numP < 1) {
            toast({
              title: `Parcelas inválidas em ${cad.nome}`,
              description: 'Informe o número de parcelas para o curso adicional.',
              variant: 'destructive',
            })
            return
          }
          if (!cad.dataPrimeiraParcela) {
            toast({
              title: `Data da primeira parcela obrigatória em ${cad.nome}`,
              description: 'Informe a data da primeira parcela do curso adicional.',
              variant: 'destructive',
            })
            return
          }
        } else if (cad.formaPagamento === 'a_vista' && !cad.dataVencimento) {
          toast({
            title: `Data de vencimento obrigatória em ${cad.nome}`,
            description: 'Informe a data de vencimento à vista do curso adicional.',
            variant: 'destructive',
          })
          return
        }
      }
    }

    // Responsável legal/financeiro como contratante: quando a matrícula é de
    // menor/dependente, os dados do responsável são obrigatórios para
    // identificar o contratante nos documentos.
    if (menorOuDependente) {
      if (!nomeResponsavel.trim()) {
        toast({
          title: 'Nome do responsável obrigatório',
          description:
            'Aluno menor de idade ou dependente: informe o nome completo do responsável financeiro (contratante).',
          variant: 'destructive',
        })
        return
      }
      if (!cpfResponsavel.trim()) {
        toast({
          title: 'CPF do responsável obrigatório',
          description:
            'Aluno menor de idade ou dependente: informe o CPF do responsável financeiro (contratante).',
          variant: 'destructive',
        })
        return
      }
      if (!enderecoResponsavel.trim()) {
        toast({
          title: 'Endereço do responsável obrigatório',
          description:
            'Aluno menor de idade ou dependente: informe o endereço completo do responsável financeiro (contratante).',
          variant: 'destructive',
        })
        return
      }
      if (!telefoneResponsavel.trim() && !whatsappResponsavel.trim()) {
        toast({
          title: 'Contato do responsável obrigatório',
          description:
            'Informe ao menos um telefone ou WhatsApp do responsável financeiro (contratante).',
          variant: 'destructive',
        })
        return
      }
    }

    setSalvando(true)
    try {
      const valMatriculaNum = temTaxaMatricula ? parseFloat(valorMatricula.replace(',', '.')) : 0

      const payloadBase: Omit<
        AlunoInput,
        | 'turma'
        | 'forma_pagamento'
        | 'meio_pagamento'
        | 'valor'
        | 'numero_parcelas'
        | 'data_vencimento'
        | 'data_primeira_parcela'
      > = {
        nome: nome.trim(),
        cpf: cpf.trim() || undefined,
        email: email.trim() || undefined,
        telefone: telefone.trim() || undefined,
        endereco: endereco.trim() || undefined,
        naturalidade: naturalidade.trim() || undefined,
        profissao: profissao.trim() || undefined,
        data_nascimento: dataNascimento ? `${dataNascimento} 12:00:00.000Z` : undefined,
        estado_civil: estadoCivil.trim() || undefined,
        menor_ou_dependente: menorOuDependente,
        nome_responsavel: menorOuDependente ? nomeResponsavel.trim() || undefined : undefined,
        cpf_responsavel: menorOuDependente ? cpfResponsavel.trim() || undefined : undefined,
        rg_responsavel: menorOuDependente ? rgResponsavel.trim() || undefined : undefined,
        orgao_expedidor_responsavel: menorOuDependente
          ? orgaoExpedidorResponsavel.trim() || undefined
          : undefined,
        uf_orgao_responsavel: menorOuDependente
          ? ufOrgaoResponsavel.trim() || undefined
          : undefined,
        telefone_responsavel: menorOuDependente
          ? telefoneResponsavel.trim() || undefined
          : undefined,
        whatsapp_responsavel: menorOuDependente
          ? whatsappResponsavel.trim() || undefined
          : undefined,
        email_responsavel: menorOuDependente ? emailResponsavel.trim() || undefined : undefined,
        endereco_responsavel: menorOuDependente
          ? enderecoResponsavel.trim() || undefined
          : undefined,
        valor_matricula:
          !isNaN(valMatriculaNum) && valMatriculaNum > 0 ? valMatriculaNum : undefined,
        meio_pagamento_matricula:
          temTaxaMatricula && valMatriculaNum > 0 ? meioPagamentoMatricula : undefined,
        data_pagamento_matricula:
          temTaxaMatricula && valMatriculaNum > 0 && dataPagamentoMatricula
            ? `${dataPagamentoMatricula} 12:00:00.000Z`
            : undefined,
        matricula_paga: temTaxaMatricula && valMatriculaNum > 0 ? matriculaPaga : undefined,
        numero_inicial_boleto:
          meioPagamento === 'boleto' && numeroInicialBoleto.trim()
            ? numeroInicialBoleto.trim()
            : undefined,
        data_ingresso: dataIngresso ? `${dataIngresso} 12:00:00.000Z` : undefined,
      }

      const payloadPrincipal: AlunoInput = {
        ...payloadBase,
        turma: turmaId,
        forma_pagamento: formaPagamento,
        meio_pagamento: meioPagamento,
        valor: valorNum,
        numero_parcelas: formaPagamento === 'parcelado' ? parseInt(numeroParcelas, 10) : 1,
        data_vencimento: formaPagamento === 'a_vista' ? dataVencimento : undefined,
        data_primeira_parcela: formaPagamento === 'parcelado' ? dataPrimeiraParcela : undefined,
      }

      if (alunoEmEdicao) {
        await alunosService.atualizar(alunoEmEdicao.id, payloadPrincipal)
        toast({
          title: 'Aluno atualizado',
          description: 'Os dados do aluno foram salvos com sucesso.',
        })
      } else {
        // 1. Criar a matrícula principal
        await alunosService.criar(payloadPrincipal)

        // 2. Criar cada matrícula adicional vinculada ao mesmo aluno (dados cadastrais idênticos, turma e financeiro próprios)
        let totalAdicionaisCriadas = 0
        if (cursosAdicionais.length > 0) {
          for (const cad of cursosAdicionais) {
            const valCadNum = parseFloat(cad.valor.replace(',', '.')) || 0
            const tipoTurmaParaCad = cad.tipo === 'Treinamento' ? 'treinamento' : 'curso'
            const turmaDoCurso = await alunosService.obterOuCriarTurmaParaCurso(
              cad.nome,
              tipoTurmaParaCad,
            )

            const payloadAdicional: AlunoInput = {
              ...payloadBase,
              // Taxa de matrícula cobra apenas no principal, nos adicionais não repete taxa se não for o caso
              valor_matricula: undefined,
              meio_pagamento_matricula: undefined,
              data_pagamento_matricula: undefined,
              matricula_paga: undefined,
              turma: turmaDoCurso.id,
              forma_pagamento: cad.formaPagamento,
              meio_pagamento: cad.meioPagamento,
              valor: valCadNum,
              numero_parcelas:
                cad.formaPagamento === 'parcelado' ? parseInt(cad.numeroParcelas, 10) : 1,
              data_vencimento: cad.formaPagamento === 'a_vista' ? cad.dataVencimento : undefined,
              data_primeira_parcela:
                cad.formaPagamento === 'parcelado' ? cad.dataPrimeiraParcela : undefined,
            }

            await alunosService.criar(payloadAdicional)
            totalAdicionaisCriadas++
          }
        }

        if (totalAdicionaisCriadas > 0) {
          toast({
            title: 'Matrículas cadastradas com sucesso!',
            description: `1 matrícula principal + ${totalAdicionaisCriadas} matrícula(s) adicional(is) criadas para ${nome.trim()}. Cada curso possui suas próprias parcelas e turmas.`,
          })
        } else {
          toast({
            title: 'Aluno cadastrado como pendente',
            description:
              'Matrícula salva como pendente. Clique em "Confirmar Matrícula" para gerar as contas.',
          })
        }
      }

      setCursosAdicionais([])
      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Falha ao salvar aluno.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Confirmar Matrícula do Aluno
  const handleConfirmarMatricula = async () => {
    if (!alunoParaConfirmar) return

    setConfirmando(true)
    try {
      const res = await alunosService.confirmarMatricula(alunoParaConfirmar.id)

      if (alunoParaConfirmar.forma_pagamento === 'a_vista') {
        toast({
          title: 'Matrícula confirmada com sucesso!',
          description: `Gerada 1 conta a receber quitada e registrada a entrada de ${formatarMoeda(alunoParaConfirmar.valor)} no caixa.`,
        })
      } else {
        toast({
          title: 'Matrícula confirmada com sucesso!',
          description: `Geradas ${res.contasReceberCriadas} contas a receber parceladas com vencimentos mensais.`,
        })
      }

      setAlunoParaConfirmar(null)
      await carregarDados()

      // Abre automaticamente o modal de documentos com os 3 arquivos preenchidos prontos para assinatura
      setAlunoDocumentos(res.aluno)
      setModalDocumentosAberto(true)
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao confirmar matrícula',
        description: error?.message || 'Falha ao confirmar matrícula.',
        variant: 'destructive',
      })
    } finally {
      setConfirmando(false)
    }
  }

  // Excluir Aluno
  const handleConfirmarExclusao = async () => {
    if (!alunoParaExcluir) return
    try {
      await alunosService.excluir(alunoParaExcluir.id)
      toast({
        title: 'Aluno excluído',
        description: 'O cadastro do aluno foi removido com sucesso.',
      })
      setAlunoParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao excluir aluno.',
        variant: 'destructive',
      })
    }
  }

  // Informações para o modal de confirmação de matrícula
  const dadosModalConfirmacao = useMemo(() => {
    if (!alunoParaConfirmar) return null
    const a = alunoParaConfirmar
    const tNome = a.expand?.turma?.nome || 'Turma'
    const tCurso = a.expand?.turma?.curso || 'Cursos e Treinamentos'
    const meioTexto = labelMeioPagamento(a.meio_pagamento)
    const valorMatriculaNum = Number(a.valor_matricula || 0)
    const taxaMatriculaInfo =
      valorMatriculaNum > 0
        ? {
            valor: valorMatriculaNum,
            meio: labelMeioPagamento(a.meio_pagamento_matricula || 'pix'),
            data: a.data_pagamento_matricula ? a.data_pagamento_matricula.slice(0, 10) : '',
            paga: a.matricula_paga !== false,
          }
        : null

    if (a.forma_pagamento === 'a_vista') {
      const dt = a.data_vencimento ? a.data_vencimento.slice(0, 10) : ''
      return {
        tipo: 'a_vista' as const,
        turmaNome: tNome,
        turmaCurso: tCurso,
        meioTexto,
        data: dt,
        valor: a.valor,
        descricao: `Curso à vista — ${a.nome} | Turma: ${tNome} | Curso: ${tCurso} | Meio: ${meioTexto}`,
        taxaMatriculaInfo,
      }
    } else {
      const n = a.numero_parcelas || 2
      const dtPrim = a.data_primeira_parcela ? a.data_primeira_parcela.slice(0, 10) : ''
      const datas = calcularDatasParcelas(dtPrim, n)
      const valores = calcularValoresParcelas(a.valor, n)
      const parcelas = datas.map((dt, idx) => ({
        numero: idx + 1,
        total: n,
        data: dt,
        valor: valores[idx],
        descricao: `Parcela ${idx + 1}/${n} — ${a.nome} | Turma: ${tNome} | Curso: ${tCurso} (Meio: ${meioTexto})`,
      }))
      return {
        tipo: 'parcelado' as const,
        turmaNome: tNome,
        turmaCurso: tCurso,
        meioTexto,
        numeroParcelas: n,
        total: a.valor,
        parcelas,
        taxaMatriculaInfo,
      }
    }
  }, [alunoParaConfirmar])

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-sky-400 animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">Carregando alunos e matrículas...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-[#00A3A1]/10 text-[#00A3A1] flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Cadastro de Alunos por Turma</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão de inscrições, cobranças à vista e parceladas com emissão automática em Contas a
            Receber
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            onClick={() => {
              setAlunoFiltroAssinaturas(null)
              setModalPainelAssinaturasAberto(true)
            }}
            className="text-xs sm:text-sm h-10 border-emerald-300 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100 hover:text-emerald-900 font-semibold shadow-xs"
          >
            <ShieldCheck className="h-4 w-4 mr-1.5 text-emerald-600" />
            Assinaturas de Documentos
          </Button>
          <Link to="/turmas">
            <Button
              variant="outline"
              className="text-xs sm:text-sm h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50 shadow-xs"
            >
              <GraduationCap className="h-4 w-4 mr-1.5 text-sky-400" />
              Gerenciar Turmas
            </Button>
          </Link>
          <Button
            onClick={() => setModalLoteAberto(true)}
            variant="outline"
            className="text-xs sm:text-sm h-10 border-[#00A3A1]/40 text-[#00A3A1] hover:bg-[#00A3A1]/10 hover:text-[#008f8d] font-semibold shadow-xs"
          >
            <Sparkles className="h-4 w-4 mr-1.5 text-[#00A3A1]" />
            Matrícula em Lote (IA)
          </Button>
          <Button
            onClick={handleNovo}
            className="bg-sky-500 hover:bg-sky-600 text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo Aluno
          </Button>
        </div>
      </div>

      {/* Mini Cards de Indicadores */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total de Alunos
            </span>
            <p className="text-2xl font-bold text-sky-400 mt-1">{metricas.total}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Inscritos no sistema</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-600 uppercase">
                Matrículas Confirmadas
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{metricas.matriculados}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Contas e caixa gerados</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-600 uppercase">
                Matrículas Pendentes
              </span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-2xl font-bold text-amber-600 mt-1">{metricas.pendentes}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Aguardando confirmação</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#00A3A1] uppercase">
                Total Contratado
              </span>
              <Coins className="h-4 w-4 text-[#00A3A1]" />
            </div>
            <p className="text-2xl font-bold text-[#00A3A1] mt-1">
              {formatarMoeda(metricas.valorTotalContratado)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">Volume financeiro de alunos</p>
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
                placeholder="Buscar por nome do aluno, CPF, email, telefone ou turma..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtros */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro por Turma */}
              <Select value={filtroTurma} onValueChange={setFiltroTurma}>
                <SelectTrigger className="w-[170px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Turma" />
                </SelectTrigger>
                <SelectContent className="bg-white max-h-56">
                  <SelectItem value="todas" className="text-xs">
                    Todas as Turmas
                  </SelectItem>
                  {turmas.map((t) => (
                    <SelectItem key={t.id} value={t.id} className="text-xs">
                      {t.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtro Status */}
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[140px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Status
                  </SelectItem>
                  <SelectItem value="pendente" className="text-xs">
                    Pendente
                  </SelectItem>
                  <SelectItem value="matriculado" className="text-xs">
                    Matriculado
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro Forma Pagamento */}
              <Select value={filtroForma} onValueChange={setFiltroForma}>
                <SelectTrigger className="w-[150px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Forma Pagamento" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todas Formas
                  </SelectItem>
                  <SelectItem value="a_vista" className="text-xs">
                    À Vista
                  </SelectItem>
                  <SelectItem value="parcelado" className="text-xs">
                    Parcelado
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Botão Atalho: Somente com documentos pendentes */}
              <Button
                type="button"
                variant={somenteDocumentosPendentes ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSomenteDocumentosPendentes((prev) => !prev)}
                className={`h-9 px-3 text-xs font-semibold gap-1.5 transition-all ${
                  somenteDocumentosPendentes
                    ? 'bg-[#D4AF37] hover:bg-[#b8952b] text-slate-950 shadow-xs'
                    : 'bg-white hover:bg-amber-500/10 text-slate-700 border-[#E5E9F0]'
                }`}
                title="Filtrar matrículas com ficha, contrato ou termo de boletos ainda pendentes de geração"
              >
                <FileText
                  className={`h-3.5 w-3.5 ${somenteDocumentosPendentes ? 'text-slate-950' : 'text-[#D4AF37]'}`}
                />
                <span>Somente docs pendentes</span>
                {metricas.comDocPendente > 0 && (
                  <Badge
                    variant="secondary"
                    className={`text-[10px] px-1.5 py-0 h-4 min-w-[16px] font-bold ${
                      somenteDocumentosPendentes
                        ? 'bg-slate-950/20 text-slate-950'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {metricas.comDocPendente}
                  </Badge>
                )}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* TABELA DE ALUNOS */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
              <tr>
                <th className="py-2.5 px-3 text-left min-w-[150px]">Aluno</th>
                <th className="py-2.5 px-3 text-left w-36">Contato & Documento</th>
                <th className="py-2.5 px-3 text-left min-w-[140px] max-w-[200px]">Turma & Curso</th>
                <th className="py-2.5 px-3 text-left w-36">Pagamento</th>
                <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor Total</th>
                <th className="py-2.5 px-3 text-center w-24">Situação</th>
                <th className="py-2.5 px-3 text-center w-48">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {alunosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400">
                    Nenhum aluno encontrado para os critérios selecionados. Clique em{' '}
                    <strong>Novo Aluno</strong> para cadastrar.
                  </td>
                </tr>
              ) : (
                alunosFiltrados.map((a) => {
                  const isMatriculado = a.status === 'matriculado'
                  const turmaObj = a.expand?.turma
                  const meioLabel = labelMeioPagamento(a.meio_pagamento)

                  return (
                    <tr key={a.id} className="hover:bg-slate-50/70 transition-colors">
                      {/* Nome do Aluno e Condição Contratante */}
                      <td className="py-2.5 px-3 break-words">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              setAlunoDetalhes(a)
                              setModalDetalhesAberto(true)
                            }}
                            className="font-semibold text-slate-900 hover:text-[#D4AF37] text-sm leading-snug text-left transition-colors cursor-pointer"
                            title="Ver detalhes da matrícula, contratante e histórico"
                          >
                            {a.nome}
                          </button>
                          {condicaoAtualMatricula(a) === 'menor_dependente' ? (
                            <Badge
                              className="bg-amber-500/15 text-amber-700 border border-amber-400/60 text-[10px] font-semibold py-0.5 px-2 cursor-pointer hover:bg-amber-500/25 transition-colors inline-flex items-center gap-1"
                              onClick={() => {
                                setAlunoDetalhes(a)
                                setModalDetalhesAberto(true)
                              }}
                              title={`Condição: Menor / Dependente. Contratante: ${a.nome_responsavel || 'Responsável'}. Clique para gerenciar.`}
                            >
                              <ShieldCheck className="h-3 w-3 text-amber-600" />
                              <span>Resp.: {a.nome_responsavel || 'Dependente'}</span>
                            </Badge>
                          ) : (
                            <Badge
                              className="bg-emerald-500/10 text-emerald-700 border border-emerald-300 text-[10px] font-semibold py-0.5 px-2 cursor-pointer hover:bg-emerald-500/20 transition-colors inline-flex items-center gap-1"
                              onClick={() => {
                                setAlunoDetalhes(a)
                                setModalDetalhesAberto(true)
                              }}
                              title="Condição: Maior / Independente. O próprio aluno é o contratante financeiro. Clique para gerenciar."
                            >
                              <UserCheck className="h-3 w-3 text-emerald-600" />
                              <span>Próprio aluno</span>
                            </Badge>
                          )}
                        </div>
                        {a.endereco && (
                          <div
                            className="text-[11px] text-slate-400 break-words block"
                            title={a.endereco}
                          >
                            {a.endereco}
                          </div>
                        )}
                      </td>

                      {/* Contato & CPF */}
                      <td className="py-2.5 px-3 text-slate-600">
                        {a.cpf && (
                          <div className="font-mono text-[11px] font-medium text-slate-700">
                            CPF: {a.cpf}
                          </div>
                        )}
                        {a.telefone && <div className="text-[11px]">{a.telefone}</div>}
                        {a.email && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[140px]">
                            {a.email}
                          </div>
                        )}
                        {!a.cpf && !a.telefone && !a.email && (
                          <span className="text-slate-400 italic text-[11px]">Sem contato</span>
                        )}
                      </td>

                      {/* Turma & Curso */}
                      <td className="py-2.5 px-3 break-words">
                        {turmaObj ? (
                          <div>
                            <div className="font-semibold text-slate-800 leading-snug">
                              {turmaObj.nome}
                            </div>
                            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#EA580C] bg-[#EA580C]/10 px-1.5 py-0.5 rounded mt-0.5">
                              🎓 {turmaObj.curso}
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic">Turma não localizada</span>
                        )}
                      </td>

                      {/* Pagamento */}
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-0.5 items-start">
                          <div className="flex items-center gap-1 flex-wrap">
                            {a.forma_pagamento === 'a_vista' ? (
                              <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold py-0">
                                À Vista
                              </Badge>
                            ) : (
                              <Badge className="bg-sky-400/10 text-sky-300 border border-sky-400/30 text-[10px] font-semibold py-0">
                                Parc. ({a.numero_parcelas || 1}x)
                              </Badge>
                            )}
                            <Badge
                              variant="outline"
                              className="text-[10px] font-normal border-slate-200 text-slate-600 py-0"
                            >
                              {meioLabel}
                            </Badge>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {a.forma_pagamento === 'a_vista' ? (
                              <span>Venc.: {formatarData(a.data_vencimento || '')}</span>
                            ) : (
                              <span>1ª Parc.: {formatarData(a.data_primeira_parcela || '')}</span>
                            )}
                          </div>
                        </div>
                      </td>

                      {/* Valor Total */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900 text-xs sm:text-sm">
                          {formatarMoeda(a.valor)}
                        </div>
                        {a.forma_pagamento === 'parcelado' &&
                          a.numero_parcelas &&
                          a.numero_parcelas > 1 && (
                            <div className="text-[10px] text-slate-400">
                              {a.numero_parcelas}x de ~{formatarMoeda(a.valor / a.numero_parcelas)}
                            </div>
                          )}
                      </td>

                      {/* Situação */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        {isMatriculado ? (
                          <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px] font-semibold gap-1 py-0 px-2">
                            <CheckCircle2 className="h-3 w-3" />
                            Matriculado
                          </Badge>
                        ) : (
                          <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px] font-semibold gap-1 py-0 px-2">
                            <Clock className="h-3 w-3" />
                            Pendente
                          </Badge>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {/* Botão Confirmar Matrícula (apenas se pendente) */}
                          {!isMatriculado ? (
                            <Button
                              size="sm"
                              onClick={() => setAlunoParaConfirmar(a)}
                              className="h-7 px-2 text-[11px] font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs gap-1 shrink-0"
                              title="Confirmar matrícula e gerar lançamentos financeiros"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Confirmar</span>
                            </Button>
                          ) : (
                            <div className="flex items-center gap-1">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setAlunoDocumentos(a)
                                  setModalDocumentosAberto(true)
                                }}
                                className="h-7 px-2 text-[11px] text-sky-300 border-sky-400/40 hover:bg-sky-400/10 font-semibold shadow-2xs gap-1 shrink-0"
                                title="Visualizar e baixar Ficha Cadastral, Contrato e Termo em PDF"
                              >
                                <FileText className="h-3.5 w-3.5 text-sky-400" />
                                Docs
                                {a.documentos_gerados && (
                                  <span
                                    className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse ml-0.5"
                                    title="Documentos prontos para assinatura"
                                  />
                                )}
                              </Button>
                              <Link
                                to="/contas-receber"
                                title="Ver contas a receber desta matrícula"
                              >
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 px-1.5 text-[11px] text-slate-600 hover:text-sky-400 shrink-0"
                                >
                                  <Receipt className="h-3.5 w-3.5" />
                                </Button>
                              </Link>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => {
                                  setAlunoFiltroAssinaturas(a)
                                  setModalPainelAssinaturasAberto(true)
                                }}
                                className="h-7 px-1.5 text-[11px] text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 shrink-0"
                                title="Ver histórico de assinaturas deste aluno"
                              >
                                <PenTool className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}

                          {/* Se pendente, também permite ver/gerar documentos prévios */}
                          {!isMatriculado && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setAlunoDocumentos(a)
                                setModalDocumentosAberto(true)
                              }}
                              className="h-7 w-7 text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 rounded shrink-0"
                              title="Pré-visualizar documentos (Ficha e Contrato)"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </Button>
                          )}

                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setAlunoDetalhes(a)
                              setModalDetalhesAberto(true)
                            }}
                            className="h-7 px-2 text-[11px] font-semibold text-[#D4AF37] border-[#D4AF37]/40 bg-[#D4AF37]/5 hover:bg-[#D4AF37]/15 rounded shrink-0 gap-1"
                            title="Ver detalhes da matrícula, contratante atual, beneficiário e histórico"
                          >
                            <Info className="h-3.5 w-3.5" />
                            <span>Detalhes</span>
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(a)}
                            className="h-7 w-7 text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 rounded shrink-0"
                            title="Editar cadastro do aluno"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setAlunoParaExcluir(a)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir cadastro do aluno"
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

      {/* Diálogo de confirmação de descarte de aluno */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      {/* MODAL: CRIAR / EDITAR ALUNO */}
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
          preventClose={isAlunoDirty}
          onCloseAttempt={tentarFecharModal}
          className="sm:max-w-2xl bg-[#151821] border-[#222736] text-slate-100 max-h-[92vh] overflow-y-auto shadow-2xl"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-100">
                {alunoEmEdicao ? 'Editar Cadastro do Aluno' : 'Cadastrar Novo Aluno'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Preencha os dados cadastrais do aluno, selecione a turma e configure as condições de
                pagamento.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Seção 1: Dados Pessoais do Aluno */}
              <div className="space-y-3">
                <div className="flex items-center justify-between border-b border-[#222736] pb-1">
                  <p className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                    1. Ficha Cadastral do Aluno
                  </p>
                  <span className="text-[10px] text-slate-400">
                    * Campos obrigatórios: Nome, CPF, Endereço e Contato
                  </span>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="nome" className="text-xs font-semibold text-slate-300">
                    Nome Completo *
                  </Label>
                  <Input
                    id="nome"
                    placeholder="Ex.: Lucas Fernandes da Silva"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    required
                  />
                </div>

                {/* Linha dos campos obrigatórios e principais */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="cpf" className="text-xs font-semibold text-slate-300">
                      CPF *
                    </Label>
                    <Input
                      id="cpf"
                      placeholder="000.000.000-00"
                      value={cpf}
                      onChange={(e) => setCpf(formatarCpfInput(e.target.value))}
                      className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="telefone" className="text-xs font-semibold text-slate-300">
                      Contato (Telefone / WhatsApp) *
                    </Label>
                    <Input
                      id="telefone"
                      placeholder="(67) 99000-0000"
                      value={telefone}
                      onChange={(e) => setTelefone(formatarTelefoneInput(e.target.value))}
                      className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="email" className="text-xs font-semibold text-slate-300">
                      E-mail (opcional)
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      placeholder="aluno@email.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="endereco" className="text-xs font-semibold text-slate-300">
                    Endereço Completo *
                  </Label>
                  <Input
                    id="endereco"
                    placeholder="Logradouro, número, complemento, bairro, cidade - UF, CEP"
                    value={endereco}
                    onChange={(e) => setEndereco(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                    required
                  />
                </div>

                {/* Campos adicionais da Ficha Cadastral (opcionais no cadastro, podem ser preenchidos depois) */}
                <div className="p-3 rounded-lg bg-[#0B0C11] border border-[#222736] space-y-3">
                  <p className="text-[11px] font-semibold text-slate-300">
                    Dados Complementares da Ficha (preenchimento opcional no cadastro):
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="naturalidade" className="text-xs font-medium text-slate-400">
                        Naturalidade
                      </Label>
                      <Input
                        id="naturalidade"
                        placeholder="Ex.: Sidrolândia - MS"
                        value={naturalidade}
                        onChange={(e) => setNaturalidade(e.target.value)}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="profissao" className="text-xs font-medium text-slate-400">
                        Profissão
                      </Label>
                      <Input
                        id="profissao"
                        placeholder="Ex.: Estudante / Assistente"
                        value={profissao}
                        onChange={(e) => setProfissao(e.target.value)}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="data-nasc" className="text-xs font-medium text-slate-400">
                        Data de Nascimento
                      </Label>
                      <Input
                        id="data-nasc"
                        type="date"
                        value={dataNascimento}
                        onChange={(e) => setDataNascimento(e.target.value)}
                        className="bg-[#151821] border-[#222736] text-slate-100"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="estado-civil" className="text-xs font-medium text-slate-400">
                        Estado Civil
                      </Label>
                      <Input
                        id="estado-civil"
                        placeholder="Solteiro(a), Casado(a)..."
                        value={estadoCivil}
                        onChange={(e) => setEstadoCivil(e.target.value)}
                        className="bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                      />
                    </div>
                  </div>
                </div>

                {/* TOGGLE / CONDICIONAL: Aluno Menor de Idade ou Dependente Financeiro */}
                <div className="p-3 rounded-lg border border-indigo-500/20 bg-indigo-500/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label
                        htmlFor="toggle-menor"
                        className="text-xs font-bold text-slate-200 cursor-pointer"
                      >
                        Aluno menor de idade ou dependente financeiro?
                      </Label>
                      <p className="text-[10px] text-slate-400">
                        Quando desmarcado (aluno maior e independente), os dados do aluno valem como
                        os do responsável.
                      </p>
                    </div>
                    <input
                      id="toggle-menor"
                      type="checkbox"
                      checked={menorOuDependente}
                      onChange={(e) => setMenorOuDependente(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-600 bg-[#0B0C11] text-sky-500 focus:ring-sky-500"
                    />
                  </div>

                  {menorOuDependente && (
                    <div className="pt-2 border-t border-indigo-500/20 space-y-3 animate-fade-in">
                      <p className="text-[11px] font-semibold text-indigo-300">
                        Dados Pessoais do Responsável Legal / Financeiro (CONTRATANTE) —
                        obrigatórios:
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="space-y-1.5 sm:col-span-1">
                          <Label
                            htmlFor="nome-resp"
                            className="text-xs font-semibold text-slate-300"
                          >
                            Nome Completo do Responsável *
                          </Label>
                          <Input
                            id="nome-resp"
                            placeholder="Nome completo do responsável"
                            value={nomeResponsavel}
                            onChange={(e) => setNomeResponsavel(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="cpf-resp"
                            className="text-xs font-semibold text-slate-300"
                          >
                            CPF do Responsável *
                          </Label>
                          <Input
                            id="cpf-resp"
                            placeholder="000.000.000-00"
                            value={cpfResponsavel}
                            onChange={(e) => setCpfResponsavel(formatarCpfInput(e.target.value))}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="rg-resp" className="text-xs font-medium text-slate-300">
                            RG do Responsável
                          </Label>
                          <Input
                            id="rg-resp"
                            placeholder="Número do RG"
                            value={rgResponsavel}
                            onChange={(e) => setRgResponsavel(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="orgao-resp"
                            className="text-xs font-medium text-slate-300"
                          >
                            Órgão Expedidor
                          </Label>
                          <Input
                            id="orgao-resp"
                            placeholder="Ex.: SSP"
                            value={orgaoExpedidorResponsavel}
                            onChange={(e) => setOrgaoExpedidorResponsavel(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="uf-orgao-resp"
                            className="text-xs font-medium text-slate-300"
                          >
                            UF do Órgão
                          </Label>
                          <Input
                            id="uf-orgao-resp"
                            placeholder="Ex.: MS"
                            maxLength={2}
                            value={ufOrgaoResponsavel}
                            onChange={(e) =>
                              setUfOrgaoResponsavel(e.target.value.toUpperCase().slice(0, 2))
                            }
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="tel-resp"
                            className="text-xs font-semibold text-slate-300"
                          >
                            Telefone do Responsável *
                          </Label>
                          <Input
                            id="tel-resp"
                            placeholder="(67) 99000-0000"
                            value={telefoneResponsavel}
                            onChange={(e) =>
                              setTelefoneResponsavel(formatarTelefoneInput(e.target.value))
                            }
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="zap-resp" className="text-xs font-medium text-slate-300">
                            WhatsApp do Responsável
                          </Label>
                          <Input
                            id="zap-resp"
                            placeholder="(67) 99000-0000"
                            value={whatsappResponsavel}
                            onChange={(e) =>
                              setWhatsappResponsavel(formatarTelefoneInput(e.target.value))
                            }
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="email-resp"
                            className="text-xs font-medium text-slate-300"
                          >
                            E-mail do Responsável
                          </Label>
                          <Input
                            id="email-resp"
                            type="email"
                            placeholder="responsavel@email.com"
                            value={emailResponsavel}
                            onChange={(e) => setEmailResponsavel(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                        <div className="space-y-1.5 sm:col-span-3">
                          <Label
                            htmlFor="endereco-resp"
                            className="text-xs font-semibold text-slate-300"
                          >
                            Endereço Completo do Responsável *
                          </Label>
                          <Input
                            id="endereco-resp"
                            placeholder="Logradouro, número, complemento, bairro, cidade - UF, CEP"
                            value={enderecoResponsavel}
                            onChange={(e) => setEnderecoResponsavel(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                            required
                          />
                        </div>
                      </div>
                      <p className="text-[10px] text-indigo-300/80">
                        Com responsável cadastrado, ele é o CONTRATANTE nos documentos: os dados do
                        aluno permanecem separados, como beneficiário da matrícula.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Seção 2: Vínculo à Turma */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b border-[#222736] pb-1">
                  <p className="font-semibold text-slate-300 uppercase tracking-wider text-[11px]">
                    2. Turma e Curso / Treinamento
                  </p>
                  <Link
                    to="/turmas"
                    target="_blank"
                    className="text-[11px] text-sky-400 hover:underline font-medium"
                  >
                    + Criar nova turma
                  </Link>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="turma" className="text-xs font-semibold text-slate-300">
                      Vincular à Turma Principal *
                    </Label>
                    <Select
                      value={turmaId}
                      onValueChange={(novaTurmaId) => {
                        setTurmaId(novaTurmaId)
                        // Preenche automaticamente o valor padrão se o curso tiver no catálogo
                        const tSel = turmas.find((t) => t.id === novaTurmaId)
                        if (tSel && !valor.trim()) {
                          const tNomeNorm = (tSel.curso || '').toLowerCase().trim()
                          const cCat = catalogoCursos.find(
                            (c) =>
                              c.nome.toLowerCase().trim() === tNomeNorm ||
                              c.nome.toLowerCase().includes(tNomeNorm) ||
                              tNomeNorm.includes(c.nome.toLowerCase()),
                          )
                          if (cCat && cCat.valor_padrao) {
                            setValor(String(cCat.valor_padrao))
                          }
                        }
                      }}
                    >
                      <SelectTrigger
                        id="turma"
                        className="bg-[#0B0C11] border-[#222736] text-slate-100"
                      >
                        <SelectValue placeholder="Selecione a turma correspondente" />
                      </SelectTrigger>
                      <SelectContent className="bg-[#151821] border-[#222736] text-slate-100 max-h-56">
                        {turmas.map((t) => (
                          <SelectItem key={t.id} value={t.id} className="text-xs text-slate-200">
                            {t.nome} &bull; {t.tipo === 'treinamento' ? 'Treinamento' : 'Curso'}:{' '}
                            {t.curso}
                            {t.ativa === false ? ' (Inativa)' : ''}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="data-ingresso" className="text-xs font-semibold text-slate-300">
                      Data de Ingresso no Curso
                    </Label>
                    <Input
                      id="data-ingresso"
                      type="date"
                      value={dataIngresso}
                      onChange={(e) => setDataIngresso(e.target.value)}
                      className="bg-[#0B0C11] border-[#222736] text-slate-100"
                    />
                  </div>
                </div>
              </div>

              {/* Seção 3: Pagamento da Matrícula (Separado do Parcelamento do Curso) */}
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between border-b pb-1">
                  <p className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
                    3. Pagamento da Matrícula (Taxa de Adesão)
                  </p>
                  <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={temTaxaMatricula}
                      onChange={(e) => setTemTaxaMatricula(e.target.checked)}
                      className="h-3.5 w-3.5 rounded border-slate-300 text-sky-500"
                    />
                    Cobrar taxa de matrícula separada
                  </label>
                </div>

                {temTaxaMatricula && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-3 animate-fade-in">
                    <div className="flex items-center gap-1.5 text-amber-300 font-semibold text-xs">
                      <Banknote className="h-4 w-4 text-amber-400" />
                      Lançamento Específico da Matrícula (gera conta a receber própria)
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="val-matricula"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Valor da Matrícula (R$) *
                        </Label>
                        <Input
                          id="val-matricula"
                          type="number"
                          step="0.01"
                          placeholder="Ex.: 150,00"
                          value={valorMatricula}
                          onChange={(e) => setValorMatricula(e.target.value)}
                          className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          required={temTaxaMatricula}
                        />
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="meio-matricula"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Forma de Pagto da Matrícula *
                        </Label>
                        <Select
                          value={meioPagamentoMatricula}
                          onValueChange={(val: MeioPagamentoAluno) =>
                            setMeioPagamentoMatricula(val)
                          }
                        >
                          <SelectTrigger
                            id="meio-matricula"
                            className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          >
                            <SelectValue placeholder="Selecione" />
                          </SelectTrigger>
                          <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                            <SelectItem value="pix" className="text-xs text-slate-200">
                              PIX
                            </SelectItem>
                            <SelectItem value="dinheiro" className="text-xs text-slate-200">
                              Dinheiro (Espécie)
                            </SelectItem>
                            <SelectItem value="debito" className="text-xs text-slate-200">
                              Cartão de Débito
                            </SelectItem>
                            <SelectItem value="cartao" className="text-xs text-slate-200">
                              Cartão de Crédito
                            </SelectItem>
                            <SelectItem value="boleto" className="text-xs text-slate-200">
                              Boleto Bancário
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-1.5">
                        <Label
                          htmlFor="data-matricula"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Data do Pagamento *
                        </Label>
                        <Input
                          id="data-matricula"
                          type="date"
                          value={dataPagamentoMatricula}
                          onChange={(e) => setDataPagamentoMatricula(e.target.value)}
                          className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          required={temTaxaMatricula}
                        />
                      </div>

                      <div className="space-y-1.5 flex flex-col justify-end pb-1">
                        <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-amber-300">
                          <input
                            type="checkbox"
                            checked={matriculaPaga}
                            onChange={(e) => setMatriculaPaga(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-600 bg-[#0B0C11] text-emerald-500 focus:ring-emerald-500"
                          />
                          Já recebida no ato
                        </label>
                        <span className="text-[10px] text-slate-400">
                          {matriculaPaga ? 'Dá entrada imediata no caixa' : 'Fica como pendente'}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Bloco Solicitado: Matricular também em outros cursos/treinamentos (Catálogo) */}
              {!alunoEmEdicao && (
                <div className="space-y-3 pt-2 border-t border-[#222736]">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-[#EA580C] uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                        <BookMarked className="h-4 w-4 text-[#EA580C]" />
                        Matricular também em outros cursos/treinamentos
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Selecione outros cursos do catálogo para gerar matrículas e contas a receber
                        independentes para o mesmo aluno.
                      </p>
                    </div>
                    {cursosAdicionais.length > 0 && (
                      <Badge className="bg-orange-500/20 text-[#EA580C] border-orange-500/40 text-[11px] font-bold">
                        {cursosAdicionais.length} selecionado(s)
                      </Badge>
                    )}
                  </div>

                  {catalogoCursos.length === 0 ? (
                    <div className="p-3 bg-[#0B0C11] rounded-lg border border-[#222736] text-[11px] text-slate-400 text-center">
                      Nenhum outro curso ou treinamento ativo no catálogo no momento.
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {catalogoCursos.map((item) => {
                          const selecionado = cursosAdicionais.some((c) => c.cursoId === item.id)
                          return (
                            <div
                              key={item.id}
                              onClick={() => handleToggleCursoAdicional(item)}
                              className={`p-2.5 rounded-lg border text-xs cursor-pointer transition-all flex items-start gap-2.5 ${
                                selecionado
                                  ? 'border-[#EA580C] bg-[#EA580C]/15 shadow-2xs ring-1 ring-[#EA580C]'
                                  : 'border-[#222736] bg-[#0B0C11] hover:bg-[#1a1f2e] text-slate-300'
                              }`}
                            >
                              <div
                                className={`h-4 w-4 mt-0.5 rounded flex items-center justify-center shrink-0 border ${
                                  selecionado
                                    ? 'bg-[#EA580C] border-[#EA580C] text-white'
                                    : 'border-slate-600 bg-[#151821]'
                                }`}
                              >
                                {selecionado && <Check className="h-3 w-3 stroke-[3]" />}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="font-semibold text-slate-200 truncate">
                                    {item.nome}
                                  </span>
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] py-0 px-1 shrink-0 ${
                                      item.tipo === 'Treinamento'
                                        ? 'border-purple-400/40 text-purple-300 bg-purple-500/10'
                                        : 'border-sky-400/30 text-sky-300 bg-sky-400/10'
                                    }`}
                                  >
                                    {item.tipo}
                                  </Badge>
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  Valor sugerido:{' '}
                                  <strong className="text-slate-200">
                                    {formatarMoeda(item.valor_padrao || 0)}
                                  </strong>
                                </div>
                              </div>
                            </div>
                          )
                        })}
                      </div>

                      {/* Configuração financeira individual para cada curso adicional selecionado */}
                      {cursosAdicionais.length > 0 && (
                        <div className="space-y-3 mt-3 pt-2">
                          <p className="text-[11px] font-bold text-slate-300 uppercase tracking-wide">
                            Configuração Financeira dos Cursos Adicionais:
                          </p>
                          {cursosAdicionais.map((cad) => (
                            <div
                              key={cad.cursoId}
                              className="p-3 bg-[#0B0C11] rounded-lg border border-orange-500/40 shadow-2xs space-y-3 text-xs"
                            >
                              <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                                <span className="font-bold text-[#EA580C] flex items-center gap-1.5">
                                  🎓 {cad.nome}
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] py-0 px-1 border-orange-500/40 text-orange-400"
                                  >
                                    {cad.tipo}
                                  </Badge>
                                </span>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    setCursosAdicionais((prev) =>
                                      prev.filter((c) => c.cursoId !== cad.cursoId),
                                    )
                                  }}
                                  className="text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 h-6 px-2"
                                >
                                  Remover
                                </Button>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                <div>
                                  <Label className="text-[11px] font-semibold text-slate-300">
                                    Valor deste Curso (R$) *
                                  </Label>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={cad.valor}
                                    onChange={(e) =>
                                      handleAtualizarCursoAdicional(
                                        cad.cursoId,
                                        'valor',
                                        e.target.value,
                                      )
                                    }
                                    className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                                    placeholder="0,00"
                                    required
                                  />
                                </div>

                                <div>
                                  <Label className="text-[11px] font-semibold text-slate-300">
                                    Forma de Pagto *
                                  </Label>
                                  <Select
                                    value={cad.formaPagamento}
                                    onValueChange={(val: FormaPagamentoAluno) =>
                                      handleAtualizarCursoAdicional(
                                        cad.cursoId,
                                        'formaPagamento',
                                        val,
                                      )
                                    }
                                  >
                                    <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                                      <SelectItem
                                        value="a_vista"
                                        className="text-xs text-slate-200"
                                      >
                                        À Vista
                                      </SelectItem>
                                      <SelectItem
                                        value="parcelado"
                                        className="text-xs text-slate-200"
                                      >
                                        Parcelado
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>

                                <div>
                                  <Label className="text-[11px] font-semibold text-slate-300">
                                    Meio de Pagto *
                                  </Label>
                                  <Select
                                    value={cad.meioPagamento}
                                    onValueChange={(val: MeioPagamentoAluno) =>
                                      handleAtualizarCursoAdicional(
                                        cad.cursoId,
                                        'meioPagamento',
                                        val,
                                      )
                                    }
                                  >
                                    <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                                      {cad.formaPagamento === 'a_vista' ? (
                                        <>
                                          <SelectItem
                                            value="pix"
                                            className="text-xs text-slate-200"
                                          >
                                            PIX
                                          </SelectItem>
                                          <SelectItem
                                            value="debito"
                                            className="text-xs text-slate-200"
                                          >
                                            Cartão de Débito
                                          </SelectItem>
                                          <SelectItem
                                            value="dinheiro"
                                            className="text-xs text-slate-200"
                                          >
                                            Dinheiro
                                          </SelectItem>
                                        </>
                                      ) : (
                                        <>
                                          <SelectItem
                                            value="cartao"
                                            className="text-xs text-slate-200"
                                          >
                                            Cartão de Crédito
                                          </SelectItem>
                                          <SelectItem
                                            value="boleto"
                                            className="text-xs text-slate-200"
                                          >
                                            Boleto Bancário
                                          </SelectItem>
                                        </>
                                      )}
                                    </SelectContent>
                                  </Select>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {cad.formaPagamento === 'a_vista' ? (
                                  <div>
                                    <Label className="text-[11px] font-semibold text-slate-300">
                                      Data de Vencimento *
                                    </Label>
                                    <Input
                                      type="date"
                                      value={cad.dataVencimento}
                                      onChange={(e) =>
                                        handleAtualizarCursoAdicional(
                                          cad.cursoId,
                                          'dataVencimento',
                                          e.target.value,
                                        )
                                      }
                                      className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                                      required
                                    />
                                  </div>
                                ) : (
                                  <>
                                    <div>
                                      <Label className="text-[11px] font-semibold text-slate-300">
                                        Número de Parcelas *
                                      </Label>
                                      <Select
                                        value={cad.numeroParcelas}
                                        onValueChange={(val) =>
                                          handleAtualizarCursoAdicional(
                                            cad.cursoId,
                                            'numeroParcelas',
                                            val,
                                          )
                                        }
                                      >
                                        <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                                          <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent className="bg-[#151821] border-[#222736] text-slate-100 max-h-56">
                                          {OPCOES_PARCELAS.map((num) => (
                                            <SelectItem
                                              key={num}
                                              value={String(num)}
                                              className="text-xs text-slate-200"
                                            >
                                              {num}x parcelas
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    <div>
                                      <Label className="text-[11px] font-semibold text-slate-300">
                                        Data 1ª Parcela *
                                      </Label>
                                      <Input
                                        type="date"
                                        value={cad.dataPrimeiraParcela}
                                        onChange={(e) =>
                                          handleAtualizarCursoAdicional(
                                            cad.cursoId,
                                            'dataPrimeiraParcela',
                                            e.target.value,
                                          )
                                        }
                                        className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                                        required
                                      />
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Seção 4: Parcelamento do Curso (Mensalidades) */}
              <div className="space-y-3 pt-2">
                <p className="font-semibold text-slate-300 uppercase tracking-wider text-[11px] border-b border-[#222736] pb-1">
                  4. Parcelamento do Curso Principal / Mensalidades
                </p>

                {/* Forma de Pagamento (À vista ou Parcelado) */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-slate-300">Forma do Curso *</Label>
                  <RadioGroup
                    value={formaPagamento}
                    onValueChange={(val) => handleTrocaFormaPagamento(val as FormaPagamentoAluno)}
                    className="grid grid-cols-2 gap-3"
                  >
                    <label
                      htmlFor="forma-a-vista"
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                        formaPagamento === 'a_vista'
                          ? 'border-sky-400 bg-sky-400/10 text-sky-300 font-semibold ring-1 ring-sky-400'
                          : 'border-[#222736] bg-[#0B0C11] hover:bg-[#1a1f2e] text-slate-300'
                      }`}
                    >
                      <RadioGroupItem value="a_vista" id="forma-a-vista" />
                      <div>
                        <div className="text-xs">À Vista</div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          Débito, PIX ou Dinheiro (com entrada no caixa)
                        </div>
                      </div>
                    </label>

                    <label
                      htmlFor="forma-parcelado"
                      className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                        formaPagamento === 'parcelado'
                          ? 'border-sky-400 bg-sky-400/10 text-sky-300 font-semibold ring-1 ring-sky-400'
                          : 'border-[#222736] bg-[#0B0C11] hover:bg-[#1a1f2e] text-slate-300'
                      }`}
                    >
                      <RadioGroupItem value="parcelado" id="forma-parcelado" />
                      <div>
                        <div className="text-xs">Parcelado</div>
                        <div className="text-[10px] text-slate-400 font-normal">
                          Cartão de Crédito ou Boleto Bancário (até 48x)
                        </div>
                      </div>
                    </label>
                  </RadioGroup>
                </div>

                {/* Valor Total do Curso */}
                <div className="space-y-1.5">
                  <Label htmlFor="valor" className="text-xs font-semibold text-slate-300">
                    Valor Total do Curso (R$) *
                  </Label>
                  <Input
                    id="valor"
                    type="number"
                    step="0.01"
                    placeholder="0,00"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 font-semibold"
                    required
                  />
                </div>

                {/* CAMPOS CONDICIONAIS: SE À VISTA */}
                {formaPagamento === 'a_vista' && (
                  <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                    <div className="flex items-center gap-1.5 text-emerald-300 font-semibold text-xs">
                      <Banknote className="h-4 w-4 text-emerald-400" />
                      Pagamento À Vista
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Meio de Pagamento à vista: débito | pix | dinheiro */}
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="meio-vista"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Meio de Pagamento *
                        </Label>
                        <Select
                          value={meioPagamento}
                          onValueChange={(val: MeioPagamentoAluno) => setMeioPagamento(val)}
                        >
                          <SelectTrigger
                            id="meio-vista"
                            className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          >
                            <SelectValue placeholder="Selecione o meio" />
                          </SelectTrigger>
                          <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                            <SelectItem value="pix" className="text-xs font-medium text-slate-200">
                              PIX
                            </SelectItem>
                            <SelectItem
                              value="debito"
                              className="text-xs font-medium text-slate-200"
                            >
                              Cartão de Débito
                            </SelectItem>
                            <SelectItem
                              value="dinheiro"
                              className="text-xs font-medium text-slate-200"
                            >
                              Dinheiro (Espécie)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Data de Vencimento */}
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="vencimento-vista"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Data de Vencimento / Recebimento *
                        </Label>
                        <Input
                          id="vencimento-vista"
                          type="date"
                          value={dataVencimento}
                          onChange={(e) => setDataVencimento(e.target.value)}
                          className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          required
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-emerald-300">
                      ℹ Ao confirmar a matrícula, o sistema gerará uma conta a receber quitada e
                      registrará a entrada de receita no caixa no mesmo instante.
                    </p>
                  </div>
                )}

                {/* CAMPOS CONDICIONAIS: SE PARCELADO */}
                {formaPagamento === 'parcelado' && (
                  <div className="p-3 rounded-lg bg-sky-400/10 border border-sky-400/30 space-y-3">
                    <div className="flex items-center gap-1.5 text-sky-300 font-semibold text-xs">
                      <CreditCard className="h-4 w-4 text-sky-400" />
                      Pagamento Parcelado
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Meio de Pagamento parcelado: cartão | boleto */}
                      <div className="space-y-1.5">
                        <Label htmlFor="meio-parc" className="text-xs font-semibold text-slate-300">
                          Meio de Pagamento *
                        </Label>
                        <Select
                          value={meioPagamento}
                          onValueChange={(val: MeioPagamentoAluno) => setMeioPagamento(val)}
                        >
                          <SelectTrigger
                            id="meio-parc"
                            className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          >
                            <SelectValue placeholder="Selecione o meio" />
                          </SelectTrigger>
                          <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                            <SelectItem
                              value="cartao"
                              className="text-xs font-medium text-slate-200"
                            >
                              Cartão de Crédito
                            </SelectItem>
                            <SelectItem
                              value="boleto"
                              className="text-xs font-medium text-slate-200"
                            >
                              Boleto Bancário
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Se for boleto, campo do número inicial com dígito */}
                      {meioPagamento === 'boleto' && (
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="num-boleto-seq"
                            className="text-xs font-semibold text-slate-300"
                          >
                            Nº Inicial do Boleto c/ Dígito
                          </Label>
                          <Input
                            id="num-boleto-seq"
                            placeholder="Ex: 26/102007"
                            value={numeroInicialBoleto}
                            onChange={(e) => setNumeroInicialBoleto(e.target.value)}
                            className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                          />
                        </div>
                      )}

                      {/* Número de Parcelas */}
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="num-parcelas"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Número de Parcelas *
                        </Label>
                        <Select value={numeroParcelas} onValueChange={setNumeroParcelas}>
                          <SelectTrigger
                            id="num-parcelas"
                            className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          >
                            <SelectValue placeholder="Parcelas" />
                          </SelectTrigger>
                          <SelectContent className="bg-[#151821] border-[#222736] text-slate-100 max-h-56">
                            {OPCOES_PARCELAS.map((num) => (
                              <SelectItem
                                key={num}
                                value={String(num)}
                                className="text-xs font-medium text-slate-200"
                              >
                                {num}x parcelas
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      {/* Data da Primeira Parcela */}
                      <div className="space-y-1.5">
                        <Label
                          htmlFor="dt-primeira-parc"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Data da 1ª Parcela *
                        </Label>
                        <Input
                          id="dt-primeira-parc"
                          type="date"
                          value={dataPrimeiraParcela}
                          onChange={(e) => setDataPrimeiraParcela(e.target.value)}
                          className="bg-[#0B0C11] border-[#222736] text-slate-100"
                          required
                        />
                      </div>
                    </div>

                    {/* PRÉVIA DAS PARCELAS CALCULADAS */}
                    {previaParcelasCalculadas.length > 0 && (
                      <div className="mt-3 pt-2 border-t border-[#222736]">
                        <p className="font-semibold text-sky-200 text-[11px] mb-1.5 flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-sky-400" />
                          Cronograma Mensal das Parcelas:
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {previaParcelasCalculadas.map((p) => (
                            <div
                              key={p.numero}
                              className="p-2 rounded bg-[#0B0C11] border border-sky-400/20 shadow-2xs text-[11px]"
                            >
                              <div className="text-slate-400 font-medium">
                                Parcela {p.numero}/{p.total}
                              </div>
                              <div className="font-bold text-sky-400">{formatarMoeda(p.valor)}</div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                Venc.: {formatarData(p.data)}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <p className="text-[11px] text-sky-300">
                      ℹ Ao confirmar a matrícula, serão geradas {numeroParcelas} contas a receber
                      pendentes com vencimentos mês a mês. O caixa só registrará entrada quando cada
                      parcela for quitada.
                    </p>
                  </div>
                )}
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
                className="bg-sky-500 hover:bg-sky-600 text-white text-xs font-medium"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    Salvando...
                  </>
                ) : alunoEmEdicao ? (
                  'Salvar Alterações'
                ) : (
                  'Salvar Aluno (Pendente)'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL DE REVISÃO E CONFIRMAÇÃO DE MATRÍCULA */}
      <Dialog
        open={Boolean(alunoParaConfirmar)}
        onOpenChange={(open) => !open && setAlunoParaConfirmar(null)}
      >
        <DialogContent className="sm:max-w-xl bg-[#151821] border-[#222736] text-slate-100 max-h-[90vh] overflow-y-auto shadow-2xl">
          <DialogHeader>
            <div className="flex items-center gap-2">
              <div className="h-8 w-8 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-slate-100">
                  Confirmar Matrícula do Aluno
                </DialogTitle>
                <DialogDescription className="text-xs text-slate-400">
                  Revise o lançamento financeiro antes de efetivar a matrícula.
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>

          {dadosModalConfirmacao && (
            <div className="space-y-4 py-3 text-xs">
              {/* Resumo do Aluno */}
              <div className="p-3 rounded-lg bg-[#0B0C11] border border-[#222736] space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-100 text-sm">
                    {alunoParaConfirmar?.nome}
                  </span>
                  <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]">
                    Status Atual: Pendente
                  </Badge>
                </div>
                <div className="text-slate-300">
                  Turma:{' '}
                  <strong className="text-slate-100">{dadosModalConfirmacao.turmaNome}</strong>{' '}
                  &bull; Curso:{' '}
                  <strong className="text-slate-100">{dadosModalConfirmacao.turmaCurso}</strong>
                </div>
                {alunoParaConfirmar?.cpf && (
                  <div className="text-slate-400 text-[11px]">CPF: {alunoParaConfirmar.cpf}</div>
                )}
              </div>

              {/* Seção da Taxa de Matrícula Separada no Modal de Confirmação */}
              {dadosModalConfirmacao.taxaMatriculaInfo && (
                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-amber-300 text-xs flex items-center gap-1.5">
                      <Banknote className="h-4 w-4 text-amber-400" />1 Conta a Receber Própria (Taxa
                      de Matrícula)
                    </span>
                    <span className="font-extrabold text-amber-300 text-sm">
                      {formatarMoeda(dadosModalConfirmacao.taxaMatriculaInfo.valor)}
                    </span>
                  </div>
                  <div className="text-[11px] text-amber-200 bg-[#0B0C11] p-2 rounded border border-amber-500/30 flex items-center justify-between">
                    <span>
                      Meio:{' '}
                      <strong className="text-slate-100">
                        {dadosModalConfirmacao.taxaMatriculaInfo.meio}
                      </strong>{' '}
                      &bull; Data:{' '}
                      <strong className="text-slate-100">
                        {formatarData(dadosModalConfirmacao.taxaMatriculaInfo.data)}
                      </strong>
                    </span>
                    <Badge
                      className={
                        dadosModalConfirmacao.taxaMatriculaInfo.paga
                          ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[10px]'
                          : 'bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]'
                      }
                    >
                      {dadosModalConfirmacao.taxaMatriculaInfo.paga
                        ? 'Quitada (Caixa)'
                        : 'Pendente'}
                    </Badge>
                  </div>
                </div>
              )}

              {/* À VISTA: Detalhe das contas e caixa */}
              {dadosModalConfirmacao.tipo === 'a_vista' && (
                <div className="p-3.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-emerald-300 text-xs flex items-center gap-1.5">
                      <Banknote className="h-4 w-4 text-emerald-400" />1 Conta a Receber (Curso À
                      Vista — Quitada)
                    </span>
                    <span className="font-extrabold text-emerald-400 text-sm">
                      {formatarMoeda(dadosModalConfirmacao.valor)}
                    </span>
                  </div>

                  <div className="bg-[#0B0C11] p-2.5 rounded border border-[#222736] space-y-1 text-[11px] text-slate-300">
                    <p className="font-semibold text-slate-100">
                      {dadosModalConfirmacao.descricao}
                    </p>
                    <div className="flex items-center justify-between text-slate-400 pt-1 border-t border-[#222736]">
                      <span>
                        Meio:{' '}
                        <strong className="text-slate-200">
                          {dadosModalConfirmacao.meioTexto}
                        </strong>
                      </span>
                      <span>
                        Vencimento / Recebimento:{' '}
                        <strong className="text-slate-200">
                          {formatarData(dadosModalConfirmacao.data)}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 text-emerald-300 text-[11px] bg-emerald-500/15 p-2.5 rounded border border-emerald-500/30">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Entrada no caixa:</strong> O saldo atual do caixa refletirá este
                      recebimento de {formatarMoeda(dadosModalConfirmacao.valor)} com a descrição
                      completa do aluno, turma, curso e meio.
                    </div>
                  </div>
                </div>
              )}

              {/* PARCELADO: Detalhe das parcelas geradas */}
              {dadosModalConfirmacao.tipo === 'parcelado' && (
                <div className="p-3.5 rounded-lg bg-sky-500/10 border border-sky-500/30 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sky-300 text-xs flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-sky-400" />
                      {dadosModalConfirmacao.numeroParcelas} Contas a Receber (Parcelamento Mensal)
                    </span>
                    <span className="font-extrabold text-sky-300 text-sm">
                      Total: {formatarMoeda(dadosModalConfirmacao.total)}
                    </span>
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {dadosModalConfirmacao.parcelas.map((parc) => (
                      <div
                        key={parc.numero}
                        className="bg-[#0B0C11] p-2 rounded border border-[#222736] text-[11px] flex items-center justify-between"
                      >
                        <div>
                          <div className="font-semibold text-slate-200">
                            Parcela {parc.numero}/{parc.total}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            Vencimento: {formatarData(parc.data)} &bull;{' '}
                            {dadosModalConfirmacao.meioTexto}
                          </div>
                        </div>
                        <div className="font-bold text-[#D4AF37]">{formatarMoeda(parc.valor)}</div>
                      </div>
                    ))}
                  </div>

                  <div className="flex items-start gap-2 text-sky-300 text-[11px] bg-sky-500/15 p-2.5 rounded border border-sky-500/30">
                    <Clock className="h-4 w-4 text-sky-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Sem entrada imediata no caixa:</strong> As contas ficarão em Contas a
                      Receber como <em>Pendente</em>. A receita ingressará no caixa conforme cada
                      parcela for quitada mensalmente.
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={confirmando}
              onClick={() => setAlunoParaConfirmar(null)}
              className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={confirmando}
              onClick={handleConfirmarMatricula}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              {confirmando ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                  Confirmando e Gerando Contas...
                </>
              ) : (
                'Efetivar Matrícula'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL DE MATRÍCULA EM LOTE (IA) */}
      <MatriculaLoteModal
        aberto={modalLoteAberto}
        onOpenChange={setModalLoteAberto}
        turmas={turmas}
        alunosExistentes={alunos}
        onConcluido={carregarDados}
        onAbrirDocumentosAluno={(aluno) => {
          setAlunoDocumentos(aluno)
          setModalDocumentosAberto(true)
        }}
      />

      {/* MODAL DE DETALHES DA MATRÍCULA (CONTRATANTE ATUAL, BENEFICIÁRIO, HISTÓRICO E AÇÕES) */}
      <DetalheMatriculaModal
        aluno={alunoDetalhes}
        aberto={modalDetalhesAberto}
        onOpenChange={(aberto) => {
          setModalDetalhesAberto(aberto)
          if (!aberto) setAlunoDetalhes(null)
        }}
        onMatriculaAtualizada={async (alunoAtualizado) => {
          setAlunoDetalhes(alunoAtualizado)
          await carregarDados()
        }}
        onAbrirDocumentos={(aluno) => {
          setAlunoDocumentos(aluno)
          setModalDocumentosAberto(true)
        }}
        onEditar={(aluno) => {
          handleEditar(aluno)
        }}
      />

      {/* MODAL DE DOCUMENTOS DE MATRÍCULA (FICHA, CONTRATO, TERMO) */}
      <DocumentosMatriculaModal
        aberto={modalDocumentosAberto}
        onOpenChange={setModalDocumentosAberto}
        aluno={alunoDocumentos}
      />

      {/* PAINEL DE ACOMPANHAMENTO DE ASSINATURAS DIGITAIS */}
      <PainelAssinaturasModal
        aberto={modalPainelAssinaturasAberto}
        onOpenChange={setModalPainelAssinaturasAberto}
        alunoFiltro={alunoFiltroAssinaturas}
      />

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO */}
      <AlertDialog
        open={Boolean(alunoParaExcluir)}
        onOpenChange={(open) => !open && setAlunoParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-slate-100">
              Confirmar exclusão do aluno?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Você está prestes a excluir o cadastro de{' '}
              <strong className="text-slate-200 font-semibold">{alunoParaExcluir?.nome}</strong>.
              Esta ação removerá o aluno da turma. (Contas já confirmadas em Contas a Receber
              permanecerão no histórico).
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Excluir Aluno
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
