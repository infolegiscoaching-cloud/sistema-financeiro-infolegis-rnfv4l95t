import { useState, useCallback } from 'react'

export interface UseUnsavedChangesOptions {
  /** Callback executado quando o descarte for confirmado (ex.: fechar modal, resetar form) */
  onConfirmDiscard?: () => void
}

export function useUnsavedChanges(initialDirty = false, options?: UseUnsavedChangesOptions) {
  const [isDirty, setIsDirty] = useState<boolean>(initialDirty)
  const [avisoAberto, setAvisoAberto] = useState<boolean>(false)

  const tentarFecharModal = useCallback(
    (fecharImediato?: () => void) => {
      if (isDirty) {
        setAvisoAberto(true)
      } else {
        if (fecharImediato) {
          fecharImediato()
        } else if (options?.onConfirmDiscard) {
          options.onConfirmDiscard()
        }
      }
    },
    [isDirty, options],
  )

  const confirmarDescarte = useCallback(
    (callbackExtra?: () => void) => {
      setAvisoAberto(false)
      setIsDirty(false)
      if (callbackExtra) {
        callbackExtra()
      } else if (options?.onConfirmDiscard) {
        options.onConfirmDiscard()
      }
    },
    [options],
  )

  const cancelarDescarte = useCallback(() => {
    setAvisoAberto(false)
    if (typeof window !== 'undefined') {
      setTimeout(() => {
        if (typeof document !== 'undefined' && document.body.style.pointerEvents === 'none') {
          document.body.style.pointerEvents = ''
        }
      }, 0)
    }
  }, [])

  const resetDirty = useCallback(() => {
    setIsDirty(false)
    setAvisoAberto(false)
  }, [])

  const setDirty = useCallback((dirty = true) => {
    setIsDirty(dirty)
  }, [])

  return {
    isDirty,
    setIsDirty,
    setDirty,
    resetDirty,
    avisoAberto,
    setAvisoAberto,
    tentarFecharModal,
    confirmarDescarte,
    cancelarDescarte,
  }
}
