import { useState, useEffect } from 'react'
import {
  History,
  Plus,
  Send,
  MessageSquare,
  Share2,
  Mail,
  PhoneCall,
  Calendar,
  Clock,
  Trash2,
  FileDown,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Handshake,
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
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import {
  formatarMoeda,
  formatarData,
  formatarDataHora,
  type Devedor,
  type CobrancaHistoricoItem,
  type CanalCobranca,
  type TomCobranca,
  type ResultadoCobranca,
} from '@/types/financeiro'
import {
  cobrancasHistoricoService,
  type CobrancaHistoricoInput,
} from '@/services/cobrancasHistorico'
import { baixarPdfNotificacaoExtrajudicial } from '@/lib/pdfNotificacaoExtrajudicial'

export interface FichaDevedorHistoricoModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  devedor: Devedor | null
  onAtualizado?: () => void
  onRenegociar?: (devedor: Devedor) => void
}

export function FichaDevedorHistoricoModal({
  open,
  onOpenChange,
  devedor,
  onAtualizado,
  onRenegociar,
}: FichaDevedorHistoricoModalProps) {
  const { toast } = useToast()
  const { emitente } = useConfiguracoes()

  const [historico, setHistorico] = useState<CobrancaHistoricoItem[]>([])
  const [loading, setLoading] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [gerandoPdf, setGerandoPdf] = useState(false)

  // Formulário de novo registro manual
  const [formAberto, setFormAberto] = useState(false)
  const [canal, setCanal] = useState<CanalCobranca>('WhatsApp')
  const [tom, setTom] = useState<TomCobranca>('Formal e Direto')
  const [teorMensagem, setTeorMensagem] = useState('')
  const [respostaDevedor, setRespostaDevedor] = useState('')
  const [resultado, setResultado] = useState<ResultadoCobranca>('prometeu_pagar')
  const [proximosPassos, setProximosPassos] = useState('')
  const [dataProximoContato, setDataProximoContato] = useState('')

  const carregarHistorico = async () => {
    if (!devedor?.id) return
    setLoading(true)
    try {
      const lista = await cobrancasHistoricoService.listarPorDevedor(devedor.id)
      setHistorico(lista)
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open && devedor?.id) {
      carregarHistorico()
      setFormAberto(false)
    }
  }, [open, devedor?.id])

  const handleSalvarManual = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!devedor) return

    setSalvando(true)
    try {
      const payload: CobrancaHistoricoInput = {
        devedor: devedor.id,
        nome_contato: devedor.nome,
        canal,
        data_hora: new Date().toISOString(),
        tom,
        teor_mensagem: teorMensagem.trim() || undefined,
        resposta_devedor: respostaDevedor.trim() || undefined,
        resultado,
        proximos_passos: proximosPassos.trim() || undefined,
        data_proximo_contato: dataProximoContato
          ? `${dataProximoContato} 12:00:00.000Z`
          : undefined,
        valor_cobrado: Number(devedor.valor_em_aberto),
        sucesso: resultado === 'prometeu_pagar' || resultado === 'pagou',
      }

      await cobrancasHistoricoService.criar(payload)
      toast({
        title: 'Contato adicionado!',
        description: 'O histórico de cobrança foi salvo na ficha do devedor.',
      })

      setTeorMensagem('')
      setRespostaDevedor('')
      setProximosPassos('')
      setDataProximoContato('')
      setFormAberto(false)
      await carregarHistorico()
      if (onAtualizado) onAtualizado()
    } catch (err: unknown) {
      const error = err as { message?: string }
      toast({
        title: 'Erro ao salvar histórico',
        description: error?.message || 'Falha ao salvar no banco.',
        variant: 'destructive',
      })
    } finally {
      setSalvando(false)
    }
  }

  const handleExcluir = async (id: string) => {
    try {
      await cobrancasHistoricoService.excluir(id)
      toast({ title: 'Item removido do histórico' })
      await carregarHistorico()
      if (onAtualizado) onAtualizado()
    } catch (e) {
      toast({
        title: 'Erro ao remover',
        variant: 'destructive',
      })
    }
  }

  const handleBaixarPdf = async () => {
    if (!devedor) return
    setGerandoPdf(true)
    try {
      await baixarPdfNotificacaoExtrajudicial({
        devedor,
        emitente,
      })
      toast({
        title: 'PDF gerado com sucesso!',
        description: 'Notificação extrajudicial salva na sua pasta de downloads.',
      })
    } catch (e) {
      toast({
        title: 'Erro ao gerar PDF',
        variant: 'destructive',
      })
    } finally {
      setGerandoPdf(false)
    }
  }

  if (!devedor) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl max-h-[90vh] flex flex-col bg-[#151821] border-[#222736] text-slate-100 p-0 overflow-hidden shadow-2xl">
        {/* Cabeçalho */}
        <div className="p-4 sm:p-5 border-b border-[#222736] bg-[#11131B]">
          <DialogHeader className="space-y-1 text-left">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-500/10 text-sky-400 border border-sky-500/20">
                <History className="h-3.5 w-3.5 text-[#D4AF37]" />
                Ficha do Devedor &bull; Linha do Tempo
              </span>

              <Button
                variant="outline"
                size="sm"
                disabled={gerandoPdf}
                onClick={handleBaixarPdf}
                className="h-7 text-xs border-rose-500/30 text-rose-400 hover:bg-rose-500/10 bg-[#0B0C11]"
              >
                {gerandoPdf ? (
                  <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                ) : (
                  <FileDown className="h-3 w-3 mr-1" />
                )}
                Notificação Extrajudicial (PDF)
              </Button>
            </div>

            <DialogTitle className="text-xl font-bold text-slate-100">{devedor.nome}</DialogTitle>
            <DialogDescription className="text-xs text-slate-400">
              Histórico completo de cobranças, canal utilizado, data/hora, tom da mensagem e o que o
              devedor respondeu.
            </DialogDescription>
          </DialogHeader>
        </div>

        {/* Resumo rápido do saldo */}
        <div className="px-5 py-2.5 bg-[#0B0C11] border-b border-[#222736] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-slate-400">Tipo:</span>{' '}
            <strong className="text-slate-200">{devedor.tipo}</strong> &bull;{' '}
            <span className="text-slate-400">Setor:</span>{' '}
            <strong className="text-slate-200">{devedor.setor}</strong> &bull;{' '}
            <span className="text-slate-400">Vencimento:</span>{' '}
            <strong className="text-slate-200">
              {devedor.data_vencimento ? formatarData(devedor.data_vencimento) : '-'}
            </strong>
          </div>
          <div>
            <span className="text-slate-400">Em aberto:</span>{' '}
            <span className="font-extrabold text-rose-400 font-mono tabular-nums">
              {formatarMoeda(devedor.valor_em_aberto)}
            </span>
          </div>
        </div>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Botão Novo Registro */}
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-[#D4AF37]" />
              Linha do Tempo Cronológica ({historico.length} registros)
            </h4>

            <Button
              type="button"
              size="sm"
              onClick={() => setFormAberto(!formAberto)}
              className="h-7 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold"
            >
              <Plus className="h-3.5 w-3.5 mr-1" />
              {formAberto ? 'Fechar Formulário' : 'Novo Contato'}
            </Button>
          </div>

          {/* Formulário expansível de novo contato */}
          {formAberto && (
            <form
              onSubmit={handleSalvarManual}
              className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] space-y-3 animate-fade-in"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-slate-300">Canal Usado</Label>
                  <Select value={canal} onValueChange={(v) => setCanal(v as CanalCobranca)}>
                    <SelectTrigger className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="WhatsApp" className="text-xs">
                        WhatsApp
                      </SelectItem>
                      <SelectItem value="E-mail" className="text-xs">
                        E-mail
                      </SelectItem>
                      <SelectItem value="Ligação" className="text-xs">
                        Ligação
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">Tom da Mensagem</Label>
                  <Select value={tom} onValueChange={(v) => setTom(v as TomCobranca)}>
                    <SelectTrigger className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="Leve e Amigável" className="text-xs">
                        Leve e Amigável
                      </SelectItem>
                      <SelectItem value="Formal e Direto" className="text-xs">
                        Formal e Direto
                      </SelectItem>
                      <SelectItem value="Firme" className="text-xs">
                        Firme
                      </SelectItem>
                      <SelectItem value="Notificação Extrajudicial" className="text-xs">
                        Notificação Extrajudicial
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">Resultado</Label>
                  <Select
                    value={resultado}
                    onValueChange={(v) => setResultado(v as ResultadoCobranca)}
                  >
                    <SelectTrigger className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-[#151821] border-[#222736] text-slate-100">
                      <SelectItem value="prometeu_pagar" className="text-xs">
                        Prometeu pagar
                      </SelectItem>
                      <SelectItem value="pediu_prazo" className="text-xs">
                        Pediu prazo
                      </SelectItem>
                      <SelectItem value="em_negociacao" className="text-xs">
                        Em negociação
                      </SelectItem>
                      <SelectItem value="sem_resposta" className="text-xs">
                        Sem resposta
                      </SelectItem>
                      <SelectItem value="negou" className="text-xs">
                        Negou / Contestou
                      </SelectItem>
                      <SelectItem value="pagou" className="text-xs">
                        Já pagou
                      </SelectItem>
                      <SelectItem value="contato_agendado" className="text-xs">
                        Contato agendado
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">
                  Teor da mensagem enviada / Assunto do contato
                </Label>
                <Input
                  placeholder="Ex: Mensagem formal solicitando comprovante via WhatsApp..."
                  value={teorMensagem}
                  onChange={(e) => setTeorMensagem(e.target.value)}
                  className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                />
              </div>

              <div>
                <Label className="text-xs font-semibold text-slate-300">
                  O que o devedor respondeu sobre a dívida? *
                </Label>
                <Textarea
                  required
                  placeholder="Registre com clareza o retorno dado pelo devedor (motivo do atraso, promessa de data, pedido de desconto, etc.)..."
                  value={respostaDevedor}
                  onChange={(e) => setRespostaDevedor(e.target.value)}
                  rows={2}
                  className="mt-1 text-xs resize-none bg-[#151821] border-[#222736] text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    Próximos passos sugeridos
                  </Label>
                  <Input
                    placeholder="Ex: Recontatar na data acordada..."
                    value={proximosPassos}
                    onChange={(e) => setProximosPassos(e.target.value)}
                    className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                  />
                </div>

                <div>
                  <Label className="text-xs font-semibold text-slate-300">
                    Data do próximo contato
                  </Label>
                  <Input
                    type="date"
                    value={dataProximoContato}
                    onChange={(e) => setDataProximoContato(e.target.value)}
                    className="mt-1 h-8 text-xs bg-[#151821] border-[#222736] text-slate-100"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setFormAberto(false)}
                  className="h-8 text-xs bg-[#151821] border-[#222736] text-slate-300 hover:bg-[#222736]"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={salvando || !respostaDevedor.trim()}
                  className="h-8 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold"
                >
                  {salvando ? (
                    <>
                      <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    'Salvar Registro'
                  )}
                </Button>
              </div>
            </form>
          )}

          {/* Lista cronológica de contatos */}
          {loading ? (
            <div className="py-12 text-center text-slate-400">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2 text-[#D4AF37]" />
              Carregando linha do tempo...
            </div>
          ) : historico.length === 0 ? (
            <div className="py-12 text-center text-slate-400 border border-dashed border-[#222736] rounded-xl bg-[#0B0C11]">
              Nenhum contato registrado ainda para este devedor.
              <br />
              <span className="text-[11px] text-slate-500">
                Clique em "Novo Contato" acima para registrar a primeira interação.
              </span>
            </div>
          ) : (
            <div className="space-y-3 relative before:absolute before:inset-0 before:left-3.5 before:w-0.5 before:bg-[#222736] before:z-0">
              {historico.map((item) => (
                <div key={item.id} className="relative z-10 pl-8 pb-1 group">
                  <div className="absolute left-1.5 top-2 h-4 w-4 rounded-full bg-[#151821] border-2 border-[#D4AF37] flex items-center justify-center">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37]" />
                  </div>

                  <div className="p-3.5 rounded-xl border border-[#222736] bg-[#0B0C11] shadow-2xs space-y-2 hover:border-[#D4AF37]/40 transition-colors">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222736] pb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-200 text-xs flex items-center gap-1.5">
                          {item.canal === 'WhatsApp' ? (
                            <Share2 className="h-3.5 w-3.5 text-emerald-400" />
                          ) : item.canal === 'E-mail' ? (
                            <Mail className="h-3.5 w-3.5 text-sky-400" />
                          ) : (
                            <PhoneCall className="h-3.5 w-3.5 text-amber-400" />
                          )}
                          {item.canal}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 font-medium bg-[#151821] border-[#222736] text-slate-300"
                        >
                          {item.tom}
                        </Badge>
                        {item.resultado && (
                          <Badge
                            className={`text-[10px] px-1.5 py-0 font-bold ${
                              item.resultado === 'pagou' || item.resultado === 'prometeu_pagar'
                                ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                : item.resultado === 'negou'
                                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                                  : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            {item.resultado.replace('_', ' ')}
                          </Badge>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-400 font-mono">
                          {formatarDataHora(item.data_hora)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleExcluir(item.id)}
                          className="text-slate-500 hover:text-rose-400 transition-colors"
                          title="Excluir este registro"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    {item.teor_mensagem && (
                      <p className="text-[11px] text-slate-400 line-clamp-2 italic">
                        "{item.teor_mensagem}"
                      </p>
                    )}

                    {item.resposta_devedor && (
                      <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-slate-200">
                        <strong className="text-amber-300 block text-[11px] uppercase tracking-wide">
                          Resposta do Devedor:
                        </strong>
                        <p className="mt-0.5 leading-relaxed">{item.resposta_devedor}</p>
                      </div>
                    )}

                    {item.proximos_passos && (
                      <div className="text-[11px] text-slate-400 flex items-center justify-between">
                        <span>
                          <strong className="text-slate-300">Próximo passo:</strong>{' '}
                          {item.proximos_passos}
                        </span>
                        {item.data_proximo_contato && (
                          <span className="text-slate-500">
                            Previsão: {formatarData(item.data_proximo_contato)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Rodapé */}
        <div className="p-3 sm:p-4 border-t border-[#222736] bg-[#11131B] flex flex-col sm:flex-row items-center justify-between gap-2">
          <div>
            {devedor && devedor.valor_em_aberto > 0 && onRenegociar && (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  onOpenChange(false)
                  onRenegociar(devedor)
                }}
                className="bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 text-xs font-bold"
              >
                <Handshake className="h-4 w-4 mr-1.5" />
                Renegociar Dívida (RENEG)
              </Button>
            )}
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            className="text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#151821]"
          >
            Fechar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
