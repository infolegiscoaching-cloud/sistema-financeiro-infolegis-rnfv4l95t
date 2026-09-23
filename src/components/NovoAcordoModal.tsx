import { useState, useEffect, useMemo } from 'react'
import {
  Handshake,
  Calendar,
  DollarSign,
  AlertTriangle,
  Loader2,
  CheckCircle2,
  Receipt,
  Info,
  Layers,
  FileDown,
  Printer,
} from 'lucide-react'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  formatarMoeda,
  formatarData,
  type Devedor,
  type ContaReceber,
  type ContaBancaria,
} from '@/types/financeiro'
import { acordosService, type DefinicaoParcelaInput } from '@/services/acordos'
import { contasReceberService } from '@/services/financeiro'
import { contasService } from '@/services/contas'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { baixarPdfTermoAcordo } from '@/lib/pdfTermoAcordo'
import type { AcordoRenegociacao } from '@/types/financeiro'

export interface NovoAcordoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  devedor: Devedor | null
  onAcordoCriado?: (codigoAcordo: string) => void
}

export function NovoAcordoModal({
  open,
  onOpenChange,
  devedor,
  onAcordoCriado,
}: NovoAcordoModalProps) {
  const { toast } = useToast()
  const { emitente } = useConfiguracoes()

  const [loadingContas, setLoadingContas] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [acordoCriadoSucesso, setAcordoCriadoSucesso] = useState<AcordoRenegociacao | null>(null)
  const [contasVencidas, setContasVencidas] = useState<ContaReceber[]>([])
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([])

  // Seleção de contas
  const [contasSelecionadasIds, setContasSelecionadasIds] = useState<string[]>([])

  // Modo de Negociação: Padrão RENEG ou Refaturamento Agrupado (F2)
  const [modoOperacao, setModoOperacao] = useState<'renegociacao' | 'refaturamento'>(
    'refaturamento',
  )
  const [periodicidade, setPeriodicidade] = useState<'mensal' | 'quinzenal' | 'semanal'>('mensal')

  // Parâmetros do acordo
  const [numParcelas, setNumParcelas] = useState<number>(3)
  const [valorEntrada, setValorEntrada] = useState<number | ''>(0)
  const [formaPagamentoEntrada, setFormaPagamentoEntrada] = useState<string>('pix')
  const [contaEntradaId, setContaEntradaId] = useState<string>('')
  const [dataPrimeiroVencimento, setDataPrimeiroVencimento] = useState<string>('')
  const [observacao, setObservacao] = useState<string>('')

  // Juros e Descontos configuráveis (R$ ou %)
  const [valorJurosInput, setValorJurosInput] = useState<string>('')
  const [modoJuros, setModoJuros] = useState<'reais' | 'percentual'>('reais')
  const [valorDescontoInput, setValorDescontoInput] = useState<string>('')
  const [modoDesconto, setModoDesconto] = useState<'reais' | 'percentual'>('reais')

  // Lista editável de parcelas calculadas
  const [parcelasCustomizadas, setParcelasCustomizadas] = useState<DefinicaoParcelaInput[]>([])
  const [confirmarDescarteAberto, setConfirmarDescarteAberto] = useState(false)

  const isAcordoDirty = useMemo(() => {
    if (!open || acordoCriadoSucesso) return false
    const hoje = new Date()
    const d30 = new Date(hoje.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
    return Boolean(
      modoOperacao !== 'refaturamento' ||
      periodicidade !== 'mensal' ||
      numParcelas !== 3 ||
      (valorEntrada !== 0 && valorEntrada !== '') ||
      formaPagamentoEntrada !== 'pix' ||
      contaEntradaId ||
      (dataPrimeiroVencimento && dataPrimeiroVencimento !== d30) ||
      valorJurosInput.trim() ||
      valorDescontoInput.trim() ||
      observacao.trim(),
    )
  }, [
    open,
    acordoCriadoSucesso,
    modoOperacao,
    periodicidade,
    numParcelas,
    valorEntrada,
    formaPagamentoEntrada,
    contaEntradaId,
    dataPrimeiroVencimento,
    valorJurosInput,
    valorDescontoInput,
    observacao,
  ])

  const tentarFecharModal = () => {
    if (isAcordoDirty) {
      setConfirmarDescarteAberto(true)
    } else {
      onOpenChange(false)
    }
  }

  // Carrega contas bancárias para eventual entrada
  useEffect(() => {
    contasService
      .listar()
      .then(setContasBancarias)
      .catch(() => {})
  }, [])

  // Carrega contas a receber vencidas do devedor ao abrir
  useEffect(() => {
    if (!open || !devedor) return

    // Define data padrão de 1º vencimento: daqui a 30 dias
    const hoje = new Date()
    const d30 = new Date(hoje.getTime() + 30 * 24 * 60 * 60 * 1000)
    setDataPrimeiroVencimento(d30.toISOString().slice(0, 10))
    setNumParcelas(3)
    setValorEntrada(0)
    setValorJurosInput('')
    setModoJuros('reais')
    setValorDescontoInput('')
    setModoDesconto('reais')
    setObservacao('')
    setAcordoCriadoSucesso(null)

    const buscarContas = async () => {
      setLoadingContas(true)
      try {
        const hojeIso = new Date().toISOString().slice(0, 10)
        // Busca contas pendentes
        const crs = await contasReceberService.listar({
          filter: "status = 'pendente'",
        })

        // Filtra contas vencidas deste devedor
        const nomeDev = devedor.nome.trim().toLowerCase()
        const cpfCnpjDev = (devedor.cpf_cnpj || '').replace(/\D/g, '')

        const vencidas = crs.filter((c) => {
          if (!c.data_vencimento) return false
          const venc = c.data_vencimento.slice(0, 10)
          if (venc >= hojeIso) return false // só vencidas

          // Match de devedor (vínculo por cliente ID se houver ou por nome/documento)
          const docCliente = (c.expand?.cliente?.cpf_cnpj || '').replace(/\D/g, '')
          const matchDoc = cpfCnpjDev && docCliente && cpfCnpjDev === docCliente

          const nomeCliente = (c.expand?.cliente?.nome || '').trim().toLowerCase()
          const nomeOrigem = (c.origem || '').trim().toLowerCase()
          const descLower = (c.descricao || '').trim().toLowerCase()

          const matchNome =
            (nomeCliente && (nomeCliente.includes(nomeDev) || nomeDev.includes(nomeCliente))) ||
            (nomeOrigem && (nomeOrigem.includes(nomeDev) || nomeDev.includes(nomeOrigem))) ||
            (descLower && descLower.includes(nomeDev))

          return matchDoc || matchNome
        })

        // Se nenhuma conta_receber específica for encontrada (ex: devedor cadastrado direto),
        // criamos uma linha sintética representando o saldo em aberto do devedor
        if (vencidas.length === 0 && devedor.valor_em_aberto > 0) {
          // Cria uma conta representativa provisória em memória
          const contaRepresentativa: ContaReceber = {
            id: `dev_debito_${devedor.id}`,
            descricao: devedor.descricao_divida || `Dívida em atraso de ${devedor.nome}`,
            setor: 'contabil',
            origem: devedor.setor || 'Cobrança',
            valor: Number(devedor.valor_em_aberto),
            data_vencimento: devedor.data_vencimento || hojeIso,
            status: 'pendente',
            collectionId: 'contas_receber',
            collectionName: 'contas_receber',
            created: '',
            updated: '',
          }
          setContasVencidas([contaRepresentativa])
          setContasSelecionadasIds([contaRepresentativa.id])
        } else {
          setContasVencidas(vencidas)
          setContasSelecionadasIds(vencidas.map((v) => v.id))
        }
      } catch (err) {
        console.error('Erro ao buscar contas vencidas do devedor:', err)
        toast({
          title: 'Erro ao carregar títulos',
          description: 'Não foi possível carregar as contas vencidas do devedor.',
          variant: 'destructive',
        })
      } finally {
        setLoadingContas(false)
      }
    }

    buscarContas()
  }, [open, devedor, toast])

  // Total das contas selecionadas
  const totalSelecionado = useMemo(() => {
    return contasVencidas
      .filter((c) => contasSelecionadasIds.includes(c.id))
      .reduce((sum, c) => sum + Number(c.valor || 0), 0)
  }, [contasVencidas, contasSelecionadasIds])

  // Cálculo dinâmico do valor monetário de juros
  const jurosCalculado = useMemo(() => {
    const num = parseFloat(valorJurosInput.replace(',', '.'))
    if (isNaN(num) || num <= 0) return 0
    if (modoJuros === 'reais') return num
    return (totalSelecionado * num) / 100
  }, [valorJurosInput, modoJuros, totalSelecionado])

  // Cálculo dinâmico do valor monetário de desconto
  const descontoCalculado = useMemo(() => {
    const num = parseFloat(valorDescontoInput.replace(',', '.'))
    if (isNaN(num) || num <= 0) return 0
    if (modoDesconto === 'reais') return num
    return (totalSelecionado * num) / 100
  }, [valorDescontoInput, modoDesconto, totalSelecionado])

  // Valor com Ajuste = totalSelecionado + juros − desconto
  const valorComAjuste = useMemo(() => {
    return Math.max(0, totalSelecionado + jurosCalculado - descontoCalculado)
  }, [totalSelecionado, jurosCalculado, descontoCalculado])

  // Total a ser parcelado (Valor com Ajuste − entrada)
  const totalAParcelar = useMemo(() => {
    const vEntrada = typeof valorEntrada === 'number' ? valorEntrada : 0
    return Math.max(0, valorComAjuste - vEntrada)
  }, [valorComAjuste, valorEntrada])

  // Recalcula as parcelas com base em número de parcelas, entrada, 1º vencimento e periodicidade
  useEffect(() => {
    if (numParcelas <= 0 || totalAParcelar <= 0 || !dataPrimeiroVencimento) {
      setParcelasCustomizadas([])
      return
    }

    const valorBase = Math.floor((totalAParcelar / numParcelas) * 100) / 100
    const diferencaCentavos = Math.round((totalAParcelar - valorBase * numParcelas) * 100) / 100

    const parcelas: DefinicaoParcelaInput[] = []
    const [ano, mes, dia] = dataPrimeiroVencimento.split('-').map(Number)

    for (let i = 0; i < numParcelas; i++) {
      // Primeira parcela absorve eventuais arredondamentos de centavos
      const vParc = i === 0 ? Number((valorBase + diferencaCentavos).toFixed(2)) : valorBase

      let dataVenc: Date
      if (periodicidade === 'semanal') {
        const dBase = new Date(ano, mes - 1, dia)
        dataVenc = new Date(dBase.getTime() + i * 7 * 24 * 60 * 60 * 1000)
      } else if (periodicidade === 'quinzenal') {
        const dBase = new Date(ano, mes - 1, dia)
        dataVenc = new Date(dBase.getTime() + i * 15 * 24 * 60 * 60 * 1000)
      } else {
        // Mensal
        dataVenc = new Date(ano, mes - 1 + i, dia)
      }

      const dataIsoStr = dataVenc.toISOString().slice(0, 10)

      parcelas.push({
        numero: i + 1,
        valor: vParc,
        data_vencimento: dataIsoStr,
      })
    }

    setParcelasCustomizadas(parcelas)
  }, [numParcelas, totalAParcelar, dataPrimeiroVencimento, periodicidade])

  // Manipulador para alterar vencimento de parcela individual
  const handleVencimentoParcelaChange = (idx: number, novoVenc: string) => {
    setParcelasCustomizadas((prev) => {
      const copy = [...prev]
      copy[idx] = { ...copy[idx], data_vencimento: novoVenc }
      return copy
    })
  }

  // Manipulador para alterar valor de parcela individual
  const handleValorParcelaChange = (idx: number, novoValor: number) => {
    setParcelasCustomizadas((prev) => {
      const copy = [...prev]
      copy[idx] = { ...copy[idx], valor: novoValor }
      return copy
    })
  }

  const toggleContaSelecionada = (id: string) => {
    setContasSelecionadasIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleSelecionarTodas = () => {
    if (contasSelecionadasIds.length === contasVencidas.length) {
      setContasSelecionadasIds([])
    } else {
      setContasSelecionadasIds(contasVencidas.map((c) => c.id))
    }
  }

  const handleConfirmarAcordo = async () => {
    if (!devedor) return

    if (contasSelecionadasIds.length === 0) {
      toast({
        title: 'Selecione ao menos uma conta',
        description: 'É necessário marcar ao menos um título vencido para compor o acordo.',
        variant: 'destructive',
      })
      return
    }

    if (parcelasCustomizadas.length === 0) {
      toast({
        title: 'Definição de parcelas inválida',
        description: 'Defina ao menos 1 parcela com valor válido.',
        variant: 'destructive',
      })
      return
    }

    // Se a conta for sintética (criada apenas na memória), precisamos persistir uma conta_receber real primeiro
    setSalvando(true)
    try {
      const contasOriginaisDetalhes = []

      for (const id of contasSelecionadasIds) {
        const c = contasVencidas.find((item) => item.id === id)
        if (!c) continue

        // Se for sintética, cria um registro real em contas_receber
        if (c.id.startsWith('dev_debito_')) {
          const hoje = new Date().toISOString()
          const crReal = await contasReceberService.criar({
            descricao: c.descricao,
            setor: 'contabil',
            origem: 'Dívida Devedor',
            valor: c.valor,
            data_vencimento: `${c.data_vencimento} 12:00:00.000Z`,
            status: 'pendente',
            tipo_pagamento: 'boleto',
            tipo_lancamento: 'divida_devedor_renegociacao',
            observacao: `Débito original do devedor ${devedor.nome} registrado para renegociação.`,
          })
          contasOriginaisDetalhes.push({
            id: crReal.id,
            descricao: crReal.descricao,
            valor: crReal.valor,
            data_vencimento: crReal.data_vencimento,
            identificador_titulo: crReal.identificador_titulo,
            origem: crReal.origem,
            setor: crReal.setor,
          })
        } else {
          contasOriginaisDetalhes.push({
            id: c.id,
            descricao: c.descricao,
            valor: c.valor,
            data_vencimento: c.data_vencimento,
            identificador_titulo: c.identificador_titulo,
            origem: c.origem,
            setor: c.setor,
          })
        }
      }

      const vEntrada = typeof valorEntrada === 'number' ? valorEntrada : 0

      const numJurosVal = parseFloat(valorJurosInput.replace(',', '.'))
      const numDescVal = parseFloat(valorDescontoInput.replace(',', '.'))

      const acordoCriado = await acordosService.criar({
        devedorId: devedor.id,
        devedorNome: devedor.nome,
        devedorCpfCnpj: devedor.cpf_cnpj,
        devedorTelefone: devedor.whatsapp || devedor.telefone,
        devedorEmail: devedor.email,
        contasOriginais: contasOriginaisDetalhes,
        valorTotalOriginal: totalSelecionado,
        valorEntrada: vEntrada,
        formaPagamentoEntrada,
        contaEntradaId: contaEntradaId || undefined,
        parcelas: parcelasCustomizadas,
        valorJuros: !isNaN(numJurosVal) && numJurosVal > 0 ? numJurosVal : undefined,
        tipoJuros: !isNaN(numJurosVal) && numJurosVal > 0 ? modoJuros : undefined,
        valorDesconto: !isNaN(numDescVal) && numDescVal > 0 ? numDescVal : undefined,
        tipoDesconto: !isNaN(numDescVal) && numDescVal > 0 ? modoDesconto : undefined,
        observacao: observacao.trim() || undefined,
        modoRefaturamento: modoOperacao === 'refaturamento',
        periodicidade,
      })

      setAcordoCriadoSucesso(acordoCriado)
      toast({
        title: 'Acordo firmado com sucesso!',
        description: `Acordo ${acordoCriado.codigo} registrado com ${parcelasCustomizadas.length} parcelas RENEG.`,
      })

      if (onAcordoCriado) {
        onAcordoCriado(acordoCriado.codigo)
      }
    } catch (err: unknown) {
      console.error('Erro ao registrar acordo:', err)
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar acordo',
        description: error?.message || 'Falha ao salvar acordo e gerar títulos RENEG.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const handleBaixarPdfCriado = async () => {
    if (!acordoCriadoSucesso) return
    setGerandoPdf(true)
    try {
      await baixarPdfTermoAcordo({
        acordo: acordoCriadoSucesso,
        emitente,
      })
      toast({
        title: 'Termo de Acordo baixado com sucesso',
        description: `O arquivo Acordo_${acordoCriadoSucesso.codigo}.pdf foi salvo.`,
      })
    } catch (err) {
      console.error('Erro ao gerar PDF do termo de acordo:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o Termo de Acordo em PDF.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  if (!devedor) return null

  return (
    <>
      <ConfirmarDescarteDialog
        open={confirmarDescarteAberto}
        onConfirm={() => {
          setConfirmarDescarteAberto(false)
          onOpenChange(false)
        }}
        onCancel={() => setConfirmarDescarteAberto(false)}
      />

      <Dialog
        open={open}
        onOpenChange={(aberto) => {
          if (!aberto) {
            tentarFecharModal()
          } else {
            onOpenChange(true)
          }
        }}
      >
        <DialogContent
          className="sm:max-w-4xl max-h-[92vh] flex flex-col bg-white border-[#E5E9F0] p-0 overflow-hidden"
          onPointerDownOutside={(e) => {
            if (isAcordoDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
          onEscapeKeyDown={(e) => {
            if (isAcordoDirty) {
              e.preventDefault()
              tentarFecharModal()
            }
          }}
        >
          {/* Top Header */}
          <div className="p-4 sm:p-5 border-b border-[#E5E9F0] bg-slate-50/70">
            <DialogHeader className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#0F4C81]/10 text-[#0F4C81]">
                  <Handshake className="h-3.5 w-3.5" />
                  Módulo RENEG &bull; Acordo de Renegociação
                </span>
                <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px]">
                  {devedor.tipo}
                </Badge>
              </div>
              <DialogTitle className="text-xl font-bold text-[#1F3864]">
                Renegociar Dívida: {devedor.nome}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-500">
                Selecione individualmente os títulos em atraso, defina as condições e gere o Termo
                de Acordo oficial em PDF.
              </DialogDescription>
            </DialogHeader>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs">
            {/* Card de Acordo Já Firmado (pós-criação) */}
            {acordoCriadoSucesso && (
              <div className="p-4 rounded-xl bg-emerald-50 border-2 border-emerald-300 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-emerald-950 text-sm">
                        Acordo {acordoCriadoSucesso.codigo} registrado com sucesso!
                      </h4>
                      <p className="text-xs text-emerald-800">
                        Os títulos originais foram marcados como renegociados e as parcelas RENEG
                        foram geradas.
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleBaixarPdfCriado}
                    disabled={gerandoPdf}
                    className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs h-9 shadow-sm"
                  >
                    {gerandoPdf ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                        Gerando Termo...
                      </>
                    ) : (
                      <>
                        <FileDown className="h-4 w-4 mr-1.5" />
                        Gerar Acordo em PDF
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            {/* ETAPA 1: Seleção das Contas em Atraso */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#0F4C81] text-white flex items-center justify-center text-xs font-bold">
                    1
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    Títulos em Atraso para o Acordo
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={toggleSelecionarTodas}
                  className="text-xs h-7 text-[#0F4C81] hover:bg-[#0F4C81]/10"
                >
                  {contasSelecionadasIds.length === contasVencidas.length
                    ? 'Desmarcar todas'
                    : 'Selecionar todas'}
                </Button>
              </div>

              {loadingContas ? (
                <div className="py-8 text-center text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-[#0F4C81]" />
                  Buscando títulos vencidos do devedor...
                </div>
              ) : contasVencidas.length === 0 ? (
                <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                  <span>Nenhum título em atraso localizado para este devedor no momento.</span>
                </div>
              ) : (
                <div className="border border-[#E5E9F0] rounded-lg overflow-hidden bg-white shadow-xs">
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {contasVencidas.map((conta) => {
                      const isChecked = contasSelecionadasIds.includes(conta.id)
                      const origemSubdivisao = conta.origem || conta.setor || 'Cobrança Geral'
                      return (
                        <label
                          key={conta.id}
                          className={`flex items-center justify-between p-3 cursor-pointer hover:bg-slate-50/80 transition-colors ${
                            isChecked ? 'bg-blue-50/30' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1 mr-3">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => toggleContaSelecionada(conta.id)}
                              className="data-[state=checked]:bg-[#0F4C81]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-800 text-xs truncate">
                                {conta.descricao}
                              </p>
                              <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                <span>
                                  Origem/Subdivisão:{' '}
                                  <strong className="text-slate-700">{origemSubdivisao}</strong>
                                </span>
                                <span>&bull;</span>
                                <span>
                                  Vencimento:{' '}
                                  <strong className="text-rose-600">
                                    {conta.data_vencimento
                                      ? formatarData(conta.data_vencimento)
                                      : '-'}
                                  </strong>
                                </span>
                                {conta.identificador_titulo && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="font-mono bg-slate-100 px-1 py-0.5 rounded text-[10px]">
                                      Ref: {conta.identificador_titulo}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-bold text-slate-900 text-xs block">
                              {formatarMoeda(conta.valor)}
                            </span>
                          </div>
                        </label>
                      )
                    })}
                  </div>

                  <div className="p-3 bg-slate-50 border-t border-[#E5E9F0] flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      {contasSelecionadasIds.length} de {contasVencidas.length} conta(s)
                      selecionada(s)
                    </span>
                    <div className="text-right">
                      <span className="text-slate-500 mr-2">Total da Dívida Selecionada:</span>
                      <strong className="text-sm font-extrabold text-[#0F4C81]">
                        {formatarMoeda(totalSelecionado)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ETAPA 2: Condições do Parcelamento, Juros e Desconto */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#0F4C81] text-white flex items-center justify-center text-xs font-bold">
                    2
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    Condições do Acordo / Refaturamento, Juros & Descontos
                  </h3>
                </div>
                <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setModoOperacao('refaturamento')}
                    className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                      modoOperacao === 'refaturamento'
                        ? 'bg-[#0F4C81] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Refaturamento Agrupado
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoOperacao('renegociacao')}
                    className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                      modoOperacao === 'renegociacao'
                        ? 'bg-[#0F4C81] text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Renegociação Padrão
                  </button>
                </div>
              </div>

              {modoOperacao === 'refaturamento' && (
                <div className="p-3 bg-amber-50/80 border border-amber-200/80 rounded-lg text-xs text-amber-900 flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                  <div>
                    <strong className="font-semibold">Modo Refaturamento Agrupado:</strong>
                    <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                      Todas as contas selecionadas serão somadas e liquidadas com o status{' '}
                      <span className="font-semibold underline">renegociada</span>, gerando
                      automaticamente uma nova conta a receber para cada parcela acordada (status
                      pendente, vinculada ao devedor e com referência ao acordo).
                    </p>
                  </div>
                </div>
              )}

              {/* Bloco de Ajustes Financeiros (Juros e Descontos R$ / %) */}
              <div className="p-3.5 rounded-lg border border-[#E5E9F0] bg-slate-50/70 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">
                    Ajustes Financeiros da Negociação
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Dívida original selecionada: <strong>{formatarMoeda(totalSelecionado)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Campo Juros / Acréscimo (+) */}
                  <div className="space-y-1.5 p-2.5 rounded-md bg-white border border-slate-200">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="valorJurosInput"
                        className="text-xs font-semibold text-amber-800 flex items-center gap-1"
                      >
                        <span>Juros / Acréscimo (+)</span>
                      </Label>
                      <span className="text-[11px] text-amber-700 font-semibold">
                        +{formatarMoeda(jurosCalculado)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Input
                          id="valorJurosInput"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder={modoJuros === 'reais' ? 'Valor em R$' : 'Taxa em %'}
                          value={valorJurosInput}
                          onChange={(e) => setValorJurosInput(e.target.value)}
                          className="bg-white border-[#E5E9F0] h-8 text-xs font-medium"
                        />
                      </div>
                      <div className="flex rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setModoJuros('reais')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoJuros === 'reais'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          R$
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoJuros('percentual')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoJuros === 'percentual'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Campo Desconto (-) */}
                  <div className="space-y-1.5 p-2.5 rounded-md bg-white border border-slate-200">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="valorDescontoInput"
                        className="text-xs font-semibold text-rose-800 flex items-center gap-1"
                      >
                        <span>Desconto Concedido (−)</span>
                      </Label>
                      <span className="text-[11px] text-rose-700 font-semibold">
                        −{formatarMoeda(descontoCalculado)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <Input
                          id="valorDescontoInput"
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder={modoDesconto === 'reais' ? 'Valor em R$' : 'Taxa em %'}
                          value={valorDescontoInput}
                          onChange={(e) => setValorDescontoInput(e.target.value)}
                          className="bg-white border-[#E5E9F0] h-8 text-xs font-medium"
                        />
                      </div>
                      <div className="flex rounded-md border border-slate-200 bg-white p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setModoDesconto('reais')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoDesconto === 'reais'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          R$
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoDesconto('percentual')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoDesconto === 'percentual'
                              ? 'bg-[#0F4C81] text-white'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumo dinâmico dos ajustes */}
                <div className="text-[11px] p-2.5 rounded bg-white border border-slate-200 text-slate-700 flex flex-wrap items-center justify-between gap-1">
                  <span>
                    Original: <strong>{formatarMoeda(totalSelecionado)}</strong>
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-amber-700 font-semibold">
                    Juros: +{formatarMoeda(jurosCalculado)}{' '}
                    {modoJuros === 'percentual' && valorJurosInput ? `(${valorJurosInput}%)` : ''}
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-rose-600 font-semibold">
                    Desconto: −{formatarMoeda(descontoCalculado)}{' '}
                    {modoDesconto === 'percentual' && valorDescontoInput
                      ? `(${valorDescontoInput}%)`
                      : ''}
                  </span>
                  <span className="text-slate-300">&bull;</span>
                  <span className="text-[#0F4C81] font-bold text-xs">
                    Valor com Ajuste: {formatarMoeda(valorComAjuste)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-slate-50 p-4 rounded-lg border border-[#E5E9F0]">
                {/* Periodicidade */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-700">Periodicidade</Label>
                  <Select
                    value={periodicidade}
                    onValueChange={(val: 'mensal' | 'quinzenal' | 'semanal') =>
                      setPeriodicidade(val)
                    }
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="mensal" className="text-xs">
                        Mensal (a cada 30 dias)
                      </SelectItem>
                      <SelectItem value="quinzenal" className="text-xs">
                        Quinzenal (a cada 15 dias)
                      </SelectItem>
                      <SelectItem value="semanal" className="text-xs">
                        Semanal (a cada 7 dias)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Valor de Entrada */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-700">
                    Valor de Entrada (R$)
                  </Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    max={valorComAjuste}
                    placeholder="0,00"
                    value={valorEntrada}
                    onChange={(e) => {
                      const v = e.target.value === '' ? '' : Number(e.target.value)
                      setValorEntrada(v)
                    }}
                    className="h-8 text-xs bg-white font-bold text-emerald-700"
                  />
                </div>

                {/* Forma de Pagamento da Entrada (se houver) */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-700">Meio da Entrada</Label>
                  <Select
                    value={formaPagamentoEntrada}
                    onValueChange={setFormaPagamentoEntrada}
                    disabled={!valorEntrada || Number(valorEntrada) <= 0}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white">
                      <SelectItem value="pix" className="text-xs">
                        PIX
                      </SelectItem>
                      <SelectItem value="dinheiro" className="text-xs">
                        Dinheiro
                      </SelectItem>
                      <SelectItem value="transferencia" className="text-xs">
                        Transferência
                      </SelectItem>
                      <SelectItem value="cartao" className="text-xs">
                        Cartão
                      </SelectItem>
                      <SelectItem value="boleto" className="text-xs">
                        Boleto
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Número de Parcelas */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-700">Nº de Parcelas</Label>
                  <Select
                    value={String(numParcelas)}
                    onValueChange={(val) => setNumParcelas(Number(val))}
                  >
                    <SelectTrigger className="h-8 text-xs bg-white font-bold text-[#0F4C81]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-white max-h-48">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 24].map((n) => (
                        <SelectItem key={n} value={String(n)} className="text-xs">
                          {n} {n === 1 ? 'parcela (à vista)' : `parcelas (${n}x)`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 1º Vencimento */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-700">1º Vencimento</Label>
                  <Input
                    type="date"
                    value={dataPrimeiroVencimento}
                    onChange={(e) => setDataPrimeiroVencimento(e.target.value)}
                    className="h-8 text-xs bg-white"
                  />
                </div>
              </div>

              {/* Aviso informativo de boletos emitidos fora do sistema */}
              <div className="p-3 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-start gap-2.5">
                <Info className="h-4 w-4 shrink-0 text-sky-600 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold">Aviso: Emissão bancária externa (fora do sistema)</p>
                  <p className="text-[11px] text-sky-800 leading-relaxed">
                    Os boletos físicos/digitais NÃO são gerados aqui — são emitidos no portal do seu
                    banco. O sistema criará cada parcela como um título a receber com o
                    identificador sequencial <strong className="font-mono">RENEG-2026-XXXX</strong>{' '}
                    para que você use como referência na emissão bancária.
                  </p>
                </div>
              </div>
            </div>

            {/* ETAPA 3: Grade de Parcelas Geradas (Editável) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#0F4C81] text-white flex items-center justify-center text-xs font-bold">
                    3
                  </div>
                  <h3 className="font-bold text-slate-800 text-sm">
                    {modoOperacao === 'refaturamento'
                      ? `Projeção das Novas Parcelas Refaturadas (${parcelasCustomizadas.length} parcelas)`
                      : `Projeção das Parcelas RENEG (${parcelasCustomizadas.length} parcelas)`}
                  </h3>
                </div>
                <div className="text-xs text-slate-500">
                  Saldo a parcelar:{' '}
                  <strong className="text-slate-800">{formatarMoeda(totalAParcelar)}</strong>
                </div>
              </div>

              {parcelasCustomizadas.length === 0 ? (
                <div className="py-6 text-center text-slate-400 border border-dashed rounded-lg bg-slate-50">
                  Selecione as contas e informe o 1º vencimento para calcular as parcelas.
                </div>
              ) : (
                <div className="border border-[#E5E9F0] rounded-lg overflow-hidden bg-white shadow-xs">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b border-[#E5E9F0] text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2 px-3 text-center w-16">Parcela</th>
                        <th className="py-2 px-3 text-left">Identificador Previsto</th>
                        <th className="py-2 px-3 text-left w-40">Data de Vencimento</th>
                        <th className="py-2 px-3 text-right w-36">Valor da Parcela</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parcelasCustomizadas.map((p, idx) => (
                        <tr key={p.numero} className="hover:bg-slate-50/50">
                          <td className="py-2 px-3 text-center font-bold text-slate-700">
                            {p.numero}/{numParcelas}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-mono text-[11px] text-[#0F4C81] font-semibold bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                              {modoOperacao === 'refaturamento'
                                ? `REFAT-PARC ${p.numero}/${numParcelas}`
                                : `RENEG-2026-XXXX (Parcela ${p.numero})`}
                            </span>
                          </td>
                          <td className="py-2 px-3">
                            <Input
                              type="date"
                              value={p.data_vencimento}
                              onChange={(e) => handleVencimentoParcelaChange(idx, e.target.value)}
                              className="h-7 text-xs bg-white border-slate-300"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <Input
                              type="number"
                              step="0.01"
                              value={p.valor}
                              onChange={(e) =>
                                handleValorParcelaChange(idx, Number(e.target.value || 0))
                              }
                              className="h-7 text-xs text-right font-bold text-[#0F4C81] bg-white border-slate-300 ml-auto w-28"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-slate-50 border-t border-[#E5E9F0] font-semibold text-slate-700">
                      <tr>
                        <td colSpan={3} className="py-2 px-3 text-right">
                          Soma das Parcelas:
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#0F4C81] text-xs sm:text-sm">
                          {formatarMoeda(
                            parcelasCustomizadas.reduce((acc, p) => acc + Number(p.valor || 0), 0),
                          )}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Observações adicionais */}
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold text-slate-700">
                Observações do Acordo (opcional)
              </Label>
              <Textarea
                placeholder="Ex.: Acordo firmado por telefone. Cliente informou que pagará a 1ª parcela via PIX e as demais por boleto bancário emitido pelo banco."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                className="text-xs resize-none"
              />
            </div>
          </div>

          {/* Footer com resumo e confirmação */}
          <div className="p-3 sm:p-4 border-t border-[#E5E9F0] bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-600">
              Original: <strong>{formatarMoeda(totalSelecionado)}</strong>
              {(jurosCalculado > 0 || descontoCalculado > 0) && (
                <span className="ml-2 text-slate-700">
                  &bull; Ajustado:{' '}
                  <strong className="text-[#0F4C81]">{formatarMoeda(valorComAjuste)}</strong>
                </span>
              )}
              {Number(valorEntrada) > 0 && (
                <span className="text-emerald-700 ml-2">
                  &bull; Entrada: <strong>{formatarMoeda(Number(valorEntrada))}</strong>
                </span>
              )}
              <span className="ml-2 font-bold text-[#0F4C81]">
                &bull; Renegociado: {formatarMoeda(totalAParcelar)} ({numParcelas}x de{' '}
                {formatarMoeda(totalAParcelar / (numParcelas || 1))})
              </span>
            </div>

            <div className="flex items-center gap-2">
              {acordoCriadoSucesso ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleBaixarPdfCriado}
                    disabled={gerandoPdf}
                    className="text-xs h-9 border-[#0F4C81] text-[#0F4C81] font-bold"
                  >
                    <FileDown className="h-4 w-4 mr-1.5" />
                    Gerar Acordo em PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold h-9"
                  >
                    Fechar
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={tentarFecharModal}
                    className="text-xs h-9"
                  >
                    Cancelar
                  </Button>{' '}
                  <Button
                    type="button"
                    size="sm"
                    disabled={
                      salvando || totalSelecionado <= 0 || parcelasCustomizadas.length === 0
                    }
                    onClick={handleConfirmarAcordo}
                    className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold px-4 h-9 shadow-sm"
                  >
                    {salvando ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 mr-2 animate-spin" />
                        Registrando Acordo...
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4 mr-2" />
                        Confirmar e Gerar Títulos RENEG
                      </>
                    )}
                  </Button>
                </>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
