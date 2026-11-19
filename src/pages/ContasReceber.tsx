import { useEffect, useState, useMemo, useCallback, useRef } from 'react'
import {
  ArrowUpCircle,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  Loader2,
  AlertCircle,
  Building2,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  Calculator,
  Coins,
  CheckCircle2,
  Clock,
  RotateCcw,
  Check,
  CreditCard,
  Landmark,
  Wallet,
  ArrowRight,
  Handshake,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  FileText,
  X,
  CheckSquare,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Edit3,
  Layers,
  RefreshCw,
  CalendarDays,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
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
import { Link } from 'react-router-dom'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useAuth } from '@/contexts/AuthContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { contasReceberService } from '@/services/financeiro'
import { clientesService } from '@/services/clientes'
import { contasService, obterIdContaPadraoSicredi } from '@/services/contas'
import { recibosService } from '@/services/recibos'
import { calcularValorReciboContaReceber } from '@/services/recibosRegras'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { ConfirmarSemClienteDialog } from '@/components/ConfirmarSemClienteDialog'
import { ConfirmarExclusaoLoteDialog } from '@/components/ConfirmarExclusaoLoteDialog'
import { ModalEdicaoLote } from '@/components/ModalEdicaoLote'
import { ModalHistoricoCliente } from '@/components/ModalHistoricoCliente'
import { ModalRenegociacaoReceber } from '@/components/ModalRenegociacaoReceber'
import { ModalHistoricoRenegociacao } from '@/components/ModalHistoricoRenegociacao'
import { renegociacaoService } from '@/services/renegociacaoReceber'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import { ReciboModal } from '@/components/ReciboModal'
import { ImportarExtratoSicrediModal } from '@/components/ImportarExtratoSicrediModal'
import { IndicadorSugestaoInteligente } from '@/components/IndicadorSugestaoInteligente'
import { PeriodoFilterPopover } from '@/components/PeriodoFilterPopover'
import { useClassificacaoInteligente } from '@/hooks/useClassificacaoInteligente'
import {
  obterPrefixoCurso,
  listarOpcoesNomenclaturas,
  decomporNumeroDocumento,
} from '@/lib/nomenclaturaBoletos'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { obterStatusConta } from '@/utils/statusConta'
import { derivarSetorContas } from '@/utils/derivacaoSetor'
import {
  ModalidadeReceita,
  FrequenciaRecorrencia,
  gerarParcelasReceita,
  gerarRecorrenciasReceita,
  gerarNumeroBoletoParcela,
} from '@/utils/geradorReceitasAutomaticas'
import type {
  ContaReceber,
  Cliente,
  ContaBancaria,
  Setor,
  SetorInfo,
  StatusRecebimento,
  TipoPagamentoReceber,
  TipoPessoaConta,
  CursoEspecifico,
  Recibo,
} from '@/types/financeiro'
import {
  SETORES,
  CURSOS_OPCOES,
  TIPOS_PAGAMENTO,
  mapearTipoPagamentoReceber,
  formatarMoeda,
  formatarData,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'

/**
 * Helper para calcular o valor real de uma conta a receber para seleção em lote ou totalizadores:
 * - Se status === 'recebido' → valor_recebido (>0) senão valor
 * - Senão, se Number(saldo_restante) > 0 → saldo_restante
 * - Senão → Number(valor || 0)
 */
export function calcularValorContaParaSelecao(conta: {
  status?: string | null
  valor?: number | string | null
  valor_recebido?: number | string | null
  saldo_restante?: number | string | null
}): number {
  if (conta.status === 'recebido') {
    const numRecebido =
      conta.valor_recebido !== undefined && conta.valor_recebido !== null
        ? Number(conta.valor_recebido)
        : 0
    return numRecebido > 0 ? numRecebido : Number(conta.valor || 0)
  }

  const saldoNum =
    conta.saldo_restante !== undefined && conta.saldo_restante !== null
      ? Number(conta.saldo_restante)
      : 0

  if (saldoNum > 0) {
    return saldoNum
  }

  return Number(conta.valor || 0)
}

export default function ContasReceber() {
  const { user } = useAuth()
  const { currentOption, selectedMonth } = useMonthFilter()
  const { toast } = useToast()
  const {
    nomenclaturasBoletos,
    nomenclaturasMultiBoletos,
    setores,
    setoresLista,
    obterSubdivisoesDoSetor,
    obterNomeSetor,
    obterCorSetor,
  } = useConfiguracoes()

  // Opções de nomenclatura por curso obtidas dinamicamente das configurações
  const opcoesNomenclaturas = useMemo(() => {
    return listarOpcoesNomenclaturas(nomenclaturasMultiBoletos || nomenclaturasBoletos)
  }, [nomenclaturasMultiBoletos, nomenclaturasBoletos])

  const [receitas, setReceitas] = useState<ContaReceber[]>([])
  const [clientes, setClientes] = useState<Cliente[]>([])
  const [contas, setContas] = useState<ContaBancaria[]>([])
  const [loading, setLoading] = useState(true)

  // Histórico Geral do Cliente (Modal com suporte à edição via lápis)
  const [clienteHistorico, setClienteHistorico] = useState<Cliente | null>(null)
  const [modalHistoricoAberto, setModalHistoricoAberto] = useState(false)

  // Renegociação de Contas a Receber (modal de acordo + histórico)
  const [renegociacaoAberta, setRenegociacaoAberta] = useState(false)
  const [processandoRenegociacao, setProcessandoRenegociacao] = useState(false)
  const [historicoRenegociacaoAberto, setHistoricoRenegociacaoAberto] = useState(false)
  const [contaHistoricoRenegociacao, setContaHistoricoRenegociacao] = useState<ContaReceber | null>(
    null,
  )
  // Contas alvo da renegociação em aberto (seleção em lote OU linha individual)
  const contasParaRenegociacaoRef = useRef<ContaReceber[] | null>(null)
  const contasParaRenegociacaoAtual = contasParaRenegociacaoRef.current

  // Mapa de lookup de clientes por ID para acesso instantâneo e resolução de vínculos
  const clientesMap = useMemo(() => {
    const map = new Map<string, Cliente>()
    for (const c of clientes) {
      map.set(c.id, c)
    }
    return map
  }, [clientes])

  const [busca, setBusca] = useState('')
  const [filtroTipoPessoa, setFiltroTipoPessoa] = useState<string>('todos')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [filtroCliente, setFiltroCliente] = useState<string>('todos')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroConta, setFiltroConta] = useState<string>('todos')
  const [modoPeriodo, setModoPeriodo] = useState<'mes' | 'intervalo'>('mes')
  const [dataInicioPeriodo, setDataInicioPeriodo] = useState<string>('')
  const [dataFimPeriodo, setDataFimPeriodo] = useState<string>('')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Ordenação de colunas da tabela
  type ColunaOrdenacao =
    | 'data'
    | 'descricao'
    | 'cliente'
    | 'setor'
    | 'forma_conta'
    | 'situacao'
    | 'valor'

  const [colunaOrdenacao, setColunaOrdenacao] = useState<ColunaOrdenacao | null>(null)
  const [direcaoOrdenacao, setDirecaoOrdenacao] = useState<'asc' | 'desc'>('asc')

  const handleAlternarOrdenacao = (coluna: ColunaOrdenacao) => {
    if (colunaOrdenacao === coluna) {
      setDirecaoOrdenacao((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setColunaOrdenacao(coluna)
      setDirecaoOrdenacao('asc')
    }
    setPaginaAtual(1)
  }

  // Paginação sob demanda na tabela
  const [paginaAtual, setPaginaAtual] = useState(1)
  const [itensPorPagina, setItensPorPagina] = useState(25)

  // Modais de CRUD
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ContaReceber | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ContaReceber | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [confirmarDescarteReceitaAberto, setConfirmarDescarteReceitaAberto] = useState(false)
  const [confirmarSemClienteAberto, setConfirmarSemClienteAberto] = useState(false)

  // Modal de Baixa de Título (Total ou Parcial) com Desconto e Juros
  const [modalBaixaAberto, setModalBaixaAberto] = useState(false)
  const [itemParaBaixa, setItemParaBaixa] = useState<ContaReceber | null>(null)
  const [tipoBaixaModal, setTipoBaixaModal] = useState<'total' | 'parcial'>('total')
  const [valorBaixaModal, setValorBaixaModal] = useState<string>('')
  const [descontoBaixaModal, setDescontoBaixaModal] = useState<string>('')
  const [jurosBaixaModal, setJurosBaixaModal] = useState<string>('')
  const [dataRecebimentoBaixa, setDataRecebimentoBaixa] = useState<string>(
    new Date().toISOString().slice(0, 10),
  )
  const [formaPagamentoBaixa, setFormaPagamentoBaixa] = useState<string>('Pix')
  const [contaBaixaId, setContaBaixaId] = useState<string>('nenhuma')
  const [observacaoBaixa, setObservacaoBaixa] = useState<string>('')
  const [salvandoBaixa, setSalvandoBaixa] = useState(false)

  // Importação e Conciliação de Extrato Sicredi
  const [modalImportarExtratoAberto, setModalImportarExtratoAberto] = useState(false)

  // Visualização de Recibo
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Baixa e Ações em Lote (F1)
  const [selecionadasIds, setSelecionadasIds] = useState<string[]>([])
  const [modalLoteAberto, setModalLoteAberto] = useState(false)
  const [modalExclusaoLoteAberto, setModalExclusaoLoteAberto] = useState(false)
  const [modalEdicaoLoteAberto, setModalEdicaoLoteAberto] = useState(false)
  const [excluindoLote, setExcluindoLote] = useState(false)
  const [editandoLote, setEditandoLote] = useState(false)
  const [dataRecebimentoLote, setDataRecebimentoLote] = useState(
    new Date().toISOString().slice(0, 10),
  )
  const [tipoPagamentoLote, setTipoPagamentoLote] = useState<TipoPagamentoReceber>('pix')
  const [contaLoteId, setContaLoteId] = useState<string>('nenhuma')
  const [observacaoLote, setObservacaoLote] = useState<string>('')
  const [salvandoLote, setSalvandoLote] = useState(false)
  const [confirmarDescarteLoteAberto, setConfirmarDescarteLoteAberto] = useState(false)

  // Modalidade de Receita (Única | Parcelada | Recorrente)
  const [modalidadeReceita, setModalidadeReceita] = useState<ModalidadeReceita>('unica')

  // Parcelamento
  const [numeroParcelas, setNumeroParcelas] = useState<string>('2')
  const [dataPrimeiraParcela, setDataPrimeiraParcela] = useState<string>('')

  // Recorrência
  const [frequenciaRecorrencia, setFrequenciaRecorrencia] =
    useState<FrequenciaRecorrencia>('mensal')
  const [intervaloDiasRecorrencia, setIntervaloDiasRecorrencia] = useState<string>('30')
  const [quantidadeRecorrencias, setQuantidadeRecorrencias] = useState<string>('3')
  const [dataInicioRecorrencia, setDataInicioRecorrencia] = useState<string>('')

  // Formulário de Cadastro / Edição
  const [descricao, setDescricao] = useState('')
  const [tipoPessoa, setTipoPessoa] = useState<TipoPessoaConta>('pj')
  const [setor, setSetor] = useState<Setor>('contabil')
  const [curso, setCurso] = useState<CursoEspecifico>('Curso de Inglês')
  const [clienteId, setClienteId] = useState<string>('nenhum')
  const [origem, setOrigem] = useState('')
  const [valor, setValor] = useState<string>('')
  const [dataVencimento, setDataVencimento] = useState<string>('')
  const [tipoPagamento, setTipoPagamento] = useState<TipoPagamentoReceber>('pix')
  const [contaId, setContaId] = useState<string>('nenhuma')
  const [status, setStatus] = useState<StatusRecebimento>('pendente')
  const [dataRecebimento, setDataRecebimento] = useState<string>('')

  // Boleto no Cadastro / Edição da Receita (Nomenclatura por curso + Número do documento)
  const [nomenclaturaBoleto, setNomenclaturaBoleto] = useState<string>('INGLES')
  const [numeroDocBoleto, setNumeroDocBoleto] = useState<string>('')
  const [editouNomenclaturaManual, setEditouNomenclaturaManual] = useState<boolean>(false)

  // Sugere o prefixo de nomenclatura com base no setor e curso/subdivisão atual
  const sugerirPrefixoBoleto = useCallback(
    (novoSetor: Setor, novoCursoOuSub?: string) => {
      const mapConfig = nomenclaturasMultiBoletos || nomenclaturasBoletos
      const alvo = (novoCursoOuSub || '').trim()

      // Tratamento prioritário e inambíguo por subdivisão informada
      if (alvo) {
        return obterPrefixoCurso(alvo, mapConfig)
      }

      if (novoSetor === 'cursos_treinamentos') {
        return obterPrefixoCurso(curso, mapConfig)
      }
      if (novoSetor === 'contabil') {
        const siglas = nomenclaturasMultiBoletos?.['Serviços Contábeis']
        if (siglas && siglas.length > 0) return siglas[0]
        return nomenclaturasBoletos['Serviços Contábeis'] || 'CONT'
      }
      if (novoSetor === 'marketing') {
        const siglas = nomenclaturasMultiBoletos?.['Marketing']
        if (siglas && siglas.length > 0) return siglas[0]
        return nomenclaturasBoletos['Marketing'] || 'MKT'
      }
      return obterPrefixoCurso(novoSetor, mapConfig)
    },
    [curso, nomenclaturasMultiBoletos, nomenclaturasBoletos],
  )

  // Classificação Automática Inteligente
  const {
    sugestaoAtual,
    sugestaoFoiAplicada,
    resetarSugestao,
    marcarAlteracaoManual,
    aprenderComSalvamento,
  } = useClassificacaoInteligente({
    descricao,
    setorAtual: setor,
    cursoAtual: curso,
    origemLancamento: 'receber',
    ativo: modalAberto && !itemEmEdicao,
    onAplicarSugestao: ({ setor: novoSetor, curso: novoCurso }) => {
      setSetor(novoSetor)
      const subdivisoes = obterSubdivisoesDoSetor(novoSetor)
      let cursoOuSub = ''
      if (novoSetor === 'cursos_treinamentos') {
        const c = novoCurso || 'Curso de Inglês'
        setCurso(c)
        setOrigem(c)
        cursoOuSub = c
      } else if (subdivisoes.length > 0) {
        // Se a origem atual ainda for válida neste setor, mantém; senão usa a primeira
        if (!subdivisoes.includes(origem)) {
          setOrigem(subdivisoes[0])
          cursoOuSub = subdivisoes[0]
        } else {
          cursoOuSub = origem
        }
      } else {
        setOrigem('')
      }
      if (!editouNomenclaturaManual) {
        setNomenclaturaBoleto(sugerirPrefixoBoleto(novoSetor, cursoOuSub))
      }
    },
  })

  // Verificação de alterações não salvas (isDirty) para Receita (Criar / Editar)
  const isReceitaDirty = useMemo(() => {
    if (!modalAberto) return false
    if (!itemEmEdicao) {
      const today = new Date().toISOString().slice(0, 10)
      const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
      const defaultContaId = obterIdContaPadraoSicredi(contas, 'nenhuma')
      const subsContabil = obterSubdivisoesDoSetor('contabil')
      const defaultOrigem = subsContabil[0] || 'Honorários'

      return Boolean(
        modalidadeReceita !== 'unica' ||
        descricao.trim() ||
        tipoPessoa !== 'pj' ||
        valor.trim() ||
        setor !== 'contabil' ||
        origem !== defaultOrigem ||
        curso !== 'Curso de Inglês' ||
        clienteId !== 'nenhum' ||
        dataVencimento !== defaultData ||
        tipoPagamento !== 'pix' ||
        contaId !== defaultContaId ||
        status !== 'pendente' ||
        dataRecebimento.trim() ||
        numeroDocBoleto.trim(),
      )
    }

    const dvOriginal = itemEmEdicao.data_vencimento ? itemEmEdicao.data_vencimento.slice(0, 10) : ''
    const drOriginal = itemEmEdicao.data_recebimento
      ? itemEmEdicao.data_recebimento.slice(0, 10)
      : ''
    const docOriginal = itemEmEdicao.numero_documento || itemEmEdicao.identificador_titulo || ''
    const { numero: numDocOrig } = decomporNumeroDocumento(docOriginal, opcoesNomenclaturas)
    const tpOriginal = itemEmEdicao.tipo_pessoa || 'pj'

    return (
      descricao.trim() !== (itemEmEdicao.descricao || '').trim() ||
      tipoPessoa !== tpOriginal ||
      valor.trim() !== String(itemEmEdicao.valor ?? '').trim() ||
      setor !== itemEmEdicao.setor ||
      origem !== (itemEmEdicao.origem || '') ||
      curso !== ((itemEmEdicao.curso as CursoEspecifico) || 'Curso de Inglês') ||
      clienteId !== (itemEmEdicao.cliente || 'nenhum') ||
      dataVencimento !== dvOriginal ||
      tipoPagamento !== (itemEmEdicao.tipo_pagamento || 'pix') ||
      contaId !== (itemEmEdicao.conta || 'nenhuma') ||
      status !== (itemEmEdicao.status || 'pendente') ||
      dataRecebimento !== drOriginal ||
      numeroDocBoleto.trim() !== (numDocOrig || '').trim()
    )
  }, [
    modalAberto,
    itemEmEdicao,
    selectedMonth,
    contas,
    obterSubdivisoesDoSetor,
    descricao,
    tipoPessoa,
    valor,
    setor,
    origem,
    curso,
    clienteId,
    dataVencimento,
    tipoPagamento,
    contaId,
    status,
    dataRecebimento,
    numeroDocBoleto,
    opcoesNomenclaturas,
  ])

  // Verificação de alterações no modal de baixa em lote
  const isLoteDirty = useMemo(() => {
    if (!modalLoteAberto) return false
    const hoje = new Date().toISOString().slice(0, 10)
    return Boolean(
      (dataRecebimentoLote && dataRecebimentoLote !== hoje) ||
      tipoPagamentoLote !== 'pix' ||
      contaLoteId !== 'nenhuma' ||
      observacaoLote.trim(),
    )
  }, [modalLoteAberto, dataRecebimentoLote, tipoPagamentoLote, contaLoteId, observacaoLote])

  const tentarFecharModalReceita = () => {
    if (isReceitaDirty) {
      setConfirmarDescarteReceitaAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const tentarFecharModalBaixa = () => {
    setModalBaixaAberto(false)
    setItemParaBaixa(null)
  }

  const tentarFecharModalLote = () => {
    if (isLoteDirty) {
      setConfirmarDescarteLoteAberto(true)
    } else {
      setModalLoteAberto(false)
    }
  }

  // Carregamento de clientes e contas bancárias (apenas uma vez no início)
  const carregarAuxiliares = useCallback(async () => {
    try {
      const [recordsClientes, recordsContas] = await Promise.all([
        clientesService.listar(),
        contasService.listar(),
      ])
      setClientes(recordsClientes)
      setContas(recordsContas)
    } catch (err) {
      console.error('Erro ao listar dados auxiliares:', err)
    }
  }, [])

  // Carregamento de Contas a Receber: quando em modo mês com filtro ativo busca o mês;
  // em modo intervalo ou quando ver todos meses, busca sem restrição de mês no backend
  const carregarReceitas = useCallback(async () => {
    setLoading(true)
    try {
      const mesParam = modoPeriodo === 'mes' && apenasMesSelecionado ? selectedMonth : undefined
      const recordsReceber = await contasReceberService.listarPorMes(mesParam)
      setReceitas(recordsReceber)
    } catch (err) {
      console.error('Erro ao carregar contas a receber:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as contas a receber.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [modoPeriodo, apenasMesSelecionado, selectedMonth, toast])

  const carregarDadosCompletos = useCallback(async () => {
    await Promise.all([carregarAuxiliares(), carregarReceitas()])
  }, [carregarAuxiliares, carregarReceitas])

  // Recarrega sempre que o mês ou a opção apenasMesSelecionado mudar
  useEffect(() => {
    carregarAuxiliares()
  }, [carregarAuxiliares])

  useEffect(() => {
    carregarReceitas()
    setPaginaAtual(1)
  }, [carregarReceitas])

  // Realtime com atualização granular para evitar re-fetch completo quando apenas um item muda
  useRealtime<ContaReceber>('contas_receber', (e) => {
    if (e.action === 'create') {
      const novo = e.record
      // Se estamos filtrando pelo mês, só adiciona se pertencer ao mês selecionado
      if (
        !apenasMesSelecionado ||
        !novo.data_vencimento ||
        novo.data_vencimento.startsWith(selectedMonth)
      ) {
        setReceitas((prev) => {
          if (prev.some((item) => item.id === novo.id)) return prev
          return [novo, ...prev]
        })
      }
    } else if (e.action === 'update') {
      const atualizado = e.record
      setReceitas((prev) => {
        const existe = prev.some((item) => item.id === atualizado.id)
        if (!existe) {
          if (
            !apenasMesSelecionado ||
            !atualizado.data_vencimento ||
            atualizado.data_vencimento.startsWith(selectedMonth)
          ) {
            return [atualizado, ...prev]
          }
          return prev
        }
        // Se mudou de mês e estamos filtrando pelo mês selecionado, remove da lista atual
        if (
          apenasMesSelecionado &&
          atualizado.data_vencimento &&
          !atualizado.data_vencimento.startsWith(selectedMonth)
        ) {
          return prev.filter((item) => item.id !== atualizado.id)
        }
        return prev.map((item) => (item.id === atualizado.id ? { ...item, ...atualizado } : item))
      })
    } else if (e.action === 'delete') {
      const removidoId = e.record.id
      setReceitas((prev) => prev.filter((item) => item.id !== removidoId))
    }
  })

  useRealtime<Cliente>('clientes', () => {
    clientesService
      .listar()
      .then(setClientes)
      .catch(() => {})
  })

  useRealtime<ContaBancaria>('contas', () => {
    contasService
      .listar()
      .then(setContas)
      .catch(() => {})
  })

  // Ao alterar o setor no modal, sincroniza subdivisão, curso e sugere prefixo de boleto
  const handleSetorChange = (novoSetor: Setor) => {
    setSetor(novoSetor)
    const subdivisoes = obterSubdivisoesDoSetor(novoSetor)
    let cursoOuSubDefinido = ''
    if (novoSetor === 'cursos_treinamentos') {
      setCurso('Curso de Inglês')
      setOrigem('Curso de Inglês')
      cursoOuSubDefinido = 'Curso de Inglês'
    } else if (subdivisoes.length > 0) {
      setOrigem(subdivisoes[0])
      cursoOuSubDefinido = subdivisoes[0]
    } else {
      setOrigem('')
    }

    if (!editouNomenclaturaManual) {
      setNomenclaturaBoleto(sugerirPrefixoBoleto(novoSetor, cursoOuSubDefinido))
    }
  }

  // Ao alterar o curso específico no modal de cursos
  const handleCursoChange = (novoCurso: CursoEspecifico) => {
    setCurso(novoCurso)
    setOrigem(novoCurso)
    if (!editouNomenclaturaManual) {
      setNomenclaturaBoleto(sugerirPrefixoBoleto('cursos_treinamentos', novoCurso))
    }
  }

  // Abrir modal para novo registro
  const handleNovo = () => {
    setItemEmEdicao(null)
    resetarSugestao()
    setModalidadeReceita('unica')
    setNumeroParcelas('2')
    setFrequenciaRecorrencia('mensal')
    setIntervaloDiasRecorrencia('30')
    setQuantidadeRecorrencias('3')
    setDescricao('')
    setTipoPessoa('pj') // Pessoa Jurídica como padrão
    setSetor('contabil')
    setCurso('Curso de Inglês')
    setClienteId('nenhum')
    const subsContabil = obterSubdivisoesDoSetor('contabil')
    const primeiraSub = subsContabil[0] || 'Honorários'
    setOrigem(primeiraSub)
    setValor('')
    const today = new Date().toISOString().slice(0, 10)
    const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
    setDataVencimento(defaultData)
    setDataPrimeiraParcela(defaultData)
    setDataInicioRecorrencia(defaultData)
    setTipoPagamento('pix')
    // Padrão: Conta Sicredi (ou primeira da lista se não encontrar)
    setContaId(obterIdContaPadraoSicredi(contas, 'nenhuma'))
    setStatus('pendente')
    setDataRecebimento('')

    // Resetar bloco do Boleto
    setEditouNomenclaturaManual(false)
    setNumeroDocBoleto('')
    setNomenclaturaBoleto(sugerirPrefixoBoleto('contabil', primeiraSub))

    setModalAberto(true)
  }

  // Abrir modal para editar
  const handleEditar = (item: ContaReceber) => {
    setItemEmEdicao(item)
    resetarSugestao()
    setModalidadeReceita('unica')
    setDescricao(item.descricao)
    setTipoPessoa(item.tipo_pessoa || 'pj')
    const setorDerivado = derivarSetorContas({
      setor: item.setor,
      origem: item.origem,
      curso: item.curso as string,
      descricao: item.descricao,
    })
    setSetor(setorDerivado)
    const itemCurso = (item.curso as CursoEspecifico) || 'Curso de Inglês'
    setCurso(itemCurso)
    setClienteId(item.cliente || 'nenhum')
    setOrigem(item.origem || '')
    setValor(String(item.valor))
    const dv = item.data_vencimento ? item.data_vencimento.slice(0, 10) : ''
    setDataVencimento(dv)
    setTipoPagamento(item.tipo_pagamento || 'pix')
    setContaId(item.conta || 'nenhuma')
    const st = item.status || 'pendente'
    setStatus(st)
    const dr = item.data_recebimento ? item.data_recebimento.slice(0, 10) : ''
    setDataRecebimento(dr)

    // Pré-preencher campos de Boleto a partir de numero_documento existente
    const docOriginal = item.numero_documento || item.identificador_titulo || ''
    const { prefixo: prefDoc, numero: numDoc } = decomporNumeroDocumento(
      docOriginal,
      opcoesNomenclaturas,
    )

    if (prefDoc) {
      setNomenclaturaBoleto(prefDoc)
      setNumeroDocBoleto(numDoc)
      setEditouNomenclaturaManual(true)
    } else if (numDoc) {
      // Tem número mas sem prefixo salvo: sugere pelo curso/setor da conta
      const sugerido = sugerirPrefixoBoleto(
        item.setor,
        item.setor === 'cursos_treinamentos' ? itemCurso : item.origem,
      )
      setNomenclaturaBoleto(sugerido)
      setNumeroDocBoleto(numDoc)
      setEditouNomenclaturaManual(false)
    } else {
      const sugerido = sugerirPrefixoBoleto(
        item.setor,
        item.setor === 'cursos_treinamentos' ? itemCurso : item.origem,
      )
      setNomenclaturaBoleto(sugerido)
      setNumeroDocBoleto('')
      setEditouNomenclaturaManual(false)
    }

    setModalAberto(true)
  }

  // Prévia calculada em tempo real para parcelamento e recorrência
  const listaPreviaGerada = useMemo(() => {
    const valorNum = parseFloat(valor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) return []

    if (!itemEmEdicao && modalidadeReceita === 'parcelada') {
      const nParc = parseInt(numeroParcelas, 10)
      const dataBase = dataPrimeiraParcela || dataVencimento
      if (isNaN(nParc) || nParc <= 0 || !dataBase) return []

      // Montar número do boleto base se for boleto
      let boletoBaseStr: string | undefined = undefined
      if (tipoPagamento === 'boleto') {
        const numTrim = numeroDocBoleto.trim()
        const prefTrim = (nomenclaturaBoleto || '').trim().toUpperCase()
        if (prefTrim && numTrim) {
          boletoBaseStr = `${prefTrim} ${numTrim}`
        } else if (numTrim) {
          boletoBaseStr = numTrim
        }
      }

      return gerarParcelasReceita({
        descricaoBase: descricao,
        valorTotal: valorNum,
        numeroParcelas: nParc,
        dataPrimeiraParcela: dataBase,
        numeroBoletoBase: boletoBaseStr,
      })
    }

    if (!itemEmEdicao && modalidadeReceita === 'recorrente') {
      const qte = parseInt(quantidadeRecorrencias, 10)
      const dataBase = dataInicioRecorrencia || dataVencimento
      if (isNaN(qte) || qte <= 0 || !dataBase) return []
      const intDias = parseInt(intervaloDiasRecorrencia, 10) || 30
      return gerarRecorrenciasReceita({
        descricaoBase: descricao,
        valorPorPeriodo: valorNum,
        frequencia: frequenciaRecorrencia,
        intervaloPersonalizadoDias: intDias,
        dataInicio: dataBase,
        quantidadeRepeticoes: qte,
      })
    }

    return []
  }, [
    itemEmEdicao,
    modalidadeReceita,
    descricao,
    valor,
    numeroParcelas,
    dataPrimeiraParcela,
    dataVencimento,
    quantidadeRecorrencias,
    dataInicioRecorrencia,
    frequenciaRecorrencia,
    intervaloDiasRecorrencia,
    tipoPagamento,
    numeroDocBoleto,
    nomenclaturaBoleto,
  ])

  // Execução efetiva da gravação da receita (Única, Parcelada ou Recorrente)
  const executarGravacaoReceita = async () => {
    const valorNum = parseFloat(valor.replace(',', '.'))
    const subsCalculadas = obterSubdivisoesDoSetor(setor)
    const origemCalculada =
      setor === 'cursos_treinamentos' ? curso : origem || subsCalculadas[0] || ''

    // Montagem do numero_documento quando tipo_pagamento for 'boleto'
    let numeroDocFinalModal: string | null = null
    if (tipoPagamento === 'boleto') {
      const numTrim = numeroDocBoleto.trim()
      const prefTrim = (nomenclaturaBoleto || '').trim().toUpperCase()
      if (prefTrim && numTrim) {
        numeroDocFinalModal = `${prefTrim} ${numTrim}`
      } else if (numTrim) {
        numeroDocFinalModal = numTrim
      } else {
        numeroDocFinalModal = null
      }
    } else {
      // Se não for boleto, mantém o que já existia em edição ou nulo
      numeroDocFinalModal = itemEmEdicao?.numero_documento || null
    }

    setSalvando(true)
    try {
      // 1. Edição de conta existente (sempre única)
      if (itemEmEdicao) {
        const valorRecebidoCalculado =
          status === 'recebido'
            ? itemEmEdicao?.valor_recebido && Number(itemEmEdicao.valor_recebido) > 0
              ? Number(itemEmEdicao.valor_recebido)
              : valorNum
            : null

        await contasReceberService.atualizar(itemEmEdicao.id, {
          descricao: descricao.trim(),
          setor,
          origem: origemCalculada,
          valor: valorNum,
          valor_recebido: valorRecebidoCalculado,
          data_vencimento: `${dataVencimento} 12:00:00.000Z`,
          cliente: clienteId !== 'nenhum' ? clienteId : null,
          conta: contaId !== 'nenhuma' ? contaId : null,
          curso: setor === 'cursos_treinamentos' ? curso : null,
          tipo_pagamento: tipoPagamento,
          status,
          tipo_pessoa: tipoPessoa,
          numero_documento: numeroDocFinalModal || null,
          data_recebimento:
            status === 'recebido'
              ? dataRecebimento
                ? `${dataRecebimento} 12:00:00.000Z`
                : `${dataVencimento} 12:00:00.000Z`
              : null,
        })

        toast({
          title: 'Receita atualizada!',
          description: 'A receita foi editada com sucesso.',
        })
      }
      // 2. Criação Parcelada
      else if (modalidadeReceita === 'parcelada') {
        const parcelamentoId = `PARC-${Date.now().toString(36).toUpperCase()}`
        const listaParcelas = listaPreviaGerada

        if (listaParcelas.length === 0) {
          throw new Error('Nenhuma parcela pôde ser calculada. Verifique os valores informados.')
        }

        const totalParcelas = listaParcelas.length

        // Gravação sequencial para manter integridade e ordem
        for (let idx = 0; idx < listaParcelas.length; idx++) {
          const itemP = listaParcelas[idx]
          let numDocParcela = itemP.numeroDocumento
          if (!numDocParcela && tipoPagamento === 'boleto' && numeroDocFinalModal) {
            numDocParcela = gerarNumeroBoletoParcela(numeroDocFinalModal, idx)
          }

          await contasReceberService.criar({
            descricao: itemP.descricao,
            setor,
            origem: origemCalculada,
            valor: itemP.valor,
            data_vencimento: `${itemP.dataVencimento} 12:00:00.000Z`,
            cliente: clienteId !== 'nenhum' ? clienteId : undefined,
            curso: setor === 'cursos_treinamentos' ? curso : undefined,
            tipo_pagamento: tipoPagamento,
            conta: contaId !== 'nenhuma' ? contaId : undefined,
            status: 'pendente',
            tipo_pessoa: tipoPessoa,
            numero_documento: numDocParcela || undefined,
            parcelamento_id: parcelamentoId,
            parcela_numero: itemP.numero,
            parcela_total: totalParcelas,
            valor_total_parcelamento: valorNum,
          })
        }

        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )

        toast({
          title: 'Parcelamento gerado com sucesso!',
          description: `${totalParcelas} parcelas criadas com sucesso no total de ${formatarMoeda(valorNum)}.`,
        })
      }
      // 3. Criação Recorrente
      else if (modalidadeReceita === 'recorrente') {
        const recorrenciaId = `REC-${Date.now().toString(36).toUpperCase()}`
        const listaRecorrentes = listaPreviaGerada

        if (listaRecorrentes.length === 0) {
          throw new Error(
            'Nenhuma receita recorrente pôde ser calculada. Verifique os valores informados.',
          )
        }

        const totalRecorrencias = listaRecorrentes.length

        for (const itemR of listaRecorrentes) {
          await contasReceberService.criar({
            descricao: itemR.descricao,
            setor,
            origem: origemCalculada,
            valor: itemR.valor,
            data_vencimento: `${itemR.dataVencimento} 12:00:00.000Z`,
            cliente: clienteId !== 'nenhum' ? clienteId : undefined,
            curso: setor === 'cursos_treinamentos' ? curso : undefined,
            tipo_pagamento: tipoPagamento,
            conta: contaId !== 'nenhuma' ? contaId : undefined,
            status: 'pendente',
            tipo_pessoa: tipoPessoa,
            numero_documento: numeroDocFinalModal || undefined,
            parcelamento_id: recorrenciaId,
            parcela_numero: itemR.numero,
            parcela_total: totalRecorrencias,
            observacao: `Receita gerada por recorrência (${frequenciaRecorrencia}).`,
          })
        }

        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )

        toast({
          title: 'Recorrências geradas com sucesso!',
          description: `${totalRecorrencias} receitas recorrentes criadas com sucesso.`,
        })
      }
      // 4. Criação Única (Comportamento original preservado)
      else {
        const valorRecebidoCalculado = status === 'recebido' ? valorNum : undefined

        const payload = {
          descricao: descricao.trim(),
          setor,
          origem: origemCalculada,
          valor: valorNum,
          valor_recebido: valorRecebidoCalculado,
          data_vencimento: `${dataVencimento} 12:00:00.000Z`,
          cliente: clienteId !== 'nenhum' ? clienteId : undefined,
          curso: setor === 'cursos_treinamentos' ? curso : undefined,
          tipo_pagamento: tipoPagamento,
          conta: contaId !== 'nenhuma' ? contaId : undefined,
          status,
          tipo_pessoa: tipoPessoa,
          numero_documento: numeroDocFinalModal || undefined,
          data_recebimento:
            status === 'recebido'
              ? dataRecebimento
                ? `${dataRecebimento} 12:00:00.000Z`
                : `${dataVencimento} 12:00:00.000Z`
              : undefined,
        }

        await contasReceberService.criar(payload)
        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )
        toast({
          title: 'Receita cadastrada!',
          description: 'Nova receita registrada com sucesso no sistema.',
        })
      }

      setConfirmarSemClienteAberto(false)
      setModalAberto(false)
      await carregarReceitas()
    } catch (err: unknown) {
      console.error('Erro ao salvar conta a receber:', err)
      const acaoTexto = itemEmEdicao
        ? 'atualizar a receita'
        : modalidadeReceita === 'parcelada'
          ? 'gerar o parcelamento da receita'
          : modalidadeReceita === 'recorrente'
            ? 'gerar as receitas recorrentes'
            : 'cadastrar a receita'
      const mensagemAmigavel = formatarMensagemErroPt(err, acaoTexto)
      toast({
        title: itemEmEdicao ? 'Erro ao atualizar receita' : 'Erro ao salvar receitas',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Validação pré-salvamento e controle de confirmação para salvar sem cliente
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!itemEmEdicao && modalidadeReceita === 'parcelada') {
      const dataBase = dataPrimeiraParcela || dataVencimento
      if (!descricao.trim() || !valor || !dataBase) {
        toast({
          title: 'Campos incompletos',
          description: 'Por favor, preencha descrição, valor total e data da 1ª parcela.',
          variant: 'destructive',
        })
        return
      }

      const valorNum = parseFloat(valor.replace(',', '.'))
      if (isNaN(valorNum) || valorNum <= 0) {
        toast({
          title: 'Valor total inválido',
          description: 'Informe um valor total numérico positivo maior que zero.',
          variant: 'destructive',
        })
        return
      }

      const nParc = parseInt(numeroParcelas, 10)
      if (isNaN(nParc) || nParc < 2) {
        toast({
          title: 'Número de parcelas inválido',
          description: 'Informe no mínimo 2 parcelas para o parcelamento.',
          variant: 'destructive',
        })
        return
      }

      if (nParc > 120) {
        toast({
          title: 'Limite de parcelas excedido',
          description: 'O número máximo permitido é de 120 parcelas.',
          variant: 'destructive',
        })
        return
      }

      if (!clienteId || clienteId === 'nenhum') {
        setConfirmarSemClienteAberto(true)
        return
      }

      await executarGravacaoReceita()
      return
    }

    if (!itemEmEdicao && modalidadeReceita === 'recorrente') {
      const dataBase = dataInicioRecorrencia || dataVencimento
      if (!descricao.trim() || !valor || !dataBase) {
        toast({
          title: 'Campos incompletos',
          description: 'Por favor, preencha descrição, valor por período e data de início.',
          variant: 'destructive',
        })
        return
      }

      const valorNum = parseFloat(valor.replace(',', '.'))
      if (isNaN(valorNum) || valorNum <= 0) {
        toast({
          title: 'Valor inválido',
          description: 'Informe um valor por período numérico positivo maior que zero.',
          variant: 'destructive',
        })
        return
      }

      const qte = parseInt(quantidadeRecorrencias, 10)
      if (isNaN(qte) || qte < 2) {
        toast({
          title: 'Repetições inválidas',
          description: 'Informe no mínimo 2 repetições para a receita recorrente.',
          variant: 'destructive',
        })
        return
      }

      if (qte > 60) {
        toast({
          title: 'Limite de repetições excedido',
          description: 'O limite máximo para geração antecipada é de 60 períodos.',
          variant: 'destructive',
        })
        return
      }

      if (frequenciaRecorrencia === 'dias') {
        const dias = parseInt(intervaloDiasRecorrencia, 10)
        if (isNaN(dias) || dias <= 0) {
          toast({
            title: 'Intervalo em dias inválido',
            description: 'Informe um número de dias maior que zero.',
            variant: 'destructive',
          })
          return
        }
      }

      if (!clienteId || clienteId === 'nenhum') {
        setConfirmarSemClienteAberto(true)
        return
      }

      await executarGravacaoReceita()
      return
    }

    // Modalidade Única (ou Edição)
    if (!descricao.trim() || !valor || !dataVencimento) {
      toast({
        title: 'Campos incompletos',
        description: 'Por favor, preencha descrição, valor e data de vencimento.',
        variant: 'destructive',
      })
      return
    }

    const valorNum = parseFloat(valor.replace(',', '.'))
    if (isNaN(valorNum) || valorNum <= 0) {
      toast({
        title: 'Valor inválido',
        description: 'Informe um valor numérico positivo maior que zero.',
        variant: 'destructive',
      })
      return
    }

    // Se não houver cliente selecionado, pede confirmação explícita ao usuário em português
    if (!clienteId || clienteId === 'nenhum') {
      setConfirmarSemClienteAberto(true)
      return
    }

    // Com cliente selecionado, salva diretamente
    await executarGravacaoReceita()
  }

  // Abrir modal de Baixa de Título (Total ou Parcial) com Desconto e Juros
  const handleAbrirBaixa = (item: ContaReceber) => {
    setItemParaBaixa(item)
    setTipoBaixaModal('total')
    setDescontoBaixaModal('')
    setJurosBaixaModal('')

    const saldo =
      item.saldo_restante !== undefined && item.saldo_restante !== null
        ? Number(item.saldo_restante)
        : Number(item.valor || 0) - Number(item.total_recebido || 0)
    const saldoSeguro = saldo > 0 ? saldo : Number(item.valor || 0)
    setValorBaixaModal(saldoSeguro > 0 ? saldoSeguro.toFixed(2) : '')
    setDataRecebimentoBaixa(new Date().toISOString().slice(0, 10))
    setFormaPagamentoBaixa('Pix')
    setContaBaixaId(item.conta || obterIdContaPadraoSicredi(contas, 'nenhuma'))
    setObservacaoBaixa('')
    setModalBaixaAberto(true)
  }

  // Confirmar Baixa (chama contasReceberService.registrarBaixa)
  const handleConfirmarBaixa = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!itemParaBaixa) return

    const saldoCalculado =
      itemParaBaixa.saldo_restante !== undefined && itemParaBaixa.saldo_restante !== null
        ? Number(itemParaBaixa.saldo_restante)
        : Number(itemParaBaixa.valor || 0) - Number(itemParaBaixa.total_recebido || 0)
    const saldoBase = saldoCalculado > 0 ? saldoCalculado : Number(itemParaBaixa.valor || 0)

    const jurosNum = Math.max(0, parseFloat(jurosBaixaModal.replace(',', '.')) || 0)
    const descontoNum = Math.max(0, parseFloat(descontoBaixaModal.replace(',', '.')) || 0)
    const saldoAjustado = Number((saldoBase + jurosNum - descontoNum).toFixed(2))

    if (saldoAjustado < 0) {
      toast({
        title: 'Desconto excessivo',
        description: `O desconto (${formatarMoeda(descontoNum)}) não pode ser superior ao saldo com juros (${formatarMoeda(saldoBase + jurosNum)}).`,
        variant: 'destructive',
      })
      return
    }

    let valorEfetivo = saldoAjustado
    if (tipoBaixaModal === 'parcial') {
      const parsed = parseFloat(valorBaixaModal.replace(',', '.'))
      if (isNaN(parsed) || parsed < 0.01) {
        toast({
          title: 'Valor inválido',
          description: 'O valor da baixa deve ser de pelo menos R$ 0,01.',
          variant: 'destructive',
        })
        return
      }
      if (parsed > saldoAjustado + 0.009) {
        toast({
          title: 'Valor excede o saldo ajustado',
          description: `O valor não pode ser maior que o saldo ajustado de ${formatarMoeda(saldoAjustado)}.`,
          variant: 'destructive',
        })
        return
      }
      valorEfetivo = parsed
    } else {
      valorEfetivo = saldoAjustado
    }

    setSalvandoBaixa(true)
    try {
      const usuarioNome = user?.nome || user?.name || user?.email || 'Usuário'
      await contasReceberService.registrarBaixa(itemParaBaixa.id, {
        tipoBaixa: tipoBaixaModal,
        valorBaixa: valorEfetivo,
        dataRecebimento: dataRecebimentoBaixa || new Date().toISOString().slice(0, 10),
        formaPagamento: formaPagamentoBaixa,
        formaQuitacao: formaPagamentoBaixa,
        contaId: contaBaixaId !== 'nenhuma' ? contaBaixaId : undefined,
        observacao: observacaoBaixa.trim() || undefined,
        desconto: descontoNum > 0 ? descontoNum : undefined,
        juros: jurosNum > 0 ? jurosNum : undefined,
        usuarioNome,
      })

      toast({
        title:
          tipoBaixaModal === 'total' ? 'Título quitado com sucesso!' : 'Baixa parcial registrada!',
        description: `Recebimento de ${formatarMoeda(valorEfetivo)} registrado para "${itemParaBaixa.descricao}".`,
      })

      setModalBaixaAberto(false)
      setItemParaBaixa(null)
      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar baixa',
        description: error?.message || 'Falha ao processar o recebimento do título.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoBaixa(false)
    }
  }

  // Visualizar ou abrir recibo de uma receita
  const handleVerReciboReceita = async (item: ContaReceber) => {
    try {
      let rec = await recibosService.buscarPorReferencia(item.id)
      if (!rec) {
        // Se ainda não existia, gera sob demanda
        const clienteNome = item.expand?.cliente?.nome || 'Cliente / Aluno'
        const docCliente = item.expand?.cliente?.cpf_cnpj || ''
        const forma = item.tipo_pagamento ? item.tipo_pagamento.toUpperCase() : 'PIX'
        const valorRecibo = calcularValorReciboContaReceber(item)
        rec = await recibosService.criar({
          tipo: 'Vinculado',
          origem: 'Contas a Receber',
          natureza: 'Entrada',
          referencia_id: item.id,
          nome_pessoa: clienteNome,
          documento: docCliente,
          valor: valorRecibo,
          data: item.data_recebimento || item.data_vencimento || new Date().toISOString(),
          descricao: `Recebimento referente a: ${item.descricao}${item.curso ? ` (${item.curso})` : ''}`,
          forma_pagamento: forma,
          observacao: 'Recibo gerado automaticamente a partir de Contas a Receber.',
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível localizar ou gerar o recibo desta conta.',
        variant: 'destructive',
      })
    }
  }

  // Ação rápida "Reabrir Receita" (volta para status: pendente com reset completo)
  const handleReabrirReceita = async (item: ContaReceber) => {
    try {
      const atualizada = await contasReceberService.reabrirComoPendente(item.id)
      toast({
        title: 'Receita reaberta',
        description: `Status da receita "${item.descricao}" alterado para pendente e valores resetados.`,
      })
      // Atualização imediata no estado local
      setReceitas((prev) =>
        prev.map((r) =>
          r.id === item.id
            ? {
                ...r,
                ...atualizada,
                status: 'pendente',
                data_recebimento: undefined,
                valor_recebido: 0,
                tipo_ajuste: 'nenhum',
                valor_ajuste: 0,
                tipo_valor_ajuste: undefined,
                ajuste_original_input: 0,
                conciliado: false,
                data_conciliacao: undefined,
              }
            : r,
        ),
      )
      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao reabrir receita',
        description: error?.message || 'Falha ao reabrir conta a receber.',
        variant: 'destructive',
      })
    }
  }

  // Confirmar exclusão
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await contasReceberService.excluir(itemParaExcluir.id)
      toast({
        title: 'Receita excluída!',
        description: 'O lançamento de receita foi removido com sucesso.',
      })
      const idExcluido = itemParaExcluir.id
      setItemParaExcluir(null)
      setReceitas((prev) => prev.filter((r) => r.id !== idExcluido))
      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Falha ao remover receita.',
        variant: 'destructive',
      })
    }
  }

  // Filtragem - excluir estornos automáticos gerados por vales descontados
  const receitasFiltradas = useMemo(() => {
    return receitas.filter((r) => {
      // Excluir lançamentos originados de vales e estornos de vales (módulo dedicado)
      if (r.origem_vale || r.tipo_lancamento === 'estorno_vale') {
        return false
      }

      const vencimentoIso = (r.data_vencimento || '').slice(0, 10)

      if (modoPeriodo === 'mes') {
        if (apenasMesSelecionado && vencimentoIso && !vencimentoIso.startsWith(selectedMonth)) {
          return false
        }
      } else {
        // Modo Intervalo de datas: data de início e fim
        if (dataInicioPeriodo && vencimentoIso && vencimentoIso < dataInicioPeriodo) {
          return false
        }
        if (dataFimPeriodo && vencimentoIso && vencimentoIso > dataFimPeriodo) {
          return false
        }
      }
      // Filtro tipo_pessoa (PJ / PF)
      if (filtroTipoPessoa !== 'todos') {
        const tipoConta = r.tipo_pessoa || 'pj'
        if (tipoConta !== filtroTipoPessoa) return false
      }
      if (filtroSetor !== 'todos' && r.setor !== filtroSetor) {
        return false
      }
      if (filtroStatus !== 'todos') {
        const statusDerivado = obterStatusConta({
          status: r.status,
          dataVencimento: r.data_vencimento,
          tipo: 'receber',
        })
        if (statusDerivado.situacao !== filtroStatus) return false
      }
      if (filtroConta !== 'todos') {
        if (filtroConta === 'sem_conta' && r.conta) return false
        if (filtroConta !== 'sem_conta' && r.conta !== filtroConta) return false
      }
      if (filtroCliente !== 'todos') {
        if (filtroCliente === 'sem_cliente' && r.cliente) return false
        if (filtroCliente !== 'sem_cliente' && r.cliente !== filtroCliente) return false
      }
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const clienteNome = (r.expand?.cliente?.nome || '').toLowerCase()
        const contaNome = (r.expand?.conta?.nome || '').toLowerCase()
        const contaInst = (r.expand?.conta?.instituicao || '').toLowerCase()
        const matchDesc = (r.descricao || '').toLowerCase().includes(termo)
        const matchOrigem = (r.origem || '').toLowerCase().includes(termo)
        const matchCurso = (r.curso || '').toLowerCase().includes(termo)
        const matchSetor = (setores[r.setor]?.nome || SETORES[r.setor]?.nome || '')
          .toLowerCase()
          .includes(termo)
        const matchCliente = clienteNome.includes(termo)
        const matchConta = contaNome.includes(termo) || contaInst.includes(termo)
        const matchTipoPag = (r.tipo_pagamento || '').toLowerCase().includes(termo)
        const matchTitulo = (r.identificador_titulo || '').toLowerCase().includes(termo)
        const matchNumDoc = (r.numero_documento || '').toLowerCase().includes(termo)

        // Verificação inteligente de siglas cadastradas do curso do lançamento
        const siglaTermo = termo.toUpperCase()
        const siglasDoLancamento = r.curso ? nomenclaturasMultiBoletos?.[r.curso] || [] : []
        const matchSiglaCurso = siglasDoLancamento.some((s) => s.toUpperCase().includes(siglaTermo))

        if (
          !matchDesc &&
          !matchOrigem &&
          !matchCurso &&
          !matchSetor &&
          !matchCliente &&
          !matchConta &&
          !matchTipoPag &&
          !matchTitulo &&
          !matchNumDoc &&
          !matchSiglaCurso
        ) {
          return false
        }
      }
      return true
    })
  }, [
    receitas,
    modoPeriodo,
    apenasMesSelecionado,
    selectedMonth,
    dataInicioPeriodo,
    dataFimPeriodo,
    filtroSetor,
    filtroTipoPessoa,
    filtroStatus,
    filtroConta,
    filtroCliente,
    busca,
    nomenclaturasMultiBoletos,
  ])

  // Totalizadores
  const totalReceitas = useMemo(() => {
    return receitasFiltradas.reduce((acc, r) => acc + Number(r.valor || 0), 0)
  }, [receitasFiltradas])

  const totalRecebido = useMemo(() => {
    return receitasFiltradas.reduce((acc, r) => {
      if (r.status === 'recebido') {
        const numRecebido =
          r.valor_recebido !== undefined && r.valor_recebido !== null ? Number(r.valor_recebido) : 0
        const valRecebido = numRecebido > 0 ? numRecebido : Number(r.valor || 0)
        return acc + valRecebido
      }
      if (
        r.total_recebido !== undefined &&
        r.total_recebido !== null &&
        Number(r.total_recebido) > 0
      ) {
        return acc + Number(r.total_recebido)
      }
      return acc
    }, 0)
  }, [receitasFiltradas])

  const totalPendente = useMemo(() => {
    return receitasFiltradas
      .filter((r) => (r.status || 'pendente') === 'pendente')
      .reduce((acc, r) => acc + calcularValorContaParaSelecao(r), 0)
  }, [receitasFiltradas])

  const totalRenegociado = useMemo(() => {
    return receitasFiltradas
      .filter((r) => r.status === 'renegociada')
      .reduce((acc, r) => acc + Number(r.valor || 0), 0)
  }, [receitasFiltradas])

  // Baixa em Lote - Ações e Helpers (F1)
  const isContaElegivelReceber = useCallback((r: ContaReceber) => {
    const st = r.status || 'pendente'
    return (st as string) === 'pendente' || (st as string) === 'atrasada'
  }, [])

  // Para seleção de lote: elegíveis são todas as contas, exceto renegociadas
  const isContaElegivelSelecao = useCallback((r: ContaReceber) => {
    return r.status !== 'renegociada'
  }, [])

  const contasElegiveisSelecaoVisiveis = useMemo(() => {
    return receitasFiltradas.filter(isContaElegivelSelecao)
  }, [receitasFiltradas, isContaElegivelSelecao])

  const todasElegiveisSelecionadas = useMemo(() => {
    if (contasElegiveisSelecaoVisiveis.length === 0) return false
    return contasElegiveisSelecaoVisiveis.every((c) => selecionadasIds.includes(c.id))
  }, [contasElegiveisSelecaoVisiveis, selecionadasIds])

  const algumaElegivelSelecionada = useMemo(() => {
    return (
      contasElegiveisSelecaoVisiveis.some((c) => selecionadasIds.includes(c.id)) &&
      !todasElegiveisSelecionadas
    )
  }, [contasElegiveisSelecaoVisiveis, selecionadasIds, todasElegiveisSelecionadas])

  const toggleSelecionarTodas = () => {
    if (todasElegiveisSelecionadas) {
      const idsVisiveis = new Set(contasElegiveisSelecaoVisiveis.map((c) => c.id))
      setSelecionadasIds((prev) => prev.filter((id) => !idsVisiveis.has(id)))
    } else {
      const idsParaAdicionar = contasElegiveisSelecaoVisiveis.map((c) => c.id)
      setSelecionadasIds((prev) => Array.from(new Set([...prev, ...idsParaAdicionar])))
    }
  }

  const toggleSelecionarConta = (id: string) => {
    setSelecionadasIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const contasSelecionadasReceber = useMemo(() => {
    const mapa = new Map(receitas.map((r) => [r.id, r]))
    return selecionadasIds.map((id) => mapa.get(id)).filter((c): c is ContaReceber => !!c)
  }, [receitas, selecionadasIds])

  const totalValorSelecionadas = useMemo(() => {
    return contasSelecionadasReceber.reduce((acc, c) => acc + calcularValorContaParaSelecao(c), 0)
  }, [contasSelecionadasReceber])

  const handleAbrirModalLote = () => {
    if (selecionadasIds.length === 0) return
    setDataRecebimentoLote(new Date().toISOString().slice(0, 10))
    setTipoPagamentoLote('pix')
    setContaLoteId(obterIdContaPadraoSicredi(contas, 'nenhuma'))
    setObservacaoLote('')
    setModalLoteAberto(true)
  }

  // AÇÃO LOTE 1: Excluir selecionadas
  const handleAbrirExclusaoLote = () => {
    if (selecionadasIds.length === 0) return
    setModalExclusaoLoteAberto(true)
  }

  // AÇÃO LOTE: Renegociar contas selecionadas (ou uma única via linha)
  const handleAbrirRenegociacao = (contasParaRenegociar?: ContaReceber[]) => {
    const alvo =
      contasParaRenegociar && contasParaRenegociar.length > 0
        ? contasParaRenegociar
        : contasSelecionadasReceber
    if (alvo.length === 0) return
    contasParaRenegociacaoRef.current = alvo
    setRenegociacaoAberta(true)
  }

  const handleConfirmarRenegociacao = async (dados: {
    valorAtualizado: number
    quantidadeParcelas: number
    primeiroVencimento: string
    primeiroNumeroDocumento: string
    descricao: string
  }) => {
    const contasParaRenegociar = contasParaRenegociacaoAtual || contasSelecionadasReceber
    if (contasParaRenegociar.length === 0) return
    contasParaRenegociacaoRef.current = null
    setProcessandoRenegociacao(true)
    try {
      await renegociacaoService.criarRenegociacao({
        contasOrigem: contasParaRenegociar,
        ...dados,
        usuarioNome: user?.nome || user?.name || user?.email || 'Usuário',
      })
      toast({
        title: 'Renegociação criada com sucesso!',
        description: `${contasParaRenegociar.length} ${
          contasParaRenegociar.length === 1 ? 'conta renegociada' : 'contas renegociadas'
        } em ${dados.quantidadeParcelas} ${
          dados.quantidadeParcelas === 1 ? 'parcela' : 'parcelas'
        }.`,
      })
      setRenegociacaoAberta(false)
      setSelecionadasIds([])
      contasParaRenegociacaoRef.current = null
      await carregarReceitas()
    } catch (err: unknown) {
      toast({
        title: 'Erro ao renegociar',
        description: formatarMensagemErroPt(err as Error, 'criar a renegociação'),
        variant: 'destructive',
      })
    } finally {
      setProcessandoRenegociacao(false)
    }
  }

  const handleAbrirHistoricoRenegociacao = (conta: ContaReceber) => {
    setContaHistoricoRenegociacao(conta)
    setHistoricoRenegociacaoAberto(true)
  }

  const handleConfirmarExclusaoLote = async () => {
    if (contasSelecionadasReceber.length === 0) return
    setExcluindoLote(true)
    try {
      const idsParaExcluir = [...selecionadasIds]
      await Promise.all(idsParaExcluir.map((id) => contasReceberService.excluir(id)))

      // Remoção otimista local
      const idsSet = new Set(idsParaExcluir)
      setReceitas((prev) => prev.filter((r) => !idsSet.has(r.id)))
      setSelecionadasIds([])
      setModalExclusaoLoteAberto(false)

      toast({
        title: 'Contas excluídas com sucesso!',
        description: `${idsParaExcluir.length} ${
          idsParaExcluir.length === 1
            ? 'conta a receber foi removida'
            : 'contas a receber foram removidas'
        } do sistema.`,
      })

      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir contas em lote',
        description: error?.message || 'Falha ao remover algumas contas selecionadas.',
        variant: 'destructive',
      })
    } finally {
      setExcluindoLote(false)
    }
  }

  // AÇÃO LOTE 2: Alterar selecionadas em lote
  const handleAbrirEdicaoLote = () => {
    if (selecionadasIds.length === 0) return
    setModalEdicaoLoteAberto(true)
  }

  const handleConfirmarEdicaoLote = async (dados: {
    valor?: number
    dataVencimento?: string
    pessoaId?: string | null
    descricao?: string
    contaId?: string | null
    setor?: string
    origem?: string
    curso?: string
  }) => {
    if (contasSelecionadasReceber.length === 0) return
    setEditandoLote(true)
    try {
      const updatesPromises = contasSelecionadasReceber.map((c) => {
        const payload: Record<string, any> = {}

        // Se setor foi especificado, deriva a partir do novo setor; senão preserva o setor da conta
        const setorBase = dados.setor !== undefined ? dados.setor : c.setor
        const origemBase = dados.origem !== undefined ? dados.origem : c.origem
        const cursoBase = dados.curso !== undefined ? dados.curso : (c.curso as string)

        // Blindagem anti-setor vazio na edição em lote
        payload.setor = derivarSetorContas({
          setor: setorBase,
          origem: origemBase,
          curso: cursoBase,
          descricao: dados.descricao ?? c.descricao,
        })

        if (dados.setor !== undefined) {
          payload.origem = dados.origem || null
          payload.curso =
            dados.setor === 'cursos_treinamentos' ? dados.curso || dados.origem || null : null
        }

        if (dados.descricao !== undefined) {
          payload.descricao = dados.descricao
        }

        if (dados.dataVencimento !== undefined) {
          payload.data_vencimento = `${dados.dataVencimento} 12:00:00.000Z`
        }

        if (dados.pessoaId !== undefined) {
          payload.cliente = dados.pessoaId
        }

        if (dados.contaId !== undefined) {
          payload.conta = dados.contaId
        }

        if (dados.valor !== undefined) {
          if (c.status === 'recebido') {
            payload.valor = dados.valor
            payload.valor_recebido = dados.valor
            if (c.total_recebido !== undefined && c.total_recebido !== null) {
              payload.total_recebido = dados.valor
            }
          } else {
            const isParcial =
              c.saldo_restante !== undefined &&
              c.saldo_restante !== null &&
              Number(c.saldo_restante) < Number(c.valor || 0) &&
              Number(c.saldo_restante) > 0

            if (isParcial) {
              // Aplica ao saldo restante da parcial
              payload.saldo_restante = dados.valor
            } else {
              // Aplica ao valor integral
              payload.valor = dados.valor
              if (c.saldo_restante !== undefined && c.saldo_restante !== null) {
                payload.saldo_restante = dados.valor
              }
            }
          }
        }

        return contasReceberService.atualizar(c.id, payload)
      })

      await Promise.all(updatesPromises)

      // Atualização otimista local
      const idsSet = new Set(selecionadasIds)
      setReceitas((prev) =>
        prev.map((r) => {
          if (!idsSet.has(r.id)) return r
          const novoObj = { ...r }

          const setorBase = dados.setor !== undefined ? dados.setor : r.setor
          const origemBase = dados.origem !== undefined ? dados.origem : r.origem
          const cursoBase = dados.curso !== undefined ? dados.curso : (r.curso as string)
          const setorFinal = derivarSetorContas({
            setor: setorBase,
            origem: origemBase,
            curso: cursoBase,
            descricao: dados.descricao ?? r.descricao,
          })

          novoObj.setor = setorFinal as Setor
          if (dados.setor !== undefined) {
            novoObj.origem = dados.origem || ''
            novoObj.curso =
              dados.setor === 'cursos_treinamentos'
                ? ((dados.curso || dados.origem) as CursoEspecifico) || undefined
                : undefined
          }

          if (dados.descricao !== undefined) novoObj.descricao = dados.descricao
          if (dados.dataVencimento !== undefined)
            novoObj.data_vencimento = `${dados.dataVencimento} 12:00:00.000Z`
          if (dados.pessoaId !== undefined) {
            novoObj.cliente = dados.pessoaId || undefined
            if (dados.pessoaId) {
              const cli = clientes.find((cliItem) => cliItem.id === dados.pessoaId)
              novoObj.expand = { ...novoObj.expand, cliente: cli }
            } else {
              novoObj.expand = { ...novoObj.expand, cliente: undefined }
            }
          }
          if (dados.contaId !== undefined) {
            novoObj.conta = dados.contaId || undefined
            if (dados.contaId) {
              const cta = contas.find((ctaItem) => ctaItem.id === dados.contaId)
              novoObj.expand = { ...novoObj.expand, conta: cta }
            } else {
              novoObj.expand = { ...novoObj.expand, conta: undefined }
            }
          }
          if (dados.valor !== undefined) {
            if (r.status === 'recebido') {
              novoObj.valor = dados.valor
              novoObj.valor_recebido = dados.valor
              if (novoObj.total_recebido !== undefined && novoObj.total_recebido !== null) {
                novoObj.total_recebido = dados.valor
              }
            } else {
              const isParcial =
                r.saldo_restante !== undefined &&
                r.saldo_restante !== null &&
                Number(r.saldo_restante) < Number(r.valor || 0) &&
                Number(r.saldo_restante) > 0

              if (isParcial) {
                novoObj.saldo_restante = dados.valor
              } else {
                novoObj.valor = dados.valor
                if (novoObj.saldo_restante !== undefined && novoObj.saldo_restante !== null) {
                  novoObj.saldo_restante = dados.valor
                }
              }
            }
          }
          return novoObj
        }),
      )

      toast({
        title: 'Alteração em lote concluída!',
        description: `${contasSelecionadasReceber.length} ${
          contasSelecionadasReceber.length === 1 ? 'conta alterada' : 'contas alteradas'
        } com sucesso.`,
      })

      setSelecionadasIds([])
      setModalEdicaoLoteAberto(false)
      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro na alteração em lote',
        description: error?.message || 'Falha ao atualizar algumas contas em lote.',
        variant: 'destructive',
      })
    } finally {
      setEditandoLote(false)
    }
  }

  const handleConfirmarBaixaLote = async () => {
    if (contasSelecionadasReceber.length === 0) return

    // Filtra apenas as contas pendentes ou atrasadas (ignora já recebidas ou renegociadas)
    const contasParaBaixar = contasSelecionadasReceber.filter(
      (c) => c.status !== 'recebido' && c.status !== 'renegociada',
    )

    if (contasParaBaixar.length === 0) {
      toast({
        title: 'Nenhuma conta pendente para baixar',
        description:
          'Todas as contas selecionadas já estão com status de recebidas ou renegociadas.',
      })
      setModalLoteAberto(false)
      return
    }

    setSalvandoLote(true)
    try {
      const dataFinalIso = `${dataRecebimentoLote || new Date().toISOString().slice(0, 10)} 12:00:00.000Z`
      const contaObj = contas.find((c) => c.id === contaLoteId)
      const nomeContaRef = contaObj
        ? `${contaObj.nome}${contaObj.instituicao ? ` — ${contaObj.instituicao}` : ''}`
        : 'Conta Não Informada'
      const prefixoForma =
        tipoPagamentoLote === 'pix'
          ? 'PIX'
          : tipoPagamentoLote === 'cartao'
            ? 'Cartão'
            : tipoPagamentoLote === 'dinheiro'
              ? 'Dinheiro'
              : tipoPagamentoLote === 'boleto'
                ? 'Boleto'
                : tipoPagamentoLote.toUpperCase()

      const updatesPromises = contasParaBaixar.map((c) => {
        // Se houver saldo parcial anterior, liquida o saldo restante
        const saldoEfetivo =
          c.saldo_restante !== undefined &&
          c.saldo_restante !== null &&
          Number(c.saldo_restante) > 0
            ? Number(c.saldo_restante)
            : Number(c.valor || 0)
        const valorRecebidoCalculado =
          c.total_recebido !== undefined &&
          c.total_recebido !== null &&
          Number(c.total_recebido) > 0
            ? Number(c.total_recebido) + saldoEfetivo
            : saldoEfetivo

        const isBoletoOriginal =
          c.tipo_pagamento === 'boleto' || Boolean(c.numero_documento && c.numero_documento.trim())

        const tipoPagamentoLoteFinal = isBoletoOriginal
          ? c.tipo_pagamento || 'boleto'
          : c.tipo_pagamento || tipoPagamentoLote

        const docFinal = isBoletoOriginal
          ? c.numero_documento || c.identificador_titulo || `Boleto — ${nomeContaRef}`
          : c.numero_documento && c.numero_documento.trim()
            ? c.numero_documento
            : `${prefixoForma} — ${nomeContaRef}${observacaoLote ? ` (${observacaoLote.trim()})` : ''}`

        const setorSeguroLote = derivarSetorContas({
          setor: c.setor,
          origem: c.origem,
          curso: c.curso as string,
          descricao: c.descricao,
        })

        return contasReceberService.atualizar(c.id, {
          status: 'recebido',
          data_recebimento: dataFinalIso,
          valor_recebido: valorRecebidoCalculado,
          saldo_restante: 0,
          total_recebido: valorRecebidoCalculado,
          numero_documento: docFinal,
          tipo_pagamento: tipoPagamentoLoteFinal,
          forma_quitacao: tipoPagamentoLote,
          conta: contaLoteId !== 'nenhuma' ? contaLoteId : null,
          setor: setorSeguroLote,
        })
      })

      await Promise.all(updatesPromises)

      // Atualização otimista no estado local (apenas para as contas que realmente foram baixadas)
      const idsBaixadosSet = new Set(contasParaBaixar.map((c) => c.id))
      setReceitas((prev) =>
        prev.map((r) => {
          if (!idsBaixadosSet.has(r.id)) return r
          const saldoEfetivo =
            r.saldo_restante !== undefined &&
            r.saldo_restante !== null &&
            Number(r.saldo_restante) > 0
              ? Number(r.saldo_restante)
              : Number(r.valor || 0)
          const valorRecebidoCalculado =
            r.total_recebido !== undefined &&
            r.total_recebido !== null &&
            Number(r.total_recebido) > 0
              ? Number(r.total_recebido) + saldoEfetivo
              : saldoEfetivo
          const isBoletoOriginal =
            r.tipo_pagamento === 'boleto' ||
            Boolean(r.numero_documento && r.numero_documento.trim())
          const tipoPagamentoLoteFinal = isBoletoOriginal
            ? r.tipo_pagamento || 'boleto'
            : r.tipo_pagamento || tipoPagamentoLote
          return {
            ...r,
            status: 'recebido',
            data_recebimento: dataFinalIso,
            valor_recebido: valorRecebidoCalculado,
            saldo_restante: 0,
            total_recebido: valorRecebidoCalculado,
            tipo_pagamento: tipoPagamentoLoteFinal as TipoPagamentoReceber,
            forma_quitacao: tipoPagamentoLote,
            conta: contaLoteId !== 'nenhuma' ? contaLoteId : undefined,
          }
        }),
      )

      const totalBaixadoValor = contasParaBaixar.reduce(
        (acc, c) => acc + calcularValorContaParaSelecao(c),
        0,
      )

      const textoIgnoradas =
        contasSelecionadasReceber.length > contasParaBaixar.length
          ? ` (${contasSelecionadasReceber.length - contasParaBaixar.length} já quitada(s) ignorada(s))`
          : ''

      toast({
        title: 'Baixa em lote concluída!',
        description: `${contasParaBaixar.length} ${
          contasParaBaixar.length === 1 ? 'conta baixada' : 'contas baixadas'
        } com sucesso${textoIgnoradas} — Total: ${formatarMoeda(totalBaixadoValor)}`,
      })

      setSelecionadasIds([])
      setModalLoteAberto(false)
      await carregarReceitas()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro na baixa em lote',
        description: error?.message || 'Falha ao baixar algumas contas em lote.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoLote(false)
    }
  }

  // Ordenação dos itens filtrados
  const receitasOrdenadas = useMemo(() => {
    if (!colunaOrdenacao) return receitasFiltradas

    const parseDataTimestamp = (dataStr?: string) => {
      if (!dataStr) return 0
      const apenasData = dataStr.slice(0, 10)
      const parsed = Date.parse(`${apenasData}T00:00:00`)
      return isNaN(parsed) ? 0 : parsed
    }

    const obterValorComparavel = (r: ContaReceber) => {
      return calcularValorContaParaSelecao(r)
    }

    const obterRotuloStatus = (r: ContaReceber) => {
      const statusDerivado = obterStatusConta({
        status: r.status,
        dataVencimento: r.data_vencimento,
        tipo: 'receber',
      })
      switch (statusDerivado.situacao) {
        case 'recebido':
          return '1_Recebido'
        case 'renegociada':
          return '2_Renegociada'
        case 'vencido':
          return '3_Vencido'
        case 'a_vencer':
        default:
          return '4_A vencer'
      }
    }

    const lista = [...receitasFiltradas]

    lista.sort((a, b) => {
      let res = 0

      switch (colunaOrdenacao) {
        case 'data': {
          const tA = parseDataTimestamp(a.data_vencimento)
          const tB = parseDataTimestamp(b.data_vencimento)
          res = tA - tB
          break
        }
        case 'descricao': {
          const descA = a.descricao || ''
          const descB = b.descricao || ''
          res = descA.localeCompare(descB, 'pt-BR', { sensitivity: 'base' })
          break
        }
        case 'cliente': {
          const cliA = a.expand?.cliente?.nome || ''
          const cliB = b.expand?.cliente?.nome || ''
          res = cliA.localeCompare(cliB, 'pt-BR', { sensitivity: 'base' })
          break
        }
        case 'setor': {
          const setA = obterNomeSetor(a.setor) || a.origem || ''
          const setB = obterNomeSetor(b.setor) || b.origem || ''
          res = setA.localeCompare(setB, 'pt-BR', { sensitivity: 'base' })
          break
        }
        case 'forma_conta': {
          const fcA = `${a.tipo_pagamento || ''} ${a.expand?.conta?.nome || ''}`
          const fcB = `${b.tipo_pagamento || ''} ${b.expand?.conta?.nome || ''}`
          res = fcA.localeCompare(fcB, 'pt-BR', { sensitivity: 'base' })
          break
        }
        case 'situacao': {
          const rotA = obterRotuloStatus(a)
          const rotB = obterRotuloStatus(b)
          res = rotA.localeCompare(rotB, 'pt-BR', { sensitivity: 'base' })
          break
        }
        case 'valor': {
          const vA = obterValorComparavel(a)
          const vB = obterValorComparavel(b)
          res = vA - vB
          break
        }
        default:
          res = 0
      }

      return direcaoOrdenacao === 'asc' ? res : -res
    })

    return lista
  }, [receitasFiltradas, colunaOrdenacao, direcaoOrdenacao, obterNomeSetor])

  // Paginação dos itens filtrados e ordenados
  const totalPaginas = Math.max(1, Math.ceil(receitasOrdenadas.length / itensPorPagina))
  const paginaCorreta = Math.min(paginaAtual, totalPaginas)

  const receitasPaginadas = useMemo(() => {
    const inicio = (paginaCorreta - 1) * itensPorPagina
    return receitasOrdenadas.slice(inicio, inicio + itensPorPagina)
  }, [receitasOrdenadas, paginaCorreta, itensPorPagina])

  const getSetorIcon = (s: string) => {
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
        return <Landmark className="h-3.5 w-3.5 mr-1" />
    }
  }
  const renderBadgeTipoPagamento = (tipo?: TipoPagamentoReceber | string | null) => {
    if (!tipo) return null
    const tipoNormalizado = String(tipo).toLowerCase() as TipoPagamentoReceber
    const labelMap: Record<TipoPagamentoReceber, { label: string; color: string }> = {
      pix: { label: 'PIX', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
      cartao: { label: 'Cartão', color: 'bg-sky-400/10 text-sky-300 border-sky-400/30' },
      dinheiro: { label: 'Dinheiro', color: 'bg-teal-50 text-teal-700 border-teal-200' },
      boleto: { label: 'Boleto', color: 'bg-amber-50 text-amber-700 border-amber-200' },
      transferencia: { label: 'Transf.', color: 'bg-purple-50 text-purple-700 border-purple-200' },
    }
    const info = labelMap[tipoNormalizado] || {
      label: String(tipo).toUpperCase(),
      color: 'bg-slate-50 text-slate-700 border-slate-200',
    }
    return (
      <Badge
        variant="outline"
        className={`text-[9px] font-semibold px-1.5 py-0 border ${info.color}`}
      >
        {info.label}
      </Badge>
    )
  }

  const formatarLabelQuitacao = (formaQuitacao?: string | null) => {
    if (!formaQuitacao) return null
    const f = formaQuitacao.toLowerCase()
    if (f === 'pix') return 'PIX'
    if (f === 'boleto') return 'Boleto'
    if (f === 'cartao') return 'Cartão'
    if (f === 'dinheiro') return 'Dinheiro'
    if (f === 'transferencia') return 'Transf.'
    return formaQuitacao.toUpperCase()
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-sky-400 animate-spin mb-3" />
        <p className="text-sm text-slate-400">Carregando contas a receber...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#151821] p-5 rounded-xl border border-[#222736] text-slate-100">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <ArrowUpCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-100">Contas a Receber</h2>
          </div>
          <p className="text-xs text-slate-400 mt-1">
            Gestão de receitas por setor, cursos específicos, tipo de pagamento e conta de destino
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          <Button
            variant="outline"
            onClick={() => setModalImportarExtratoAberto(true)}
            className="text-xs sm:text-sm h-10 border-emerald-500/30 text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 hover:text-emerald-200 shadow-xs font-semibold"
          >
            <FileText className="h-4 w-4 mr-1.5 text-emerald-400" />
            Importar Extrato Sicredi
          </Button>
          <Link to="/contas">
            <Button
              variant="outline"
              className="text-xs sm:text-sm h-10 border-[#222736] text-slate-300 hover:bg-[#1B1F2B] shadow-xs"
            >
              <Landmark className="h-4 w-4 mr-1.5 text-[#D4AF37]" />
              Gerenciar Contas
            </Button>
          </Link>
          <Button
            onClick={handleNovo}
            className="bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold text-xs sm:text-sm h-10 px-4 shadow-sm"
          >
            <Plus className="h-4 w-4 mr-2 text-slate-950" />
            Nova Receita
          </Button>
        </div>
      </div>

      {/* Mini Cards de Indicadores (5 Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total Faturado
            </span>
            <p className="text-xl font-bold text-sky-300 mt-1">{formatarMoeda(totalReceitas)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {receitasFiltradas.length} entradas no período
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-emerald-600 uppercase">
                Recebido / Quitado
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="text-xl font-bold text-emerald-600 mt-1">
              {formatarMoeda(totalRecebido)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {receitasFiltradas.filter((r) => r.status === 'recebido').length} lançamentos quitados
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-600 uppercase">
                Pendente a Receber
              </span>
              <Clock className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-xl font-bold text-amber-600 mt-1">{formatarMoeda(totalPendente)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {receitasFiltradas.filter((r) => (r.status || 'pendente') === 'pendente').length} em
              aberto
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-amber-700 uppercase">
                Renegociadas
              </span>
              <Handshake className="h-4 w-4 text-amber-600" />
            </div>
            <p className="text-xl font-bold text-amber-700 mt-1">
              {formatarMoeda(totalRenegociado)}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {receitasFiltradas.filter((r) => r.status === 'renegociada').length} em acordo RENEG
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#00A3A1] uppercase">
                Contas Cadastradas
              </span>
              <Wallet className="h-4 w-4 text-[#00A3A1]" />
            </div>
            <p className="text-xl font-bold text-[#00A3A1] mt-1">{contas.length}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">Destinos bancários e caixas</p>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            {/* Input Busca */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por descrição, cliente, curso, setor, tipo pagamento ou conta..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
              />
            </div>

            {/* Filtros em linha */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Filtro Status */}
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[145px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Status
                  </SelectItem>
                  <SelectItem value="a_vencer" className="text-xs">
                    A vencer
                  </SelectItem>
                  <SelectItem value="vencido" className="text-xs">
                    Vencido
                  </SelectItem>
                  <SelectItem value="recebido" className="text-xs">
                    Recebido
                  </SelectItem>
                  <SelectItem value="renegociada" className="text-xs">
                    Renegociada
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro Tipo PJ / PF */}
              <Select value={filtroTipoPessoa} onValueChange={setFiltroTipoPessoa}>
                <SelectTrigger className="w-[135px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Tipo (PJ/PF)" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Tipos (PJ/PF)
                  </SelectItem>
                  <SelectItem value="pj" className="text-xs">
                    Pessoa Jurídica (PJ)
                  </SelectItem>
                  <SelectItem value="pf" className="text-xs">
                    Pessoa Física (PF)
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro Setor */}
              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-[145px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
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

              {/* Filtro Conta */}
              <Select value={filtroConta} onValueChange={setFiltroConta}>
                <SelectTrigger className="w-[150px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Conta / Caixa" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todas as Contas
                  </SelectItem>
                  <SelectItem value="sem_conta" className="text-xs">
                    Sem conta vinculada
                  </SelectItem>
                  {contas.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Filtro Cliente */}
              <Select value={filtroCliente} onValueChange={setFiltroCliente}>
                <SelectTrigger className="w-[160px] h-9 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Cliente" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos os Clientes
                  </SelectItem>
                  <SelectItem value="sem_cliente" className="text-xs">
                    Sem cliente
                  </SelectItem>
                  {clientes.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs">
                      {c.nome} ({c.tipo === 'pj' ? 'PJ' : 'PF'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Botão Popover Compacto de Período (Estilo Seletor Azul do Sistema) */}
              <PeriodoFilterPopover
                modo={modoPeriodo}
                onModoChange={setModoPeriodo}
                mes={selectedMonth}
                dataInicio={dataInicioPeriodo}
                onDataInicioChange={setDataInicioPeriodo}
                dataFim={dataFimPeriodo}
                onDataFimChange={setDataFimPeriodo}
                apenasMes={apenasMesSelecionado}
                onApenasMesChange={setApenasMesSelecionado}
                align="end"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Toolbar de Baixa em Lote (F1) */}
      {selecionadasIds.length > 0 && (
        <div className="bg-[#1E293B] border border-sky-400/30 text-white p-3.5 rounded-xl flex flex-wrap items-center justify-between gap-3 shadow-md animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckSquare className="h-5 w-5 text-emerald-300" />
            <span className="font-semibold text-sm">
              {selecionadasIds.length}{' '}
              {selecionadasIds.length === 1 ? 'conta selecionada' : 'contas selecionadas'}
            </span>
            <span className="text-white/60">•</span>
            <span className="text-sm font-bold text-emerald-200">
              Total: {formatarMoeda(totalValorSelecionadas)}
            </span>
          </div>
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <Button
              onClick={handleAbrirModalLote}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-8 px-3 shadow-sm gap-1.5"
            >
              <Check className="h-4 w-4 stroke-[2.5]" />
              Receber selecionadas
            </Button>
            <Button
              variant="outline"
              onClick={handleAbrirEdicaoLote}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 font-semibold text-xs h-8 px-3 gap-1.5"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Alterar selecionadas
            </Button>
            <Button
              variant="outline"
              onClick={() => handleAbrirRenegociacao()}
              className="bg-amber-500/90 hover:bg-amber-500 text-white border-amber-400 font-semibold text-xs h-8 px-3 gap-1.5 shadow-xs"
            >
              <Handshake className="h-3.5 w-3.5" />
              Renegociar Contas
            </Button>
            <Button
              variant="outline"
              onClick={handleAbrirExclusaoLote}
              className="bg-rose-600/90 hover:bg-rose-600 text-white border-rose-500 font-semibold text-xs h-8 px-3 gap-1.5 shadow-xs"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Excluir selecionadas
            </Button>
            <Button
              variant="outline"
              onClick={() => setSelecionadasIds([])}
              className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs h-8 px-3"
            >
              <X className="h-3.5 w-3.5 mr-1" />
              Limpar seleção
            </Button>
          </div>
        </div>
      )}

      {/* TABELA COMPLETA */}
      <Card className="border-[#E5E9F0] shadow-sm bg-white overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold select-none">
              <tr>
                <th className="py-2.5 px-3 text-center w-10">
                  <Checkbox
                    checked={
                      todasElegiveisSelecionadas
                        ? true
                        : algumaElegivelSelecionada
                          ? 'indeterminate'
                          : false
                    }
                    onCheckedChange={toggleSelecionarTodas}
                    disabled={contasElegiveisSelecaoVisiveis.length === 0}
                    aria-label="Marcar todas as contas a receber visíveis"
                    className="border-slate-400 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500"
                  />
                </th>

                {/* Coluna Data */}
                <th
                  onClick={() => handleAlternarOrdenacao('data')}
                  className="py-2.5 px-3 text-left w-24 cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Data"
                >
                  <div className="flex items-center gap-1">
                    <span>Data</span>
                    {colunaOrdenacao === 'data' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Descrição da Receita */}
                <th
                  onClick={() => handleAlternarOrdenacao('descricao')}
                  className="py-2.5 px-3 text-left min-w-[170px] cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Descrição da Receita"
                >
                  <div className="flex items-center gap-1">
                    <span>Descrição da Receita</span>
                    {colunaOrdenacao === 'descricao' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Cliente / Empresa */}
                <th
                  onClick={() => handleAlternarOrdenacao('cliente')}
                  className="py-2.5 px-3 text-left min-w-[120px] max-w-[160px] cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Cliente / Empresa"
                >
                  <div className="flex items-center gap-1">
                    <span>Cliente / Empresa</span>
                    {colunaOrdenacao === 'cliente' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Setor / Origem */}
                <th
                  onClick={() => handleAlternarOrdenacao('setor')}
                  className="py-2.5 px-3 text-left w-28 cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Setor / Origem"
                >
                  <div className="flex items-center gap-1">
                    <span>Setor / Origem</span>
                    {colunaOrdenacao === 'setor' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Forma / Conta */}
                <th
                  onClick={() => handleAlternarOrdenacao('forma_conta')}
                  className="py-2.5 px-3 text-left w-28 cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Forma / Conta"
                >
                  <div className="flex items-center gap-1">
                    <span>Forma / Conta</span>
                    {colunaOrdenacao === 'forma_conta' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Situação */}
                <th
                  onClick={() => handleAlternarOrdenacao('situacao')}
                  className="py-2.5 px-3 text-center w-24 cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Situação"
                >
                  <div className="flex items-center justify-center gap-1">
                    <span>Situação</span>
                    {colunaOrdenacao === 'situacao' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                {/* Coluna Valor (R$) */}
                <th
                  onClick={() => handleAlternarOrdenacao('valor')}
                  className="py-2.5 px-3 text-right w-28 whitespace-nowrap cursor-pointer hover:bg-slate-100 hover:text-slate-800 transition-colors"
                  title="Ordenar por Valor"
                >
                  <div className="flex items-center justify-end gap-1">
                    <span>Valor (R$)</span>
                    {colunaOrdenacao === 'valor' ? (
                      direcaoOrdenacao === 'asc' ? (
                        <ArrowUp className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      ) : (
                        <ArrowDown className="h-3.5 w-3.5 text-sky-300 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="h-3 w-3 text-slate-400 opacity-60 hover:opacity-100 shrink-0" />
                    )}
                  </div>
                </th>

                <th className="py-2.5 px-3 text-center w-36">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receitasOrdenadas.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Nenhuma conta a receber encontrada para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                receitasPaginadas.map((r) => {
                  const corInfo = obterCorSetor(r.setor)
                  const nomeSetor = obterNomeSetor(r.setor)
                  const clienteVinculado =
                    (r.cliente ? clientesMap.get(r.cliente) : undefined) || r.expand?.cliente
                  const contaVinculada =
                    (r.conta ? contas.find((c) => c.id === r.conta) : undefined) || r.expand?.conta
                  const isRecebido = r.status === 'recebido'
                  const isRenegociada = r.status === 'renegociada'
                  const isPf = r.tipo_pessoa === 'pf'
                  const isCursos = r.setor === 'cursos_treinamentos'
                  const elegivelSelecao = isContaElegivelSelecao(r)
                  const isChecked = selecionadasIds.includes(r.id)

                  return (
                    <tr
                      key={r.id}
                      className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-sky-500/10' : ''}`}
                    >
                      {/* Checkbox de Linha */}
                      <td className="py-2.5 px-3 text-center">
                        <Checkbox
                          checked={isChecked}
                          disabled={!elegivelSelecao}
                          onCheckedChange={() => toggleSelecionarConta(r.id)}
                          aria-label={`Selecionar conta ${r.descricao}`}
                          className={
                            !elegivelSelecao
                              ? 'opacity-40 cursor-not-allowed border-slate-300'
                              : 'border-slate-400 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500'
                          }
                        />
                      </td>

                      {/* Data de Vencimento / Recebimento */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        <div>{formatarData(r.data_vencimento)}</div>
                        {isRecebido && r.data_recebimento && (
                          <div className="text-[10px] text-emerald-600 font-medium mt-0.5">
                            Recebido: {formatarData(r.data_recebimento)}
                          </div>
                        )}
                      </td>

                      {/* Descrição com etiqueta de setor e subtítulo/origem */}
                      <td className="py-2.5 px-3 text-slate-900 font-medium break-words">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="leading-snug">{r.descricao}</span>
                          {r.identificador_titulo && (
                            <Badge
                              variant="outline"
                              className="font-mono text-[10px] font-bold text-sky-300 border-sky-400/30 bg-sky-400/10 px-1.5 py-0"
                              title={`Identificador do Título / Boleto: ${r.identificador_titulo}`}
                            >
                              🏷️ {r.identificador_titulo}
                            </Badge>
                          )}
                        </div>
                        {/* Etiqueta (chip) do setor padronizada para todos os setores */}
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold tracking-tight ${corInfo.corBg}`}
                            style={{ color: corInfo.cor }}
                          >
                            {getSetorIcon(r.setor)}
                            {nomeSetor}
                          </span>

                          {/* Subdivisão ou curso específico se houver */}
                          {(r.curso || r.origem) &&
                            r.curso !== nomeSetor &&
                            r.origem !== nomeSetor && (
                              <span className="inline-flex items-center text-[10px] text-slate-500 font-medium bg-slate-100 border border-slate-200/60 px-1.5 py-0.5 rounded">
                                {isCursos ? `🎓 ${r.curso || r.origem}` : r.origem || r.curso}
                              </span>
                            )}
                        </div>
                      </td>

                      {/* Cliente */}
                      <td className="py-2.5 px-3 break-words">
                        {clienteVinculado ? (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`inline-flex items-center justify-center h-4 w-4 rounded-full text-[9px] font-bold shrink-0 ${
                                clienteVinculado.tipo === 'pj'
                                  ? 'bg-sky-400/15 text-sky-300'
                                  : 'bg-[#00A3A1]/15 text-[#00A3A1]'
                              }`}
                              title={clienteVinculado.tipo === 'pj' ? 'Empresa' : 'Pessoa Física'}
                            >
                              {clienteVinculado.tipo === 'pj' ? 'PJ' : 'PF'}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                // Lookup instantâneo no mapa de clientes com fallback seguro
                                const cliCompleto =
                                  clientesMap.get(clienteVinculado.id) || clienteVinculado
                                setClienteHistorico(cliCompleto)
                                setModalHistoricoAberto(true)
                              }}
                              className="font-semibold text-slate-800 hover:text-sky-400 hover:underline text-[11px] break-words text-left transition-colors cursor-pointer"
                              title={`Ver histórico geral de ${clienteVinculado.nome}`}
                            >
                              {clienteVinculado.nome}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Não atribuído</span>
                        )}
                      </td>

                      {/* Setor e Origem */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span
                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold"
                            style={{
                              backgroundColor: corInfo.corBg,
                              color: corInfo.cor,
                            }}
                          >
                            {getSetorIcon(r.setor)}
                            {nomeSetor}
                          </span>
                          {!isCursos && (
                            <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.2 rounded">
                              {r.origem || 'Geral'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Tipo Pagamento & Linha Secundária (Boleto com número ou Conta de Entrada) */}
                      <td className="py-2.5 px-3">
                        <div className="flex flex-col gap-0.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            {renderBadgeTipoPagamento(r.tipo_pagamento)}
                          </div>
                          {r.tipo_pagamento === 'boleto' ? (
                            (() => {
                              const docBoleto = (
                                r.numero_documento ||
                                r.identificador_titulo ||
                                ''
                              ).trim()
                              return docBoleto ? (
                                <div
                                  className="flex items-center gap-1 text-[11px] font-mono font-medium text-sky-300 truncate max-w-[150px]"
                                  title={`Boleto: ${docBoleto}`}
                                >
                                  <FileText className="h-3 w-3 text-sky-300 shrink-0" />
                                  <span className="truncate">{docBoleto}</span>
                                </div>
                              ) : (
                                <span className="text-[10px] text-slate-400 italic">
                                  Boleto sem número
                                </span>
                              )
                            })()
                          ) : contaVinculada ? (
                            <div
                              className="flex items-center gap-1 text-[11px] text-slate-700 font-medium truncate max-w-[130px]"
                              title={`${contaVinculada.nome} (${contaVinculada.instituicao})`}
                            >
                              {contaVinculada.tipo === 'caixa' ? (
                                <Coins className="h-3 w-3 text-[#00A3A1] shrink-0" />
                              ) : (
                                <Landmark className="h-3 w-3 text-sky-300 shrink-0" />
                              )}
                              <span className="truncate">{contaVinculada.nome}</span>
                            </div>
                          ) : (
                            <span className="text-[10px] text-slate-400 italic">
                              Conta não def.
                            </span>
                          )}
                          {/* Badge discreto de forma de quitação efetiva quando recebido */}
                          {isRecebido && r.forma_quitacao && (
                            <div
                              className="flex items-center gap-1 mt-0.5"
                              title={`Lançamento original: ${r.tipo_pagamento?.toUpperCase() || 'Boleto'} | Quitado efetivamente via: ${formatarLabelQuitacao(r.forma_quitacao)}`}
                            >
                              <Badge
                                variant="outline"
                                className="text-[9px] font-medium px-1.5 py-0 border bg-emerald-500/15 text-emerald-300 border-emerald-500/30 flex items-center gap-0.5"
                              >
                                <Check className="h-2.5 w-2.5 text-emerald-400 stroke-[2.5]" />
                                <span>Quitado via: {formatarLabelQuitacao(r.forma_quitacao)}</span>
                              </Badge>
                            </div>
                          )}
                        </div>
                      </td>

                      {/* Situação (Badge) */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-0.5">
                          <StatusContaBadge
                            status={r.status}
                            dataVencimento={r.data_vencimento}
                            tipo="receber"
                          />
                          {isRecebido && r.data_recebimento && (
                            <span className="text-[9px] text-emerald-600 font-medium">
                              Em {formatarData(r.data_recebimento)}
                            </span>
                          )}
                          {isRecebido && r.numero_documento && (
                            <span
                              className="text-[9px] text-slate-600 bg-slate-100 border border-slate-200 px-1 py-0.2 rounded font-mono"
                              title={`Nº Documento: ${r.numero_documento}`}
                            >
                              Doc: {r.numero_documento}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Valor */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-xs sm:text-sm">
                        {(() => {
                          const totRecebido = Number(r.total_recebido || 0)
                          const saldoRest =
                            r.saldo_restante !== undefined && r.saldo_restante !== null
                              ? Number(r.saldo_restante)
                              : Number(r.valor || 0) - totRecebido
                          const isBaixaParcial = totRecebido > 0 && saldoRest > 0

                          const numRecebido =
                            r.valor_recebido !== undefined && r.valor_recebido !== null
                              ? Number(r.valor_recebido)
                              : 0
                          const valorOriginal = Number(r.valor || 0)
                          const valorExibido =
                            isRecebido && numRecebido > 0 ? numRecebido : valorOriginal

                          const chipTipo = (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.2 rounded text-[9px] font-bold tracking-tight uppercase border shrink-0 ${
                                isPf
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-sky-400/10 text-sky-300 border-sky-400/30'
                              }`}
                              title={isPf ? 'Pessoa Física (PF)' : 'Pessoa Jurídica (PJ)'}
                            >
                              {isPf ? 'PF' : 'PJ'}
                            </span>
                          )

                          if (isBaixaParcial) {
                            return (
                              <div className="flex flex-col items-end gap-0.5">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {chipTipo}
                                  <span className="font-bold text-amber-500">
                                    {formatarMoeda(totRecebido)} de {formatarMoeda(valorOriginal)}
                                  </span>
                                </div>
                                <div className="inline-flex items-center gap-1">
                                  <Badge className="bg-amber-500/15 text-amber-400 border border-amber-500/30 text-[9px] px-1 py-0 h-4 font-semibold">
                                    Saldo Pendente: {formatarMoeda(saldoRest)}
                                  </Badge>
                                </div>
                              </div>
                            )
                          }

                          if (isRecebido) {
                            return (
                              <div className="flex flex-col items-end">
                                <div className="inline-flex items-center justify-end gap-1.5">
                                  {chipTipo}
                                  <span className="font-bold text-emerald-600">
                                    {formatarMoeda(valorExibido)}
                                  </span>
                                </div>
                                <span className="text-[10px] text-slate-400 font-normal">
                                  Original: {formatarMoeda(valorOriginal)}
                                </span>
                              </div>
                            )
                          }
                          return (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {chipTipo}
                              <span className="font-bold text-emerald-600">
                                {formatarMoeda(valorExibido)}
                              </span>
                            </div>
                          )
                        })()}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {/* Ação Rápida: Recebido, Renegociada, Baixar (Total/Parcial) ou Reabrir */}
                          {isRenegociada ? (
                            <Link to="/renegociacoes">
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-7 px-2 text-[11px] text-amber-800 bg-amber-50 border-amber-300 hover:bg-amber-100 font-semibold shrink-0 gap-1"
                                title="Ver acordo de renegociação vinculado"
                              >
                                <Handshake className="h-3.5 w-3.5 text-amber-700" />
                                Ver Acordo
                              </Button>
                            </Link>
                          ) : !isRecebido ||
                            ((r.saldo_restante ?? 0) > 0 && (r.total_recebido ?? 0) > 0) ? (
                            <Button
                              size="sm"
                              onClick={() => handleAbrirBaixa(r)}
                              className="h-7 px-2.5 text-[11px] text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 font-bold shrink-0 shadow-xs transition-all"
                              title="Baixar / Receber receita"
                            >
                              <Check className="h-3.5 w-3.5 mr-1 stroke-[2.5]" />
                              Baixar
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleVerReciboReceita(r)}
                                className="h-7 px-2 text-[11px] text-sky-300 bg-sky-500/15 border-sky-500/30 hover:bg-sky-500/25 font-semibold shrink-0"
                                title="Ver e Imprimir Recibo desta receita"
                              >
                                Recibo
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleReabrirReceita(r)}
                                className="h-7 w-7 text-amber-400 hover:text-amber-300 hover:bg-amber-500/15 rounded shrink-0"
                                title="Reabrir receita (tornar pendente)"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}

                          {isRenegociada && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleAbrirHistoricoRenegociacao(r)}
                              className="h-7 w-7 text-amber-600 hover:text-amber-500 hover:bg-amber-500/10 rounded shrink-0"
                              title="Histórico de renegociação (acordo, parcelas e originais)"
                            >
                              <Handshake className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {!isRenegociada && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleAbrirRenegociacao([r])}
                              className="h-7 w-7 text-amber-700 hover:text-amber-600 hover:bg-amber-500/10 rounded shrink-0"
                              title="Renegociar esta receita"
                            >
                              <Handshake className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(r)}
                            disabled={isRenegociada}
                            className="h-7 w-7 text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 rounded shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
                            title={
                              isRenegociada
                                ? 'Conta renegociada — não pode ser editada (histórico preservado)'
                                : 'Editar receita'
                            }
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(r)}
                            disabled={isRenegociada}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0 disabled:opacity-35 disabled:cursor-not-allowed"
                            title={
                              isRenegociada
                                ? 'Conta renegociada — não pode ser excluída (histórico preservado)'
                                : 'Excluir receita'
                            }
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

        {/* Rodapé de Paginação */}
        {receitasOrdenadas.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 px-4 py-3 bg-slate-50/50 border-t border-[#E5E9F0] text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <span>
                Mostrando{' '}
                <strong className="text-slate-800">
                  {Math.min((paginaCorreta - 1) * itensPorPagina + 1, receitasOrdenadas.length)}
                </strong>{' '}
                a{' '}
                <strong className="text-slate-800">
                  {Math.min(paginaCorreta * itensPorPagina, receitasOrdenadas.length)}
                </strong>{' '}
                de <strong className="text-slate-800">{receitasOrdenadas.length}</strong> receitas
              </span>
              <div className="hidden sm:flex items-center gap-1.5 ml-4">
                <span className="text-slate-400">Linhas por página:</span>
                <select
                  aria-label="Linhas por página"
                  value={itensPorPagina}
                  onChange={(e) => {
                    setItensPorPagina(Number(e.target.value))
                    setPaginaAtual(1)
                  }}
                  className="h-7 text-xs bg-white border border-[#E5E9F0] rounded px-1.5 py-0.5 text-slate-700"
                >
                  <option value={15}>15</option>
                  <option value={25}>25</option>
                  <option value={50}>50</option>
                  <option value={100}>100</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <span className="mr-2 text-slate-500">
                Página <strong>{paginaCorreta}</strong> de <strong>{totalPaginas}</strong>
              </span>

              <Button
                variant="outline"
                size="icon"
                disabled={paginaCorreta <= 1}
                onClick={() => setPaginaAtual(1)}
                className="h-7 w-7 border-[#E5E9F0]"
                title="Primeira página"
              >
                <ChevronsLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={paginaCorreta <= 1}
                onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
                className="h-7 w-7 border-[#E5E9F0]"
                title="Página anterior"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={paginaCorreta >= totalPaginas}
                onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
                className="h-7 w-7 border-[#E5E9F0]"
                title="Próxima página"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="outline"
                size="icon"
                disabled={paginaCorreta >= totalPaginas}
                onClick={() => setPaginaAtual(totalPaginas)}
                className="h-7 w-7 border-[#E5E9F0]"
                title="Última página"
              >
                <ChevronsRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Diálogos de confirmação de descarte de alterações */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteReceitaAberto}
        onConfirm={() => {
          setConfirmarDescarteReceitaAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteReceitaAberto(false)}
      />

      {/* Confirmação antes de salvar conta sem cliente vinculado */}
      <ConfirmarSemClienteDialog
        open={confirmarSemClienteAberto}
        descricaoConta={descricao.trim()}
        campoClienteIdParaFoco="cliente"
        onConfirm={() => {
          executarGravacaoReceita()
        }}
        onCancel={() => {
          setConfirmarSemClienteAberto(false)
        }}
      />

      <ConfirmarDescarteDialog
        open={confirmarDescarteLoteAberto}
        onConfirm={() => {
          setConfirmarDescarteLoteAberto(false)
          setModalLoteAberto(false)
        }}
        onCancel={() => setConfirmarDescarteLoteAberto(false)}
      />

      {/* MODAL COMPLETO: CRIAR / EDITAR */}
      <Dialog
        open={modalAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalReceita()
          } else {
            setModalAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isReceitaDirty}
          onCloseAttempt={tentarFecharModalReceita}
          className="sm:max-w-xl bg-white border-[#E5E9F0] max-h-[92vh] overflow-y-auto"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {itemEmEdicao
                  ? 'Editar Conta a Receber'
                  : modalidadeReceita === 'parcelada'
                    ? 'Nova Receita Parcelada'
                    : modalidadeReceita === 'recorrente'
                      ? 'Nova Receita Recorrente'
                      : 'Cadastrar Nova Receita'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                {itemEmEdicao
                  ? 'Edite as informações da conta a receber selecionada.'
                  : modalidadeReceita === 'parcelada'
                    ? 'Informe o valor total, o número de parcelas e a data inicial para gerar todas as parcelas automaticamente.'
                    : modalidadeReceita === 'recorrente'
                      ? 'Informe o valor por período, frequência e repetições para gerar as receitas recorrentes automaticamente.'
                      : 'Informe a descrição, cliente, setor, forma de pagamento e conta de destino dos fundos.'}
              </DialogDescription>
            </DialogHeader>

            {/* SELETOR DE MODALIDADE (Apenas na criação de nova receita) */}
            {!itemEmEdicao && (
              <div className="pt-3 pb-1">
                <Label className="text-[11px] font-semibold text-slate-700 block mb-1.5">
                  Modalidade do Lançamento
                </Label>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setModalidadeReceita('unica')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-all text-center ${
                      modalidadeReceita === 'unica'
                        ? 'bg-white text-sky-400 shadow-xs font-semibold border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Receita Única
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalidadeReceita('parcelada')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-all text-center ${
                      modalidadeReceita === 'parcelada'
                        ? 'bg-white text-sky-400 shadow-xs font-semibold border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Receita Parcelada
                  </button>
                  <button
                    type="button"
                    onClick={() => setModalidadeReceita('recorrente')}
                    className={`py-1.5 px-2 rounded-md text-xs font-medium transition-all text-center ${
                      modalidadeReceita === 'recorrente'
                        ? 'bg-white text-sky-400 shadow-xs font-semibold border border-slate-200/80'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Receita Recorrente
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-4 py-4 text-xs">
              {/* Descrição */}
              <div className="space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold text-slate-700">
                  Descrição do serviço ou produto *
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex.: Mensalidade Curso de Inglês, taxa contábil, anúncio Google, certificado digital..."
                  value={descricao}
                  onChange={(e) => setDescricao(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0]"
                  required
                />
              </div>

              {/* Indicador de Sugestão Automática Inteligente */}
              {!itemEmEdicao && sugestaoAtual && (
                <IndicadorSugestaoInteligente
                  sugestao={sugestaoAtual}
                  setorAtual={setor}
                  cursoAtual={curso}
                  sugestaoAtiva={true}
                />
              )}

              {/* Tipo de Conta / Caixa: Pessoa Jurídica vs Pessoa Física */}
              <div className="space-y-1.5 p-3 rounded-lg border border-[#222736] bg-[#151821]">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold text-slate-200">
                    Tipo de Conta (Caixa Vinculado) *
                  </Label>
                  <span className="text-[10px] text-slate-400 font-medium">
                    Padrão: Pessoa Jurídica
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setTipoPessoa('pj')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold border transition-all ${
                      tipoPessoa === 'pj'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/40 shadow-xs'
                        : 'bg-[#1B1F2B] text-slate-300 border-[#222736] hover:bg-[#222736]'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-sky-300 inline-block" />
                    Pessoa Jurídica (PJ)
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoPessoa('pf')}
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold border transition-all ${
                      tipoPessoa === 'pf'
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40 shadow-xs'
                        : 'bg-[#1B1F2B] text-slate-300 border-[#222736] hover:bg-[#222736]'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                    Pessoa Física (PF)
                  </button>
                </div>
              </div>

              {/* Cliente ou Empresa vinculada */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="cliente" className="text-xs font-semibold text-slate-700">
                    Cliente ou Empresa vinculada (opcional)
                  </Label>
                  <Link
                    to="/clientes"
                    target="_blank"
                    className="text-[11px] text-sky-400 hover:underline font-medium"
                  >
                    + Gerenciar clientes
                  </Link>
                </div>
                <Select value={clienteId} onValueChange={setClienteId}>
                  <SelectTrigger id="cliente" className="bg-slate-50 border-[#E5E9F0]">
                    <SelectValue placeholder="Selecione o cliente" />
                  </SelectTrigger>
                  <SelectContent className="bg-white max-h-56">
                    <SelectItem value="nenhum" className="text-xs text-slate-400">
                      Nenhum cliente (venda avulsa / geral)
                    </SelectItem>
                    {clientes.map((c) => (
                      <SelectItem key={c.id} value={c.id} className="text-xs">
                        {c.nome} &bull; {c.tipo === 'pj' ? 'Empresa (PJ)' : 'Pessoa Física (PF)'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Setor de Origem */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="setor" className="text-xs font-semibold text-slate-700">
                      Setor de Origem *
                    </Label>
                    {!itemEmEdicao && sugestaoAtual && sugestaoFoiAplicada && (
                      <span className="text-[10px] text-sky-300 font-semibold bg-sky-400/10 px-1.5 py-0.5 rounded border border-sky-400/30">
                        Sugerido automaticamente
                      </span>
                    )}
                  </div>
                  <Select
                    value={setor}
                    onValueChange={(val: Setor) => {
                      handleSetorChange(val)
                      marcarAlteracaoManual(val)
                    }}
                  >
                    <SelectTrigger
                      id="setor"
                      className={`bg-slate-50 border-[#E5E9F0] ${
                        !itemEmEdicao && sugestaoAtual && sugestaoFoiAplicada
                          ? 'ring-1 ring-sky-400/50 bg-sky-400/10'
                          : ''
                      }`}
                    >
                      <SelectValue placeholder="Selecione o setor" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {setoresLista.map((s) => (
                        <SelectItem key={s.id} value={s.id} className="text-xs">
                          {s.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Subdivisão (quando não for cursos) OU aviso */}
                {setor !== 'cursos_treinamentos' ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="origem" className="text-xs font-semibold text-slate-700">
                      Subdivisão do Setor *
                    </Label>
                    <Select value={origem} onValueChange={setOrigem}>
                      <SelectTrigger id="origem" className="bg-slate-50 border-[#E5E9F0]">
                        <SelectValue placeholder="Selecione a subdivisão" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {/* Se a conta já tiver uma subdivisão salva que não está mais na lista, mantém para não quebrar */}
                        {origem && !obterSubdivisoesDoSetor(setor).includes(origem) && (
                          <SelectItem
                            key={origem}
                            value={origem}
                            className="text-xs font-medium text-amber-700 bg-amber-50"
                          >
                            {origem} (Personalizada/Histórica)
                          </SelectItem>
                        )}
                        {obterSubdivisoesDoSetor(setor).map((sub) => (
                          <SelectItem key={sub} value={sub} className="text-xs">
                            {sub}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="cursoSelect"
                        className="text-xs font-semibold text-[#EA580C] flex items-center gap-1"
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        Curso Específico *
                      </Label>
                      {!itemEmEdicao && sugestaoAtual?.curso && sugestaoFoiAplicada && (
                        <span className="text-[10px] text-orange-700 font-semibold bg-orange-50 px-1.5 py-0.5 rounded border border-orange-200">
                          Curso sugerido
                        </span>
                      )}
                    </div>
                    <Select
                      value={curso}
                      onValueChange={(val: CursoEspecifico) => {
                        handleCursoChange(val)
                        marcarAlteracaoManual(setor, val)
                      }}
                    >
                      <SelectTrigger
                        id="cursoSelect"
                        className={`bg-orange-50/50 border-orange-200 text-orange-950 font-medium ${
                          !itemEmEdicao && sugestaoAtual?.curso && sugestaoFoiAplicada
                            ? 'ring-1 ring-orange-300'
                            : ''
                        }`}
                      >
                        <SelectValue placeholder="Selecione o curso" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        {CURSOS_OPCOES.map((c) => (
                          <SelectItem key={c} value={c} className="text-xs font-medium">
                            {c}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>

              {/* BLOCO ESPECÍFICO CONFORME A MODALIDADE */}
              {/* CASO 1: PARCELADA */}
              {!itemEmEdicao && modalidadeReceita === 'parcelada' ? (
                <div className="p-3 bg-sky-400/10 border border-sky-400/30 rounded-lg space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5" />
                      Configuração do Parcelamento
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Geração mensal com ajuste automático de fim de mês
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="valorTotalParcelado"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Valor Total (R$) *
                      </Label>
                      <Input
                        id="valorTotalParcelado"
                        type="number"
                        step="0.01"
                        placeholder="Ex.: 1200,00"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="numeroParcelasInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Número de Parcelas *
                      </Label>
                      <Input
                        id="numeroParcelasInput"
                        type="number"
                        min="2"
                        max="120"
                        placeholder="Ex.: 3"
                        value={numeroParcelas}
                        onChange={(e) => setNumeroParcelas(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="dataPrimeiraParcelaInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Vencimento da 1ª Parcela *
                      </Label>
                      <Input
                        id="dataPrimeiraParcelaInput"
                        type="date"
                        value={dataPrimeiraParcela || dataVencimento}
                        onChange={(e) => {
                          setDataPrimeiraParcela(e.target.value)
                          setDataVencimento(e.target.value)
                        }}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                  </div>
                </div>
              ) : !itemEmEdicao && modalidadeReceita === 'recorrente' ? (
                /* CASO 2: RECORRENTE */
                <div className="p-3 bg-indigo-50/60 border border-indigo-200/80 rounded-lg space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-indigo-900 flex items-center gap-1.5">
                      <RefreshCw className="h-3.5 w-3.5" />
                      Configuração da Recorrência
                    </span>
                    <span className="text-[11px] text-slate-500">Geração periódica automática</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="valorRecorrenciaInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Valor por Ocorrência (R$) *
                      </Label>
                      <Input
                        id="valorRecorrenciaInput"
                        type="number"
                        step="0.01"
                        placeholder="Ex.: 250,00"
                        value={valor}
                        onChange={(e) => setValor(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="frequenciaSelect"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Frequência *
                      </Label>
                      <Select
                        value={frequenciaRecorrencia}
                        onValueChange={(val: FrequenciaRecorrencia) =>
                          setFrequenciaRecorrencia(val)
                        }
                      >
                        <SelectTrigger id="frequenciaSelect" className="bg-white border-[#E5E9F0]">
                          <SelectValue placeholder="Selecione a frequência" />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          <SelectItem value="mensal" className="text-xs">
                            Mensal (todo mês)
                          </SelectItem>
                          <SelectItem value="quinzenal" className="text-xs">
                            Quinzenal (a cada 15 dias)
                          </SelectItem>
                          <SelectItem value="semanal" className="text-xs">
                            Semanal (a cada 7 dias)
                          </SelectItem>
                          <SelectItem value="dias" className="text-xs">
                            A cada X dias
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="dataInicioRecorrenciaInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Data de Início (1º Vencimento) *
                      </Label>
                      <Input
                        id="dataInicioRecorrenciaInput"
                        type="date"
                        value={dataInicioRecorrencia || dataVencimento}
                        onChange={(e) => {
                          setDataInicioRecorrencia(e.target.value)
                          setDataVencimento(e.target.value)
                        }}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="quantidadeRecorrenciasInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Quantidade de Repetições (Meses/Ciclos) *
                      </Label>
                      <Input
                        id="quantidadeRecorrenciasInput"
                        type="number"
                        min="2"
                        max="60"
                        placeholder="Ex.: 6 ou 12"
                        value={quantidadeRecorrencias}
                        onChange={(e) => setQuantidadeRecorrencias(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                  </div>

                  {frequenciaRecorrencia === 'dias' && (
                    <div className="space-y-1.5 animate-fade-in">
                      <Label
                        htmlFor="intervaloDiasInput"
                        className="text-xs font-semibold text-slate-700"
                      >
                        A cada quantos dias? *
                      </Label>
                      <Input
                        id="intervaloDiasInput"
                        type="number"
                        min="1"
                        placeholder="Ex.: 10, 20, 45..."
                        value={intervaloDiasRecorrencia}
                        onChange={(e) => setIntervaloDiasRecorrencia(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                  )}
                </div>
              ) : (
                /* CASO 3: ÚNICA OU EDIÇÃO */
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="valor" className="text-xs font-semibold text-slate-700">
                      Valor (R$) *
                    </Label>
                    <Input
                      id="valor"
                      type="number"
                      step="0.01"
                      placeholder="0,00"
                      value={valor}
                      onChange={(e) => setValor(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0]"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="vencimento" className="text-xs font-semibold text-slate-700">
                      Data Prevista / Vencimento *
                    </Label>
                    <Input
                      id="vencimento"
                      type="date"
                      value={dataVencimento}
                      onChange={(e) => setDataVencimento(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0]"
                      required
                    />
                  </div>
                </div>
              )}

              {/* Tipo de Pagamento e Conta Bancária / Caixa */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tipoPagamento" className="text-xs font-semibold text-slate-700">
                    Tipo de Pagamento *
                  </Label>
                  <Select
                    value={tipoPagamento}
                    onValueChange={(val: TipoPagamentoReceber) => {
                      setTipoPagamento(val)
                      if (val === 'boleto' && !editouNomenclaturaManual) {
                        setNomenclaturaBoleto(
                          sugerirPrefixoBoleto(
                            setor,
                            setor === 'cursos_treinamentos' ? curso : origem,
                          ),
                        )
                      }
                    }}
                  >
                    <SelectTrigger id="tipoPagamento" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione o tipo" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      {TIPOS_PAGAMENTO.map((tp) => (
                        <SelectItem key={tp.id} value={tp.id} className="text-xs">
                          {tp.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="conta" className="text-xs font-semibold text-slate-700">
                      Conta em que entrou o valor *
                    </Label>
                    <Link
                      to="/contas"
                      target="_blank"
                      className="text-[11px] text-sky-400 hover:underline font-medium"
                    >
                      + Cadastrar conta
                    </Link>
                  </div>
                  <Select value={contaId} onValueChange={setContaId}>
                    <SelectTrigger id="conta" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione a conta/caixa" />
                    </SelectTrigger>
                    <SelectContent className="bg-white max-h-56">
                      <SelectItem value="nenhuma" className="text-xs text-slate-400">
                        Nenhuma conta (a definir)
                      </SelectItem>
                      {contas.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.nome} &bull; {c.tipo === 'caixa' ? 'Caixa da Empresa' : c.instituicao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Bloco de Boleto: Nomenclatura por curso + Número do documento */}
              {tipoPagamento === 'boleto' && (
                <div className="p-3.5 bg-sky-400/10 border border-sky-400/30 rounded-lg space-y-3 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold text-sky-300 flex items-center gap-1">
                        <FileText className="h-3.5 w-3.5" />
                        Identificação do Boleto Bancário
                      </span>
                    </div>
                    {numeroDocBoleto.trim() && (
                      <span className="text-[11px] font-mono text-sky-300 bg-slate-900/80 border border-sky-400/30 px-2 py-0.5 rounded">
                        Identificador:{' '}
                        <strong>
                          {nomenclaturaBoleto ? `${nomenclaturaBoleto} ` : ''}
                          {numeroDocBoleto.trim()}
                        </strong>
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    {/* Seletor de Nomenclatura por Curso */}
                    <div className="sm:col-span-5 space-y-1">
                      <Label
                        htmlFor="nomenclaturaBoleto"
                        className="text-[11px] font-semibold text-slate-700"
                      >
                        Nomenclatura por Curso
                      </Label>
                      <Select
                        value={nomenclaturaBoleto}
                        onValueChange={(val) => {
                          setNomenclaturaBoleto(val)
                          setEditouNomenclaturaManual(true)
                        }}
                      >
                        <SelectTrigger
                          id="nomenclaturaBoleto"
                          className="bg-white border-[#E5E9F0] h-9 text-xs"
                        >
                          <SelectValue placeholder="Selecione o prefixo" />
                        </SelectTrigger>
                        <SelectContent className="bg-white max-h-56">
                          {opcoesNomenclaturas.map((op) => (
                            <SelectItem key={op.prefixo} value={op.prefixo} className="text-xs">
                              <span className="font-mono font-bold text-sky-400 mr-1.5">
                                {op.prefixo}
                              </span>
                              <span className="text-slate-500">({op.label})</span>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-slate-500">
                        Sugerido pelo setor/curso selecionado.
                      </p>
                    </div>

                    {/* Número do Documento */}
                    <div className="sm:col-span-7 space-y-1">
                      <Label
                        htmlFor="numeroDocBoleto"
                        className="text-[11px] font-semibold text-slate-700"
                      >
                        Número do Documento
                      </Label>
                      <Input
                        id="numeroDocBoleto"
                        placeholder="Ex.: 26/102007 ou 00190.00009..."
                        value={numeroDocBoleto}
                        onChange={(e) => setNumeroDocBoleto(e.target.value)}
                        className="bg-white border-[#E5E9F0] h-9 text-xs font-mono"
                      />
                      <p className="text-[10px] text-slate-500">
                        Gravado em <code className="font-mono">numero_documento</code> da conta.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Situação da Receita (Para receita única ou edição) */}
              {(itemEmEdicao || modalidadeReceita === 'unica') && (
                <div className="space-y-1.5">
                  <Label htmlFor="status" className="text-xs font-semibold text-slate-700">
                    Situação do Lançamento
                  </Label>
                  <Select value={status} onValueChange={(val: StatusRecebimento) => setStatus(val)}>
                    <SelectTrigger id="status" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="pendente" className="text-xs">
                        Pendente (A receber)
                      </SelectItem>
                      <SelectItem value="recebido" className="text-xs">
                        Recebido (Valor já compensado/em conta)
                      </SelectItem>
                      <SelectItem value="renegociada" className="text-xs">
                        Renegociada (Substituída por Acordo RENEG)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Informações de quitação quando Status = Recebido (Apenas em receita única / edição) */}
              {(itemEmEdicao || modalidadeReceita === 'unica') && status === 'recebido' && (
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-lg space-y-2 mt-2 animate-fade-in">
                  <p className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    Data do Recebimento Efetivo
                  </p>
                  <Input
                    id="dataRecebimento"
                    type="date"
                    value={dataRecebimento || dataVencimento}
                    onChange={(e) => setDataRecebimento(e.target.value)}
                    className="bg-white border-[#E5E9F0]"
                  />
                  <p className="text-[11px] text-emerald-700/80">
                    Data em que o valor entrou na conta bancária ou no caixa da empresa.
                  </p>
                </div>
              )}

              {/* PRÉVIA / RESUMO DE GERAÇÃO PARA PARCELAMENTO E RECORRÊNCIA */}
              {!itemEmEdicao && modalidadeReceita !== 'unica' && (
                <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200 space-y-2.5 animate-fade-in">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <CalendarDays className="h-4 w-4 text-sky-400" />
                      Prévia dos Lançamentos a Gerar ({listaPreviaGerada.length})
                    </span>
                    {listaPreviaGerada.length > 0 && (
                      <span className="text-[11px] font-semibold text-slate-700">
                        Total:{' '}
                        <strong className="text-emerald-700">
                          {formatarMoeda(listaPreviaGerada.reduce((acc, it) => acc + it.valor, 0))}
                        </strong>
                      </span>
                    )}
                  </div>

                  {listaPreviaGerada.length === 0 ? (
                    <p className="text-xs text-slate-500 italic py-2 text-center bg-white rounded border border-slate-200">
                      Preencha o valor, número de repetições/parcelas e a data inicial para
                      visualizar a prévia.
                    </p>
                  ) : (
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1 border border-slate-200 rounded-md bg-white p-2">
                      {listaPreviaGerada.map((itemG) => {
                        const [anoG, mesG, diaG] = itemG.dataVencimento.split('-')
                        const dataFormatadaPt = `${diaG}/${mesG}/${anoG}`
                        return (
                          <div
                            key={itemG.numero}
                            className="flex items-center justify-between py-1.5 px-2.5 rounded bg-slate-50 hover:bg-slate-100 text-xs border border-slate-100"
                          >
                            <div className="flex items-center gap-2 min-w-0 pr-2">
                              <span className="shrink-0 inline-flex items-center justify-center h-5 w-5 rounded-full bg-sky-400/20 text-sky-300 text-[10px] font-bold border border-sky-400/30">
                                {itemG.numero}
                              </span>
                              <div className="flex flex-col min-w-0">
                                <span
                                  className="truncate text-slate-700 font-medium"
                                  title={itemG.descricao}
                                >
                                  {itemG.descricao}
                                </span>
                                {itemG.numeroDocumento && (
                                  <span className="text-[10px] font-mono text-sky-400">
                                    Doc: {itemG.numeroDocumento}
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-slate-500 font-mono text-[11px]">
                                {dataFormatadaPt}
                              </span>
                              <span className="font-semibold text-emerald-700 text-xs min-w-[75px] text-right">
                                {formatarMoeda(itemG.valor)}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  <p className="text-[11px] text-slate-500">
                    Cada registro será inserido individualmente em Contas a Receber com a situação
                    "Pendente", seu vencimento e valor correspondente.
                  </p>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalReceita}
                className="text-xs border-[#E5E9F0]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvando}
                className="text-xs bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold"
              >
                {salvando ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Salvando...
                  </>
                ) : !itemEmEdicao && modalidadeReceita === 'parcelada' ? (
                  `Gerar ${listaPreviaGerada.length || ''} Parcelas`
                ) : !itemEmEdicao && modalidadeReceita === 'recorrente' ? (
                  `Gerar ${listaPreviaGerada.length || ''} Receitas`
                ) : (
                  'Salvar Receita'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL DE RECEBIMENTO DE TÍTULO (BAIXA TOTAL OU PARCIAL) */}
      <Dialog
        open={modalBaixaAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalBaixa()
          } else {
            setModalBaixaAberto(true)
          }
        }}
      >
        <DialogContent className="sm:max-w-lg bg-[#151821] border border-amber-500/30 text-slate-100 shadow-2xl p-6">
          {itemParaBaixa &&
            (() => {
              const valorNominal = Number(itemParaBaixa.valor || 0)
              const jaRecebido = Number(itemParaBaixa.total_recebido || 0)
              const saldoAtual =
                itemParaBaixa.saldo_restante !== undefined && itemParaBaixa.saldo_restante !== null
                  ? Number(itemParaBaixa.saldo_restante)
                  : valorNominal - jaRecebido
              const saldoValido = saldoAtual > 0 ? saldoAtual : valorNominal

              // Ajustes ao vivo: Juros/Multa (+) e Desconto (-)
              const jurosNum = Math.max(0, parseFloat(jurosBaixaModal.replace(',', '.')) || 0)
              const descontoNum = Math.max(0, parseFloat(descontoBaixaModal.replace(',', '.')) || 0)
              const saldoComJurosEDesconto = Math.max(
                0,
                Number((saldoValido + jurosNum - descontoNum).toFixed(2)),
              )

              const valorDigitado = parseFloat(valorBaixaModal.replace(',', '.'))
              const valorBaixaNum =
                tipoBaixaModal === 'total'
                  ? saldoComJurosEDesconto
                  : !isNaN(valorDigitado)
                    ? valorDigitado
                    : 0
              const saldoFinalAoVivo = Math.max(
                0,
                Number((saldoValido + jurosNum - descontoNum - valorBaixaNum).toFixed(2)),
              )

              return (
                <form onSubmit={handleConfirmarBaixa} className="space-y-4">
                  <DialogHeader className="space-y-1">
                    <div className="flex items-center gap-2 text-amber-400">
                      <CheckCircle2 className="h-5 w-5" />
                      <DialogTitle className="text-base font-bold text-amber-400">
                        Recebimento de Título
                      </DialogTitle>
                    </div>
                    <DialogDescription className="text-xs text-slate-400">
                      Informe eventuais juros, multas ou descontos e confirme a baixa do título
                      financeiro.
                    </DialogDescription>
                  </DialogHeader>

                  {/* Resumo do título no topo */}
                  <div className="p-3.5 bg-[#1B1F2B] border border-amber-500/20 rounded-lg space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-slate-100">
                          {itemParaBaixa.descricao}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Cliente:{' '}
                          <strong className="text-slate-200">
                            {itemParaBaixa.expand?.cliente?.nome || 'Não vinculado / Geral'}
                          </strong>
                        </p>
                      </div>
                      <Badge className="bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[10px] shrink-0">
                        {itemParaBaixa.setor?.toUpperCase() || 'RECEITA'}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-700/60 text-center">
                      <div className="bg-[#151821] p-2 rounded border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Valor Nominal</span>
                        <strong className="text-xs text-slate-200">
                          {formatarMoeda(valorNominal)}
                        </strong>
                      </div>
                      <div className="bg-[#151821] p-2 rounded border border-slate-800">
                        <span className="text-[10px] text-slate-400 block">Já Recebido</span>
                        <strong className="text-xs text-emerald-400">
                          {formatarMoeda(jaRecebido)}
                        </strong>
                      </div>
                      <div className="bg-[#151821] p-2 rounded border border-amber-500/30">
                        <span className="text-[10px] text-amber-400/90 block">Saldo Atual</span>
                        <strong className="text-xs text-amber-400 font-bold">
                          {formatarMoeda(saldoValido)}
                        </strong>
                      </div>
                    </div>
                  </div>

                  {/* Seletor Segmentado: Baixa Total vs Baixa Parcial */}
                  <div className="space-y-1">
                    <Label className="text-xs font-semibold text-slate-300">Tipo de Baixa</Label>
                    <div className="grid grid-cols-2 gap-2 p-1 bg-[#1B1F2B] rounded-lg border border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setTipoBaixaModal('total')
                          setValorBaixaModal('')
                        }}
                        className={`py-2 px-3 rounded-md text-xs font-semibold transition-all ${
                          tipoBaixaModal === 'total'
                            ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                        }`}
                      >
                        Baixa Total (Quitar Saldo)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTipoBaixaModal('parcial')
                          if (!valorBaixaModal) {
                            setValorBaixaModal(saldoComJurosEDesconto.toFixed(2))
                          }
                        }}
                        className={`py-2 px-3 rounded-md text-xs font-semibold transition-all ${
                          tipoBaixaModal === 'parcial'
                            ? 'bg-amber-500 text-slate-950 shadow-sm font-bold'
                            : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                        }`}
                      >
                        Baixa Parcial
                      </button>
                    </div>
                  </div>

                  {/* Bloco de Ajustes Financeiros: Desconto (-) e Juros/Multa (+) */}
                  <div className="p-3 bg-[#1B1F2B] border border-amber-500/20 rounded-lg space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-amber-400">
                        Ajustes Financeiros (Desconto & Juros/Multa)
                      </span>
                      {(descontoNum > 0 || jurosNum > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            setDescontoBaixaModal('')
                            setJurosBaixaModal('')
                          }}
                          className="text-[10px] text-slate-400 hover:text-rose-400 transition-colors"
                        >
                          Limpar ajustes
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="space-y-1">
                        <Label
                          htmlFor="descontoBaixaInput"
                          className="text-[11px] font-medium text-rose-300 flex items-center justify-between"
                        >
                          <span>Desconto (-)</span>
                          <span className="text-[10px] text-slate-400">Abate do saldo</span>
                        </Label>
                        <Input
                          id="descontoBaixaInput"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0,00"
                          value={descontoBaixaModal}
                          onChange={(e) => setDescontoBaixaModal(e.target.value)}
                          className="bg-[#151821] border-rose-900/40 text-rose-200 placeholder:text-slate-600 h-8 text-xs focus-visible:ring-rose-500/50"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label
                          htmlFor="jurosBaixaInput"
                          className="text-[11px] font-medium text-amber-300 flex items-center justify-between"
                        >
                          <span>Juros / Multa (+)</span>
                          <span className="text-[10px] text-slate-400">Soma ao saldo</span>
                        </Label>
                        <Input
                          id="jurosBaixaInput"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="0,00"
                          value={jurosBaixaModal}
                          onChange={(e) => setJurosBaixaModal(e.target.value)}
                          className="bg-[#151821] border-amber-900/40 text-amber-200 placeholder:text-slate-600 h-8 text-xs focus-visible:ring-amber-500/50"
                        />
                      </div>
                    </div>

                    {/* Resumo do Cálculo ao Vivo: saldo + juros - desconto - valor pago = saldo final */}
                    <div className="p-2.5 rounded bg-[#151821] border border-amber-500/30 text-[11px] space-y-1.5">
                      <div className="text-slate-400 text-[10px] font-semibold tracking-wider uppercase">
                        Demonstrativo do Cálculo ao Vivo
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 text-slate-300 font-mono">
                        <div className="flex items-center gap-1">
                          <span>
                            Saldo: <strong>{formatarMoeda(saldoValido)}</strong>
                          </span>
                          {jurosNum > 0 && (
                            <span className="text-amber-400">
                              + {formatarMoeda(jurosNum)} (juros)
                            </span>
                          )}
                          {descontoNum > 0 && (
                            <span className="text-rose-400">
                              − {formatarMoeda(descontoNum)} (desc.)
                            </span>
                          )}
                        </div>
                        <span className="text-slate-500">=</span>
                        <div className="text-amber-300 font-bold">
                          Saldo Ajustado: {formatarMoeda(saldoComJurosEDesconto)}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-1 pt-1 border-t border-slate-800 text-[11px]">
                        <span className="text-slate-400">
                          {tipoBaixaModal === 'total'
                            ? `Quitação total: ${formatarMoeda(saldoComJurosEDesconto)}`
                            : `Valor pago nesta baixa: ${formatarMoeda(valorBaixaNum)}`}
                        </span>
                        <span className="font-semibold text-slate-200">
                          Saldo Final:{' '}
                          <strong
                            className={
                              saldoFinalAoVivo <= 0.009
                                ? 'text-emerald-400 font-bold'
                                : 'text-amber-400 font-bold'
                            }
                          >
                            {formatarMoeda(saldoFinalAoVivo)}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Campos do Formulário */}
                  <div className="space-y-3 pt-1 text-xs">
                    {/* Se for baixa parcial: campo de valor com botão de atalho e indicador ao vivo */}
                    {tipoBaixaModal === 'parcial' && (
                      <div className="p-3 bg-[#1B1F2B] border border-amber-500/30 rounded-lg space-y-2">
                        <div className="flex items-center justify-between">
                          <Label
                            htmlFor="valorBaixaInput"
                            className="text-xs font-semibold text-amber-400"
                          >
                            Valor Pago nesta Baixa (R$) *
                          </Label>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => setValorBaixaModal(saldoComJurosEDesconto.toFixed(2))}
                            className="h-6 px-2 text-[10px] text-amber-400 hover:text-amber-300 hover:bg-amber-500/10 font-medium"
                          >
                            Preencher Saldo Ajustado ({formatarMoeda(saldoComJurosEDesconto)})
                          </Button>
                        </div>
                        <Input
                          id="valorBaixaInput"
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={saldoComJurosEDesconto}
                          placeholder="0,00"
                          value={valorBaixaModal}
                          onChange={(e) => setValorBaixaModal(e.target.value)}
                          className="bg-[#151821] border-slate-700 text-slate-100 font-semibold focus-visible:ring-amber-500/50"
                          required
                          autoFocus
                        />
                        <div className="flex items-center justify-between text-[11px] pt-1">
                          <span className="text-slate-400">Saldo restante após esta baixa:</span>
                          <strong
                            className={`font-semibold ${saldoFinalAoVivo <= 0.009 ? 'text-emerald-400' : 'text-amber-400'}`}
                          >
                            {formatarMoeda(saldoFinalAoVivo)}
                          </strong>
                        </div>
                      </div>
                    )}

                    {/* Linha com Data e Forma de Pagamento */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <Label
                          htmlFor="dataRecebimentoBaixa"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Data de Recebimento *
                        </Label>
                        <Input
                          id="dataRecebimentoBaixa"
                          type="date"
                          value={dataRecebimentoBaixa}
                          onChange={(e) => setDataRecebimentoBaixa(e.target.value)}
                          className="bg-[#1B1F2B] border-slate-700 text-slate-100"
                          required
                        />
                      </div>

                      <div className="space-y-1">
                        <Label
                          htmlFor="formaPagamentoBaixa"
                          className="text-xs font-semibold text-slate-300"
                        >
                          Forma de Pagamento *
                        </Label>
                        <Select value={formaPagamentoBaixa} onValueChange={setFormaPagamentoBaixa}>
                          <SelectTrigger
                            id="formaPagamentoBaixa"
                            className="bg-[#1B1F2B] border-slate-700 text-slate-100"
                          >
                            <SelectValue placeholder="Selecione a forma" />
                          </SelectTrigger>
                          <SelectContent className="bg-[#151821] border-slate-700 text-slate-100">
                            <SelectItem value="Pix" className="text-xs">
                              Pix
                            </SelectItem>
                            <SelectItem value="Dinheiro" className="text-xs">
                              Dinheiro
                            </SelectItem>
                            <SelectItem value="Transferência Bancária" className="text-xs">
                              Transferência Bancária
                            </SelectItem>
                            <SelectItem value="Cartão de Débito" className="text-xs">
                              Cartão de Débito
                            </SelectItem>
                            <SelectItem value="Cartão de Crédito" className="text-xs">
                              Cartão de Crédito
                            </SelectItem>
                            <SelectItem value="Boleto Bancário" className="text-xs">
                              Boleto Bancário
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    {/* Conta Bancária de Destino */}
                    <div className="space-y-1">
                      <Label
                        htmlFor="contaBaixaId"
                        className="text-xs font-semibold text-slate-300"
                      >
                        Conta Bancária de Destino
                      </Label>
                      <Select value={contaBaixaId} onValueChange={setContaBaixaId}>
                        <SelectTrigger
                          id="contaBaixaId"
                          className="bg-[#1B1F2B] border-slate-700 text-slate-100"
                        >
                          <SelectValue placeholder="Selecione a conta" />
                        </SelectTrigger>
                        <SelectContent className="bg-[#151821] border-slate-700 text-slate-100">
                          <SelectItem value="nenhuma" className="text-xs text-slate-400">
                            Nenhuma conta específica
                          </SelectItem>
                          {contas.map((c) => (
                            <SelectItem key={c.id} value={c.id} className="text-xs">
                              {c.nome} {c.instituicao ? `(${c.instituicao})` : ''}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Observação (opcional) */}
                    <div className="space-y-1">
                      <Label
                        htmlFor="observacaoBaixa"
                        className="text-xs font-semibold text-slate-300"
                      >
                        Observação (opcional)
                      </Label>
                      <Textarea
                        id="observacaoBaixa"
                        placeholder="Ex.: Comprovante enviado via WhatsApp, 1ª parcela da dívida, etc."
                        value={observacaoBaixa}
                        onChange={(e) => setObservacaoBaixa(e.target.value)}
                        className="bg-[#1B1F2B] border-slate-700 text-slate-100 min-h-[60px] text-xs resize-none"
                      />
                    </div>
                  </div>

                  <DialogFooter className="gap-2 pt-2 border-t border-slate-800">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={tentarFecharModalBaixa}
                      className="text-xs border-slate-700 bg-transparent text-slate-300 hover:bg-slate-800"
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      disabled={salvandoBaixa}
                      className="text-xs bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold transition-all shadow-md"
                    >
                      {salvandoBaixa ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                          Registrando baixa...
                        </>
                      ) : tipoBaixaModal === 'total' ? (
                        `Quitar ${formatarMoeda(saldoComJurosEDesconto)}`
                      ) : (
                        `Confirmar Baixa de ${formatarMoeda(valorBaixaNum)}`
                      )}
                    </Button>
                  </DialogFooter>
                </form>
              )
            })()}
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
                Confirmar Exclusão
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente excluir a receita{' '}
              <strong className="text-slate-200">"{itemParaExcluir?.descricao}"</strong> no valor de{' '}
              <strong className="text-slate-200">
                {formatarMoeda(itemParaExcluir?.valor || 0)}
              </strong>
              ? Esta ação removerá o registro do sistema.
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
              Excluir Receita
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* MODAL DE CONFIRMAÇÃO DE BAIXA EM LOTE (F1) */}
      <Dialog
        open={modalLoteAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalLote()
          } else {
            setModalLoteAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isLoteDirty}
          onCloseAttempt={tentarFecharModalLote}
          className="sm:max-w-[480px] bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          <DialogHeader>
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
              <DialogTitle className="text-base font-bold text-slate-100">
                Baixa em Lote de Receitas
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-400">
              Liquidar simultaneamente as contas a receber selecionadas. Se houver saldo parcial
              anterior, o saldo restante será quitado.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Resumo da Seleção */}
            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-300">
                  {contasSelecionadasReceber.length}{' '}
                  {contasSelecionadasReceber.length === 1
                    ? 'conta selecionada'
                    : 'contas selecionadas'}
                </p>
                <p className="text-[11px] text-emerald-400">Total das pendências a baixar</p>
              </div>
              <div className="text-right">
                <span className="text-lg font-bold text-emerald-400">
                  {formatarMoeda(totalValorSelecionadas)}
                </span>
              </div>
            </div>

            {/* Data do Recebimento */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">
                Data do Recebimento <span className="text-rose-400">*</span>
              </Label>
              <Input
                type="date"
                value={dataRecebimentoLote}
                onChange={(e) => setDataRecebimentoLote(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100"
              />
            </div>

            {/* Forma de Pagamento */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">
                Forma de Recebimento <span className="text-rose-400">*</span>
              </Label>
              <Select
                value={tipoPagamentoLote}
                onValueChange={(val: TipoPagamentoReceber) => setTipoPagamentoLote(val)}
              >
                <SelectTrigger className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue placeholder="Selecione a forma" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  <SelectItem value="pix" className="text-xs text-slate-200">
                    PIX
                  </SelectItem>
                  <SelectItem value="cartao" className="text-xs text-slate-200">
                    Cartão
                  </SelectItem>
                  <SelectItem value="boleto" className="text-xs text-slate-200">
                    Boleto Bancário
                  </SelectItem>
                  <SelectItem value="transferencia" className="text-xs text-slate-200">
                    Transferência Bancária
                  </SelectItem>
                  <SelectItem value="dinheiro" className="text-xs text-slate-200">
                    Dinheiro em Espécie
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Conta Bancária de Destino */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">
                Conta Bancária / Caixa de Destino
              </Label>
              <Select value={contaLoteId} onValueChange={setContaLoteId}>
                <SelectTrigger className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue placeholder="Selecione a conta" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  <SelectItem value="nenhuma" className="text-xs text-slate-400">
                    Nenhuma conta específica
                  </SelectItem>
                  {contas.map((c) => (
                    <SelectItem key={c.id} value={c.id} className="text-xs text-slate-200">
                      {c.nome} ({c.instituicao})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Observação Opcional */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">Observação (opcional)</Label>
              <Input
                placeholder="Ex: Baixa em lote Sicredi, Acordo coletivo..."
                value={observacaoLote}
                onChange={(e) => setObservacaoLote(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={tentarFecharModalLote}
              disabled={salvandoLote}
              className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
            >
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={handleConfirmarBaixaLote}
              disabled={salvandoLote}
              className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
            >
              {salvandoLote ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                  Baixando {contasSelecionadasReceber.length} contas...
                </>
              ) : (
                `Confirmar Baixa (${formatarMoeda(totalValorSelecionadas)})`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO EM LOTE (Overlay simples sem Radix) */}
      <ConfirmarExclusaoLoteDialog
        open={modalExclusaoLoteAberto}
        onOpenChange={setModalExclusaoLoteAberto}
        quantidadeContas={contasSelecionadasReceber.length}
        valorTotal={totalValorSelecionadas}
        carregando={excluindoLote}
        tipo="receber"
        onConfirm={handleConfirmarExclusaoLote}
        onCancel={() => setModalExclusaoLoteAberto(false)}
      />

      {/* MODAL DE ALTERAÇÃO EM LOTE COM RESUMO DE CONFIRMAÇÃO (Overlay simples sem Radix) */}
      <ModalEdicaoLote
        open={modalEdicaoLoteAberto}
        onClose={() => setModalEdicaoLoteAberto(false)}
        quantidadeContas={contasSelecionadasReceber.length}
        tipo="receber"
        clientes={clientes}
        contasBancarias={contas}
        carregando={editandoLote}
        onConfirmar={handleConfirmarEdicaoLote}
      />

      {/* MODAL DE HISTÓRICO GERAL DO CLIENTE / ALUNO (com botão de editar parcela/lançamento) */}
      <ModalHistoricoCliente
        open={modalHistoricoAberto}
        onOpenChange={setModalHistoricoAberto}
        cliente={clienteHistorico}
        onEditarContaReceber={(conta) => {
          setModalHistoricoAberto(false)
          handleEditar(conta)
        }}
      />

      {/* MODAL DE RENEGOCIAÇÃO DE CONTAS A RECEBER */}
      <ModalRenegociacaoReceber
        aberto={renegociacaoAberta}
        contas={contasParaRenegociacaoAtual || contasSelecionadasReceber}
        processando={processandoRenegociacao}
        onFechar={() => {
          if (!processandoRenegociacao) {
            setRenegociacaoAberta(false)
            contasParaRenegociacaoRef.current = null
          }
        }}
        onConfirmar={handleConfirmarRenegociacao}
      />

      {/* MODAL DE HISTÓRICO DA RENEGOCIAÇÃO (consultável dos dois lados) */}
      <ModalHistoricoRenegociacao
        aberto={historicoRenegociacaoAberto}
        conta={contaHistoricoRenegociacao}
        onFechar={() => {
          setHistoricoRenegociacaoAberto(false)
          setContaHistoricoRenegociacao(null)
        }}
        onAbrirConta={(idContaOrigem) => {
          setHistoricoRenegociacaoAberto(false)
          const original = receitas.find((rc) => rc.id === idContaOrigem)
          if (original) handleAbrirHistoricoRenegociacao(original)
        }}
      />

      {/* MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />

      {/* MODAL DE IMPORTAÇÃO E CONCILIAÇÃO DE EXTRATO SICREDI */}
      <ImportarExtratoSicrediModal
        open={modalImportarExtratoAberto}
        onOpenChange={setModalImportarExtratoAberto}
        contasBancarias={contas}
        contasReceberEmAberto={receitas.filter((r) => (r.status || 'pendente') === 'pendente')}
        onBaixaConcluida={async () => {
          await carregarReceitas()
        }}
      />
    </div>
  )
}
