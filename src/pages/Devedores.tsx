import { useEffect, useState, useMemo, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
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
  MessageSquare,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Filter,
  DollarSign,
  TrendingDown,
  RefreshCw,
  Loader2,
  Layers,
  ArrowUpDown,
  FileSpreadsheet,
  ExternalLink,
  ShieldCheck,
  Calendar,
  AlertCircle,
  Briefcase,
  GraduationCap,
  Handshake,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { useRealtime } from '@/hooks/use-realtime'
import { devedoresService, type DevedorInput } from '@/services/devedores'
import { contasReceberService } from '@/services/financeiro'
import { AvisoCobrancaModal } from '@/components/AvisoCobrancaModal'
import { CobrancaInteligenteModal } from '@/components/CobrancaInteligenteModal'
import { FichaDevedorHistoricoModal } from '@/components/FichaDevedorHistoricoModal'
import { NovoAcordoModal } from '@/components/NovoAcordoModal'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import {
  analisarDevedorComIA,
  type SugestaoCobrancaIA,
  type AlertaCobrancaDia,
} from '@/services/iaCobranca'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  TIPOS_DEVEDOR,
  SETORES_DEVEDOR,
  STATUS_DEVEDOR,
  type Devedor,
  type TipoDevedor,
  type SetorDevedor,
  type StatusDevedor,
  type ContaReceber,
  type Cliente,
  type CobrancaHistoricoItem,
} from '@/types/financeiro'
import { cn } from '@/lib/utils'
import { Sparkles, History, FileDown, PhoneCall, Share2 } from 'lucide-react'

type FaixaAtraso = 'todas' | '1-15' | '16-30' | '31-60' | '60+'
type OrdenacaoInadimplente = 'dias_desc' | 'dias_asc' | 'valor_desc' | 'valor_asc'

export default function Devedores() {
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()

  const [devedores, setDevedores] = useState<Devedor[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [historicoGlobal, setHistoricoGlobal] = useState<CobrancaHistoricoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)

  // Aba ativa: 'cadastro', 'inadimplentes' ou 'inteligente'
  const tabParam = searchParams.get('tab')
  const [abaAtiva, setAbaAtiva] = useState<'cadastro' | 'inadimplentes' | 'inteligente'>(
    tabParam === 'inadimplentes'
      ? 'inadimplentes'
      : tabParam === 'inteligente'
        ? 'inteligente'
        : 'cadastro',
  )

  useEffect(() => {
    if (tabParam === 'inadimplentes' && abaAtiva !== 'inadimplentes') {
      setAbaAtiva('inadimplentes')
    } else if (tabParam === 'inteligente' && abaAtiva !== 'inteligente') {
      setAbaAtiva('inteligente')
    } else if (!tabParam && abaAtiva !== 'cadastro') {
      setAbaAtiva('cadastro')
    }
  }, [tabParam, abaAtiva])

  const mudarAba = (novaAba: 'cadastro' | 'inadimplentes' | 'inteligente') => {
    setAbaAtiva(novaAba)
    if (novaAba === 'inadimplentes') {
      setSearchParams({ tab: 'inadimplentes' })
    } else if (novaAba === 'inteligente') {
      setSearchParams({ tab: 'inteligente' })
    } else {
      setSearchParams({})
    }
  }

  // Filtros da aba CADASTRO
  const [buscaCadastro, setBuscaCadastro] = useState('')
  const [filtroTipoCadastro, setFiltroTipoCadastro] = useState<string>('todos')
  const [filtroSetorCadastro, setFiltroSetorCadastro] = useState<string>('todos')
  const [filtroStatusCadastro, setFiltroStatusCadastro] = useState<string>('todos')

  // Filtros da aba INADIMPLENTES
  const [buscaInadimplente, setBuscaInadimplente] = useState('')
  const [filtroSetorInadimplente, setFiltroSetorInadimplente] = useState<string>('todos')
  const [filtroTipoInadimplente, setFiltroTipoInadimplente] = useState<string>('todos')
  const [filtroFaixaAtraso, setFiltroFaixaAtraso] = useState<FaixaAtraso>('todas')
  const [filtroCentroCusto, setFiltroCentroCusto] = useState<string>('todos')
  const [ordenacaoInadimplente, setOrdenacaoInadimplente] =
    useState<OrdenacaoInadimplente>('dias_desc')

  // Modais de CRUD
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<Devedor | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Devedor | null>(null)
  const [salvando, setSalvando] = useState(false)

  // Formulário de Devedor
  const [formNome, setFormNome] = useState('')
  const [formTipo, setFormTipo] = useState<TipoDevedor>('Cliente PJ')
  const [formCpfCnpj, setFormCpfCnpj] = useState('')
  const [formTelefone, setFormTelefone] = useState('')
  const [formWhatsapp, setFormWhatsapp] = useState('')
  const [formEmail, setFormEmail] = useState('')
  const [formSetor, setFormSetor] = useState<SetorDevedor>('Contábil')
  const [formCentroCusto, setFormCentroCusto] = useState('')
  const [formDescricaoDivida, setFormDescricaoDivida] = useState('')
  const [formValorTotal, setFormValorTotal] = useState<number | ''>('')
  const [formValorEmAberto, setFormValorEmAberto] = useState<number | ''>('')
  const [formParcelasEmAberto, setFormParcelasEmAberto] = useState<number | ''>(1)
  const [formDataVencimento, setFormDataVencimento] = useState('')
  const [formStatus, setFormStatus] = useState<StatusDevedor>('Em aberto')
  const [formObservacao, setFormObservacao] = useState('')

  // Modal de Aviso de Cobrança (reuso do existente)
  const [avisoModalAberto, setAvisoModalAberto] = useState(false)
  const [avisoContaFake, setAvisoContaFake] = useState<ContaReceber | null>(null)
  const [avisoClienteFake, setAvisoClienteFake] = useState<Cliente | null>(null)

  // Modais Inteligentes de Cobrança, Ficha/Histórico e Acordo de Renegociação
  const [modalInteligenteAberto, setModalInteligenteAberto] = useState(false)
  const [devedorParaCobrar, setDevedorParaCobrar] = useState<Devedor | null>(null)
  const [modalFichaAberto, setModalFichaAberto] = useState(false)
  const [devedorParaFicha, setDevedorParaFicha] = useState<Devedor | null>(null)
  const [modalAcordoAberto, setModalAcordoAberto] = useState(false)
  const [devedorParaAcordo, setDevedorParaAcordo] = useState<Devedor | null>(null)

  // Carregar dados
  const carregarDados = useCallback(async () => {
    setAtualizando(true)
    try {
      const [listaDevedores, listaReceber, listaHistorico] = await Promise.all([
        devedoresService.listar({ sort: '-created' }),
        contasReceberService.listar({ filter: "status = 'pendente'" }),
        cobrancasHistoricoService.listar({ limit: 100 }),
      ])
      setDevedores(listaDevedores)
      setContasReceber(listaReceber)
      setHistoricoGlobal(listaHistorico)
    } catch (err) {
      console.error('Erro ao carregar dados de devedores:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível buscar a lista de devedores e cobranças.',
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

  // Realtime updates
  useRealtime<Devedor>('devedores', () => carregarDados())
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())
  useRealtime<CobrancaHistoricoItem>('cobrancas_historico', () => carregarDados())

  // Formatador de CPF/CNPJ
  const formatarDocumento = (val: string, tipo: TipoDevedor) => {
    const raw = val.replace(/\D/g, '')
    const ehCpf =
      tipo === 'Aluno' || tipo === 'Cliente PF' || (tipo === 'Outro' && raw.length <= 11)
    if (ehCpf) {
      const digits = raw.slice(0, 11)
      if (digits.length > 9)
        return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{1,2})$/, '$1.$2.$3-$4')
      if (digits.length > 6) return digits.replace(/^(\d{3})(\d{3})(\d{1,3})$/, '$1.$2.$3')
      if (digits.length > 3) return digits.replace(/^(\d{3})(\d{1,3})$/, '$1.$2')
      return digits
    } else {
      const digits = raw.slice(0, 14)
      if (digits.length > 12)
        return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, '$1.$2.$3/$4-$5')
      if (digits.length > 8)
        return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4})$/, '$1.$2.$3/$4')
      if (digits.length > 5) return digits.replace(/^(\d{2})(\d{3})(\d{1,3})$/, '$1.$2.$3')
      if (digits.length > 2) return digits.replace(/^(\d{2})(\d{1,3})$/, '$1.$2')
      return digits
    }
  }

  // Formatador de telefone brasileiro
  const formatarTelefone = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 11)
    if (raw.length > 10) return raw.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    if (raw.length > 6) return raw.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3')
    if (raw.length > 2) return raw.replace(/^(\d{2})(\d{0,5})$/, '($1) $2')
    return raw
  }

  // Abertura do modal para novo
  const handleNovo = () => {
    setItemEmEdicao(null)
    setFormNome('')
    setFormTipo('Cliente PJ')
    setFormCpfCnpj('')
    setFormTelefone('')
    setFormWhatsapp('')
    setFormEmail('')
    setFormSetor('Contábil')
    setFormCentroCusto('')
    setFormDescricaoDivida('')
    setFormValorTotal('')
    setFormValorEmAberto('')
    setFormParcelasEmAberto(1)
    setFormDataVencimento('')
    setFormStatus('Em aberto')
    setFormObservacao('')
    setModalAberto(true)
  }

  // Abertura do modal para editar
  const handleEditar = (d: Devedor) => {
    setItemEmEdicao(d)
    setFormNome(d.nome)
    setFormTipo(d.tipo)
    setFormCpfCnpj(d.cpf_cnpj || '')
    setFormTelefone(d.telefone || '')
    setFormWhatsapp(d.whatsapp || '')
    setFormEmail(d.email || '')
    setFormSetor(d.setor)
    setFormCentroCusto(d.centro_custo || '')
    setFormDescricaoDivida(d.descricao_divida || '')
    setFormValorTotal(d.valor_total ?? '')
    setFormValorEmAberto(d.valor_em_aberto ?? '')
    setFormParcelasEmAberto(d.parcelas_em_aberto ?? 1)
    setFormDataVencimento(d.data_vencimento ? d.data_vencimento.slice(0, 10) : '')
    setFormStatus(d.status)
    setFormObservacao(d.observacao || '')
    setModalAberto(true)
  }

  // Salvar Devedor
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formNome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome ou razão social do devedor.',
        variant: 'destructive',
      })
      return
    }

    const vTotal = typeof formValorTotal === 'number' ? formValorTotal : Number(formValorTotal || 0)
    const vAberto =
      typeof formValorEmAberto === 'number' ? formValorEmAberto : Number(formValorEmAberto || 0)

    if (vTotal < 0 || vAberto < 0) {
      toast({
        title: 'Valores inválidos',
        description: 'Os valores não podem ser negativos.',
        variant: 'destructive',
      })
      return
    }

    // Auto-derivação de status se vencido e em aberto
    let statusFinal = formStatus
    if (vAberto <= 0) {
      statusFinal = 'Pago/Quitado'
    } else if (formDataVencimento && formStatus === 'Em aberto') {
      const hoje = new Date().toISOString().slice(0, 10)
      if (formDataVencimento < hoje) {
        statusFinal = 'Em atraso'
      }
    }

    setSalvando(true)
    try {
      const payload: DevedorInput = {
        nome: formNome.trim(),
        tipo: formTipo,
        cpf_cnpj: formCpfCnpj.trim() || undefined,
        telefone: formTelefone.trim() || undefined,
        whatsapp: formWhatsapp.trim() || undefined,
        email: formEmail.trim() || undefined,
        setor: formSetor,
        centro_custo: formCentroCusto.trim() || undefined,
        descricao_divida: formDescricaoDivida.trim() || undefined,
        valor_total: vTotal,
        valor_em_aberto: vAberto,
        parcelas_em_aberto:
          typeof formParcelasEmAberto === 'number' ? formParcelasEmAberto : undefined,
        data_vencimento: formDataVencimento ? `${formDataVencimento} 12:00:00.000Z` : undefined,
        status: statusFinal,
        observacao: formObservacao.trim() || undefined,
      }

      if (itemEmEdicao) {
        await devedoresService.atualizar(itemEmEdicao.id, payload)
        toast({
          title: 'Devedor atualizado',
          description: `Os dados de "${payload.nome}" foram atualizados com sucesso.`,
        })
      } else {
        await devedoresService.criar(payload)
        toast({
          title: 'Devedor cadastrado',
          description: `"${payload.nome}" foi incluído na base de devedores.`,
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar devedor',
        description: error?.message || 'Falha ao salvar no banco de dados.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Excluir devedor
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await devedoresService.excluir(itemParaExcluir.id)
      toast({
        title: 'Devedor removido',
        description: 'O cadastro do devedor foi excluído com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Não foi possível remover o devedor.',
        variant: 'destructive',
      })
    }
  }

  // Quitar rapidamente
  const handleQuitarRapido = async (d: Devedor) => {
    try {
      await devedoresService.atualizar(d.id, {
        valor_em_aberto: 0,
        parcelas_em_aberto: 0,
        status: 'Pago/Quitado',
      })
      toast({
        title: 'Dívida quitada',
        description: `O devedor "${d.nome}" teve o saldo zerado e status marcado como Pago/Quitado.`,
      })
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao quitar',
        description: 'Não foi possível atualizar o status.',
        variant: 'destructive',
      })
    }
  }

  // Calcular dias de atraso a partir de data ISO/string
  const calcularDiasDeAtraso = (dataStr?: string): number => {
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

  // 1) RESUMO DO TOPO E ALERTAS DIÁRIOS INTELIGENTES
  // Calcula alertas do dia on-the-fly para cada devedor em atraso usando o motor de IA
  const alertasDoDia = useMemo(() => {
    const hojeIso = new Date().toISOString().slice(0, 10)
    const alertas: AlertaCobrancaDia[] = []

    devedores.forEach((d) => {
      if (d.status === 'Pago/Quitado' || Number(d.valor_em_aberto || 0) <= 0) return
      const diasAtraso = calcularDiasDeAtraso(d.data_vencimento)
      const estaAtrasado =
        d.status === 'Em atraso' || (d.data_vencimento && d.data_vencimento.slice(0, 10) < hojeIso)
      if (!estaAtrasado && diasAtraso === 0) return

      const histDevedor = historicoGlobal.filter((h) => h.devedor === d.id)
      const sugestao = analisarDevedorComIA(d, histDevedor, historicoGlobal)
      const ultimoContato = histDevedor[0]

      alertas.push({
        devedor: d,
        diasAtraso,
        valorEmAberto: Number(d.valor_em_aberto || 0),
        sugestao,
        ultimoContato,
      })
    })

    // Ordena por score de prioridade decrescente (ordem de prioridade para a equipe agir)
    return alertas.sort((a, b) => b.sugestao.scorePrioridade - a.sugestao.scorePrioridade)
  }, [devedores, historicoGlobal])

  // Apenas aqueles que a IA identificou como "ação recomendada para hoje"
  const alertasHoje = useMemo(() => {
    return alertasDoDia.filter((a) => a.sugestao.deveCobrarHoje)
  }, [alertasDoDia])

  const metricas = useMemo(() => {
    const totalDevedores = devedores.length
    const valorTotalAberto = devedores.reduce((sum, d) => sum + Number(d.valor_em_aberto || 0), 0)

    // Em atraso: status === 'Em atraso' ou (vencimento < hoje e valor_em_aberto > 0)
    const devedoresAtrasados = devedores.filter((d) => {
      if (d.valor_em_aberto <= 0 || d.status === 'Pago/Quitado') return false
      if (d.status === 'Em atraso') return true
      if (d.data_vencimento) {
        const dias = calcularDiasDeAtraso(d.data_vencimento)
        return dias > 0
      }
      return false
    })

    const totalEmAtraso = devedoresAtrasados.length
    const valorEmAtraso = devedoresAtrasados.reduce(
      (sum, d) => sum + Number(d.valor_em_aberto || 0),
      0,
    )

    const devedoresQuitados = devedores.filter(
      (d) => d.status === 'Pago/Quitado' || d.valor_em_aberto <= 0,
    )
    const totalQuitados = devedoresQuitados.length
    const valorQuitado = devedoresQuitados.reduce((sum, d) => sum + Number(d.valor_total || 0), 0)

    return {
      totalDevedores,
      valorTotalAberto,
      totalEmAtraso,
      valorEmAtraso,
      totalQuitados,
      valorQuitado,
      totalAlertasHoje: alertasHoje.length,
    }
  }, [devedores, alertasHoje])

  // Centros de custo distintos para filtros
  const centrosDeCustoDisponiveis = useMemo(() => {
    const set = new Set<string>()
    devedores.forEach((d) => {
      if (d.centro_custo && d.centro_custo.trim()) set.add(d.centro_custo.trim())
    })
    return Array.from(set).sort()
  }, [devedores])

  // 2) FILTRAGEM DA TABELA DE CADASTRO
  const devedoresFiltrados = useMemo(() => {
    return devedores.filter((d) => {
      if (filtroTipoCadastro !== 'todos' && d.tipo !== filtroTipoCadastro) return false
      if (filtroSetorCadastro !== 'todos' && d.setor !== filtroSetorCadastro) return false
      if (filtroStatusCadastro !== 'todos' && d.status !== filtroStatusCadastro) return false

      if (buscaCadastro.trim()) {
        const termo = buscaCadastro.toLowerCase()
        const matchNome = (d.nome || '').toLowerCase().includes(termo)
        const matchDoc = (d.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchEmail = (d.email || '').toLowerCase().includes(termo)
        const matchTel = (d.telefone || '').toLowerCase().includes(termo)
        const matchCc = (d.centro_custo || '').toLowerCase().includes(termo)
        const matchDesc = (d.descricao_divida || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDoc && !matchEmail && !matchTel && !matchCc && !matchDesc) {
          return false
        }
      }
      return true
    })
  }, [devedores, filtroTipoCadastro, filtroSetorCadastro, filtroStatusCadastro, buscaCadastro])

  // 3) MONTAGEM AUTOMÁTICA DA LISTA DE INADIMPLENTES
  // Deve montar AUTOMATICAMENTE com todos os devedores em atraso (vencimento < hoje && valor_em_aberto > 0)
  // E considerar contas a receber vencidas pendentes
  interface ItemInadimplente {
    id: string
    origem: 'devedores' | 'contas_receber'
    nome: string
    tipo: TipoDevedor
    cpf_cnpj?: string
    telefone?: string
    whatsapp?: string
    email?: string
    setor: SetorDevedor
    centro_custo?: string
    descricao: string
    valor_total: number
    valor_em_aberto: number
    parcelas_em_aberto: number
    data_vencimento?: string
    diasAtraso: number
    status: StatusDevedor
    registroOriginalDevedor?: Devedor
    registroOriginalConta?: ContaReceber
  }

  const listaInadimplentesAutomatica = useMemo(() => {
    const itens: ItemInadimplente[] = []
    const hojeIso = new Date().toISOString().slice(0, 10)

    // 1. Devedores cadastrados com atraso real
    devedores.forEach((d) => {
      if (d.status === 'Pago/Quitado' || d.valor_em_aberto <= 0) return
      const dias = calcularDiasDeAtraso(d.data_vencimento)
      const estaEmAtraso =
        d.status === 'Em atraso' || (d.data_vencimento && d.data_vencimento.slice(0, 10) < hojeIso)

      if (estaEmAtraso || dias > 0) {
        itens.push({
          id: `dev_${d.id}`,
          origem: 'devedores',
          nome: d.nome,
          tipo: d.tipo,
          cpf_cnpj: d.cpf_cnpj,
          telefone: d.telefone,
          whatsapp: d.whatsapp,
          email: d.email,
          setor: d.setor,
          centro_custo: d.centro_custo || 'Geral',
          descricao: d.descricao_divida || 'Débito registrado',
          valor_total: Number(d.valor_total || d.valor_em_aberto),
          valor_em_aberto: Number(d.valor_em_aberto),
          parcelas_em_aberto: Number(d.parcelas_em_aberto || 1),
          data_vencimento: d.data_vencimento,
          diasAtraso: dias,
          status: 'Em atraso',
          registroOriginalDevedor: d,
        })
      }
    })

    // 2. Contas a receber vencidas e não vinculadas já na lista de devedores
    const nomesJaNaLista = new Set(itens.map((i) => i.nome.trim().toLowerCase()))

    contasReceber.forEach((cr) => {
      if (cr.status !== 'pendente' || !cr.data_vencimento) return
      const vDate = cr.data_vencimento.slice(0, 10)
      if (vDate >= hojeIso) return // não venceu ainda

      const nomeCliente = cr.expand?.cliente?.nome || cr.origem || cr.descricao
      if (nomesJaNaLista.has(nomeCliente.trim().toLowerCase())) {
        return // já contemplado como devedor
      }

      const dias = calcularDiasDeAtraso(cr.data_vencimento)
      if (dias <= 0) return

      let setorTraduzido: SetorDevedor = 'Contábil'
      if (cr.setor === 'cursos_treinamentos') setorTraduzido = 'Cursos e Treinamentos'
      else if (cr.setor === 'marketing') setorTraduzido = 'Marketing'
      else if (cr.setor === 'certificado_digital') setorTraduzido = 'Certificado Digital'

      let tipoTraduzido: TipoDevedor = 'Cliente PJ'
      if (cr.expand?.cliente) {
        tipoTraduzido = cr.expand.cliente.tipo === 'pf' ? 'Cliente PF' : 'Cliente PJ'
      } else if (cr.curso) {
        tipoTraduzido = 'Aluno'
      }

      itens.push({
        id: `cr_${cr.id}`,
        origem: 'contas_receber',
        nome: nomeCliente,
        tipo: tipoTraduzido,
        cpf_cnpj: cr.expand?.cliente?.cpf_cnpj,
        telefone: cr.expand?.cliente?.telefone,
        whatsapp: cr.expand?.cliente?.telefone,
        email: cr.expand?.cliente?.email,
        setor: setorTraduzido,
        centro_custo: cr.curso || 'Contas a Receber',
        descricao: cr.descricao,
        valor_total: Number(cr.valor || 0),
        valor_em_aberto: Number(cr.valor || 0),
        parcelas_em_aberto: 1,
        data_vencimento: cr.data_vencimento,
        diasAtraso: dias,
        status: 'Em atraso',
        registroOriginalConta: cr,
      })
    })

    return itens
  }, [devedores, contasReceber])

  // Filtragem e ordenação da Lista de Inadimplentes
  const inadimplentesFiltrados = useMemo(() => {
    const filtrados = listaInadimplentesAutomatica.filter((item) => {
      // Setor
      if (filtroSetorInadimplente !== 'todos' && item.setor !== filtroSetorInadimplente) {
        return false
      }
      // Tipo de devedor
      if (filtroTipoInadimplente !== 'todos' && item.tipo !== filtroTipoInadimplente) {
        return false
      }
      // Centro de custo
      if (filtroCentroCusto !== 'todos' && item.centro_custo !== filtroCentroCusto) {
        return false
      }
      // Faixa de atraso: 1–15, 16–30, 31–60, 60+
      if (filtroFaixaAtraso === '1-15' && (item.diasAtraso < 1 || item.diasAtraso > 15)) {
        return false
      }
      if (filtroFaixaAtraso === '16-30' && (item.diasAtraso < 16 || item.diasAtraso > 30)) {
        return false
      }
      if (filtroFaixaAtraso === '31-60' && (item.diasAtraso < 31 || item.diasAtraso > 60)) {
        return false
      }
      if (filtroFaixaAtraso === '60+' && item.diasAtraso < 61) {
        return false
      }

      // Busca textual
      if (buscaInadimplente.trim()) {
        const termo = buscaInadimplente.toLowerCase()
        const matchNome = (item.nome || '').toLowerCase().includes(termo)
        const matchDoc = (item.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchDesc = (item.descricao || '').toLowerCase().includes(termo)
        const matchCc = (item.centro_custo || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDoc && !matchDesc && !matchCc) return false
      }

      return true
    })

    // Ordenação
    return filtrados.sort((a, b) => {
      if (ordenacaoInadimplente === 'dias_desc') return b.diasAtraso - a.diasAtraso
      if (ordenacaoInadimplente === 'dias_asc') return a.diasAtraso - b.diasAtraso
      if (ordenacaoInadimplente === 'valor_desc') return b.valor_em_aberto - a.valor_em_aberto
      if (ordenacaoInadimplente === 'valor_asc') return a.valor_em_aberto - b.valor_em_aberto
      return 0
    })
  }, [
    listaInadimplentesAutomatica,
    filtroSetorInadimplente,
    filtroTipoInadimplente,
    filtroCentroCusto,
    filtroFaixaAtraso,
    buscaInadimplente,
    ordenacaoInadimplente,
  ])

  // Totais da lista de inadimplentes exibida
  const totalInadimplentesExibidos = inadimplentesFiltrados.length
  const valorTotalInadimplenciaExibida = useMemo(() => {
    return inadimplentesFiltrados.reduce((sum, item) => sum + item.valor_em_aberto, 0)
  }, [inadimplentesFiltrados])

  // Abrir o fluxo completo de cobrança inteligente para qualquer devedor
  const handleAbrirCobrancaInteligente = (item: ItemInadimplente | Devedor) => {
    // Se for registro de devedor completo
    if (
      'valor_total' in item &&
      'status' in item &&
      !('origem' in item && item.origem === 'contas_receber')
    ) {
      const dev =
        'registroOriginalDevedor' in item && item.registroOriginalDevedor
          ? item.registroOriginalDevedor
          : (item as Devedor)
      setDevedorParaCobrar(dev)
      setModalInteligenteAberto(true)
      return
    }

    // Se for de contas_receber sintetizado como ItemInadimplente
    const itemInad = item as ItemInadimplente
    if (itemInad.registroOriginalDevedor) {
      setDevedorParaCobrar(itemInad.registroOriginalDevedor)
      setModalInteligenteAberto(true)
      return
    }

    // Cria um objeto devedor temporário caso venha de conta avulsa
    const devTemp: Devedor = {
      id: itemInad.id.replace('cr_', ''),
      nome: itemInad.nome,
      tipo: itemInad.tipo,
      cpf_cnpj: itemInad.cpf_cnpj,
      telefone: itemInad.telefone,
      whatsapp: itemInad.whatsapp,
      email: itemInad.email,
      setor: itemInad.setor,
      centro_custo: itemInad.centro_custo,
      descricao_divida: itemInad.descricao,
      valor_total: itemInad.valor_total,
      valor_em_aberto: itemInad.valor_em_aberto,
      parcelas_em_aberto: itemInad.parcelas_em_aberto,
      data_vencimento: itemInad.data_vencimento,
      status: 'Em atraso',
      collectionId: 'devedores',
      collectionName: 'devedores',
      created: '',
      updated: '',
    }
    setDevedorParaCobrar(devTemp)
    setModalInteligenteAberto(true)
  }

  // Abrir a ficha do devedor com histórico cronológico
  const handleAbrirFichaDevedor = (d: Devedor) => {
    setDevedorParaFicha(d)
    setModalFichaAberto(true)
  }

  // Iniciar acordo de renegociação
  const handleIniciarAcordo = (d: Devedor) => {
    setDevedorParaAcordo(d)
    setModalAcordoAberto(true)
  }

  // Cor do badge de status
  const badgeStatus = (st: StatusDevedor) => {
    switch (st) {
      case 'Em atraso':
        return 'bg-rose-500 text-white font-bold'
      case 'Em aberto':
        return 'bg-amber-100 text-amber-900 border-amber-300'
      case 'Negociando':
        return 'bg-blue-100 text-blue-900 border-blue-300 font-semibold'
      case 'Pago/Quitado':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

  // Badge da faixa de atraso
  const badgeDiasAtraso = (dias: number) => {
    if (dias <= 15) {
      return (
        <Badge className="bg-amber-500 text-white font-bold">
          <Clock className="h-3 w-3 mr-1" />
          {dias} {dias === 1 ? 'dia' : 'dias'}
        </Badge>
      )
    }
    if (dias <= 30) {
      return (
        <Badge className="bg-orange-500 text-white font-bold">
          <AlertTriangle className="h-3 w-3 mr-1" />
          {dias} dias
        </Badge>
      )
    }
    return (
      <Badge className="bg-rose-600 text-white font-extrabold animate-pulse">
        <AlertTriangle className="h-3 w-3 mr-1" />
        {dias} dias
      </Badge>
    )
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-[#0F4C81] animate-spin mb-3" />
        <p className="text-sm text-slate-500 font-medium">Carregando módulo de devedores...</p>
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
            <h2 className="text-xl font-bold text-slate-800">
              Gestão de Devedores & Inadimplência
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Módulo geral de cobrança da Infolegis para alunos, clientes corporativos (PJ/PF) e
            fornecedores de todos os setores
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={carregarDados}
            disabled={atualizando}
            className="text-xs h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', atualizando && 'animate-spin')} />
            Atualizar
          </Button>

          <Link to="/relatorio-turma">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-10 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
            >
              <GraduationCap className="h-4 w-4 mr-1.5 text-[#00A3A1]" />
              Relat. por Turma
            </Button>
          </Link>

          <Button
            onClick={handleNovo}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-medium text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2" />
            Novo Devedor
          </Button>
        </div>
      </div>

      {/* Cards de Resumo no Topo */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Total de Devedores
              </span>
              <p className="text-xl font-bold text-[#0F4C81] mt-0.5">{metricas.totalDevedores}</p>
              <p className="text-[10px] text-slate-500">Cadastros no sistema</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-amber-600 uppercase">
                Total em Aberto
              </span>
              <p className="text-xl font-bold text-amber-600 mt-0.5">
                {formatarMoeda(metricas.valorTotalAberto)}
              </p>
              <p className="text-[10px] text-slate-500">Saldo geral pendente</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-rose-600 uppercase">
                Em Atraso (Geral)
              </span>
              <p className="text-xl font-bold text-rose-600 mt-0.5">
                {formatarMoeda(metricas.valorEmAtraso)}
              </p>
              <p className="text-[10px] text-rose-500 font-medium">
                {metricas.totalEmAtraso} inadimplente(s)
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        {/* Card Alertas do Dia pela IA */}
        <Card
          onClick={() => mudarAba('inteligente')}
          className="border-[#00A3A1]/40 bg-gradient-to-br from-teal-50/70 via-white to-blue-50/60 shadow-xs cursor-pointer hover:border-[#00A3A1] transition-all"
        >
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-[#0F4C81] uppercase flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-[#00A3A1]" />
                Alertas Hoje (IA)
              </span>
              <p className="text-xl font-black text-[#0F4C81] mt-0.5">
                {metricas.totalAlertasHoje} contatos
              </p>
              <p className="text-[10px] text-[#00A3A1] font-semibold">Priorizados para agir</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-[#00A3A1]/20 text-[#0F4C81] flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-[#00A3A1]" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-emerald-600 uppercase">
                Total Quitado
              </span>
              <p className="text-xl font-bold text-emerald-600 mt-0.5">
                {formatarMoeda(metricas.valorQuitado)}
              </p>
              <p className="text-[10px] text-emerald-600 font-medium">
                {metricas.totalQuitados} regularizado(s)
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>
      {/* Tabs de Alternância: Cadastro, Inadimplentes e Cobrança Inteligente */}
      <Tabs
        value={abaAtiva}
        onValueChange={(v) => mudarAba(v as 'cadastro' | 'inadimplentes' | 'inteligente')}
        className="w-full"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E9F0] pb-2">
          <TabsList className="bg-slate-100 p-1 flex-wrap">
            <TabsTrigger
              value="inteligente"
              className="text-xs font-semibold data-[state=active]:bg-[#00A3A1] data-[state=active]:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Cobrança Inteligente & Alertas ({alertasHoje.length})
            </TabsTrigger>
            <TabsTrigger
              value="inadimplentes"
              className="text-xs font-semibold data-[state=active]:bg-rose-600 data-[state=active]:text-white"
            >
              <AlertTriangle className="h-3.5 w-3.5 mr-1.5" />
              Lista de Inadimplentes ({listaInadimplentesAutomatica.length})
            </TabsTrigger>
            <TabsTrigger
              value="cadastro"
              className="text-xs font-semibold data-[state=active]:bg-[#0F4C81] data-[state=active]:text-white"
            >
              <Users className="h-3.5 w-3.5 mr-1.5" />
              Cadastro de Devedores ({devedores.length})
            </TabsTrigger>
          </TabsList>

          <span className="text-xs text-slate-400 hidden md:inline">
            {abaAtiva === 'inteligente'
              ? 'Alertas diários priorizados pela IA com sugestão de canal e tom'
              : abaAtiva === 'inadimplentes'
                ? 'Monitoramento automático com cálculo de atraso e ação de cobrança'
                : 'CRUD completo e histórico na ficha de cada devedor'}
          </span>
        </div>

        {/* ========================================================
            ABA 0: COBRANÇA INTELIGENTE COM IA & ALERTAS DIÁRIOS
            ======================================================== */}
        {abaAtiva === 'inteligente' && (
          <div className="space-y-4 mt-4">
            {/* Banner explicativo do Motor de IA */}
            <Card className="border-[#00A3A1]/30 bg-gradient-to-r from-teal-50/80 via-white to-blue-50/60 shadow-xs">
              <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded-md bg-[#0F4C81] text-white">
                      <Sparkles className="h-4 w-4 text-[#00A3A1]" />
                    </span>
                    <h3 className="font-bold text-slate-800 text-sm sm:text-base">
                      Motor de Cobrança com Inteligência Adaptativa
                    </h3>
                    <Badge className="bg-[#00A3A1] text-white text-[10px] font-bold">
                      Alertas Diários
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
                    A IA analisa continuamente o histórico de cada devedor (dias de atraso, contatos
                    anteriores, respostas registradas e canais mais efetivos) e monta uma lista
                    priorizada de devedores que <strong>precisam de contato no dia de hoje</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="bg-white px-3 py-2 rounded-lg border border-slate-200 text-center shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Prioridade Alta
                    </span>
                    <span className="text-base font-black text-rose-600">
                      {alertasDoDia.filter((a) => a.sugestao.prioridade === 'alta').length}
                    </span>
                  </div>
                  <div className="bg-white px-3 py-2 rounded-lg border border-slate-200 text-center shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Hoje
                    </span>
                    <span className="text-base font-black text-[#0F4C81]">
                      {alertasHoje.length}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Lista Priorizada de Contatos do Dia */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#0F4C81]" />
                  Fila Priorizada de Cobrança (Ordem Sugerida pela IA)
                </h4>
                <span className="text-xs text-slate-500">
                  Total de {alertasDoDia.length} devedor(es) com análise de próximo passo
                </span>
              </div>

              {alertasDoDia.length === 0 ? (
                <Card className="border-[#E5E9F0] bg-white">
                  <CardContent className="py-12 text-center text-slate-400 text-xs">
                    <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                    Parabéns! Nenhum devedor com pendência de contato prioritário no momento.
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {alertasDoDia.map((alerta, idx) => {
                    const dev = alerta.devedor
                    const sug = alerta.sugestao

                    return (
                      <Card
                        key={dev.id}
                        className={cn(
                          'border bg-white shadow-xs transition-all hover:shadow-md',
                          sug.prioridade === 'alta'
                            ? 'border-l-4 border-l-rose-500 border-slate-200'
                            : sug.prioridade === 'media'
                              ? 'border-l-4 border-l-amber-500 border-slate-200'
                              : 'border-l-4 border-l-blue-500 border-slate-200',
                        )}
                      >
                        <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                          {/* Coluna 1: Dados do devedor e atraso */}
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold text-slate-400">
                                #{idx + 1}
                              </span>
                              <span
                                className="font-bold text-sm text-slate-800 hover:text-[#0F4C81] cursor-pointer"
                                onClick={() => handleAbrirFichaDevedor(dev)}
                              >
                                {dev.nome}
                              </span>
                              <Badge variant="outline" className="text-[10px]">
                                {dev.tipo}
                              </Badge>
                              <Badge className="bg-slate-100 text-slate-700 text-[10px] font-medium border-slate-200">
                                {dev.setor}
                              </Badge>

                              <Badge
                                className={cn(
                                  'text-[10px] font-extrabold',
                                  sug.prioridade === 'alta'
                                    ? 'bg-rose-500 text-white'
                                    : sug.prioridade === 'media'
                                      ? 'bg-amber-500 text-white'
                                      : 'bg-blue-600 text-white',
                                )}
                              >
                                Prioridade {sug.prioridade.toUpperCase()} ({sug.scorePrioridade}{' '}
                                pts)
                              </Badge>

                              {sug.deveCobrarHoje && (
                                <Badge className="bg-emerald-600 text-white font-bold text-[10px] animate-pulse">
                                  Contatar Hoje
                                </Badge>
                              )}
                            </div>

                            <p className="text-xs text-slate-500">
                              {dev.descricao_divida ? `${dev.descricao_divida} • ` : ''}
                              Vencimento:{' '}
                              {dev.data_vencimento ? formatarData(dev.data_vencimento) : '-'} (
                              <strong className="text-rose-600">
                                {alerta.diasAtraso} dias de atraso
                              </strong>
                              )
                              {dev.telefone || dev.whatsapp
                                ? ` • Tel: ${dev.whatsapp || dev.telefone}`
                                : ''}
                            </p>

                            {/* Sugestão da IA em destaque */}
                            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700">
                              <div className="flex items-center gap-1.5">
                                <Sparkles className="h-3.5 w-3.5 text-[#00A3A1] shrink-0" />
                                <span className="font-semibold">Próximo Passo Sugerido:</span>
                                <span>{sug.proximoPassoTexto}</span>
                              </div>
                              <span className="text-slate-300 hidden sm:inline">|</span>
                              <div className="text-[11px] text-slate-500">
                                {sug.motivoJustificativa}
                              </div>
                            </div>
                          </div>

                          {/* Coluna 2: Valor e Ações */}
                          <div className="flex flex-row lg:flex-col items-center lg:items-end justify-between lg:justify-center gap-3 shrink-0 pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                            <div className="lg:text-right">
                              <span className="text-[10px] font-semibold text-slate-400 uppercase block">
                                Valor em Aberto
                              </span>
                              <span className="text-lg font-black text-rose-600">
                                {formatarMoeda(alerta.valorEmAberto)}
                              </span>
                              <span className="text-[10px] text-slate-400 block">
                                {sug.historicoContatosTotal} contato(s) registrado(s)
                              </span>
                            </div>

                            <div className="flex items-center gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleAbrirFichaDevedor(dev)}
                                className="h-8 text-xs border-slate-200 text-slate-700 hover:bg-slate-50"
                                title="Ver histórico completo de contatos na ficha"
                              >
                                <History className="h-3.5 w-3.5 mr-1 text-slate-500" />
                                Histórico
                              </Button>

                              <Button
                                size="sm"
                                onClick={() => handleAbrirCobrancaInteligente(dev)}
                                className="h-8 text-xs bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-semibold shadow-xs"
                              >
                                <MessageSquare className="h-3.5 w-3.5 mr-1 text-[#00A3A1]" />
                                Cobrar Agora
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================
            ABA 1: CADASTRO DE DEVEDORES (CRUD COMPLETO)
            ======================================================== */}
        {abaAtiva === 'cadastro' && (
          <div className="space-y-4 mt-4">
            {/* Barra de Filtros do Cadastro */}
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="relative md:col-span-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Buscar por nome, documento, e-mail..."
                      value={buscaCadastro}
                      onChange={(e) => setBuscaCadastro(e.target.value)}
                      className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
                    />
                  </div>

                  <div>
                    <Select value={filtroTipoCadastro} onValueChange={setFiltroTipoCadastro}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Tipo de devedor" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Tipos
                        </SelectItem>
                        {TIPOS_DEVEDOR.map((t) => (
                          <SelectItem key={t} value={t} className="text-xs">
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Select value={filtroSetorCadastro} onValueChange={setFiltroSetorCadastro}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Setor de origem" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Setores
                        </SelectItem>
                        {SETORES_DEVEDOR.map((s) => (
                          <SelectItem key={s} value={s} className="text-xs">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Select value={filtroStatusCadastro} onValueChange={setFiltroStatusCadastro}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Status da dívida" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Status
                        </SelectItem>
                        {STATUS_DEVEDOR.map((st) => (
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

            {/* Tabela de Devedores */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-left min-w-[140px]">Devedor</th>
                      <th className="py-2.5 px-3 text-left w-28">Tipo & Documento</th>
                      <th className="py-2.5 px-3 text-left w-28">Setor / Centro Custo</th>
                      <th className="py-2.5 px-3 text-left w-32">Contato</th>
                      <th className="py-2.5 px-3 text-right w-24 whitespace-nowrap">Valor Total</th>
                      <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">Em Aberto</th>
                      <th className="py-2.5 px-3 text-center w-24">Vencimento</th>
                      <th className="py-2.5 px-3 text-center w-24">Status</th>
                      <th className="py-2.5 px-3 text-right w-44">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {devedoresFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400">
                          Nenhum devedor encontrado com os filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      devedoresFiltrados.map((d) => (
                        <tr key={d.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-2.5 px-3 font-semibold text-slate-800 break-words">
                            <div className="leading-snug">{d.nome}</div>
                            {d.descricao_divida && (
                              <span className="text-[11px] font-normal text-slate-400 block break-words">
                                {d.descricao_divida}
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant="outline"
                              className="text-[10px] font-medium mb-0.5 py-0"
                            >
                              {d.tipo}
                            </Badge>
                            <div className="text-[11px] text-slate-500 font-mono break-all">
                              {d.cpf_cnpj || 'Sem doc.'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-medium text-slate-700 block">{d.setor}</span>
                            <span className="text-[11px] text-slate-400 block truncate max-w-[120px]">
                              {d.centro_custo || '-'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <div>{d.whatsapp || d.telefone || '-'}</div>
                            {d.email && (
                              <div className="text-[11px] text-slate-400 truncate max-w-[120px]">
                                {d.email}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right text-slate-600 font-medium whitespace-nowrap">
                            {formatarMoeda(d.valor_total)}
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <span
                              className={cn(
                                'font-bold block',
                                d.valor_em_aberto > 0 ? 'text-rose-600' : 'text-emerald-600',
                              )}
                            >
                              {formatarMoeda(d.valor_em_aberto)}
                            </span>
                            <span className="text-[11px] text-slate-400">
                              {d.parcelas_em_aberto || 0} parc.
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-600 whitespace-nowrap">
                            {d.data_vencimento ? formatarData(d.data_vencimento) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <Badge className={badgeStatus(d.status)}>{d.status}</Badge>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleIniciarAcordo(d)}
                                disabled={d.valor_em_aberto <= 0}
                                className="h-7 px-1.5 text-[11px] text-[#0F4C81] hover:bg-blue-50 font-semibold shrink-0 disabled:opacity-40"
                                title={
                                  d.valor_em_aberto > 0
                                    ? 'Renegociar dívida (gerar parcelas RENEG)'
                                    : 'Sem dívida em aberto para renegociar'
                                }
                              >
                                <Handshake className="h-3.5 w-3.5 mr-1 text-[#0F4C81]" />
                                Renegociar
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleAbrirFichaDevedor(d)}
                                className="h-7 px-1.5 text-[11px] text-slate-600 hover:bg-slate-100 font-medium shrink-0"
                                title="Ficha do Devedor: Linha do tempo e histórico cronológico completo"
                              >
                                <History className="h-3.5 w-3.5 mr-1 text-slate-500" />
                                Histórico
                              </Button>

                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => handleAbrirCobrancaInteligente(d)}
                                className="h-7 px-1.5 text-[11px] text-emerald-700 hover:bg-emerald-50 font-semibold shrink-0"
                                title="Cobrança Inteligente: 3 tons, PDF e sugestão de IA"
                              >
                                <MessageSquare className="h-3.5 w-3.5 mr-1 text-emerald-600" />
                                Cobrar
                              </Button>

                              {d.valor_em_aberto > 0 && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Quitar dívida"
                                  onClick={() => handleQuitarRapido(d)}
                                  className="h-7 w-7 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Editar devedor"
                                onClick={() => handleEditar(d)}
                                className="h-7 w-7 text-slate-500 hover:text-[#0F4C81] hover:bg-slate-100 shrink-0"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Excluir devedor"
                                onClick={() => setItemParaExcluir(d)}
                                className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 shrink-0"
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
          </div>
        )}

        {/* ========================================================
            ABA 2: LISTA AUTOMÁTICA DE INADIMPLENTES
            ======================================================== */}
        {abaAtiva === 'inadimplentes' && (
          <div className="space-y-4 mt-4">
            {/* Barra de Filtros de Inadimplência */}
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  {/* Busca textual */}
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Buscar devedor ou descrição..."
                      value={buscaInadimplente}
                      onChange={(e) => setBuscaInadimplente(e.target.value)}
                      className="pl-9 text-xs bg-slate-50 border-[#E5E9F0] h-9"
                    />
                  </div>

                  {/* Filtro por Setor */}
                  <div>
                    <Select
                      value={filtroSetorInadimplente}
                      onValueChange={setFiltroSetorInadimplente}
                    >
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Setor de origem" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Setores
                        </SelectItem>
                        {SETORES_DEVEDOR.map((s) => (
                          <SelectItem key={s} value={s} className="text-xs">
                            {s}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Filtro por Tipo */}
                  <div>
                    <Select
                      value={filtroTipoInadimplente}
                      onValueChange={setFiltroTipoInadimplente}
                    >
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Tipo de devedor" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Tipos
                        </SelectItem>
                        {TIPOS_DEVEDOR.map((t) => (
                          <SelectItem key={t} value={t} className="text-xs">
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Filtro por Centro de Custo */}
                  <div>
                    <Select value={filtroCentroCusto} onValueChange={setFiltroCentroCusto}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Centro de custo" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Centros de Custo
                        </SelectItem>
                        {centrosDeCustoDisponiveis.map((cc) => (
                          <SelectItem key={cc} value={cc} className="text-xs">
                            {cc}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Filtro por Faixa de Atraso */}
                  <div>
                    <Select
                      value={filtroFaixaAtraso}
                      onValueChange={(v) => setFiltroFaixaAtraso(v as FaixaAtraso)}
                    >
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Faixa de atraso" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todas" className="text-xs">
                          Todas as faixas
                        </SelectItem>
                        <SelectItem value="1-15" className="text-xs">
                          1 a 15 dias de atraso
                        </SelectItem>
                        <SelectItem value="16-30" className="text-xs">
                          16 a 30 dias de atraso
                        </SelectItem>
                        <SelectItem value="31-60" className="text-xs">
                          31 a 60 dias de atraso
                        </SelectItem>
                        <SelectItem value="60+" className="text-xs">
                          Acima de 60 dias (crítico)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Linha de Ordenação e Totalizador Rápido */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-100 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-500 font-medium">Ordenar por:</span>
                    <Select
                      value={ordenacaoInadimplente}
                      onValueChange={(v) => setOrdenacaoInadimplente(v as OrdenacaoInadimplente)}
                    >
                      <SelectTrigger className="w-[190px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="dias_desc" className="text-xs">
                          Maior atraso (dias)
                        </SelectItem>
                        <SelectItem value="dias_asc" className="text-xs">
                          Menor atraso (dias)
                        </SelectItem>
                        <SelectItem value="valor_desc" className="text-xs">
                          Maior valor em aberto
                        </SelectItem>
                        <SelectItem value="valor_asc" className="text-xs">
                          Menor valor em aberto
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-slate-500">
                      Exibindo <strong>{totalInadimplentesExibidos}</strong> devedores em atraso
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="text-rose-600 font-bold">
                      Total: {formatarMoeda(valorTotalInadimplenciaExibida)}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabela de Inadimplentes */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-rose-50/60 border-b border-[#E5E9F0] text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3 text-left min-w-[150px]">Devedor Inadimplente</th>
                      <th className="py-2.5 px-3 text-left w-28">Tipo & CPF/CNPJ</th>
                      <th className="py-2.5 px-3 text-left w-28">Setor / Centro de Custo</th>
                      <th className="py-2.5 px-3 text-center w-28">Dias de Atraso</th>
                      <th className="py-2.5 px-3 text-center w-24">Vencimento</th>
                      <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">
                        Valor em Aberto
                      </th>
                      <th className="py-2.5 px-3 text-left w-32">Contato</th>
                      <th className="py-2.5 px-3 text-right w-36">Ações de Cobrança</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inadimplentesFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          Nenhum devedor em atraso localizado para os filtros informados.
                        </td>
                      </tr>
                    ) : (
                      inadimplentesFiltrados.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-rose-50/20 transition-colors border-l-4 border-l-rose-500"
                        >
                          <td className="py-2.5 px-3 break-words">
                            <span className="font-bold text-slate-800 block leading-snug">
                              {item.nome}
                            </span>
                            <span className="text-[11px] text-slate-500 block break-words">
                              {item.descricao}
                            </span>
                          </td>
                          <td className="py-2.5 px-3">
                            <Badge
                              variant="outline"
                              className="text-[10px] font-medium mb-0.5 py-0"
                            >
                              {item.tipo}
                            </Badge>
                            <div className="text-[11px] text-slate-500 font-mono break-all">
                              {item.cpf_cnpj || 'Sem doc.'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="font-semibold text-slate-700 block">{item.setor}</span>
                            <span className="text-[11px] text-slate-400 block truncate max-w-[120px]">
                              {item.centro_custo || 'Geral'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            {badgeDiasAtraso(item.diasAtraso)}
                          </td>
                          <td className="py-2.5 px-3 text-center text-slate-600 font-medium whitespace-nowrap">
                            {item.data_vencimento ? formatarData(item.data_vencimento) : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black text-rose-600 whitespace-nowrap text-xs sm:text-sm">
                            {formatarMoeda(item.valor_em_aberto)}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">
                            <div>{item.whatsapp || item.telefone || '-'}</div>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap">
                            <div className="flex items-center justify-end gap-1">
                              {item.registroOriginalDevedor && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      handleIniciarAcordo(item.registroOriginalDevedor!)
                                    }
                                    className="text-xs h-7 px-2 text-[#0F4C81] border-blue-200 hover:bg-blue-50 shrink-0 font-medium"
                                    title="Renegociar dívida em atraso (Módulo RENEG)"
                                  >
                                    <Handshake className="h-3 w-3 mr-1 text-[#0F4C81]" />
                                    Renegociar
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      handleAbrirFichaDevedor(item.registroOriginalDevedor!)
                                    }
                                    className="text-xs h-7 px-2 text-slate-600 border-slate-200 hover:bg-slate-50 shrink-0"
                                    title="Ver linha do tempo de contatos anteriores"
                                  >
                                    <History className="h-3 w-3 mr-1 text-slate-500" />
                                    Histórico
                                  </Button>
                                </>
                              )}
                              <Button
                                size="sm"
                                onClick={() => handleAbrirCobrancaInteligente(item)}
                                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs h-7 px-2.5 font-semibold shadow-xs shrink-0"
                                title="Abrir painel inteligente de cobrança com os 3 tons, PDF de notificação e registro da resposta"
                              >
                                <Sparkles className="h-3 w-3 mr-1 text-[#00A3A1]" />
                                Cobrar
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
          </div>
        )}
      </Tabs>

      {/* ========================================================
          MODAL DE CRUD: NOVO / EDITAR DEVEDOR
          ======================================================== */}
      <Dialog open={modalAberto} onOpenChange={setModalAberto}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-white border-[#E5E9F0]">
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-[#1F3864]">
              {itemEmEdicao ? 'Editar Devedor' : 'Novo Devedor'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-500">
              Cadastre as informações da dívida para cobrança, controle de setor e centro de custo.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvar} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">
                  Nome / Razão Social *
                </Label>
                <Input
                  required
                  placeholder="Nome do aluno, cliente PJ/PF ou fornecedor"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Tipo de Devedor *</Label>
                <Select
                  value={formTipo}
                  onValueChange={(val) => {
                    const novoTipo = val as TipoDevedor
                    setFormTipo(novoTipo)
                    if (formCpfCnpj) {
                      setFormCpfCnpj(formatarDocumento(formCpfCnpj, novoTipo))
                    }
                  }}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs bg-white border-[#E5E9F0]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {TIPOS_DEVEDOR.map((t) => (
                      <SelectItem key={t} value={t} className="text-xs">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">CPF ou CNPJ</Label>
                <Input
                  placeholder={formTipo === 'Cliente PJ' ? '00.000.000/0000-00' : '000.000.000-00'}
                  value={formCpfCnpj}
                  onChange={(e) => setFormCpfCnpj(formatarDocumento(e.target.value, formTipo))}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Telefone</Label>
                <Input
                  placeholder="(61) 3344-5566"
                  value={formTelefone}
                  onChange={(e) => setFormTelefone(formatarTelefone(e.target.value))}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">WhatsApp</Label>
                <Input
                  placeholder="(61) 98765-4321"
                  value={formWhatsapp}
                  onChange={(e) => setFormWhatsapp(formatarTelefone(e.target.value))}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">E-mail</Label>
                <Input
                  type="email"
                  placeholder="contato@empresa.com.br"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Setor de Origem *</Label>
                <Select
                  value={formSetor}
                  onValueChange={(val) => setFormSetor(val as SetorDevedor)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs bg-white border-[#E5E9F0]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {SETORES_DEVEDOR.map((s) => (
                      <SelectItem key={s} value={s} className="text-xs">
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Centro de Custo</Label>
                <Input
                  placeholder="Ex: Turma Inglês, Honorários, e-CNPJ"
                  value={formCentroCusto}
                  onChange={(e) => setFormCentroCusto(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">Descrição da Dívida</Label>
                <Input
                  placeholder="Ex: Mensalidades em atraso, honorários competência 08/2026..."
                  value={formDescricaoDivida}
                  onChange={(e) => setFormDescricaoDivida(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Valor Total (R$) *</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0,00"
                  value={formValorTotal}
                  onChange={(e) => {
                    const v = e.target.value === '' ? '' : Number(e.target.value)
                    setFormValorTotal(v)
                    if (formValorEmAberto === '' || formValorEmAberto === formValorTotal) {
                      setFormValorEmAberto(v)
                    }
                  }}
                  className="mt-1 h-9 text-xs font-semibold"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">
                  Valor em Aberto (R$) *
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  placeholder="0,00"
                  value={formValorEmAberto}
                  onChange={(e) =>
                    setFormValorEmAberto(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="mt-1 h-9 text-xs font-bold text-rose-600"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Parcelas em Aberto</Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="1"
                  value={formParcelasEmAberto}
                  onChange={(e) =>
                    setFormParcelasEmAberto(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Data de Vencimento</Label>
                <Input
                  type="date"
                  value={formDataVencimento}
                  onChange={(e) => setFormDataVencimento(e.target.value)}
                  className="mt-1 h-9 text-xs"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-700">Status *</Label>
                <Select
                  value={formStatus}
                  onValueChange={(val) => setFormStatus(val as StatusDevedor)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs bg-white border-[#E5E9F0]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-white">
                    {STATUS_DEVEDOR.map((st) => (
                      <SelectItem key={st} value={st} className="text-xs">
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-700">Observações</Label>
                <Textarea
                  placeholder="Histórico de contato, promessa de pagamento, acordos..."
                  value={formObservacao}
                  onChange={(e) => setFormObservacao(e.target.value)}
                  className="mt-1 text-xs resize-none"
                  rows={2}
                />
              </div>
            </div>

            <DialogFooter className="pt-2 border-t border-[#E5E9F0]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setModalAberto(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvando}
                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-semibold px-4"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : itemEmEdicao ? (
                  'Atualizar Devedor'
                ) : (
                  'Cadastrar Devedor'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Alerta de confirmação para exclusão */}
      <AlertDialog
        open={Boolean(itemParaExcluir)}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-white border-[#E5E9F0]">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base text-slate-800">
              Confirmar exclusão
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-500">
              Deseja realmente remover o devedor <strong>{itemParaExcluir?.nome}</strong> da base de
              dados? Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusao}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal Reusado de Aviso de Cobrança */}
      <AvisoCobrancaModal
        open={avisoModalAberto}
        onOpenChange={setAvisoModalAberto}
        contaPrincipal={avisoContaFake}
        cliente={avisoClienteFake}
      />

      {/* Modal Inteligente de Cobrança (3 Tons, Notificação Extrajudicial em PDF, IA e Resposta) */}
      <CobrancaInteligenteModal
        open={modalInteligenteAberto}
        onOpenChange={setModalInteligenteAberto}
        devedor={devedorParaCobrar}
        historicoGlobal={historicoGlobal}
        onHistoricoAtualizado={carregarDados}
      />

      {/* Modal da Ficha do Devedor com Linha do Tempo Cronológica Completa */}
      <FichaDevedorHistoricoModal
        open={modalFichaAberto}
        onOpenChange={setModalFichaAberto}
        devedor={devedorParaFicha}
        onAtualizado={carregarDados}
        onRenegociar={handleIniciarAcordo}
      />

      {/* Modal de Acordo de Renegociação (RENEG) */}
      <NovoAcordoModal
        open={modalAcordoAberto}
        onOpenChange={setModalAcordoAberto}
        devedor={devedorParaAcordo}
        onAcordoCriado={carregarDados}
      />
    </div>
  )
}
