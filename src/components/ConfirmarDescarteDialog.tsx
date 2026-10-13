import React, { useEffect } from 'react'
import { forcarDesbloqueioPointerEvents } from '@/lib/pointerEventsUnlock'

export { forcarDesbloqueioPointerEvents }

export interface ConfirmarDescarteDialogProps {
  open: boolean
  onOpenChange?: (open: boolean) => void
  onConfirm: () => void
  onCancel: () => void
  titulo?: string
  descricao?: string
  textoConfirmar?: string
  textoCancelar?: string
}

const focarModalPai = () => {
  if (typeof document === 'undefined') return
  const parentDialog = document.querySelector<HTMLElement>('[role="dialog"][data-state="open"]')
  if (parentDialog) {
    const focusable = parentDialog.querySelector<HTMLElement>(
      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"]):not([disabled])',
    )
    if (focusable) {
      focusable.focus()
      return
    }
    parentDialog.focus()
  }
}

export const ConfirmarDescarteDialog: React.FC<ConfirmarDescarteDialogProps> = ({
  open,
  onOpenChange,
  onConfirm,
  onCancel,
  titulo = 'Descartar alterações?',
  descricao = 'Existem alterações não salvas. Deseja sair sem salvar?',
  textoConfirmar = 'Sair sem salvar',
  textoCancelar = 'Continuar editando',
}) => {
  useEffect(() => {
    if (!open) {
      if (typeof document !== 'undefined') {
        document.body.style.pointerEvents = ''
      }
      forcarDesbloqueioPointerEvents()
    }
  }, [open])

  // Fecha no ESC quando o overlay estiver aberto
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
      focarModalPai()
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
      aria-labelledby="confirmar-descarte-titulo"
      aria-describedby="confirmar-descarte-descricao"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => {
        // Clicar fora no backdrop do descarte trata como cancelar (não fecha o modal pai)
        e.preventDefault()
        e.stopPropagation()
        handleCancel()
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#222736] bg-[#151821] text-slate-100 p-6 shadow-2xl space-y-4"
        onClick={(e) => {
          // Para propagação para não fechar o modal pai nem o overlay
          e.stopPropagation()
        }}
      >
        <div className="space-y-1.5 text-center sm:text-left">
          <h2 id="confirmar-descarte-titulo" className="text-base font-bold text-slate-100">
            {titulo}
          </h2>
          <p id="confirmar-descarte-descricao" className="text-xs sm:text-sm text-slate-400">
            {descricao}
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex items-center justify-center rounded-lg border border-[#222736] bg-[#0B0C11] px-4 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-[#151821] focus:outline-none focus:ring-2 focus:ring-[#D4AF37] focus:ring-offset-2"
          >
            {textoCancelar}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="inline-flex items-center justify-center rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-rose-700 focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2"
          >
            {textoConfirmar}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ConfirmarDescarteDialog
