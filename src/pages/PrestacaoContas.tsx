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
import {
  parceirosService,
  prestacaoContasService,
  type ParceiroInput,
} from '@/services/prestacaoContas'
import {
  calcularFechamentoMensal,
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
  const [contasReceber, setContasReceber] = useState<ContaReceber[]>([])
  const [contasPagar, setContasPagar] = useState<ContaPagar[]>([])
  const [loading, setLoading] = useState(true)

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

  // Carregar dados principais
  const carregarDados = useCallback(async () => {
    setLoading(true)
    try {
      const [listParceiros, listFechamentos, listReceber, listPagar] = await Promise.all([
        parceirosService.listar(),
        prestacaoContasService.listarFechamentos(),
        contasReceberService.listarPorMes(selectedMonth),
        contasPagarService.listarPorMes(selectedMonth),
      ])
      setParceiros(listParceiros)
      setFechamentos(listFechamentos)
      setContasReceber(listReceber)
      setContasPagar(listPagar)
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
  useRealtime<ContaReceber>('contas_receber', () => carregarDados())
  useRealtime<ContaPagar>('contas_pagar', () => carregarDados())

  const {
    dadosEmitenteFormatados,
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

  // Cálculo ao vivo global (sem filtros) — usado na hora de confirmar o fechamento oficial
  const apuracaoAoVivoCompleta = useMemo(() => {
    return calcularFechamentoMensal(parceiros, contasReceber, contasPagar)
  }, [parceiros, contasReceber, contasPagar])

  // Cálculo ao vivo filtrado (respeita setores e subsetores selecionados pelo usuário)
  const apuracaoAoVivoFiltrada = useMemo(() => {
    return calcularFechamentoMensal(parceiros, contasReceber, contasPagar, {
      filtroSetores:
        filtroSetoresSubsetores.setores.length > 0 ? filtroSetoresSubsetores.setores : undefined,
      filtroSubsetores:
        filtroSetoresSubsetores.subsetores.length > 0
          ? filtroSetoresSubsetores.subsetores
          : undefined,
    })
  }, [parceiros, contasReceber, contasPagar, filtroSetoresSubsetores])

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
      await prestacaoContasService.salvarPercentualContaReceber(
        contaId,
        chaveParceiro,
        novoPercentual,
      )
      // Atualizar também com ID do parceiro para redundância
      await prestacaoContasService.salvarPercentualContaReceber(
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
      await prestacaoContasService.salvarPercentualEmLote(
        receitasSelecionadasIds,
        chaveParceiro,
        pct,
      )
      // Salvar também com o id
      await prestacaoContasService.salvarPercentualEmLote(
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

    return calcularRepasseParceiro(parceiroSelecionado, receitasElegiveisParceiro, contasPagar, {
      receitasSelecionadasIds,
      percentuaisCustomizados: percentuaisMap,
    })
  }, [
    parceiroSelecionado,
    receitasElegiveisParceiro,
    contasPagar,
    receitasSelecionadasIds,
    obterPercentualConta,
  ])

  // Helpers de setor
  const getNomeSetor = (setor: string) => obterNomeSetor(setor)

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
      toast({
        title: 'Erro ao salvar parceiro',
        description: err instanceof Error ? err.message : 'Falha ao salvar dados.',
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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-[#E5E9F0]">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-[#0F4C81] text-white shadow-sm">
              <Handshake className="h-6 w-6" />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Prestação de Contas
              </h1>
              <p className="text-xs text-slate-500">
                Repasse aos parceiros com regras configuráveis e fechamento mensal com geração de
                contas a pagar.
              </p>
            </div>
          </div>
        </div>

        {/* Seletor de Mês e Ação Rápida */}
        <div className="flex items-center gap-2.5">
          <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-lg border border-slate-200 shadow-sm">
            <Calendar className="h-4 w-4 text-[#0F4C81]" />
            <Select value={selectedMonth} onValueChange={setSelectedMonth}>
              <SelectTrigger className="border-0 shadow-none h-7 px-1 text-xs font-semibold text-slate-800 focus:ring-0">
                <SelectValue placeholder="Selecione o mês" />
              </SelectTrigger>
              <SelectContent>
                {monthOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value} className="text-xs">
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Button
            size="sm"
            onClick={handleNovoParceiro}
            className="h-9 text-xs bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-semibold gap-1.5 shadow-sm"
          >
            <Plus className="h-3.5 w-3.5" />
            Novo Parceiro
          </Button>
        </div>
      </div>

      {/* TABS NAVEGAÇÃO INTERNA */}
      <Tabs value={tabAtiva} onValueChange={setTabAtiva} className="space-y-6">
        <TabsList className="bg-slate-100/80 p-1 border border-slate-200">
          <TabsTrigger value="fechamento" className="text-xs gap-1.5 font-semibold">
            <Scale className="h-3.5 w-3.5" />
            Fechamento Mensal ({mesAtualFormatado})
          </TabsTrigger>
          <TabsTrigger value="parceiros" className="text-xs gap-1.5 font-semibold">
            <Users className="h-3.5 w-3.5" />
            Parceiros Cadastrados ({parceiros.length})
          </TabsTrigger>
          <TabsTrigger value="historico" className="text-xs gap-1.5 font-semibold">
            <Clock className="h-3.5 w-3.5" />
            Histórico de Fechamentos ({fechamentos.length})
          </TabsTrigger>
        </TabsList>

        {/* ========================================================= */}
        {/* ABA 1: FECHAMENTO MENSAL */}
        {/* ========================================================= */}
        <TabsContent value="fechamento" className="space-y-6">
          {/* BARRA DE FILTROS: SETOR & SUBSETOR */}
          <div className="p-3.5 sm:p-4 rounded-xl border border-slate-200/90 bg-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5 uppercase tracking-wider">
                <Filter className="h-3.5 w-3.5 text-[#0F4C81]" />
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
                  className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 px-2 gap-1"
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
                  <span className="text-[11px] text-slate-500 font-medium">Filtrando:</span>
                  {filtroSetoresSubsetores.setores.map((sId) => (
                    <Badge
                      key={sId}
                      variant="secondary"
                      className="bg-blue-50 text-[#0F4C81] border border-blue-200 text-[11px] font-semibold gap-1 pr-1.5"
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
                        className="hover:text-rose-600 ml-0.5"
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
                      className="bg-amber-50 text-amber-800 border border-amber-300 text-[11px] font-semibold gap-1 pr-1.5"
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
                        className="hover:text-rose-600 ml-0.5"
                        title="Remover este subsetor do filtro"
                      >
                        <Trash2 className="h-2.5 w-2.5" />
                      </button>
                    </Badge>
                  ))}
                </>
              ) : (
                <span className="text-[11px] text-slate-400 italic">
                  Visualizando apuração global (todos os setores e subsetores)
                </span>
              )}
            </div>
          </div>

          {/* Status do Mês */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-xl border bg-white shadow-sm gap-4">
            <div className="flex items-center gap-3">
              {fechamentoMesAtual ? (
                <div className="p-2.5 rounded-full bg-emerald-100 text-emerald-700">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              ) : (
                <div className="p-2.5 rounded-full bg-blue-100 text-[#0F4C81]">
                  <Clock className="h-5 w-5" />
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    Status do Mês de {mesAtualFormatado}
                  </h3>
                  {fechamentoMesAtual ? (
                    <Badge className="bg-emerald-600 text-white text-[10px] uppercase font-bold">
                      Fechamento Confirmado
                    </Badge>
                  ) : (
                    <Badge
                      variant="outline"
                      className="border-blue-300 text-blue-700 bg-blue-50 text-[10px] uppercase font-bold"
                    >
                      Em Apuração (Aberto)
                    </Badge>
                  )}
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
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
                  className="h-9 text-xs text-rose-600 border-rose-200 hover:bg-rose-50 gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reabrir / Estornar Fechamento
                </Button>
              ) : (
                <Button
                  size="sm"
                  onClick={() => setModalConfirmarAberto(true)}
                  disabled={itensExibicaoFechamento.length === 0}
                  className="h-9 text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold gap-1.5 shadow-sm"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Confirmar Fechamento de {mesAtualFormatado}
                </Button>
              )}
            </div>
          </div>

          {/* Cards de Resumo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="border border-slate-200/80 shadow-sm bg-white">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Total Repasses do Mês
                  </span>
                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-600">
                    <DollarSign className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-emerald-600">
                    {formatarMoeda(totalRepasseExibicao)}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {fechamentoMesAtual ? 'Valores repassados' : 'A pagar aos parceiros'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-slate-200/80 shadow-sm bg-white">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Receitas dos Parceiros
                  </span>
                  <div className="p-2 rounded-lg bg-blue-50 text-[#0F4C81]">
                    <TrendingUp className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-slate-900">
                    {formatarMoeda(totalReceitasExibicao)}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {temFiltroAtivo
                      ? 'Receitas dos setores/subsetores filtrados'
                      : 'Soma de receitas dos setores vinculados'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-slate-200/80 shadow-sm bg-white">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Despesas Vinculadas
                  </span>
                  <div className="p-2 rounded-lg bg-rose-50 text-rose-600">
                    <TrendingDown className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-slate-900">
                    {formatarMoeda(totalDespesasExibicao)}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {temFiltroAtivo
                      ? 'Despesas dos setores/subsetores filtrados'
                      : 'Despesas dos setores (base lucro)'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card className="border border-slate-200/80 shadow-sm bg-white">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Parceiros Ativos
                  </span>
                  <div className="p-2 rounded-lg bg-purple-50 text-purple-600">
                    <Users className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-2">
                  <span className="text-2xl font-black text-slate-900">
                    {itensExibicaoFechamento.length}
                  </span>
                  <p className="text-[11px] text-slate-500 mt-1">Parceiros apurados no mês</p>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* ========================================================= */}
          {/* RESUMO POR SETOR NO RESULTADO FILTRADO (ITEM 3) */}
          {/* ========================================================= */}
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-700">
                  <Layers className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Resumo por Setor {temFiltroAtivo ? '(Filtrado)' : '(Consolidado Geral)'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Cruzamento direto de receitas × despesas de cada setor no mês de{' '}
                    {mesAtualFormatado}.
                  </p>
                </div>
              </div>

              {resumoSetoresExibicao.length > 0 && (
                <Badge
                  variant="outline"
                  className="text-xs bg-slate-50 text-slate-700 border-slate-200"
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
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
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
                  <tbody className="divide-y divide-slate-100">
                    {resumoSetoresExibicao.map((item) => {
                      const ehPositivo = item.saldoLucro > 0
                      const ehZero = item.saldoLucro === 0
                      const margem =
                        item.totalReceitas > 0
                          ? Math.round((item.saldoLucro / item.totalReceitas) * 100)
                          : 0

                      return (
                        <tr key={item.setor} className="hover:bg-slate-50/50 transition-colors">
                          <td className="py-3 px-4 font-bold text-slate-900">
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="secondary"
                                className="text-xs font-semibold bg-slate-100 text-slate-800"
                              >
                                {getNomeSetor(item.setor)}
                              </Badge>
                              <span className="text-[10px] text-slate-400 font-normal">
                                ({item.quantidadeReceitas} rec / {item.quantidadeDespesas} desp)
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-emerald-700">
                            {formatarMoeda(item.totalReceitas)}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-rose-700">
                            {formatarMoeda(item.totalDespesas)}
                          </td>
                          <td className="py-3 px-4 text-right font-bold">
                            <span
                              className={
                                ehPositivo
                                  ? 'text-emerald-700 font-black'
                                  : ehZero
                                    ? 'text-slate-600'
                                    : 'text-rose-700 font-black'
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
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : ehZero
                                    ? 'bg-slate-50 text-slate-600 border-slate-200'
                                    : 'bg-rose-50 text-rose-700 border-rose-200'
                              }`}
                            >
                              {ehPositivo ? `+${margem}%` : `${margem}%`}
                            </Badge>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50/90 font-bold border-t border-slate-200 text-slate-800 text-[11px]">
                    <tr>
                      <td className="py-2.5 px-4 uppercase font-semibold">
                        Total Consolidado dos Setores:
                      </td>
                      <td className="py-2.5 px-4 text-right text-emerald-700">
                        {formatarMoeda(
                          resumoSetoresExibicao.reduce((acc, it) => acc + it.totalReceitas, 0),
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-rose-700">
                        {formatarMoeda(
                          resumoSetoresExibicao.reduce((acc, it) => acc + it.totalDespesas, 0),
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-900 font-black">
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
          <div className="bg-white rounded-xl border border-slate-200/80 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Detalhamento de Apuração por Parceiro
                </h3>
                <p className="text-xs text-slate-500">
                  Valores calculados estritamente conforme a base de cálculo configurada para cada
                  parceiro.
                </p>
              </div>

              {fechamentoMesAtual && (
                <Badge
                  variant="outline"
                  className="text-xs bg-emerald-50 text-emerald-700 border-emerald-200"
                >
                  <Check className="h-3 w-3 mr-1" /> Contas a pagar já geradas
                </Badge>
              )}
            </div>

            {itensExibicaoFechamento.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="h-8 w-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">Nenhum parceiro configurado</p>
                <p className="text-xs text-slate-400 mt-1">
                  Cadastre um parceiro na aba "Parceiros Cadastrados" para calcular o fechamento.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50/75 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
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
                  <tbody className="divide-y divide-slate-100">
                    {itensExibicaoFechamento.map((item) => {
                      const ehLucro = item.baseCalculo === 'lucro'
                      return (
                        <tr
                          key={item.parceiroId}
                          className="hover:bg-slate-50/50 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-bold text-slate-900 whitespace-nowrap">
                            {item.parceiroNome}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold uppercase ${
                                ehLucro
                                  ? 'bg-blue-50 text-[#0F4C81] border-blue-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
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
                                  className="text-[10px] bg-slate-100 text-slate-700 font-medium"
                                >
                                  {getNomeSetor(s)}
                                </Badge>
                              ))}
                              {item.subsetores && item.subsetores.length > 0 && (
                                <span className="text-[10px] text-amber-700 font-semibold bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  Restrito a: {item.subsetores.join(', ')}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                            {formatarMoeda(item.receitasTotal)}
                            <span className="block text-[10px] text-slate-400">
                              {item.quantidadeReceitas} lançamento(s)
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right font-medium text-slate-700 whitespace-nowrap">
                            {ehLucro ? (
                              <>
                                {formatarMoeda(item.despesasTotal)}
                                <span className="block text-[10px] text-slate-400">
                                  {item.quantidadeDespesas} lançamento(s)
                                </span>
                              </>
                            ) : (
                              <span className="text-slate-400 text-[11px] italic">
                                Ignoradas (Base Receita)
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-semibold whitespace-nowrap">
                            {ehLucro ? (
                              <span
                                className={
                                  item.lucroCalculado < 0 ? 'text-rose-600' : 'text-slate-800'
                                }
                              >
                                {formatarMoeda(item.lucroCalculado)}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[11px]">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-bold text-slate-800 whitespace-nowrap">
                            {item.percentual}%
                          </td>
                          <td className="py-3.5 px-4 text-right font-black text-emerald-600 text-sm whitespace-nowrap">
                            {formatarMoeda(item.valorRepasse)}
                          </td>
                          <td className="py-3.5 px-4 text-center whitespace-nowrap">
                            {item.valorRepasse > 0 ? (
                              <Badge
                                variant="outline"
                                className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px] font-semibold"
                              >
                                A Repassar
                              </Badge>
                            ) : item.lucroNegativo ? (
                              <Badge
                                variant="outline"
                                className="bg-rose-50 text-rose-700 border-rose-200 text-[10px] font-semibold"
                              >
                                Lucro Negativo (R$ 0)
                              </Badge>
                            ) : (
                              <Badge variant="outline" className="text-slate-400 text-[10px]">
                                Sem Repasse
                              </Badge>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot className="bg-slate-50/90 font-bold border-t border-slate-200 text-slate-800">
                    <tr>
                      <td colSpan={7} className="py-3 px-4 text-right uppercase text-[11px]">
                        Total Geral dos Repasses a Confirmar:
                      </td>
                      <td className="py-3 px-4 text-right text-base font-black text-emerald-600">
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
        {/* ABA 2: PARCEIROS */}
        {/* ========================================================= */}
        <TabsContent value="parceiros" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white rounded-xl border border-slate-200/80 shadow-sm">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Gestão de Parceiros</h3>
              <p className="text-xs text-slate-500">
                Cadastre e altere os percentuais, a base de cálculo (lucro ou receita) e os setores
                vinculados a qualquer momento.
              </p>
            </div>
            <Button
              size="sm"
              onClick={handleNovoParceiro}
              className="h-9 text-xs bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-semibold gap-1.5"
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
                  className="border border-slate-200/90 shadow-sm bg-white hover:border-slate-300 transition-colors"
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center font-bold text-sm">
                          {p.nome.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <CardTitle className="text-base font-bold text-slate-900">
                            {p.nome}
                          </CardTitle>
                          <div className="flex items-center gap-1.5 mt-0.5">
                            <Badge
                              variant="outline"
                              className={`text-[10px] font-semibold uppercase ${
                                ehLucro
                                  ? 'bg-blue-50 text-[#0F4C81] border-blue-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              }`}
                            >
                              {ehLucro ? 'Base Lucro' : 'Base Receita'}
                            </Badge>
                            {p.ativo === false && (
                              <Badge variant="outline" className="text-[10px] text-slate-400">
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
                        <span className="text-2xl font-black text-[#0F4C81]">{p.percentual}%</span>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="p-4 pt-2 space-y-3">
                    {/* Setores */}
                    <div>
                      <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                        Setores Vinculados
                      </span>
                      <div className="flex flex-wrap gap-1">
                        {p.setores && p.setores.length > 0 ? (
                          p.setores.map((s) => (
                            <Badge
                              key={s}
                              variant="secondary"
                              className="text-xs bg-slate-100 text-slate-700"
                            >
                              {getNomeSetor(s)}
                            </Badge>
                          ))
                        ) : (
                          <span className="text-xs text-slate-400">Nenhum setor vinculado</span>
                        )}
                      </div>
                    </div>

                    {/* Origens / Subsetores Restritos */}
                    {p.subsetores && p.subsetores.length > 0 && (
                      <div>
                        <span className="text-[11px] font-semibold text-slate-500 uppercase block mb-1">
                          Origens / Subsetores Restritos
                        </span>
                        <div className="flex flex-wrap gap-1">
                          {p.subsetores.map((sub) => (
                            <Badge
                              key={sub}
                              className="text-xs bg-amber-50 text-amber-800 border border-amber-200 font-medium"
                            >
                              {sub}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    {p.observacao && (
                      <p className="text-xs text-slate-500 italic bg-slate-50 p-2 rounded-lg border border-slate-100">
                        {p.observacao}
                      </p>
                    )}

                    {/* Rodapé do Card com Ações */}
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditarParceiro(p)}
                        className="h-8 text-xs gap-1 text-slate-700"
                      >
                        <Pencil className="h-3 w-3" />
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setParceiroParaExcluir(p)}
                        className="h-8 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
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
        {/* ABA 3: HISTÓRICO DE FECHAMENTOS */}
        {/* ========================================================= */}
        <TabsContent value="historico" className="space-y-6">
          <div className="p-4 bg-white rounded-xl border border-slate-200/80 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900">Histórico de Fechamentos Mensais</h3>
            <p className="text-xs text-slate-500">
              Consulte os fechamentos anteriores, valores repassados e auditoria dos snapshots.
            </p>
          </div>

          {fechamentos.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-xl border border-slate-200">
              <Clock className="h-8 w-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">Nenhum fechamento registrado</p>
              <p className="text-xs text-slate-400 mt-1">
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
                    className="border border-slate-200 shadow-sm overflow-hidden bg-white"
                  >
                    <CardHeader className="p-4 bg-slate-50/70 border-b border-slate-100">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div
                            className={`p-2.5 rounded-lg font-bold text-sm ${
                              isConfirmado
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            <Calendar className="h-5 w-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-base font-bold text-slate-900">
                                Mês de Referência: {mesAnoLabel}
                              </CardTitle>
                              <Badge
                                className={
                                  isConfirmado
                                    ? 'bg-emerald-600 text-white text-[10px] uppercase font-bold'
                                    : 'bg-rose-600 text-white text-[10px] uppercase font-bold'
                                }
                              >
                                {isConfirmado ? 'Confirmado' : 'Estornado'}
                              </Badge>
                            </div>
                            <p className="text-xs text-slate-400 mt-0.5">
                              Fechado em {formatarDataHora(f.data_fechamento)} por{' '}
                              <span className="font-semibold text-slate-600">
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
                            <span className="text-xl font-black text-emerald-600">
                              {formatarMoeda(f.total_repasse)}
                            </span>
                          </div>

                          {isConfirmado && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => setFechamentoParaEstornar(f)}
                              className="h-8 text-xs text-rose-600 border-rose-200 hover:bg-rose-50"
                            >
                              Estornar
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardHeader>

                    <CardContent className="p-4 pt-3 space-y-3">
                      {f.observacao && (
                        <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                          <strong>Observação:</strong> {f.observacao}
                        </p>
                      )}

                      {/* Tabela dos Itens Gravados no Snapshot */}
                      <div className="overflow-x-auto border border-slate-200/80 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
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
                          <tbody className="divide-y divide-slate-100">
                            {f.itens_detalhamento?.map((it, idx) => (
                              <tr key={idx} className="hover:bg-slate-50/50">
                                <td className="py-2 px-3 font-bold text-slate-800">
                                  {it.parceiroNome}
                                </td>
                                <td className="py-2 px-3 uppercase text-[10px] text-slate-500 font-semibold">
                                  {it.baseCalculo}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-600">
                                  {formatarMoeda(it.receitasTotal)}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-600">
                                  {it.baseCalculo === 'lucro'
                                    ? formatarMoeda(it.despesasTotal)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right text-slate-600">
                                  {it.baseCalculo === 'lucro'
                                    ? formatarMoeda(it.lucroCalculado)
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-slate-700">
                                  {it.percentual}%
                                </td>
                                <td className="py-2 px-3 text-right font-black text-emerald-600">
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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-rose-700 flex items-center gap-2">
              <ShieldAlert className="h-5 w-5" />
              Excluir Parceiro
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600">
              Tem certeza que deseja remover o parceiro{' '}
              <strong>"{parceiroParaExcluir?.nome}"</strong>? Os fechamentos já confirmados no
              passado manterão seus registros históricos, mas novos fechamentos não incluirão mais
              este parceiro.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs">Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarExclusaoParceiro}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs"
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
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="text-amber-700 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Reabrir / Estornar Fechamento de {fechamentoParaEstornar?.mes_referencia}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-600">
              Ao estornar este fechamento, o mês será reaberto e as{' '}
              <strong>contas a pagar pendentes geradas para os parceiros serão removidas</strong> do
              contas a pagar para evitar duplicidade. Deseja continuar?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs" disabled={estornando}>
              Cancelar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarEstorno}
              disabled={estornando}
              className="bg-amber-600 hover:bg-amber-700 text-white text-xs"
            >
              {estornando ? 'Estornando...' : 'Sim, Estornar Fechamento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
