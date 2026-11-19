import { useEffect, useState, useMemo, useCallback } from 'react'
import {
  ArrowDownCircle,
  Plus,
  Pencil,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  Clock,
  Loader2,
  AlertCircle,
  Building2,
  Megaphone,
  GraduationCap,
  ShieldCheck,
  Calculator,
  Truck,
  RotateCcw,
  Check,
  Calendar,
  X,
  CheckSquare,
  Edit3,
  Landmark,
  Coins,
  Layers,
  Repeat,
  Eye,
} from 'lucide-react'
import { Checkbox } from '@/components/ui/checkbox'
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
import { useToast } from '@/hooks/use-toast'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { contasPagarService } from '@/services/financeiro'
import { fornecedoresService } from '@/services/fornecedores'
import { recibosService } from '@/services/recibos'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { ConfirmarExclusaoLoteDialog } from '@/components/ConfirmarExclusaoLoteDialog'
import { ModalEdicaoLote } from '@/components/ModalEdicaoLote'
import { ReciboModal } from '@/components/ReciboModal'
import { IndicadorSugestaoInteligente } from '@/components/IndicadorSugestaoInteligente'
import { PeriodoFilterPopover } from '@/components/PeriodoFilterPopover'
import { useClassificacaoInteligente } from '@/hooks/useClassificacaoInteligente'
import type {
  ContaPagar,
  Fornecedor,
  Setor,
  StatusConta,
  TipoSaida,
  Recibo,
  CursoEspecifico,
} from '@/types/financeiro'
import {
  SETORES,
  CURSOS_OPCOES,
  formatarMoeda,
  formatarData,
  type SetorInfo,
} from '@/types/financeiro'
import { useRealtime } from '@/hooks/use-realtime'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { contasService, obterIdContaPadraoSicredi } from '@/services/contas'
import {
  TIPOS_RECORRENCIA,
  ROTULO_RECORRENCIA,
  gerarParcelas,
  gerarOcorrenciasRecorrentes,
  type PeriodicidadeRecorrencia,
} from '@/utils/geradorLancamentosPagar'
import { ModalGrupoParcelas } from '@/components/ModalGrupoParcelas'
import type { FormaLancamentoPagar } from '@/types/financeiro'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { obterStatusConta } from '@/utils/statusConta'
import { derivarSetorContas } from '@/utils/derivacaoSetor'
import type { ContaBancaria } from '@/types/financeiro'

export default function ContasPagar() {
  const { currentOption, selectedMonth } = useMonthFilter()
  const { toast } = useToast()
  const { setores, setoresLista, obterSubdivisoesDoSetor, obterNomeSetor, obterCorSetor } =
    useConfiguracoes()
  const [contas, setContas] = useState<ContaPagar[]>([])
  const [fornecedores, setFornecedores] = useState<Fornecedor[]>([])
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const [filtroStatus, setFiltroStatus] = useState<string>('todos')
  const [filtroTipoPessoa, setFiltroTipoPessoa] = useState<string>('todos')
  const [filtroSetor, setFiltroSetor] = useState<string>('todos')
  const [filtroFornecedor, setFiltroFornecedor] = useState<string>('todos')
  const [modoPeriodo, setModoPeriodo] = useState<'mes' | 'intervalo'>('mes')
  const [dataInicioPeriodo, setDataInicioPeriodo] = useState<string>('')
  const [dataFimPeriodo, setDataFimPeriodo] = useState<string>('')
  const [apenasMesSelecionado, setApenasMesSelecionado] = useState(true)

  // Estados dos Modais
  const [modalAberto, setModalAberto] = useState(false)
  const [itemEmEdicao, setItemEmEdicao] = useState<ContaPagar | null>(null)
  const [itemParaExcluir, setItemParaExcluir] = useState<ContaPagar | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [confirmarDescarteDespesaAberto, setConfirmarDescarteDespesaAberto] = useState(false)

  // Modal rápido de Marcar como Pago
  const [modalMarcarPagoAberto, setModalMarcarPagoAberto] = useState(false)
  const [contaParaMarcarPago, setContaParaMarcarPago] = useState<ContaPagar | null>(null)
  const [tipoSaidaModal, setTipoSaidaModal] = useState<TipoSaida>('pagamento')
  const [formaPagamentoModal, setFormaPagamentoModal] = useState<string>('pix')
  const [valorPagoModal, setValorPagoModal] = useState<string>('')
  const [numeroDocumentoModal, setNumeroDocumentoModal] = useState<string>('')
  const [dataPagamentoModal, setDataPagamentoModal] = useState<string>('')
  const [contaModalId, setContaModalId] = useState<string>('nenhuma')
  const [salvandoPagamento, setSalvandoPagamento] = useState(false)
  const [gerarReciboAoPagar, setGerarReciboAoPagar] = useState(false)
  const [confirmarDescartePagamentoAberto, setConfirmarDescartePagamentoAberto] = useState(false)

  // Recibo Modal
  const [reciboModalAberto, setReciboModalAberto] = useState(false)
  const [reciboSelecionado, setReciboSelecionado] = useState<Recibo | null>(null)

  // Baixa em Lote (F1)
  const [selecionadasIds, setSelecionadasIds] = useState<string[]>([])
  const [modalLoteAberto, setModalLoteAberto] = useState(false)
  const [modalExclusaoLoteAberto, setModalExclusaoLoteAberto] = useState(false)
  const [modalEdicaoLoteAberto, setModalEdicaoLoteAberto] = useState(false)
  const [excluindoLote, setExcluindoLote] = useState(false)
  const [editandoLote, setEditandoLote] = useState(false)
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([])
  const [dataPagamentoLote, setDataPagamentoLote] = useState(new Date().toISOString().slice(0, 10))
  const [formaPagamentoLote, setFormaPagamentoLote] = useState<string>('pix')
  const [tipoSaidaLote, setTipoSaidaLote] = useState<TipoSaida>('pagamento')
  const [observacaoLote, setObservacaoLote] = useState<string>('')
  const [salvandoLote, setSalvandoLote] = useState(false)
  const [confirmarDescarteLoteAberto, setConfirmarDescarteLoteAberto] = useState(false)

  // Formulário Principal
  const [descricao, setDescricao] = useState('')
  const [tipoPessoa, setTipoPessoa] = useState<'pj' | 'pf'>('pj')
  const [setor, setSetor] = useState<Setor>('contabil')
  const [curso, setCurso] = useState<CursoEspecifico>('Curso de Inglês')
  const [origem, setOrigem] = useState<string>('')
  const [fornecedorId, setFornecedorId] = useState<string>('nenhum')
  const [valor, setValor] = useState<string>('')
  const [dataVencimento, setDataVencimento] = useState<string>('')
  const [status, setStatus] = useState<StatusConta>('pendente')
  const [tipoSaida, setTipoSaida] = useState<TipoSaida>('pagamento')
  const [dataPagamento, setDataPagamento] = useState<string>('')
  const [contaId, setContaId] = useState<string>('nenhuma')

  // Forma de lançamento: à vista / parcelado / recorrente
  const [formaLancamento, setFormaLancamento] = useState<FormaLancamentoPagar>('avista')
  const [parcelasValorTotal, setParcelasValorTotal] = useState<string>('')
  const [parcelasQuantidade, setParcelasQuantidade] = useState<string>('')
  const [parcelasPrimeiroVencimento, setParcelasPrimeiroVencimento] = useState<string>('')
  const [parcelasPrimeiroDocumento, setParcelasPrimeiroDocumento] = useState<string>('')
  const [recorrenciaValor, setRecorrenciaValor] = useState<string>('')
  const [recorrenciaPeriodicidade, setRecorrenciaPeriodicidade] =
    useState<PeriodicidadeRecorrencia>('mensal')
  const [recorrenciaQuantidade, setRecorrenciaQuantidade] = useState<string>('')
  const [recorrenciaPrimeiroVencimento, setRecorrenciaPrimeiroVencimento] = useState<string>('')
  const [recorrenciaPrimeiroDocumento, setRecorrenciaPrimeiroDocumento] = useState<string>('')
  const [grupoAberto, setGrupoAberto] = useState<ContaPagar | null>(null)
  const [excluindoGrupo, setExcluindoGrupo] = useState(false)

  // Ao alterar o setor no modal, sincroniza subdivisão e curso dependentes (espelho de Contas a Receber)
  const handleSetorChange = (novoSetor: Setor) => {
    setSetor(novoSetor)
    const subdivisoes = obterSubdivisoesDoSetor(novoSetor)
    if (novoSetor === 'cursos_treinamentos') {
      setCurso('Curso de Inglês')
      setOrigem('Curso de Inglês')
    } else if (subdivisoes.length > 0) {
      setOrigem(subdivisoes[0])
    } else {
      setOrigem('')
    }
  }

  const handleCursoChange = (novoCurso: CursoEspecifico) => {
    setCurso(novoCurso)
    setOrigem(novoCurso)
  }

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
    origemLancamento: 'pagar',
    ativo: modalAberto && !itemEmEdicao, // Classificação automática ativa principalmente em novos lançamentos
    onAplicarSugestao: ({ setor: novoSetor, curso: novoCurso }) => {
      setSetor(novoSetor)
      const subdivisoes = obterSubdivisoesDoSetor(novoSetor)
      if (novoSetor === 'cursos_treinamentos') {
        const c = (novoCurso as CursoEspecifico) || 'Curso de Inglês'
        setCurso(c)
        setOrigem(c)
      } else if (subdivisoes.length > 0) {
        if (!subdivisoes.includes(origem)) {
          setOrigem(subdivisoes[0])
        }
      } else {
        setOrigem('')
      }
    },
  })

  // Verificação de alterações (isDirty) para Despesa (Criar / Editar)
  const isDespesaDirty = useMemo(() => {
    if (!modalAberto) return false
    const today = new Date().toISOString().slice(0, 10)
    if (!itemEmEdicao) {
      const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
      const subsContabil = obterSubdivisoesDoSetor('contabil')
      const defaultOrigem = subsContabil[0] || 'Honorários'
      const defaultContaId = obterIdContaPadraoSicredi(contasBancarias, 'nenhuma')

      return Boolean(
        descricao.trim() ||
        tipoPessoa !== 'pj' ||
        valor.trim() ||
        setor !== 'contabil' ||
        origem !== defaultOrigem ||
        curso !== 'Curso de Inglês' ||
        fornecedorId !== 'nenhum' ||
        contaId !== defaultContaId ||
        dataVencimento !== defaultData ||
        status !== 'pendente' ||
        tipoSaida !== 'pagamento' ||
        (dataPagamento && dataPagamento !== today) ||
        formaLancamento !== 'avista' ||
        parcelasValorTotal.trim() !== '' ||
        parcelasQuantidade.trim() !== '' ||
        parcelasPrimeiroVencimento !== '' ||
        parcelasPrimeiroDocumento.trim() !== '' ||
        recorrenciaValor.trim() !== '' ||
        recorrenciaQuantidade.trim() !== '' ||
        recorrenciaPrimeiroVencimento !== '' ||
        recorrenciaPrimeiroDocumento.trim() !== '',
      )
    }

    const dvOriginal = itemEmEdicao.data_vencimento ? itemEmEdicao.data_vencimento.slice(0, 10) : ''
    const dpOriginal = itemEmEdicao.data_pagamento
      ? itemEmEdicao.data_pagamento.slice(0, 10)
      : today
    const tpOriginal = itemEmEdicao.tipo_pessoa || 'pj'

    return (
      descricao.trim() !== (itemEmEdicao.descricao || '').trim() ||
      tipoPessoa !== tpOriginal ||
      valor.trim() !== String(itemEmEdicao.valor ?? '').trim() ||
      setor !== itemEmEdicao.setor ||
      origem !== (itemEmEdicao.origem || '') ||
      curso !== ((itemEmEdicao.curso as CursoEspecifico) || 'Curso de Inglês') ||
      fornecedorId !== (itemEmEdicao.fornecedor || 'nenhum') ||
      contaId !== (itemEmEdicao.conta || 'nenhuma') ||
      dataVencimento !== dvOriginal ||
      status !== (itemEmEdicao.status || 'pendente') ||
      (status === 'pago' && tipoSaida !== (itemEmEdicao.tipo_saida || 'pagamento')) ||
      (status === 'pago' && dataPagamento !== dpOriginal)
    )
  }, [
    modalAberto,
    itemEmEdicao,
    selectedMonth,
    obterSubdivisoesDoSetor,
    contasBancarias,
    descricao,
    tipoPessoa,
    valor,
    setor,
    origem,
    curso,
    fornecedorId,
    contaId,
    dataVencimento,
    status,
    tipoSaida,
    dataPagamento,
    formaLancamento,
    parcelasValorTotal,
    parcelasQuantidade,
    parcelasPrimeiroVencimento,
    parcelasPrimeiroDocumento,
    recorrenciaValor,
    recorrenciaQuantidade,
    recorrenciaPrimeiroVencimento,
    recorrenciaPrimeiroDocumento,
  ])

  // Verificação de alterações no modal rápido de pagamento
  const isPagamentoDirty = useMemo(() => {
    if (!modalMarcarPagoAberto || !contaParaMarcarPago) return false
    const valorNumGravado =
      contaParaMarcarPago.valor_pago !== undefined && contaParaMarcarPago.valor_pago !== null
        ? Number(contaParaMarcarPago.valor_pago)
        : 0
    const valorInicial =
      valorNumGravado > 0 ? String(valorNumGravado) : String(contaParaMarcarPago.valor ?? '')
    const tipoSaidaInicial = contaParaMarcarPago.tipo_saida || 'pagamento'
    const formaPagInicial = contaParaMarcarPago.forma_pagamento || 'pix'
    const docInicial = contaParaMarcarPago.numero_documento || ''
    const today = new Date().toISOString().slice(0, 10)
    const dataInicial = contaParaMarcarPago.data_pagamento
      ? contaParaMarcarPago.data_pagamento.slice(0, 10)
      : contaParaMarcarPago.data_vencimento
        ? contaParaMarcarPago.data_vencimento.slice(0, 10)
        : today
    const contaInicial =
      contaParaMarcarPago.conta || obterIdContaPadraoSicredi(contasBancarias, 'nenhuma')

    return (
      tipoSaidaModal !== tipoSaidaInicial ||
      formaPagamentoModal !== formaPagInicial ||
      valorPagoModal.trim() !== valorInicial.trim() ||
      numeroDocumentoModal.trim() !== docInicial.trim() ||
      dataPagamentoModal !== dataInicial ||
      contaModalId !== contaInicial ||
      gerarReciboAoPagar
    )
  }, [
    modalMarcarPagoAberto,
    contaParaMarcarPago,
    contasBancarias,
    tipoSaidaModal,
    formaPagamentoModal,
    valorPagoModal,
    numeroDocumentoModal,
    dataPagamentoModal,
    contaModalId,
    gerarReciboAoPagar,
  ])

  // Verificação de alterações no modal de baixa em lote de despesas
  const isLoteDirty = useMemo(() => {
    if (!modalLoteAberto) return false
    const hoje = new Date().toISOString().slice(0, 10)
    return Boolean(
      (dataPagamentoLote && dataPagamentoLote !== hoje) ||
      formaPagamentoLote !== 'pix' ||
      tipoSaidaLote !== 'pagamento' ||
      observacaoLote.trim(),
    )
  }, [modalLoteAberto, dataPagamentoLote, formaPagamentoLote, tipoSaidaLote, observacaoLote])

  const tentarFecharModalDespesa = () => {
    if (isDespesaDirty) {
      setConfirmarDescarteDespesaAberto(true)
    } else {
      setModalAberto(false)
    }
  }

  const tentarFecharModalPagamento = () => {
    if (isPagamentoDirty) {
      setConfirmarDescartePagamentoAberto(true)
    } else {
      setModalMarcarPagoAberto(false)
      setContaParaMarcarPago(null)
    }
  }

  const tentarFecharModalLote = () => {
    if (isLoteDirty) {
      setConfirmarDescarteLoteAberto(true)
    } else {
      setModalLoteAberto(false)
    }
  }

  const carregarDados = useCallback(async () => {
    try {
      const [recordsContas, recordsFornecedores, recordsBancos] = await Promise.all([
        contasPagarService.listar(),
        fornecedoresService.listar(),
        contasService.listar(),
      ])
      setContas(recordsContas)
      setFornecedores(recordsFornecedores)
      setContasBancarias(recordsBancos)
    } catch (err) {
      console.error('Erro ao listar contas a pagar ou fornecedores:', err)
      toast({
        title: 'Erro ao carregar',
        description: 'Não foi possível carregar as contas a pagar ou fornecedores.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  useRealtime<ContaPagar>('contas_pagar', () => {
    carregarDados()
  })

  useRealtime<Fornecedor>('fornecedores', () => {
    carregarDados()
  })

  // Abrir modal para novo item
  const handleNovo = () => {
    setItemEmEdicao(null)
    resetarSugestao()
    setDescricao('')
    setTipoPessoa('pj') // Pessoa Jurídica como padrão
    setSetor('contabil')
    setCurso('Curso de Inglês')
    const subsContabil = obterSubdivisoesDoSetor('contabil')
    setOrigem(subsContabil[0] || 'Honorários')
    setFornecedorId('nenhum')
    setContaId(obterIdContaPadraoSicredi(contasBancarias, 'nenhuma'))
    setValor('')
    // Data default no mês selecionado
    const today = new Date().toISOString().slice(0, 10)
    const defaultData = today.startsWith(selectedMonth) ? today : `${selectedMonth}-10`
    setDataVencimento(defaultData)
    setStatus('pendente')
    setTipoSaida('pagamento')
    setDataPagamento(today)
    // Reset da forma de lançamento e dos campos de grupo (parcelado/recorrente)
    setFormaLancamento('avista')
    setParcelasValorTotal('')
    setParcelasQuantidade('')
    setParcelasPrimeiroVencimento('')
    setParcelasPrimeiroDocumento('')
    setRecorrenciaValor('')
    setRecorrenciaPeriodicidade('mensal')
    setRecorrenciaQuantidade('')
    setRecorrenciaPrimeiroVencimento('')
    setRecorrenciaPrimeiroDocumento('')
    setModalAberto(true)
  }

  // Abrir modal para edição
  const handleEditar = (conta: ContaPagar) => {
    setItemEmEdicao(conta)
    resetarSugestao()
    setDescricao(conta.descricao)
    setTipoPessoa(conta.tipo_pessoa || 'pj')
    const setorDerivado = derivarSetorContas({
      setor: conta.setor,
      origem: conta.origem,
      curso: conta.curso as string,
      descricao: conta.descricao,
    })
    setSetor(setorDerivado)
    const contaCurso = (conta.curso as CursoEspecifico) || 'Curso de Inglês'
    setCurso(contaCurso)
    const subsSetorEdicao = obterSubdivisoesDoSetor(setorDerivado)
    setOrigem(conta.origem || subsSetorEdicao[0] || '')
    setFornecedorId(conta.fornecedor || 'nenhum')
    setContaId(conta.conta || 'nenhuma')
    setValor(String(conta.valor))
    const d = conta.data_vencimento ? conta.data_vencimento.slice(0, 10) : ''
    setDataVencimento(d)
    const currentStatus = conta.status || 'pendente'
    setStatus(currentStatus)
    setTipoSaida(conta.tipo_saida || 'pagamento')
    const dp = conta.data_pagamento
      ? conta.data_pagamento.slice(0, 10)
      : new Date().toISOString().slice(0, 10)
    setDataPagamento(dp)
    setModalAberto(true)
  }

  // Salvar formulário (criar ou atualizar)
  const handleSalvar = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!descricao.trim()) {
      toast({
        title: 'Campos incompletos',
        description: 'Preencha a descrição da despesa.',
        variant: 'destructive',
      })
      return
    }

    const emGrupoNovo = !itemEmEdicao && formaLancamento !== 'avista'
    const valorNum = parseFloat(valor.replace(',', '.'))
    const qtdParcelas = parseInt(parcelasQuantidade, 10)
    const valorTotalParcelado = parseFloat(parcelasValorTotal.replace(',', '.'))
    const qtdOcorrencias = parseInt(recorrenciaQuantidade, 10)
    const valorOcorrenciaNum = parseFloat(recorrenciaValor.replace(',', '.'))

    // Validações específicas do lançamento PARCELADO
    if (!itemEmEdicao && formaLancamento === 'parcelado') {
      if (isNaN(valorTotalParcelado) || valorTotalParcelado <= 0) {
        toast({
          title: 'Valor total inválido',
          description: 'Informe o valor total do parcelamento, maior que zero.',
          variant: 'destructive',
        })
        return
      }
      if (!Number.isInteger(qtdParcelas) || qtdParcelas < 2 || qtdParcelas > 360) {
        toast({
          title: 'Quantidade de parcelas inválida',
          description: 'O parcelado exige no mínimo 2 parcelas (até 360).',
          variant: 'destructive',
        })
        return
      }
      if (!parcelasPrimeiroVencimento) {
        toast({
          title: 'Vencimento obrigatório',
          description: 'Informe o vencimento da 1ª parcela.',
          variant: 'destructive',
        })
        return
      }
    }

    // Validações específicas do lançamento RECORRENTE
    if (!itemEmEdicao && formaLancamento === 'recorrente') {
      if (isNaN(valorOcorrenciaNum) || valorOcorrenciaNum <= 0) {
        toast({
          title: 'Valor inválido',
          description: 'Informe o valor de cada ocorrência, maior que zero.',
          variant: 'destructive',
        })
        return
      }
      if (!Number.isInteger(qtdOcorrencias) || qtdOcorrencias < 1 || qtdOcorrencias > 360) {
        toast({
          title: 'Quantidade de ocorrências inválida',
          description: 'Informe um número de ocorrências entre 1 e 360.',
          variant: 'destructive',
        })
        return
      }
      if (!recorrenciaPrimeiroVencimento) {
        toast({
          title: 'Vencimento obrigatório',
          description: 'Informe o vencimento da 1ª ocorrência.',
          variant: 'destructive',
        })
        return
      }
    }

    // À vista (ou edição): validações originais de valor/vencimento/pagamento
    if (!emGrupoNovo) {
      if (!valor || !dataVencimento) {
        toast({
          title: 'Campos incompletos',
          description: 'Preencha valor e data de vencimento.',
          variant: 'destructive',
        })
        return
      }

      if (isNaN(valorNum) || valorNum <= 0) {
        toast({
          title: 'Valor inválido',
          description: 'Informe um valor numérico maior que zero.',
          variant: 'destructive',
        })
        return
      }

      if (status === 'pago' && !dataPagamento) {
        toast({
          title: 'Data de pagamento obrigatória',
          description: 'Ao marcar a conta como paga, informe a data em que foi pago.',
          variant: 'destructive',
        })
        return
      }
    }

    const subsSalvar = obterSubdivisoesDoSetor(setor)
    const origemCalculada = setor === 'cursos_treinamentos' ? curso : origem || subsSalvar[0] || ''

    setSalvando(true)
    try {
      const payloadBase = {
        descricao: descricao.trim(),
        setor,
        origem: origemCalculada,
        curso: setor === 'cursos_treinamentos' ? curso : null,
        tipo_pessoa: tipoPessoa,
        fornecedor: fornecedorId !== 'nenhum' ? fornecedorId : null,
        conta: contaId !== 'nenhuma' ? contaId : null,
        status: emGrupoNovo ? ('pendente' as StatusConta) : status,
        tipo_saida: !emGrupoNovo && status === 'pago' ? tipoSaida : null,
        data_pagamento:
          !emGrupoNovo && status === 'pago' && dataPagamento
            ? `${dataPagamento} 12:00:00.000Z`
            : null,
      }

      if (itemEmEdicao) {
        await contasPagarService.atualizar(itemEmEdicao.id, {
          ...payloadBase,
          valor: valorNum,
          data_vencimento: `${dataVencimento} 12:00:00.000Z`,
        })
        toast({
          title: 'Conta atualizada!',
          description: 'A conta a pagar foi editada com sucesso.',
        })
      } else if (formaLancamento === 'parcelado') {
        const parcelas = gerarParcelas({
          valorTotal: valorTotalParcelado,
          quantidade: qtdParcelas,
          primeiroVencimento: parcelasPrimeiroVencimento,
          primeiroNumeroDocumento: parcelasPrimeiroDocumento,
        })
        if (parcelas.length === 0) {
          throw new Error('Não foi possível gerar as parcelas. Verifique os valores informados.')
        }
        await contasPagarService.criarEmLote(
          parcelas.map((p) => ({
            ...payloadBase,
            valor: p.valor,
            data_vencimento: `${p.data_vencimento} 12:00:00.000Z`,
            numero_documento: p.numero_documento || null,
            parcelamento_id: p.parcelamento_id,
            parcela_numero: p.parcela_numero,
            parcela_total: p.parcela_total,
            valor_total_parcelamento: p.valor_total_parcelamento,
            recorrencia_periodicidade: null,
          })),
        )
        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )
        toast({
          title: `${parcelas.length} parcelas cadastradas!`,
          description: `Parcelamento de ${formatarMoeda(valorTotalParcelado)} em ${parcelas.length}x criado com sucesso.`,
        })
      } else if (formaLancamento === 'recorrente') {
        const ocorrencias = gerarOcorrenciasRecorrentes({
          valorOcorrencia: valorOcorrenciaNum,
          quantidade: qtdOcorrencias,
          primeiroVencimento: recorrenciaPrimeiroVencimento,
          periodicidade: recorrenciaPeriodicidade,
          primeiroNumeroDocumento: recorrenciaPrimeiroDocumento,
        })
        if (ocorrencias.length === 0) {
          throw new Error('Não foi possível gerar as ocorrências. Verifique os valores informados.')
        }
        await contasPagarService.criarEmLote(
          ocorrencias.map((p) => ({
            ...payloadBase,
            valor: p.valor,
            data_vencimento: `${p.data_vencimento} 12:00:00.000Z`,
            numero_documento: p.numero_documento || null,
            parcelamento_id: p.parcelamento_id,
            parcela_numero: p.parcela_numero,
            parcela_total: p.parcela_total,
            valor_total_parcelamento: p.valor_total_parcelamento,
            recorrencia_periodicidade: p.recorrencia_periodicidade,
          })),
        )
        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )
        toast({
          title: `${ocorrencias.length} ocorrências cadastradas!`,
          description: `Recorrência ${ROTULO_RECORRENCIA.get(recorrenciaPeriodicidade)?.toLowerCase() ?? recorrenciaPeriodicidade} de ${formatarMoeda(valorOcorrenciaNum)} criada com sucesso.`,
        })
      } else {
        await contasPagarService.criar({
          ...payloadBase,
          valor: valorNum,
          data_vencimento: `${dataVencimento} 12:00:00.000Z`,
        })
        // Aprender com a escolha do usuário se houve correção do sugerido
        await aprenderComSalvamento(
          descricao,
          setor,
          setor === 'cursos_treinamentos' ? curso : null,
        )
        toast({
          title: 'Conta cadastrada com sucesso!',
          description: 'A nova despesa já foi adicionada ao sistema.',
        })
      }

      setModalAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar',
        description: error?.message || 'Houve uma falha ao salvar a conta.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  // Ação Rápida: Abrir modal Marcar como Pago
  const handleAbrirMarcarComoPago = (conta: ContaPagar) => {
    setContaParaMarcarPago(conta)
    setTipoSaidaModal(conta.tipo_saida || 'pagamento')
    setFormaPagamentoModal(conta.forma_pagamento || 'pix')
    // Pré-preenchimento: usar o valor gravado somente se for > 0; caso contrário, conta.valor
    const valorNumGravado =
      conta.valor_pago !== undefined && conta.valor_pago !== null ? Number(conta.valor_pago) : 0
    const valorInicial = valorNumGravado > 0 ? String(valorNumGravado) : String(conta.valor ?? '')
    setValorPagoModal(valorInicial)
    setNumeroDocumentoModal(conta.numero_documento || '')
    const today = new Date().toISOString().slice(0, 10)
    const dataInicial = conta.data_pagamento
      ? conta.data_pagamento.slice(0, 10)
      : conta.data_vencimento
        ? conta.data_vencimento.slice(0, 10)
        : today
    setDataPagamentoModal(dataInicial)
    setContaModalId(conta.conta || obterIdContaPadraoSicredi(contasBancarias, 'nenhuma'))
    setModalMarcarPagoAberto(true)
  }

  // Abrir ou visualizar recibo de pagamento
  const handleVerReciboConta = async (conta: ContaPagar) => {
    try {
      let rec = await recibosService.buscarPorReferencia(conta.id)
      if (!rec) {
        const fornecedorNome = conta.expand?.fornecedor?.nome || 'Fornecedor'
        const fornecedorDoc = conta.expand?.fornecedor?.cpf_cnpj || ''
        const numPago =
          conta.valor_pago !== undefined && conta.valor_pago !== null ? Number(conta.valor_pago) : 0
        const valorRecibo = numPago > 0 ? numPago : Number(conta.valor || 0)
        rec = await recibosService.criar({
          tipo: 'Vinculado',
          origem: 'Contas a Pagar',
          natureza: 'Saída',
          referencia_id: conta.id,
          nome_pessoa: fornecedorNome,
          documento: fornecedorDoc,
          valor: valorRecibo,
          data: conta.data_pagamento || conta.data_vencimento || new Date().toISOString(),
          descricao: `Pagamento referente a: ${conta.descricao}`,
          forma_pagamento: 'Transferência / PIX',
          observacao: `Recibo de quitação emitido (tipo: ${conta.tipo_saida || 'pagamento'}).`,
        })
      }
      setReciboSelecionado(rec)
      setReciboModalAberto(true)
    } catch (err) {
      console.error('Erro ao abrir recibo de pagamento:', err)
      toast({
        title: 'Erro ao abrir recibo',
        description: 'Não foi possível carregar o recibo deste pagamento.',
        variant: 'destructive',
      })
    }
  }

  // Confirmar Marcar como Pago
  const handleConfirmarMarcarPago = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!contaParaMarcarPago) return

    if (!dataPagamentoModal) {
      toast({
        title: 'Data obrigatória',
        description: 'Informe a data em que o pagamento foi realizado.',
        variant: 'destructive',
      })
      return
    }

    const parsedPago =
      valorPagoModal.trim() !== '' ? parseFloat(valorPagoModal.replace(',', '.')) : NaN
    // Se vier vazio/NaN/<= 0, gravar o valor nominal (fallback; nunca 0)
    const valorPagoNum =
      !isNaN(parsedPago) && parsedPago > 0
        ? parsedPago
        : contaParaMarcarPago.valor > 0
          ? contaParaMarcarPago.valor
          : 0.01

    if (isNaN(valorPagoNum) || valorPagoNum <= 0) {
      toast({
        title: 'Valor pago inválido',
        description: 'Informe um valor numérico válido maior que zero.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoPagamento(true)
    try {
      const dataPagamentoIso = `${dataPagamentoModal} 12:00:00.000Z`
      // Boleto: número digitado ou já existente; NUNCA conta bancária
      const numeroDocLimpo =
        formaPagamentoModal === 'boleto'
          ? numeroDocumentoModal.trim() || contaParaMarcarPago.numero_documento || ''
          : ''

      const setorSeguro = derivarSetorContas({
        setor: contaParaMarcarPago.setor,
        origem: contaParaMarcarPago.origem,
        curso: contaParaMarcarPago.curso as string,
        descricao: contaParaMarcarPago.descricao,
      })

      await contasPagarService.atualizar(contaParaMarcarPago.id, {
        status: 'pago',
        tipo_saida: tipoSaidaModal,
        forma_pagamento: formaPagamentoModal,
        valor_pago: valorPagoNum,
        numero_documento: numeroDocLimpo || null,
        conta: contaModalId !== 'nenhuma' ? contaModalId : null,
        data_pagamento: dataPagamentoIso,
        setor: setorSeguro,
      })

      // Gerar recibo de pagamento se solicitado
      let reciboGerado: Recibo | null = null
      if (gerarReciboAoPagar) {
        try {
          const existente = await recibosService.buscarPorReferencia(contaParaMarcarPago.id)
          if (!existente) {
            const fornecedorNome = contaParaMarcarPago.expand?.fornecedor?.nome || 'Fornecedor'
            const fornecedorDoc = contaParaMarcarPago.expand?.fornecedor?.cpf_cnpj || ''
            const formaFormatada = formaPagamentoModal.toUpperCase()
            reciboGerado = await recibosService.criar({
              tipo: 'Vinculado',
              origem: 'Contas a Pagar',
              natureza: 'Saída',
              referencia_id: contaParaMarcarPago.id,
              nome_pessoa: fornecedorNome,
              documento: fornecedorDoc,
              valor: valorPagoNum,
              data: dataPagamentoIso,
              descricao: `Pagamento referente a: ${contaParaMarcarPago.descricao}${numeroDocLimpo ? ` (Doc/Boleto: ${numeroDocLimpo})` : ''}`,
              forma_pagamento: formaFormatada,
              observacao: `Quitação de obrigação financeira (tipo: ${tipoSaidaModal}${numeroDocLimpo ? ` | Doc: ${numeroDocLimpo}` : ''}).`,
            })
          } else {
            reciboGerado = existente
          }
        } catch (recErr) {
          console.warn('Erro ao gerar recibo de pagamento:', recErr)
        }
      }

      toast({
        title: 'Conta liquidada com sucesso!',
        description: `Registrado como ${
          tipoSaidaModal === 'pagamento'
            ? 'Pagamento'
            : tipoSaidaModal === 'adiantamento'
              ? 'Adiantamento'
              : 'Vale'
        } em ${formatarData(dataPagamentoModal)} no valor de ${formatarMoeda(valorPagoNum)}.${reciboGerado ? ` Recibo Nº ${reciboGerado.numero} emitido.` : ''}`,
      })

      setModalMarcarPagoAberto(false)
      setContaParaMarcarPago(null)
      await carregarDados()

      if (reciboGerado) {
        setReciboSelecionado(reciboGerado)
        setReciboModalAberto(true)
      }
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao liquidar conta',
        description: error?.message || 'Não foi possível marcar a conta como paga.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPagamento(false)
    }
  }

  // Ação Rápida: Reabrir conta (voltar para pendente)
  const handleReabrirConta = async (conta: ContaPagar) => {
    try {
      await contasPagarService.atualizar(conta.id, {
        status: 'pendente',
        tipo_saida: null,
        data_pagamento: null,
      })
      toast({
        title: 'Conta reaberta!',
        description: 'A obrigação financeira voltou para a situação pendente.',
      })
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao reabrir conta',
        description: error?.message || 'Falha ao reabrir conta.',
        variant: 'destructive',
      })
    }
  }

  // Excluir conta
  const handleConfirmarExclusao = async () => {
    if (!itemParaExcluir) return
    try {
      await contasPagarService.excluir(itemParaExcluir.id)
      toast({
        title: 'Conta excluída!',
        description: 'A conta foi removida do sistema.',
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir',
        description: error?.message || 'Não foi possível excluir o registro.',
        variant: 'destructive',
      })
    }
  }

  // Excluir o grupo inteiro de parcelas/ocorrências (parcelamento/recorrência)
  const handleConfirmarExclusaoGrupo = async () => {
    if (!itemParaExcluir?.parcelamento_id) return
    setExcluindoGrupo(true)
    try {
      const excluidas = await contasPagarService.excluirGrupo(itemParaExcluir.parcelamento_id)
      toast({
        title: 'Grupo excluído!',
        description: `${excluidas} lançamentos do grupo foram removidos do sistema.`,
      })
      setItemParaExcluir(null)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao excluir grupo',
        description: error?.message || 'Não foi possível excluir o grupo de lançamentos.',
        variant: 'destructive',
      })
    } finally {
      setExcluindoGrupo(false)
    }
  }

  // Filtragem de contas - excluir lançamentos gerados pelo módulo de vales
  const contasFiltradas = useMemo(() => {
    return contas.filter((c) => {
      // Excluir lançamentos originados de vales e adiantamentos (módulo dedicado)
      if (
        c.origem_vale ||
        c.tipo_lancamento === 'vale_adiantamento' ||
        c.tipo_saida === 'vale' ||
        c.tipo_saida === 'adiantamento'
      ) {
        return false
      }

      const vencimentoIso = (c.data_vencimento || '').slice(0, 10)

      if (modoPeriodo === 'mes') {
        // Filtro mês
        if (apenasMesSelecionado && vencimentoIso && !vencimentoIso.startsWith(selectedMonth)) {
          return false
        }
      } else {
        // Modo Intervalo de datas: data de início e data de fim
        if (dataInicioPeriodo && vencimentoIso && vencimentoIso < dataInicioPeriodo) {
          return false
        }
        if (dataFimPeriodo && vencimentoIso && vencimentoIso > dataFimPeriodo) {
          return false
        }
      }
      // Filtro tipo_pessoa (PJ / PF)
      if (filtroTipoPessoa !== 'todos') {
        const tipoConta = c.tipo_pessoa || 'pj'
        if (tipoConta !== filtroTipoPessoa) return false
      }
      // Filtro status (derivado com base em vencimento)
      if (filtroStatus !== 'todos') {
        const statusDerivado = obterStatusConta({
          status: c.status,
          dataVencimento: c.data_vencimento,
          tipo: 'pagar',
        })
        if (statusDerivado.situacao !== filtroStatus) return false
      }
      // Filtro setor
      if (filtroSetor !== 'todos' && c.setor !== filtroSetor) {
        return false
      }
      // Filtro fornecedor
      if (filtroFornecedor !== 'todos') {
        if (filtroFornecedor === 'sem_fornecedor') {
          if (c.fornecedor) return false
        } else if (c.fornecedor !== filtroFornecedor) {
          return false
        }
      }
      // Filtro busca textual
      if (busca.trim()) {
        const termo = busca.toLowerCase()
        const matchDesc = c.descricao.toLowerCase().includes(termo)
        const matchSetor = (setores[c.setor]?.nome || SETORES[c.setor]?.nome || '')
          .toLowerCase()
          .includes(termo)
        const fornecedorNome = c.expand?.fornecedor?.nome || ''
        const matchForn = fornecedorNome.toLowerCase().includes(termo)
        const matchTipoSaida = (c.tipo_saida || '').toLowerCase().includes(termo)
        if (!matchDesc && !matchSetor && !matchForn && !matchTipoSaida) return false
      }
      return true
    })
  }, [
    contas,
    modoPeriodo,
    apenasMesSelecionado,
    selectedMonth,
    dataInicioPeriodo,
    dataFimPeriodo,
    filtroStatus,
    filtroTipoPessoa,
    filtroSetor,
    filtroFornecedor,
    busca,
  ])

  // Total do recorte filtrado
  const totalFiltrado = useMemo(() => {
    return contasFiltradas.reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  const totalPago = useMemo(() => {
    return contasFiltradas
      .filter((c) => c.status === 'pago')
      .reduce((acc, c) => {
        const numPago =
          c.valor_pago !== undefined && c.valor_pago !== null ? Number(c.valor_pago) : 0
        const valPago = numPago > 0 ? numPago : Number(c.valor || 0)
        return acc + valPago
      }, 0)
  }, [contasFiltradas])

  const totalVencido = useMemo(() => {
    return contasFiltradas
      .filter((c) => {
        const st = obterStatusConta({
          status: c.status,
          dataVencimento: c.data_vencimento,
          tipo: 'pagar',
        })
        return st.situacao === 'vencido'
      })
      .reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  const totalAVencer = useMemo(() => {
    return contasFiltradas
      .filter((c) => {
        const st = obterStatusConta({
          status: c.status,
          dataVencimento: c.data_vencimento,
          tipo: 'pagar',
        })
        return st.situacao === 'a_vencer'
      })
      .reduce((acc, c) => acc + Number(c.valor || 0), 0)
  }, [contasFiltradas])

  // Baixa em Lote - Ações e Helpers (F1)
  const isContaElegivelPagar = useCallback((c: ContaPagar) => {
    const st = c.status || 'pendente'
    return (st as string) === 'pendente' || (st as string) === 'atrasada'
  }, [])

  const contasElegiveisPagarVisiveis = useMemo(() => {
    return contasFiltradas.filter(isContaElegivelPagar)
  }, [contasFiltradas, isContaElegivelPagar])

  const todasElegiveisSelecionadas = useMemo(() => {
    if (contasElegiveisPagarVisiveis.length === 0) return false
    return contasElegiveisPagarVisiveis.every((c) => selecionadasIds.includes(c.id))
  }, [contasElegiveisPagarVisiveis, selecionadasIds])

  const algumaElegivelSelecionada = useMemo(() => {
    return (
      contasElegiveisPagarVisiveis.some((c) => selecionadasIds.includes(c.id)) &&
      !todasElegiveisSelecionadas
    )
  }, [contasElegiveisPagarVisiveis, selecionadasIds, todasElegiveisSelecionadas])

  const toggleSelecionarTodas = () => {
    if (todasElegiveisSelecionadas) {
      const idsVisiveis = new Set(contasElegiveisPagarVisiveis.map((c) => c.id))
      setSelecionadasIds((prev) => prev.filter((id) => !idsVisiveis.has(id)))
    } else {
      const idsParaAdicionar = contasElegiveisPagarVisiveis.map((c) => c.id)
      setSelecionadasIds((prev) => Array.from(new Set([...prev, ...idsParaAdicionar])))
    }
  }

  const toggleSelecionarConta = (id: string) => {
    setSelecionadasIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const contasSelecionadasPagar = useMemo(() => {
    const mapa = new Map(contas.map((c) => [c.id, c]))
    return selecionadasIds.map((id) => mapa.get(id)).filter((c): c is ContaPagar => !!c)
  }, [contas, selecionadasIds])

  const totalValorSelecionadas = useMemo(() => {
    return contasSelecionadasPagar.reduce((acc, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return acc + (saldo > 0 ? saldo : 0)
    }, 0)
  }, [contasSelecionadasPagar])

  const handleAbrirModalLote = () => {
    if (selecionadasIds.length === 0) return
    setDataPagamentoLote(new Date().toISOString().slice(0, 10))
    setFormaPagamentoLote('pix')
    setTipoSaidaLote('pagamento')
    setObservacaoLote('')
    setModalLoteAberto(true)
  }

  // AÇÃO LOTE 1: Excluir selecionadas
  const handleAbrirExclusaoLote = () => {
    if (selecionadasIds.length === 0) return
    setModalExclusaoLoteAberto(true)
  }

  const handleConfirmarExclusaoLote = async () => {
    if (contasSelecionadasPagar.length === 0) return
    setExcluindoLote(true)
    try {
      const idsParaExcluir = [...selecionadasIds]
      await Promise.all(idsParaExcluir.map((id) => contasPagarService.excluir(id)))

      // Remoção otimista
      const idsSet = new Set(idsParaExcluir)
      setContas((prev) => prev.filter((c) => !idsSet.has(c.id)))
      setSelecionadasIds([])
      setModalExclusaoLoteAberto(false)

      toast({
        title: 'Contas a pagar excluídas com sucesso!',
        description: `${idsParaExcluir.length} ${
          idsParaExcluir.length === 1
            ? 'conta a pagar foi removida'
            : 'contas a pagar foram removidas'
        } do sistema.`,
      })

      await carregarDados()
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
    if (contasSelecionadasPagar.length === 0) return
    setEditandoLote(true)
    try {
      const updatesPromises = contasSelecionadasPagar.map((c) => {
        const payload: Record<string, any> = {}

        const setorBase = dados.setor !== undefined ? dados.setor : c.setor
        const origemBase = dados.origem !== undefined ? dados.origem : c.origem
        const cursoBase = dados.curso !== undefined ? dados.curso : (c.curso as string)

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
          payload.fornecedor = dados.pessoaId
        }

        if (dados.contaId !== undefined) {
          payload.conta = dados.contaId
        }

        if (dados.valor !== undefined) {
          const isParcial =
            c.saldo_restante !== undefined &&
            c.saldo_restante !== null &&
            Number(c.saldo_restante) < Number(c.valor || 0) &&
            Number(c.saldo_restante) > 0

          if (isParcial) {
            payload.saldo_restante = dados.valor
          } else {
            payload.valor = dados.valor
            if (c.saldo_restante !== undefined && c.saldo_restante !== null) {
              payload.saldo_restante = dados.valor
            }
          }
        }

        return contasPagarService.atualizar(c.id, payload)
      })

      await Promise.all(updatesPromises)

      // Atualização otimista
      const idsSet = new Set(selecionadasIds)
      setContas((prev) =>
        prev.map((c) => {
          if (!idsSet.has(c.id)) return c
          const novoObj = { ...c }

          const setorBase = dados.setor !== undefined ? dados.setor : c.setor
          const origemBase = dados.origem !== undefined ? dados.origem : c.origem
          const cursoBase = dados.curso !== undefined ? dados.curso : (c.curso as string)
          const setorFinal = derivarSetorContas({
            setor: setorBase,
            origem: origemBase,
            curso: cursoBase,
            descricao: dados.descricao ?? c.descricao,
          })

          novoObj.setor = setorFinal as Setor
          if (dados.setor !== undefined) {
            novoObj.origem = dados.origem || ''
            novoObj.curso =
              dados.setor === 'cursos_treinamentos'
                ? dados.curso || dados.origem || undefined
                : undefined
          }

          if (dados.descricao !== undefined) novoObj.descricao = dados.descricao
          if (dados.dataVencimento !== undefined)
            novoObj.data_vencimento = `${dados.dataVencimento} 12:00:00.000Z`
          if (dados.pessoaId !== undefined) {
            novoObj.fornecedor = dados.pessoaId || undefined
            if (dados.pessoaId) {
              const f = fornecedores.find((forn) => forn.id === dados.pessoaId)
              novoObj.expand = { ...novoObj.expand, fornecedor: f }
            } else {
              novoObj.expand = { ...novoObj.expand, fornecedor: undefined }
            }
          }
          if (dados.contaId !== undefined) {
            novoObj.conta = dados.contaId || undefined
          }
          if (dados.valor !== undefined) {
            const isParcial =
              c.saldo_restante !== undefined &&
              c.saldo_restante !== null &&
              Number(c.saldo_restante) < Number(c.valor || 0) &&
              Number(c.saldo_restante) > 0

            if (isParcial) {
              novoObj.saldo_restante = dados.valor
            } else {
              novoObj.valor = dados.valor
              if (novoObj.saldo_restante !== undefined && novoObj.saldo_restante !== null) {
                novoObj.saldo_restante = dados.valor
              }
            }
          }
          return novoObj
        }),
      )

      toast({
        title: 'Alteração em lote concluída!',
        description: `${contasSelecionadasPagar.length} ${
          contasSelecionadasPagar.length === 1 ? 'conta alterada' : 'contas alteradas'
        } com sucesso.`,
      })

      setSelecionadasIds([])
      setModalEdicaoLoteAberto(false)
      await carregarDados()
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
    if (contasSelecionadasPagar.length === 0) return
    setSalvandoLote(true)
    try {
      const dataFinalIso = `${dataPagamentoLote || new Date().toISOString().slice(0, 10)} 12:00:00.000Z`
      const prefixoForma =
        formaPagamentoLote === 'pix'
          ? 'PIX'
          : formaPagamentoLote === 'cartao'
            ? 'Cartão'
            : formaPagamentoLote === 'dinheiro'
              ? 'Dinheiro'
              : formaPagamentoLote === 'boleto'
                ? 'Boleto'
                : formaPagamentoLote.toUpperCase()

      const updatesPromises = contasSelecionadasPagar.map((c) => {
        // Se houver saldo parcial anterior, liquida o saldo restante
        const saldoEfetivo =
          c.saldo_restante !== undefined &&
          c.saldo_restante !== null &&
          Number(c.saldo_restante) > 0
            ? Number(c.saldo_restante)
            : Number(c.valor || 0)
        const valorPagoCalculado =
          c.total_pago !== undefined && c.total_pago !== null && Number(c.total_pago) > 0
            ? Number(c.total_pago) + saldoEfetivo
            : saldoEfetivo

        const docFinal = c.numero_documento
          ? `${c.numero_documento}${observacaoLote ? ` (${observacaoLote.trim()})` : ''}`
          : `${prefixoForma}${observacaoLote ? ` — ${observacaoLote.trim()}` : ''}`

        const setorSeguroLote = derivarSetorContas({
          setor: c.setor,
          origem: c.origem,
          curso: c.curso as string,
          descricao: c.descricao,
        })

        return contasPagarService.atualizar(c.id, {
          status: 'pago',
          data_pagamento: dataFinalIso,
          valor_pago: valorPagoCalculado,
          numero_documento: docFinal,
          tipo_saida: tipoSaidaLote,
          forma_pagamento: formaPagamentoLote,
          setor: setorSeguroLote,
        })
      })

      await Promise.all(updatesPromises)

      // Atualização otimista no estado local
      const idsSet = new Set(selecionadasIds)
      setContas((prev) =>
        prev.map((c) => {
          if (!idsSet.has(c.id)) return c
          const saldoEfetivo =
            c.saldo_restante !== undefined &&
            c.saldo_restante !== null &&
            Number(c.saldo_restante) > 0
              ? Number(c.saldo_restante)
              : Number(c.valor || 0)
          const valorPagoCalculado =
            c.total_pago !== undefined && c.total_pago !== null && Number(c.total_pago) > 0
              ? Number(c.total_pago) + saldoEfetivo
              : saldoEfetivo
          return {
            ...c,
            status: 'pago',
            data_pagamento: dataFinalIso,
            valor_pago: valorPagoCalculado,
            saldo_restante: 0,
            total_pago: valorPagoCalculado,
            tipo_saida: tipoSaidaLote,
            forma_pagamento: formaPagamentoLote,
          }
        }),
      )

      toast({
        title: 'Baixa em lote concluída!',
        description: `${contasSelecionadasPagar.length} contas baixadas com sucesso — Total: ${formatarMoeda(totalValorSelecionadas)}`,
      })

      setSelecionadasIds([])
      setModalLoteAberto(false)
      await carregarDados()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro na baixa em lote',
        description: error?.message || 'Falha ao baixar algumas contas a pagar em lote.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoLote(false)
    }
  }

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
        return <Building2 className="h-3.5 w-3.5 mr-1" />
    }
  }

  const renderBadgeTipoSaida = (tipo?: TipoSaida) => {
    if (!tipo) return null
    if (tipo === 'pagamento') {
      return (
        <Badge
          variant="outline"
          className="text-[10px] bg-slate-100 text-slate-700 border-slate-200"
        >
          Pagamento
        </Badge>
      )
    }
    if (tipo === 'adiantamento') {
      return (
        <Badge
          variant="outline"
          className="text-[10px] bg-amber-50 text-amber-700 border-amber-200 font-semibold"
        >
          Adiantamento
        </Badge>
      )
    }
    if (tipo === 'vale') {
      return (
        <Badge
          variant="outline"
          className="text-[10px] bg-purple-50 text-purple-700 border-purple-200 font-semibold"
        >
          Vale
        </Badge>
      )
    }
    return null
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 text-sky-400 animate-spin mb-3" />
        <p className="text-sm text-slate-400">Carregando contas a pagar...</p>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-fade-in pb-12">
      {/* Top Header com Ação */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-5 rounded-xl border border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
              <ArrowDownCircle className="h-5 w-5" />
            </div>
            <h2 className="text-xl font-bold text-slate-800">Contas a Pagar</h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Gestão detalhada de despesas operacionais, vinculação a fornecedores e controle de
            pagamentos
          </p>
        </div>
        <Button
          onClick={handleNovo}
          className="bg-sky-500 hover:bg-sky-600 text-slate-950 font-semibold text-xs sm:text-sm h-10 px-4 shadow-sm"
        >
          <Plus className="h-4 w-4 mr-2 text-slate-950" />
          Nova Conta
        </Button>
      </div>

      {/* Mini Cards de Resumo Rápido */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-slate-400 uppercase">
              Total Selecionado
            </span>
            <p className="text-xl font-bold text-slate-900 mt-1">{formatarMoeda(totalFiltrado)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {contasFiltradas.length} obrigações listadas
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-emerald-600 uppercase">
              Total Liquidado (Pago)
            </span>
            <p className="text-xl font-bold text-emerald-600 mt-1">{formatarMoeda(totalPago)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {contasFiltradas.filter((c) => c.status === 'pago').length} comprovantes quitados
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-rose-600 uppercase">
              Vencidas em Atraso
            </span>
            <p className="text-xl font-bold text-rose-600 mt-1">{formatarMoeda(totalVencido)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {
                contasFiltradas.filter((c) => {
                  const st = obterStatusConta({
                    status: c.status,
                    dataVencimento: c.data_vencimento,
                    tipo: 'pagar',
                  })
                  return st.situacao === 'vencido'
                }).length
              }{' '}
              contas vencidas
            </p>
          </CardContent>
        </Card>
        <Card className="border-[#E5E9F0] bg-white shadow-xs">
          <CardContent className="p-4">
            <span className="text-[11px] font-semibold text-amber-600 uppercase">A Vencer</span>
            <p className="text-xl font-bold text-amber-600 mt-1">{formatarMoeda(totalAVencer)}</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {
                contasFiltradas.filter((c) => {
                  const st = obterStatusConta({
                    status: c.status,
                    dataVencimento: c.data_vencimento,
                    tipo: 'pagar',
                  })
                  return st.situacao === 'a_vencer'
                }).length
              }{' '}
              programadas
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Barra de Filtros e Busca */}
      <Card className="border-[#E5E9F0] bg-white shadow-xs">
        <CardContent className="p-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
              {/* Input Busca */}
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <Input
                  placeholder="Buscar por descrição, setor, fornecedor ou tipo de saída..."
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  className="pl-9 text-xs bg-slate-50/50 border-[#E5E9F0] h-9"
                />
              </div>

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

            {/* Filtros em linha */}
            <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
              <Select value={filtroStatus} onValueChange={setFiltroStatus}>
                <SelectTrigger className="w-[140px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Situação" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todas Situações
                  </SelectItem>
                  <SelectItem value="a_vencer" className="text-xs">
                    A vencer
                  </SelectItem>
                  <SelectItem value="vencido" className="text-xs">
                    Vencido
                  </SelectItem>
                  <SelectItem value="pago" className="text-xs">
                    Pago
                  </SelectItem>
                </SelectContent>
              </Select>

              {/* Filtro Tipo PJ / PF */}
              <Select value={filtroTipoPessoa} onValueChange={setFiltroTipoPessoa}>
                <SelectTrigger className="w-[130px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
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

              <Select value={filtroSetor} onValueChange={setFiltroSetor}>
                <SelectTrigger className="w-[160px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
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

              <Select value={filtroFornecedor} onValueChange={setFiltroFornecedor}>
                <SelectTrigger className="w-[190px] h-8 text-xs bg-slate-50 border-[#E5E9F0]">
                  <SelectValue placeholder="Fornecedor" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  <SelectItem value="todos" className="text-xs">
                    Todos Fornecedores
                  </SelectItem>
                  <SelectItem value="sem_fornecedor" className="text-xs">
                    Sem fornecedor vinculado
                  </SelectItem>
                  {fornecedores.map((f) => (
                    <SelectItem key={f.id} value={f.id} className="text-xs">
                      {f.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              Pagar selecionadas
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
            <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-500 font-semibold">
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
                    disabled={contasElegiveisPagarVisiveis.length === 0}
                    aria-label="Marcar todas as contas a pagar elegíveis visíveis"
                    className="border-slate-400 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500"
                  />
                </th>
                <th className="py-2.5 px-3 text-left w-24">Vencimento</th>
                <th className="py-2.5 px-3 text-left min-w-[180px]">Descrição da Conta</th>
                <th className="py-2.5 px-3 text-left min-w-[130px] max-w-[180px]">Fornecedor</th>
                <th className="py-2.5 px-3 text-left w-36">Setor / Origem</th>
                <th className="py-2.5 px-3 text-center w-20">Tipo</th>
                <th className="py-2.5 px-3 text-center w-28">Status / Quitação</th>
                <th className="py-2.5 px-3 text-right w-28 whitespace-nowrap">Valor (R$)</th>
                <th className="py-2.5 px-3 text-center w-40">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {contasFiltradas.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-12 text-center text-slate-400">
                    Nenhuma conta a pagar encontrada com os filtros atuais.
                  </td>
                </tr>
              ) : (
                contasFiltradas.map((conta) => {
                  const corInfo = obterCorSetor(conta.setor)
                  const nomeSetor = obterNomeSetor(conta.setor)
                  const isPago = conta.status === 'pago'
                  const fornecedorNome = conta.expand?.fornecedor?.nome
                  const isPf = conta.tipo_pessoa === 'pf'
                  const isCursos = conta.setor === 'cursos_treinamentos'
                  const elegivel = isContaElegivelPagar(conta)
                  const isChecked = selecionadasIds.includes(conta.id)

                  return (
                    <tr
                      key={conta.id}
                      className={`hover:bg-slate-50/70 transition-colors ${isChecked ? 'bg-sky-500/10' : ''}`}
                    >
                      {/* Checkbox da Linha */}
                      <td className="py-2.5 px-3 text-center">
                        <Checkbox
                          checked={isChecked}
                          disabled={!elegivel}
                          onCheckedChange={() => toggleSelecionarConta(conta.id)}
                          aria-label={`Selecionar conta ${conta.descricao}`}
                          className={
                            !elegivel
                              ? 'opacity-40 cursor-not-allowed border-slate-300'
                              : 'border-slate-400 data-[state=checked]:bg-sky-500 data-[state=checked]:border-sky-500'
                          }
                        />
                      </td>

                      {/* Vencimento */}
                      <td className="py-2.5 px-3 whitespace-nowrap text-slate-600 font-medium">
                        {formatarData(conta.data_vencimento)}
                      </td>

                      {/* Descrição */}
                      <td className="py-2.5 px-3 break-words">
                        <span className="font-semibold text-slate-900 block leading-snug">
                          {conta.descricao}
                        </span>
                        {isCursos && (conta.curso || conta.origem) && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span className="text-[10px] font-semibold text-[#EA580C] bg-[#EA580C]/10 px-1.5 py-0.2 rounded">
                              🎓 {conta.curso || conta.origem}
                            </span>
                          </div>
                        )}
                        {(conta.parcelamento_id || '') !== '' && (conta.parcela_total ?? 0) > 1 && (
                          <button
                            type="button"
                            onClick={() => setGrupoAberto(conta)}
                            className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-semibold text-amber-700 bg-amber-100/80 border border-amber-300 px-1.5 py-0.2 rounded hover:bg-amber-200/80 transition-colors cursor-pointer"
                            title="Ver todas as parcelas/ocorrências do grupo"
                          >
                            {conta.recorrencia_periodicidade ? (
                              <>
                                <Repeat className="h-3 w-3" />
                                Ocorrência {conta.parcela_numero ?? 1} de {conta.parcela_total}
                              </>
                            ) : (
                              <>
                                <Layers className="h-3 w-3" />
                                Parcela {conta.parcela_numero ?? 1} de {conta.parcela_total}
                              </>
                            )}
                          </button>
                        )}
                        {isPago && (
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                            {conta.data_pagamento && (
                              <span className="text-[10px] text-emerald-600 font-medium">
                                Pago em {formatarData(conta.data_pagamento)}
                              </span>
                            )}
                            {conta.numero_documento && (
                              <span className="text-[10px] text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.2 rounded font-mono">
                                Doc: {conta.numero_documento}
                              </span>
                            )}
                            {conta.expand?.conta && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] text-sky-300 bg-sky-500/15 border border-sky-500/30 px-1.5 py-0.2 rounded font-medium"
                                title={`Conta Bancária: ${conta.expand.conta.nome} (${conta.expand.conta.instituicao})`}
                              >
                                <Landmark className="h-3 w-3 text-sky-400 shrink-0" />
                                <span>Pago via: {conta.expand.conta.nome}</span>
                              </span>
                            )}
                          </div>
                        )}
                        {!isPago && conta.expand?.conta && (
                          <div className="flex items-center gap-1 mt-0.5">
                            <span
                              className="inline-flex items-center gap-1 text-[10px] text-slate-300 bg-[#1A1F2C] border border-[#2A3142] px-1.5 py-0.2 rounded font-medium"
                              title={`Conta Prevista: ${conta.expand.conta.nome} (${conta.expand.conta.instituicao})`}
                            >
                              <Landmark className="h-3 w-3 text-slate-400 shrink-0" />
                              <span>Conta: {conta.expand.conta.nome}</span>
                            </span>
                          </div>
                        )}
                      </td>

                      {/* Fornecedor */}
                      <td className="py-2.5 px-3 break-words">
                        {fornecedorNome ? (
                          <div className="flex items-center gap-1.5 text-slate-800 font-medium">
                            <Truck className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                            <span className="break-words" title={fornecedorNome}>
                              {fornecedorNome}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-400 italic text-[11px]">Não vinculado</span>
                        )}
                      </td>

                      {/* Setor e Origem */}
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5 items-start">
                          <span
                            className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold"
                            style={{
                              backgroundColor: corInfo.corBg,
                              color: corInfo.cor,
                            }}
                          >
                            {getSetorIcon(conta.setor)}
                            {nomeSetor}
                          </span>
                          {!isCursos && (
                            <span className="text-[10px] text-slate-500 font-medium bg-slate-100 px-1.5 py-0.2 rounded">
                              {conta.origem || 'Geral'}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Tipo Pessoa (PJ / PF) */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold tracking-wider uppercase border ${
                            isPf
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-sky-400/10 text-sky-300 border-sky-400/30'
                          }`}
                        >
                          {isPf ? 'PF' : 'PJ'}
                        </span>
                      </td>

                      {/* Status / Detalhes de Quitação */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex flex-col items-center gap-0.5">
                          <StatusContaBadge
                            status={conta.status}
                            dataVencimento={conta.data_vencimento}
                            tipo="pagar"
                          />
                          {isPago && conta.tipo_saida && renderBadgeTipoSaida(conta.tipo_saida)}
                        </div>
                      </td>

                      {/* Valor */}
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-xs sm:text-sm">
                        {(() => {
                          const numPago =
                            conta.valor_pago !== undefined && conta.valor_pago !== null
                              ? Number(conta.valor_pago)
                              : 0
                          const valorExibido =
                            isPago && numPago > 0 ? numPago : Number(conta.valor || 0)
                          const divergeNominal =
                            isPago &&
                            numPago > 0 &&
                            Math.abs(numPago - Number(conta.valor || 0)) > 0.01

                          if (isPago) {
                            return (
                              <div>
                                <span className="font-bold text-emerald-600 block">
                                  {formatarMoeda(valorExibido)}
                                </span>
                                {divergeNominal && (
                                  <span className="text-[10px] text-slate-400 font-normal block line-through">
                                    Nominal: {formatarMoeda(conta.valor)}
                                  </span>
                                )}
                              </div>
                            )
                          }

                          return (
                            <span className="font-bold text-rose-600">
                              {formatarMoeda(conta.valor)}
                            </span>
                          )
                        })()}
                      </td>

                      {/* Ações */}
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="flex items-center justify-center gap-1">
                          {/* Ação Rápida de Quitar ou Reabrir */}
                          {!isPago ? (
                            <Button
                              size="sm"
                              onClick={() => handleAbrirMarcarComoPago(conta)}
                              className="h-7 px-2.5 text-[11px] text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 font-bold shrink-0 shadow-xs transition-all"
                              title="Baixar / Marcar conta como paga"
                            >
                              <Check className="h-3.5 w-3.5 mr-1 stroke-[2.5]" />
                              Baixar
                            </Button>
                          ) : (
                            <>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleVerReciboConta(conta)}
                                className="h-7 px-2 text-[11px] text-sky-300 bg-sky-500/15 border-sky-500/30 hover:bg-sky-500/25 font-semibold shrink-0"
                                title="Ver e Imprimir Recibo de Pagamento"
                              >
                                Recibo
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleReabrirConta(conta)}
                                className="h-7 w-7 text-amber-400 hover:text-amber-300 hover:bg-amber-500/15 rounded shrink-0"
                                title="Reabrir conta (marcar como pendente)"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}

                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleEditar(conta)}
                            className="h-7 w-7 text-slate-500 hover:text-sky-400 hover:bg-sky-400/10 rounded shrink-0"
                            title="Editar conta"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => setItemParaExcluir(conta)}
                            className="h-7 w-7 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded shrink-0"
                            title="Excluir conta"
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

      {/* Diálogos de confirmação de descarte de alterações */}
      <ConfirmarDescarteDialog
        open={confirmarDescarteDespesaAberto}
        onConfirm={() => {
          setConfirmarDescarteDespesaAberto(false)
          setModalAberto(false)
        }}
        onCancel={() => setConfirmarDescarteDespesaAberto(false)}
      />

      <ConfirmarDescarteDialog
        open={confirmarDescartePagamentoAberto}
        onConfirm={() => {
          setConfirmarDescartePagamentoAberto(false)
          setModalMarcarPagoAberto(false)
          setContaParaMarcarPago(null)
        }}
        onCancel={() => setConfirmarDescartePagamentoAberto(false)}
      />

      <ConfirmarDescarteDialog
        open={confirmarDescarteLoteAberto}
        onConfirm={() => {
          setConfirmarDescarteLoteAberto(false)
          setModalLoteAberto(false)
        }}
        onCancel={() => setConfirmarDescarteLoteAberto(false)}
      />

      {/* MODAL DE CRIAÇÃO / EDIÇÃO */}
      <Dialog
        open={modalAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalDespesa()
          } else {
            setModalAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isDespesaDirty}
          onCloseAttempt={tentarFecharModalDespesa}
          className="sm:max-w-lg bg-white border-[#E5E9F0] max-h-[90vh] overflow-y-auto"
        >
          <form onSubmit={handleSalvar}>
            <DialogHeader>
              <DialogTitle className="text-base font-bold text-slate-800">
                {itemEmEdicao ? 'Editar Conta a Pagar' : 'Cadastrar Nova Conta a Pagar'}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Preencha os dados da obrigação financeira e vincule o fornecedor correspondente.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Descrição */}
              <div className="space-y-1.5">
                <Label htmlFor="descricao" className="text-xs font-semibold text-slate-700">
                  Descrição da despesa *
                </Label>
                <Input
                  id="descricao"
                  placeholder="Ex.: Material de escritório, anúncio Instagram, curso de informática, certificado digital..."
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

              {/* Setor e Subdivisão / Curso Específico */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {' '}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="setor" className="text-xs font-semibold text-slate-700">
                      Setor responsável *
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

              {/* Fornecedor e Conta Bancária Vinculada */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="fornecedor" className="text-xs font-semibold text-slate-700">
                    Fornecedor
                  </Label>
                  <Select value={fornecedorId} onValueChange={setFornecedorId}>
                    <SelectTrigger id="fornecedor" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione o fornecedor" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="nenhum" className="text-xs text-slate-400">
                        Nenhum (Sem vínculo)
                      </SelectItem>
                      {fornecedores.map((f) => (
                        <SelectItem key={f.id} value={f.id} className="text-xs">
                          {f.nome} {f.tipo === 'pj' ? '(PJ)' : '(PF)'}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="contaId" className="text-xs font-semibold text-slate-700">
                    Conta Bancária
                  </Label>
                  <Select value={contaId} onValueChange={setContaId}>
                    <SelectTrigger id="contaId" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione a conta bancária" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="nenhuma" className="text-xs text-slate-400">
                        Nenhuma conta vinculada
                      </SelectItem>
                      {contasBancarias.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.nome} &bull; {c.tipo === 'caixa' ? 'Caixa da Empresa' : c.instituicao}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Forma de Lançamento — visível somente em novo lançamento */}
              {!itemEmEdicao && (
                <div className="space-y-1.5 p-3 rounded-lg border border-[#222736] bg-[#151821]">
                  <Label className="text-xs font-semibold text-slate-200">
                    Forma de Lançamento *
                  </Label>
                  <div className="grid grid-cols-3 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setFormaLancamento('avista')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold border transition-all ${
                        formaLancamento === 'avista'
                          ? 'bg-amber-400/15 text-amber-300 border-amber-400/40 shadow-xs'
                          : 'bg-[#1B1F2B] text-slate-300 border-[#222736] hover:bg-[#222736]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                      À vista
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormaLancamento('parcelado')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold border transition-all ${
                        formaLancamento === 'parcelado'
                          ? 'bg-amber-400/15 text-amber-300 border-amber-400/40 shadow-xs'
                          : 'bg-[#1B1F2B] text-slate-300 border-[#222736] hover:bg-[#222736]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Parcelado
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormaLancamento('recorrente')}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold border transition-all ${
                        formaLancamento === 'recorrente'
                          ? 'bg-amber-400/15 text-amber-300 border-amber-400/40 shadow-xs'
                          : 'bg-[#1B1F2B] text-slate-300 border-[#222736] hover:bg-[#222736]'
                      }`}
                    >
                      <Repeat className="h-3.5 w-3.5" />
                      Recorrente
                    </button>
                  </div>
                </div>
              )}

              {/* Campos condicionais: Parcelado */}
              {!itemEmEdicao && formaLancamento === 'parcelado' && (
                <div className="p-3.5 bg-amber-400/10 border border-amber-400/30 rounded-lg space-y-3 mt-2 animate-fade-in">
                  <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-amber-500" />
                    Dados do Parcelamento
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="parcelasValorTotal"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Valor total (R$) *
                      </Label>
                      <Input
                        id="parcelasValorTotal"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0,00"
                        value={parcelasValorTotal}
                        onChange={(e) => setParcelasValorTotal(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="parcelasQuantidade"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Quantidade de parcelas *
                      </Label>
                      <Input
                        id="parcelasQuantidade"
                        type="number"
                        min="2"
                        max="360"
                        placeholder="Ex.: 6"
                        value={parcelasQuantidade}
                        onChange={(e) => setParcelasQuantidade(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="parcelasVencimento"
                        className="text-xs font-semibold text-slate-700"
                      >
                        1º vencimento *
                      </Label>
                      <Input
                        id="parcelasVencimento"
                        type="date"
                        value={parcelasPrimeiroVencimento}
                        onChange={(e) => setParcelasPrimeiroVencimento(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="parcelasDocumento"
                        className="text-xs font-semibold text-slate-700"
                      >
                        1º nº do documento (opcional)
                      </Label>
                      <Input
                        id="parcelasDocumento"
                        placeholder="Ex.: 001"
                        value={parcelasPrimeiroDocumento}
                        onChange={(e) => setParcelasPrimeiroDocumento(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    O valor total é dividido igualmente entre as parcelas (diferença de centavos
                    ajustada na última) e os vencimentos avançam mês a mês.
                  </p>
                </div>
              )}

              {/* Campos condicionais: Recorrente */}
              {!itemEmEdicao && formaLancamento === 'recorrente' && (
                <div className="p-3.5 bg-amber-400/10 border border-amber-400/30 rounded-lg space-y-3 mt-2 animate-fade-in">
                  <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Repeat className="h-3.5 w-3.5 text-amber-500" />
                    Dados da Recorrência
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="recorrenciaValor"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Valor de cada ocorrência (R$) *
                      </Label>
                      <Input
                        id="recorrenciaValor"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="0,00"
                        value={recorrenciaValor}
                        onChange={(e) => setRecorrenciaValor(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="recorrenciaPeriodicidade"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Periodicidade *
                      </Label>
                      <Select
                        value={recorrenciaPeriodicidade}
                        onValueChange={(val: PeriodicidadeRecorrencia) =>
                          setRecorrenciaPeriodicidade(val)
                        }
                      >
                        <SelectTrigger
                          id="recorrenciaPeriodicidade"
                          className="bg-white border-[#E5E9F0]"
                        >
                          <SelectValue placeholder="Selecione a periodicidade" />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          {TIPOS_RECORRENCIA.map((t) => (
                            <SelectItem key={t.valor} value={t.valor} className="text-xs">
                              {t.rotulo}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="recorrenciaQuantidade"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Quantidade de ocorrências *
                      </Label>
                      <Input
                        id="recorrenciaQuantidade"
                        type="number"
                        min="1"
                        max="360"
                        placeholder="Ex.: 12"
                        value={recorrenciaQuantidade}
                        onChange={(e) => setRecorrenciaQuantidade(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="recorrenciaVencimento"
                        className="text-xs font-semibold text-slate-700"
                      >
                        1º vencimento *
                      </Label>
                      <Input
                        id="recorrenciaVencimento"
                        type="date"
                        value={recorrenciaPrimeiroVencimento}
                        onChange={(e) => setRecorrenciaPrimeiroVencimento(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="recorrenciaDocumento"
                        className="text-xs font-semibold text-slate-700"
                      >
                        1º nº do documento (opcional)
                      </Label>
                      <Input
                        id="recorrenciaDocumento"
                        placeholder="Ex.: 001"
                        value={recorrenciaPrimeiroDocumento}
                        onChange={(e) => setRecorrenciaPrimeiroDocumento(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                      />
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500">
                    Cada ocorrência é um lançamento independente com o valor informado (3
                    ocorrências de R$ 100 = 3 contas de R$ 100).
                  </p>
                </div>
              )}

              {/* Valor e Vencimento (ocultos no parcelado/recorrente) */}
              {!itemEmEdicao && formaLancamento !== 'avista' ? null : (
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
                      Data de Vencimento *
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

              {/* Status do Pagamento (oculto no parcelado/recorrente — nasce pendente) */}
              {!itemEmEdicao && formaLancamento !== 'avista' ? null : (
                <div className="space-y-1.5">
                  <Label htmlFor="status" className="text-xs font-semibold text-slate-700">
                    Situação da Conta
                  </Label>
                  <Select value={status} onValueChange={(val: StatusConta) => setStatus(val)}>
                    <SelectTrigger id="status" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Status" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="pendente" className="text-xs">
                        Pendente (Em aberto)
                      </SelectItem>
                      <SelectItem value="pago" className="text-xs">
                        Pago (Quitado)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              {/* Campos condicionais quando Status = Pago */}
              {status === 'pago' && (
                <div className="p-3.5 bg-emerald-500/15 border border-emerald-500/30 rounded-lg space-y-3 mt-2 animate-fade-in">
                  <p className="text-[11px] font-semibold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    Informações da Quitação
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="tipoSaida" className="text-xs font-semibold text-slate-700">
                        Tipo de Saída *
                      </Label>
                      <Select
                        value={tipoSaida}
                        onValueChange={(val: TipoSaida) => setTipoSaida(val)}
                      >
                        <SelectTrigger id="tipoSaida" className="bg-white border-[#E5E9F0]">
                          <SelectValue placeholder="Selecione o tipo" />
                        </SelectTrigger>
                        <SelectContent className="bg-white">
                          <SelectItem value="pagamento" className="text-xs">
                            Pagamento (Liquidação integral)
                          </SelectItem>
                          <SelectItem value="adiantamento" className="text-xs">
                            Adiantamento
                          </SelectItem>
                          <SelectItem value="vale" className="text-xs">
                            Vale
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label
                        htmlFor="dataPagamento"
                        className="text-xs font-semibold text-slate-700"
                      >
                        Data em que foi pago *
                      </Label>
                      <Input
                        id="dataPagamento"
                        type="date"
                        value={dataPagamento}
                        onChange={(e) => setDataPagamento(e.target.value)}
                        className="bg-white border-[#E5E9F0]"
                        required={status === 'pago'}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalDespesa}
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
                ) : (
                  'Salvar Conta'
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* MODAL RÁPIDO: MARCAR COMO PAGO */}
      <Dialog
        open={modalMarcarPagoAberto}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModalPagamento()
          } else {
            setModalMarcarPagoAberto(true)
          }
        }}
      >
        <DialogContent
          preventClose={isPagamentoDirty}
          onCloseAttempt={tentarFecharModalPagamento}
          className="sm:max-w-md bg-white border-[#E5E9F0]"
        >
          <form onSubmit={handleConfirmarMarcarPago}>
            <DialogHeader>
              <div className="flex items-center gap-2 text-emerald-600">
                <CheckCircle2 className="h-5 w-5" />
                <DialogTitle className="text-base font-bold text-slate-800">
                  Confirmar Pagamento da Conta
                </DialogTitle>
              </div>
              <DialogDescription className="text-xs text-slate-500">
                Informe o tipo de saída financeira e a data efetiva da quitação para a conta{' '}
                <strong className="text-slate-700">"{contaParaMarcarPago?.descricao}"</strong> (
                <span className="text-rose-600 font-semibold">
                  {formatarMoeda(contaParaMarcarPago?.valor || 0)}
                </span>
                ).
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-4 text-xs">
              {/* Opções de Tipo de Saída */}
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">Tipo de Saída *</Label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setTipoSaidaModal('pagamento')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium text-center transition-colors ${
                      tipoSaidaModal === 'pagamento'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/40 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    Pagamento
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoSaidaModal('adiantamento')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium text-center transition-colors ${
                      tipoSaidaModal === 'adiantamento'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/40 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    Adiantamento
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipoSaidaModal('vale')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium text-center transition-colors ${
                      tipoSaidaModal === 'vale'
                        ? 'bg-sky-500/20 text-sky-300 border-sky-400/40 shadow-xs'
                        : 'bg-slate-50 text-slate-700 border-[#E5E9F0] hover:bg-slate-100'
                    }`}
                  >
                    Vale
                  </button>
                </div>
              </div>

              {/* Valor Realmente Pago (R$) */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="valorPagoModal" className="text-xs font-semibold text-slate-700">
                    Valor Realmente Pago (R$) *
                  </Label>
                  {contaParaMarcarPago && (
                    <span className="text-[10px] text-slate-400">
                      Original: {formatarMoeda(contaParaMarcarPago.valor)}
                    </span>
                  )}
                </div>
                <Input
                  id="valorPagoModal"
                  type="number"
                  step="0.01"
                  placeholder="0,00"
                  value={valorPagoModal}
                  onChange={(e) => setValorPagoModal(e.target.value)}
                  className="bg-slate-50 border-[#E5E9F0] font-semibold text-slate-800"
                  required
                />
                <p className="text-[10px] text-slate-400">
                  Pré-preenchido com o valor original. Altere em caso de juros, multas ou desconto
                  obtido.
                </p>
              </div>

              {/* Forma de Pagamento e Número do Documento do Boleto */}
              <div
                className={`grid gap-3 ${formaPagamentoModal === 'boleto' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}
              >
                <div className="space-y-1.5">
                  <Label
                    htmlFor="formaPagamentoModal"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Forma de Pagamento *
                  </Label>
                  <Select value={formaPagamentoModal} onValueChange={setFormaPagamentoModal}>
                    <SelectTrigger
                      id="formaPagamentoModal"
                      className="bg-slate-50 border-[#E5E9F0]"
                    >
                      <SelectValue placeholder="Selecione a forma" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="pix" className="text-xs">
                        PIX
                      </SelectItem>
                      <SelectItem value="boleto" className="text-xs">
                        Boleto Bancário
                      </SelectItem>
                      <SelectItem value="transferencia" className="text-xs">
                        Transferência (TED/DOC)
                      </SelectItem>
                      <SelectItem value="cartao" className="text-xs">
                        Cartão de Crédito / Débito
                      </SelectItem>
                      <SelectItem value="dinheiro" className="text-xs">
                        Dinheiro em Espécie
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formaPagamentoModal === 'boleto' && (
                  <div className="space-y-1.5 animate-fade-in">
                    <Label
                      htmlFor="numeroDocumentoModal"
                      className="text-xs font-semibold text-slate-700"
                    >
                      Número do Documento do Boleto
                    </Label>
                    <Input
                      id="numeroDocumentoModal"
                      placeholder="Ex.: 00190.00009 01234.567890..."
                      value={numeroDocumentoModal}
                      onChange={(e) => setNumeroDocumentoModal(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0] font-mono text-[11px]"
                    />
                  </div>
                )}
              </div>

              {/* Conta Bancária Utilizada e Data em que foi pago */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="contaModalId" className="text-xs font-semibold text-slate-700">
                    Conta Bancária Utilizada
                  </Label>
                  <Select value={contaModalId} onValueChange={setContaModalId}>
                    <SelectTrigger id="contaModalId" className="bg-slate-50 border-[#E5E9F0]">
                      <SelectValue placeholder="Selecione a conta" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="nenhuma" className="text-xs text-slate-400">
                        Nenhuma conta vinculada
                      </SelectItem>
                      {contasBancarias.map((c) => (
                        <SelectItem key={c.id} value={c.id} className="text-xs">
                          {c.nome} ({c.tipo === 'caixa' ? 'Caixa' : c.instituicao})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor="dataPagamentoModal"
                    className="text-xs font-semibold text-slate-700"
                  >
                    Data em que foi pago *
                  </Label>
                  <div className="relative">
                    <Input
                      id="dataPagamentoModal"
                      type="date"
                      value={dataPagamentoModal}
                      onChange={(e) => setDataPagamentoModal(e.target.value)}
                      className="bg-slate-50 border-[#E5E9F0]"
                      required
                    />
                  </div>
                </div>
              </div>

              {/* Opção Gerar Recibo de Pagamento */}
              <label className="flex items-center gap-2 pt-1 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={gerarReciboAoPagar}
                  onChange={(e) => setGerarReciboAoPagar(e.target.checked)}
                  className="rounded border-slate-300 text-sky-400 focus:ring-sky-400"
                />
                <span className="font-semibold text-sky-400">
                  Gerar recibo oficial de quitação para o fornecedor
                </span>
              </label>
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={tentarFecharModalPagamento}
                className="text-xs border-[#E5E9F0]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={salvandoPagamento}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                {salvandoPagamento ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                    Registrando...
                  </>
                ) : (
                  'Confirmar Quitação'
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
                Confirmar Exclusão
              </AlertDialogTitle>
            </div>
            <AlertDialogDescription className="text-xs text-slate-400">
              Deseja realmente excluir a conta a pagar{' '}
              <strong className="text-slate-200">"{itemParaExcluir?.descricao}"</strong> no valor de{' '}
              <strong className="text-slate-200">
                {formatarMoeda(itemParaExcluir?.valor || 0)}
              </strong>
              ? Esta ação não pode ser desfeita.
              {itemParaExcluir?.parcelamento_id && (itemParaExcluir?.parcela_total ?? 0) > 1
                ? ` Esta conta faz parte de um grupo de ${itemParaExcluir.parcela_total} lançamentos — escolha excluir só esta ou o grupo inteiro.`
                : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            {itemParaExcluir?.parcelamento_id && (itemParaExcluir?.parcela_total ?? 0) > 1 ? (
              <>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault()
                    handleConfirmarExclusao()
                  }}
                  disabled={excluindoGrupo}
                  className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
                >
                  Só esta parcela
                </AlertDialogAction>
                <AlertDialogAction
                  onClick={(e) => {
                    e.preventDefault()
                    handleConfirmarExclusaoGrupo()
                  }}
                  disabled={excluindoGrupo}
                  className="text-xs bg-rose-700 hover:bg-rose-800 text-white font-semibold"
                >
                  {excluindoGrupo ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Excluindo grupo...
                    </>
                  ) : (
                    `Grupo inteiro (${itemParaExcluir.parcela_total})`
                  )}
                </AlertDialogAction>
              </>
            ) : (
              <AlertDialogAction
                onClick={handleConfirmarExclusao}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-semibold"
              >
                Excluir Conta
              </AlertDialogAction>
            )}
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
                Baixa em Lote de Despesas
              </DialogTitle>
            </div>
            <DialogDescription className="text-xs text-slate-400">
              Liquidar simultaneamente as contas a pagar selecionadas. Se houver saldo parcial
              anterior, o saldo restante será quitado.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            {/* Resumo da Seleção */}
            <div className="p-3.5 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center justify-between">
              <div>
                <p className="text-xs font-semibold text-emerald-300">
                  {contasSelecionadasPagar.length}{' '}
                  {contasSelecionadasPagar.length === 1
                    ? 'conta selecionada'
                    : 'contas selecionadas'}
                </p>
                <p className="text-[11px] text-emerald-400">Total das pendências a quitar</p>
              </div>
              <div className="text-right">
                <span className="text-lg font-bold text-emerald-400">
                  {formatarMoeda(totalValorSelecionadas)}
                </span>
              </div>
            </div>

            {/* Data do Pagamento */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">
                Data do Pagamento <span className="text-rose-400">*</span>
              </Label>
              <Input
                type="date"
                value={dataPagamentoLote}
                onChange={(e) => setDataPagamentoLote(e.target.value)}
                className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100"
              />
            </div>

            {/* Forma de Pagamento */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">
                Forma de Pagamento <span className="text-rose-400">*</span>
              </Label>
              <Select
                value={formaPagamentoLote}
                onValueChange={(val: string) => setFormaPagamentoLote(val)}
              >
                <SelectTrigger className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue placeholder="Selecione a forma" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  <SelectItem value="pix" className="text-xs text-slate-200">
                    PIX
                  </SelectItem>
                  <SelectItem value="boleto" className="text-xs text-slate-200">
                    Boleto Bancário
                  </SelectItem>
                  <SelectItem value="transferencia" className="text-xs text-slate-200">
                    Transferência Bancária (TED/DOC)
                  </SelectItem>
                  <SelectItem value="cartao" className="text-xs text-slate-200">
                    Cartão de Débito / Crédito
                  </SelectItem>
                  <SelectItem value="dinheiro" className="text-xs text-slate-200">
                    Dinheiro em Espécie
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Tipo de Saída */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">Tipo de Saída</Label>
              <Select
                value={tipoSaidaLote}
                onValueChange={(val: TipoSaida) => setTipoSaidaLote(val)}
              >
                <SelectTrigger className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue placeholder="Tipo de saída" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  <SelectItem value="pagamento" className="text-xs text-slate-200">
                    Pagamento Fornecedor / Despesa
                  </SelectItem>
                  <SelectItem value="adiantamento" className="text-xs text-slate-200">
                    Adiantamento
                  </SelectItem>
                  <SelectItem value="vale" className="text-xs text-slate-200">
                    Vale Operacional
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Observação Opcional */}
            <div className="space-y-1">
              <Label className="text-xs font-semibold text-slate-300">Observação (opcional)</Label>
              <Input
                placeholder="Ex: Lote Sicredi, quitação mensal acordada..."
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
                  Pagando {contasSelecionadasPagar.length} contas...
                </>
              ) : (
                `Confirmar Pagamento (${formatarMoeda(totalValorSelecionadas)})`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO EM LOTE (Overlay simples sem Radix) */}
      <ConfirmarExclusaoLoteDialog
        open={modalExclusaoLoteAberto}
        onOpenChange={setModalExclusaoLoteAberto}
        quantidadeContas={contasSelecionadasPagar.length}
        valorTotal={totalValorSelecionadas}
        carregando={excluindoLote}
        tipo="pagar"
        onConfirm={handleConfirmarExclusaoLote}
        onCancel={() => setModalExclusaoLoteAberto(false)}
      />

      {/* MODAL DE ALTERAÇÃO EM LOTE COM RESUMO DE CONFIRMAÇÃO (Overlay simples sem Radix) */}
      <ModalEdicaoLote
        open={modalEdicaoLoteAberto}
        onClose={() => setModalEdicaoLoteAberto(false)}
        quantidadeContas={contasSelecionadasPagar.length}
        tipo="pagar"
        fornecedores={fornecedores}
        contasBancarias={contasBancarias}
        carregando={editandoLote}
        onConfirmar={handleConfirmarEdicaoLote}
      />

      {/* MODAL DO GRUPO DE PARCELAS / OCORRÊNCIAS */}
      <ModalGrupoParcelas
        aberto={grupoAberto}
        onOpenChange={setGrupoAberto}
        onExcluirGrupo={(conta) => {
          setGrupoAberto(null)
          setItemParaExcluir(conta)
        }}
      />

      {/* MODAL DE RECIBO OFICIAL IMPRIMÍVEL */}
      <ReciboModal
        recibo={reciboSelecionado}
        open={reciboModalAberto}
        onOpenChange={setReciboModalAberto}
      />
    </div>
  )
}
