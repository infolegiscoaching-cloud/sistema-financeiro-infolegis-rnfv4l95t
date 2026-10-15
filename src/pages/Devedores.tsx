import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  Search,
  MessageSquare,
  AlertTriangle,
  Clock,
  CheckCircle2,
  Filter,
  DollarSign,
  RefreshCw,
  Loader2,
  GraduationCap,
  Handshake,
  History,
  Check,
  Calendar,
  CalendarClock,
  FileText,
  Sparkles,
  ArrowUpRight,
  Calculator,
  Megaphone,
  ShieldCheck,
  Building2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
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
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { devedoresService, type DevedorInput } from '@/services/devedores'
import { contasReceberService } from '@/services/financeiro'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { obterStatusConta } from '@/utils/statusConta'
import { clientesService } from '@/services/clientes'
import { contasService } from '@/services/contas'
import { recibosService } from '@/services/recibos'
import { calcularValorReciboContaReceber } from '@/services/recibosRegras'
import { AvisoCobrancaModal } from '@/components/AvisoCobrancaModal'
import { CobrancaInteligenteModal } from '@/components/CobrancaInteligenteModal'
import { FichaDevedorHistoricoModal } from '@/components/FichaDevedorHistoricoModal'
import { ModalHistoricoCliente } from '@/components/ModalHistoricoCliente'
import { NovoAcordoModal } from '@/components/NovoAcordoModal'
import { ReciboModal } from '@/components/ReciboModal'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { PeriodoFilterPopover } from '@/components/PeriodoFilterPopover'
import { cobrancasHistoricoService } from '@/services/cobrancasHistorico'
import { analisarDevedorComIA, type AlertaCobrancaDia } from '@/services/iaCobranca'
import {
  formatarMoeda,
  formatarData,
  TIPOS_DEVEDOR,
  SETORES_DEVEDOR,
  STATUS_DEVEDOR,
  SETORES,
  TIPOS_PAGAMENTO,
  type Devedor,
  type TipoDevedor,
  type SetorDevedor,
  type StatusDevedor,
  type ContaReceber,
  type Cliente,
  type ContaBancaria,
  type Recibo,
  type CobrancaHistoricoItem,
  type Setor,
  type TipoPagamentoReceber,
} from '@/types/financeiro'
import { cn } from '@/lib/utils'
import { calcularUrgenciaConta, obterHojeLocalIso } from '@/utils/datasFinanceiras'

// Faixas de vencimento de contas a receber
type FaixaVencimentoConta = 'todas' | 'vencidas' | 'vencendo_7' | 'vencendo_15' | 'futuras'
type AbaPrincipal = 'devedores' | 'faixas' | 'inteligente'

interface UrgenciaConta {
  dias: number
  diasAbs: number
  nivel: 'vencida' | 'hoje' | 'urgente_7' | 'alerta_15' | 'futura'
  textoBadge: string
  corClass: string
  badgeClass: string
  rowBorderClass: string
}

export default function DevedoresECobrancas() {
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const { currentOption, selectedMonth } = useMonthFilter()
  const { setores, setoresLista, obterNomeSetor, obterCorSetor } = useConfiguracoes()

  // Filtro de Período nos Devedores
  const [modoPeriodoDevedor, setModoPeriodoDevedor] = useState<'mes' | 'intervalo'>('mes')
  const [apenasMesDevedor, setApenasMesDevedor] = useState(false)
  const [dataInicioDevedor, setDataInicioDevedor] = useState('')
  const [dataFimDevedor, setDataFimDevedor] = useState('')

  // Dados centrais
  const [devedores, setDevedores] = useState<Devedor[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([])
  const [historicoGlobal, setHistoricoGlobal] = useState<CobrancaHistoricoItem[]>([])
  const [loading, setLoading] = useState(true)
  const [atualizando, setAtualizando] = useState(false)

  // Aba ativa: 'devedores' (único por pessoa), 'faixas' (classificação por vencimento), 'inteligente' (IA / Alertas)
  const tabParam = searchParams.get('tab')
  const [abaAtiva, setAbaAtiva] = useState<AbaPrincipal>(
    tabParam === 'faixas' ? 'faixas' : tabParam === 'inteligente' ? 'inteligente' : 'devedores',
  )

  useEffect(() => {
    if (tabParam === 'faixas' && abaAtiva !== 'faixas') {
      setAbaAtiva('faixas')
    } else if (tabParam === 'inteligente' && abaAtiva !== 'inteligente') {
      setAbaAtiva('inteligente')
    } else if (!tabParam && abaAtiva !== 'devedores') {
      setAbaAtiva('devedores')
    }
  }, [tabParam, abaAtiva])

  const mudarAba = (novaAba: AbaPrincipal) => {
    setAbaAtiva(novaAba)
    if (novaAba === 'faixas') {
      setSearchParams({ tab: 'faixas' })
    } else if (novaAba === 'inteligente') {
      setSearchParams({ tab: 'inteligente' })
    } else {
      setSearchParams({})
    }
  }

  // Filtros da aba DEVEDORES (único por pessoa)
  const buscaParam = searchParams.get('busca') || searchParams.get('cliente') || ''
  const [buscaDevedor, setBuscaDevedor] = useState(buscaParam)

  // Sincroniza buscaDevedor caso a URL mude com ?busca=...
  useEffect(() => {
    if (buscaParam && buscaParam !== buscaDevedor) {
      setBuscaDevedor(buscaParam)
    }
  }, [buscaParam])
  const [filtroTipoDevedor, setFiltroTipoDevedor] = useState<string>('todos')
  const [filtroSetorDevedor, setFiltroSetorDevedor] = useState<string>('todos')
  const [filtroStatusDevedor, setFiltroStatusDevedor] = useState<string>('todos')

  // Filtros da aba FAIXAS DE VENCIMENTO
  const [faixaVencimento, setFaixaVencimento] = useState<FaixaVencimentoConta>('todas')
  const [buscaContas, setBuscaContas] = useState('')
  const [filtroSetorContas, setFiltroSetorContas] = useState<string>('todos')
  const [filtroClienteContas, setFiltroClienteContas] = useState<string>('todos')
  const [dataInicioContas, setDataInicioContas] = useState('')
  const [dataFimContas, setDataFimContas] = useState('')

  // Modais de CRUD Devedor
  const [modalDevedorAberto, setModalDevedorAberto] = useState(false)
  const [devedorEmEdicao, setDevedorEmEdicao] = useState<Devedor | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<Devedor | null>(null)
  const [salvandoDevedor, setSalvandoDevedor] = useState(false)

  // Formulário de Devedor
  const [formNome, setFormNome] = useState('')
  const [formTipo, setFormTipo] = useState<TipoDevedor>('Cliente PJ')
  const [formCpfCnpj, setFormCpfCnpj] = useState('')
  const [formTelefone, setFormTelefone] = useState('')
  const [formWhatsapp, setFormWhatsapp] = useState('')
  const [formConsentimentoWhatsapp, setFormConsentimentoWhatsapp] = useState(false)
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

  // Modais de Cobrança / Ação
  const [modalInteligenteAberto, setModalInteligenteAberto] = useState(false)
  const [devedorParaCobrar, setDevedorParaCobrar] = useState<Devedor | null>(null)

  const [modalFichaAberto, setModalFichaAberto] = useState(false)
  const [devedorParaFicha, setDevedorParaFicha] = useState<Devedor | null>(null)

  // Modal de Histórico Geral do Cliente (com resumo de parcelas e contratos)
  const [clienteHistorico, setClienteHistorico] = useState<Cliente | null>(null)
  const [modalHistoricoClienteAberto, setModalHistoricoClienteAberto] = useState(false)

  const [modalAcordoAberto, setModalAcordoAberto] = useState(false)
  const [devedorParaAcordo, setDevedorParaAcordo] = useState<Devedor | null>(null)

  // Modal Aviso de Cobrança para conta individual
  const [avisoModalAberto, setAvisoModalAberto] = useState(false)
  const [avisoContaPrincipal, setAvisoContaPrincipal] = useState<ContaReceber | null>(null)
  const [avisoPendenciasCliente, setAvisoPendenciasCliente] = useState<ContaReceber[]>([])
  const [avisoCliente, setAvisoCliente] = useState<Cliente | null>(null)

  // Modal Recebimento/Baixa imediata
  const [modalReceberAberto, setModalReceberAberto] = useState(false)
  const [contaParaReceber, setContaParaReceber] = useState<ContaReceber | null>(null)
  const [valorRecebidoModal, setValorRecebidoModal] = useState('')
  const [dataRecebimentoModal, setDataRecebimentoModal] = useState('')
  const [contaBancariaModalId, setContaBancariaModalId] = useState('nenhuma')
  const [tipoPagamentoModal, setTipoPagamentoModal] = useState<TipoPagamentoReceber>('pix')
  const [gerarReciboAoReceber, setGerarReciboAoReceber] = useState(true)
  const [salvandoRecebimento, setSalvandoRecebimento] = useState(false)

  // Desconto / Juros no Recebimento
  const [tipoAjusteModal, setTipoAjusteModal] = useState<'nenhum' | 'desconto' | 'juros'>('nenhum')
  const [modoAjusteModal, setModoAjusteModal] = useState<'reais' | 'percentual'>('reais')
  const [valorAjusteInputModal, setValorAjusteInputModal] = useState<string>('')
  const [editouValorManual, setEditouValorManual] = useState<boolean>(false)

  // Modal Recibo
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Proteção contra descarte de alterações não salvas
  const [confirmarDescarteDevedorAberto, setConfirmarDescarteDevedorAberto] = useState(false)
  const [confirmarDescarteReceberAberto, setConfirmarDescarteReceberAberto] = useState(false)

  const isDevedorDirty = useMemo(() => {
    if (!modalDevedorAberto) return false
    if (!devedorEmEdicao) {
      return Boolean(
        formNome.trim() ||
        formCpfCnpj.trim() ||
        formTelefone.trim() ||
        formWhatsapp.trim() ||
        formEmail.trim() ||
        formCentroCusto.trim() ||
        formDescricaoDivida.trim() ||
        formValorTotal !== '' ||
        formValorEmAberto !== '' ||
        formObservacao.trim(),
      )
    }
    return (
      formNome.trim() !== (devedorEmEdicao.nome || '').trim() ||
      formTipo !== devedorEmEdicao.tipo ||
      formCpfCnpj.trim() !== (devedorEmEdicao.cpf_cnpj || '').trim() ||
      formTelefone.trim() !== (devedorEmEdicao.telefone || '').trim() ||
      formWhatsapp.trim() !== (devedorEmEdicao.whatsapp || '').trim() ||
      formEmail.trim() !== (devedorEmEdicao.email || '').trim() ||
      formSetor !== devedorEmEdicao.setor ||
      formCentroCusto.trim() !== (devedorEmEdicao.centro_custo || '').trim() ||
      formDescricaoDivida.trim() !== (devedorEmEdicao.descricao_divida || '').trim() ||
      Number(formValorTotal) !== Number(devedorEmEdicao.valor_total) ||
      Number(formValorEmAberto) !== Number(devedorEmEdicao.valor_em_aberto) ||
      Number(formParcelasEmAberto) !== Number(devedorEmEdicao.parcelas_em_aberto) ||
      formStatus !== devedorEmEdicao.status ||
      formObservacao.trim() !== (devedorEmEdicao.observacoes || '').trim()
    )
  }, [
    modalDevedorAberto,
    devedorEmEdicao,
    formNome,
    formTipo,
    formCpfCnpj,
    formTelefone,
    formWhatsapp,
    formEmail,
    formSetor,
    formCentroCusto,
    formDescricaoDivida,
    formValorTotal,
    formValorEmAberto,
    formParcelasEmAberto,
    formStatus,
    formObservacao,
  ])

  const isReceberDirty = useMemo(() => {
    if (!modalReceberAberto || !contaParaReceber) return false
    return editouValorManual || tipoAjusteModal !== 'nenhum' || valorAjusteInputModal !== ''
  }, [
    modalReceberAberto,
    contaParaReceber,
    editouValorManual,
    tipoAjusteModal,
    valorAjusteInputModal,
  ])

  const tentarFecharModalDevedor = () => {
    if (isDevedorDirty) {
      setConfirmarDescarteDevedorAberto(true)
    } else {
      setModalDevedorAberto(false)
    }
  }

  const tentarFecharModalReceber = () => {
    if (isReceberDirty) {
      setConfirmarDescarteReceberAberto(true)
    } else {
      setModalReceberAberto(false)
    }
  }

  // Carregar dados principais de devedores e contas
  const carregarDados = useCallback(
    async (forcarParam?: unknown) => {
      const forcar = typeof forcarParam === 'boolean' ? forcarParam : false
      setAtualizando(true)
      try {
        const [listaDevedores, listaReceber, listaClientes, listaContas, listaHistorico] =
          await Promise.all([
            devedoresService.listar({ sort: '-created' }, forcar),
            contasReceberService.listar({
              filter: "status = 'pendente'",
              sort: 'data_vencimento',
            }),
            clientesService.listar(),
            contasService.listar(),
            cobrancasHistoricoService.listar({ limit: 150 }),
          ])

        setDevedores(listaDevedores)
        setContasReceber(listaReceber)
        setClientes(listaClientes)
        setContasBancarias(listaContas)
        setHistoricoGlobal(listaHistorico)
      } catch (err) {
        console.error('Erro ao carregar dados de devedores e cobranças:', err)
        toast({
          title: 'Erro ao carregar dados',
          description: 'Não foi possível buscar a lista de devedores e cobranças.',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
        setAtualizando(false)
      }
    },
    [toast],
  )

  // Ação manual de sincronização no servidor em lote
  const handleSincronizarServidor = useCallback(async () => {
    setAtualizando(true)
    try {
      const res = await devedoresService.sincronizarEmLote()
      toast({
        title: 'Sincronização concluída',
        description: `Servidor processou ${res.totalProcessado} registros (${res.criados} novos, ${res.atualizados} atualizados).`,
      })
      await carregarDados(true)
    } catch (err) {
      console.error('Erro ao sincronizar devedores em lote no servidor:', err)
      toast({
        title: 'Erro na sincronização',
        description: 'Não foi possível sincronizar devedores no servidor.',
        variant: 'destructive',
      })
      await carregarDados()
    } finally {
      setAtualizando(false)
    }
  }, [carregarDados, toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Debounce de 400ms para múltiplos eventos realtime disparados quase simultaneamente
  const debounceRealtimeRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const handleRealtimeNotificacao = useCallback(() => {
    if (debounceRealtimeRef.current) {
      clearTimeout(debounceRealtimeRef.current)
    }
    debounceRealtimeRef.current = setTimeout(() => {
      carregarDados(true)
    }, 400)
  }, [carregarDados])

  useEffect(() => {
    return () => {
      if (debounceRealtimeRef.current) {
        clearTimeout(debounceRealtimeRef.current)
      }
    }
  }, [])

  // Realtime updates
  useRealtime<Devedor>('devedores', handleRealtimeNotificacao)
  useRealtime<ContaReceber>('contas_receber', handleRealtimeNotificacao)
  useRealtime<CobrancaHistoricoItem>('cobrancas_historico', handleRealtimeNotificacao)
  useRealtime<Cliente>('clientes', handleRealtimeNotificacao)

  // Formatador de documento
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

  const formatarTelefone = (val: string) => {
    const raw = val.replace(/\D/g, '').slice(0, 11)
    if (raw.length > 10) return raw.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
    if (raw.length > 6) return raw.replace(/^(\d{2})(\d{4})(\d{0,4})$/, '($1) $2-$3')
    if (raw.length > 2) return raw.replace(/^(\d{2})(\d{0,5})$/, '($1) $2')
    return raw
  }

  // Cálculo de Urgência por Vencimento para contas individuais usando helper infalível
  const calcularUrgencia = useCallback((dataStr?: string): UrgenciaConta => {
    const urg = calcularUrgenciaConta(dataStr)
    return {
      dias: urg.dias,
      diasAbs: urg.diasAbs,
      nivel: urg.nivel,
      textoBadge:
        urg.dias < 0
          ? urg.diasAbs === 1
            ? '1 dia em atraso'
            : `${urg.diasAbs} dias em atraso`
          : urg.textoBadge,
      corClass: urg.corClass,
      badgeClass: urg.badgeClass,
      rowBorderClass: urg.rowBorderClass,
    }
  }, [])

  // Contas a receber enriquecidas com urgência
  const contasComUrgencia = useMemo(() => {
    return contasReceber
      .filter((r) => !r.origem_vale && r.tipo_lancamento !== 'estorno_vale')
      .map((r) => ({
        ...r,
        urgencia: calcularUrgencia(r.data_vencimento),
      }))
  }, [contasReceber, calcularUrgencia])

  // Contas por faixas de urgência
  const contasVencidas = useMemo(
    () => contasComUrgencia.filter((c) => c.urgencia.dias < 0),
    [contasComUrgencia],
  )
  const contasVenceHoje = useMemo(
    () => contasComUrgencia.filter((c) => c.urgencia.dias === 0),
    [contasComUrgencia],
  )
  const contasVencendo7Dias = useMemo(
    () => contasComUrgencia.filter((c) => c.urgencia.dias >= 0 && c.urgencia.dias <= 7),
    [contasComUrgencia],
  )
  const contasVencendo15Dias = useMemo(
    () => contasComUrgencia.filter((c) => c.urgencia.dias >= 0 && c.urgencia.dias <= 15),
    [contasComUrgencia],
  )
  const contasFuturas = useMemo(
    () => contasComUrgencia.filter((c) => c.urgencia.dias > 15),
    [contasComUrgencia],
  )

  // Totais financeiros das faixas
  const totalValorVencido = useMemo(
    () => contasVencidas.reduce((s, c) => s + Number(c.valor || 0), 0),
    [contasVencidas],
  )
  const totalValor7Dias = useMemo(
    () => contasVencendo7Dias.reduce((s, c) => s + Number(c.valor || 0), 0),
    [contasVencendo7Dias],
  )
  const totalValor15Dias = useMemo(
    () => contasVencendo15Dias.reduce((s, c) => s + Number(c.valor || 0), 0),
    [contasVencendo15Dias],
  )

  // Helper para verificar se uma data de vencimento está dentro do período configurado na tela de devedores
  const dentroDoPeriodoDevedores = useCallback(
    (dataVencimento?: string) => {
      // Se não estiver com filtro de período ativo (em modo mês e apenasMesDevedor === false), aceita tudo
      if (modoPeriodoDevedor === 'mes') {
        if (!apenasMesDevedor) return true
        if (!dataVencimento) return false
        return dataVencimento.slice(0, 10).startsWith(selectedMonth)
      } else {
        // Modo intervalo de datas
        if (!dataInicioDevedor && !dataFimDevedor) return true
        if (!dataVencimento) return false
        const dvIso = dataVencimento.slice(0, 10)
        if (dataInicioDevedor && dvIso < dataInicioDevedor) return false
        if (dataFimDevedor && dvIso > dataFimDevedor) return false
        return true
      }
    },
    [modoPeriodoDevedor, apenasMesDevedor, selectedMonth, dataInicioDevedor, dataFimDevedor],
  )

  // 1) DEVEDORES UNIFICADOS (um registro único por pessoa/devedor)
  // Reconcilia devedores com contas a receber para refletir valor total devido, valor em aberto e parcelas em aberto
  interface DevedorConsolidado {
    id: string
    nome: string
    tipo: TipoDevedor
    cpf_cnpj?: string
    telefone?: string
    whatsapp?: string
    email?: string
    setor: SetorDevedor
    centro_custo?: string
    descricao_divida?: string
    valor_total: number
    valor_em_aberto: number
    parcelas_em_aberto: number
    data_vencimento?: string
    dias_atraso: number
    status: StatusDevedor
    consentimento_whatsapp?: boolean
    devedorOriginal?: Devedor
    clienteOriginal?: Cliente
    totalContasVinculadas: number
    pausadoAte?: string
    motivoPausa?: string
  }

  const devedoresConsolidados = useMemo(() => {
    const hojeIso = obterHojeLocalIso()
    const map = new Map<string, DevedorConsolidado>()

    // Mapeamento de promessas de pagamento com data_proximo_contato no futuro
    const promessasMap = new Map<
      string,
      { dataIso: string; dataFormatada: string; motivo: string }
    >()
    for (const h of historicoGlobal) {
      if (!h.devedor || !h.data_proximo_contato) continue
      const dIso = h.data_proximo_contato.slice(0, 10)
      if (
        dIso > hojeIso &&
        (h.resultado === 'prometeu_pagar' ||
          h.resultado === 'pediu_prazo' ||
          h.resultado === 'contato_agendado' ||
          h.resultado === 'em_negociacao')
      ) {
        if (!promessasMap.has(h.devedor) || promessasMap.get(h.devedor)!.dataIso < dIso) {
          promessasMap.set(h.devedor, {
            dataIso: dIso,
            dataFormatada: formatarData(dIso),
            motivo:
              h.resultado === 'prometeu_pagar'
                ? 'Promessa de pagamento'
                : h.resultado === 'pediu_prazo'
                  ? 'Prazo solicitado'
                  : 'Próximo contato agendado',
          })
        }
      }
    }

    // Chave única para evitar qualquer duplicata: CPF/CNPJ limpo OU ID de cliente OU nome normalizado
    const obterChave = (nome: string, doc?: string, clienteId?: string) => {
      const docClean = (doc || '').replace(/\D/g, '')
      if (docClean.length >= 11) return `doc_${docClean}`
      if (clienteId) return `cli_${clienteId}`
      return `nome_${nome.trim().toLowerCase()}`
    }

    // 1. Devedores cadastrados
    devedores.forEach((d) => {
      const key = obterChave(d.nome, d.cpf_cnpj, d.origem_referencia_id)
      const urgDev = calcularUrgenciaConta(d.data_vencimento)
      const diasAtraso = urgDev.dias < 0 ? urgDev.diasAbs : 0

      // Normalização de status
      let stFinal: StatusDevedor = d.status
      if (Number(d.valor_em_aberto || 0) <= 0) {
        stFinal = 'Pago/Quitado'
      } else if (diasAtraso > 0 && d.status !== 'Negociando') {
        stFinal = 'Em atraso'
      }

      const prom = promessasMap.get(d.id)

      map.set(key, {
        id: d.id,
        nome: d.nome,
        tipo: d.tipo,
        cpf_cnpj: d.cpf_cnpj,
        telefone: d.telefone,
        whatsapp: d.whatsapp || d.telefone,
        email: d.email,
        setor: d.setor,
        centro_custo: d.centro_custo,
        descricao_divida: d.descricao_divida,
        valor_total: Number(d.valor_total || d.valor_em_aberto || 0),
        valor_em_aberto: Number(d.valor_em_aberto || 0),
        parcelas_em_aberto: Math.max(1, Number(d.parcelas_em_aberto || 1)),
        consentimento_whatsapp: d.consentimento_whatsapp,
        data_vencimento: d.data_vencimento,
        dias_atraso: diasAtraso,
        status: stFinal,
        devedorOriginal: d,
        totalContasVinculadas: 0,
        pausadoAte: prom?.dataFormatada,
        motivoPausa: prom?.motivo,
      })
    })

    // Pré-indexar contas no período em Set/Map O(M) para evitar N x M
    const docTemContaNoPeriodo = new Set<string>()
    const cliIdTemContaNoPeriodo = new Set<string>()
    const crIdNoPeriodo = new Set<string>()

    // 2. Acoplar/reconciliar com as contas a receber pendentes
    contasReceber.forEach((cr) => {
      if (cr.status !== 'pendente') return
      const valorConta =
        cr.saldo_restante !== null && cr.saldo_restante !== undefined
          ? Number(cr.saldo_restante)
          : Number(cr.valor || 0)
      if (valorConta <= 0) return

      const clienteObj = cr.expand?.cliente
      const nomeConta = clienteObj?.nome || cr.origem || cr.descricao || 'Cliente'
      const docConta = clienteObj?.cpf_cnpj
      const clienteId = cr.cliente || clienteObj?.id
      const key = obterChave(nomeConta, docConta, clienteId)

      const urgConta = calcularUrgenciaConta(cr.data_vencimento)
      const diasAtrasoConta = urgConta.dias < 0 ? urgConta.diasAbs : 0

      // Registrar índices do período
      if (dentroDoPeriodoDevedores(cr.data_vencimento)) {
        crIdNoPeriodo.add(`cr_${cr.id}`)
        if (clienteId) cliIdTemContaNoPeriodo.add(clienteId)
        const docCrClean = (docConta || '').replace(/\D/g, '')
        if (docCrClean.length >= 11) {
          docTemContaNoPeriodo.add(docCrClean)
        }
      }

      if (map.has(key)) {
        const item = map.get(key)!
        item.totalContasVinculadas += 1
        // Se a conta for mais antiga, atualiza o vencimento mais crítico
        if (
          cr.data_vencimento &&
          (!item.data_vencimento || cr.data_vencimento < item.data_vencimento)
        ) {
          item.data_vencimento = cr.data_vencimento
          item.dias_atraso = diasAtrasoConta
        }
        if (diasAtrasoConta > 0 && item.status !== 'Negociando' && item.valor_em_aberto > 0) {
          item.status = 'Em atraso'
        }
      } else {
        // Cria devedor único consolidado se ainda não existia na base de devedores
        let setorTraduzido: SetorDevedor = 'Contábil'
        if (cr.setor === 'cursos_treinamentos') setorTraduzido = 'Cursos e Treinamentos'
        else if (cr.setor === 'marketing') setorTraduzido = 'Marketing'
        else if (cr.setor === 'certificado_digital') setorTraduzido = 'Certificado Digital'

        let tipoTraduzido: TipoDevedor = 'Cliente PJ'
        if (clienteObj?.tipo === 'pf') tipoTraduzido = 'Cliente PF'
        else if (cr.curso) tipoTraduzido = 'Aluno'

        map.set(key, {
          id: `cr_${cr.id}`,
          nome: nomeConta,
          tipo: tipoTraduzido,
          cpf_cnpj: docConta,
          telefone: clienteObj?.telefone,
          whatsapp: clienteObj?.whatsapp || clienteObj?.telefone,
          email: clienteObj?.email,
          setor: setorTraduzido,
          centro_custo: cr.curso || 'Contas a Receber',
          descricao_divida: cr.descricao,
          valor_total: valorConta,
          valor_em_aberto: valorConta,
          parcelas_em_aberto: 1,
          data_vencimento: cr.data_vencimento,
          dias_atraso: diasAtrasoConta,
          status: diasAtrasoConta > 0 ? 'Em atraso' : 'Em aberto',
          clienteOriginal: clienteObj,
          totalContasVinculadas: 1,
        })
      }
    })

    // Regra do Ajuste 1: o devedor entra na lista se tiver ao menos uma parcela em aberto com vencimento dentro do período
    // O(1) lookup por Set
    return Array.from(map.values()).filter((item) => {
      const filtroAtivo =
        modoPeriodoDevedor === 'mes'
          ? apenasMesDevedor
          : Boolean(dataInicioDevedor || dataFimDevedor)

      if (!filtroAtivo) return true

      // Verifica no vencimento principal do devedor
      if (item.data_vencimento && dentroDoPeriodoDevedores(item.data_vencimento)) {
        return true
      }

      // Verifica se possui conta a receber vinculada pendente dentro do período via Sets indexados
      const docClean = (item.cpf_cnpj || '').replace(/\D/g, '')
      if (docClean.length >= 11 && docTemContaNoPeriodo.has(docClean)) {
        return true
      }
      if (item.clienteOriginal?.id && cliIdTemContaNoPeriodo.has(item.clienteOriginal.id)) {
        return true
      }
      if (crIdNoPeriodo.has(item.id)) {
        return true
      }

      return false
    })
  }, [
    devedores,
    contasReceber,
    historicoGlobal,
    modoPeriodoDevedor,
    apenasMesDevedor,
    dataInicioDevedor,
    dataFimDevedor,
    dentroDoPeriodoDevedores,
  ])

  // Histórico agrupado por devedor_id (Map) para lookup O(1)
  const historicoPorDevedorMap = useMemo(() => {
    const map = new Map<string, CobrancaHistoricoItem[]>()
    for (const h of historicoGlobal) {
      if (!h.devedor) continue
      const lista = map.get(h.devedor)
      if (lista) {
        lista.push(h)
      } else {
        map.set(h.devedor, [h])
      }
    }
    return map
  }, [historicoGlobal])

  // Mapas de clientes por ID, CPF/CNPJ e Nome Normalizado para buscas O(1) na tabela
  const clientesMapas = useMemo(() => {
    const porId = new Map<string, Cliente>()
    const porDoc = new Map<string, Cliente>()
    const porNome = new Map<string, Cliente>()

    for (const c of clientes) {
      if (c.id) porId.set(c.id, c)
      const docClean = (c.cpf_cnpj || '').replace(/\D/g, '')
      if (docClean.length >= 11 && !porDoc.has(docClean)) {
        porDoc.set(docClean, c)
      }
      const nomeKey = (c.nome || '').trim().toLowerCase()
      if (nomeKey && !porNome.has(nomeKey)) {
        porNome.set(nomeKey, c)
      }
    }

    return { porId, porDoc, porNome }
  }, [clientes])

  // Alertas diários com IA calculados sob demanda quando a aba inteligente estiver ativa ou necessário
  const alertasDoDia = useMemo(() => {
    if (abaAtiva !== 'inteligente') {
      return []
    }

    const alertas: AlertaCobrancaDia[] = []
    devedoresConsolidados.forEach((dc) => {
      if (dc.status === 'Pago/Quitado' || dc.valor_em_aberto <= 0) return
      if (dc.status !== 'Em atraso' && dc.dias_atraso === 0) return

      // Objeto Devedor virtual para alimentar a IA
      const devObj: Devedor = dc.devedorOriginal || {
        id: dc.id,
        nome: dc.nome,
        tipo: dc.tipo,
        cpf_cnpj: dc.cpf_cnpj,
        telefone: dc.telefone,
        whatsapp: dc.whatsapp,
        email: dc.email,
        setor: dc.setor,
        centro_custo: dc.centro_custo,
        descricao_divida: dc.descricao_divida,
        valor_total: dc.valor_total,
        valor_em_aberto: dc.valor_em_aberto,
        parcelas_em_aberto: dc.parcelas_em_aberto,
        data_vencimento: dc.data_vencimento,
        status: dc.status,
        collectionId: 'devedores',
        collectionName: 'devedores',
        created: '',
        updated: '',
      }

      const histDevedor = historicoPorDevedorMap.get(devObj.id) || []
      const sugestao = analisarDevedorComIA(devObj, histDevedor, historicoGlobal)
      const ultimoContato = histDevedor[0]

      alertas.push({
        devedor: devObj,
        diasAtraso: dc.dias_atraso,
        valorEmAberto: dc.valor_em_aberto,
        sugestao,
        ultimoContato,
      })
    })

    return alertas.sort((a, b) => b.sugestao.scorePrioridade - a.sugestao.scorePrioridade)
  }, [abaAtiva, devedoresConsolidados, historicoPorDevedorMap, historicoGlobal])

  const alertasHoje = useMemo(() => {
    return alertasDoDia.filter((a) => a.sugestao.deveCobrarHoje)
  }, [alertasDoDia])

  // Contagem leve de devedores elegíveis a cobrança hoje (para os badges no topo)
  const totalAlertasHojeEstimados = useMemo(() => {
    if (abaAtiva === 'inteligente') {
      return alertasHoje.length
    }
    const hojeIso = obterHojeLocalIso()
    let count = 0
    for (const dc of devedoresConsolidados) {
      if (dc.status === 'Pago/Quitado' || dc.valor_em_aberto <= 0) continue
      if (dc.status !== 'Em atraso' && dc.dias_atraso === 0) continue

      const devId = dc.devedorOriginal?.id || dc.id
      const hist = historicoPorDevedorMap.get(devId)
      const ultimo = hist && hist.length > 0 ? hist[0] : null

      if (!ultimo) {
        if (dc.dias_atraso > 0) count++
      } else if (ultimo.data_proximo_contato) {
        if (ultimo.data_proximo_contato.slice(0, 10) <= hojeIso) count++
      } else {
        const diasSemContato = Math.floor(
          (Date.now() - new Date(ultimo.data_contato || ultimo.created).getTime()) /
            (1000 * 60 * 60 * 24),
        )
        const intervaloRecomendado = dc.dias_atraso >= 30 ? 3 : dc.dias_atraso >= 10 ? 5 : 7
        if (diasSemContato >= intervaloRecomendado) count++
      }
    }
    return count
  }, [abaAtiva, alertasHoje.length, devedoresConsolidados, historicoPorDevedorMap])

  // Métricas do Topo
  const metricas = useMemo(() => {
    const totalDevedores = devedoresConsolidados.length
    const valorTotalDevido = devedoresConsolidados.reduce((s, d) => s + d.valor_total, 0)
    const valorTotalAberto = devedoresConsolidados.reduce((s, d) => s + d.valor_em_aberto, 0)

    const atrasados = devedoresConsolidados.filter(
      (d) => d.status === 'Em atraso' || (d.dias_atraso > 0 && d.valor_em_aberto > 0),
    )
    const totalAtrasados = atrasados.length
    const valorEmAtraso = atrasados.reduce((s, d) => s + d.valor_em_aberto, 0)

    const negociando = devedoresConsolidados.filter((d) => d.status === 'Negociando').length
    const quitados = devedoresConsolidados.filter((d) => d.status === 'Pago/Quitado').length

    return {
      totalDevedores,
      valorTotalDevido,
      valorTotalAberto,
      totalAtrasados,
      valorEmAtraso,
      totalNegociando: negociando,
      totalQuitados: quitados,
      totalAlertasHoje: totalAlertasHojeEstimados,
    }
  }, [devedoresConsolidados, totalAlertasHojeEstimados])

  // Filtragem da tabela de DEVEDORES UNIFICADOS
  const devedoresFiltrados = useMemo(() => {
    return devedoresConsolidados.filter((d) => {
      if (filtroTipoDevedor !== 'todos' && d.tipo !== filtroTipoDevedor) return false
      if (filtroSetorDevedor !== 'todos' && d.setor !== filtroSetorDevedor) return false
      if (filtroStatusDevedor !== 'todos' && d.status !== filtroStatusDevedor) return false

      if (buscaDevedor.trim()) {
        const termo = buscaDevedor.toLowerCase()
        const matchNome = d.nome.toLowerCase().includes(termo)
        const matchDoc = (d.cpf_cnpj || '').toLowerCase().includes(termo)
        const matchEmail = (d.email || '').toLowerCase().includes(termo)
        const matchTel = (d.whatsapp || d.telefone || '').toLowerCase().includes(termo)
        const matchDesc = (d.descricao_divida || '').toLowerCase().includes(termo)
        if (!matchNome && !matchDoc && !matchEmail && !matchTel && !matchDesc) return false
      }
      return true
    })
  }, [
    devedoresConsolidados,
    filtroTipoDevedor,
    filtroSetorDevedor,
    filtroStatusDevedor,
    buscaDevedor,
  ])

  // Filtragem da tabela de CONTAS POR FAIXA DE VENCIMENTO
  const contasFiltradasPorFaixa = useMemo(() => {
    return contasComUrgencia.filter((c) => {
      // Faixa
      if (faixaVencimento === 'vencidas' && c.urgencia.dias >= 0) return false
      if (faixaVencimento === 'vencendo_7' && (c.urgencia.dias < 0 || c.urgencia.dias > 7))
        return false
      if (faixaVencimento === 'vencendo_15' && (c.urgencia.dias < 0 || c.urgencia.dias > 15))
        return false
      if (faixaVencimento === 'futuras' && c.urgencia.dias <= 15) return false

      // Setor
      if (filtroSetorContas !== 'todos' && c.setor !== filtroSetorContas) return false

      // Cliente
      if (filtroClienteContas !== 'todos') {
        if (filtroClienteContas === 'sem_cliente' && c.cliente) return false
        if (filtroClienteContas !== 'sem_cliente' && c.cliente !== filtroClienteContas) return false
      }

      // Intervalo de data
      if (
        dataInicioContas &&
        c.data_vencimento &&
        c.data_vencimento.slice(0, 10) < dataInicioContas
      ) {
        return false
      }
      if (dataFimContas && c.data_vencimento && c.data_vencimento.slice(0, 10) > dataFimContas) {
        return false
      }

      // Busca
      if (buscaContas.trim()) {
        const termo = buscaContas.toLowerCase()
        const desc = (c.descricao || '').toLowerCase()
        const cliNome = (c.expand?.cliente?.nome || '').toLowerCase()
        const cliDoc = (c.expand?.cliente?.cpf_cnpj || '').toLowerCase()
        const curso = (c.curso || '').toLowerCase()
        if (
          !desc.includes(termo) &&
          !cliNome.includes(termo) &&
          !cliDoc.includes(termo) &&
          !curso.includes(termo)
        ) {
          return false
        }
      }

      return true
    })
  }, [
    contasComUrgencia,
    faixaVencimento,
    filtroSetorContas,
    filtroClienteContas,
    dataInicioContas,
    dataFimContas,
    buscaContas,
  ])

  // Handler para abrir modal de cobrança inteligente a partir do devedor consolidado
  const handleAbrirCobranca = (item: DevedorConsolidado) => {
    let devObj: Devedor = item.devedorOriginal!
    if (!devObj) {
      devObj = {
        id: item.id.replace('cr_', ''),
        nome: item.nome,
        tipo: item.tipo,
        cpf_cnpj: item.cpf_cnpj,
        telefone: item.telefone,
        whatsapp: item.whatsapp,
        email: item.email,
        setor: item.setor,
        centro_custo: item.centro_custo,
        descricao_divida: item.descricao_divida,
        valor_total: item.valor_total,
        valor_em_aberto: item.valor_em_aberto,
        parcelas_em_aberto: item.parcelas_em_aberto,
        data_vencimento: item.data_vencimento,
        status: item.status,
        collectionId: 'devedores',
        collectionName: 'devedores',
        created: '',
        updated: '',
      }
    }
    setDevedorParaCobrar(devObj)
    setModalInteligenteAberto(true)
  }

  // Handler para histórico na ficha
  const handleAbrirFicha = (item: DevedorConsolidado) => {
    let devObj: Devedor = item.devedorOriginal!
    if (!devObj) {
      devObj = {
        id: item.id.replace('cr_', ''),
        nome: item.nome,
        tipo: item.tipo,
        cpf_cnpj: item.cpf_cnpj,
        telefone: item.telefone,
        whatsapp: item.whatsapp,
        email: item.email,
        setor: item.setor,
        centro_custo: item.centro_custo,
        descricao_divida: item.descricao_divida,
        valor_total: item.valor_total,
        valor_em_aberto: item.valor_em_aberto,
        parcelas_em_aberto: item.parcelas_em_aberto,
        data_vencimento: item.data_vencimento,
        status: item.status,
        collectionId: 'devedores',
        collectionName: 'devedores',
        created: '',
        updated: '',
      }
    }
    setDevedorParaFicha(devObj)
    setModalFichaAberto(true)
  }

  // Handler para iniciar renegociação (RENEG)
  const handleIniciarAcordo = (item: DevedorConsolidado | Devedor) => {
    let devObj: Devedor
    if ('devedorOriginal' in item && item.devedorOriginal) {
      devObj = item.devedorOriginal
    } else if ('collectionId' in item) {
      devObj = item as Devedor
    } else {
      const dCons = item as DevedorConsolidado
      devObj = {
        id: dCons.id.replace('cr_', ''),
        nome: dCons.nome,
        tipo: dCons.tipo,
        cpf_cnpj: dCons.cpf_cnpj,
        telefone: dCons.telefone,
        whatsapp: dCons.whatsapp,
        email: dCons.email,
        setor: dCons.setor,
        centro_custo: dCons.centro_custo,
        descricao_divida: dCons.descricao_divida,
        valor_total: dCons.valor_total,
        valor_em_aberto: dCons.valor_em_aberto,
        parcelas_em_aberto: dCons.parcelas_em_aberto,
        data_vencimento: dCons.data_vencimento,
        status: dCons.status,
        collectionId: 'devedores',
        collectionName: 'devedores',
        created: '',
        updated: '',
      }
    }
    setDevedorParaAcordo(devObj)
    setModalAcordoAberto(true)
  }

  // Quitação rápida de devedor
  const handleQuitarRapido = async (item: DevedorConsolidado) => {
    try {
      if (item.devedorOriginal) {
        await devedoresService.atualizar(item.devedorOriginal.id, {
          valor_em_aberto: 0,
          parcelas_em_aberto: 0,
          status: 'Pago/Quitado',
        })
      }
      toast({
        title: 'Dívida quitada',
        description: `O devedor "${item.nome}" foi regularizado como Pago/Quitado.`,
      })
      await carregarDados()
    } catch {
      toast({
        title: 'Erro ao quitar',
        description: 'Não foi possível atualizar o status.',
        variant: 'destructive',
      })
    }
  }

  // Cadastro/Edição manual de devedor
  const handleNovoDevedor = () => {
    setDevedorEmEdicao(null)
    setFormNome('')
    setFormTipo('Cliente PJ')
    setFormCpfCnpj('')
    setFormTelefone('')
    setFormWhatsapp('')
    setFormConsentimentoWhatsapp(false)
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
    setModalDevedorAberto(true)
  }

  const handleEditarDevedor = (item: DevedorConsolidado) => {
    if (!item.devedorOriginal) {
      toast({
        title: 'Origem Contas a Receber',
        description:
          'Este devedor foi reconciliado automaticamente de uma conta a receber. Você pode editá-lo cadastrando seus detalhes.',
      })
    }
    const d = item.devedorOriginal
    setDevedorEmEdicao(d || null)
    setFormNome(item.nome)
    setFormTipo(item.tipo)
    setFormCpfCnpj(item.cpf_cnpj || '')
    setFormTelefone(item.telefone || '')
    setFormWhatsapp(item.whatsapp || '')
    setFormConsentimentoWhatsapp(Boolean(item.consentimento_whatsapp))
    setFormEmail(item.email || '')
    setFormSetor(item.setor)
    setFormCentroCusto(item.centro_custo || '')
    setFormDescricaoDivida(item.descricao_divida || '')
    setFormValorTotal(item.valor_total)
    setFormValorEmAberto(item.valor_em_aberto)
    setFormParcelasEmAberto(item.parcelas_em_aberto)
    setFormDataVencimento(item.data_vencimento ? item.data_vencimento.slice(0, 10) : '')
    setFormStatus(item.status)
    setFormObservacao(d?.observacao || '')
    setModalDevedorAberto(true)
  }

  const handleSalvarDevedor = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!formNome.trim()) {
      toast({
        title: 'Nome obrigatório',
        description: 'Informe o nome do devedor.',
        variant: 'destructive',
      })
      return
    }

    const vTotal = typeof formValorTotal === 'number' ? formValorTotal : Number(formValorTotal || 0)
    const vAberto =
      typeof formValorEmAberto === 'number' ? formValorEmAberto : Number(formValorEmAberto || 0)

    let statusFinal = formStatus
    if (vAberto <= 0) {
      statusFinal = 'Pago/Quitado'
    } else if (formDataVencimento && formStatus === 'Em aberto') {
      const hoje = new Date().toISOString().slice(0, 10)
      if (formDataVencimento < hoje) statusFinal = 'Em atraso'
    }

    setSalvandoDevedor(true)
    try {
      const payload: DevedorInput = {
        nome: formNome.trim(),
        tipo: formTipo,
        cpf_cnpj: formCpfCnpj.trim() || undefined,
        telefone: formTelefone.trim() || undefined,
        whatsapp: formWhatsapp.trim() || undefined,
        consentimento_whatsapp: formConsentimentoWhatsapp,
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

      if (devedorEmEdicao) {
        await devedoresService.atualizar(devedorEmEdicao.id, payload)
        toast({
          title: 'Devedor atualizado',
          description: `Os dados de "${payload.nome}" foram salvos com sucesso.`,
        })
      } else {
        await devedoresService.criar(payload)
        toast({
          title: 'Devedor cadastrado',
          description: `"${payload.nome}" foi registrado na base de devedores.`,
        })
      }

      setModalDevedorAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar devedor',
        description: error?.message || 'Falha ao salvar no banco.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoDevedor(false)
    }
  }

  const handleExcluirDevedor = async () => {
    if (!itemParaExcluir) return
    try {
      await devedoresService.excluir(itemParaExcluir.id)
      toast({
        title: 'Devedor removido',
        description: 'Registro de devedor excluído com sucesso.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch {
      toast({
        title: 'Erro ao excluir',
        description: 'Não foi possível excluir o devedor.',
        variant: 'destructive',
      })
    }
  }

  // Modal Aviso de Cobrança para conta individual
  const handleAbrirAvisoConta = (conta: ContaReceber) => {
    setAvisoContaPrincipal(conta)
    let pendencias: ContaReceber[] = []
    let clienteEnc: Cliente | null = null

    if (conta.cliente) {
      pendencias = contasReceber.filter(
        (r) => r.cliente === conta.cliente && r.status === 'pendente',
      )
      clienteEnc =
        clientesMapas.porId.get(conta.cliente) || (conta.expand?.cliente as Cliente | null) || null
    } else {
      pendencias = [conta]
    }

    setAvisoPendenciasCliente(pendencias)
    setAvisoCliente(clienteEnc)
    setAvisoModalAberto(true)
  }

  // Baixa / Recebimento da conta na lista de faixas
  const handleAbrirRecebimentoConta = (conta: ContaReceber) => {
    setContaParaReceber(conta)
    const valorNumGravado =
      conta.valor_recebido !== undefined && conta.valor_recebido !== null
        ? Number(conta.valor_recebido)
        : 0
    const valorInicial = valorNumGravado > 0 ? String(valorNumGravado) : String(conta.valor ?? '')
    setValorRecebidoModal(valorInicial)
    setEditouValorManual(false)

    if (conta.tipo_ajuste && conta.tipo_ajuste !== 'nenhum') {
      setTipoAjusteModal(conta.tipo_ajuste)
      setModoAjusteModal(conta.tipo_valor_ajuste || 'reais')
      setValorAjusteInputModal(
        conta.ajuste_original_input !== undefined && conta.ajuste_original_input !== null
          ? String(conta.ajuste_original_input)
          : conta.valor_ajuste !== undefined && conta.valor_ajuste !== null
            ? String(conta.valor_ajuste)
            : '',
      )
    } else {
      setTipoAjusteModal('nenhum')
      setModoAjusteModal('reais')
      setValorAjusteInputModal('')
    }

    setDataRecebimentoModal(new Date().toISOString().slice(0, 10))
    setContaBancariaModalId(
      conta.conta || (contasBancarias.length > 0 ? contasBancarias[0].id : 'nenhuma'),
    )
    setTipoPagamentoModal(conta.tipo_pagamento || 'pix')
    setModalReceberAberto(true)
  }

  // Recalcular valor recebido em tempo real com base no tipo de ajuste e modo (R$ / %)
  const aplicarCalculoAjuste = (
    novoTipo: 'nenhum' | 'desconto' | 'juros',
    novoModo: 'reais' | 'percentual',
    novoInput: string,
    manterManual = false,
  ) => {
    if (!contaParaReceber) return
    const valorOriginal = Number(contaParaReceber.valor || 0)
    const valInput = parseFloat(novoInput.replace(',', '.'))

    if (manterManual && editouValorManual) {
      return
    }

    if (novoTipo === 'nenhum' || isNaN(valInput) || valInput <= 0) {
      setValorRecebidoModal(valorOriginal > 0 ? valorOriginal.toFixed(2) : '')
      return
    }

    let deltaEmReais = 0
    if (novoModo === 'reais') {
      deltaEmReais = valInput
    } else {
      deltaEmReais = (valorOriginal * valInput) / 100
    }

    let resultadoFinal = valorOriginal
    if (novoTipo === 'desconto') {
      resultadoFinal = Math.max(0.01, valorOriginal - deltaEmReais)
    } else if (novoTipo === 'juros') {
      resultadoFinal = valorOriginal + deltaEmReais
    }

    setValorRecebidoModal(resultadoFinal.toFixed(2))
    setEditouValorManual(false)
  }

  const handleConfirmarRecebimentoConta = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contaParaReceber) return

    const parsedModal =
      valorRecebidoModal.trim() !== '' ? parseFloat(valorRecebidoModal.replace(',', '.')) : NaN
    const valorRecebidoNum =
      !isNaN(parsedModal) && parsedModal > 0
        ? parsedModal
        : contaParaReceber.valor > 0
          ? contaParaReceber.valor
          : 0.01

    if (isNaN(valorRecebidoNum) || valorRecebidoNum <= 0) {
      toast({
        title: 'Valor recebido inválido',
        description: 'Informe um valor numérico válido maior que zero.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoRecebimento(true)
    try {
      const dataFinal = dataRecebimentoModal || new Date().toISOString().slice(0, 10)
      const dataRecebimentoIso = `${dataFinal} 12:00:00.000Z`

      const valorNominal = Number(contaParaReceber.valor || 0)
      const inputAjusteNum = parseFloat(valorAjusteInputModal.replace(',', '.'))
      let valorAjusteReais: number | null = null
      let ajusteOriginalInputFinal: number | null = null

      if (tipoAjusteModal !== 'nenhum' && !isNaN(inputAjusteNum) && inputAjusteNum > 0) {
        ajusteOriginalInputFinal = inputAjusteNum
        if (modoAjusteModal === 'reais') {
          valorAjusteReais = inputAjusteNum
        } else {
          valorAjusteReais = Number(((valorNominal * inputAjusteNum) / 100).toFixed(2))
        }
      } else if (Math.abs(valorRecebidoNum - valorNominal) > 0.01) {
        const dif = valorRecebidoNum - valorNominal
        if (dif > 0) {
          valorAjusteReais = Number(dif.toFixed(2))
        } else {
          valorAjusteReais = Number(Math.abs(dif).toFixed(2))
        }
      }

      await contasReceberService.atualizar(contaParaReceber.id, {
        status: 'recebido',
        data_recebimento: dataRecebimentoIso,
        valor_recebido: valorRecebidoNum,
        tipo_ajuste: tipoAjusteModal !== 'nenhum' ? tipoAjusteModal : null,
        valor_ajuste: valorAjusteReais,
        tipo_valor_ajuste: tipoAjusteModal !== 'nenhum' ? modoAjusteModal : null,
        ajuste_original_input: ajusteOriginalInputFinal,
        tipo_pagamento: tipoPagamentoModal,
        conta: contaBancariaModalId !== 'nenhuma' ? contaBancariaModalId : null,
      })

      // Gerar recibo vinculado se solicitado
      let reciboGerado: Recibo | null = null
      if (gerarReciboAoReceber) {
        try {
          const cliNome = contaParaReceber.expand?.cliente?.nome || 'Cliente / Aluno'
          const doc = contaParaReceber.expand?.cliente?.cpf_cnpj || ''
          reciboGerado = await recibosService.criar({
            tipo: 'Vinculado',
            origem: 'Contas a Receber',
            natureza: 'Entrada',
            referencia_id: contaParaReceber.id,
            nome_pessoa: cliNome,
            documento: doc,
            valor: calcularValorReciboContaReceber({
              valor: contaParaReceber.valor,
              valor_recebido: valorRecebidoNum,
            }),
            data: dataRecebimentoIso,
            descricao: `Cobrança liquidada: ${contaParaReceber.descricao}${contaParaReceber.curso ? ` (${contaParaReceber.curso})` : ''}`,
            forma_pagamento: tipoPagamentoModal.toUpperCase(),
            observacao: 'Recibo gerado na liquidação pelo módulo Devedores e Cobranças.',
          })
        } catch (recErr) {
          console.warn('Erro ao auto-gerar recibo:', recErr)
        }
      }

      toast({
        title: 'Recebimento confirmado!',
        description: `Título "${contaParaReceber.descricao}" liquidado com sucesso no valor de ${formatarMoeda(valorRecebidoNum)}.${reciboGerado ? ` Recibo Nº ${reciboGerado.numero} emitido.` : ''}`,
      })

      setModalReceberAberto(false)
      setContaParaReceber(null)
      await carregarDados()

      if (reciboGerado) {
        setReciboSelecionado(reciboGerado)
        setReciboModalAberto(true)
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar recebimento',
        description: error?.message || 'Falha ao confirmar o recebimento.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoRecebimento(false)
    }
  }

  // Cor do badge de status do devedor
  const badgeStatus = (st: StatusDevedor) => {
    switch (st) {
      case 'Em atraso':
        return 'bg-rose-500 text-white font-bold'
      case 'Em aberto':
        return 'bg-amber-100 text-amber-900 border-amber-300 font-semibold'
      case 'Negociando':
        return 'bg-sky-400/20 text-sky-300 border-sky-400/40 font-semibold'
      case 'Pago/Quitado':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold'
      default:
        return 'bg-slate-100 text-slate-700'
    }
  }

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
      <div className="flex flex-col items-center justify-center min-h-[420px]">
        <Loader2 className="h-8 w-8 text-sky-400 animate-spin mb-3" />
        <p className="text-sm text-slate-600 font-semibold">
          Carregando módulo integrado de Devedores e Cobranças...
        </p>
        <p className="text-xs text-slate-400 mt-1">
          Reconciliando contas em atraso, histórico de contatos e cadastro único
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-16">
      {/* 1. CABEÇALHO UNIFICADO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0] shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded-lg bg-sky-400/10 text-sky-400 flex items-center justify-center">
              <Users className="h-5 w-5 text-sky-400" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-[#1F3864]">Devedores e Cobranças</h2>
              <span className="text-[11px] font-semibold text-[#00A3A1]">
                Infolegis &bull; Módulo Financeiro Integrado
              </span>
            </div>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Painel unificado: cada devedor aparece uma única vez com suas ações de cobrança, faixas
            de vencimento, histórico cronológico e acordos de renegociação (RENEG).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleSincronizarServidor}
            disabled={atualizando}
            className="text-xs h-9 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
            title="Sincronizar devedores com contas a receber no servidor em lote"
          >
            <RefreshCw className={cn('h-3.5 w-3.5 mr-1.5', atualizando && 'animate-spin')} />
            Sincronizar Lote
          </Button>

          <Link to="/relatorio-turma">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-9 border-[#E5E9F0] text-slate-700 hover:bg-slate-50"
            >
              <GraduationCap className="h-4 w-4 mr-1.5 text-[#00A3A1]" />
              Relat. por Turma
            </Button>
          </Link>

          <Link to="/renegociacoes">
            <Button
              variant="outline"
              size="sm"
              className="text-xs h-9 border-sky-400/30 text-sky-400 hover:bg-sky-400/10 font-semibold"
            >
              <Handshake className="h-4 w-4 mr-1.5 text-sky-400" />
              Módulo RENEG
            </Button>
          </Link>

          <Button
            onClick={handleNovoDevedor}
            className="bg-sky-500 hover:bg-sky-600 text-white font-semibold text-xs h-9 px-3.5 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-1.5" />
            Novo Devedor
          </Button>
        </div>
      </div>

      {/* 2. CARDS RESUMO DO TOPO */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {/* Card 1: Total Devedores Únicos */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Devedores Únicos
              </span>
              <p className="text-xl font-black text-sky-400 mt-0.5">{metricas.totalDevedores}</p>
              <p className="text-[10px] text-slate-500">Pessoas / Empresas</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-sky-400/10 text-sky-400 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        {/* Card 2: Total em Aberto */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-amber-600 uppercase">
                Total em Aberto
              </span>
              <p className="text-xl font-black text-amber-600 mt-0.5">
                {formatarMoeda(metricas.valorTotalAberto)}
              </p>
              <p className="text-[10px] text-slate-500">Saldo geral pendente</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
              <DollarSign className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        {/* Card 3: Em Atraso (Crítico) */}
        <Card className="border-[#E5E9F0] bg-white shadow-xs border-l-4 border-l-rose-600">
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-rose-600 uppercase">
                Vencido / Em Atraso
              </span>
              <p className="text-xl font-black text-rose-600 mt-0.5">
                {formatarMoeda(metricas.valorEmAtraso)}
              </p>
              <p className="text-[10px] text-rose-500 font-medium">
                {metricas.totalAtrasados} inadimplente(s)
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Alertas Hoje (IA) */}
        <Card
          onClick={() => mudarAba('inteligente')}
          className="border-[#00A3A1]/40 bg-gradient-to-br from-teal-50/70 via-white to-sky-50/60 shadow-xs cursor-pointer hover:border-[#00A3A1] transition-all"
        >
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-bold text-sky-400 uppercase flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-[#00A3A1]" />
                Alertas Hoje (IA)
              </span>
              <p className="text-xl font-black text-sky-400 mt-0.5">
                {metricas.totalAlertasHoje} contatos
              </p>
              <p className="text-[10px] text-[#00A3A1] font-semibold">Priorizados para agir</p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-[#00A3A1]/20 text-sky-400 flex items-center justify-center">
              <Sparkles className="h-4 w-4 text-[#00A3A1]" />
            </div>
          </CardContent>
        </Card>

        {/* Card 5: Vencendo em 15 Dias */}
        <Card
          onClick={() => {
            mudarAba('faixas')
            setFaixaVencimento('vencendo_15')
          }}
          className="border-[#E5E9F0] bg-white shadow-xs cursor-pointer hover:border-sky-400 transition-all"
        >
          <CardContent className="p-3.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] font-semibold text-sky-400 uppercase">
                Próximos 15 Dias
              </span>
              <p className="text-xl font-black text-sky-400 mt-0.5">
                {formatarMoeda(totalValor15Dias)}
              </p>
              <p className="text-[10px] text-slate-500 font-medium">
                {contasVencendo15Dias.length} título(s) a vencer
              </p>
            </div>
            <div className="h-9 w-9 rounded-lg bg-sky-400/10 text-sky-400 flex items-center justify-center">
              <Calendar className="h-4 w-4" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 3. TABS PRINCIPAIS DA ABA UNIFICADA */}
      <Tabs value={abaAtiva} onValueChange={(v) => mudarAba(v as AbaPrincipal)} className="w-full">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#E5E9F0] pb-2">
          <TabsList className="bg-slate-100 p-1 flex-wrap">
            <TabsTrigger
              value="devedores"
              className="text-xs font-semibold data-[state=active]:bg-sky-500 data-[state=active]:text-white"
            >
              <Users className="h-3.5 w-3.5 mr-1.5" />
              Lista de Devedores Únicos ({devedoresConsolidados.length})
            </TabsTrigger>
            <TabsTrigger
              value="faixas"
              className="text-xs font-semibold data-[state=active]:bg-sky-500 data-[state=active]:text-white"
            >
              <Clock className="h-3.5 w-3.5 mr-1.5" />
              Faixas de Vencimento ({contasComUrgencia.length})
            </TabsTrigger>
            <TabsTrigger
              value="inteligente"
              className="text-xs font-semibold data-[state=active]:bg-[#00A3A1] data-[state=active]:text-white"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Cobrança Inteligente & Alertas ({totalAlertasHojeEstimados})
            </TabsTrigger>
          </TabsList>

          <span className="text-xs text-slate-400 hidden md:inline">
            {abaAtiva === 'devedores'
              ? 'Cada devedor listado uma única vez com total devido, em aberto, parcelas e ações'
              : abaAtiva === 'faixas'
                ? 'Classificação das contas por faixa: vencidas, vencendo em 7 dias, em 15 dias e futuras'
                : 'Priorização adaptativa por IA com sugestão de canal, tom e registro de retorno'}
          </span>
        </div>

        {/* ========================================================
            SUB-ABA 1: DEVEDORES ÚNICOS (Requisitos 2, 3, 4, 6)
            ======================================================== */}
        {abaAtiva === 'devedores' && (
          <div className="space-y-4 mt-4">
            {/* Barra de Filtros */}
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Buscar por nome, documento, e-mail, telefone..."
                      value={buscaDevedor}
                      onChange={(e) => setBuscaDevedor(e.target.value)}
                      className="pl-9 text-xs bg-slate-50 border-[#E5E9F0] h-9"
                    />
                  </div>

                  {/* Botão Popover Compacto de Período (Estilo Seletor Azul do Sistema) */}
                  <div className="flex items-center">
                    <PeriodoFilterPopover
                      modo={modoPeriodoDevedor}
                      onModoChange={setModoPeriodoDevedor}
                      mes={selectedMonth}
                      dataInicio={dataInicioDevedor}
                      onDataInicioChange={setDataInicioDevedor}
                      dataFim={dataFimDevedor}
                      onDataFimChange={setDataFimDevedor}
                      apenasMes={apenasMesDevedor}
                      onApenasMesChange={setApenasMesDevedor}
                      align="end"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                  <div>
                    <Select value={filtroTipoDevedor} onValueChange={setFiltroTipoDevedor}>
                      <SelectTrigger className="w-full h-8 text-xs bg-slate-50 border-[#E5E9F0]">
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
                    <Select value={filtroSetorDevedor} onValueChange={setFiltroSetorDevedor}>
                      <SelectTrigger className="w-full h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Setor de origem" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Setores
                        </SelectItem>
                        {setoresLista.map((s) => (
                          <SelectItem key={s.id} value={s.nome} className="text-xs">
                            {s.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Select value={filtroStatusDevedor} onValueChange={setFiltroStatusDevedor}>
                      <SelectTrigger className="w-full h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Status" />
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

            {/* Tabela de Devedores Únicos */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
              <div className="w-full overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-300">
                <table className="w-full text-xs min-w-[960px] border-collapse">
                  <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase text-[11px]">
                    <tr>
                      <th className="py-2 px-3 text-left min-w-[200px] max-w-[260px]">
                        Devedor (Único)
                      </th>
                      <th className="py-2 px-2.5 text-left w-36">Tipo & Documento</th>
                      <th className="py-2 px-2.5 text-left w-36">Setor & Contato</th>
                      <th className="py-2 px-2.5 text-right w-24 whitespace-nowrap">
                        Total Devido
                      </th>
                      <th className="py-2 px-2.5 text-right w-28 whitespace-nowrap">Em Aberto</th>
                      <th className="py-2 px-2 text-center w-20">Parcelas</th>
                      <th className="py-2 px-2 text-center w-24">Vencimento</th>
                      <th className="py-2 px-2 text-center w-28">Status / Situação</th>
                      <th className="py-2 px-3 text-right w-44 sm:w-52 sticky right-0 z-20 bg-slate-50 shadow-[-6px_0_8px_-3px_rgba(0,0,0,0.08)] border-l border-slate-200">
                        Ações de Cobrança
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {devedoresFiltrados.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-slate-400">
                          Nenhum devedor localizado para os filtros informados.
                        </td>
                      </tr>
                    ) : (
                      devedoresFiltrados.map((d) => (
                        <tr
                          key={d.id}
                          className={cn(
                            'group hover:bg-slate-50/80 transition-colors',
                            d.status === 'Em atraso' &&
                              'border-l-4 border-l-rose-500 bg-rose-50/10',
                            d.status === 'Negociando' && 'border-l-4 border-l-blue-400',
                          )}
                        >
                          {/* Nome do Devedor */}
                          <td className="py-2.5 px-3 min-w-[200px] max-w-[260px] break-words">
                            {(() => {
                              // Localizar cliente correspondente no cadastro geral de clientes via Maps indexados
                              const docLimpo = (d.cpf_cnpj || '').replace(/\D/g, '')
                              const nomeLimpo = d.nome.trim().toLowerCase()
                              const cliEncontrado =
                                d.clienteOriginal ||
                                (docLimpo.length >= 11
                                  ? clientesMapas.porDoc.get(docLimpo)
                                  : undefined) ||
                                (nomeLimpo ? clientesMapas.porNome.get(nomeLimpo) : undefined)

                              // Fallback como cliente virtual se não localizado
                              const cliParaModal: Cliente = cliEncontrado || {
                                id: d.id.replace('cr_', ''),
                                nome: d.nome,
                                tipo: d.tipo === 'Cliente PF' || d.tipo === 'Aluno' ? 'pf' : 'pj',
                                cpf_cnpj: d.cpf_cnpj || '',
                                telefone: d.telefone || '',
                                whatsapp: d.whatsapp || '',
                                email: d.email || '',
                                collectionId: 'clientes',
                                collectionName: 'clientes',
                                created: '',
                                updated: '',
                              }

                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setClienteHistorico(cliParaModal)
                                    setModalHistoricoClienteAberto(true)
                                  }}
                                  className="font-semibold text-slate-900 hover:text-sky-400 hover:underline block text-xs leading-snug break-words text-left transition-colors cursor-pointer"
                                  title={`Ver histórico geral de ${d.nome}`}
                                >
                                  {d.nome}
                                </button>
                              )
                            })()}
                            {d.pausadoAte && (
                              <div className="mt-1">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                  <Clock className="h-2.5 w-2.5 text-indigo-500" />
                                  Pausado na régua até {d.pausadoAte}
                                </span>
                              </div>
                            )}
                            {d.descricao_divida && (
                              <span className="text-[10px] font-normal text-slate-400 block truncate max-w-[240px] uppercase mt-0.5">
                                {d.descricao_divida}
                              </span>
                            )}
                          </td>

                          {/* Tipo & Doc (Empilhados e compactos) */}
                          <td className="py-2.5 px-2.5 leading-tight">
                            <div className="flex flex-col gap-0.5 items-start">
                              <Badge
                                variant="outline"
                                className="text-[9px] font-medium py-0 px-1.5 h-4 bg-slate-50 border-slate-200"
                              >
                                {d.tipo}
                              </Badge>
                              <span className="text-[11px] text-slate-600 font-mono tracking-tight break-all">
                                {d.cpf_cnpj ? formatarDocumento(d.cpf_cnpj, d.tipo) : 'Sem doc.'}
                              </span>
                            </div>
                          </td>

                          {/* Setor & Contato (Empilhados e compactos) */}
                          <td className="py-2.5 px-2.5 leading-tight">
                            <div className="flex flex-col gap-0.5 items-start">
                              <span className="font-semibold text-slate-800 text-[11px]">
                                {d.setor}
                              </span>
                              <span
                                className="text-[11px] text-slate-600 font-medium truncate max-w-[130px]"
                                title={d.whatsapp || d.telefone || d.email || ''}
                              >
                                {d.whatsapp || d.telefone
                                  ? formatarTelefone(d.whatsapp || d.telefone || '')
                                  : d.email || 'Sem contato'}
                              </span>
                            </div>
                          </td>

                          {/* Valor Total Devido */}
                          <td className="py-2.5 px-2.5 text-right text-slate-600 font-medium whitespace-nowrap">
                            {formatarMoeda(d.valor_total)}
                          </td>

                          {/* Valor em Aberto */}
                          <td className="py-2.5 px-2.5 text-right whitespace-nowrap">
                            <span
                              className={cn(
                                'font-bold block',
                                d.valor_em_aberto > 0 ? 'text-rose-600' : 'text-emerald-600',
                              )}
                            >
                              {formatarMoeda(d.valor_em_aberto)}
                            </span>
                            {d.dias_atraso > 0 && (
                              <span className="text-[10px] text-rose-500 font-semibold block leading-tight">
                                {d.dias_atraso}d de atraso
                              </span>
                            )}
                          </td>

                          {/* Número de parcelas em aberto */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            <Badge
                              variant="secondary"
                              className="text-[10px] font-bold py-0 px-1.5 bg-[#00A3A1] text-white hover:bg-[#008a88]"
                            >
                              {d.parcelas_em_aberto}{' '}
                              {d.parcelas_em_aberto === 1 ? 'parc.' : 'parcs.'}
                            </Badge>
                          </td>

                          {/* Vencimento */}
                          <td className="py-2.5 px-2 text-center text-slate-600 whitespace-nowrap">
                            {d.data_vencimento ? formatarData(d.data_vencimento) : '-'}
                          </td>

                          {/* Status */}
                          <td className="py-2.5 px-2 text-center whitespace-nowrap">
                            <div className="flex flex-col items-center gap-0.5">
                              {d.valor_em_aberto <= 0 ? (
                                <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 font-semibold text-[10px]">
                                  <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
                                  Recebido
                                </Badge>
                              ) : (
                                <StatusContaBadge
                                  status={d.status === 'Negociando' ? 'renegociada' : 'pendente'}
                                  dataVencimento={d.data_vencimento}
                                  tipo="receber"
                                />
                              )}
                              {d.status === 'Negociando' && (
                                <span className="text-[9px] text-sky-400 font-medium">
                                  Em negociação
                                </span>
                              )}
                            </div>
                          </td>

                          {/* Ações de Cobrança Integradas (Coluna Sticky Right Fixa) */}
                          <td className="py-2.5 px-2.5 sm:px-3 text-right whitespace-nowrap sticky right-0 z-10 bg-white group-hover:bg-slate-50 transition-colors shadow-[-6px_0_8px_-3px_rgba(0,0,0,0.08)] border-l border-slate-200">
                            <div className="flex items-center justify-end gap-1">
                              {/* Renegociar (Módulo RENEG) - Destaque com alto contraste */}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleIniciarAcordo(d)}
                                disabled={d.valor_em_aberto <= 0}
                                className="h-7 px-2 text-[11px] text-sky-400 bg-sky-400/10 border-sky-400/30 hover:bg-sky-500 hover:text-white font-bold shrink-0 disabled:opacity-40 transition-all duration-150"
                                title="Renegociar dívida (gerar acordo RENEG)"
                              >
                                <Handshake className="h-3 w-3 mr-1" />
                                Renegociar
                              </Button>

                              {/* Cobrança Inteligente: WhatsApp, E-mail (3 tons) e PDF */}
                              <Button
                                size="sm"
                                onClick={() => handleAbrirCobranca(d)}
                                className="h-7 px-2.5 text-[11px] text-sky-300 bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 hover:text-sky-200 hover:shadow-[0_0_10px_rgba(56,189,248,0.35)] font-bold shrink-0 transition-all duration-150"
                                title="Ações de Cobrança: WhatsApp, E-mail nos 3 tons e Notificação Extrajudicial em PDF"
                              >
                                <MessageSquare className="h-3 w-3 mr-1 text-sky-300" />
                                Cobrar
                              </Button>
                              {/* Histórico Cronológico / Ficha */}
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleAbrirFicha(d)}
                                className="h-7 px-2 text-[11px] text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900 font-medium shrink-0"
                                title="Ficha do Devedor: Histórico cronológico e registro de ações com operador"
                              >
                                <History className="h-3 w-3 mr-1 text-slate-500" />
                                Histórico
                              </Button>

                              {/* Quitação rápida */}
                              {d.valor_em_aberto > 0 && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Marcar como quitado / baixar"
                                  onClick={() => handleQuitarRapido(d)}
                                  className="h-7 w-7 text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 rounded shrink-0"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                </Button>
                              )}

                              {/* Edição */}
                              <Button
                                variant="ghost"
                                size="icon"
                                title="Editar dados do devedor"
                                onClick={() => handleEditarDevedor(d)}
                                className="h-7 w-7 text-slate-500 hover:text-sky-400 hover:bg-slate-100 rounded shrink-0"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>

                              {/* Exclusão */}
                              {d.devedorOriginal && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  title="Excluir devedor"
                                  onClick={() => setItemParaExcluir(d.devedorOriginal!)}
                                  className="h-7 w-7 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              )}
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
            SUB-ABA 2: CLASSIFICAÇÃO POR FAIXA DE VENCIMENTO (Requisito 5)
            ======================================================== */}
        {abaAtiva === 'faixas' && (
          <div className="space-y-4 mt-4">
            {/* Cards de Resumo das Faixas de Vencimento */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Faixa: Vencidas */}
              <Card
                onClick={() => setFaixaVencimento('vencidas')}
                className={cn(
                  'border bg-white shadow-xs cursor-pointer transition-all border-l-4 border-l-rose-600 hover:shadow-sm',
                  faixaVencimento === 'vencidas' && 'ring-2 ring-rose-500 bg-rose-50/10',
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
                  <div>
                    <span className="text-[10px] font-bold text-rose-700 uppercase">
                      1. Vencidas (Em Atraso)
                    </span>
                    <CardTitle className="text-xl font-black text-rose-600 mt-0.5">
                      {formatarMoeda(totalValorVencido)}
                    </CardTitle>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
                  <span>{contasVencidas.length} título(s) com cobrança atrasada</span>
                </CardContent>
              </Card>

              {/* Faixa: Vencendo em 7 Dias */}
              <Card
                onClick={() => setFaixaVencimento('vencendo_7')}
                className={cn(
                  'border bg-white shadow-xs cursor-pointer transition-all border-l-4 border-l-amber-500 hover:shadow-sm',
                  faixaVencimento === 'vencendo_7' && 'ring-2 ring-amber-500 bg-amber-50/10',
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
                  <div>
                    <span className="text-[10px] font-bold text-amber-700 uppercase">
                      2. Vencendo em 7 Dias
                    </span>
                    <CardTitle className="text-xl font-black text-amber-600 mt-0.5">
                      {formatarMoeda(totalValor7Dias)}
                    </CardTitle>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                    <Clock className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
                  <span>{contasVencendo7Dias.length} título(s) com ação preventiva imediata</span>
                </CardContent>
              </Card>

              {/* Faixa: Vencendo em 15 Dias */}
              <Card
                onClick={() => setFaixaVencimento('vencendo_15')}
                className={cn(
                  'border bg-white shadow-xs cursor-pointer transition-all border-l-4 border-l-sky-500 hover:shadow-sm',
                  faixaVencimento === 'vencendo_15' && 'ring-2 ring-sky-400 bg-sky-400/10',
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
                  <div>
                    <span className="text-[10px] font-bold text-sky-400 uppercase">
                      3. Vencendo em 15 Dias
                    </span>
                    <CardTitle className="text-xl font-black text-sky-400 mt-0.5">
                      {formatarMoeda(totalValor15Dias)}
                    </CardTitle>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-sky-400/10 text-sky-400 flex items-center justify-center">
                    <CalendarClock className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
                  <span>{contasVencendo15Dias.length} título(s) no horizonte quinzenal</span>
                </CardContent>
              </Card>

              {/* Faixa: Futuras (+15 dias) */}
              <Card
                onClick={() => setFaixaVencimento('futuras')}
                className={cn(
                  'border bg-white shadow-xs cursor-pointer transition-all border-l-4 border-l-slate-400 hover:shadow-sm',
                  faixaVencimento === 'futuras' && 'ring-2 ring-slate-500 bg-slate-50',
                )}
              >
                <CardHeader className="flex flex-row items-center justify-between pb-1 pt-3.5 px-4">
                  <div>
                    <span className="text-[10px] font-bold text-slate-600 uppercase">
                      4. Contas Futuras (+15 dias)
                    </span>
                    <CardTitle className="text-xl font-black text-slate-700 mt-0.5">
                      {formatarMoeda(contasFuturas.reduce((s, c) => s + Number(c.valor || 0), 0))}
                    </CardTitle>
                  </div>
                  <div className="h-8 w-8 rounded-lg bg-slate-100 text-slate-600 flex items-center justify-center">
                    <Calendar className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-3 pt-0 text-[11px] text-slate-500">
                  <span>{contasFuturas.length} título(s) futuros programados</span>
                </CardContent>
              </Card>
            </div>

            {/* Filtros das Faixas */}
            <Card className="border-[#E5E9F0] bg-white shadow-xs">
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold text-slate-400 uppercase mr-1">
                      Filtrar por Faixa:
                    </span>
                    <Button
                      size="sm"
                      variant={faixaVencimento === 'todas' ? 'default' : 'outline'}
                      onClick={() => setFaixaVencimento('todas')}
                      className={
                        faixaVencimento === 'todas'
                          ? 'h-7 text-xs bg-sky-500 text-white font-medium'
                          : 'h-7 text-xs text-slate-600 border-[#E5E9F0]'
                      }
                    >
                      Todas ({contasComUrgencia.length})
                    </Button>
                    <Button
                      size="sm"
                      variant={faixaVencimento === 'vencidas' ? 'default' : 'outline'}
                      onClick={() => setFaixaVencimento('vencidas')}
                      className={
                        faixaVencimento === 'vencidas'
                          ? 'h-7 text-xs bg-rose-600 text-white font-semibold'
                          : 'h-7 text-xs text-rose-700 border-rose-200 hover:bg-rose-50'
                      }
                    >
                      <AlertTriangle className="h-3 w-3 mr-1" />
                      Vencidas ({contasVencidas.length})
                    </Button>
                    <Button
                      size="sm"
                      variant={faixaVencimento === 'vencendo_7' ? 'default' : 'outline'}
                      onClick={() => setFaixaVencimento('vencendo_7')}
                      className={
                        faixaVencimento === 'vencendo_7'
                          ? 'h-7 text-xs bg-amber-500 text-white font-semibold'
                          : 'h-7 text-xs text-amber-700 border-amber-200 hover:bg-amber-50'
                      }
                    >
                      <Clock className="h-3 w-3 mr-1" />
                      Vencendo em 7 Dias ({contasVencendo7Dias.length})
                    </Button>
                    <Button
                      size="sm"
                      variant={faixaVencimento === 'vencendo_15' ? 'default' : 'outline'}
                      onClick={() => setFaixaVencimento('vencendo_15')}
                      className={
                        faixaVencimento === 'vencendo_15'
                          ? 'h-7 text-xs bg-sky-500 text-white font-semibold'
                          : 'h-7 text-xs text-sky-400 border-sky-400/30 hover:bg-sky-400/10'
                      }
                    >
                      Vencendo em 15 Dias ({contasVencendo15Dias.length})
                    </Button>
                    <Button
                      size="sm"
                      variant={faixaVencimento === 'futuras' ? 'default' : 'outline'}
                      onClick={() => setFaixaVencimento('futuras')}
                      className={
                        faixaVencimento === 'futuras'
                          ? 'h-7 text-xs bg-slate-700 text-white font-medium'
                          : 'h-7 text-xs text-slate-600 border-[#E5E9F0]'
                      }
                    >
                      Futuras ({contasFuturas.length})
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div className="relative">
                    <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      placeholder="Buscar título, cliente, curso..."
                      value={buscaContas}
                      onChange={(e) => setBuscaContas(e.target.value)}
                      className="pl-9 text-xs bg-slate-50 border-[#E5E9F0] h-9"
                    />
                  </div>

                  <div>
                    <Select value={filtroSetorContas} onValueChange={setFiltroSetorContas}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Setor" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="todos" className="text-xs">
                          Todos os Setores
                        </SelectItem>
                        {setoresLista.map((s) => (
                          <SelectItem key={s.id} value={s.id} className="text-xs">
                            {s.nome}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Select value={filtroClienteContas} onValueChange={setFiltroClienteContas}>
                      <SelectTrigger className="w-full h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Cliente" />
                      </SelectTrigger>
                      <SelectContent className="bg-white max-h-56">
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
                  </div>

                  <div className="flex items-center gap-1.5">
                    <Input
                      type="date"
                      value={dataInicioContas}
                      onChange={(e) => setDataInicioContas(e.target.value)}
                      className="text-[11px] h-9 bg-slate-50 border-[#E5E9F0] px-2"
                      title="Vencimento inicial"
                    />
                    <span className="text-slate-400 text-xs">até</span>
                    <Input
                      type="date"
                      value={dataFimContas}
                      onChange={(e) => setDataFimContas(e.target.value)}
                      className="text-[11px] h-9 bg-slate-50 border-[#E5E9F0] px-2"
                      title="Vencimento final"
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Tabela de Contas por Faixa */}
            <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold uppercase text-[11px]">
                    <tr>
                      <th className="py-2.5 px-3 text-left w-36">Faixa / Urgência</th>
                      <th className="py-2.5 px-3 text-left min-w-[140px]">Cliente / Aluno</th>
                      <th className="py-2.5 px-3 text-left min-w-[180px]">Descrição da Conta</th>
                      <th className="py-2.5 px-3 text-left w-28">Setor</th>
                      <th className="py-2.5 px-3 text-center w-28">Vencimento</th>
                      <th className="py-2.5 px-3 text-center w-28">Situação</th>
                      <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">Valor</th>
                      <th className="py-2.5 px-3 text-center w-36">Ações Rápidas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contasFiltradasPorFaixa.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          Nenhuma conta pendente para a faixa ou filtros selecionados.
                        </td>
                      </tr>
                    ) : (
                      contasFiltradasPorFaixa.map((c) => {
                        const urg = c.urgencia
                        const cli = c.expand?.cliente
                        const corInfo = obterCorSetor(c.setor)
                        const nomeSetor = obterNomeSetor(c.setor)

                        return (
                          <tr
                            key={c.id}
                            className={cn(
                              'hover:bg-slate-50/80 transition-colors',
                              urg.rowBorderClass,
                            )}
                          >
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <Badge
                                className={cn('text-[10px] px-1.5 py-0 rounded', urg.badgeClass)}
                              >
                                {urg.nivel === 'vencida' && (
                                  <AlertTriangle className="h-3 w-3 mr-1 shrink-0" />
                                )}
                                {urg.nivel === 'hoje' && (
                                  <Clock className="h-3 w-3 mr-1 shrink-0" />
                                )}
                                {urg.textoBadge}
                              </Badge>
                            </td>

                            <td className="py-2.5 px-3 break-words">
                              {cli ? (
                                <div className="space-y-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const cliCompleto = clientesMapas.porId.get(cli.id) || cli
                                      setClienteHistorico(cliCompleto)
                                      setModalHistoricoClienteAberto(true)
                                    }}
                                    className="font-bold text-slate-800 hover:text-sky-400 hover:underline text-xs block leading-snug text-left transition-colors cursor-pointer"
                                    title={`Ver histórico geral de ${cli.nome}`}
                                  >
                                    {cli.nome}
                                  </button>
                                  {cli.cpf_cnpj && (
                                    <span className="text-[11px] text-slate-400 font-mono block">
                                      {cli.cpf_cnpj}
                                    </span>
                                  )}
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">
                                  Sem cliente
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 text-slate-800 font-medium break-words">
                              <span className="block leading-snug">{c.descricao}</span>
                              {c.curso && (
                                <span className="text-[10px] font-semibold text-[#EA580C] bg-[#EA580C]/10 px-1.5 py-0.2 rounded inline-block mt-0.5">
                                  🎓 {c.curso}
                                </span>
                              )}
                            </td>

                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                style={{
                                  backgroundColor: corInfo.corBg,
                                  color: corInfo.cor,
                                }}
                              >
                                {getSetorIcon(c.setor)}
                                {nomeSetor}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <span className="font-bold text-slate-800 block">
                                {formatarData(c.data_vencimento)}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <StatusContaBadge
                                status={c.status}
                                dataVencimento={c.data_vencimento}
                                tipo="receber"
                              />
                            </td>

                            <td className="py-2.5 px-3 text-right whitespace-nowrap">
                              <span className="font-bold text-slate-900 block text-xs sm:text-sm">
                                {formatarMoeda(c.valor)}
                              </span>
                            </td>

                            <td className="py-2.5 px-3 text-center whitespace-nowrap">
                              <div className="flex items-center justify-center gap-1">
                                <Button
                                  size="sm"
                                  onClick={() => handleAbrirAvisoConta(c)}
                                  className="h-7 px-2 text-xs bg-sky-500 hover:bg-sky-600 text-white font-semibold shadow-xs shrink-0"
                                  title="Aviso de cobrança para esta conta"
                                >
                                  <MessageSquare className="h-3 w-3 mr-1 text-[#00A3A1]" />
                                  Cobrar
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => handleAbrirRecebimentoConta(c)}
                                  className="h-7 px-2.5 text-xs bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold shadow-xs shrink-0 transition-all"
                                  title="Baixar / Registrar recebimento agora"
                                >
                                  <Check className="h-3 w-3 mr-1 stroke-[2.5]" />
                                  Baixar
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
          </div>
        )}

        {/* ========================================================
            SUB-ABA 3: COBRANÇA INTELIGENTE COM IA & ALERTAS DIÁRIOS
            ======================================================== */}
        {abaAtiva === 'inteligente' && (
          <div className="space-y-4 mt-4">
            {/* Banner explicativo */}
            <Card className="border-[#222736] bg-[#151821] shadow-xs">
              <CardContent className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="p-1 rounded-md bg-sky-500/15 border border-sky-500/30">
                      <Sparkles className="h-4 w-4 text-[#00A3A1]" />
                    </span>
                    <h3 className="font-bold text-slate-100 text-sm sm:text-base">
                      Motor de Cobrança com Inteligência Adaptativa
                    </h3>
                    <Badge className="bg-[#00A3A1] text-white text-[10px] font-bold">
                      Alertas Diários
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                    A IA analisa continuamente o histórico de cada devedor (dias de atraso, contatos
                    anteriores, respostas registradas e canais mais efetivos) e monta uma lista
                    priorizada de devedores que <strong>precisam de contato no dia de hoje</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="bg-[#0B0C11] px-3 py-2 rounded-lg border border-[#222736] text-center shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Prioridade Alta
                    </span>
                    <span className="text-base font-black text-rose-400">
                      {alertasDoDia.filter((a) => a.sugestao.prioridade === 'alta').length}
                    </span>
                  </div>
                  <div className="bg-[#0B0C11] px-3 py-2 rounded-lg border border-[#222736] text-center shadow-2xs">
                    <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                      Hoje
                    </span>
                    <span className="text-base font-black text-[#D4AF37]">
                      {alertasHoje.length}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Fila Priorizada */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 text-xs sm:text-sm flex items-center gap-2">
                  <Clock className="h-4 w-4 text-sky-400" />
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
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] font-bold text-slate-400">
                                #{idx + 1}
                              </span>
                              <span
                                className="font-bold text-sm text-slate-800 hover:text-sky-400 cursor-pointer"
                                onClick={() => {
                                  setDevedorParaFicha(dev)
                                  setModalFichaAberto(true)
                                }}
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
                              {dev.whatsapp || dev.telefone
                                ? ` • Tel: ${dev.whatsapp || dev.telefone}`
                                : ''}
                            </p>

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
                                onClick={() => {
                                  setDevedorParaFicha(dev)
                                  setModalFichaAberto(true)
                                }}
                                className="h-8 text-xs border-slate-200 text-slate-700 hover:bg-slate-50"
                                title="Ver histórico completo de contatos na ficha"
                              >
                                <History className="h-3.5 w-3.5 mr-1 text-slate-500" />
                                Histórico
                              </Button>

                              <Button
                                size="sm"
                                onClick={() => {
                                  setDevedorParaCobrar(dev)
                                  setModalInteligenteAberto(true)
                                }}
                                className="h-8 text-xs text-sky-300 bg-sky-500/15 border border-sky-500/30 hover:bg-sky-500/25 hover:text-sky-200 hover:shadow-[0_0_10px_rgba(56,189,248,0.35)] font-semibold transition-all duration-150"
                              >
                                <MessageSquare className="h-3.5 w-3.5 mr-1 text-sky-300" />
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
      </Tabs>

      {/* Diálogo de confirmação de descarte: Devedor */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteDevedorAberto}
        onConfirm={() => {
          setConfirmarDescarteDevedorAberto(false)
          setModalDevedorAberto(false)
        }}
        onCancel={() => setConfirmarDescarteDevedorAberto(false)}
      />

      {/* ========================================================
          MODAL DE CRUD: NOVO / EDITAR DEVEDOR
          ======================================================== */}
      <Dialog
        open={modalDevedorAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalDevedor()
          } else {
            setModalDevedorAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isDevedorDirty}
          onCloseAttempt={tentarFecharModalDevedor}
          className="sm:max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <DialogHeader>
            <DialogTitle className="text-lg font-bold text-slate-100">
              {devedorEmEdicao ? 'Editar Devedor' : 'Novo Devedor'}
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Cadastre as informações da dívida para cobrança, controle de setor e centro de custo.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSalvarDevedor} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-300">
                  Nome / Razão Social *
                </Label>
                <Input
                  required
                  placeholder="Nome do aluno, cliente PJ/PF ou empresa"
                  value={formNome}
                  onChange={(e) => setFormNome(e.target.value)}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Tipo de Devedor *</Label>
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
                  <SelectTrigger className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    {TIPOS_DEVEDOR.map((t) => (
                      <SelectItem key={t} value={t} className="text-xs text-slate-200">
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">CPF ou CNPJ</Label>
                <Input
                  placeholder={formTipo === 'Cliente PJ' ? '00.000.000/0000-00' : '000.000.000-00'}
                  value={formCpfCnpj}
                  onChange={(e) => setFormCpfCnpj(formatarDocumento(e.target.value, formTipo))}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 font-mono"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Telefone</Label>
                <Input
                  placeholder="(61) 3344-5566"
                  value={formTelefone}
                  onChange={(e) => setFormTelefone(formatarTelefone(e.target.value))}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">WhatsApp</Label>
                <Input
                  placeholder="(61) 98765-4321"
                  value={formWhatsapp}
                  onChange={(e) => setFormWhatsapp(formatarTelefone(e.target.value))}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="flex items-start gap-2 mt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formConsentimentoWhatsapp}
                    onChange={(e) => setFormConsentimentoWhatsapp(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                  />
                  <span className="text-xs text-slate-400 leading-snug">
                    <strong className="text-slate-200">Consentimento LGPD</strong> — autorizo o
                    contato de cobrança por WhatsApp. Necessário para disparos automáticos da régua
                    de cobrança.
                  </span>
                </label>
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-300">E-mail</Label>
                <Input
                  type="email"
                  placeholder="contato@empresa.com.br"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Setor de Origem *</Label>
                <Select
                  value={formSetor}
                  onValueChange={(val) => setFormSetor(val as SetorDevedor)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    {setoresLista.map((s) => (
                      <SelectItem key={s.id} value={s.nome} className="text-xs text-slate-200">
                        {s.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Centro de Custo</Label>
                <Input
                  placeholder="Ex: Turma Inglês, Honorários, e-CNPJ"
                  value={formCentroCusto}
                  onChange={(e) => setFormCentroCusto(e.target.value)}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-300">Descrição da Dívida</Label>
                <Input
                  placeholder="Ex: Mensalidades em atraso, honorários competência 08/2026..."
                  value={formDescricaoDivida}
                  onChange={(e) => setFormDescricaoDivida(e.target.value)}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Valor Total (R$) *</Label>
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
                  className="mt-1 h-9 text-xs font-semibold bg-[#0B0C11] border-[#222736] text-slate-100"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">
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
                  className="mt-1 h-9 text-xs font-bold text-rose-400 bg-[#0B0C11] border-[#222736]"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Parcelas em Aberto</Label>
                <Input
                  type="number"
                  min="0"
                  placeholder="1"
                  value={formParcelasEmAberto}
                  onChange={(e) =>
                    setFormParcelasEmAberto(e.target.value === '' ? '' : Number(e.target.value))
                  }
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Data de Vencimento</Label>
                <Input
                  type="date"
                  value={formDataVencimento}
                  onChange={(e) => setFormDataVencimento(e.target.value)}
                  className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">Status *</Label>
                <Select
                  value={formStatus}
                  onValueChange={(val) => setFormStatus(val as StatusDevedor)}
                >
                  <SelectTrigger className="mt-1 h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    {STATUS_DEVEDOR.map((st) => (
                      <SelectItem key={st} value={st} className="text-xs text-slate-200">
                        {st}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="sm:col-span-2">
                <Label className="text-xs font-semibold text-slate-300">Observações</Label>
                <Textarea
                  placeholder="Histórico de contato, promessas de pagamento, acordos..."
                  value={formObservacao}
                  onChange={(e) => setFormObservacao(e.target.value)}
                  className="mt-1 text-xs resize-none bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
                  rows={2}
                />
              </div>
            </div>

            <DialogFooter className="pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={tentarFecharModalDevedor}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={salvandoDevedor}
                className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-semibold text-xs px-4"
              >
                {salvandoDevedor ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                    Salvando...
                  </>
                ) : devedorEmEdicao ? (
                  'Atualizar Devedor'
                ) : (
                  'Cadastrar Devedor'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmação de exclusão */}
      <AlertDialog
        open={Boolean(itemParaExcluir)}
        onOpenChange={(open) => !open && setItemParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base text-slate-100 font-bold">
              Confirmar exclusão
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja remover o devedor{' '}
              <strong className="text-slate-200">{itemParaExcluir?.nome}</strong> da base de dados?
              Esta ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleExcluirDevedor}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Modal Inteligente de Cobrança: 3 Tons (WhatsApp/E-mail) + Notificação Extrajudicial em PDF + IA */}
      <CobrancaInteligenteModal
        open={modalInteligenteAberto}
        onOpenChange={setModalInteligenteAberto}
        devedor={devedorParaCobrar}
        historicoGlobal={historicoGlobal}
        onHistoricoAtualizado={carregarDados}
      />

      {/* Modal da Ficha do Devedor com Linha do Tempo Cronológica Completa e Operador */}
      <FichaDevedorHistoricoModal
        open={modalFichaAberto}
        onOpenChange={setModalFichaAberto}
        devedor={devedorParaFicha}
        onAtualizado={carregarDados}
        onRenegociar={(d) => handleIniciarAcordo(d)}
      />

      {/* Modal de Acordo de Renegociação (RENEG) */}
      <NovoAcordoModal
        open={modalAcordoAberto}
        onOpenChange={setModalAcordoAberto}
        devedor={devedorParaAcordo}
        onAcordoCriado={carregarDados}
      />

      {/* Modal Aviso de Cobrança (para conta individual de faixas) */}
      <AvisoCobrancaModal
        open={avisoModalAberto}
        onOpenChange={setAvisoModalAberto}
        contaPrincipal={avisoContaPrincipal}
        todasPendenciasCliente={avisoPendenciasCliente}
        cliente={avisoCliente}
      />

      {/* Modal de Histórico Geral do Cliente */}
      <ModalHistoricoCliente
        open={modalHistoricoClienteAberto}
        onOpenChange={setModalHistoricoClienteAberto}
        cliente={clienteHistorico}
      />

      {/* Diálogo de confirmação de descarte: Recebimento rápido */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteReceberAberto}
        onConfirm={() => {
          setConfirmarDescarteReceberAberto(false)
          setModalReceberAberto(false)
        }}
        onCancel={() => setConfirmarDescarteReceberAberto(false)}
      />

      {/* Modal Baixar / Receber Conta Individual */}
      <Dialog
        open={modalReceberAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalReceber()
          } else {
            setModalReceberAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isReceberDirty}
          onCloseAttempt={tentarFecharModalReceber}
          className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <form onSubmit={handleConfirmarRecebimentoConta}>
            <DialogHeader>
              <div className="flex items-center gap-2 text-emerald-400">
                <CheckCircle2 className="h-5 w-5" />
                <DialogTitle className="text-base font-bold text-slate-100">
                  Confirmar Recebimento da Cobrança
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-slate-400">
                Confirme a data, forma de pagamento e a conta de destino para{' '}
                <strong className="text-slate-200">"{contaParaReceber?.descricao}"</strong> (
                <span className="text-emerald-400 font-bold">
                  {formatarMoeda(contaParaReceber?.valor || 0)}
                </span>
                ).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-300">Tipo de Pagamento *</Label>
                <div className="grid grid-cols-3 gap-2">
                  {TIPOS_PAGAMENTO.map((tp) => (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => setTipoPagamentoModal(tp.id)}
                      className={`py-2 px-2 rounded-lg border text-xs font-medium text-center transition-colors ${
                        tipoPagamentoModal === tp.id
                          ? 'bg-[#D4AF37] text-slate-950 border-[#D4AF37] font-semibold shadow-xs'
                          : 'bg-[#0B0C11] text-slate-300 border-[#222736] hover:bg-[#1a1f2e]'
                      }`}
                    >
                      {tp.nome}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="contaModalRec" className="text-xs font-semibold text-slate-300">
                  Conta em que entrou o valor *
                </Label>
                <Select value={contaBancariaModalId} onValueChange={setContaBancariaModalId}>
                  <SelectTrigger
                    id="contaModalRec"
                    className="bg-[#0B0C11] border-[#222736] text-slate-100"
                  >
                    <SelectValue placeholder="Selecione a conta" />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                    <SelectItem value="nenhuma" className="text-xs text-slate-400">
                      Nenhuma conta vinculada
                    </SelectItem>
                    {contasBancarias.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs text-slate-200">
                        {c.nome} ({c.tipo === 'caixa' ? 'Caixa' : c.instituicao})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="dataRecModal" className="text-xs font-semibold text-slate-300">
                  Data de Recebimento Efetivo *
                </Label>
                <Input
                  id="dataRecModal"
                  type="date"
                  value={dataRecebimentoModal}
                  onChange={(e) => setDataRecebimentoModal(e.target.value)}
                  className="bg-[#0B0C11] border-[#222736] text-slate-100"
                  required
                />
              </div>

              <label className="flex items-center gap-2 pt-1 text-xs text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={gerarReciboAoReceber}
                  onChange={(e) => setGerarReciboAoReceber(e.target.checked)}
                  className="rounded border-[#222736] text-[#D4AF37] focus:ring-[#D4AF37]"
                />
                <span className="font-semibold text-[#D4AF37]">
                  Gerar recibo oficial imediatamente e abrir visualização para impressão
                </span>
              </label>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalReceber}
                className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoRecebimento}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {salvandoRecebimento ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Registrando...
                  </>
                ) : (
                  'Confirmar Recebimento'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal de Recibo Oficial Imprimível */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />
    </div>
  )
}
