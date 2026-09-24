import React, { useEffect } from 'react'
import { AlertCircle, Trash2, ArrowLeft, Loader2 } from 'lucide-react'
import { forcarDesbloqueioPointerEvents } from '@/lib/pointerEventsUnlock'
import { formatarMoeda } from '@/types/financeiro'

export interface ConfirmarExclusaoLoteDialogProps {
  open: boolean
  onOpenChange?: (open: boolean) => void
  onConfirm: () => void
  onCancel: () => void
  quantidadeContas: number
  valorTotal: number
  carregando?: boolean
  tipo?: 'receber' | 'pagar'
}

export const ConfirmarExclusaoLoteDialog: React.FC<ConfirmarExclusaoLoteDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  quantidadeContas,
  valorTotal,
  carregando = false,
  tipo = 'receber',
}) => {
  useEffect(() => {
    if (!open) {
      if (typeof document !== 'undefined') {
        document.body.style.pointerEvents = ''
      }
      forcarDesbloqueioPointerEvents()
    }
  }, [open])

  useEffect(() => {
    if (!open || carregando) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        handleCancel()
      }
    }

    window.addEventListener('keydown', handleKeyDown, true)
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true)
    }
  }, [open, carregando, onCancel, onOpenChange])

  if (!open) return null

  const handleCancel = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    if (carregando) return
    onCancel()
    onOpenChange?.(false)
    if (typeof document !== 'undefined') {
      document.body.style.pointerEvents = ''
    }
    forcarDesbloqueioPointerEvents()
  }

  const handleConfirm = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    if (carregando) return
    onConfirm()
  }

  const tipoTexto = tipo === 'receber' ? 'a receber' : 'a pagar'
  const pluralContas = quantidadeContas === 1 ? 'conta' : 'contas'

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirmar-exclusao-lote-titulo"
      aria-describedby="confirmar-exclusao-lote-descricao"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 p-4 animate-in fade-in duration-150"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        handleCancel()
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-rose-200 bg-white p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => {
          e.stopPropagation()
        }}
      >
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <Trash2 className="h-5 w-5" />
          </div>
          <div className="space-y-1 text-left flex-1">
            <h2
              id="confirmar-exclusao-lote-titulo"
              className="text-base font-bold text-slate-800 leading-snug"
            >
              Excluir {quantidadeContas} {pluralContas} {tipoTexto} em lote?
            </h2>
            <p
              id="confirmar-exclusao-lote-descricao"
              className="text-xs sm:text-sm text-slate-600 leading-relaxed"
            >
              Você está excluindo{' '}
              <strong className="text-slate-800 font-semibold">
                {quantidadeContas} {pluralContas}
              </strong>
              . Valor total:{' '}
              <strong className="text-rose-600 font-semibold">{formatarMoeda(valorTotal)}</strong>.
              Esta ação não pode ser desfeita.
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-rose-50/80 border border-rose-200/80 p-3 text-xs text-rose-900 leading-relaxed flex items-start gap-2">
          <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
          <span>
            Atenção: Os lançamentos serão removidos permanentemente do banco de dados e os
            relatórios e saldos serão recalculados.
          </span>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={carregando}
            onClick={handleCancel}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:ring-offset-2 disabled:opacity-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Cancelar
          </button>
          <button
            type="button"
            disabled={carregando}
            onClick={handleConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2 disabled:opacity-50"
          >
            {carregando ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Excluindo...
              </>
            ) : (
              <>
                <Trash2 className="h-3.5 w-3.5" />
                Confirmar exclusão
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmarExclusaoLoteDialog
