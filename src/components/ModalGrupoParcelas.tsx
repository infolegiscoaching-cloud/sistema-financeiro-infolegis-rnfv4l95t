import { useEffect, useState } from 'react'
import { Loader2, X } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { StatusContaBadge } from '@/components/StatusContaBadge'
import { formatarMoeda, formatarData, type ContaPagar } from '@/types/financeiro'
import { ROTULO_RECORRENCIA } from '@/utils/geradorLancamentosPagar'

interface ModalGrupoParcelasProps {
  aberto: ContaPagar | null
  onOpenChange: (aberto: ContaPagar | null) => void
  onExcluirGrupo?: (conta: ContaPagar) => void
}

/**
 * Mostra todas as parcelas/ocorrências irmãs de um mesmo grupo
 * (parcelamento_id), com status, vencimento, valor e número de documento.
 */
export function ModalGrupoParcelas({
  aberto,
  onOpenChange,
  onExcluirGrupo,
}: ModalGrupoParcelasProps) {
  const [irmas, setIrmans] = useState<ContaPagar[]>([])
  const [carregando, setCarregando] = useState(false)

  const grupoId = aberto?.parcelamento_id || ''
  const emGrupo = Boolean(grupoId) && (aberto?.parcela_total ?? 0) > 1

  useEffect(() => {
    let cancelado = false
    async function carregar() {
      if (!aberto || !grupoId || !emGrupo) {
        setIrmans(aberto ? [aberto] : [])
        return
      }
      setCarregando(true)
      try {
        const { contasPagarService } = await import('@/services/financeiro')
        const lista = await contasPagarService.listarPorGrupo(grupoId)
        if (!cancelado) setIrmans(lista.length > 0 ? lista : [aberto])
      } catch (_) {
        if (!cancelado) setIrmans([aberto])
      } finally {
        if (!cancelado) setCarregando(false)
      }
    }
    carregar()
    return () => {
      cancelado = true
    }
  }, [aberto, grupoId, emGrupo])

  const totalGrupo = (irmas.length > 0 ? irmas : []).reduce(
    (acc, c) => acc + Number(c.valor || 0),
    0,
  )
  const recorrencia = aberto?.recorrencia_periodicidade
    ? ROTULO_RECORRENCIA.get(aberto.recorrencia_periodicidade as never)
    : null

  return (
    <Dialog open={!!aberto} onOpenChange={(o) => !o && onOpenChange(null)}>
      <DialogContent className="sm:max-w-[560px] bg-[#151821] border-[#222736] text-slate-100 shadow-2xl">
        <DialogHeader>
          <DialogTitle className="text-base font-bold text-slate-100 flex items-center gap-2">
            <span className="text-amber-400">Grupo de lançamentos</span>
          </DialogTitle>
        </DialogHeader>

        {!aberto ? null : (
          <div className="space-y-3">
            <div className="text-xs text-slate-400">
              {aberto.descricao}
              {recorrencia ? ` · recorrente ${String(recorrencia).toLowerCase()}` : ''}
              {` — ${aberto.parcela_numero ?? 1} de ${aberto.parcela_total ?? 1}`}
            </div>

            {carregando ? (
              <div className="flex items-center justify-center py-8 text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin mr-2" />
                Carregando parcelas do grupo...
              </div>
            ) : (
              <div className="max-h-[320px] overflow-y-auto rounded-lg border border-[#222736] divide-y divide-[#222736]">
                {irmas.map((irma) => (
                  <div
                    key={irma.id}
                    className={`flex items-center justify-between gap-2 px-3 py-2.5 text-xs ${
                      irma.id === aberto.id ? 'bg-amber-400/10' : 'hover:bg-[#1a1f2e]'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <Badge
                        variant="outline"
                        className="shrink-0 border-amber-400/40 text-amber-300"
                      >
                        {irma.parcela_numero ?? 1}/{irma.parcela_total ?? 1}
                        {(irma.parcela_numero ?? 1) === (aberto.parcela_numero ?? 1)
                          ? ' · atual'
                          : ''}
                      </Badge>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold text-slate-100">
                        {formatarMoeda(irma.valor)}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        venc. {formatarData(irma.data_vencimento)}
                        {irma.numero_documento ? ` · doc ${irma.numero_documento}` : ''}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StatusContaBadge
                        status={irma.status}
                        dataVencimento={irma.data_vencimento}
                        tipo="pagar"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {irmas.length > 1 && (
              <div className="flex items-center justify-between px-3 py-2 text-xs text-slate-300 bg-[#0B0C11] rounded-lg border border-[#222736]">
                <span>
                  {irmas.length} lançamentos · total do grupo{' '}
                  <strong className="text-amber-300">{formatarMoeda(totalGrupo)}</strong>
                </span>
                {onExcluirGrupo && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px] border-rose-500/40 text-rose-400 hover:bg-rose-500/10"
                    onClick={() => onExcluirGrupo(aberto)}
                  >
                    <X className="h-3 w-3 mr-1" />
                    Excluir grupo inteiro
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
