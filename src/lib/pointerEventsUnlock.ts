/**
 * Utilitário para forçar desbloqueio de pointer-events no body.
 * Previne que o Radix AlertDialog/Dialog deixe o body bloqueado ('pointer-events: none')
 * após desmontar ou restaurar valores durante diálogos aninhados.
 */
export function forcarDesbloqueioPointerEvents(): void {
  if (typeof document === 'undefined') return

  const limpar = () => {
    if (document.body && document.body.style.pointerEvents === 'none') {
      document.body.style.pointerEvents = ''
    }
  }

  // Execução imediata
  limpar()

  // Execução via requestAnimationFrame
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    window.requestAnimationFrame(limpar)
  }

  // Retentativas em cascata para vencer o unmount assíncrono do Radix
  setTimeout(limpar, 50)
  setTimeout(limpar, 150)
}
