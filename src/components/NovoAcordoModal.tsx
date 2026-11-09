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
import { alunosService, isDependenteMatricula, obterDadosContratante } from '@/services/alunos'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { ConfirmarDescarteDialog } from '@/components/ConfirmarDescarteDialog'
import { baixarPdfTermoAcordo } from '@/lib/pdfTermoAcordo'
import { calcularRefaturamento } from '@/lib/calculoRefaturamento'
import type { AcordoRenegociacao, Aluno } from '@/types/financeiro'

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
  const [alunoCorrespondente, setAlunoCorrespondente] = useState<Aluno | null>(null)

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
        // Tenta detectar aluno correspondente (caso o devedor seja aluno)
        let alunoEnc: Aluno | null = null
        try {
          if (devedor.origem_referencia_id) {
            alunoEnc = await alunosService
              .obterPorId(devedor.origem_referencia_id)
              .catch(() => null)
          }
          if (!alunoEnc && devedor.cpf_cnpj) {
            const cpfLimpo = devedor.cpf_cnpj.replace(/\D/g, '')
            if (cpfLimpo.length === 11) {
              const lista = await alunosService
                .listar({ filter: `cpf = "${cpfLimpo}" || cpf = "${devedor.cpf_cnpj}"` })
                .catch(() => [])
              if (lista.length > 0) alunoEnc = lista[0]
            }
          }
          if (!alunoEnc && devedor.nome) {
            const lista = await alunosService
              .listar({ filter: `nome = "${devedor.nome.replace(/"/g, '\\"')}"` })
              .catch(() => [])
            if (lista.length > 0) {
              alunoEnc = lista[0]
            }
          }
        } catch (e) {
          console.warn('Erro ao resolver aluno do devedor:', e)
        }
        setAlunoCorrespondente(alunoEnc)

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

  // Cálculos reativos centralizados via módulo testável
  const calculoRefaturamento = useMemo(() => {
    return calcularRefaturamento({
      titulos: contasVencidas,
      idsSelecionados: contasSelecionadasIds,
      valorJurosInput,
      modoJuros,
      valorDescontoInput,
      modoDesconto,
      valorEntrada,
      numParcelas,
      dataPrimeiroVencimento,
      periodicidade,
    })
  }, [
    contasVencidas,
    contasSelecionadasIds,
    valorJurosInput,
    modoJuros,
    valorDescontoInput,
    modoDesconto,
    valorEntrada,
    numParcelas,
    dataPrimeiroVencimento,
    periodicidade,
  ])

  const {
    totalSelecionado,
    jurosCalculado,
    descontoCalculado,
    valorComAjuste,
    totalAParcelar,
    parcelas: parcelasCalculadas,
  } = calculoRefaturamento

  // Sincroniza a grade editável quando os parâmetros de parcelamento ou valores mudam
  useEffect(() => {
    setParcelasCustomizadas(parcelasCalculadas)
  }, [parcelasCalculadas])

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

      // Se for dependente de aluno com responsável cadastrado, preenche dados do contratante e beneficiário
      const ehDependente = alunoCorrespondente ? isDependenteMatricula(alunoCorrespondente) : false
      const dadosContratante = alunoCorrespondente
        ? obterDadosContratante(alunoCorrespondente)
        : null

      const contratanteNome =
        ehDependente && dadosContratante?.nome ? dadosContratante.nome : undefined
      const contratanteCpfCnpj =
        ehDependente && dadosContratante?.cpf ? dadosContratante.cpf : undefined
      const contratanteTelefone =
        ehDependente && dadosContratante?.telefone ? dadosContratante.telefone : undefined
      const contratanteEmail =
        ehDependente && dadosContratante?.email ? dadosContratante.email : undefined
      const alunoBeneficiarioId =
        ehDependente && alunoCorrespondente ? alunoCorrespondente.id : undefined
      const alunoBeneficiarioNome =
        ehDependente && alunoCorrespondente ? alunoCorrespondente.nome : undefined
      const tipoContratante = ehDependente ? 'responsavel' : 'proprio_aluno'

      const acordoCriado = await acordosService.criar({
        devedorId: devedor.id,
        devedorNome: devedor.nome,
        devedorCpfCnpj: devedor.cpf_cnpj,
        devedorTelefone: devedor.whatsapp || devedor.telefone,
        devedorEmail: devedor.email,
        contratanteNome,
        contratanteCpfCnpj,
        contratanteTelefone,
        contratanteEmail,
        alunoBeneficiarioId,
        alunoBeneficiarioNome,
        tipoContratante,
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
          preventClose={isAcordoDirty}
          onCloseAttempt={tentarFecharModal}
          className="sm:max-w-4xl max-h-[92vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl"
        >
          {/* Top Header */}
          <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#0B0C11]/80">
            <DialogHeader className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#D4AF37]/10 text-[#D4AF37] border border-[#D4AF37]/30">
                  <Handshake className="h-3.5 w-3.5" />
                  Módulo RENEG &bull; Acordo de Renegociação
                </span>
                <Badge className="bg-amber-500/15 text-amber-300 border border-amber-500/30 text-[10px]">
                  {devedor.tipo}
                </Badge>
              </div>
              <DialogTitle className="text-xl font-bold text-slate-100">
                Renegociar Dívida: {devedor.nome}
              </DialogTitle>
              {alunoCorrespondente && isDependenteMatricula(alunoCorrespondente) && (
                <div className="mt-1 p-2 rounded bg-[#D4AF37]/10 border border-[#D4AF37]/30 flex items-center gap-2 text-xs">
                  <Badge className="bg-[#D4AF37] text-slate-950 font-bold shrink-0">
                    Contratante Responsável
                  </Badge>
                  <span className="text-[#D4AF37] font-medium">
                    {alunoCorrespondente.nome_responsavel || 'Responsável cadastrado'}
                    {alunoCorrespondente.telefone_responsavel
                      ? ` (${alunoCorrespondente.telefone_responsavel})`
                      : ''}{' '}
                    &bull; Aluno Beneficiário: <strong>{alunoCorrespondente.nome}</strong>
                  </span>
                </div>
              )}
              <DialogDescription className="text-xs text-slate-400">
                Selecione individualmente os títulos em atraso, defina as condições e gere o Termo
                de Acordo oficial em PDF.
              </DialogDescription>
            </DialogHeader>
          </div>

          {/* Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 text-xs bg-[#0B0C11]/30">
            {/* Card de Acordo Já Firmado (pós-criação) */}
            {acordoCriadoSucesso && (
              <div className="p-4 rounded-xl bg-emerald-500/15 border-2 border-emerald-500/30 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="h-8 w-8 rounded-full bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="h-5 w-5" />
                    </div>
                    <div>
                      <h4 className="font-bold text-emerald-300 text-sm">
                        Acordo {acordoCriadoSucesso.codigo} registrado com sucesso!
                      </h4>
                      <p className="text-xs text-emerald-400">
                        Os títulos originais foram marcados como renegociados e as parcelas RENEG
                        foram geradas.
                      </p>
                    </div>
                  </div>

                  <Button
                    type="button"
                    onClick={handleBaixarPdfCriado}
                    disabled={gerandoPdf}
                    className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 font-bold text-xs h-9 shadow-sm"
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
              <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#D4AF37] text-slate-950 flex items-center justify-center text-xs font-bold">
                    1
                  </div>
                  <h3 className="font-bold text-slate-100 text-sm">
                    Títulos em Atraso para o Acordo
                  </h3>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={toggleSelecionarTodas}
                  className="text-xs h-7 text-[#D4AF37] hover:bg-[#D4AF37]/10"
                >
                  {contasSelecionadasIds.length === contasVencidas.length
                    ? 'Desmarcar todas'
                    : 'Selecionar todas'}
                </Button>
              </div>

              {loadingContas ? (
                <div className="py-8 text-center text-slate-400">
                  <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-[#D4AF37]" />
                  Buscando títulos vencidos do devedor...
                </div>
              ) : contasVencidas.length === 0 ? (
                <div className="p-4 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                  <span className="text-amber-300">
                    Nenhum título em atraso localizado para este devedor no momento.
                  </span>
                </div>
              ) : (
                <div className="border border-[#222736] rounded-lg overflow-hidden bg-[#151821] shadow-xs">
                  <div className="max-h-56 overflow-y-auto divide-y divide-[#222736]/60">
                    {contasVencidas.map((conta) => {
                      const isChecked = contasSelecionadasIds.includes(conta.id)
                      const origemSubdivisao = conta.origem || conta.setor || 'Cobrança Geral'
                      return (
                        <label
                          key={conta.id}
                          className={`flex items-center justify-between p-3 cursor-pointer hover:bg-[#1a1f2e] transition-colors ${
                            isChecked ? 'bg-[#D4AF37]/10' : ''
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0 flex-1 mr-3">
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => toggleContaSelecionada(conta.id)}
                              className="data-[state=checked]:bg-[#D4AF37] data-[state=checked]:text-slate-950 border-[#222736]"
                            />
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-slate-100 text-xs truncate">
                                {conta.descricao}
                              </p>
                              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                                <span>
                                  Origem/Subdivisão:{' '}
                                  <strong className="text-slate-300">{origemSubdivisao}</strong>
                                </span>
                                <span>&bull;</span>
                                <span>
                                  Vencimento:{' '}
                                  <strong className="text-rose-400">
                                    {conta.data_vencimento
                                      ? formatarData(conta.data_vencimento)
                                      : '-'}
                                  </strong>
                                </span>
                                {conta.identificador_titulo && (
                                  <>
                                    <span>&bull;</span>
                                    <span className="font-mono bg-[#0B0C11] text-slate-300 px-1 py-0.5 rounded text-[10px] border border-[#222736]">
                                      Ref: {conta.identificador_titulo}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="font-bold text-slate-100 text-xs block">
                              {formatarMoeda(conta.valor)}
                            </span>
                          </div>
                        </label>
                      )
                    })}
                  </div>

                  <div className="p-3 bg-[#0B0C11] border-t border-[#222736] flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {contasSelecionadasIds.length} de {contasVencidas.length} conta(s)
                      selecionada(s)
                    </span>
                    <div className="text-right">
                      <span className="text-slate-400 mr-2">Total da Dívida Selecionada:</span>
                      <strong className="text-sm font-extrabold text-[#D4AF37]">
                        {formatarMoeda(totalSelecionado)}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* ETAPA 2: Condições do Parcelamento, Juros e Desconto */}
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#D4AF37] text-slate-950 flex items-center justify-center text-xs font-bold">
                    2
                  </div>
                  <h3 className="font-bold text-slate-100 text-sm">
                    Condições do Acordo / Refaturamento, Juros & Descontos
                  </h3>
                </div>
                <div className="flex items-center bg-[#0B0C11] p-1 rounded-lg border border-[#222736]">
                  <button
                    type="button"
                    onClick={() => setModoOperacao('refaturamento')}
                    className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                      modoOperacao === 'refaturamento'
                        ? 'bg-[#D4AF37] text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Refaturamento Agrupado
                  </button>
                  <button
                    type="button"
                    onClick={() => setModoOperacao('renegociacao')}
                    className={`text-xs px-2.5 py-1 rounded-md font-semibold transition-all ${
                      modoOperacao === 'renegociacao'
                        ? 'bg-[#D4AF37] text-slate-950 shadow-xs'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Renegociação Padrão
                  </button>
                </div>
              </div>

              {modoOperacao === 'refaturamento' && (
                <div className="p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg text-xs flex items-start gap-2">
                  <Info className="h-4 w-4 shrink-0 text-amber-400 mt-0.5" />
                  <div>
                    <strong className="font-semibold text-amber-300">
                      Modo Refaturamento Agrupado:
                    </strong>
                    <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                      Todas as contas selecionadas serão somadas e liquidadas com o status{' '}
                      <span className="font-semibold underline text-amber-200">renegociada</span>,
                      gerando automaticamente uma nova conta a receber para cada parcela acordada
                      (status pendente, vinculada ao devedor e com referência ao acordo).
                    </p>
                  </div>
                </div>
              )}

              {/* Bloco de Ajustes Financeiros (Juros e Descontos R$ / %) */}
              <div className="p-3.5 rounded-lg border border-[#222736] bg-[#0B0C11]/70 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-200">
                    Ajustes Financeiros da Negociação
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Dívida original selecionada:{' '}
                    <strong className="text-slate-200">{formatarMoeda(totalSelecionado)}</strong>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Campo Juros / Acréscimo (+) */}
                  <div className="space-y-1.5 p-2.5 rounded-md bg-[#151821] border border-[#222736]">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="valorJurosInput"
                        className="text-xs font-semibold text-amber-400 flex items-center gap-1"
                      >
                        <span>Juros / Acréscimo (+)</span>
                      </Label>
                      <span className="text-[11px] text-amber-300 font-semibold">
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
                          className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 h-8 text-xs font-medium"
                        />
                      </div>
                      <div className="flex rounded-md border border-[#222736] bg-[#0B0C11] p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setModoJuros('reais')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoJuros === 'reais'
                              ? 'bg-[#D4AF37] text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          R$
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoJuros('percentual')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoJuros === 'percentual'
                              ? 'bg-[#D4AF37] text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Campo Desconto (-) */}
                  <div className="space-y-1.5 p-2.5 rounded-md bg-[#151821] border border-[#222736]">
                    <div className="flex items-center justify-between">
                      <Label
                        htmlFor="valorDescontoInput"
                        className="text-xs font-semibold text-rose-400 flex items-center gap-1"
                      >
                        <span>Desconto Concedido (−)</span>
                      </Label>
                      <span className="text-[11px] text-rose-300 font-semibold">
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
                          className="bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 h-8 text-xs font-medium"
                        />
                      </div>
                      <div className="flex rounded-md border border-[#222736] bg-[#0B0C11] p-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setModoDesconto('reais')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoDesconto === 'reais'
                              ? 'bg-[#D4AF37] text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          R$
                        </button>
                        <button
                          type="button"
                          onClick={() => setModoDesconto('percentual')}
                          className={`px-2.5 py-1 text-xs rounded font-semibold transition-colors ${
                            modoDesconto === 'percentual'
                              ? 'bg-[#D4AF37] text-slate-950 font-bold'
                              : 'text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          %
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Resumo dinâmico dos ajustes */}
                <div className="text-[11px] p-2.5 rounded bg-[#151821] border border-[#222736] text-slate-300 flex flex-wrap items-center justify-between gap-1">
                  <span>
                    Original:{' '}
                    <strong className="text-slate-100">{formatarMoeda(totalSelecionado)}</strong>
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-amber-400 font-semibold">
                    Juros: +{formatarMoeda(jurosCalculado)}{' '}
                    {modoJuros === 'percentual' && valorJurosInput ? `(${valorJurosInput}%)` : ''}
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-rose-400 font-semibold">
                    Desconto: −{formatarMoeda(descontoCalculado)}{' '}
                    {modoDesconto === 'percentual' && valorDescontoInput
                      ? `(${valorDescontoInput}%)`
                      : ''}
                  </span>
                  <span className="text-slate-600">&bull;</span>
                  <span className="text-[#D4AF37] font-bold text-xs">
                    Valor com Ajuste: {formatarMoeda(valorComAjuste)}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-[#0B0C11] p-4 rounded-lg border border-[#222736]">
                {/* Periodicidade */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-300">Periodicidade</Label>
                  <Select
                    value={periodicidade}
                    onValueChange={(val: 'mensal' | 'quinzenal' | 'semanal') =>
                      setPeriodicidade(val)
                    }
                  >
                    <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="mensal" className="text-xs text-slate-200">
                        Mensal (a cada 30 dias)
                      </SelectItem>
                      <SelectItem value="quinzenal" className="text-xs text-slate-200">
                        Quinzenal (a cada 15 dias)
                      </SelectItem>
                      <SelectItem value="semanal" className="text-xs text-slate-200">
                        Semanal (a cada 7 dias)
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Valor de Entrada */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-300">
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
                    className="h-8 text-xs bg-[#151821] border-[#222736] font-bold text-emerald-400 placeholder:text-slate-500"
                  />
                </div>

                {/* Forma de Pagamento da Entrada (se houver) */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-300">Meio da Entrada</Label>
                  <Select
                    value={formaPagamentoEntrada}
                    onValueChange={setFormaPagamentoEntrada}
                    disabled={!valorEntrada || Number(valorEntrada) <= 0}
                  >
                    <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="pix" className="text-xs text-slate-200">
                        PIX
                      </SelectItem>
                      <SelectItem value="dinheiro" className="text-xs text-slate-200">
                        Dinheiro
                      </SelectItem>
                      <SelectItem value="transferencia" className="text-xs text-slate-200">
                        Transferência
                      </SelectItem>
                      <SelectItem value="cartao" className="text-xs text-slate-200">
                        Cartão
                      </SelectItem>
                      <SelectItem value="boleto" className="text-xs text-slate-200">
                        Boleto
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {/* Número de Parcelas */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-300">Nº de Parcelas</Label>
                  <Select
                    value={String(numParcelas)}
                    onValueChange={(val) => setNumParcelas(Number(val))}
                  >
                    <SelectTrigger className="h-8 text-xs bg-[#151821] border-[#222736] font-bold text-[#D4AF37]">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100 max-h-48">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 18, 24].map((n) => (
                        <SelectItem key={n} value={String(n)} className="text-xs text-slate-200">
                          {n} {n === 1 ? 'parcela (à vista)' : `parcelas (${n}x)`}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* 1º Vencimento */}
                <div className="space-y-1 sm:col-span-1">
                  <Label className="text-xs font-semibold text-slate-300">1º Vencimento</Label>
                  <Input
                    type="date"
                    value={dataPrimeiroVencimento}
                    onChange={(e) => setDataPrimeiroVencimento(e.target.value)}
                    className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                  />
                </div>
              </div>

              {/* Aviso informativo de boletos emitidos fora do sistema */}
              <div className="p-3 rounded-lg bg-[#0B0C11] border border-sky-500/30 text-sky-300 text-xs flex items-start gap-2.5">
                <Info className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="font-semibold text-slate-100">
                    Aviso: Emissão bancária externa (fora do sistema)
                  </p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Os boletos físicos/digitais NÃO são gerados aqui — são emitidos no portal do seu
                    banco. O sistema criará cada parcela como um título a receber com o
                    identificador sequencial{' '}
                    <strong className="font-mono text-[#D4AF37]">RENEG-2026-XXXX</strong> para que
                    você use como referência na emissão bancária.
                  </p>
                </div>
              </div>
            </div>

            {/* ETAPA 3: Grade de Parcelas Geradas (Editável) */}
            <div className="space-y-3">
              <div className="flex items-center justify-between border-b border-[#222736] pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-6 w-6 rounded-full bg-[#D4AF37] text-slate-950 flex items-center justify-center text-xs font-bold">
                    3
                  </div>
                  <h3 className="font-bold text-slate-100 text-sm">
                    {modoOperacao === 'refaturamento'
                      ? `Projeção das Novas Parcelas Refaturadas (${parcelasCustomizadas.length} parcelas)`
                      : `Projeção das Parcelas RENEG (${parcelasCustomizadas.length} parcelas)`}
                  </h3>
                </div>
                <div className="text-xs text-slate-400">
                  Saldo a parcelar:{' '}
                  <strong className="text-slate-100">{formatarMoeda(totalAParcelar)}</strong>
                </div>
              </div>

              {parcelasCustomizadas.length === 0 ? (
                <div className="py-6 text-center text-slate-400 border border-dashed border-[#222736] rounded-lg bg-[#0B0C11]">
                  Selecione as contas e informe o 1º vencimento para calcular as parcelas.
                </div>
              ) : (
                <div className="border border-[#222736] rounded-lg overflow-hidden bg-[#151821] shadow-xs">
                  <table className="w-full text-xs">
                    <thead className="bg-[#0B0C11] border-b border-[#222736] text-slate-400 font-semibold">
                      <tr>
                        <th className="py-2 px-3 text-center w-16">Parcela</th>
                        <th className="py-2 px-3 text-left">Identificador Previsto</th>
                        <th className="py-2 px-3 text-left w-40">Data de Vencimento</th>
                        <th className="py-2 px-3 text-right w-36">Valor da Parcela</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#222736]/60">
                      {parcelasCustomizadas.map((p, idx) => (
                        <tr key={p.numero} className="hover:bg-[#1a1f2e]">
                          <td className="py-2 px-3 text-center font-bold text-slate-300">
                            {p.numero}/{numParcelas}
                          </td>
                          <td className="py-2 px-3">
                            <span className="font-mono text-[11px] text-[#D4AF37] font-semibold bg-[#0B0C11] px-2 py-0.5 rounded border border-[#222736]">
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
                              className="h-7 text-xs bg-[#0B0C11] border-[#222736] text-slate-100"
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
                              className="h-7 text-xs text-right font-bold text-[#D4AF37] bg-[#0B0C11] border-[#222736] ml-auto w-28"
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot className="bg-[#0B0C11] border-t border-[#222736] font-semibold text-slate-300">
                      <tr>
                        <td colSpan={3} className="py-2 px-3 text-right">
                          Soma das Parcelas:
                        </td>
                        <td className="py-2 px-3 text-right font-bold text-[#D4AF37] text-xs sm:text-sm">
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
              <Label className="text-xs font-semibold text-slate-300">
                Observações do Acordo (opcional)
              </Label>
              <Textarea
                placeholder="Ex.: Acordo firmado por telefone. Cliente informou que pagará a 1ª parcela via PIX e as demais por boleto bancário emitido pelo banco."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                className="text-xs resize-none bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {/* Footer com resumo e confirmação */}
          <div className="p-3 sm:p-4 border-t border-[#222736] bg-[#0B0C11] flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="text-xs text-slate-400">
              Original:{' '}
              <strong className="text-slate-200">{formatarMoeda(totalSelecionado)}</strong>
              {(jurosCalculado > 0 || descontoCalculado > 0) && (
                <span className="ml-2 text-slate-300">
                  &bull; Ajustado:{' '}
                  <strong className="text-[#D4AF37]">{formatarMoeda(valorComAjuste)}</strong>
                </span>
              )}
              {Number(valorEntrada) > 0 && (
                <span className="text-emerald-400 ml-2">
                  &bull; Entrada: <strong>{formatarMoeda(Number(valorEntrada))}</strong>
                </span>
              )}
              <span className="ml-2 font-bold text-[#D4AF37]">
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
                    className="text-xs h-9 border-[#D4AF37] text-[#D4AF37] hover:bg-[#D4AF37]/10 bg-[#151821] font-bold"
                  >
                    <FileDown className="h-4 w-4 mr-1.5" />
                    Gerar Acordo em PDF
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => onOpenChange(false)}
                    className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 text-xs font-bold h-9"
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
                    className="text-xs h-9 border-[#222736] bg-[#151821] text-slate-300 hover:bg-[#1a1f2e]"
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
                    className="bg-[#D4AF37] hover:bg-[#b8972e] text-slate-950 text-xs font-bold px-4 h-9 shadow-sm"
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
