import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Handshake,
  Users,
  Calendar,
  DollarSign,
  TrendingUp,
  TrendingDown,
  Scale,
  Plus,
  Pencil,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
  FileText,
  RotateCcw,
  Sparkles,
  Info,
  Layers,
  ChevronRight,
  Eye,
  Filter,
  Check,
  Ban,
  ArrowRight,
  ShieldAlert,
  Percent,
  CheckSquare,
  Square,
  FileDown,
  Printer,
  Sparkle,
  Coins,
} from 'lucide-react'
import { exportarRelatorioTabularPdf } from '@/lib/pdfRelatoriosTabulares'
import * as XLSX from 'xlsx'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { useAuth } from '@/contexts/AuthContext'
import { useMonthFilter } from '@/contexts/MonthFilterContext'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { useRealtime } from '@/hooks/use-realtime'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import {
  parceirosService,
  prestacaoContasService,
  despesasPrestacaoService,
  type ParceiroInput,
  type DespesaPrestacaoContasInput,
} from '@/services/prestacaoContas'
import {
  calcularFechamentoMensal,
  calcularRepasseParceiro,
  lancamentoPertenceAoParceiro,
  extrairSubsetorReceita,
  extrairSubsetorDespesa,
  type ResumoSetorCalculado,
} from '@/services/prestacaoContasCalculo'
import {
  FiltroSetorSubsetorPopover,
  type FiltroSetorSubsetorValue,
} from '@/components/FiltroSetorSubsetorPopover'
import { contasReceberService, contasPagarService } from '@/services/financeiro'
import { ParceiroModal } from '@/components/ParceiroModal'
import { FechamentoConfirmarModal } from '@/components/FechamentoConfirmarModal'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  type Setor,
  type ParceiroPrestacaoContas,
  type FechamentoPrestacaoContas,
  type DetalhamentoParceiroCalculado,
  type DespesaPrestacaoContas,
  type CategoriaDespesaPrestacao,
  type ContaReceber,
  type ContaPagar,
} from '@/types/financeiro'

export default function PrestacaoContas() {
  const { toast } = useToast()
  const { user } = useAuth()
  const { selectedMonth, setSelectedMonth, options: monthOptions } = useMonthFilter()

  // Aba ativa: 'fechamento' | 'parceiros' | 'historico'
  const [tabAtiva, setTabAtiva] = useState<string>('fechamento')

  // Dados principais
  const [parceiros, setParceiros] = useState<ParceiroPrestacaoContas[]>([])
  const [fechamentos, setFechamentos] = useState<FechamentoPrestacaoContas[]>([])
  const [despesasPrestacao, setDespesasPrestacao] = useState<DespesaPrestacaoContas[]>([])
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [loading, setLoading] = useState(true)

  // Estados do formulário de lançamento de despesa (Adão)
  const [descricaoDespesa, setDescricaoDespesa] = useState('')
  const [valorDespesa, setValorDespesa] = useState('')
  const [dataDespesa, setDataDespesa] = useState('')
  const [categoriaDespesa, setCategoriaDespesa] = useState<CategoriaDespesaPrestacao>('guia')
  const [obsDespesa, setObsDespesa] = useState('')
  const [salvandoDespesa, setSalvandoDespesa] = useState(false)
  const [despesaEmEdicao, setDespesaEmEdicao] = useState<DespesaPrestacaoContas | null>(null)

  // Modais de Parceiro
  const [modalParceiroAberto, setModalParceiroAberto] = useState(false)
  const [parceiroEmEdicao, setParceiroEmEdicao] = useState<ParceiroPrestacaoContas | null>(null)
  const [parceiroParaExcluir, setParceiroParaExcluir] = useState<ParceiroPrestacaoContas | null>(
    null,
  )

  // Modal de Confirmação de Fechamento
  const [modalConfirmarAberto, setModalConfirmarAberto] = useState(false)

  // Modal de Estorno de Fechamento
  const [fechamentoParaEstornar, setFechamentoParaEstornar] =
    useState<FechamentoPrestacaoContas | null>(null)
  const [estornando, setEstornando] = useState(false)

  // Modal de visualização de fechamento histórico anterior
  const [fechamentoEmVisualizacao, setFechamentoEmVisualizacao] =
    useState<FechamentoPrestacaoContas | null>(null)

  // Filtros de Setor e Subsetor na aba Fechamento Mensal
  const [filtroSetoresSubsetores, setFiltroSetoresSubsetores] = useState<FiltroSetorSubsetorValue>({
    setores: [],
    subsetores: [],
  })

  const [contasPagarPagasMes, setContasPagarPagasMes] = useState<ContaPagar[]>([])

  // Carregar dados principais
  const carregarDados = useCallback(async () => {
    setLoading(true)
    try {
      const [
        listParceiros,
        listFechamentos,
        listDespesas,
        listReceber,
        listPagar,
        listPagasBaixadas,
      ] = await Promise.all([
        parceirosService.listar(),
        prestacaoContasService.listarFechamentos(),
        despesasPrestacaoService.listarPorMes(selectedMonth),
        contasReceberService.listarPorMes(selectedMonth),
        contasPagarService.listarPorMes(selectedMonth),
        contasPagarService.listarPagasPorDataPagamento(selectedMonth),
      ])
      setParceiros(listParceiros)
      setFechamentos(listFechamentos)
      setDespesasPrestacao(listDespesas)
      setContasReceber(listReceber)
      setContasPagar(listPagar)
      setContasPagarPagasMes(listPagasBaixadas)
    } catch (err) {
      console.error('Erro ao carregar módulo de prestação de contas:', err)
      toast({
        title: 'Erro ao carregar dados',
        description: 'Não foi possível carregar os dados de prestação de contas.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [selectedMonth, toast])

  useEffect(() => {
    carregarDados()
  }, [carregarDados])

  // Realtime
  useRealtime<ParceiroPrestacaoContas>('prestacao_contas_parceiros', () => carregarDados())
  useRealtime<FechamentoPrestacaoContas>('prestacao_contas_fechamentos', () => carregarDados())
  useRealtime<DespesaPrestacaoContas>('prestacao_contas_despesas', () => carregarDados())
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())
  useRealtime<ContaPagar>('contas_pagar', () => carregarDados())

  const {
    emitente,
    setores,
    setoresLista,
    obterSubdivisoesDoSetor,
    obterNomeSetor,
    obterCorSetor,
  } = useConfiguracoes()

  // === ESTADOS PARA PARTE 2: SELEÇÃO, PERCENTUAIS E RELATÓRIOS ===
  const [parceiroSelecionadoId, setParceiroSelecionadoId] = useState<string>('todos')
  const [filtroOrigemReceita, setFiltroOrigemReceita] = useState<string>('todas')
  const [receitasSelecionadasIds, setReceitasSelecionadasIds] = useState<string[]>([])
  const [percentualLoteInput, setPercentualLoteInput] = useState<string>('')
  const [salvandoPercentuais, setSalvandoPercentuais] = useState<boolean>(false)
  const [percentuaisLocais, setPercentuaisLocais] = useState<Record<string, number>>({})

  // Identificar parceiro selecionado ativo
  const parceiroSelecionado = useMemo(() => {
    if (parceiroSelecionadoId === 'todos') return null
    return parceiros.find((p) => p.id === parceiroSelecionadoId) || null
  }, [parceiros, parceiroSelecionadoId])

  const ehJael = useMemo(() => {
    if (!parceiroSelecionado) return false
    return (
      parceiroSelecionado.nome.toLowerCase().includes('jael') ||
      (parceiroSelecionado.chave_identificador || '').toLowerCase().includes('jael')
    )
  }, [parceiroSelecionado])

  const ehAdao = useMemo(() => {
    if (!parceiroSelecionado) return false
    return (
      parceiroSelecionado.nome.toLowerCase().includes('adão') ||
      parceiroSelecionado.nome.toLowerCase().includes('adao') ||
      (parceiroSelecionado.chave_identificador || '').toLowerCase().includes('adao')
    )
  }, [parceiroSelecionado])

  // Origens/subsetores extras encontrados nos lançamentos deste mês para compor o seletor
  const origensLançamentosExtras = useMemo(() => {
    const origens = new Set<string>()
    contasReceber.forEach((r) => {
      const sub = extrairSubsetorReceita(r)
      if (sub) origens.add(sub)
    })
    contasPagar.forEach((d) => {
      const sub = extrairSubsetorDespesa(d)
      if (sub) origens.add(sub)
    })
    return Array.from(origens)
  }, [contasReceber, contasPagar])

  // Fechamento já gravado para o mês selecionado
  const fechamentoMesAtual = useMemo(() => {
    return (
      fechamentos.find((f) => f.mes_referencia === selectedMonth && f.status === 'confirmado') ||
      null
    )
  }, [fechamentos, selectedMonth])

  // Tem filtro ativo de setor/subsetor na aba fechamento?
  const temFiltroAtivo =
    filtroSetoresSubsetores.setores.length > 0 || filtroSetoresSubsetores.subsetores.length > 0

  // Despesas da prestação vinculadas ao Adão
  const despesasAdaoMes = useMemo(() => {
    return despesasPrestacao.filter((d) => {
      const pId = (d.parceiro || '').toLowerCase()
      const pIdent = (d.parceiro_identificador || '').toLowerCase()
      return pIdent === 'adao' || pId.includes('adao') || (!pIdent && !pId)
    })
  }, [despesasPrestacao])

  // Total das despesas do Adão lançadas no mês
  const totalDespesasAdaoMes = useMemo(() => {
    return despesasAdaoMes.reduce((acc, d) => acc + Number(d.valor || 0), 0)
  }, [despesasAdaoMes])

  // Cálculo ao vivo global (sem filtros) — usado na hora de confirmar o fechamento oficial
  const apuracaoAoVivoCompleta = useMemo(() => {
    return calcularFechamentoMensal(parceiros, contasReceber, contasPagarPagasMes, {
      despesasPrestacao,
    })
  }, [parceiros, contasReceber, contasPagarPagasMes, despesasPrestacao])

  // Cálculo ao vivo filtrado (respeita setores e subsetores selecionados pelo usuário)
  const apuracaoAoVivoFiltrada = useMemo(() => {
    return calcularFechamentoMensal(parceiros, contasReceber, contasPagarPagasMes, {
      filtroSetores:
        filtroSetoresSubsetores.setores.length > 0 ? filtroSetoresSubsetores.setores : undefined,
      filtroSubsetores:
        filtroSetoresSubsetores.subsetores.length > 0
          ? filtroSetoresSubsetores.subsetores
          : undefined,
      despesasPrestacao,
    })
  }, [parceiros, contasReceber, contasPagarPagasMes, filtroSetoresSubsetores, despesasPrestacao])

  // Itens para a tabela de detalhamento:
  // Se fechamento confirmado e SEM filtro: exibe snapshot histórico gravado
  // Se fechamento confirmado mas COM filtro: recalcula ao vivo com o filtro para que o usuário possa inspecionar os setores/subsetores sem alterar o snapshot
  // Se aberto: usa cálculo ao vivo (filtrado ou completo)
  const itensExibicaoFechamento: DetalhamentoParceiroCalculado[] = useMemo(() => {
    if (fechamentoMesAtual && !temFiltroAtivo && fechamentoMesAtual.itens_detalhamento) {
      return fechamentoMesAtual.itens_detalhamento
    }
    return apuracaoAoVivoFiltrada.itens
  }, [fechamentoMesAtual, temFiltroAtivo, apuracaoAoVivoFiltrada.itens])

  const totalRepasseExibicao = useMemo(() => {
    if (fechamentoMesAtual && !temFiltroAtivo) {
      return fechamentoMesAtual.total_repasse
    }
    return apuracaoAoVivoFiltrada.totalRepasse
  }, [fechamentoMesAtual, temFiltroAtivo, apuracaoAoVivoFiltrada.totalRepasse])

  const totalReceitasExibicao = useMemo(() => {
    if (fechamentoMesAtual && !temFiltroAtivo) {
      return fechamentoMesAtual.total_receitas_apuradas
    }
    return apuracaoAoVivoFiltrada.totalReceitasApuradas
  }, [fechamentoMesAtual, temFiltroAtivo, apuracaoAoVivoFiltrada.totalReceitasApuradas])

  const totalDespesasExibicao = useMemo(() => {
    if (fechamentoMesAtual && !temFiltroAtivo) {
      return fechamentoMesAtual.total_despesas_apuradas
    }
    return apuracaoAoVivoFiltrada.totalDespesasApuradas
  }, [fechamentoMesAtual, temFiltroAtivo, apuracaoAoVivoFiltrada.totalDespesasApuradas])

  const totalLucroExibicao = useMemo(() => {
    if (fechamentoMesAtual && !temFiltroAtivo) {
      return fechamentoMesAtual.total_lucro_apurado
    }
    return apuracaoAoVivoFiltrada.totalLucroApurado
  }, [fechamentoMesAtual, temFiltroAtivo, apuracaoAoVivoFiltrada.totalLucroApurado])

  // Resumo por setor (Item 3 do pedido):
  const resumoSetoresExibicao: ResumoSetorCalculado[] = useMemo(() => {
    return apuracaoAoVivoFiltrada.resumoSetores
  }, [apuracaoAoVivoFiltrada.resumoSetores])

  // Receitas elegíveis para o parceiro selecionado no mês
  const receitasElegiveisParceiro = useMemo(() => {
    if (!parceiroSelecionado) return []
    const setoresP = (parceiroSelecionado.setores || []) as Setor[]
    const subsetoresP = (parceiroSelecionado.subsetores || []) as string[]

    return contasReceber.filter((r) => {
      // Ignorar vales e renegociadas
      if (
        r.origem_vale ||
        r.tipo_lancamento === 'vale_adiantamento' ||
        r.status === 'renegociada'
      ) {
        return false
      }
      const sub = extrairSubsetorReceita(r)

      // Regra da Jael: receitas do setor Cursos e Treinamentos restrito a Curso de Inglês (matrículas e mensalidades)
      if (ehJael) {
        const ehIngles =
          String(r.setor).toLowerCase().trim() === 'cursos_treinamentos' &&
          ((r.curso && r.curso.toLowerCase().includes('ingl')) ||
            (r.origem && r.origem.toLowerCase().includes('ingl')) ||
            (r.descricao && r.descricao.toLowerCase().includes('ingl')))
        if (!ehIngles) return false

        // Filtro de subdivisão/origem (Todas, Matrículas, Mensalidades)
        const descLower = (r.descricao || '').toLowerCase()
        const origLower = (r.origem || '').toLowerCase()
        if (filtroOrigemReceita === 'matriculas') {
          const ehMat = descLower.includes('matr') || origLower.includes('matr')
          if (!ehMat) return false
        } else if (filtroOrigemReceita === 'mensalidades') {
          const ehMat = descLower.includes('matr') || origLower.includes('matr')
          if (ehMat) return false
        }
        return true
      }

      // Regra de Adão ou outros parceiros:
      // Se filtro de origem estiver preenchido com algo diferente de 'todas'
      if (filtroOrigemReceita !== 'todas') {
        const descLower = (r.descricao || '').toLowerCase()
        const origLower = (r.origem || '').toLowerCase()
        const subLower = sub.toLowerCase()

        if (filtroOrigemReceita === 'contabil') {
          if (String(r.setor).toLowerCase() !== 'contabil') return false
        } else if (filtroOrigemReceita === 'certificado') {
          if (
            String(r.setor).toLowerCase() !== 'certificado_digital' &&
            !descLower.includes('certificado') &&
            !origLower.includes('certificado')
          )
            return false
        } else if (filtroOrigemReceita === 'honorarios') {
          if (!descLower.includes('hono') && !origLower.includes('hono')) return false
        } else if (filtroOrigemReceita === 'consultoria') {
          if (!descLower.includes('consult') && !origLower.includes('consult')) return false
        } else if (filtroOrigemReceita === 'servicos_contabeis') {
          if (
            !descLower.includes('serviço') &&
            !descLower.includes('servico') &&
            !origLower.includes('serviço') &&
            !origLower.includes('servico')
          )
            return false
        }
      }

      // Regra de pertencimento padrão do parceiro
      return lancamentoPertenceAoParceiro(r.setor, sub, setoresP, subsetoresP)
    })
  }, [contasReceber, parceiroSelecionado, ehJael, filtroOrigemReceita])

  // Inicializar seleção de receitas quando mudar de parceiro ou carregar receitas
  useEffect(() => {
    if (parceiroSelecionado) {
      setReceitasSelecionadasIds(receitasElegiveisParceiro.map((r) => r.id))
    } else {
      setReceitasSelecionadasIds([])
    }
  }, [parceiroSelecionadoId, receitasElegiveisParceiro.length])

  // Obter o percentual de uma conta para o parceiro selecionado
  const obterPercentualConta = useCallback(
    (conta: ContaReceber): number => {
      if (!parceiroSelecionado) return 0
      // 1. Edição local não salva ainda
      if (percentuaisLocais[conta.id] !== undefined) {
        return percentuaisLocais[conta.id]
      }
      // 2. Gravado na conta a receber
      const pMap = (conta.percentuais_parceiros || {}) as Record<string, number>
      const chaveId = parceiroSelecionado.id
      const chaveNome = (parceiroSelecionado.chave_identificador || parceiroSelecionado.nome)
        .toLowerCase()
        .trim()

      if (pMap[chaveId] !== undefined) return Number(pMap[chaveId])
      if (pMap[chaveNome] !== undefined) return Number(pMap[chaveNome])

      // 3. Padrão do parceiro
      return Number(parceiroSelecionado.percentual || 0)
    },
    [parceiroSelecionado, percentuaisLocais],
  )

  // Salvar percentual individual diretamente
  const handleSalvarPercentualIndividual = async (contaId: string, novoPercentual: number) => {
    if (!parceiroSelecionado) return
    const chaveParceiro = (
      parceiroSelecionado.chave_identificador || parceiroSelecionado.nome
    ).toLowerCase()
    try {
      await parceirosService.salvarPercentualContaReceber(contaId, chaveParceiro, novoPercentual)
      // Atualizar também com ID do parceiro para redundância
      await parceirosService.salvarPercentualContaReceber(
        contaId,
        parceiroSelecionado.id,
        novoPercentual,
      )

      setPercentuaisLocais((prev) => {
        const copy = { ...prev }
        delete copy[contaId]
        return copy
      })

      toast({
        title: 'Percentual atualizado',
        description: `Percentual de ${novoPercentual}% salvo para ${parceiroSelecionado.nome}.`,
      })
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao salvar percentual',
        description: 'Não foi possível salvar a alteração.',
        variant: 'destructive',
      })
    }
  }

  // Aplicar percentual em lote
  const handleAplicarPercentualEmLote = async () => {
    if (!parceiroSelecionado) {
      toast({
        title: 'Selecione um parceiro',
        description: 'Escolha Adão ou Jael para aplicar percentual em lote.',
        variant: 'destructive',
      })
      return
    }

    const pct = parseFloat(percentualLoteInput.replace(',', '.'))
    if (isNaN(pct) || pct < 0 || pct > 100) {
      toast({
        title: 'Percentual inválido',
        description: 'Informe um percentual válido entre 0% e 100%.',
        variant: 'destructive',
      })
      return
    }

    if (receitasSelecionadasIds.length === 0) {
      toast({
        title: 'Nenhuma receita selecionada',
        description: 'Selecione ao menos uma receita para aplicar em lote.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoPercentuais(true)
    const chaveParceiro = (
      parceiroSelecionado.chave_identificador || parceiroSelecionado.nome
    ).toLowerCase()
    try {
      await parceirosService.salvarPercentualEmLote(receitasSelecionadasIds, chaveParceiro, pct)
      // Salvar também com o id
      await parceirosService.salvarPercentualEmLote(
        receitasSelecionadasIds,
        parceiroSelecionado.id,
        pct,
      )

      toast({
        title: 'Percentual em lote aplicado!',
        description: `${pct}% aplicado em ${receitasSelecionadasIds.length} receita(s) para ${parceiroSelecionado.nome}.`,
      })
      setPercentualLoteInput('')
      setPercentuaisLocais({})
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao aplicar em lote',
        description: 'Ocorreu um erro ao gravar os percentuais.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoPercentuais(false)
    }
  }

  // Cálculo ao vivo do parceiro selecionado com base nas receitas marcadas e percentuais individuais
  const calculoParceiroSelecionado = useMemo(() => {
    if (!parceiroSelecionado) return null

    // Montar mapa de percentuais para esta apuração
    const percentuaisMap: Record<string, number> = {}
    receitasElegiveisParceiro.forEach((r) => {
      percentuaisMap[r.id] = obterPercentualConta(r)
    })

    return calcularRepasseParceiro(
      parceiroSelecionado,
      receitasElegiveisParceiro,
      contasPagarPagasMes,
      {
        receitasSelecionadasIds,
        percentuaisCustomizados: percentuaisMap,
        despesasPrestacao,
      },
    )
  }, [
    parceiroSelecionado,
    receitasElegiveisParceiro,
    contasPagarPagasMes,
    receitasSelecionadasIds,
    obterPercentualConta,
    despesasPrestacao,
  ])

  // Ações de Despesas da Prestação (Adão)
  const handleSalvarDespesaPrestacao = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!parceiroSelecionado) return

    const valNum = parseFloat(valorDespesa.replace(',', '.'))
    if (!descricaoDespesa.trim() || isNaN(valNum) || valNum <= 0 || !dataDespesa) {
      toast({
        title: 'Dados incompletos',
        description: 'Informe descrição, data e valor maior que zero.',
        variant: 'destructive',
      })
      return
    }

    setSalvandoDespesa(true)
    try {
      const payload: DespesaPrestacaoContasInput = {
        parceiro: parceiroSelecionado.id,
        parceiro_identificador:
          parceiroSelecionado.chave_identificador || parceiroSelecionado.nome.toLowerCase().trim(),
        mes_referencia: selectedMonth,
        descricao: descricaoDespesa.trim(),
        valor: valNum,
        data: dataDespesa,
        categoria: categoriaDespesa,
        observacao: obsDespesa.trim(),
      }

      if (despesaEmEdicao) {
        await despesasPrestacaoService.atualizar(despesaEmEdicao.id, payload)
        toast({
          title: 'Despesa atualizada',
          description: `Despesa "${payload.descricao}" atualizada com sucesso.`,
        })
      } else {
        await despesasPrestacaoService.criar(payload)
        toast({
          title: 'Despesa lançada',
          description: `Despesa de ${formatarMoeda(valNum)} vinculada à prestação de contas de ${parceiroSelecionado.nome}.`,
        })
      }

      setDescricaoDespesa('')
      setValorDespesa('')
      setDataDespesa('')
      setCategoriaDespesa('guia')
      setObsDespesa('')
      setDespesaEmEdicao(null)
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao salvar despesa',
        description: 'Não foi possível gravar o lançamento da despesa.',
        variant: 'destructive',
      })
    } finally {
      setSalvandoDespesa(false)
    }
  }

  const handleExcluirDespesaPrestacao = async (id: string, desc: string) => {
    try {
      await despesasPrestacaoService.excluir(id, desc)
      toast({
        title: 'Despesa excluída',
        description: `Despesa "${desc}" removida da prestação de contas.`,
      })
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao excluir despesa',
        description: 'Não foi possível remover a despesa.',
        variant: 'destructive',
      })
    }
  }

  const handleIniciarEdicaoDespesa = (d: DespesaPrestacaoContas) => {
    setDespesaEmEdicao(d)
    setDescricaoDespesa(d.descricao)
    setValorDespesa(String(d.valor))
    setDataDespesa(d.data ? d.data.split('T')[0] : '')
    setCategoriaDespesa(d.categoria)
    setObsDespesa(d.observacao || '')
  }

  const handleCancelarEdicaoDespesa = () => {
    setDespesaEmEdicao(null)
    setDescricaoDespesa('')
    setValorDespesa('')
    setDataDespesa('')
    setCategoriaDespesa('guia')
    setObsDespesa('')
  }

  // Helpers de setor
  const getNomeSetor = (setor: string) => obterNomeSetor(setor)

  // Estados dos Filtros do Relatório de Conferência
  const [filtroConferenciaParceiro, setFiltroConferenciaParceiro] = useState<string>('todos')
  const [filtroConferenciaOrigem, setFiltroConferenciaOrigem] = useState<string>('todas')

  // Dados filtrados para o Relatório de Conferência Lado a Lado
  const conferenciaDadosParceiros = useMemo(() => {
    return apuracaoAoVivoCompleta.itens.filter((it) => {
      if (filtroConferenciaParceiro !== 'todos' && it.parceiroId !== filtroConferenciaParceiro) {
        return false
      }
      return true
    })
  }, [apuracaoAoVivoCompleta, filtroConferenciaParceiro])

  // Despesas da prestação para o Relatório de Conferência (MUDANÇA 1):
  // Une (a) as contas pagas reais (status='pago' com data_pagamento no mês) e
  // (b) os lançamentos manuais de prestacao_contas_despesas do mês,
  // sem duplicar lançamentos que representem a mesma conta, classificando por categoria.
  const conferenciaDespesas = useMemo(() => {
    const classificarTexto = (texto: string): CategoriaDespesaPrestacao => {
      const t = (texto || '').toLowerCase()
      if (
        t.includes('guia') ||
        t.includes('darf') ||
        t.includes('das') ||
        t.includes('gps') ||
        t.includes('icms') ||
        t.includes('iss') ||
        t.includes('fgts') ||
        t.includes('tributo') ||
        t.includes('imposto')
      ) {
        return 'guia'
      }
      if (
        t.includes('taxa') ||
        t.includes('tarifa') ||
        t.includes('bancari') ||
        t.includes('bancári') ||
        t.includes('ted') ||
        t.includes('pix') ||
        t.includes('anuidade') ||
        t.includes('juros') ||
        t.includes('multa')
      ) {
        return 'taxa'
      }
      if (
        t.includes('certificado') ||
        t.includes('icp') ||
        t.includes('token') ||
        t.includes('a1') ||
        t.includes('a3') ||
        t.includes('safeweb') ||
        t.includes('certisign')
      ) {
        return 'certificado_digital'
      }
      return 'outros'
    }

    type ItemConferenciaDespesa = {
      id: string
      descricao: string
      data: string
      data_baixa?: string
      categoria: CategoriaDespesaPrestacao
      fornecedorNome?: string
      valor: number
      observacao?: string
      origem_tipo: 'contas_pagar' | 'manual'
      parceiro_identificador?: string
    }

    const resultado: ItemConferenciaDespesa[] = []
    const assinaturasVistas = new Set<string>()

    // 1. Contas a pagar reais com baixa (status='pago' e data_pagamento no mês selecionado)
    const parceiroAtivo =
      filtroConferenciaParceiro !== 'todos'
        ? parceiros.find((p) => p.id === filtroConferenciaParceiro)
        : null

    contasPagarPagasMes.forEach((cp) => {
      if (parceiroAtivo) {
        const sub = extrairSubsetorDespesa(cp)
        const pertence = lancamentoPertenceAoParceiro(
          cp.setor,
          sub,
          parceiroAtivo.setores || [],
          parceiroAtivo.subsetores || [],
        )
        if (!pertence) return // despesa de setor fora do parceiro não entra no relatório nem na dedução
      }

      const valorEfetivo =
        cp.valor_pago !== undefined && cp.valor_pago !== null && Number(cp.valor_pago) > 0
          ? Number(cp.valor_pago)
          : Number(cp.valor || 0)

      const fornNome =
        (cp.expand?.fornecedor as { nome?: string } | undefined)?.nome ||
        (cp.fornecedor ? 'Fornecedor cadastrado' : '—')

      const textoParaClassificar = `${cp.descricao || ''} ${cp.origem || ''} ${cp.setor || ''} ${fornNome}`
      const categoria = classificarTexto(textoParaClassificar)
      const dataBaixa = cp.data_pagamento || cp.data_vencimento || ''

      const chaveDeduplicacao = `${(cp.descricao || '').trim().toLowerCase()}_${valorEfetivo.toFixed(2)}_${dataBaixa.slice(0, 10)}`
      assinaturasVistas.add(chaveDeduplicacao)

      resultado.push({
        id: `cp_${cp.id}`,
        descricao: cp.descricao || 'Despesa paga',
        data: dataBaixa,
        data_baixa: dataBaixa,
        categoria,
        fornecedorNome: fornNome,
        valor: valorEfetivo,
        observacao:
          cp.observacao || (cp.numero_documento ? `Doc: ${cp.numero_documento}` : undefined),
        origem_tipo: 'contas_pagar',
      })
    })

    // 2. Lançamentos manuais de prestacao_contas_despesas (sem duplicar se já existir conta a pagar equivalente)
    despesasPrestacao.forEach((dp) => {
      // Se houver filtro de parceiro na aba de conferência, respeita
      if (filtroConferenciaParceiro !== 'todos') {
        const pObj = parceiros.find((p) => p.id === filtroConferenciaParceiro)
        const pNome = pObj?.nome?.toLowerCase() || ''
        const pIdent = pObj?.chave_identificador?.toLowerCase() || ''
        const matchId = dp.parceiro === filtroConferenciaParceiro
        const matchIdent =
          dp.parceiro_identificador &&
          (dp.parceiro_identificador.toLowerCase() === pNome ||
            dp.parceiro_identificador.toLowerCase() === pIdent)
        if (!matchId && !matchIdent) return
      }

      const val = Number(dp.valor || 0)
      const dt = dp.data || ''
      const chaveDeduplicacao = `${(dp.descricao || '').trim().toLowerCase()}_${val.toFixed(2)}_${dt.slice(0, 10)}`

      if (assinaturasVistas.has(chaveDeduplicacao)) {
        return // Ignora cópia manual idêntica para não duplicar dedução
      }

      const categoriaFinal = dp.categoria || classificarTexto(dp.descricao)

      resultado.push({
        id: `dp_${dp.id}`,
        descricao: dp.descricao,
        data: dt,
        data_baixa: dt,
        categoria: categoriaFinal,
        fornecedorNome: 'Lançamento Manual',
        valor: val,
        observacao: dp.observacao,
        origem_tipo: 'manual',
      })
    })

    return resultado
  }, [contasPagarPagasMes, despesasPrestacao, filtroConferenciaParceiro, parceiros])

  // Agrupamento de receitas por origem / subsetor no Relatório de Conferência
  const agrupamentoOrigensReceitas = useMemo(() => {
    const grupos: Record<string, { origem: string; setor: string; total: number; qtd: number }> = {}

    conferenciaDadosParceiros.forEach((parc) => {
      ;(parc.itensDetalhados || []).forEach((it) => {
        const chave = `${it.setor}__${it.origem || 'Geral'}`
        if (!grupos[chave]) {
          grupos[chave] = {
            origem: it.origem || 'Geral',
            setor: it.setor,
            total: 0,
            qtd: 0,
          }
        }
        grupos[chave].total += it.valor
        grupos[chave].qtd += 1
      })
    })

    return Object.values(grupos).sort((a, b) => b.total - a.total)
  }, [conferenciaDadosParceiros])

  // Todos os lançamentos individuais de receita das apurações filtradas
  const lancamentosIndividuaisReceitas = useMemo(() => {
    const lista: {
      parceiroNome: string
      contaId: string
      descricao: string
      setor: string
      origem: string
      valor: number
      percentualAplicado: number
      valorRepasseCalculado: number
    }[] = []

    conferenciaDadosParceiros.forEach((parc) => {
      ;(parc.itensDetalhados || []).forEach((it) => {
        if (
          filtroConferenciaOrigem === 'todas' ||
          it.origem === filtroConferenciaOrigem ||
          it.setor === filtroConferenciaOrigem
        ) {
          lista.push({
            parceiroNome: parc.parceiroNome,
            ...it,
          })
        }
      })
    })

    return lista
  }, [conferenciaDadosParceiros, filtroConferenciaOrigem])

  // Totais do Relatório de Conferência
  const totaisConferencia = useMemo(() => {
    const totalReceitas = conferenciaDadosParceiros.reduce((acc, p) => acc + p.receitasTotal, 0)
    const totalDespesas = conferenciaDespesas.reduce((acc, d) => acc + Number(d.valor || 0), 0)
    const totalLucro = totalReceitas - totalDespesas
    const totalRepasse = conferenciaDadosParceiros.reduce((acc, p) => acc + p.valorRepasse, 0)

    return {
      totalReceitas,
      totalDespesas,
      totalLucro,
      totalRepasse,
    }
  }, [conferenciaDadosParceiros, conferenciaDespesas])

  // Ações de Parceiro
  const handleNovoParceiro = () => {
    setParceiroEmEdicao(null)
    setModalParceiroAberto(true)
  }

  const handleEditarParceiro = (parceiro: ParceiroPrestacaoContas) => {
    setParceiroEmEdicao(parceiro)
    setModalParceiroAberto(true)
  }

  const handleSalvarParceiro = async (dados: ParceiroInput) => {
    try {
      if (parceiroEmEdicao) {
        await parceirosService.atualizar(parceiroEmEdicao.id, dados)
        toast({
          title: 'Parceiro atualizado',
          description: `Configurações de "${dados.nome}" atualizadas com sucesso.`,
        })
      } else {
        await parceirosService.criar(dados)
        toast({
          title: 'Parceiro cadastrado',
          description: `Parceiro "${dados.nome}" adicionado com sucesso.`,
        })
      }
      await carregarDados()
    } catch (err) {
      console.error(err)
      const msgAmigavel = formatarMensagemErroPt(
        err,
        parceiroEmEdicao ? 'atualizar o parceiro' : 'cadastrar o parceiro',
      )
      toast({
        title: 'Erro ao salvar parceiro',
        description: msgAmigavel || (err instanceof Error ? err.message : 'Falha ao salvar dados.'),
        variant: 'destructive',
      })
      throw err
    }
  }

  const handleConfirmarExclusaoParceiro = async () => {
    if (!parceiroParaExcluir) return
    try {
      await parceirosService.excluir(parceiroParaExcluir.id, parceiroParaExcluir.nome)
      toast({
        title: 'Parceiro removido',
        description: `O parceiro "${parceiroParaExcluir.nome}" foi removido do sistema.`,
      })
      setParceiroParaExcluir(null)
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao remover parceiro',
        description: 'Não foi possível excluir o parceiro.',
        variant: 'destructive',
      })
    }
  }

  // Ações de Fechamento
  const handleConfirmarFechamento = async (dados: {
    dataVencimento: string
    observacao: string
  }) => {
    try {
      await prestacaoContasService.confirmarFechamento({
        mesReferencia: selectedMonth,
        dataVencimentoContas: dados.dataVencimento,
        itensDetalhamento: apuracaoAoVivoCompleta.itens,
        observacao: dados.observacao,
        usuario: user ? { id: user.id, nome: user.name } : undefined,
      })

      toast({
        title: 'Fechamento confirmado com sucesso!',
        description: `Contas a pagar geradas para os parceiros com vencimento em ${formatarData(dados.dataVencimento)}.`,
      })
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro no fechamento',
        description: err instanceof Error ? err.message : 'Falha ao oficializar o fechamento.',
        variant: 'destructive',
      })
      throw err
    }
  }

  const handleConfirmarEstorno = async () => {
    if (!fechamentoParaEstornar) return
    setEstornando(true)
    try {
      await prestacaoContasService.estornarFechamento(
        fechamentoParaEstornar.id,
        'Estorno solicitado pelo usuário na tela de Prestação de Contas',
      )
      toast({
        title: 'Fechamento estornado/reaberto',
        description:
          'As contas a pagar geradas foram removidas e o mês está reaberto para novos cálculos.',
      })
      setFechamentoParaEstornar(null)
      await carregarDados()
    } catch (err) {
      console.error(err)
      toast({
        title: 'Erro ao estornar',
        description: 'Não foi possível estornar o fechamento.',
        variant: 'destructive',
      })
    } finally {
      setEstornando(false)
    }
  }

  const [anoAtual, mesAtualNum] = selectedMonth.split('-')
  const mesAtualFormatado = `${mesAtualNum}/${anoAtual}`

  return (
    <div className="space-y-6 pb-12">
      {/* CABEÇALHO DO MÓDULO */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#222736]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 shadow-sm">
              <Handshake className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-100">
                Prestação de Contas
              </h1>
              <p className="text-xs text-slate-400">
                Repasse aos parceiros com regras configuráveis e fechamento mensal com geração de
                contas a pagar.
              </p>
            </div>
          </div>
        </div>

        {/* Seletor de Mês e Ação Rápida */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-[#151821] px-3 py-1.5 rounded-lg border border-[#222736] shadow-sm">
            <Calendar className="h-4 w-4 text-[#D4AF37]" />
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="border-0 shadow-none h-7 px-1 text-xs font-semibold text-slate-200 bg-transparent focus:ring-0">
                <SelectValue placeholder="Selecione o mês" />
              </SelectTrigger>
              <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                {monthOptions.map((opt) => (
                  <SelectItem
                    key={opt.value}
                    value={opt.value}
                    className="text-xs text-slate-200 focus:bg-[#222736] focus:text-[#D4AF37]"
                  >
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            size="sm"
            onClick={handleNovoParceiro}
            className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1.5 shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Parceiro
          </Button>
        </div>
      </div>

      {/* TABS NAVEGAÇÃO INTERNA */}
      <Tabs value={tabAtiva} onValueChange={setTabAtiva} className="space-y-6">
        <TabsList className="bg-[#151821] p-1 border border-[#222736]">
          <TabsTrigger
            value="fechamento"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <Scale className="h-3.5 w-3.5" />
            Fechamento Mensal ({mesAtualFormatado})
          </TabsTrigger>
          <TabsTrigger
            value="receitas_parceiro"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <Percent className="h-3.5 w-3.5" />
            Seleção & Percentuais por Parceiro
          </TabsTrigger>
          <TabsTrigger
            value="conferencia"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <Scale className="h-3.5 w-3.5" />
            Relatório de Conferência (Lado a Lado)
          </TabsTrigger>
          <TabsTrigger
            value="relatorios"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <FileText className="h-3.5 w-3.5" />
            Relatórios Detalhados
          </TabsTrigger>
          <TabsTrigger
            value="parceiros"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <Users className="h-3.5 w-3.5" />
            Parceiros Cadastrados ({parceiros.length})
          </TabsTrigger>
          <TabsTrigger
            value="historico"
            className="text-xs gap-1.5 font-semibold text-slate-400 data-[state=active]:bg-[#222736] data-[state=active]:text-[#D4AF37]"
          >
            <Clock className="h-3.5 w-3.5" />
            Histórico de Fechamentos ({fechamentos.length})
          </TabsTrigger>
        </TabsList>

        {/* ========================================================= */}
        {/* ABA 1: FECHAMENTO MENSAL */}
        {/* ========================================================= */}
        <TabsContent value="fechamento" className="space-y-6">
          {/* BARRA DE FILTROS: SETOR & SUBSETOR */}
          <div className="p-3.5 sm:p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-slate-300 flex items-center gap-1.5 uppercase tracking-wider">
                <Filter className="h-3.5 w-3.5 text-[#D4AF37]" />
                Filtrar Apuração:
              </span>

              {/* Popover de Filtros de Setor e Subsetor */}
              <FiltroSetorSubsetorPopover
                setoresDisponiveis={setoresLista}
                obterSubdivisoesDoSetor={obterSubdivisoesDoSetor}
                obterNomeSetor={obterNomeSetor}
                obterCorSetor={obterCorSetor}
                origensLançamentosExtras={origensLançamentosExtras}
                valor={filtroSetoresSubsetores}
                onChange={setFiltroSetoresSubsetores}
              />

              {temFiltroAtivo && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setFiltroSetoresSubsetores({ setores: [], subsetores: [] })}
                  className="h-8 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10 px-2 gap-1"
                >
                  <RotateCcw className="h-3 w-3" />
                  Limpar filtros
                </Button>
              )}
            </div>

            {/* Badges dos filtros aplicados */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {temFiltroAtivo ? (
                <>
                  <span className="text-[11px] text-slate-400 font-medium">Filtrando:</span>
                  {filtroSetoresSubsetores.setores.map((sId) => (
                    <Badge
                      key={sId}
                      variant="secondary"
                      className="bg-sky-500/10 text-sky-400 border border-sky-500/30 text-[11px] font-semibold gap-1 pr-1.5"
                    >
                      <span>Setor: {getNomeSetor(sId)}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFiltroSetoresSubsetores((prev) => ({
                            ...prev,
                            setores: prev.setores.filter((id) => id !== sId),
                          }))
                        }
                        className="hover:text-rose-400 ml-0.5"
                        title="Remover este setor do filtro"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </Badge>
                  ))}
                  {filtroSetoresSubsetores.subsetores.map((sub) => (
                    <Badge
                      key={sub}
                      variant="secondary"
                      className="bg-amber-500/10 text-amber-300 border border-amber-500/30 text-[11px] font-semibold gap-1 pr-1.5"
                    >
                      <span>Sub: {sub}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setFiltroSetoresSubsetores((prev) => ({
                            ...prev,
                            subsetores: prev.subsetores.filter((s) => s !== sub),
                          }))
                        }
                        className="hover:text-rose-400 ml-0.5"
                        title="Remover este subsetor do filtro"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </Badge>
                  ))}
                </>
              ) : (
                <span className="text-[11px] text-slate-500 italic">
                  Visualizando apuração global (todos os setores e subsetores)
                </span>
              )}
            </div>
          </div>

          {/* Status do Mês */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm gap-4">
            <div className="flex items-center gap-3">
              {fechamentoMesAtual ? (
                <div className="p-2.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              ) : (
                <div className="p-2.5 rounded-full bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <Clock className="h-5 w-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-200">
                    Status do Mês de {mesAtualFormatado}
                  </h3>
                  {fechamentoMesAtual ? (
                    <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] uppercase font-bold">
                      Fechamento Confirmado
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-sky-500/30 text-sky-400 bg-sky-500/10 text-[10px] uppercase font-bold"
                    >
                      Em Apuração (Aberto)
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {fechamentoMesAtual
                    ? `Confirmado em ${formatarDataHora(fechamentoMesAtual.data_fechamento)} por ${fechamentoMesAtual.fechado_por_nome || 'Administrador'}. Valores congelados em snapshot histórico.`
                    : 'Cálculo atualizado em tempo real com base nos lançamentos financeiros cadastrados neste mês.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {fechamentoMesAtual ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFechamentoParaEstornar(fechamentoMesAtual)}
                  className="h-9 text-xs text-rose-400 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reabrir / Estornar Fechamento
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => setModalConfirmarAberto(true)}
                  disabled={itensExibicaoFechamento.length === 0}
                  className="h-9 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Fechamento de {mesAtualFormatado}
                </Button>
              )}
            </div>
          </div>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="bg-[#151821] border border-[#222736] rounded-xl p-4 shadow-sm">
              <CardContent className="p-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Total Repasses do Mês
                  </span>
                  <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums font-mono text-[#D4AF37]">
                    {formatarMoeda(totalRepasseExibicao)}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    {fechamentoMesAtual ? 'Valores repassados' : 'A pagar aos parceiros'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-[#151821] border border-[#222736] rounded-xl p-4 shadow-sm">
              <CardContent className="p-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Receitas dos Parceiros
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums font-mono text-emerald-400">
                    {formatarMoeda(totalReceitasExibicao)}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    {temFiltroAtivo
                      ? 'Receitas dos setores/subsetores filtrados'
                      : 'Soma de receitas dos setores vinculados'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-[#151821] border border-[#222736] rounded-xl p-4 shadow-sm">
              <CardContent className="p-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Despesas Vinculadas
                  </span>
                  <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                    <TrendingDown className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums font-mono text-rose-400">
                    {formatarMoeda(totalDespesasExibicao)}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">
                    {temFiltroAtivo
                      ? 'Despesas dos setores/subsetores filtrados'
                      : 'Despesas dos setores (base lucro)'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-[#151821] border border-[#222736] rounded-xl p-4 shadow-sm">
              <CardContent className="p-0">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Parceiros Ativos
                  </span>
                  <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    <Users className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl sm:text-3xl font-extrabold tabular-nums font-mono text-slate-100">
                    {itensExibicaoFechamento.length}
                  </span>
                  <p className="text-xs text-slate-400 mt-1">Parceiros apurados no mês</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ========================================================= */}
          {/* RESUMO POR SETOR NO RESULTADO FILTRADO (ITEM 3) */}
          {/* ========================================================= */}
          <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[#222736] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    Resumo por Setor {temFiltroAtivo ? '(Filtrado)' : '(Consolidado Geral)'}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Cruzamento direto de receitas × despesas de cada setor no mês de{' '}
                    {mesAtualFormatado}.
                  </p>
                </div>
              </div>

              {resumoSetoresExibicao.length > 0 && (
                <Badge
                  variant="outline"
                  className="text-xs bg-[#0B0C11] text-slate-300 border-[#222736]"
                >
                  {resumoSetoresExibicao.length} setor(es) no resultado
                </Badge>
              )}
            </div>

            {resumoSetoresExibicao.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-400 italic">
                Nenhum lançamento de receita ou despesa encontrado para os setores/subsetores
                selecionados em {mesAtualFormatado}.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[700px]">
                  <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 uppercase tracking-wide text-[10px]/[11px]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Setor</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Total Receita</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Total Despesa</th>
                      <th className="py-2.5 px-4 font-semibold text-right">
                        Saldo / Lucro do Setor
                      </th>
                      <th className="py-2.5 px-4 font-semibold text-center">Margem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222736]">
                    {resumoSetoresExibicao.map((item) => {
                      const ehPositivo = item.saldoLucro > 0
                      const ehZero = item.saldoLucro === 0
                      const margem =
                        item.totalReceitas > 0
                          ? Math.round((item.saldoLucro / item.totalReceitas) * 100)
                          : 0

                      return (
                        <tr key={item.setor} className="hover:bg-[#11131B]/50 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-100">
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="secondary"
                                className="text-xs font-semibold bg-[#0B0C11] text-slate-200 border border-[#222736]"
                              >
                                {getNomeSetor(item.setor)}
                              </Badge>
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({item.quantidadeReceitas} rec / {item.quantidadeDespesas} desp)
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-emerald-400 tabular-nums">
                            {formatarMoeda(item.totalReceitas)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold text-rose-400 tabular-nums">
                            {formatarMoeda(item.totalDespesas)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold tabular-nums">
                            <span
                              className={
                                ehPositivo
                                  ? 'text-emerald-400 font-extrabold'
                                  : ehZero
                                    ? 'text-slate-400'
                                    : 'text-rose-400 font-extrabold'
                              }
                            >
                              {formatarMoeda(item.saldoLucro)}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-bold ${
                                ehPositivo
                                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                  : ehZero
                                    ? 'bg-slate-500/10 text-slate-400 border-[#222736]'
                                    : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                              }`}
                            >
                              {ehPositivo ? `+${margem}%` : `${margem}%`}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300 text-[11px]">
                    <tr>
                      <td className="py-2.5 px-4 uppercase font-semibold text-slate-400">
                        Total Consolidado dos Setores:
                      </td>
                      <td className="py-2.5 px-4 text-right text-emerald-400 font-mono font-bold tabular-nums">
                        {formatarMoeda(
                          resumoSetoresExibicao.reduce((acc, it) => acc + it.totalReceitas, 0),
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-rose-400 font-mono font-bold tabular-nums">
                        {formatarMoeda(
                          resumoSetoresExibicao.reduce((acc, it) => acc + it.totalDespesas, 0),
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-100 font-mono font-black tabular-nums">
                        {formatarMoeda(
                          resumoSetoresExibicao.reduce((acc, it) => acc + it.saldoLucro, 0),
                        )}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>

          {/* TABELA DETALHAMENTO POR PARCEIRO */}
          <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden">
            <div className="p-4 border-b border-[#222736] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-100">
                  Detalhamento de Apuração por Parceiro
                </h3>
                <p className="text-xs text-slate-400">
                  Valores calculados estritamente conforme a base de cálculo configurada para cada
                  parceiro.
                </p>
              </div>

              {fechamentoMesAtual && (
                <Badge
                  variant="outline"
                  className="text-xs bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                >
                  <Check className="h-3 w-3 mr-1" /> Contas a pagar já geradas
                </Badge>
              )}
            </div>

            {itensExibicaoFechamento.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="h-8 w-8 text-slate-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-300">Nenhum parceiro configurado</p>
                <p className="text-xs text-slate-500 mt-1">
                  Cadastre um parceiro na aba "Parceiros Cadastrados" para calcular o fechamento.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left min-w-[850px]">
                  <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 uppercase tracking-wide text-[10px]/[11px]">
                    <tr>
                      <th className="py-3 px-4 font-semibold">Parceiro</th>
                      <th className="py-3 px-4 font-semibold">Regra / Base</th>
                      <th className="py-3 px-4 font-semibold">Setores & Origens</th>
                      <th className="py-3 px-4 font-semibold text-right">Receita Período</th>
                      <th className="py-3 px-4 font-semibold text-right">Despesa Período</th>
                      <th className="py-3 px-4 font-semibold text-right">Lucro Apurado</th>
                      <th className="py-3 px-4 font-semibold text-right">% Repasse</th>
                      <th className="py-3 px-4 font-semibold text-right">Valor Repasse</th>
                      <th className="py-3 px-4 font-semibold text-center">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#222736]">
                    {itensExibicaoFechamento.map((item) => {
                      const ehLucro = item.baseCalculo === 'lucro'
                      return (
                        <tr
                          key={item.parceiroId}
                          className="hover:bg-[#11131B]/50 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-slate-100 whitespace-nowrap">
                            {item.parceiroNome}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold uppercase ${
                                ehLucro
                                  ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                  : 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                              }`}
                            >
                              {ehLucro ? 'Base Lucro' : 'Base Receita'}
                            </Badge>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap gap-1 max-w-xs">
                              {item.setores?.map((s) => (
                                <Badge
                                  key={s}
                                  variant="secondary"
                                  className="text-[10px] bg-[#0B0C11] text-slate-300 border border-[#222736] font-medium"
                                >
                                  {getNomeSetor(s)}
                                </Badge>
                              ))}
                              {item.subsetores && item.subsetores.length > 0 && (
                                <span className="text-[10px] text-amber-300 font-semibold bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/30">
                                  Restrito a: {item.subsetores.join(', ')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-emerald-400 tabular-nums whitespace-nowrap">
                            {formatarMoeda(item.receitasTotal)}
                            <span className="block text-[10px] text-slate-500 font-normal">
                              {item.quantidadeReceitas} lançamento(s)
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap">
                            {ehLucro ? (
                              <>
                                <span className="text-rose-400">
                                  {formatarMoeda(item.despesasTotal)}
                                </span>
                                <span className="block text-[10px] text-slate-500 font-normal">
                                  {item.quantidadeDespesas} lançamento(s)
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-500 text-[11px] italic font-normal">
                                Ignoradas (Base Receita)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold tabular-nums whitespace-nowrap">
                            {ehLucro ? (
                              <span
                                className={
                                  item.lucroCalculado < 0 ? 'text-rose-400' : 'text-slate-100'
                                }
                              >
                                {formatarMoeda(item.lucroCalculado)}
                              </span>
                            ) : (
                              <span className="text-slate-500 text-[11px] font-normal">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-200 tabular-nums whitespace-nowrap">
                            {item.percentual}%
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold text-[#D4AF37] tabular-nums font-mono text-sm whitespace-nowrap">
                            {formatarMoeda(item.valorRepasse)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {item.valorRepasse > 0 ? (
                              <Badge
                                variant="outline"
                                className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold"
                              >
                                A Repassar
                              </Badge>
                            ) : item.lucroNegativo ? (
                              <Badge
                                variant="outline"
                                className="bg-rose-500/10 text-rose-400 border border-rose-500/30 text-[10px] font-semibold"
                              >
                                Lucro Negativo (R$ 0)
                              </Badge>
                            ) : (
                              <Badge
                                variant="outline"
                                className="text-slate-500 border-[#222736] bg-[#0B0C11] text-[10px]"
                              >
                                Sem Repasse
                              </Badge>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300">
                    <tr>
                      <td
                        colSpan={7}
                        className="py-3 px-4 text-right uppercase text-[11px] text-slate-400"
                      >
                        Total Geral dos Repasses a Confirmar:
                      </td>
                      <td className="py-3 px-4 text-right text-base font-black text-[#D4AF37] font-mono tabular-nums">
                        {formatarMoeda(totalRepasseExibicao)}
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </TabsContent>

        {/* ========================================================= */}
        {/* ABA 2: SELEÇÃO & PERCENTUAIS POR PARCEIRO */}
        {/* ========================================================= */}
        <TabsContent value="receitas_parceiro" className="space-y-6">
          {/* Card de Filtros e Seleção do Parceiro */}
          <div className="p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                  <Percent className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    Seleção de Receitas e Percentuais por Parceiro
                  </h3>
                  <p className="text-xs text-slate-400">
                    Escolha o parceiro (Adão ou Jael) para visualizar e marcar as receitas que
                    entram na apuração, definir percentuais individuais ou aplicar em lote.
                  </p>
                </div>
              </div>

              {/* Seletor de Parceiro */}
              <div className="flex items-center gap-2">
                <Label className="text-xs font-semibold text-slate-300 whitespace-nowrap">
                  Parceiro:
                </Label>
                <Select
                  value={parceiroSelecionadoId}
                  onValueChange={(val) => {
                    setParceiroSelecionadoId(val)
                    setFiltroOrigemReceita('todas')
                    setPercentualLoteInput('')
                    setPercentuaisLocais({})
                  }}
                >
                  <SelectTrigger className="w-[220px] h-9 text-xs font-semibold text-slate-200 bg-[#0B0C11] border-[#222736] focus:border-[#D4AF37]">
                    <SelectValue placeholder="Selecione o parceiro..." />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    <SelectItem value="todos" className="text-xs text-slate-400">
                      -- Selecione um Parceiro --
                    </SelectItem>
                    {parceiros.map((p) => (
                      <SelectItem
                        key={p.id}
                        value={p.id}
                        className="text-xs font-medium text-slate-200 focus:bg-[#222736] focus:text-[#D4AF37]"
                      >
                        {p.nome} ({p.percentual}%)
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Banner explicativo conforme o parceiro selecionado */}
            {parceiroSelecionado && (
              <div className="p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#0B0C11] border-[#222736]">
                <div className="flex items-center gap-2.5">
                  <div className="p-1.5 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    <Info className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="font-bold text-slate-200">
                      Regra de Apuração: {parceiroSelecionado.nome} (
                      {parceiroSelecionado.percentual}% padrão)
                    </span>
                    <p className="text-slate-400 text-[11px] mt-0.5">
                      {ehJael ? (
                        <>
                          <strong className="text-emerald-400">Jael (Base Receita):</strong> Somente
                          receitas de matrículas e mensalidades do Curso de Inglês (setor Cursos e
                          Treinamentos). Despesas são desconsideradas.
                        </>
                      ) : ehAdao ? (
                        <>
                          <strong className="text-[#D4AF37]">Adão (Base Lucro):</strong> Seleção
                          livre das receitas que entram no cálculo (serviços contábeis,
                          certificados), com suporte a percentuais individuais por receita.
                        </>
                      ) : (
                        <>
                          Base de cálculo:{' '}
                          <strong className="uppercase text-[#D4AF37]">
                            {parceiroSelecionado.base_calculo}
                          </strong>
                          . Setores:{' '}
                          {(parceiroSelecionado.setores || []).map(getNomeSetor).join(', ') ||
                            'Geral'}
                          .
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Filtro específico de Origem conforme o perfil */}
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-semibold text-slate-400">Filtrar Origem:</span>
                  <Select value={filtroOrigemReceita} onValueChange={setFiltroOrigemReceita}>
                    <SelectTrigger className="w-[170px] h-8 text-xs bg-[#151821] border-[#222736] text-slate-200">
                      <SelectValue placeholder="Todas origens" />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                      <SelectItem value="todas" className="text-xs">
                        Todas as Receitas
                      </SelectItem>
                      {ehJael ? (
                        <>
                          <SelectItem value="matriculas" className="text-xs">
                            Apenas Matrículas
                          </SelectItem>
                          <SelectItem value="mensalidades" className="text-xs">
                            Apenas Mensalidades
                          </SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="contabil" className="text-xs">
                            Setor Contábil
                          </SelectItem>
                          <SelectItem value="servicos_contabeis" className="text-xs">
                            Serviços Contábeis
                          </SelectItem>
                          <SelectItem value="honorarios" className="text-xs">
                            Honorários
                          </SelectItem>
                          <SelectItem value="consultoria" className="text-xs">
                            Consultoria
                          </SelectItem>
                          <SelectItem value="certificado" className="text-xs">
                            Certificado Digital
                          </SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
          </div>

          {!parceiroSelecionado ? (
            <div className="p-12 text-center bg-[#151821] rounded-xl border border-[#222736]">
              <Users className="h-8 w-8 text-slate-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">Nenhum parceiro selecionado</p>
              <p className="text-xs text-slate-500 mt-1">
                Selecione Adão ou Jael no campo acima para carregar as receitas e definir os
                percentuais.
              </p>
            </div>
          ) : (
            <>
              {/* Barra de Ações em Lote e Resumo de Totais do Parceiro */}
              <div className="p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                {/* Ações em Lote */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="flex items-center gap-1.5 mr-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        const todasIds = receitasElegiveisParceiro.map((r) => r.id)
                        const todasMarcadas =
                          todasIds.length > 0 &&
                          todasIds.every((id) => receitasSelecionadasIds.includes(id))
                        if (todasMarcadas) {
                          setReceitasSelecionadasIds([])
                        } else {
                          setReceitasSelecionadasIds(todasIds)
                        }
                      }}
                      className="h-8 text-xs font-semibold gap-1.5 bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#11131B]"
                    >
                      {receitasElegiveisParceiro.length > 0 &&
                      receitasElegiveisParceiro.every((r) =>
                        receitasSelecionadasIds.includes(r.id),
                      ) ? (
                        <>
                          <CheckSquare className="h-3.5 w-3.5 text-[#D4AF37]" />
                          Desmarcar Todas
                        </>
                      ) : (
                        <>
                          <Square className="h-3.5 w-3.5 text-slate-400" />
                          Marcar Todas ({receitasElegiveisParceiro.length})
                        </>
                      )}
                    </Button>
                    <span className="text-xs text-slate-400">
                      <strong className="text-slate-200">{receitasSelecionadasIds.length}</strong>{' '}
                      de {receitasElegiveisParceiro.length} selecionada(s)
                    </span>
                  </div>

                  {/* Campo de Aplicação de Percentual em Lote */}
                  {user?.role === 'admin' && (
                    <div className="flex items-center gap-1.5 bg-[#0B0C11] p-1 rounded-lg border border-[#222736]">
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        placeholder="% Lote"
                        value={percentualLoteInput}
                        onChange={(e) => setPercentualLoteInput(e.target.value)}
                        className="w-20 h-7 text-xs bg-[#151821] border-[#222736] text-slate-100 text-center font-bold focus:border-[#D4AF37]"
                      />
                      <Button
                        size="sm"
                        onClick={handleAplicarPercentualEmLote}
                        disabled={salvandoPercentuais || receitasSelecionadasIds.length === 0}
                        className="h-7 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1 px-2.5"
                      >
                        {salvandoPercentuais ? (
                          'Aplicando...'
                        ) : (
                          <>
                            <Sparkle className="h-3 w-3" />
                            Aplicar em Lote
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>

                {/* Mini-Card com Valor Total Calculado para o Parceiro */}
                {calculoParceiroSelecionado && (
                  <div className="flex items-center gap-4 bg-[#0B0C11] border border-[#222736] px-3.5 py-2 rounded-xl">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Receitas ({calculoParceiroSelecionado.quantidadeReceitas})
                      </span>
                      <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">
                        {formatarMoeda(calculoParceiroSelecionado.receitasTotal)}
                      </span>
                    </div>
                    {calculoParceiroSelecionado.baseCalculo === 'lucro' && (
                      <>
                        <div className="h-8 w-px bg-[#222736]"></div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            Despesas Deduzidas
                          </span>
                          <span className="text-sm font-bold text-rose-400 font-mono tabular-nums">
                            {formatarMoeda(calculoParceiroSelecionado.despesasTotal)}
                          </span>
                        </div>
                        <div className="h-8 w-px bg-[#222736]"></div>
                        <div>
                          <span className="text-[10px] uppercase font-bold text-slate-400 block">
                            Lucro Apurado
                          </span>
                          <span className="text-sm font-bold text-slate-100 font-mono tabular-nums">
                            {formatarMoeda(calculoParceiroSelecionado.lucroCalculado)}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="h-8 w-px bg-[#222736]"></div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Repasse Estimado ({parceiroSelecionado.nome})
                      </span>
                      <span className="text-lg font-black text-[#D4AF37] font-mono tabular-nums">
                        {formatarMoeda(calculoParceiroSelecionado.valorRepasse)}
                      </span>
                    </div>
                  </div>
                )}
              </div>
              {/* ÁREA EXCLUSIVA DE LANÇAMENTO DE DESPESAS (ADÃO) */}
              {ehAdao && (
                <div className="space-y-4">
                  {/* Card do Formulário de Lançamento de Despesa */}
                  <Card className="border border-[#222736] shadow-sm bg-[#151821]">
                    <CardHeader className="p-4 pb-3 border-b border-[#222736] flex flex-row items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                          <TrendingDown className="h-4 w-4" />
                        </div>
                        <div>
                          <CardTitle className="text-sm font-bold text-slate-100">
                            {despesaEmEdicao
                              ? 'Editar Despesa'
                              : 'Lançar Despesa da Prestação de Contas'}{' '}
                            — Adão
                          </CardTitle>
                          <p className="text-xs text-slate-400">
                            Lance guias, taxas e custos de certificado digital vinculados a este
                            período. Essas despesas são deduzidas das receitas selecionadas para
                            apuração do lucro.
                          </p>
                        </div>
                      </div>
                      {despesaEmEdicao && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={handleCancelarEdicaoDespesa}
                          className="text-xs text-slate-400 hover:text-slate-200 hover:bg-[#222736]"
                        >
                          Cancelar edição
                        </Button>
                      )}
                    </CardHeader>
                    <CardContent className="p-4">
                      <form
                        onSubmit={handleSalvarDespesaPrestacao}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
                      >
                        <div className="lg:col-span-2">
                          <Label className="text-xs font-semibold text-slate-300">
                            Descrição da Despesa *
                          </Label>
                          <Input
                            type="text"
                            placeholder="Ex: Guia DAE / Taxa Junta / Certificado A1"
                            value={descricaoDespesa}
                            onChange={(e) => setDescricaoDespesa(e.target.value)}
                            className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 mt-1 focus:border-[#D4AF37]"
                            required
                          />
                        </div>

                        <div>
                          <Label className="text-xs font-semibold text-slate-300">
                            Categoria *
                          </Label>
                          <Select
                            value={categoriaDespesa}
                            onValueChange={(val) =>
                              setCategoriaDespesa(val as CategoriaDespesaPrestacao)
                            }
                          >
                            <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 mt-1 focus:border-[#D4AF37]">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                              <SelectItem
                                value="guia"
                                className="text-xs font-medium focus:bg-[#222736]"
                              >
                                Guia
                              </SelectItem>
                              <SelectItem
                                value="taxa"
                                className="text-xs font-medium focus:bg-[#222736]"
                              >
                                Taxa
                              </SelectItem>
                              <SelectItem
                                value="certificado_digital"
                                className="text-xs font-medium focus:bg-[#222736]"
                              >
                                Certificado Digital
                              </SelectItem>
                              <SelectItem
                                value="outros"
                                className="text-xs font-medium focus:bg-[#222736]"
                              >
                                Outros
                              </SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <Label className="text-xs font-semibold text-slate-300">
                            Valor (R$) *
                          </Label>
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            placeholder="0,00"
                            value={valorDespesa}
                            onChange={(e) => setValorDespesa(e.target.value)}
                            className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-rose-400 mt-1 font-bold font-mono focus:border-[#D4AF37]"
                            required
                          />
                        </div>

                        <div>
                          <Label className="text-xs font-semibold text-slate-300">Data *</Label>
                          <Input
                            type="date"
                            value={dataDespesa}
                            onChange={(e) => setDataDespesa(e.target.value)}
                            className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 mt-1 focus:border-[#D4AF37]"
                            required
                          />
                        </div>

                        <div className="lg:col-span-4">
                          <Label className="text-xs font-semibold text-slate-300">
                            Observação (Opcional)
                          </Label>
                          <Input
                            type="text"
                            placeholder="Detalhes adicionais, comprovante ou número da guia"
                            value={obsDespesa}
                            onChange={(e) => setObsDespesa(e.target.value)}
                            className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 mt-1 focus:border-[#D4AF37]"
                          />
                        </div>

                        <div>
                          <Button
                            type="submit"
                            disabled={salvandoDespesa}
                            className="w-full h-8 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1.5 shadow-sm"
                          >
                            {despesaEmEdicao ? (
                              <>
                                <Check className="h-3.5 w-3.5" />
                                Salvar Alterações
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Adicionar Despesa
                              </>
                            )}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>

                  {/* Tabela de Despesas Lançadas do Adão */}
                  <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden">
                    <div className="p-3.5 border-b border-[#222736] flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-100">
                          Despesas Lançadas no Período ({despesasAdaoMes.length})
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] bg-rose-500/10 text-rose-400 border-rose-500/30 font-bold font-mono tabular-nums"
                        >
                          Total: {formatarMoeda(totalDespesasAdaoMes)}
                        </Badge>
                      </div>
                      <span className="text-[11px] text-slate-400 italic">
                        Vinculadas exclusivamente à prestação de contas do Adão
                      </span>
                    </div>

                    {despesasAdaoMes.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500 italic">
                        Nenhuma despesa lançada para o Adão neste mês. Utilize o formulário acima
                        para lançar guias, taxas ou certificados.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-[#11131B] text-slate-400 uppercase tracking-wider text-[10px]/[11px] border-b border-[#222736]">
                            <tr>
                              <th className="py-2.5 px-3 font-semibold">Data</th>
                              <th className="py-2.5 px-3 font-semibold">Descrição</th>
                              <th className="py-2.5 px-3 font-semibold">Categoria</th>
                              <th className="py-2.5 px-3 font-semibold">Observação</th>
                              <th className="py-2.5 px-3 font-semibold text-right">Valor (R$)</th>
                              <th className="py-2.5 px-3 font-semibold text-center w-20">Ações</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#222736]">
                            {despesasAdaoMes.map((d) => (
                              <tr key={d.id} className="hover:bg-[#11131B]/50 transition-colors">
                                <td className="py-2 px-3 whitespace-nowrap text-slate-400">
                                  {d.data ? formatarData(d.data) : '—'}
                                </td>
                                <td className="py-2 px-3 font-semibold text-slate-200">
                                  {d.descricao}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <Badge
                                    variant="outline"
                                    className={`text-[10px] uppercase font-bold ${
                                      d.categoria === 'guia'
                                        ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                                        : d.categoria === 'taxa'
                                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                          : d.categoria === 'certificado_digital'
                                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                            : 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                                    }`}
                                  >
                                    {d.categoria === 'certificado_digital'
                                      ? 'Certificado Digital'
                                      : d.categoria}
                                  </Badge>
                                </td>
                                <td className="py-2 px-3 text-slate-400">{d.observacao || '—'}</td>
                                <td className="py-2 px-3 text-right font-bold text-rose-400 whitespace-nowrap font-mono tabular-nums">
                                  {formatarMoeda(d.valor)}
                                </td>
                                <td className="py-2 px-3 text-center whitespace-nowrap">
                                  <div className="flex items-center justify-center gap-1">
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleIniciarEdicaoDespesa(d)}
                                      className="h-6 w-6 p-0 text-slate-400 hover:text-slate-100 hover:bg-[#222736]"
                                      title="Editar despesa"
                                    >
                                      <Pencil className="h-3 w-3" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() =>
                                        handleExcluirDespesaPrestacao(d.id, d.descricao)
                                      }
                                      className="h-6 w-6 p-0 text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                                      title="Excluir despesa"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                    </Button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300">
                            <tr>
                              <td
                                colSpan={4}
                                className="py-2.5 px-3 text-right uppercase text-[11px] text-slate-400"
                              >
                                Total de Despesas Lançadas (Adão):
                              </td>
                              <td className="py-2.5 px-3 text-right text-rose-400 font-mono font-bold tabular-nums">
                                {formatarMoeda(totalDespesasAdaoMes)}
                              </td>
                              <td></td>
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}
              {/* Tabela de Receitas Elegíveis com Seleção Individual e Percentual */}
              <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden">
                <div className="p-4 border-b border-[#222736] flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-bold text-slate-100">
                      Receitas do Mês de {mesAtualFormatado} — {parceiroSelecionado.nome}
                    </h4>
                    <p className="text-xs text-slate-400">
                      Marque a caixa para incluir/excluir a receita da apuração e altere o %
                      individual quando necessário.
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-xs font-semibold bg-[#0B0C11] text-slate-300 border-[#222736]"
                  >
                    {receitasElegiveisParceiro.length} receitas disponíveis
                  </Badge>
                </div>

                {receitasElegiveisParceiro.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 italic">
                    Nenhuma receita encontrada para os critérios deste parceiro no mês de{' '}
                    {mesAtualFormatado}.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 uppercase tracking-wider text-[10px]/[11px]">
                        <tr>
                          <th className="py-3 px-3 w-10 text-center font-semibold">
                            <input
                              type="checkbox"
                              checked={
                                receitasElegiveisParceiro.length > 0 &&
                                receitasElegiveisParceiro.every((r) =>
                                  receitasSelecionadasIds.includes(r.id),
                                )
                              }
                              onChange={() => {
                                const todasIds = receitasElegiveisParceiro.map((r) => r.id)
                                const todas = todasIds.every((id) =>
                                  receitasSelecionadasIds.includes(id),
                                )
                                setReceitasSelecionadasIds(todas ? [] : todasIds)
                              }}
                              className="rounded border-[#222736] bg-[#0B0C11] text-[#D4AF37] focus:ring-[#D4AF37] cursor-pointer"
                            />
                          </th>
                          <th className="py-3 px-3 font-semibold">Vencimento / Recebido</th>
                          <th className="py-3 px-3 font-semibold">Descrição da Receita</th>
                          <th className="py-3 px-3 font-semibold">Cliente / Origem</th>
                          <th className="py-3 px-3 font-semibold text-center">Situação</th>
                          <th className="py-3 px-3 font-semibold text-right">Valor Líquido</th>
                          <th className="py-3 px-3 font-semibold text-center w-36">
                            % Parceiro ({parceiroSelecionado.nome})
                          </th>
                          <th className="py-3 px-3 font-semibold text-right">
                            Repasse Desta Receita
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {receitasElegiveisParceiro.map((r) => {
                          const estaMarcada = receitasSelecionadasIds.includes(r.id)
                          const pct = obterPercentualConta(r)
                          const valorReceita =
                            r.status === 'recebido' &&
                            r.valor_recebido &&
                            Number(r.valor_recebido) > 0
                              ? Number(r.valor_recebido)
                              : Number(r.valor || 0)
                          const valorRepasseItem = estaMarcada ? (valorReceita * pct) / 100 : 0
                          const sub = extrairSubsetorReceita(r)

                          return (
                            <tr
                              key={r.id}
                              className={`transition-colors ${
                                estaMarcada
                                  ? 'hover:bg-[#11131B]/60'
                                  : 'bg-[#0B0C11]/40 text-slate-500 opacity-60'
                              }`}
                            >
                              {/* Checkbox de seleção */}
                              <td className="py-3 px-3 text-center">
                                <input
                                  type="checkbox"
                                  checked={estaMarcada}
                                  onChange={() => {
                                    setReceitasSelecionadasIds((prev) =>
                                      prev.includes(r.id)
                                        ? prev.filter((id) => id !== r.id)
                                        : [...prev, r.id],
                                    )
                                  }}
                                  className="rounded border-[#222736] bg-[#0B0C11] text-[#D4AF37] focus:ring-[#D4AF37] cursor-pointer"
                                />
                              </td>

                              {/* Data Vencimento */}
                              <td className="py-3 px-3 whitespace-nowrap">
                                <div className="font-semibold text-slate-200">
                                  {r.data_vencimento ? formatarData(r.data_vencimento) : '—'}
                                </div>
                                {r.data_recebimento && (
                                  <span className="text-[10px] text-emerald-400 block font-mono">
                                    Rec: {formatarData(r.data_recebimento)}
                                  </span>
                                )}
                              </td>

                              {/* Descrição */}
                              <td className="py-3 px-3 font-medium text-slate-100 max-w-xs">
                                <div>{r.descricao}</div>
                                {r.numero_documento && (
                                  <span className="text-[10px] text-slate-500 font-mono">
                                    Doc: {r.numero_documento}
                                  </span>
                                )}
                              </td>

                              {/* Cliente e Origem */}
                              <td className="py-3 px-3">
                                <div className="font-semibold text-slate-200">
                                  {r.expand?.cliente?.nome || 'Cliente não informado'}
                                </div>
                                <div className="flex items-center gap-1 mt-0.5">
                                  <Badge
                                    variant="secondary"
                                    className="text-[10px] bg-[#0B0C11] text-slate-300 border border-[#222736] py-0"
                                  >
                                    {getNomeSetor(r.setor)}
                                  </Badge>
                                  {sub && (
                                    <span className="text-[10px] text-amber-300 bg-amber-500/10 px-1 rounded border border-amber-500/30 font-semibold">
                                      {sub}
                                    </span>
                                  )}
                                </div>
                              </td>

                              {/* Situação */}
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                {r.status === 'recebido' ? (
                                  <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] font-semibold">
                                    Recebido
                                  </Badge>
                                ) : (
                                  <Badge
                                    variant="outline"
                                    className="text-amber-400 border-amber-500/30 bg-amber-500/10 text-[10px] font-semibold"
                                  >
                                    Pendente
                                  </Badge>
                                )}
                              </td>

                              {/* Valor da Receita */}
                              <td className="py-3 px-3 text-right font-bold text-slate-100 whitespace-nowrap font-mono tabular-nums">
                                {formatarMoeda(valorReceita)}
                              </td>

                              {/* Percentual Individual com Edição */}
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <div className="flex items-center justify-center gap-1">
                                  <Input
                                    type="number"
                                    min="0"
                                    max="100"
                                    step="0.5"
                                    disabled={user?.role !== 'admin'}
                                    value={
                                      percentuaisLocais[r.id] !== undefined
                                        ? percentuaisLocais[r.id]
                                        : pct
                                    }
                                    onChange={(e) => {
                                      const novoV = parseFloat(e.target.value)
                                      setPercentuaisLocais((prev) => ({
                                        ...prev,
                                        [r.id]: isNaN(novoV) ? 0 : novoV,
                                      }))
                                    }}
                                    className="w-16 h-7 text-xs text-center font-bold bg-[#0B0C11] border-[#222736] text-slate-100 focus:border-[#D4AF37]"
                                  />
                                  <span className="text-xs font-bold text-slate-400">%</span>
                                  {percentuaisLocais[r.id] !== undefined &&
                                    percentuaisLocais[r.id] !== pct && (
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          handleSalvarPercentualIndividual(
                                            r.id,
                                            percentuaisLocais[r.id],
                                          )
                                        }
                                        className="h-7 text-[10px] px-1.5 text-emerald-400 border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20"
                                        title="Salvar percentual desta receita"
                                      >
                                        <Check className="h-3 w-3" />
                                      </Button>
                                    )}
                                </div>
                              </td>

                              {/* Repasse Calculado Desta Receita */}
                              <td className="py-3 px-3 text-right font-bold text-emerald-400 whitespace-nowrap font-mono tabular-nums">
                                {estaMarcada ? (
                                  formatarMoeda(valorRepasseItem)
                                ) : (
                                  <span className="text-slate-500 font-normal italic font-sans">
                                    Desmarcada (R$ 0)
                                  </span>
                                )}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                      <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300 text-xs">
                        <tr>
                          <td
                            colSpan={5}
                            className="py-3 px-3 text-right uppercase text-[11px] text-slate-400"
                          >
                            Totais ({receitasSelecionadasIds.length} receitas selecionadas):
                          </td>
                          <td className="py-3 px-3 text-right text-emerald-400 font-mono font-bold tabular-nums">
                            {formatarMoeda(
                              receitasElegiveisParceiro
                                .filter((r) => receitasSelecionadasIds.includes(r.id))
                                .reduce(
                                  (acc, r) =>
                                    acc +
                                    (r.status === 'recebido' &&
                                    r.valor_recebido &&
                                    Number(r.valor_recebido) > 0
                                      ? Number(r.valor_recebido)
                                      : Number(r.valor || 0)),
                                  0,
                                ),
                            )}
                          </td>
                          <td></td>
                          <td className="py-3 px-3 text-right text-[#D4AF37] text-sm font-black font-mono tabular-nums">
                            {formatarMoeda(calculoParceiroSelecionado?.valorRepasse || 0)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </TabsContent>

        {/* ========================================================= */}
        {/* ABA DE CONFERÊNCIA LADO A LADO: RECEITAS VS DESPESAS */}
        {/* ========================================================= */}
        <TabsContent value="conferencia" className="space-y-6">
          {/* Barra de Filtros e Exportação do Relatório de Conferência */}
          <div className="p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                  <Scale className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-100">
                    Relatório de Conferência — Receitas vs. Despesas Lado a Lado
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Confronto minucioso entre as receitas selecionadas e as despesas deduzidas do
                    parceiro, com apuração de lucro e repasse.
                  </p>
                </div>
              </div>
            </div>

            {/* Filtros de Período e Parceiro */}
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400 font-medium">Parceiro:</span>
                <Select
                  value={filtroConferenciaParceiro}
                  onValueChange={setFiltroConferenciaParceiro}
                >
                  <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 min-w-[150px] focus:border-[#D4AF37]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    <SelectItem value="todos" className="text-xs font-semibold focus:bg-[#222736]">
                      Todos os Parceiros
                    </SelectItem>
                    {parceiros.map((p) => (
                      <SelectItem key={p.id} value={p.id} className="text-xs focus:bg-[#222736]">
                        {p.nome} ({p.base_calculo === 'lucro' ? 'Lucro' : 'Receita'})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400 font-medium">Período:</span>
                <Select value={selectedMonth} onValueChange={setSelectedMonth}>
                  <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-[#D4AF37] font-bold min-w-[130px] focus:border-[#D4AF37]">
                    <Calendar className="h-3.5 w-3.5 mr-1 text-[#D4AF37]" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    {monthOptions.map((m) => (
                      <SelectItem
                        key={m.value}
                        value={m.value}
                        className="text-xs focus:bg-[#222736]"
                      >
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-xs text-slate-400 font-medium">Origem:</span>
                <Select value={filtroConferenciaOrigem} onValueChange={setFiltroConferenciaOrigem}>
                  <SelectTrigger className="h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-200 min-w-[130px] focus:border-[#D4AF37]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-[#151821] border-[#222736] text-slate-200">
                    <SelectItem value="todas" className="text-xs focus:bg-[#222736]">
                      Todas as origens
                    </SelectItem>
                    {agrupamentoOrigensReceitas.map((grp, idx) => (
                      <SelectItem
                        key={idx}
                        value={grp.origem}
                        className="text-xs focus:bg-[#222736]"
                      >
                        {grp.origem}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Botões de Ação do Relatório */}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  try {
                    const linhasExport: Record<string, unknown>[] = []
                    // Linhas de Receitas
                    lancamentosIndividuaisReceitas.forEach((r) => {
                      linhasExport.push({
                        Tipo: 'RECEITA',
                        Parceiro: r.parceiroNome,
                        Data: '—',
                        Descrição: r.descricao,
                        'Setor / Categoria': r.setor,
                        'Origem / Observação': r.origem,
                        'Valor (R$)': r.valor,
                        '% Aplicado': `${r.percentualAplicado}%`,
                        'Repasse Calculado (R$)': r.valorRepasseCalculado,
                      })
                    })
                    // Linhas de Despesas
                    conferenciaDespesas.forEach((d) => {
                      linhasExport.push({
                        Tipo: 'DESPESA',
                        Parceiro: d.parceiro_identificador || 'Adão',
                        Data: d.data ? d.data.split('T')[0] : '—',
                        Descrição: d.descricao,
                        'Setor / Categoria': d.categoria,
                        'Origem / Observação': d.observacao || '—',
                        'Valor (R$)': -Math.abs(Number(d.valor || 0)),
                        '% Aplicado': 'Dedução 100%',
                        'Repasse Calculado (R$)': '—',
                      })
                    })

                    const ws = XLSX.utils.json_to_sheet(linhasExport)
                    const wb = XLSX.utils.book_new()
                    XLSX.utils.book_append_sheet(wb, ws, 'Conferencia')
                    XLSX.writeFile(wb, `conferencia_prestacao_${selectedMonth}.xlsx`)
                    toast({
                      title: 'Conferência Exportada',
                      description: 'Planilha de conferência gerada com sucesso.',
                    })
                  } catch (err) {
                    console.error(err)
                    toast({
                      title: 'Erro ao exportar',
                      description: 'Não foi possível gerar a planilha.',
                      variant: 'destructive',
                    })
                  }
                }}
                className="h-8 text-xs gap-1.5 bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#11131B]"
              >
                <FileDown className="h-3.5 w-3.5 text-emerald-400" />
                Excel
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await exportarRelatorioTabularPdf({
                      tituloRelatorio: `Relatório de Conferência de Prestação de Contas — Mês ${mesAtualFormatado}`,
                      subtitulo: `Confronto Receitas vs Despesas e Lucro Apurado — Emitido em ${new Date().toLocaleDateString('pt-BR')}`,
                      periodoStr: mesAtualFormatado,
                      emitente,
                      tabelaElementId: 'tabela-conferencia-lado-a-lado',
                      nomeArquivoBase: `conferencia_prestacao_${selectedMonth}`,
                      orientacao: 'landscape',
                    })
                    toast({
                      title: 'PDF de Conferência Gerado',
                      description: 'Arquivo gerado para visualização/impressão.',
                    })
                  } catch (err) {
                    console.error(err)
                    toast({
                      title: 'Erro ao gerar PDF',
                      description: 'Não foi possível exportar o PDF.',
                      variant: 'destructive',
                    })
                  }
                }}
                className="h-8 text-xs gap-1.5 bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#11131B]"
              >
                <Printer className="h-3.5 w-3.5 text-sky-400" />
                PDF
              </Button>
            </div>
          </div>

          {/* Cards com o Cálculo Completo da Conferência */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Total de Receitas
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalReceitas)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {lancamentosIndividuaisReceitas.length} lançamentos elegíveis
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Total de Despesas
                  </span>
                  <div className="p-2 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                    <TrendingDown className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-rose-400 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalDespesas)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {conferenciaDespesas.length} despesas lançadas no período
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Lucro Apurado (Confronto)
                  </span>
                  <div className="p-2 rounded-lg bg-sky-500/10 text-sky-400 border border-sky-500/20">
                    <Scale className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-slate-100 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalLucro)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">Receitas menos Despesas</p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[#D4AF37]/30 shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                    Repasse Final Apurado
                  </span>
                  <div className="p-2 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20">
                    <CheckCircle2 className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-[#D4AF37] font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalRepasse)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {filtroConferenciaParceiro !== 'todos'
                      ? 'Após aplicar percentual do parceiro'
                      : 'Total consolidado de todos os parceiros'}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* VISÃO LADO A LADO: COMPOSIÇÃO DE RECEITA vs DETALHAMENTO DE DESPESAS */}
          <div
            id="tabela-conferencia-lado-a-lado"
            className="grid grid-cols-1 lg:grid-cols-2 gap-6"
          >
            {/* COLUNA ESQUERDA: COMPOSIÇÃO DA RECEITA SELECIONADA */}
            <div className="space-y-4">
              <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden flex flex-col h-full">
                <div className="p-4 border-b border-[#222736] bg-[#11131B] flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                        <TrendingUp className="h-4 w-4" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-100">
                        1. Composição da Receita Selecionada
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Lançamentos individuais e agrupamento por origem/subsetor
                    </p>
                  </div>
                  <Badge className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 font-bold font-mono text-xs tabular-nums">
                    {formatarMoeda(totaisConferencia.totalReceitas)}
                  </Badge>
                </div>

                <div className="p-4 space-y-4 flex-1">
                  {/* Agrupamento por Origem / Subsetor */}
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Agrupamento por Origem / Serviço
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {agrupamentoOrigensReceitas.map((grp, i) => (
                        <div
                          key={i}
                          className="p-2.5 rounded-lg border border-[#222736] bg-[#0B0C11] flex items-center justify-between"
                        >
                          <div>
                            <span className="text-xs font-semibold text-slate-200 block">
                              {grp.origem}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {grp.qtd} {grp.qtd === 1 ? 'receita' : 'receitas'} •{' '}
                              {getNomeSetor(grp.setor)}
                            </span>
                          </div>
                          <span className="text-xs font-bold text-emerald-400 font-mono tabular-nums">
                            {formatarMoeda(grp.total)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Tabela dos Lançamentos Individuais de Receita */}
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Lançamentos Individuais ({lancamentosIndividuaisReceitas.length})
                    </span>
                    <div className="overflow-x-auto border border-[#222736] rounded-lg max-h-96 overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#11131B] text-slate-400 uppercase tracking-wider text-[10px]/[11px] sticky top-0 border-b border-[#222736]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Parceiro</th>
                            <th className="py-2 px-3 font-semibold">Descrição / Origem</th>
                            <th className="py-2 px-3 text-right font-semibold">Valor</th>
                            <th className="py-2 px-3 text-right font-semibold">%</th>
                            <th className="py-2 px-3 text-right font-semibold">Repasse</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#222736]">
                          {lancamentosIndividuaisReceitas.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-6 text-center text-slate-500 italic">
                                Nenhuma receita localizada para o filtro selecionado.
                              </td>
                            </tr>
                          ) : (
                            lancamentosIndividuaisReceitas.map((r, i) => (
                              <tr key={i} className="hover:bg-[#11131B]/50 transition-colors">
                                <td className="py-2 px-3 font-bold text-slate-200 whitespace-nowrap">
                                  {r.parceiroNome}
                                </td>
                                <td className="py-2 px-3">
                                  <div className="font-medium text-slate-100">{r.descricao}</div>
                                  <div className="text-[10px] text-slate-400">
                                    {r.origem || getNomeSetor(r.setor)}
                                  </div>
                                </td>
                                <td className="py-2 px-3 text-right font-medium text-emerald-400 whitespace-nowrap font-mono tabular-nums">
                                  {formatarMoeda(r.valor)}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold text-slate-300 whitespace-nowrap">
                                  {r.percentualAplicado}%
                                </td>
                                <td className="py-2 px-3 text-right font-black text-emerald-400 whitespace-nowrap font-mono tabular-nums">
                                  {formatarMoeda(r.valorRepasseCalculado)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300 sticky bottom-0">
                          <tr>
                            <td
                              colSpan={2}
                              className="py-2.5 px-3 uppercase text-[10px] text-slate-400"
                            >
                              Total de Receitas:
                            </td>
                            <td className="py-2.5 px-3 text-right text-emerald-400 font-mono tabular-nums">
                              {formatarMoeda(totaisConferencia.totalReceitas)}
                            </td>
                            <td></td>
                            <td className="py-2.5 px-3 text-right text-[#D4AF37] font-mono tabular-nums">
                              {formatarMoeda(totaisConferencia.totalRepasse)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* COLUNA DIREITA: DETALHAMENTO DAS DESPESAS LANÇADAS */}
            <div className="space-y-4">
              <div className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden flex flex-col h-full">
                <div className="p-4 border-b border-[#222736] bg-[#11131B] flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 rounded-lg bg-rose-500/10 text-rose-400 border border-rose-500/20">
                        <TrendingDown className="h-4 w-4" />
                      </div>
                      <h4 className="text-sm font-bold text-slate-100">
                        2. Detalhamento das Despesas Deduzidas
                      </h4>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Guias, taxas, certificados digitais e outras despesas vinculadas
                    </p>
                  </div>
                  <Badge className="bg-rose-500/10 text-rose-400 border border-rose-500/30 font-bold font-mono text-xs tabular-nums">
                    {formatarMoeda(totaisConferencia.totalDespesas)}
                  </Badge>
                </div>

                <div className="p-4 space-y-4 flex-1">
                  {/* Resumo por Categoria de Despesa */}
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Agrupamento por Categoria de Despesa
                    </span>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {(
                        [
                          'guia',
                          'taxa',
                          'certificado_digital',
                          'outros',
                        ] as CategoriaDespesaPrestacao[]
                      ).map((cat) => {
                        const itensCat = conferenciaDespesas.filter((d) => d.categoria === cat)
                        const totalCat = itensCat.reduce((acc, d) => acc + Number(d.valor || 0), 0)
                        const labelCat =
                          cat === 'certificado_digital'
                            ? 'Certificado'
                            : cat === 'guia'
                              ? 'Guias'
                              : cat === 'taxa'
                                ? 'Taxas'
                                : 'Outros'

                        return (
                          <div
                            key={cat}
                            className="p-2.5 rounded-lg border border-[#222736] bg-[#0B0C11]"
                          >
                            <span className="text-[11px] font-bold text-slate-300 block uppercase">
                              {labelCat}
                            </span>
                            <span className="text-xs font-black text-rose-400 mt-1 block font-mono tabular-nums">
                              {formatarMoeda(totalCat)}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              {itensCat.length} {itensCat.length === 1 ? 'item' : 'itens'}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  {/* Tabela dos Lançamentos de Despesa */}
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
                      Despesas Deduzidas / Baixadas no Período ({conferenciaDespesas.length})
                    </span>
                    <div className="overflow-x-auto border border-[#222736] rounded-lg max-h-96 overflow-y-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="bg-[#11131B] text-slate-400 uppercase tracking-wider text-[10px]/[11px] sticky top-0 border-b border-[#222736]">
                          <tr>
                            <th className="py-2 px-3 font-semibold">Descrição</th>
                            <th className="py-2 px-3 font-semibold">Data da Baixa</th>
                            <th className="py-2 px-3 font-semibold">Categoria</th>
                            <th className="py-2 px-3 font-semibold">Fornecedor</th>
                            <th className="py-2 px-3 text-right font-semibold">Valor Pago</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#222736]">
                          {conferenciaDespesas.length === 0 ? (
                            <tr>
                              <td colSpan={5} className="py-8 text-center text-slate-500 italic">
                                Nenhuma despesa deduzida ou baixada no período selecionado.
                              </td>
                            </tr>
                          ) : (
                            conferenciaDespesas.map((d) => (
                              <tr key={d.id} className="hover:bg-[#11131B]/50 transition-colors">
                                <td className="py-2 px-3">
                                  <div className="font-semibold text-slate-200">{d.descricao}</div>
                                  {d.observacao && (
                                    <div className="text-[10px] text-slate-500">{d.observacao}</div>
                                  )}
                                </td>
                                <td className="py-2 px-3 text-slate-300 whitespace-nowrap font-mono">
                                  {d.data_baixa
                                    ? formatarData(d.data_baixa)
                                    : d.data
                                      ? formatarData(d.data)
                                      : '—'}
                                </td>
                                <td className="py-2 px-3 whitespace-nowrap">
                                  <Badge
                                    variant="outline"
                                    className={`text-[9px] uppercase font-bold ${
                                      d.categoria === 'guia'
                                        ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                                        : d.categoria === 'taxa'
                                          ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                          : d.categoria === 'certificado_digital'
                                            ? 'bg-purple-500/10 text-purple-400 border-purple-500/30'
                                            : 'bg-slate-500/10 text-slate-400 border-slate-500/30'
                                    }`}
                                  >
                                    {d.categoria === 'certificado_digital'
                                      ? 'Certificado'
                                      : d.categoria === 'guia'
                                        ? 'Guia'
                                        : d.categoria === 'taxa'
                                          ? 'Taxa'
                                          : 'Outros'}
                                  </Badge>
                                </td>
                                <td className="py-2 px-3 text-slate-300 whitespace-nowrap">
                                  <span
                                    className="truncate max-w-[150px] inline-block"
                                    title={d.fornecedorNome || '—'}
                                  >
                                    {d.fornecedorNome || '—'}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-rose-400 whitespace-nowrap font-mono tabular-nums">
                                  {formatarMoeda(d.valor)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300 sticky bottom-0">
                          <tr>
                            <td
                              colSpan={4}
                              className="py-2.5 px-3 uppercase text-[10px] text-slate-400"
                            >
                              Total de Despesas Deduzidas / Baixadas:
                            </td>
                            <td className="py-2.5 px-3 text-right text-rose-400 font-mono font-bold tabular-nums">
                              {formatarMoeda(totaisConferencia.totalDespesas)}
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* QUADRO DE FECHAMENTO MATEMÁTICO COMPLETO */}
          <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
            <CardHeader className="p-4 pb-2 border-b border-[#222736]">
              <CardTitle className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Coins className="h-4 w-4 text-[#D4AF37]" />
                Memória de Cálculo Completa: Confronto e Apuração
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 items-center text-center divide-y md:divide-y-0 md:divide-x divide-[#222736]">
                <div className="p-2">
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">
                    1. Receitas Selecionadas (+)
                  </span>
                  <span className="text-xl font-black text-emerald-400 block mt-1 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalReceitas)}
                  </span>
                  <span className="text-[10px] text-slate-500">
                    Faturamento elegível do período
                  </span>
                </div>

                <div className="p-2">
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">
                    2. Despesas Lançadas (-)
                  </span>
                  <span className="text-xl font-black text-rose-400 block mt-1 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalDespesas)}
                  </span>
                  <span className="text-[10px] text-slate-500">Guias, taxas, certificados</span>
                </div>

                <div className="p-2">
                  <span className="text-[11px] font-bold uppercase text-slate-400 block">
                    3. Lucro Apurado (=)
                  </span>
                  <span className="text-xl font-black text-slate-100 block mt-1 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalLucro)}
                  </span>
                  <span className="text-[10px] text-slate-500">Base sobre a qual incide o %</span>
                </div>

                <div className="p-2 bg-[#0B0C11] rounded-lg border border-[#222736]">
                  <span className="text-[11px] font-bold uppercase text-[#D4AF37] block">
                    4. Repasse Líquido Final
                  </span>
                  <span className="text-2xl font-black text-[#D4AF37] block mt-1 font-mono tabular-nums">
                    {formatarMoeda(totaisConferencia.totalRepasse)}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium">
                    Valor a creditar ao(s) parceiro(s)
                  </span>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ========================================================= */}
        {/* ABA 3: RELATÓRIOS DETALHADOS COM FILTROS */}
        {/* ========================================================= */}
        <TabsContent value="relatorios" className="space-y-6">
          <div className="p-4 rounded-xl border border-[#222736] bg-[#151821] shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100">
                Relatórios de Prestação de Contas ({mesAtualFormatado})
              </h3>
              <p className="text-xs text-slate-400">
                Exportação consolidada por período, parceiro e origem de receita com quebra dos
                valores repassados.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  try {
                    const linhasExport = apuracaoAoVivoCompleta.itens.map((it) => ({
                      Mês: selectedMonth,
                      Parceiro: it.parceiroNome,
                      Base: it.baseCalculo.toUpperCase(),
                      Setores: (it.setores || []).map(getNomeSetor).join(', '),
                      Subsetores: (it.subsetores || []).join(', ') || 'Todos',
                      'Receitas (R$)': it.receitasTotal,
                      'Despesas (R$)': it.baseCalculo === 'lucro' ? it.despesasTotal : 0,
                      'Lucro (R$)': it.baseCalculo === 'lucro' ? it.lucroCalculado : 0,
                      'Percentual (%)': it.percentual,
                      'Repasse (R$)': it.valorRepasse,
                    }))
                    const ws = XLSX.utils.json_to_sheet(linhasExport)
                    const wb = XLSX.utils.book_new()
                    XLSX.utils.book_append_sheet(wb, ws, 'PrestacaoContas')
                    XLSX.writeFile(wb, `prestacao_contas_${selectedMonth}.xlsx`)
                    toast({
                      title: 'Planilha exportada',
                      description: `Relatório exportado em Excel com sucesso.`,
                    })
                  } catch (err) {
                    console.error(err)
                    toast({
                      title: 'Erro ao exportar',
                      description: 'Não foi possível gerar a planilha Excel.',
                      variant: 'destructive',
                    })
                  }
                }}
                className="h-8 text-xs gap-1.5 bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#11131B]"
              >
                <FileDown className="h-3.5 w-3.5 text-emerald-400" />
                Exportar Excel
              </Button>

              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await exportarRelatorioTabularPdf({
                      tituloRelatorio: `Prestação de Contas — Mês ${mesAtualFormatado}`,
                      subtitulo: `Apuração detalhada por parceiro — Emitido em ${new Date().toLocaleDateString('pt-BR')}`,
                      periodoStr: mesAtualFormatado,
                      emitente,
                      tabelaElementId: 'tabela-prestacao-contas-relatorio',
                      nomeArquivoBase: `prestacao_contas_${selectedMonth}`,
                      orientacao: 'landscape',
                    })
                    toast({
                      title: 'PDF gerado',
                      description: 'Relatório tabular enviado para download/impressão.',
                    })
                  } catch (err) {
                    console.error(err)
                    toast({
                      title: 'Erro ao gerar PDF',
                      description: 'Não foi possível gerar o PDF do relatório.',
                      variant: 'destructive',
                    })
                  }
                }}
                className="h-8 text-xs gap-1.5 bg-[#0B0C11] border-[#222736] text-slate-200 hover:bg-[#11131B]"
              >
                <Printer className="h-3.5 w-3.5 text-sky-400" />
                Imprimir / PDF
              </Button>
            </div>
          </div>

          {/* Cards Consolidadores do Relatório */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border border-[#D4AF37]/30 shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#D4AF37]">
                  Total Geral a Repassar ({selectedMonth})
                </span>
                <div className="mt-2">
                  <span className="text-2xl font-black text-[#D4AF37] font-mono tabular-nums">
                    {formatarMoeda(apuracaoAoVivoCompleta.totalRepasse)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Soma dos repasses de todos os parceiros ativos
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Receitas Totais Apuradas
                </span>
                <div className="mt-2">
                  <span className="text-2xl font-black text-emerald-400 font-mono tabular-nums">
                    {formatarMoeda(apuracaoAoVivoCompleta.totalReceitasApuradas)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Receitas vinculadas aos parceiros
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-[#222736] shadow-sm bg-[#151821] rounded-xl">
              <CardContent className="p-4">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Despesas Totais Apuradas
                </span>
                <div className="mt-2">
                  <span className="text-2xl font-black text-rose-400 font-mono tabular-nums">
                    {formatarMoeda(apuracaoAoVivoCompleta.totalDespesasApuradas)}
                  </span>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Despesas deduzidas dos parceiros de base lucro
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Tabela do Relatório Consolidado */}
          <div
            id="tabela-prestacao-contas-relatorio"
            className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden"
          >
            <div className="p-4 border-b border-[#222736]">
              <h4 className="text-sm font-bold text-slate-100">
                Detalhamento Consolidado por Parceiro e Setores
              </h4>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#11131B] text-slate-400 uppercase tracking-wider text-[10px]/[11px] border-b border-[#222736]">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Parceiro</th>
                    <th className="py-3 px-4 font-semibold">Base</th>
                    <th className="py-3 px-4 font-semibold">Setores & Origens</th>
                    <th className="py-3 px-4 font-semibold text-right">Receitas Apuradas</th>
                    <th className="py-3 px-4 font-semibold text-right">Despesas Apuradas</th>
                    <th className="py-3 px-4 font-semibold text-right">Lucro Apurado</th>
                    <th className="py-3 px-4 font-semibold text-right">% Repasse</th>
                    <th className="py-3 px-4 font-semibold text-right">Valor do Repasse</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#222736]">
                  {apuracaoAoVivoCompleta.itens.map((it) => (
                    <tr key={it.parceiroId} className="hover:bg-[#11131B]/50 transition-colors">
                      <td className="py-3.5 px-4 font-bold text-slate-200">{it.parceiroNome}</td>
                      <td className="py-3.5 px-4 uppercase text-[10px] font-bold text-slate-400">
                        {it.baseCalculo}
                      </td>
                      <td className="py-3.5 px-4 text-slate-400">
                        {(it.setores || []).map(getNomeSetor).join(', ') || 'Todos'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-emerald-400 font-mono tabular-nums">
                        {formatarMoeda(it.receitasTotal)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-medium text-rose-400 font-mono tabular-nums">
                        {it.baseCalculo === 'lucro' ? formatarMoeda(it.despesasTotal) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-200 font-mono tabular-nums">
                        {it.baseCalculo === 'lucro' ? formatarMoeda(it.lucroCalculado) : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold text-slate-200">
                        {it.percentual}%
                      </td>
                      <td className="py-3.5 px-4 text-right font-black text-[#D4AF37] text-sm font-mono tabular-nums">
                        {formatarMoeda(it.valorRepasse)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="bg-[#11131B] font-bold border-t border-[#222736] text-slate-300 text-xs">
                  <tr>
                    <td
                      colSpan={7}
                      className="py-3 px-4 text-right uppercase text-[11px] text-slate-400"
                    >
                      Total Geral Consolidado dos Repasses:
                    </td>
                    <td className="py-3 px-4 text-right text-base font-black text-[#D4AF37] font-mono tabular-nums">
                      {formatarMoeda(apuracaoAoVivoCompleta.totalRepasse)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        </TabsContent>

        {/* ========================================================= */}
        {/* ABA 4: PARCEIROS */}
        {/* ========================================================= */}
        <TabsContent value="parceiros" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#151821] rounded-xl border border-[#222736] shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-slate-100">Gestão de Parceiros</h3>
              <p className="text-xs text-slate-400">
                Cadastre e altere os percentuais, a base de cálculo (lucro ou receita) e os setores
                vinculados a qualquer momento.
              </p>
            </div>
            <Button
              size="sm"
              onClick={handleNovoParceiro}
              className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Novo Parceiro
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {parceiros.map((p) => {
              const ehLucro = p.base_calculo === 'lucro'
              return (
                <Card
                  key={p.id}
                  className="border border-[#222736] shadow-sm bg-[#151821] hover:border-[#D4AF37]/40 transition-colors rounded-xl"
                >
                  <CardHeader className="p-4 pb-2 border-b border-[#222736]">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-full bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30 flex items-center justify-center font-bold text-sm">
                          {p.nome.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <CardTitle className="text-base font-bold text-slate-100">
                            {p.nome}
                          </CardTitle>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold uppercase ${
                                ehLucro
                                  ? 'bg-sky-500/10 text-sky-400 border-sky-500/30'
                                  : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                              }`}
                            >
                              {ehLucro ? 'Base Lucro' : 'Base Receita'}
                            </Badge>
                            {p.ativo === false && (
                              <Badge
                                variant="outline"
                                className="text-[10px] bg-slate-500/10 text-slate-400 border-slate-500/30"
                              >
                                Inativo
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs text-slate-400 block uppercase font-bold">
                          Percentual
                        </span>
                        <span className="text-2xl font-black text-[#D4AF37] font-mono tabular-nums">
                          {p.percentual}%
                        </span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4 pt-3 space-y-3">
                    {/* Setores */}
                    <div>
                      <span className="text-[11px] font-semibold text-slate-400 uppercase block mb-1">
                        Setores Vinculados
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {p.setores && p.setores.length > 0 ? (
                          p.setores.map((s) => (
                            <Badge
                              key={s}
                              variant="secondary"
                              className="text-xs bg-[#0B0C11] text-slate-300 border border-[#222736]"
                            >
                              {getNomeSetor(s)}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-slate-500">Nenhum setor vinculado</span>
                        )}
                      </div>
                    </div>

                    {/* Origens / Subsetores Restritos */}
                    {p.subsetores && p.subsetores.length > 0 && (
                      <div>
                        <span className="text-[11px] font-semibold text-slate-400 uppercase block mb-1">
                          Origens / Subsetores Restritos
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {p.subsetores.map((sub) => (
                            <Badge
                              key={sub}
                              className="text-xs bg-amber-500/10 text-amber-300 border border-amber-500/30 font-medium"
                            >
                              {sub}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {p.observacao && (
                      <p className="text-xs text-slate-400 italic bg-[#0B0C11] p-2 rounded-lg border border-[#222736]">
                        {p.observacao}
                      </p>
                    )}

                    {/* Rodapé do Card com Ações */}
                    <div className="pt-2 border-t border-[#222736] flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditarParceiro(p)}
                        className="h-8 text-xs gap-1 bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#11131B]"
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setParceiroParaExcluir(p)}
                        className="h-8 text-xs text-rose-400 hover:text-rose-300 hover:bg-rose-500/10"
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </TabsContent>

        {/* ========================================================= */}
        {/* ABA 5: HISTÓRICO DE FECHAMENTOS */}
        {/* ========================================================= */}
        <TabsContent value="historico" className="space-y-6">
          <div className="p-4 bg-[#151821] rounded-xl border border-[#222736] shadow-sm">
            <h3 className="text-sm font-bold text-slate-100">Histórico de Fechamentos Mensais</h3>
            <p className="text-xs text-slate-400">
              Consulte os fechamentos anteriores, valores repassados e auditoria dos snapshots.
            </p>
          </div>

          {fechamentos.length === 0 ? (
            <div className="p-12 text-center bg-[#151821] rounded-xl border border-[#222736]">
              <Clock className="h-8 w-8 text-slate-500 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">Nenhum fechamento registrado</p>
              <p className="text-xs text-slate-500 mt-1">
                Ao confirmar o primeiro fechamento de mês, ele aparecerá aqui com todo o histórico
                gravado.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {fechamentos.map((f) => {
                const [anoF, mesF] = f.mes_referencia.split('-')
                const mesAnoLabel = `${mesF}/${anoF}`
                const isConfirmado = f.status === 'confirmado'

                return (
                  <Card
                    key={f.id}
                    className="border border-[#222736] shadow-sm overflow-hidden bg-[#151821] rounded-xl"
                  >
                    <CardHeader className="p-4 bg-[#11131B] border-b border-[#222736]">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-2.5 rounded-lg font-bold text-sm ${
                              isConfirmado
                                ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            }`}
                          >
                            <Calendar className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-base font-bold text-slate-100">
                                Mês de Referência: {mesAnoLabel}
                              </CardTitle>
                              <Badge
                                className={
                                  isConfirmado
                                    ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[10px] uppercase font-bold'
                                    : 'bg-rose-500/10 text-rose-400 border border-rose-500/30 text-[10px] uppercase font-bold'
                                }
                              >
                                {isConfirmado ? 'Confirmado' : 'Estornado'}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              Fechado em {formatarDataHora(f.data_fechamento)} por{' '}
                              <span className="font-semibold text-slate-200">
                                {f.fechado_por_nome || 'Administrador'}
                              </span>
                              {f.data_vencimento_padrao && (
                                <span> • Vencimento: {formatarData(f.data_vencimento_padrao)}</span>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block">
                              Total Repassado
                            </span>
                            <span className="text-xl font-black text-[#D4AF37] font-mono tabular-nums">
                              {formatarMoeda(f.total_repasse)}
                            </span>
                          </div>

                          {isConfirmado && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFechamentoParaEstornar(f)}
                              className="h-8 text-xs text-rose-400 border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20"
                            >
                              Estornar
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-4 pt-3 space-y-3">
                      {f.observacao && (
                        <p className="text-xs text-slate-300 bg-[#0B0C11] p-2.5 rounded-lg border border-[#222736]">
                          <strong className="text-slate-100">Observação:</strong> {f.observacao}
                        </p>
                      )}

                      {/* Tabela dos Itens Gravados no Snapshot */}
                      <div className="overflow-x-auto border border-[#222736] rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-[#11131B] text-slate-400 uppercase text-[10px] border-b border-[#222736]">
                            <tr>
                              <th className="py-2.5 px-3">Parceiro</th>
                              <th className="py-2.5 px-3">Base</th>
                              <th className="py-2.5 px-3 text-right">Receitas</th>
                              <th className="py-2.5 px-3 text-right">Despesas</th>
                              <th className="py-2.5 px-3 text-right">Lucro</th>
                              <th className="py-2.5 px-3 text-right">%</th>
                              <th className="py-2.5 px-3 text-right">Valor Repasse</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#222736]">
                            {f.itens_detalhamento?.map((it, idx) => (
                              <tr key={idx} className="hover:bg-[#11131B]/50 transition-colors">
                                <td className="py-2 px-3 font-bold text-slate-200">
                                  {it.parceiroNome}
                                </td>
                                <td className="py-2 px-3 uppercase text-[10px] text-slate-400 font-semibold">
                                  {it.baseCalculo}
                                </td>
                                <td className="py-2 px-3 text-right text-emerald-400 font-mono tabular-nums">
                                  {formatarMoeda(it.receitasTotal)}
                                </td>
                                <td className="py-2 px-3 text-right text-rose-400 font-mono tabular-nums">
                                  {it.baseCalculo === 'lucro'
                                    ? formatarMoeda(it.despesasTotal)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-200 font-mono tabular-nums">
                                  {it.baseCalculo === 'lucro'
                                    ? formatarMoeda(it.lucroCalculado)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-slate-200">
                                  {it.percentual}%
                                </td>
                                <td className="py-2 px-3 text-right font-black text-[#D4AF37] font-mono tabular-nums">
                                  {formatarMoeda(it.valorRepasse)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          )}
        </TabsContent>
      </Tabs>

      {/* Modal de Criação/Edição de Parceiro */}
      <ParceiroModal
        open={modalParceiroAberto}
        onOpenChange={setModalParceiroAberto}
        parceiroParaEditar={parceiroEmEdicao}
        onSalvar={handleSalvarParceiro}
      />

      {/* Modal de Confirmação de Fechamento */}
      <FechamentoConfirmarModal
        open={modalConfirmarAberto}
        onOpenChange={setModalConfirmarAberto}
        mesReferencia={selectedMonth}
        itensDetalhamento={apuracaoAoVivoCompleta.itens}
        onConfirmar={handleConfirmarFechamento}
      />

      {/* Alerta de Exclusão de Parceiro */}
      <AlertDialog
        open={!!parceiroParaExcluir}
        onOpenChange={(open) => !open && setParceiroParaExcluir(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-400 flex items-center gap-2 font-bold">
              <ShieldAlert className="h-5 w-5" />
              Excluir Parceiro
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Tem certeza que deseja remover o parceiro{' '}
              <strong className="text-slate-200">"{parceiroParaExcluir?.nome}"</strong>? Os
              fechamentos já confirmados no passado manterão seus registros históricos, mas novos
              fechamentos não incluirão mais este parceiro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]">
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusaoParceiro}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
            >
              Confirmar Exclusão
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Alerta de Estorno de Fechamento */}
      <AlertDialog
        open={!!fechamentoParaEstornar}
        onOpenChange={(open) => !open && setFechamentoParaEstornar(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-amber-400 flex items-center gap-2 font-bold">
              <AlertTriangle className="h-5 w-5" />
              Reabrir / Estornar Fechamento de {fechamentoParaEstornar?.mes_referencia}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Ao estornar este fechamento, o mês será reaberto e as{' '}
              <strong className="text-slate-200">
                contas a pagar pendentes geradas para os parceiros serão removidas
              </strong>{' '}
              do contas a pagar para evitar duplicidade. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#1a1f2e]"
              disabled={estornando}
            >
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarEstorno}
              disabled={estornando}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
            >
              {estornando ? 'Estornando...' : 'Sim, Estornar Fechamento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
