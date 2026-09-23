import React from 'react'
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
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md bg-white border border-[#E5E9F0]">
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
            onClick={onCancel}
            className="text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            {textoCancelar}
          </AlertDialogCancel>
          <AlertDialogAction
            onClick={onConfirm}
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
