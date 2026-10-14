import { useState, useEffect } from 'react'
import {
  Handshake,
  Calendar,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Ban,
  DollarSign,
  Loader2,
  FileText,
  User,
  Info,
  Layers,
  ArrowRight,
  FileDown,
} from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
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
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
  formatarDataHora,
  type AcordoRenegociacao,
  type ParcelaAcordoResumo,
  type ContaBancaria,
} from '@/types/financeiro'
import { acordosService, calcularStatusParcela } from '@/services/acordos'
import { contasService } from '@/services/contas'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import { baixarPdfTermoAcordo } from '@/lib/pdfTermoAcordo'

export interface DetalheAcordoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  acordoId: string | null
  onAtualizado?: () => void
}

export function DetalheAcordoModal({
  open,
  onOpenChange,
  acordoId,
  onAtualizado,
}: DetalheAcordoModalProps) {
  const { toast } = useToast()
  const { emitente } = useConfiguracoes()

  const [acordo, setAcordo] = useState<AcordoRenegociacao | null>(null)
  const [loading, setLoading] = useState(false)
  const [gerandoPdf, setGerandoPdf] = useState(false)
  const [contasBancarias, setContasBancarias] = useState<ContaBancaria[]>([])

  // Modal de Baixa de Parcela
  const [parcelaParaBaixar, setParcelaParaBaixar] = useState<ParcelaAcordoResumo | null>(null)
  const [dataPagamento, setDataPagamento] = useState(new Date().toISOString().slice(0, 10))
  const [formaPagamento, setFormaPagamento] = useState('boleto')
  const [contaBancariaId, setContaBancariaId] = useState('')
  const [observacaoBaixa, setObservacaoBaixa] = useState('')
  const [baixando, setBaixando] = useState(false)

  // Modal de Cancelar Parcela
  const [parcelaParaCancelar, setParcelaParaCancelar] = useState<ParcelaAcordoResumo | null>(null)
  const [motivoCancelamento, setMotivoCancelamento] = useState('')
  const [cancelando, setCancelando] = useState(false)

  // Modal de Cancelar Acordo Integral
  const [confirmarCancelamentoAcordo, setConfirmarCancelamentoAcordo] = useState(false)
  const [motivoCancAcordo, setMotivoCancAcordo] = useState('')
  const [cancelandoAcordo, setCancelandoAcordo] = useState(false)

  useEffect(() => {
    contasService
      .listar()
      .then(setContasBancarias)
      .catch(() => {})
  }, [])

  const carregarAcordo = async () => {
    if (!acordoId) return
    setLoading(true)
    try {
      const rec = await acordosService.obter(acordoId)
      setAcordo(rec)
    } catch (err) {
      console.error('Erro ao carregar acordo:', err)
      toast({
        title: 'Erro ao carregar acordo',
        description: 'Não foi possível buscar as informações do acordo.',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && acordoId) {
      carregarAcordo()
    }
  }, [open, acordoId])

  // Ação: Registrar Recebimento
  const handleConfirmarRecebimento = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!acordo || !parcelaParaBaixar) return

    setBaixando(true)
    try {
      const atualizado = await acordosService.registrarRecebimentoParcela({
        acordoId: acordo.id,
        parcelaNumero: parcelaParaBaixar.numero,
        dataPagamento,
        formaPagamento,
        contaId: contaBancariaId || undefined,
        observacao: observacaoBaixa.trim() || undefined,
      })

      setAcordo(atualizado)
      setParcelaParaBaixar(null)
      toast({
        title: 'Recebimento registrado!',
        description: `Parcela ${parcelaParaBaixar.numero} (${parcelaParaBaixar.identificador_titulo}) marcada como PAGA.`,
      })
      if (onAtualizado) onAtualizado()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao registrar recebimento',
        description: error?.message || 'Falha ao processar o recebimento.',
        variant: 'destructive',
      })
    } finally {
      setBaixando(false)
    }
  }

  // Ação: Cancelar Parcela
  const handleConfirmarCancelamentoParcela = async () => {
    if (!acordo || !parcelaParaCancelar) return

    setCancelando(true)
    try {
      const atualizado = await acordosService.cancelarParcela({
        acordoId: acordo.id,
        parcelaNumero: parcelaParaCancelar.numero,
        motivo: motivoCancelamento.trim() || undefined,
      })

      setAcordo(atualizado)
      setParcelaParaCancelar(null)
      toast({
        title: 'Parcela cancelada',
        description: `Parcela ${parcelaParaCancelar.numero} do acordo foi cancelada.`,
      })
      if (onAtualizado) onAtualizado()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao cancelar parcela',
        description: error?.message || 'Falha ao cancelar parcela.',
        variant: 'destructive',
      })
    } finally {
      setCancelando(false)
    }
  }

  // Ação: Gerar Acordo em PDF
  const handleBaixarPdf = async () => {
    if (!acordo) return
    setGerandoPdf(true)
    try {
      await baixarPdfTermoAcordo({
        acordo,
        emitente,
      })
      toast({
        title: 'Termo de Acordo baixado com sucesso',
        description: `O arquivo Acordo_${acordo.codigo}.pdf foi salvo.`,
      })
    } catch (err) {
      console.error('Erro ao gerar Termo de Acordo em PDF:', err)
      toast({
        title: 'Erro ao gerar PDF',
        description: 'Não foi possível gerar o Termo de Acordo em PDF.',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  // Ação: Cancelar Acordo Completo
  const handleConfirmarCancelamentoAcordo = async () => {
    if (!acordo) return
    setCancelandoAcordo(true)
    try {
      const atualizado = await acordosService.cancelarAcordo(acordo.id, motivoCancAcordo.trim())
      setAcordo(atualizado)
      setConfirmarCancelamentoAcordo(false)
      toast({
        title: 'Acordo cancelado',
        description: `O acordo ${acordo.codigo} foi cancelado por completo.`,
      })
      if (onAtualizado) onAtualizado()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao cancelar acordo',
        description: error?.message || 'Falha ao cancelar acordo.',
        variant: 'destructive',
      })
    } finally {
      setCancelandoAcordo(false)
    }
  }

  const badgeStatusAcordo = (st: string) => {
    switch (st) {
      case 'Ativo':
        return 'bg-sky-400/15 text-sky-300 border-sky-400/30 font-bold'
      case 'Em atraso':
        return 'bg-rose-500 text-white font-extrabold animate-pulse'
      case 'Concluído':
        return 'bg-emerald-100 text-emerald-800 border-emerald-300 font-bold'
      case 'Cancelado':
        return 'bg-slate-200 text-slate-700 font-medium'
      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  const badgeStatusParcela = (st: string, dataVenc?: string) => {
    const stCalculado = calcularStatusParcela(st as any, dataVenc)
    switch (stCalculado) {
      case 'paga':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-bold">
            <CheckCircle2 className="h-3 w-3 mr-1 text-emerald-600" />
            Paga
          </Badge>
        )
      case 'atrasada':
        return (
          <Badge className="bg-rose-500 text-white text-[10px] font-bold">
            <AlertTriangle className="h-3 w-3 mr-1" />
            Atrasada
          </Badge>
        )
      case 'cancelada':
        return (
          <Badge className="bg-slate-200 text-slate-700 text-[10px] font-medium">
            <Ban className="h-3 w-3 mr-1 text-slate-500" />
            Cancelada
          </Badge>
        )
      case 'pendente':
      default:
        return (
          <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-semibold">
            <Clock className="h-3 w-3 mr-1 text-amber-700" />
            Pendente
          </Badge>
        )
    }
  }

  if (!acordo && !loading) return null

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-4xl max-h-[92vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
          {loading || !acordo ? (
            <div className="py-20 text-center text-slate-400 text-xs">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-[#D4AF37]" />
              Carregando dados do acordo...
            </div>
          ) : (
            <>
              {/* Header */}
              <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#11131B]">
                <DialogHeader className="space-y-1 text-left">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm sm:text-base font-extrabold bg-[#D4AF37] text-slate-950 px-3 py-1 rounded-md shadow-xs">
                        {acordo.codigo}
                      </span>
                      <Badge className={badgeStatusAcordo(acordo.status)}>{acordo.status}</Badge>
                    </div>

                    {acordo.status !== 'Cancelado' && acordo.status !== 'Concluído' && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmarCancelamentoAcordo(true)}
                        className="text-xs text-rose-400 hover:bg-rose-500/10 hover:text-rose-300 h-7"
                      >
                        <Ban className="h-3.5 w-3.5 mr-1" />
                        Cancelar Acordo Integral
                      </Button>
                    )}
                  </div>

                  <DialogTitle className="text-xl font-bold text-slate-100 pt-1">
                    Devedor: {acordo.devedor_nome}
                  </DialogTitle>
                  <DialogDescription className="text-xs text-slate-400">
                    Acordo firmado em{' '}
                    {acordo.data_acordo
                      ? formatarDataHora(acordo.data_acordo)
                      : formatarDataHora(acordo.created)}
                    {acordo.criado_por_nome ? ` por ${acordo.criado_por_nome}` : ''}.
                  </DialogDescription>
                </DialogHeader>
              </div>

              {/* Informações Resumidas e Valores */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 bg-[#0B0C11] border-b border-[#222736] text-xs">
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                    Total Original
                  </span>
                  <span className="text-sm font-bold text-slate-300 font-mono tabular-nums">
                    {formatarMoeda(acordo.valor_total_original)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                    Entrada
                  </span>
                  <span className="text-sm font-bold text-emerald-400 font-mono tabular-nums">
                    {Number(acordo.valor_entrada || 0) > 0
                      ? formatarMoeda(Number(acordo.valor_entrada))
                      : 'Sem entrada'}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                    Total Parcelado
                  </span>
                  <span className="text-sm font-black text-[#D4AF37] font-mono tabular-nums">
                    {formatarMoeda(acordo.valor_renegociado)}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] uppercase font-semibold text-slate-400 block">
                    Parcelamento
                  </span>
                  <span className="text-sm font-bold text-slate-100 font-mono tabular-nums">
                    {acordo.numero_parcelas}x de{' '}
                    {formatarMoeda(acordo.valor_renegociado / (acordo.numero_parcelas || 1))}
                  </span>
                </div>
              </div>

              {/* Corpo com abas de Detalhes */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-6 text-xs">
                {/* 1. Contas Originais Renegociadas */}
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-100 text-xs uppercase tracking-wide flex items-center gap-1.5">
                    <FileText className="h-3.5 w-3.5 text-[#D4AF37]" />
                    Títulos Originais em Atraso (Status: Renegociada)
                  </h4>
                  <div className="border border-[#222736] rounded-xl overflow-hidden bg-[#0B0C11]">
                    <table className="w-full text-xs">
                      <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 font-semibold">
                        <tr>
                          <th className="py-2.5 px-3 text-left">Descrição do Título</th>
                          <th className="py-2.5 px-3 text-left w-36">Origem / Subdivisão</th>
                          <th className="py-2.5 px-3 text-left w-32">Identificador</th>
                          <th className="py-2.5 px-3 text-center w-28">Venc. Original</th>
                          <th className="py-2.5 px-3 text-right w-28">Valor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {(acordo.contas_originais_detalhes || []).length === 0 ? (
                          <tr>
                            <td colSpan={5} className="py-3 px-3 text-slate-400 text-center">
                              Nenhum detalhe das contas originais arquivado.
                            </td>
                          </tr>
                        ) : (
                          acordo.contas_originais_detalhes?.map((c) => {
                            const origemSubdivisao =
                              [c.origem, c.setor].filter(Boolean).join(' / ') || 'Cobrança Geral'
                            return (
                              <tr key={c.id} className="hover:bg-[#151821] transition-colors">
                                <td className="py-2 px-3">
                                  <span className="font-semibold text-slate-200">
                                    {c.descricao}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-slate-400 text-[11px]">
                                  {origemSubdivisao}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="font-mono text-[11px] text-slate-400">
                                    {c.identificador_titulo || '-'}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-center text-slate-400 font-mono">
                                  {c.data_vencimento ? formatarData(c.data_vencimento) : '-'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold text-slate-200 font-mono tabular-nums">
                                  {formatarMoeda(c.valor)}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* 2. Parcelas RENEG Geradas */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-100 text-xs uppercase tracking-wide flex items-center gap-1.5">
                      <Layers className="h-3.5 w-3.5 text-[#D4AF37]" />
                      Parcelas Geradas (Títulos com Identificador RENEG)
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Emitir boletos correspondentes fora do sistema via internet banking.
                    </span>
                  </div>

                  <div className="border border-[#222736] rounded-xl overflow-hidden bg-[#0B0C11] shadow-2xs">
                    <table className="w-full text-xs">
                      <thead className="bg-[#11131B] border-b border-[#222736] text-slate-400 font-semibold">
                        <tr>
                          <th className="py-2.5 px-3 text-center w-14">#</th>
                          <th className="py-2.5 px-3 text-left">Identificador RENEG</th>
                          <th className="py-2.5 px-3 text-center w-28">Vencimento</th>
                          <th className="py-2.5 px-3 text-right w-28">Valor</th>
                          <th className="py-2.5 px-3 text-center w-28">Status</th>
                          <th className="py-2.5 px-3 text-right w-44">Ações</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#222736]">
                        {(acordo.parcelas_geradas || []).map((p) => {
                          const stCalculado = calcularStatusParcela(p.status, p.data_vencimento)
                          const isPaga = stCalculado === 'paga'
                          const isCancelada = stCalculado === 'cancelada'

                          return (
                            <tr
                              key={p.numero}
                              className={`hover:bg-[#151821] transition-colors ${
                                stCalculado === 'atrasada' ? 'bg-rose-500/10' : ''
                              }`}
                            >
                              <td className="py-2.5 px-3 text-center font-bold text-slate-400">
                                {p.numero}/{acordo.numero_parcelas}
                              </td>
                              <td className="py-2.5 px-3">
                                <span className="font-mono text-xs font-bold text-[#D4AF37] bg-[#D4AF37]/10 px-2 py-0.5 rounded border border-[#D4AF37]/20">
                                  {p.identificador_titulo}
                                </span>
                                {p.data_pagamento && (
                                  <span className="text-[10px] text-emerald-400 block mt-0.5">
                                    Pago em {formatarData(p.data_pagamento)}
                                    {p.forma_pagamento ? ` (${p.forma_pagamento})` : ''}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-3 text-center text-slate-300 font-mono">
                                {formatarData(p.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-extrabold text-[#D4AF37] font-mono tabular-nums">
                                {formatarMoeda(p.valor)}
                              </td>
                              <td className="py-2.5 px-3 text-center">
                                {badgeStatusParcela(p.status, p.data_vencimento)}
                              </td>
                              <td className="py-2.5 px-3 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  {!isPaga && !isCancelada && (
                                    <>
                                      <Button
                                        size="sm"
                                        onClick={() => {
                                          setParcelaParaBaixar(p)
                                          setDataPagamento(new Date().toISOString().slice(0, 10))
                                        }}
                                        className="h-7 px-2 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold shrink-0"
                                      >
                                        <CheckCircle2 className="h-3 w-3 mr-1" />
                                        Baixar
                                      </Button>
                                      <Button
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => {
                                          setParcelaParaCancelar(p)
                                          setMotivoCancelamento('')
                                        }}
                                        className="h-7 px-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 text-[11px] shrink-0"
                                        title="Cancelar parcela"
                                      >
                                        <XCircle className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                  {isPaga && (
                                    <span className="text-[11px] text-emerald-400 font-medium">
                                      Quitada
                                    </span>
                                  )}
                                  {isCancelada && (
                                    <span className="text-[11px] text-slate-500 italic">
                                      Cancelada
                                    </span>
                                  )}
                                </div>
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Observações */}
                {acordo.observacao && (
                  <div className="p-3 bg-[#0B0C11] border border-[#222736] rounded-xl">
                    <span className="text-[10px] font-semibold text-slate-400 uppercase block mb-1">
                      Observações registradas
                    </span>
                    <p className="text-slate-200 text-xs whitespace-pre-wrap">
                      {acordo.observacao}
                    </p>
                  </div>
                )}
              </div>

              {/* Rodapé */}
              <div className="p-3 sm:p-4 border-t border-[#222736] bg-[#11131B] flex items-center justify-between gap-2">
                <Button
                  type="button"
                  onClick={handleBaixarPdf}
                  disabled={gerandoPdf}
                  className="bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold text-xs h-9 shadow-xs"
                >
                  {gerandoPdf ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                      Gerando PDF...
                    </>
                  ) : (
                    <>
                      <FileDown className="h-4 w-4 mr-1.5" />
                      Gerar Acordo em PDF
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onOpenChange(false)}
                  className="text-xs h-9 bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
                >
                  Fechar
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* MODAL DE BAIXA / RECEBIMENTO DE PARCELA */}
      <Dialog
        open={Boolean(parcelaParaBaixar)}
        onOpenChange={(v) => !v && setParcelaParaBaixar(null)}
      >
        <DialogContent className="sm:max-w-md bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
          <DialogHeader>
            <DialogTitle className="text-base font-bold text-slate-100">
              Registrar Recebimento de Parcela
            </DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Título:{' '}
              <strong className="text-slate-200">{parcelaParaBaixar?.identificador_titulo}</strong>{' '}
              &bull; Valor:{' '}
              <strong className="text-emerald-400 font-mono tabular-nums">
                {parcelaParaBaixar ? formatarMoeda(parcelaParaBaixar.valor) : ''}
              </strong>
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleConfirmarRecebimento} className="space-y-3.5 text-xs">
            <div>
              <Label className="text-xs font-semibold text-slate-300">Data do Pagamento *</Label>
              <Input
                type="date"
                required
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                className="mt-1 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100"
              />
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-300">Forma de Pagamento *</Label>
              <Select value={formaPagamento} onValueChange={setFormaPagamento}>
                <SelectTrigger className="mt-1 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  <SelectItem value="boleto" className="text-xs">
                    Boleto Bancário
                  </SelectItem>
                  <SelectItem value="pix" className="text-xs">
                    PIX
                  </SelectItem>
                  <SelectItem value="transferencia" className="text-xs">
                    Transferência TED/DOC
                  </SelectItem>
                  <SelectItem value="dinheiro" className="text-xs">
                    Dinheiro em Espécie
                  </SelectItem>
                  <SelectItem value="cartao" className="text-xs">
                    Cartão de Crédito/Débito
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-300">
                Conta de Destino / Caixa
              </Label>
              <Select value={contaBancariaId} onValueChange={setContaBancariaId}>
                <SelectTrigger className="mt-1 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100">
                  <SelectValue placeholder="Selecione a conta bancária" />
                </SelectTrigger>
                <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                  {contasBancarias.map((cb) => (
                    <SelectItem key={cb.id} value={cb.id} className="text-xs">
                      {cb.nome} ({cb.banco || 'Geral'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-xs font-semibold text-slate-300">Observação da Baixa</Label>
              <Input
                placeholder="Ex.: Comprovante nº 123456 enviado pelo devedor via WhatsApp"
                value={observacaoBaixa}
                onChange={(e) => setObservacaoBaixa(e.target.value)}
                className="mt-1 h-8 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#222736]">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setParcelaParaBaixar(null)}
                className="text-xs h-8 bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={baixando}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs h-8"
              >
                {baixando ? (
                  <Loader2 className="h-3 w-3 animate-spin mr-1" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 mr-1" />
                )}
                Confirmar Recebimento
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* CONFIRMAÇÃO DE CANCELAMENTO DE PARCELA */}
      <AlertDialog
        open={Boolean(parcelaParaCancelar)}
        onOpenChange={(v) => !v && setParcelaParaCancelar(null)}
      >
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-rose-400">
              Cancelar Parcela {parcelaParaCancelar?.numero} (
              {parcelaParaCancelar?.identificador_titulo})?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Tem certeza de que deseja cancelar esta parcela de{' '}
              {parcelaParaCancelar ? formatarMoeda(parcelaParaCancelar.valor) : ''}? A conta a
              receber correspondente não será mais cobrada. Esta ação é irreversível.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-2">
            <Label className="text-xs font-semibold text-slate-300">Motivo do cancelamento</Label>
            <Input
              placeholder="Ex.: Desconto concedido, renegociação parcial, etc."
              value={motivoCancelamento}
              onChange={(e) => setMotivoCancelamento(e.target.value)}
              className="text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-8 bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]">
              Voltar
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarCancelamentoParcela}
              disabled={cancelando}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 font-semibold"
            >
              {cancelando ? 'Cancelando...' : 'Confirmar Cancelamento'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* CONFIRMAÇÃO DE CANCELAMENTO DE ACORDO INTEGRAL */}
      <AlertDialog open={confirmarCancelamentoAcordo} onOpenChange={setConfirmarCancelamentoAcordo}>
        <AlertDialogContent className="bg-[#151821] border-[#222736] text-slate-100">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-base font-bold text-rose-400">
              Cancelar Acordo Integral {acordo?.codigo}?
            </AlertDialogTitle>
            <AlertDialogDescription className="text-xs text-slate-400">
              Todas as parcelas não pagas serão marcadas como canceladas e o status do acordo
              passará para <strong>Cancelado</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>

          <div className="space-y-1.5 py-2">
            <Label className="text-xs font-semibold text-slate-300">
              Motivo do cancelamento geral
            </Label>
            <Textarea
              placeholder="Descreva a justificativa para auditoria..."
              value={motivoCancAcordo}
              onChange={(e) => setMotivoCancAcordo(e.target.value)}
              rows={2}
              className="text-xs bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 resize-none"
            />
          </div>

          <AlertDialogFooter>
            <AlertDialogCancel className="text-xs h-8">Voltar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmarCancelamentoAcordo}
              disabled={cancelandoAcordo}
              className="bg-rose-600 hover:bg-rose-700 text-white text-xs h-8 font-semibold"
            >
              {cancelandoAcordo ? 'Cancelando...' : 'Confirmar Cancelamento Geral'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
