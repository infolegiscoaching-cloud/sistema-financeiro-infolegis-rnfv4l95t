import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import {
  CheckCircle2,
  Calendar,
  DollarSign,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  CreditCard,
  Building,
} from 'lucide-react'
import { formatarMoeda, formatarData, type DetalhamentoParceiroCalculado } from '@/types/financeiro'

export interface FechamentoConfirmarModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mesReferencia: string // ex: "2026-09"
  itensDetalhamento: DetalhamentoParceiroCalculado[]
  onConfirmar: (dados: { dataVencimento: string; observacao: string }) => Promise<void>
}

export function FechamentoConfirmarModal({
  open,
  onOpenChange,
  mesReferencia,
  itensDetalhamento,
  onConfirmar,
}: FechamentoConfirmarModalProps) {
  // Data de vencimento padrão: 10 do mês seguinte ao fechamento
  const calcularVencimentoPadrao = () => {
    if (!mesReferencia || !/^\d{4}-\d{2}$/.test(mesReferencia)) {
      return new Date().toISOString().slice(0, 10)
    }
    const [anoStr, mesStr] = mesReferencia.split('-')
    const ano = parseInt(anoStr, 10)
    const mes = parseInt(mesStr, 10)
    const proximoMes = mes === 12 ? 1 : mes + 1
    const proximoAno = mes === 12 ? ano + 1 : ano
    return `${proximoAno}-${String(proximoMes).padStart(2, '0')}-10`
  }

  const [dataVencimento, setDataVencimento] = useState<string>(calcularVencimentoPadrao())
  const [observacao, setObservacao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  const [ano, mes] = mesReferencia.split('-')
  const mesFormatado = `${mes}/${ano}`

  const totalRepasseGeral = itensDetalhamento.reduce((acc, it) => acc + it.valorRepasse, 0)
  const parceirosComRepasse = itensDetalhamento.filter((it) => it.valorRepasse > 0)

  const handleConfirmar = async () => {
    if (!dataVencimento) {
      setErro('Informe a data de vencimento das contas a pagar.')
      return
    }

    setSalvando(true)
    setErro(null)
    try {
      await onConfirmar({
        dataVencimento,
        observacao: observacao.trim(),
      })
      onOpenChange(false)
    } catch (err) {
      console.error('Erro ao confirmar fechamento:', err)
      setErro(
        err instanceof Error ? err.message : 'Erro ao confirmar fechamento e gerar contas a pagar.',
      )
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto bg-[#151821] border-[#222736] text-slate-100">
        <DialogHeader>
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-100">
                Confirmar Fechamento Mensal — {mesFormatado}
              </DialogTitle>
              <DialogDescription className="text-xs text-slate-400">
                Revise os valores de repasse calculados antes de oficializar o fechamento e gerar as
                contas a pagar.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4 pt-2">
          {erro && (
            <div className="p-3 text-xs bg-rose-500/10 text-rose-300 border border-rose-500/30 rounded-lg">
              {erro}
            </div>
          )}

          {/* Card Resumo do Mês */}
          <div className="p-4 rounded-xl bg-[#0B0C11] border border-[#222736] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Mês de Referência
              </span>
              <p className="text-xl font-bold text-slate-100">{mesFormatado}</p>
              <p className="text-xs text-slate-400 mt-0.5">
                {parceirosComRepasse.length} conta(s) a pagar serão geradas
              </p>
            </div>

            <div className="text-left sm:text-right">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Total Geral de Repasses
              </span>
              <p className="text-2xl font-black text-[#D4AF37] font-mono tabular-nums">
                {formatarMoeda(totalRepasseGeral)}
              </p>
            </div>
          </div>

          {/* Revisão por Parceiro */}
          <div className="space-y-2">
            <Label className="text-xs font-bold text-slate-300 uppercase tracking-wider">
              Contas a Pagar a Serem Geradas ({parceirosComRepasse.length})
            </Label>

            <div className="border border-[#222736] rounded-xl overflow-hidden divide-y divide-[#222736]">
              {itensDetalhamento.map((item) => {
                const temRepasse = item.valorRepasse > 0
                return (
                  <div
                    key={item.parceiroId}
                    className={`p-3 flex items-center justify-between gap-3 ${
                      temRepasse ? 'bg-[#151821]' : 'bg-[#0B0C11]/50 opacity-60'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-200 truncate">
                          {item.parceiroNome}
                        </span>
                        <Badge
                          variant="outline"
                          className="text-[10px] px-1.5 py-0 h-4 font-semibold uppercase bg-[#0B0C11] border-[#222736] text-slate-300"
                        >
                          {item.baseCalculo} ({item.percentual}%)
                        </Badge>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        Descrição:{' '}
                        <span className="font-mono text-slate-300">
                          Repasse {item.parceiroNome} — Prestação de Contas {mesFormatado}
                        </span>
                      </p>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-slate-100 block font-mono tabular-nums">
                        {formatarMoeda(item.valorRepasse)}
                      </span>
                      {temRepasse ? (
                        <span className="text-[10px] text-emerald-400 font-semibold flex items-center justify-end gap-0.5">
                          <CheckCircle2 className="h-3 w-3" /> Gerar conta
                        </span>
                      ) : (
                        <span className="text-[10px] text-amber-400 font-medium">
                          {item.lucroNegativo ? 'Sem lucro apurado' : 'R$ 0,00'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* Vencimento e Observações */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-300 flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#D4AF37]" />
                Vencimento das Contas a Pagar <span className="text-rose-400">*</span>
              </Label>
              <Input
                type="date"
                value={dataVencimento}
                onChange={(e) => setDataVencimento(e.target.value)}
                required
                className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-100 focus:border-[#D4AF37]"
              />
              <p className="text-[10px] text-slate-500">
                Padrão: dia 10 do mês seguinte (ajustável conforme necessidade).
              </p>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-bold text-slate-300">Observações do Fechamento</Label>
              <Textarea
                placeholder="Ex.: Fechamento aprovado pela diretoria, repasses combinados..."
                value={observacao}
                onChange={(e) => setObservacao(e.target.value)}
                rows={2}
                className="text-xs resize-none bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus:border-[#D4AF37]"
              />
            </div>
          </div>

          <div className="p-3 rounded-xl bg-[#0B0C11] border border-[#222736] flex items-start gap-2.5 text-xs text-slate-300">
            <CreditCard className="h-4 w-4 shrink-0 text-[#D4AF37] mt-0.5" />
            <p className="leading-relaxed">
              Ao confirmar, cada conta a pagar será integrada ao módulo de Contas a Pagar com status{' '}
              <strong className="text-slate-100">Pendente</strong>, podendo ser quitada normalmente
              pelo financeiro. O fechamento ficará gravado no{' '}
              <strong className="text-slate-100">Histórico</strong> com snapshot dos valores
              apurados.
            </p>
          </div>
        </div>

        <DialogFooter className="pt-3 border-t border-[#222736] flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={salvando}
            className="h-9 text-xs bg-[#0B0C11] border-[#222736] text-slate-300 hover:bg-[#11131B]"
          >
            Cancelar
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleConfirmar}
            disabled={salvando}
            className="h-9 text-xs bg-[#D4AF37] hover:bg-[#c49f2f] text-slate-950 font-bold flex items-center gap-1.5"
          >
            <CheckCircle2 className="h-4 w-4" />
            {salvando ? 'Gerando Contas e Confirmando...' : 'Confirmar Fechamento e Gerar Contas'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
