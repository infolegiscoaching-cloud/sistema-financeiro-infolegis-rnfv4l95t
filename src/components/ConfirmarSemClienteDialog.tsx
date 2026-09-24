import React, { useEffect } from 'react'
import { AlertCircle, ArrowLeft, Check } from 'lucide-react'
import { forcarDesbloqueioPointerEvents } from '@/lib/pointerEventsUnlock'

export interface ConfirmarSemClienteDialogProps {
  open: boolean
  onOpenChange?: (open: boolean) => void
  onConfirm: () => void
  onCancel: () => void
  descricaoConta?: string
  campoClienteIdParaFoco?: string
}

const focarCampoClienteOuModalPai = (campoId?: string) => {
  if (typeof document === 'undefined') return
  if (campoId) {
    const campoEspecifico = document.getElementById(campoId)
    if (campoEspecifico) {
      campoEspecifico.focus()
      return
    }
  }
  const parentDialog = document.querySelector<HTMLElement>('[role="dialog"][data-state="open"]')
  if (parentDialog) {
    const elementoCliente = parentDialog.querySelector<HTMLElement>('#cliente, [id*="cliente"]')
    if (elementoCliente) {
      elementoCliente.focus()
      return
    }
    const focusable = parentDialog.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])',
    )
    if (focusable) {
      focusable.focus()
      return
    }
    parentDialog.focus()
  }
}

export const ConfirmarSemClienteDialog: React.FC<ConfirmarSemClienteDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  descricaoConta,
  campoClienteIdParaFoco = 'cliente',
}) => {
  useEffect(() => {
    if (!open) {
      if (typeof document !== 'undefined') {
        document.body.style.pointerEvents = ''
      }
      forcarDesbloqueioPointerEvents()
    }
  }, [open])

  // Fecha no ESC com cancelamento (voltar para o formulário)
  useEffect(() => {
    if (!open) return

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
  }, [open, onCancel, onOpenChange])

  if (!open) return null

  const handleCancel = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    onCancel()
    onOpenChange?.(false)
    if (typeof document !== 'undefined') {
      document.body.style.pointerEvents = ''
    }
    forcarDesbloqueioPointerEvents()
    setTimeout(() => {
      focarCampoClienteOuModalPai(campoClienteIdParaFoco)
    }, 60)
  }

  const handleConfirm = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault()
      e.stopPropagation()
    }
    onConfirm()
    onOpenChange?.(false)
    if (typeof document !== 'undefined') {
      document.body.style.pointerEvents = ''
    }
    forcarDesbloqueioPointerEvents()
  }

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirmar-sem-cliente-titulo"
      aria-describedby="confirmar-sem-cliente-descricao"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        // Clicar no backdrop trata como "Voltar e selecionar um cliente"
        e.preventDefault()
        e.stopPropagation()
        handleCancel()
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-amber-200 bg-white p-6 shadow-2xl space-y-4 animate-in fade-in zoom-in-95 duration-150"
        onClick={(e) => {
          e.stopPropagation()
        }}
      >
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <AlertCircle className="h-5 w-5" />
          </div>
          <div className="space-y-1 text-left">
            <h2
              id="confirmar-sem-cliente-titulo"
              className="text-base font-bold text-slate-800 leading-snug"
            >
              Salvar conta sem cliente vinculado?
            </h2>
            <p
              id="confirmar-sem-cliente-descricao"
              className="text-xs sm:text-sm text-slate-600 leading-relaxed"
            >
              Você não selecionou nenhum cliente ou empresa vinculada para esta conta{' '}
              {descricaoConta ? (
                <span className="font-semibold text-slate-800">("{descricaoConta}")</span>
              ) : null}
              .
            </p>
          </div>
        </div>

        <div className="rounded-lg bg-amber-50/70 border border-amber-200/70 p-3 text-xs text-amber-900 leading-relaxed">
          Contas avulsas (como contas de TI ou receitas internas) podem ser salvas sem cliente. Caso
          esta receita seja de um cliente específico, recomendamos voltar e vinculá-lo para manter o
          histórico e cobranças organizados.
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:ring-offset-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Voltar e selecionar um cliente
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F4C81] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#0C3D68] focus:outline-none focus:ring-2 focus:ring-[#0F4C81] focus:ring-offset-2"
          >
            <Check className="h-3.5 w-3.5" />
            Continuar e salvar
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmarSemClienteDialog
