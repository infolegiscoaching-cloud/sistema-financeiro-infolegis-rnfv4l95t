import React, { useState, useMemo } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  UploadCloud,
  FileText,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ArrowRight,
  Loader2,
  RefreshCw,
  Search,
  Eye,
  Settings2,
  ShieldCheck,
  Check,
  X,
  SlidersHorizontal,
  Info,
  RotateCcw,
} from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import {
  LancamentoSicredi,
  ItemConciliacaoSicredi,
  TotaisRelatorioSicredi,
  parseExtratoSicrediCompleto,
  conciliarExtratoComContas,
  extratoSicrediService,
  avaliarMatch,
} from '@/services/conciliacaoSicredi'
import { contasReceberService } from '@/services/financeiro'
import { recibosService } from '@/services/recibos'
import { calcularValorReciboContaReceber } from '@/services/recibosRegras'
import { forcarDesbloqueioPointerEvents } from '@/lib/pointerEventsUnlock'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'
import type { ContaReceber, ContaBancaria } from '@/types/financeiro'

export interface ImportarExtratoSicrediModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contasReceberEmAberto?: ContaReceber[]
  contasBancarias: ContaBancaria[]
  onBaixaConcluida: () => Promise<void>
}

export function ImportarExtratoSicrediModal({
  open,
  onOpenChange,
  contasReceberEmAberto: contasReceberEmAbertoProp,
  contasBancarias,
  onBaixaConcluida,
}: ImportarExtratoSicrediModalProps) {
  const { toast } = useToast()

  // Base completa de contas pendentes e recebidas buscadas diretamente do backend
  const [contasPendentesBackend, setContasPendentesBackend] = useState<ContaReceber[]>([])
  const [contasRecebidasBackend, setContasRecebidasBackend] = useState<ContaReceber[]>([])
  const [carregandoContasBackend, setCarregandoContasBackend] = useState<boolean>(false)
  const [erroCarregamentoBase, setErroCarregamentoBase] = useState<string | null>(null)

  // Função centralizada e exposta para recarregar a base a qualquer momento (inclusive com botão manual)
  const recarregarBaseContas = React.useCallback(async () => {
    setCarregandoContasBackend(true)
    setErroCarregamentoBase(null)
    try {
      const [pendentes, recebidas] = await Promise.all([
        contasReceberService.listarPendentesParaConciliacao(),
        contasReceberService.listarRecebidasParaConciliacao(500),
      ])
      setContasPendentesBackend(pendentes)
      setContasRecebidasBackend(recebidas)
      return { pendentes, recebidas }
    } catch (err: unknown) {
      console.error('Erro ao buscar contas para conciliação:', err)
      const errorMsg =
        (err as { message?: string })?.message || 'Falha ao consultar contas no backend'
      setErroCarregamentoBase(errorMsg)
      if (contasReceberEmAbertoProp && contasReceberEmAbertoProp.length > 0) {
        setContasPendentesBackend(contasReceberEmAbertoProp)
      }
      return null
    } finally {
      setCarregandoContasBackend(false)
    }
  }, [contasReceberEmAbertoProp])

  // Ao abrir o modal, busca TODAS as contas pendentes e recebidas para conciliação completa
  React.useEffect(() => {
    let ativo = true
    if (open) {
      setCarregandoContasBackend(true)
      setErroCarregamentoBase(null)
      Promise.all([
        contasReceberService.listarPendentesParaConciliacao(),
        contasReceberService.listarRecebidasParaConciliacao(500),
      ])
        .then(([pendentes, recebidas]) => {
          if (ativo) {
            setContasPendentesBackend(pendentes)
            setContasRecebidasBackend(recebidas)
          }
        })
        .catch((err) => {
          console.error('Erro ao buscar contas para conciliação:', err)
          if (ativo) {
            const errorMsg =
              (err as { message?: string })?.message || 'Falha ao consultar contas no backend'
            setErroCarregamentoBase(errorMsg)
            if (contasReceberEmAbertoProp) {
              setContasPendentesBackend(contasReceberEmAbertoProp)
            }
          }
        })
        .finally(() => {
          if (ativo) {
            setCarregandoContasBackend(false)
          }
        })
    }
    return () => {
      ativo = false
    }
  }, [open, contasReceberEmAbertoProp])

  // Lista de conciliação prioritária: base global de contas pendentes do backend
  const contasReceberEmAberto = useMemo(() => {
    if (contasPendentesBackend.length > 0) {
      return contasPendentesBackend
    }
    return contasReceberEmAbertoProp || []
  }, [contasPendentesBackend, contasReceberEmAbertoProp])

  // Etapas do fluxo: 1: 'upload' -> 2: 'conferencia' -> 3: 'executando'
  const [etapa, setEtapa] = useState<'upload' | 'conferencia' | 'executando'>('upload')

  // Arquivo e extração
  const [arquivoSelecionado, setArquivoSelecionado] = useState<File | null>(null)
  const [processandoPdf, setProcessandoPdf] = useState(false)
  const [markdownExtraido, setMarkdownExtraido] = useState<string>('')
  const [totaisEsperadosRelatorio, setTotaisEsperadosRelatorio] =
    useState<TotaisRelatorioSicredi | null>(null)
  const [modoDebugTexto, setModoDebugTexto] = useState(false)

  // Opções de conciliação
  const [toleranciaValor, setToleranciaValor] = useState<number>(0.05)
  const [janelaDiasVencimento, setJanelaDiasVencimento] = useState<number>(15)
  const [mostrarConfiguracoes, setMostrarConfiguracoes] = useState(false)

  // Conta bancária de destino padrão (ex: Conta Sicredi se existir)
  const idContaPadrao = useMemo(() => {
    const sicredi = contasBancarias.find((c) =>
      `${c.nome} ${c.instituicao}`.toLowerCase().includes('sicred'),
    )
    return sicredi?.id || (contasBancarias.length > 0 ? contasBancarias[0].id : 'nenhuma')
  }, [contasBancarias])

  const [contaDestinoId, setContaDestinoId] = useState<string>(idContaPadrao)
  const [gerarRecibosLote, setGerarRecibosLote] = useState(false)

  // Itens em conferência
  const [itensConferencia, setItensConferencia] = useState<ItemConciliacaoSicredi[]>([])
  const [buscaConferencia, setBuscaConferencia] = useState('')
  const [filtroNivel, setFiltroNivel] = useState<
    'todos' | 'fortes' | 'duvidosos' | 'sem_match' | 'ja_baixados' | 'faltantes'
  >('todos')
  const [abaConferencia, setAbaConferencia] = useState<'todos' | 'faltantes'>('todos')

  // Modal para escolher/trocar conta de um lançamento específico
  const [itemParaTrocar, setItemParaTrocar] = useState<{
    index: number
    item: ItemConciliacaoSicredi
  } | null>(null)
  const [termoBuscaTroca, setTermoBuscaTroca] = useState('')

  // Estado de execução de baixa
  const [progressoBaixa, setProgressoBaixa] = useState<{
    atual: number
    total: number
    mensagem: string
  }>({ atual: 0, total: 0, mensagem: '' })

  const formatarMoeda = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val)

  const formatarData = (dataStr?: string) => {
    if (!dataStr) return '—'
    const limpa = dataStr.slice(0, 10)
    const partes = limpa.split('-')
    if (partes.length === 3) return `${partes[2]}/${partes[1]}/${partes[0]}`
    return dataStr
  }

  // Resumo de contagens
  const resumo = useMemo(() => {
    const total = itensConferencia.length
    const jaBaixados = itensConferencia.filter((i) => i.statusConferencia === 'ja_baixado').length
    const fortes = itensConferencia.filter(
      (i) => i.statusConferencia !== 'ja_baixado' && i.matchInfo?.nivel === 'forte',
    ).length
    const duvidosos = itensConferencia.filter(
      (i) => i.statusConferencia !== 'ja_baixado' && i.matchInfo?.nivel === 'duvidoso',
    ).length
    const semMatch = itensConferencia.filter(
      (i) => i.statusConferencia !== 'ja_baixado' && !i.contaSugerida,
    ).length

    const aceitos = itensConferencia.filter(
      (i) => i.statusConferencia === 'aceito' && i.contaSugerida,
    ).length
    const ignorados = itensConferencia.filter((i) => i.statusConferencia === 'ignorado').length
    const pendentes = itensConferencia.filter(
      (i) =>
        i.statusConferencia !== 'ja_baixado' &&
        (i.statusConferencia === 'pendente' || !i.contaSugerida),
    ).length

    // Boletos do relatório que continuam sem baixa confirmada nesta importação
    // (itens não aceitos e não já baixados: ignorados ou pendentes sem match)
    const faltantes = itensConferencia.filter(
      (i) => i.statusConferencia !== 'aceito' && i.statusConferencia !== 'ja_baixado',
    )

    // A soma da liquidação das contas aceitas usa o valor efetivo de liquidação recebido
    const valorTotalAceito = itensConferencia
      .filter((i) => i.statusConferencia === 'aceito' && i.contaSugerida)
      .reduce((acc, i) => acc + (i.lancamento.valorLiquidado ?? i.lancamento.valor), 0)

    const somaLiquidacaoTodosLancamentos = itensConferencia.reduce(
      (acc, i) => acc + (i.lancamento.valorLiquidado ?? i.lancamento.valor),
      0,
    )

    const somaNominalTodosLancamentos = itensConferencia.reduce(
      (acc, i) => acc + i.lancamento.valor,
      0,
    )

    // Comparação de validação com o rodapé/cabeçalho do relatório Sicredi
    const qtdEsperada = totaisEsperadosRelatorio?.quantidadeBoletosEsperada
    const valLiqEsperado = totaisEsperadosRelatorio?.valorTotalLiquidacaoEsperado
    const valNominalEsperado = totaisEsperadosRelatorio?.valorTotalEsperado

    const diferencaQtdTotal = qtdEsperada !== undefined ? total - qtdEsperada : null
    const diferencaValLiqTotal =
      valLiqEsperado !== undefined ? somaLiquidacaoTodosLancamentos - valLiqEsperado : null

    const bateComRelatorio =
      (qtdEsperada === undefined || Math.abs(total - qtdEsperada) === 0) &&
      (valLiqEsperado === undefined ||
        Math.abs(somaLiquidacaoTodosLancamentos - valLiqEsperado) < 0.05)

    return {
      total,
      fortes,
      duvidosos,
      semMatch,
      jaBaixados,
      aceitos,
      ignorados,
      pendentes,
      faltantes,
      valorTotalAceito,
      somaLiquidacaoTodosLancamentos,
      somaNominalTodosLancamentos,
      qtdEsperada,
      valLiqEsperado,
      valNominalEsperado,
      diferencaQtdTotal,
      diferencaValLiqTotal,
      bateComRelatorio,
    }
  }, [itensConferencia, totaisEsperadosRelatorio])

  // Resetar estado quando abrir/fechar
  const handleReset = () => {
    setEtapa('upload')
    setArquivoSelecionado(null)
    setMarkdownExtraido('')
    setTotaisEsperadosRelatorio(null)
    setItensConferencia([])
    setModoDebugTexto(false)
    setItemParaTrocar(null)
    setContaDestinoId(idContaPadrao)
    setAbaConferencia('todos')
    setFiltroNivel('todos')
    forcarDesbloqueioPointerEvents()
  }

  // Ação de reabertura de uma conta já baixada erroneamente diretamente a partir do modal
  const handleReabrirContaJaBaixada = async (conta: ContaReceber, lancamentoId: string) => {
    try {
      await contasReceberService.reabrirComoPendente(conta.id)
      toast({
        title: 'Baixa desfeita com sucesso',
        description: `A conta "${conta.descricao}" voltou para pendente e está pronta para nova conciliação.`,
      })

      // Atualiza localmente a lista de contas pendentes e recebidas
      const contaReaberta: ContaReceber = {
        ...conta,
        status: 'pendente',
        data_recebimento: undefined,
        valor_recebido: 0,
        tipo_ajuste: undefined,
        valor_ajuste: 0,
        conciliado: false,
        data_conciliacao: undefined,
      }

      setContasRecebidasBackend((prev) => prev.filter((c) => c.id !== conta.id))
      setContasPendentesBackend((prev) => [contaReaberta, ...prev.filter((c) => c.id !== conta.id)])

      // Atualiza o item correspondente no modal para pendente/aceito com a conta reaberta
      setItensConferencia((prev) =>
        prev.map((it) => {
          if (it.lancamento.id === lancamentoId) {
            const match = avaliarMatch(it.lancamento, contaReaberta, {
              toleranciaValor,
              janelaDiasVencimento,
            })
            return {
              ...it,
              contaSugerida: contaReaberta,
              matchInfo: match,
              statusConferencia: match.nivel === 'forte' ? 'aceito' : 'pendente',
              jaBaixadoAnteriormente: false,
              contaJaBaixada: null,
            }
          }
          return it
        }),
      )
    } catch (err: unknown) {
      const mensagemAmigavel = formatarMensagemErroPt(err, 'reabrir a conta')
      toast({
        title: 'Erro ao reabrir conta',
        description: mensagemAmigavel,
        variant: 'destructive',
      })
    }
  }

  const handleOpenChange = (novoOpen: boolean) => {
    if (!novoOpen && (etapa === 'executando' || itemParaTrocar !== null)) {
      return // Não fechar no meio da gravação nem quando houver seletor de troca aberto
    }
    if (!novoOpen) {
      handleReset()
    }
    onOpenChange(novoOpen)
  }

  // Processar envio do PDF
  const handleUploadPdf = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!arquivoSelecionado) {
      toast({
        title: 'Selecione um arquivo PDF',
        description: 'Envie o relatório ou extrato bancário do Sicredi em formato .pdf.',
        variant: 'destructive',
      })
      return
    }

    setProcessandoPdf(true)
    try {
      // 1) Se a base de contas pendentes estiver vazia ou ainda carregando, recarregar a base via await antes de conciliar
      let basePendentes = contasPendentesBackend
      let baseRecebidas = contasRecebidasBackend

      if (basePendentes.length === 0) {
        setCarregandoContasBackend(true)
        try {
          const [pendentesAtualizadas, recebidasAtualizadas] = await Promise.all([
            contasReceberService.listarPendentesParaConciliacao(),
            contasReceberService.listarRecebidasParaConciliacao(500),
          ])
          setContasPendentesBackend(pendentesAtualizadas)
          setContasRecebidasBackend(recebidasAtualizadas)
          basePendentes = pendentesAtualizadas
          baseRecebidas = recebidasAtualizadas
          setErroCarregamentoBase(null)
        } catch (fetchErr) {
          console.error('Falha ao recarregar base de contas para conciliação:', fetchErr)
          // Se houver prop de fallback, usa
          if (contasReceberEmAbertoProp && contasReceberEmAbertoProp.length > 0) {
            basePendentes = contasReceberEmAbertoProp
            setContasPendentesBackend(contasReceberEmAbertoProp)
          }
        } finally {
          setCarregandoContasBackend(false)
        }
      }

      const res = await extratoSicrediService.extrairTextoPdf(arquivoSelecionado)
      if (!res.success || !res.markdown) {
        throw new Error('Não foi possível extrair o conteúdo textual do arquivo PDF.')
      }

      setMarkdownExtraido(res.markdown)

      // Executa o parser calibrado com detecção dos totais de validação do relatório
      const resultadoParse = parseExtratoSicrediCompleto(res.markdown)
      const lancamentos = resultadoParse.lancamentos
      setTotaisEsperadosRelatorio(resultadoParse.totaisRelatorio)

      if (lancamentos.length === 0) {
        toast({
          title: 'Nenhum lançamento de crédito identificado',
          description:
            'O PDF foi lido, mas não foram identificadas linhas compatíveis com o padrão Sicredi. Você pode conferir o texto extraído no modo Depuração.',
          variant: 'destructive',
        })
        setModoDebugTexto(true)
      } else {
        const qtdMsg = resultadoParse.totaisRelatorio.quantidadeBoletosEsperada
          ? `${lancamentos.length} de ${resultadoParse.totaisRelatorio.quantidadeBoletosEsperada} boletos lidos`
          : `${lancamentos.length} boletos lidos`

        toast({
          title: 'Relatório Sicredi processado com sucesso!',
          description: `${qtdMsg}. Base: ${basePendentes.length} pendentes • ${baseRecebidas.length} já baixadas.`,
        })
      }

      // Executa a conciliação exclusiva com pendentes e identificação de já baixados
      const itensConciliados = conciliarExtratoComContas(
        lancamentos,
        basePendentes.length > 0 ? basePendentes : contasReceberEmAberto,
        {
          toleranciaValor,
          janelaDiasVencimento,
        },
        baseRecebidas.length > 0 ? baseRecebidas : contasRecebidasBackend,
      )

      setItensConferencia(itensConciliados)
      setEtapa('conferencia')
    } catch (err: unknown) {
      const error = err as { message?: string; error?: string }
      toast({
        title: 'Erro ao processar PDF do Sicredi',
        description:
          error?.error ||
          error?.message ||
          'Falha na extração do PDF. Verifique se o documento possui camada de texto pesquisável.',
        variant: 'destructive',
      })
    } finally {
      setProcessandoPdf(false)
    }
  }

  // Reexecutar conciliação com novas opções de tolerância ou recalibrar
  const handleRecalcularConciliacao = (
    novoTexto?: string,
    pendentesSobrescritas?: ContaReceber[],
    recebidasSobrescritas?: ContaReceber[],
  ) => {
    const textoParaUsar = novoTexto !== undefined ? novoTexto : markdownExtraido
    if (!textoParaUsar) return

    const basePendentes =
      pendentesSobrescritas ??
      (contasPendentesBackend.length > 0 ? contasPendentesBackend : contasReceberEmAberto)
    const baseRecebidas = recebidasSobrescritas ?? contasRecebidasBackend

    const resultado = parseExtratoSicrediCompleto(textoParaUsar)
    setTotaisEsperadosRelatorio(resultado.totaisRelatorio)
    const reconciliados = conciliarExtratoComContas(
      resultado.lancamentos,
      basePendentes,
      {
        toleranciaValor,
        janelaDiasVencimento,
      },
      baseRecebidas,
    )

    setItensConferencia(reconciliados)
    toast({
      title: 'Conciliação recalculada',
      description: `Parâmetros aplicados: tolerância de R$ ${toleranciaValor.toFixed(2)} e janela de ${janelaDiasVencimento} dias. Base: ${basePendentes.length} pendentes • ${baseRecebidas.length} já baixadas.`,
    })
  }

  // Ações na conferência
  const handleAceitarItem = (index: number) => {
    setItensConferencia((prev) =>
      prev.map((item, idx) =>
        idx === index && item.contaSugerida && item.statusConferencia !== 'ja_baixado'
          ? { ...item, statusConferencia: 'aceito' }
          : item,
      ),
    )
  }

  const handleIgnorarItem = (index: number) => {
    setItensConferencia((prev) =>
      prev.map((item, idx) =>
        idx === index && item.statusConferencia !== 'ja_baixado'
          ? { ...item, statusConferencia: 'ignorado' }
          : item,
      ),
    )
  }

  const handleAceitarTodosFortes = () => {
    setItensConferencia((prev) =>
      prev.map((item) => {
        if (
          item.statusConferencia !== 'ja_baixado' &&
          item.matchInfo?.nivel === 'forte' &&
          item.contaSugerida
        ) {
          return { ...item, statusConferencia: 'aceito' }
        }
        return item
      }),
    )
    toast({
      title: 'Correspondências fortes aceitas',
      description: 'Todos os casamentos de alta confiança foram marcados para confirmação.',
    })
  }

  // Conta temporariamente selecionada no seletor de "Trocar" antes da confirmação
  const [contaSelecionadaNaTroca, setContaSelecionadaNaTroca] = useState<ContaReceber | null>(null)

  // Abrir o diálogo de troca mantendo a conta atual como pré-selecionada
  const handleAbrirTrocarItem = (index: number, item: ItemConciliacaoSicredi) => {
    setItemParaTrocar({ index, item })
    setContaSelecionadaNaTroca(item.contaSugerida || null)
    setTermoBuscaTroca('')
  }

  // Confirmar a escolha da conta selecionada e salvar no lançamento em conferência
  const handleConfirmarTrocaConta = () => {
    try {
      if (!itemParaTrocar || !contaSelecionadaNaTroca) {
        toast({
          title: 'Selecione uma conta',
          description: 'Por favor, selecione uma conta a receber antes de salvar a conciliação.',
          variant: 'destructive',
        })
        return
      }

      const { index, item } = itemParaTrocar
      const contaEscolhida = contaSelecionadaNaTroca

      const novoMatch = avaliarMatch(item.lancamento, contaEscolhida, {
        toleranciaValor,
        janelaDiasVencimento,
      })

      // Atualiza apenas a conferência em memória (sem persistir no banco; persistência é em "Confirmar Baixa")
      setItensConferencia((prev) =>
        prev.map((it, idx) =>
          idx === index
            ? {
                ...it,
                contaSugerida: contaEscolhida,
                matchInfo: novoMatch,
                statusConferencia: 'aceito',
              }
            : it,
        ),
      )

      toast({
        title: 'Correspondência atualizada!',
        description: `Lançamento vinculado a "${contaEscolhida.descricao}" e marcado como aceito para conciliação.`,
      })

      setItemParaTrocar(null)
      setContaSelecionadaNaTroca(null)
      setTermoBuscaTroca('')
      forcarDesbloqueioPointerEvents()
    } catch (err: unknown) {
      const msg = formatarMensagemErroPt(err, 'trocar a conta selecionada')
      toast({
        title: 'Erro ao trocar conta',
        description: msg,
        variant: 'destructive',
      })
      forcarDesbloqueioPointerEvents()
    }
  }

  const handleCancelarTroca = () => {
    setItemParaTrocar(null)
    setContaSelecionadaNaTroca(null)
    setTermoBuscaTroca('')
    forcarDesbloqueioPointerEvents()
  }

  // Executar a baixa das contas confirmadas
  const handleConfirmarBaixaEmLote = async () => {
    const itensParaBaixar = itensConferencia.filter(
      (i) => i.statusConferencia === 'aceito' && i.contaSugerida,
    )

    if (itensParaBaixar.length === 0) {
      toast({
        title: 'Nenhum lançamento aceito',
        description: 'Aceite ao menos uma correspondência para efetuar a baixa das contas.',
        variant: 'destructive',
      })
      return
    }

    setEtapa('executando')
    setProgressoBaixa({
      atual: 0,
      total: itensParaBaixar.length,
      mensagem: 'Iniciando baixa de contas a receber...',
    })

    let baixadosComSucesso = 0
    const erros: string[] = []

    for (let i = 0; i < itensParaBaixar.length; i++) {
      const item = itensParaBaixar[i]
      const conta = item.contaSugerida!
      const lanc = item.lancamento

      setProgressoBaixa({
        atual: i + 1,
        total: itensParaBaixar.length,
        mensagem: `Baixando [${i + 1}/${itensParaBaixar.length}]: ${conta.descricao}...`,
      })

      try {
        // Data do crédito do extrato como data de recebimento (no meio do dia UTC)
        // REQUISITO REAL: Data Liquidação (não a de vencimento) é a data da baixa
        const dataCreditoIso = `${lanc.data} 12:00:00.000Z`

        // Número do documento: prioriza o doc do extrato ou o doc da conta
        const docFinal =
          conta.numero_documento ||
          lanc.numeroDocumento.trim() ||
          conta.identificador_titulo ||
          null

        // O valor recebido na baixa deve ser o valor efetivamente liquidado no Sicredi
        const valorNominal = Number(conta.valor || 0)
        const valorRealLiquidado = Number(lanc.valorLiquidado ?? lanc.valor ?? 0)
        let tipoAjuste: 'nenhum' | 'desconto' | 'juros' | null = null
        let valorAjuste: number | null = null

        const dif = valorRealLiquidado - valorNominal
        if (Math.abs(dif) > 0.01) {
          if (dif > 0) {
            tipoAjuste = 'juros'
            valorAjuste = Number(dif.toFixed(2))
          } else {
            tipoAjuste = 'desconto'
            valorAjuste = Number(Math.abs(dif).toFixed(2))
          }
        }

        // Executa a baixa com os MESMOS campos e regras do modal Confirmar Recebimento
        await contasReceberService.atualizar(conta.id, {
          status: 'recebido',
          data_recebimento: dataCreditoIso,
          valor_recebido: valorRealLiquidado > 0 ? valorRealLiquidado : valorNominal,
          tipo_pagamento: 'boleto',
          numero_documento: docFinal,
          tipo_ajuste: tipoAjuste,
          valor_ajuste: valorAjuste,
          tipo_valor_ajuste: tipoAjuste ? 'reais' : null,
          conta: contaDestinoId !== 'nenhuma' ? contaDestinoId : null,
          conciliado: true,
          data_conciliacao: new Date().toISOString(),
        })

        // Geração opcional de recibo em lote
        if (gerarRecibosLote) {
          try {
            const clienteNome = conta.expand?.cliente?.nome || 'Cliente / Aluno'
            const docCliente = conta.expand?.cliente?.cpf_cnpj || ''
            await recibosService.criar({
              tipo: 'Vinculado',
              origem: 'Contas a Receber',
              natureza: 'Entrada',
              referencia_id: conta.id,
              nome_pessoa: clienteNome,
              documento: docCliente,
              valor: calcularValorReciboContaReceber({
                valor: valorNominal,
                valor_recebido: valorRealLiquidado,
              }),
              data: dataCreditoIso,
              descricao: `Recebimento Sicredi referente a: ${conta.descricao}${conta.curso ? ` (${conta.curso})` : ''}${docFinal ? ` (Boleto: ${docFinal})` : ''}`,
              forma_pagamento: 'BOLETO',
              observacao: `Baixa via Importação de Extrato Sicredi. Linha extrato: "${lanc.linhaOriginal}"`,
            })
          } catch (recErr) {
            console.warn('Erro ao auto-gerar recibo em lote:', recErr)
          }
        }

        baixadosComSucesso++
      } catch (errRec: unknown) {
        const msgFormatada = formatarMensagemErroPt(errRec, 'salvar a conciliação')
        erros.push(`${conta.descricao}: ${msgFormatada}`)
      }
    }

    toast({
      title: 'Importação e baixa concluídas!',
      description: `${baixadosComSucesso} conta(s) baixada(s) com sucesso com data de crédito do Sicredi.${erros.length > 0 ? ` (${erros.length} com falha)` : ''}`,
    })

    await onBaixaConcluida()
    handleOpenChange(false)
  }

  // Filtragem dos itens exibidos na conferência
  const itensFiltrados = useMemo(() => {
    return itensConferencia.filter((item) => {
      // Filtro de aba rápida
      if (abaConferencia === 'faltantes') {
        const isFaltante =
          item.statusConferencia !== 'aceito' && item.statusConferencia !== 'ja_baixado'
        if (!isFaltante) return false
      }

      // Filtro por nível / status
      if (
        filtroNivel === 'fortes' &&
        (item.statusConferencia === 'ja_baixado' || item.matchInfo?.nivel !== 'forte')
      )
        return false
      if (
        filtroNivel === 'duvidosos' &&
        (item.statusConferencia === 'ja_baixado' || item.matchInfo?.nivel !== 'duvidoso')
      )
        return false
      if (
        filtroNivel === 'sem_match' &&
        (item.statusConferencia === 'ja_baixado' || item.contaSugerida !== null)
      )
        return false
      if (filtroNivel === 'ja_baixados' && item.statusConferencia !== 'ja_baixado') return false
      if (
        filtroNivel === 'faltantes' &&
        (item.statusConferencia === 'aceito' || item.statusConferencia === 'ja_baixado')
      )
        return false

      // Busca por texto
      if (buscaConferencia.trim()) {
        const termo = buscaConferencia.toLowerCase()
        const matchDescLanc = item.lancamento.descricao.toLowerCase().includes(termo)
        const matchDocLanc = item.lancamento.numeroDocumento.toLowerCase().includes(termo)
        const matchDescConta = (item.contaSugerida?.descricao || '').toLowerCase().includes(termo)
        const matchDocConta = (item.contaSugerida?.numero_documento || '')
          .toLowerCase()
          .includes(termo)
        const matchCliente = (item.contaSugerida?.expand?.cliente?.nome || '')
          .toLowerCase()
          .includes(termo)

        if (!matchDescLanc && !matchDocLanc && !matchDescConta && !matchDocConta && !matchCliente) {
          return false
        }
      }

      return true
    })
  }, [itensConferencia, filtroNivel, buscaConferencia, abaConferencia])

  // Contas candidatas para troca manual
  const contasDisponiveisParaTroca = useMemo(() => {
    if (!termoBuscaTroca.trim()) return contasReceberEmAberto.slice(0, 20)
    const t = termoBuscaTroca.toLowerCase()
    return contasReceberEmAberto
      .filter((c) => {
        const desc = (c.descricao || '').toLowerCase()
        const doc = (c.numero_documento || '').toLowerCase()
        const cli = (c.expand?.cliente?.nome || '').toLowerCase()
        const curso = (c.curso || '').toLowerCase()
        return desc.includes(t) || doc.includes(t) || cli.includes(t) || curso.includes(t)
      })
      .slice(0, 30)
  }, [contasReceberEmAberto, termoBuscaTroca])

  return (
    <>
      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent
          onPointerDownOutside={(e) => {
            if (itemParaTrocar !== null) {
              e.preventDefault()
            }
          }}
          onInteractOutside={(e) => {
            if (itemParaTrocar !== null) {
              e.preventDefault()
            }
          }}
          className="w-[98vw] sm:w-[96vw] lg:w-[95vw] xl:w-[94vw] max-w-[1680px] h-[94vh] max-h-[94vh] flex flex-col p-0 overflow-hidden bg-[#151821] border-[#222736] text-slate-100 shadow-2xl"
        >
          {/* Header Fixo */}
          <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#11131B] shrink-0">
            <div className="flex items-start sm:items-center justify-between gap-3">
              <div className="flex items-start sm:items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-lg bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/20 flex items-center justify-center font-bold shrink-0 mt-0.5 sm:mt-0">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2 flex-wrap">
                    <span>Importar Extrato Sicredi</span>
                    <Badge
                      variant="outline"
                      className="text-[10px] bg-emerald-500/10 text-emerald-400 border-emerald-500/30"
                    >
                      Bancário / Cobrança
                    </Badge>
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-400 mt-0.5 flex items-center gap-2 flex-wrap">
                    <span>
                      Upload de PDF bancário Sicredi, leitura resiliente e conciliação em 2 níveis
                      (Exato + Semelhança)
                    </span>
                    <span className="text-slate-500 hidden sm:inline">•</span>
                    <span
                      className={`inline-flex items-center gap-1 font-medium px-2 py-0.5 rounded text-[11px] ${
                        contasPendentesBackend.length === 0 && !carregandoContasBackend
                          ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                          : 'bg-[#151821] text-slate-300 border border-[#222736]'
                      }`}
                    >
                      {carregandoContasBackend ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin text-[#D4AF37]" />
                          <span>Atualizando base de contas...</span>
                        </>
                      ) : (
                        <>
                          <span>
                            Base: <strong>{contasPendentesBackend.length} pendentes</strong> •{' '}
                            <strong>{contasRecebidasBackend.length} já baixadas</strong>
                          </span>
                        </>
                      )}
                    </span>
                    {!carregandoContasBackend && (
                      <button
                        type="button"
                        onClick={() => recarregarBaseContas()}
                        className="text-[11px] text-[#D4AF37] hover:underline flex items-center gap-1 font-medium"
                        title="Recarregar contas pendentes e já recebidas do backend"
                      >
                        <RefreshCw className="h-2.5 w-2.5" />
                        Recarregar
                      </button>
                    )}
                  </DialogDescription>
                </div>
              </div>

              {/* Botões do topo: Alternar Modo Depuração e Configurações */}
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setMostrarConfiguracoes(!mostrarConfiguracoes)}
                  className={`h-8 text-xs border-[#222736] gap-1 bg-[#0B0C11] ${mostrarConfiguracoes ? 'text-[#D4AF37] font-semibold' : 'text-slate-300 hover:bg-[#151821]'}`}
                  title="Configurar tolerância de valor e janela de vencimento"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Ajustar Parâmetros</span>
                </Button>

                {markdownExtraido && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setModoDebugTexto(!modoDebugTexto)}
                    className={`h-8 text-xs border-[#E5E9F0] gap-1 ${modoDebugTexto ? 'bg-[#0F4C81] text-white' : 'text-slate-600'}`}
                    title="Exibir texto bruto extraído para depuração e calibração de layout"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">
                      {modoDebugTexto ? 'Ocultar Texto Bruto' : 'Texto Bruto (Debug)'}
                    </span>
                  </Button>
                )}
              </div>
            </div>

            {/* Painel expansível de configurações de conciliação */}
            {mostrarConfiguracoes && (
              <div className="mt-3 p-3 bg-[#0B0C11] rounded-xl border border-[#222736] animate-fade-in text-xs space-y-3">
                <div className="flex items-center gap-1.5 text-slate-200 font-semibold">
                  <SlidersHorizontal className="h-4 w-4 text-[#D4AF37]" />
                  <span>Parâmetros de Tolerância e Calibração da Conciliação</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <Label className="text-[11px] text-slate-300 font-medium">
                      Tolerância de Valor (± R$)
                    </Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={toleranciaValor}
                      onChange={(e) => setToleranciaValor(parseFloat(e.target.value) || 0)}
                      className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100 mt-1"
                      placeholder="0.05"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Padrão ± R$ 0,05 (diferenças de até R$ 3,50 são consideradas tarifas
                      bancárias).
                    </p>
                  </div>

                  <div>
                    <Label className="text-[11px] text-slate-300 font-medium">
                      Janela de Dias entre Vencimento e Crédito (± dias)
                    </Label>
                    <Input
                      type="number"
                      value={janelaDiasVencimento}
                      onChange={(e) => setJanelaDiasVencimento(parseInt(e.target.value, 10) || 0)}
                      className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100 mt-1"
                      placeholder="15"
                    />
                    <p className="text-[10px] text-slate-400 mt-0.5">
                      Padrão 15 dias para cobrir pagamentos em atraso ou antecipados.
                    </p>
                  </div>
                </div>

                {markdownExtraido && (
                  <div className="flex justify-end pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleRecalcularConciliacao()}
                      className="h-7 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold"
                    >
                      <RefreshCw className="h-3 w-3 mr-1" />
                      Recalcular com Novos Parâmetros
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Modo Debug do Texto Bruto */}
          {modoDebugTexto && markdownExtraido && (
            <div className="p-4 bg-slate-900 text-slate-100 border-b border-slate-800 text-xs max-h-56 overflow-y-auto font-mono space-y-2">
              <div className="flex items-center justify-between text-slate-400 pb-1 border-b border-slate-700">
                <span className="font-semibold text-emerald-400">
                  Visualização do Texto Bruto Extraído (Markdown / PDF):
                </span>
                <span className="text-[10px]">
                  Use esta área para inspecionar as colunas e formatos do relatório real do Sicredi.
                </span>
              </div>
              <textarea
                value={markdownExtraido}
                onChange={(e) => {
                  setMarkdownExtraido(e.target.value)
                }}
                className="w-full h-32 bg-slate-950 text-slate-200 text-[11px] p-2 rounded border border-slate-700 focus:outline-none"
              />
              <div className="flex justify-end">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => handleRecalcularConciliacao(markdownExtraido)}
                  className="h-6 text-[10px] gap-1"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  Reprocessar Texto Editado Acima
                </Button>
              </div>
            </div>
          )}

          {/* CORPO: ETAPA 1 (UPLOAD) */}
          {etapa === 'upload' && (
            <div className="p-6 flex-1 overflow-y-auto space-y-5">
              {/* Alerta caso a base de contas pendentes esteja vazia ou com erro */}
              {contasPendentesBackend.length === 0 && !carregandoContasBackend && (
                <div className="p-4 bg-amber-500/10 rounded-xl border border-amber-500/30 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-bold text-amber-300">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      <span>Atenção: Base de contas pendentes vazia no sistema</span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => recarregarBaseContas()}
                      className="h-7 text-xs bg-amber-600 hover:bg-amber-500 text-white font-medium gap-1"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Recarregar Base
                    </Button>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Não foram encontradas contas a receber com status "pendente" para conciliar. Se
                    você importar o extrato agora, os lançamentos ficarão como "sem
                    correspondência". Clique em{' '}
                    <strong className="text-amber-200">Recarregar Base</strong> antes de enviar o
                    arquivo ou certifique-se de que há boletos cadastrados em aberto.
                    {erroCarregamentoBase && (
                      <span className="block mt-1 font-mono text-[10px] text-rose-400">
                        Detalhe do erro: {erroCarregamentoBase}
                      </span>
                    )}
                  </p>
                </div>
              )}

              <div className="border-2 border-dashed border-[#E5E9F0] rounded-xl p-8 text-center bg-slate-50/50 hover:bg-slate-50 transition-colors">
                <input
                  id="arquivoPdfSicredi"
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) setArquivoSelecionado(f)
                  }}
                />
                <label
                  htmlFor="arquivoPdfSicredi"
                  className="cursor-pointer flex flex-col items-center justify-center space-y-3"
                >
                  <div className="h-14 w-14 rounded-full bg-[#0F4C81]/10 text-[#0F4C81] flex items-center justify-center">
                    <UploadCloud className="h-7 w-7" />
                  </div>
                  <div>
                    <span className="text-sm font-semibold text-[#0F4C81] hover:underline">
                      Clique para selecionar o PDF do Sicredi
                    </span>
                    <p className="text-xs text-slate-500 mt-1">
                      Relatório de Liquidação de Cobrança ou Extrato de Conta Corrente (.pdf)
                    </p>
                  </div>
                </label>

                {arquivoSelecionado && (
                  <div className="mt-4 p-3 bg-white rounded-lg border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between max-w-md mx-auto">
                    <div className="flex items-center gap-2 truncate">
                      <FileText className="h-4 w-4 shrink-0 text-emerald-600" />
                      <span className="font-semibold truncate">{arquivoSelecionado.name}</span>
                    </div>
                    <span className="text-[10px] text-slate-500 shrink-0 ml-2">
                      {(arquivoSelecionado.size / 1024).toFixed(1)} KB
                    </span>
                  </div>
                )}
              </div>

              {/* Dica sobre a conciliação */}
              <div className="p-4 bg-teal-50/60 rounded-xl border border-teal-200 text-xs text-teal-900 space-y-2">
                <div className="flex items-center gap-2 font-semibold text-teal-800">
                  <ShieldCheck className="h-4 w-4 text-[#00A3A1]" />
                  <span>Como funciona a conciliação inteligente do Sicredi:</span>
                </div>
                <ul className="list-disc pl-5 space-y-1 text-teal-800/90 text-[11px]">
                  <li>
                    <strong>1) Correspondência Exata:</strong> Trecho numérico do boleto (ex.:
                    extrato <code>102007</code> casa com <code>INGLES 26/102007</code>) —
                    pré-marcado como <strong>casamento forte</strong>.
                  </li>
                  <li>
                    <strong>2) Conciliação por Semelhança:</strong> Para boletos antigos ou
                    nomenclaturas alteradas, analisa sequências numéricas parciais (3+ dígitos),
                    similaridade do nome do cliente/curso, tolerância de valor (incluindo possíveis
                    tarifas) e proximidade de datas — classificando em <strong>forte</strong> ou{' '}
                    <strong>duvidoso</strong>.
                  </li>
                  <li>
                    <strong>Conferência Prévia Garantida:</strong> Nenhuma conta é alterada ou
                    baixada sem que você revise e confirme na tela seguinte.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {/* CORPO: ETAPA 2 (CONFERÊNCIA) */}
          {etapa === 'conferencia' && (
            <div className="flex-1 flex flex-col min-h-0 min-w-0 overflow-hidden">
              {/* Barra de Ações e Resumo - Quebra responsiva em linhas */}
              <div className="p-3 sm:p-4 border-b border-[#222736] bg-[#11131B] flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-2.5 shrink-0">
                {/* Indicadores rápidos */}
                <div className="flex items-center gap-2 flex-wrap text-xs min-w-0">
                  <span className="font-semibold text-slate-200 shrink-0">
                    Lançamentos: {resumo.total}
                  </span>
                  <span className="text-slate-500">•</span>
                  <Badge
                    variant="outline"
                    className="bg-emerald-500/15 text-emerald-400 border-emerald-500/30 font-semibold text-[10px] cursor-pointer hover:bg-emerald-500/20 transition-colors"
                    onClick={() => {
                      setAbaConferencia('todos')
                      setFiltroNivel('fortes')
                    }}
                  >
                    {resumo.fortes} Fortes
                  </Badge>
                  <Badge
                    variant="outline"
                    className="bg-amber-500/15 text-amber-300 border-amber-500/30 font-semibold text-[10px] cursor-pointer hover:bg-amber-500/20 transition-colors"
                    onClick={() => {
                      setAbaConferencia('todos')
                      setFiltroNivel('duvidosos')
                    }}
                  >
                    {resumo.duvidosos} Duvidosos
                  </Badge>
                  {resumo.semMatch > 0 && (
                    <Badge
                      variant="outline"
                      className="bg-rose-500/15 text-rose-400 border-rose-500/30 font-semibold text-[10px] cursor-pointer hover:bg-rose-500/20 transition-colors"
                      onClick={() => {
                        setAbaConferencia('todos')
                        setFiltroNivel('sem_match')
                      }}
                    >
                      {resumo.semMatch} Sem Match
                    </Badge>
                  )}
                  {resumo.jaBaixados > 0 && (
                    <Badge
                      variant="outline"
                      className="bg-slate-500/15 text-slate-300 border-slate-500/30 font-semibold text-[10px] cursor-pointer hover:bg-slate-500/20 transition-colors"
                      onClick={() => {
                        setAbaConferencia('todos')
                        setFiltroNivel('ja_baixados')
                      }}
                    >
                      ✅ {resumo.jaBaixados} Já baixados
                    </Badge>
                  )}
                  {resumo.faltantes.length > 0 && (
                    <Badge
                      variant="outline"
                      className="bg-orange-500/15 text-orange-300 border-orange-500/30 font-semibold text-[10px] cursor-pointer hover:bg-orange-500/20 transition-colors"
                      onClick={() => {
                        setAbaConferencia('faltantes')
                        setFiltroNivel('todos')
                      }}
                    >
                      ⚠️ {resumo.faltantes.length} Faltantes
                    </Badge>
                  )}
                  <span className="text-slate-500">•</span>
                  <span className="text-emerald-400 font-bold whitespace-nowrap font-mono tabular-nums">
                    Prontos para baixa: {resumo.aceitos} ({formatarMoeda(resumo.valorTotalAceito)})
                  </span>
                  <span className="text-slate-500 hidden md:inline">•</span>
                  <span className="text-slate-400 text-[11px] bg-[#0B0C11] px-2 py-0.5 rounded border border-[#222736]">
                    Base:{' '}
                    <strong className="text-slate-200">
                      {contasPendentesBackend.length} pendentes
                    </strong>{' '}
                    •{' '}
                    <strong className="text-slate-200">
                      {contasRecebidasBackend.length} já baixadas
                    </strong>
                  </span>
                </div>

                {/* Botão de aceitar todos os fortes */}
                <div className="flex items-center gap-2 shrink-0 self-end lg:self-auto">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAceitarTodosFortes}
                    className="h-8 text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-medium shadow-xs gap-1.5"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Aceitar Todos os Fortes ({resumo.fortes})
                  </Button>
                </div>
              </div>

              {/* CARD DE VALIDAÇÃO COM O CABEÇALHO / RODAPÉ DO RELATÓRIO REAL */}
              <div
                className={`px-4 py-2 border-b text-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-2 shrink-0 ${
                  resumo.bateComRelatorio && resumo.qtdEsperada
                    ? 'bg-emerald-50/80 border-emerald-200 text-emerald-900'
                    : resumo.qtdEsperada
                      ? 'bg-amber-500/10 border-amber-500/30 text-slate-300'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                }`}
              >
                <div className="flex items-center gap-2 flex-wrap min-w-0">
                  {resumo.bateComRelatorio && resumo.qtdEsperada ? (
                    <div className="flex items-center gap-1.5 font-semibold text-emerald-700 shrink-0">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>Conferência de Integridade: 100% dos boletos identificados</span>
                    </div>
                  ) : resumo.qtdEsperada ? (
                    <div className="flex items-center gap-1.5 font-semibold text-amber-300 shrink-0">
                      <AlertTriangle className="h-4 w-4 text-amber-400" />
                      <span>Divergência com os totais declarados no relatório</span>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 font-medium text-slate-600 shrink-0">
                      <Info className="h-4 w-4 text-[#0F4C81]" />
                      <span>Totais do lote extraído</span>
                    </div>
                  )}

                  <span className="text-slate-400">|</span>
                  <span className="whitespace-nowrap">
                    Qtd Lida: <strong>{resumo.total}</strong>
                    {resumo.qtdEsperada !== undefined && (
                      <span className="text-slate-500"> / Esperada: {resumo.qtdEsperada}</span>
                    )}
                  </span>

                  <span className="text-slate-400">•</span>
                  <span className="whitespace-nowrap">
                    Soma Liquidação:{' '}
                    <strong>{formatarMoeda(resumo.somaLiquidacaoTodosLancamentos)}</strong>
                    {resumo.valLiqEsperado !== undefined && (
                      <span className="text-slate-500">
                        {' '}
                        / Esperada: {formatarMoeda(resumo.valLiqEsperado)}
                      </span>
                    )}
                  </span>

                  {resumo.valNominalEsperado !== undefined && (
                    <>
                      <span className="text-slate-400">•</span>
                      <span className="text-slate-600 text-[11px] whitespace-nowrap">
                        Valor Nominal Total: {formatarMoeda(resumo.somaNominalTodosLancamentos)}{' '}
                        (Relatório: {formatarMoeda(resumo.valNominalEsperado)})
                      </span>
                    </>
                  )}
                </div>

                <div className="shrink-0">
                  {resumo.bateComRelatorio && resumo.qtdEsperada ? (
                    <Badge className="bg-emerald-600 text-white border-0 text-[10px] font-semibold">
                      ✓ Nenhum boleto ficou de fora
                    </Badge>
                  ) : resumo.qtdEsperada ? (
                    <Badge
                      variant="outline"
                      className="bg-amber-500/15 text-amber-300 border-amber-500/30 text-[10px]"
                    >
                      Diferença: {Math.abs(resumo.diferencaQtdTotal || 0)} item(ns)
                    </Badge>
                  ) : null}
                </div>
              </div>

              {/* Abas e Filtros da tabela de conferência - Reorganizado responsivamente sem estourar largura */}
              <div className="p-3 bg-[#0B0C11] border-b border-[#222736] flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between shrink-0">
                {/* Abas Rápidas: Todos os Lançamentos vs Boletos Faltantes */}
                <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                  <Button
                    type="button"
                    size="sm"
                    variant={abaConferencia === 'todos' ? 'default' : 'outline'}
                    onClick={() => {
                      setAbaConferencia('todos')
                      setFiltroNivel('todos')
                    }}
                    className={`h-8 text-xs ${
                      abaConferencia === 'todos'
                        ? 'bg-[#D4AF37] text-slate-950 font-bold'
                        : 'bg-[#151821] border-[#222736] text-slate-300 hover:bg-[#222736]'
                    }`}
                  >
                    Todos ({resumo.total})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={abaConferencia === 'faltantes' ? 'default' : 'outline'}
                    onClick={() => {
                      setAbaConferencia('faltantes')
                      setFiltroNivel('todos')
                    }}
                    className={`h-8 text-xs gap-1.5 ${
                      abaConferencia === 'faltantes'
                        ? 'bg-orange-600 hover:bg-orange-500 text-white font-semibold'
                        : 'bg-[#151821] border-orange-500/30 text-orange-300 hover:bg-orange-500/10'
                    }`}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" />
                    Boletos Faltantes ({resumo.faltantes.length})
                  </Button>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 flex-1 w-full min-w-0">
                  <div className="relative flex-1 min-w-0">
                    <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                    <Input
                      placeholder="Filtrar por descrição, cliente, boleto ou documento..."
                      value={buscaConferencia}
                      onChange={(e) => setBuscaConferencia(e.target.value)}
                      className="pl-8 text-xs bg-white h-8 border-[#E5E9F0] w-full"
                    />
                  </div>

                  <Select
                    value={filtroNivel}
                    onValueChange={(val) => setFiltroNivel(val as typeof filtroNivel)}
                  >
                    <SelectTrigger className="w-full sm:w-[180px] h-8 text-xs bg-white border-[#E5E9F0] shrink-0">
                      <SelectValue placeholder="Situação" />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="todos" className="text-xs">
                        Todos os Status
                      </SelectItem>
                      <SelectItem value="fortes" className="text-xs">
                        Apenas Fortes
                      </SelectItem>
                      <SelectItem value="duvidosos" className="text-xs">
                        Apenas Duvidosos
                      </SelectItem>
                      <SelectItem value="sem_match" className="text-xs">
                        Sem Correspondência
                      </SelectItem>
                      <SelectItem value="ja_baixados" className="text-xs">
                        Já Baixados Anteriormente
                      </SelectItem>
                      <SelectItem value="faltantes" className="text-xs">
                        Apenas Faltantes
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Alerta destacado caso todos tenham ficado sem match e a base de pendentes esteja vazia */}
              {resumo.total > 0 &&
                resumo.semMatch === resumo.total &&
                contasPendentesBackend.length === 0 && (
                  <div className="m-4 p-4 bg-rose-50 border border-rose-300 rounded-xl text-rose-900 text-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-bold text-sm text-rose-800">
                          Nenhum boleto encontrado: Base de contas a receber vazia
                        </div>
                        <p className="text-[11px] text-rose-700 mt-0.5 leading-relaxed">
                          A consulta de contas pendentes no banco retornou 0 registros durante a
                          conciliação. Clique em <strong>Recarregar Base e Reconciliar</strong> para
                          buscar novamente as contas pendentes e refazer a correspondência
                          automaticamente.
                        </p>
                      </div>
                    </div>
                    <Button
                      type="button"
                      onClick={async () => {
                        const res = await recarregarBaseContas()
                        if (res) {
                          handleRecalcularConciliacao(undefined, res.pendentes, res.recebidas)
                        }
                      }}
                      disabled={carregandoContasBackend}
                      className="shrink-0 bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 gap-1.5 shadow-xs"
                    >
                      {carregandoContasBackend ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <RefreshCw className="h-3.5 w-3.5" />
                      )}
                      Recarregar Base e Reconciliar
                    </Button>
                  </div>
                )}

              {/* Tabela de Conferência com Rolagem Interna - Usando 100% da largura sem overflow horizontal */}
              <div className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 space-y-3 min-w-0">
                {itensFiltrados.length === 0 ? (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    Nenhum lançamento corresponde ao filtro aplicado.
                  </div>
                ) : (
                  itensFiltrados.map((item) => {
                    const originalIndex = itensConferencia.findIndex(
                      (it) => it.lancamento.id === item.lancamento.id,
                    )
                    const lanc = item.lancamento
                    const conta = item.contaSugerida
                    const match = item.matchInfo
                    const isAceito = item.statusConferencia === 'aceito'
                    const isIgnorado = item.statusConferencia === 'ignorado'

                    return (
                      <div
                        key={lanc.id}
                        className={`p-3 sm:p-3.5 rounded-xl border transition-all min-w-0 ${
                          isIgnorado
                            ? 'bg-slate-50/60 border-slate-200 opacity-60'
                            : isAceito
                              ? 'bg-white border-emerald-300 shadow-xs'
                              : 'bg-white border-[#E5E9F0]'
                        }`}
                      >
                        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 min-w-0">
                          {/* Lado Esquerdo: Lançamento do Extrato */}
                          <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                                📅 Crédito: {formatarData(lanc.data)}
                              </span>
                              {lanc.dataVencimento && (
                                <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                  (Venc: {formatarData(lanc.dataVencimento)})
                                </span>
                              )}
                              {lanc.numeroDocumento && (
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[10px] bg-slate-100 text-slate-700 border-slate-300 font-bold shrink-0"
                                  title="Número do Documento do Extrato"
                                >
                                  Nº Doc: {lanc.numeroDocumento}
                                </Badge>
                              )}
                              {lanc.nossoNumero && (
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[10px] bg-blue-50 text-blue-700 border-blue-200 shrink-0"
                                  title="Nosso Número Sicredi"
                                >
                                  Nosso Nº: {lanc.nossoNumero}
                                </Badge>
                              )}
                              <span
                                className="text-xs font-bold text-emerald-700 whitespace-nowrap"
                                title="Valor de Liquidação (Crédito efetivo)"
                              >
                                {formatarMoeda(lanc.valorLiquidado ?? lanc.valor)}
                              </span>
                              {lanc.valor !== lanc.valorLiquidado && (
                                <span className="text-[10px] text-slate-400 line-through whitespace-nowrap">
                                  {formatarMoeda(lanc.valor)}
                                </span>
                              )}
                              {lanc.situacao && (
                                <Badge
                                  variant="outline"
                                  className="text-[9px] bg-slate-100 text-slate-600 border-slate-200 uppercase shrink-0"
                                >
                                  {lanc.situacao}
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs font-semibold text-slate-800 break-words line-clamp-2">
                              {lanc.pagador || lanc.descricao}
                            </div>
                            <div
                              className="text-[10px] text-slate-400 font-mono truncate"
                              title={lanc.linhaOriginal}
                            >
                              Linha original: "{lanc.linhaOriginal}"
                            </div>
                          </div>

                          {/* Centro: Seta de Casamento */}
                          <div className="flex items-center justify-center shrink-0 px-1 text-slate-300 hidden xl:flex">
                            <ArrowRight className="h-4 w-4" />
                          </div>

                          {/* Lado Direito: Conta a Receber Sugerida OU Já Baixada */}
                          <div className="flex-1 min-w-0 space-y-1 bg-slate-50/80 p-2.5 rounded-lg border border-slate-200/80">
                            {item.statusConferencia === 'ja_baixado' ? (
                              <>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[200px] sm:max-w-xs">
                                      {item.contaJaBaixada?.expand?.cliente?.nome ||
                                        conta?.expand?.cliente?.nome ||
                                        'Cliente'}
                                    </span>
                                    {(item.contaJaBaixada?.numero_documento ||
                                      conta?.numero_documento) && (
                                      <Badge
                                        variant="outline"
                                        className="font-mono text-[10px] font-bold text-slate-700 bg-slate-100 border-slate-300 shrink-0"
                                      >
                                        🏷️{' '}
                                        {item.contaJaBaixada?.numero_documento ||
                                          conta?.numero_documento}
                                      </Badge>
                                    )}
                                  </div>

                                  <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-bold gap-1 shrink-0">
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />✅ já
                                    baixado
                                  </Badge>
                                </div>

                                <div className="text-xs text-slate-800 font-medium break-words">
                                  {item.contaJaBaixada?.descricao || conta?.descricao}
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-1">
                                  <span>
                                    Baixado em:{' '}
                                    {formatarData(
                                      item.contaJaBaixada?.data_recebimento ||
                                        conta?.data_recebimento ||
                                        item.contaJaBaixada?.updated,
                                    )}
                                  </span>
                                  <span className="font-semibold text-emerald-800">
                                    Valor recebido:{' '}
                                    {formatarMoeda(
                                      item.contaJaBaixada?.valor_recebido ||
                                        conta?.valor_recebido ||
                                        lanc.valorLiquidado ||
                                        lanc.valor,
                                    )}
                                  </span>
                                </div>

                                <div className="text-[10px] text-slate-500 pt-0.5 border-t border-slate-200/60 mt-1">
                                  Esta conta já consta liquidada no sistema.
                                </div>
                              </>
                            ) : conta ? (
                              <>
                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                  <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                    <span className="text-[11px] font-semibold text-slate-700 truncate max-w-[200px] sm:max-w-xs">
                                      {conta.expand?.cliente?.nome || 'Cliente não atribuído'}
                                    </span>
                                    {conta.numero_documento && (
                                      <Badge
                                        variant="outline"
                                        className="font-mono text-[10px] font-bold text-[#0F4C81] bg-[#0F4C81]/10 border-[#0F4C81]/30 shrink-0"
                                      >
                                        🏷️ {conta.numero_documento}
                                      </Badge>
                                    )}
                                  </div>

                                  {/* Badge de Nível de Match */}
                                  {match?.nivel === 'forte' ? (
                                    <Badge className="bg-emerald-100 text-emerald-800 border-0 text-[10px] font-semibold gap-1 shrink-0">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Forte ({match.score} pts
                                      {match.tipo === 'exato' ? ' • Exato' : ' • Semelhança'})
                                    </Badge>
                                  ) : match?.nivel === 'duvidoso' ? (
                                    <Badge className="bg-amber-100 text-amber-800 border-0 text-[10px] font-semibold gap-1 shrink-0">
                                      <AlertTriangle className="h-3 w-3" />
                                      Duvidoso ({match?.score || 0} pts)
                                    </Badge>
                                  ) : null}
                                </div>

                                <div className="text-xs text-slate-800 font-medium break-words">
                                  {conta.descricao}
                                  {conta.curso && (
                                    <span className="text-[10px] text-[#EA580C] ml-1">
                                      ({conta.curso})
                                    </span>
                                  )}
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-slate-500 flex-wrap gap-1">
                                  <span>Vencimento: {formatarData(conta.data_vencimento)}</span>
                                  <span className="font-semibold text-slate-700">
                                    Valor conta: {formatarMoeda(conta.valor)}
                                  </span>
                                </div>

                                {match?.motivos && match.motivos.length > 0 && (
                                  <div className="text-[10px] text-slate-500 pt-0.5 border-t border-slate-200/60 mt-1 flex flex-wrap gap-1">
                                    {match.motivos.map((m, mIdx) => (
                                      <span
                                        key={mIdx}
                                        className="bg-white px-1.5 py-0.5 rounded border border-slate-200"
                                      >
                                        ✓ {m}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className="py-2 text-center text-xs text-rose-600 font-medium flex items-center justify-center gap-1.5">
                                <HelpCircle className="h-4 w-4" />
                                <span>Nenhuma conta pendente correspondente encontrada.</span>
                              </div>
                            )}
                          </div>

                          {/* Ações por Linha: Aceitar / Trocar / Ignorar / Reabrir */}
                          <div className="flex items-center gap-1.5 shrink-0 justify-end pt-2 xl:pt-0 border-t xl:border-t-0 border-slate-100">
                            {item.statusConferencia === 'ja_baixado' ? (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  const c = item.contaJaBaixada || conta
                                  if (c) {
                                    if (
                                      window.confirm(
                                        `Deseja desfazer a baixa e reabrir a conta "${c.descricao}" como pendente para refazer a conciliação?`,
                                      )
                                    ) {
                                      handleReabrirContaJaBaixada(c, lanc.id)
                                    }
                                  }
                                }}
                                className="h-8 text-xs border-amber-300 text-amber-800 hover:bg-amber-50 gap-1 font-semibold"
                                title="Desfazer baixa errada e tornar a conta pendente novamente"
                              >
                                <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                                Reabrir como pendente
                              </Button>
                            ) : (
                              <>
                                {conta && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant={isAceito ? 'default' : 'outline'}
                                    onClick={() => handleAceitarItem(originalIndex)}
                                    className={`h-8 text-xs gap-1 ${
                                      isAceito
                                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white font-semibold'
                                        : 'border-emerald-300 text-emerald-700 hover:bg-emerald-50'
                                    }`}
                                  >
                                    <Check className="h-3.5 w-3.5" />
                                    <span>{isAceito ? 'Aceito' : 'Aceitar'}</span>
                                  </Button>
                                )}

                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() => handleAbrirTrocarItem(originalIndex, item)}
                                  className="h-8 text-xs border-[#E5E9F0] text-slate-700 hover:bg-slate-100"
                                  title="Escolher outra conta em aberto para este lançamento"
                                >
                                  Trocar...
                                </Button>

                                <Button
                                  type="button"
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => handleIgnorarItem(originalIndex)}
                                  className={`h-8 text-xs ${
                                    isIgnorado
                                      ? 'text-slate-400 font-semibold'
                                      : 'text-slate-500 hover:text-slate-800'
                                  }`}
                                >
                                  <X className="h-3.5 w-3.5 mr-0.5" />
                                  Ignorar
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Parâmetros Finais de Baixa (Conta Destino e Recibo) - Sempre fixo antes do rodapé */}
              <div className="p-3 sm:p-4 bg-[#11131B] border-t border-[#222736] shrink-0">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
                  <div>
                    <Label className="text-xs font-semibold text-slate-700">
                      Conta bancária / destino do crédito *
                    </Label>
                    <Select value={contaDestinoId} onValueChange={setContaDestinoId}>
                      <SelectTrigger className="bg-white border-[#E5E9F0] h-8 text-xs mt-1 w-full">
                        <SelectValue placeholder="Selecione a conta" />
                      </SelectTrigger>
                      <SelectContent className="bg-white">
                        <SelectItem value="nenhuma" className="text-xs text-slate-400">
                          Nenhuma conta
                        </SelectItem>
                        {contasBancarias.map((c) => (
                          <SelectItem key={c.id} value={c.id} className="text-xs">
                            {c.nome} ({c.tipo === 'caixa' ? 'Caixa' : c.instituicao})
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="pt-1 md:pt-4">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={gerarRecibosLote}
                        onChange={(e) => setGerarRecibosLote(e.target.checked)}
                        className="rounded border-slate-300 text-[#0F4C81] focus:ring-[#0F4C81]"
                      />
                      <span className="font-medium">
                        Gerar recibos oficiais vinculados para as contas baixadas
                      </span>
                    </label>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* CORPO: ETAPA 3 (EXECUTANDO BAIXA) */}
          {etapa === 'executando' && (
            <div className="p-12 flex-1 flex flex-col items-center justify-center text-center space-y-4">
              <Loader2 className="h-10 w-10 text-emerald-600 animate-spin" />
              <div>
                <h3 className="text-base font-bold text-slate-800">
                  Executando Baixa das Contas a Receber...
                </h3>
                <p className="text-xs text-slate-500 mt-1">{progressoBaixa.mensagem}</p>
              </div>
              <div className="w-64 bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
                <div
                  className="bg-emerald-600 h-2 transition-all duration-300"
                  style={{
                    width: `${
                      progressoBaixa.total > 0
                        ? (progressoBaixa.atual / progressoBaixa.total) * 100
                        : 0
                    }%`,
                  }}
                />
              </div>
              <span className="text-[11px] font-semibold text-slate-600">
                {progressoBaixa.atual} de {progressoBaixa.total} baixas efetuadas
              </span>
            </div>
          )}

          {/* Footer do Modal Principal - Sempre fixo, visível e sem corte horizontal */}
          <DialogFooter className="p-3 sm:p-4 border-t border-[#222736] bg-[#11131B] gap-2 flex flex-col-reverse sm:flex-row sm:justify-between sm:items-center shrink-0 w-full">
            {etapa === 'conferencia' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEtapa('upload')}
                  className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] w-full sm:w-auto"
                >
                  Voltar ao Upload
                </Button>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => handleOpenChange(false)}
                    className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] w-full sm:w-auto"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    onClick={handleConfirmarBaixaEmLote}
                    disabled={resumo.aceitos === 0}
                    className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs w-full sm:w-auto px-4 py-2"
                  >
                    Confirmar Baixa de {resumo.aceitos} Conta(s) (
                    {formatarMoeda(resumo.valorTotalAceito)})
                  </Button>
                </div>
              </>
            ) : etapa === 'upload' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => handleOpenChange(false)}
                  className="text-xs border-[#222736] bg-[#0B0C11] text-slate-300 hover:bg-[#151821] w-full sm:w-auto"
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  onClick={handleUploadPdf}
                  disabled={!arquivoSelecionado || processandoPdf}
                  className="text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold shadow-xs w-full sm:w-auto"
                >
                  {processandoPdf ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin mr-1.5" />
                      Lendo PDF e Conciliando...
                    </>
                  ) : (
                    'Processar e Conciliar Extrato'
                  )}
                </Button>
              </>
            ) : null}
          </DialogFooter>

          {/* MODAL AUXILIAR: TROCAR CONTA CANDIDATA */}
          {/* RESTRIÇÃO CRÍTICA: Overlay em div fixa (sem primitivas Radix empilhadas) dentro do DialogContent para não disparar DismissableLayer */}
          {itemParaTrocar && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="dialog-trocar-conta-titulo"
              className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4 animate-in fade-in duration-150"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault()
                e.stopPropagation()
                handleCancelarTroca()
              }}
            >
              <div
                className="w-full max-w-xl rounded-xl border border-[#222736] bg-[#151821] text-slate-100 p-5 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150 flex flex-col max-h-[90vh]"
                onPointerDown={(e) => e.stopPropagation()}
                onMouseDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                }}
              >
                {/* Cabeçalho */}
                <div className="space-y-1 text-left border-b border-[#222736] pb-3">
                  <div className="flex items-center justify-between">
                    <h3
                      id="dialog-trocar-conta-titulo"
                      className="text-base font-bold text-slate-100 leading-snug"
                    >
                      Trocar Conta a Receber / Boleto Vinculado
                    </h3>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleCancelarTroca()
                      }}
                      className="text-slate-400 hover:text-slate-200 p-1 rounded-md transition-colors"
                      aria-label="Fechar"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  <p className="text-xs text-slate-400">
                    Lançamento no extrato:{' '}
                    <strong className="text-slate-200">
                      {itemParaTrocar.item.lancamento.descricao}
                    </strong>{' '}
                    (
                    <span className="text-emerald-400 font-bold font-mono tabular-nums">
                      {formatarMoeda(itemParaTrocar.item.lancamento.valor || 0)}
                    </span>
                    )
                    {itemParaTrocar.item.lancamento.numeroDocumento && (
                      <span className="ml-2 font-mono text-[11px] text-sky-400 bg-sky-500/10 px-1.5 py-0.5 rounded border border-sky-500/20">
                        Doc: {itemParaTrocar.item.lancamento.numeroDocumento}
                      </span>
                    )}
                  </p>
                </div>

                {/* Conta atualmente selecionada para salvar */}
                {contaSelecionadaNaTroca && (
                  <div className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-xl flex items-center justify-between text-xs">
                    <div className="truncate pr-2">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        <span className="font-semibold text-emerald-300">
                          Conta selecionada para salvar:
                        </span>
                        <span className="font-bold text-slate-100">
                          {contaSelecionadaNaTroca.expand?.cliente?.nome ||
                            contaSelecionadaNaTroca.descricao}
                        </span>
                      </div>
                      <div className="text-[11px] text-emerald-400/80 mt-0.5 pl-5 truncate">
                        {contaSelecionadaNaTroca.numero_documento && (
                          <span className="font-mono mr-2">
                            Boleto: {contaSelecionadaNaTroca.numero_documento}
                          </span>
                        )}
                        <span>
                          Vencimento: {formatarData(contaSelecionadaNaTroca.data_vencimento)}
                        </span>
                        <span className="mx-1">•</span>
                        <span>Valor: {formatarMoeda(contaSelecionadaNaTroca.valor)}</span>
                      </div>
                    </div>
                    <Badge className="bg-emerald-600 text-white text-[10px] shrink-0">
                      Pronto para Salvar
                    </Badge>
                  </div>
                )}

                {/* Campo de Busca */}
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400" />
                  <Input
                    placeholder="Buscar por descrição, número do boleto ou cliente..."
                    value={termoBuscaTroca}
                    onChange={(e) => setTermoBuscaTroca(e.target.value)}
                    className="pl-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 h-9"
                    autoFocus
                  />
                </div>

                <div className="space-y-3 py-1 text-xs overflow-y-auto flex-1 pr-1">
                  {/* Sugestões alternativas já encontradas pelo algoritmo */}
                  {itemParaTrocar.item.candidatosAlternativos &&
                    itemParaTrocar.item.candidatosAlternativos.length > 0 &&
                    !termoBuscaTroca && (
                      <div className="space-y-1.5">
                        <span className="text-[11px] font-semibold text-slate-300 flex items-center gap-1">
                          <Info className="h-3 w-3 text-[#D4AF37]" />
                          Outros candidatos sugeridos por similaridade:
                        </span>
                        <div className="space-y-1 max-h-36 overflow-y-auto">
                          {itemParaTrocar.item.candidatosAlternativos.map((alt) => {
                            const selecionada = contaSelecionadaNaTroca?.id === alt.conta.id
                            return (
                              <div
                                key={alt.conta.id}
                                onClick={() => setContaSelecionadaNaTroca(alt.conta)}
                                className={`p-2 rounded-xl border cursor-pointer flex items-center justify-between text-xs transition-all ${
                                  selecionada
                                    ? 'bg-emerald-500/10 border-emerald-500 ring-1 ring-emerald-500 shadow-xs'
                                    : 'border-[#222736] bg-[#0B0C11] hover:bg-[#151821]'
                                }`}
                              >
                                <div className="truncate pr-2">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-semibold text-slate-100">
                                      {alt.conta.expand?.cliente?.nome || alt.conta.descricao}
                                    </span>
                                    {selecionada && (
                                      <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0">
                                        Selecionada
                                      </Badge>
                                    )}
                                  </div>
                                  <div className="text-[10px] text-slate-400 truncate">
                                    {alt.conta.numero_documento &&
                                      `Doc: ${alt.conta.numero_documento} • `}
                                    Venc: {formatarData(alt.conta.data_vencimento)}
                                  </div>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="font-bold text-slate-100 font-mono tabular-nums">
                                    {formatarMoeda(alt.conta.valor)}
                                  </span>
                                  <div className="text-[9px] text-[#D4AF37] font-semibold">
                                    Score: {alt.matchInfo.score} pts
                                  </div>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    )}

                  {/* Lista geral de contas a receber em aberto */}
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-300">
                      Todas as Contas a Receber em Aberto ({contasDisponiveisParaTroca.length}):
                    </span>
                    <div className="space-y-1 max-h-56 overflow-y-auto divide-y divide-[#222736] border border-[#222736] rounded-xl p-1 bg-[#0B0C11]">
                      {contasDisponiveisParaTroca.length === 0 ? (
                        <div className="p-4 text-center text-slate-400 text-xs">
                          Nenhuma conta em aberto encontrada para o filtro.
                        </div>
                      ) : (
                        contasDisponiveisParaTroca.map((c) => {
                          const selecionada = contaSelecionadaNaTroca?.id === c.id
                          return (
                            <div
                              key={c.id}
                              onClick={() => setContaSelecionadaNaTroca(c)}
                              className={`p-2 cursor-pointer flex items-center justify-between text-xs transition-colors rounded-lg ${
                                selecionada
                                  ? 'bg-emerald-500/15 text-emerald-300 font-medium'
                                  : 'hover:bg-[#151821]'
                              }`}
                            >
                              <div className="truncate pr-2">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span
                                    className={`font-semibold ${
                                      selecionada ? 'text-emerald-300' : 'text-slate-100'
                                    }`}
                                  >
                                    {c.expand?.cliente?.nome || c.descricao}
                                  </span>
                                  {c.numero_documento && (
                                    <Badge
                                      variant="outline"
                                      className="font-mono text-[9px] text-sky-400 border-sky-500/30 py-0 px-1"
                                    >
                                      {c.numero_documento}
                                    </Badge>
                                  )}
                                  {selecionada && (
                                    <Badge className="bg-emerald-600 text-white text-[9px] px-1 py-0">
                                      Selecionada
                                    </Badge>
                                  )}
                                </div>
                                <div className="text-[10px] text-slate-400 truncate">
                                  {c.descricao} • Venc: {formatarData(c.data_vencimento)}
                                </div>
                              </div>
                              <div className="text-right shrink-0 font-bold text-slate-100 font-mono tabular-nums">
                                {formatarMoeda(c.valor)}
                              </div>
                            </div>
                          )
                        })
                      )}
                    </div>
                  </div>
                </div>

                {/* Rodapé com botões Cancelar e Salvar explícito */}
                <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-3 border-t border-[#222736]">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={(e) => {
                      e.stopPropagation()
                      handleCancelarTroca()
                    }}
                    className="text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
                  >
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={!contaSelecionadaNaTroca}
                    onClick={(e) => {
                      e.stopPropagation()
                      handleConfirmarTrocaConta()
                    }}
                    className="text-xs bg-emerald-600 hover:bg-emerald-500 text-white font-semibold shadow-xs"
                  >
                    <Check className="h-3.5 w-3.5 mr-1" />
                    Salvar Troca de Conta
                  </Button>
                </div>
              </div>{' '}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
