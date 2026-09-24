import React, { useEffect } from 'react'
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
  // Sempre que open virar false (fecha por qualquer caminho), força o desbloqueio
  useEffect(() => {
    if (!open) {
      forcarDesbloqueioPointerEvents()
    }
  }, [open])

  const handleCancel = (e?: React.MouseEvent) => {
    onCancel()
    forcarDesbloqueioPointerEvents()
    setTimeout(() => {
      focarModalPai()
    }, 60)
  }

  const handleConfirm = () => {
    onConfirm()
    forcarDesbloqueioPointerEvents()
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        className="pointer-events-auto z-[9999] max-w-md bg-white border border-[#E5E9F0]"
        onCloseAutoFocus={(e) => {
          e.preventDefault()
          forcarDesbloqueioPointerEvents()
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="text-base font-bold text-slate-800">
            {titulo}
          </AlertDialogTitle>
          <AlertDialogDescription className="text-xs sm:text-sm text-slate-600">
            {descricao}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2 sm:gap-2">
          <AlertDialogCancel
            onClick={handleCancel}
            className="text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {textoCancelar}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            className="bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
          >
            {textoConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export default ConfirmarDescarteDialog
