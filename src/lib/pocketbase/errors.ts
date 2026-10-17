import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data
  if (!data || typeof data !== 'object') return {}
  const errors: FieldErrors = {}
  for (const [field, detail] of Object.entries(data)) {
    if (
      detail &&
      typeof detail === 'object' &&
      'message' in detail &&
      typeof (detail as { message: unknown }).message === 'string'
    ) {
      errors[field] = (detail as { message: string }).message
    }
  }
  return errors
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}

/**
 * Formata mensagens de erro de forma amigável em português para exibição em toasts e avisos.
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  if (!error) return 'Ocorreu um erro inesperado.'
  if (typeof error === 'string') return error
  const err = error as {
    message?: string
    response?: {
      message?: string
      data?: Record<string, { message?: string } | string>
    }
  }

  if (err.response?.data && typeof err.response.data === 'object') {
    const details = Object.entries(err.response.data)
      .map(([field, val]) => {
        const msg =
          typeof val === 'object' && val !== null && 'message' in val
            ? (val as { message: string }).message
            : String(val)
        return `${field}: ${msg}`
      })
      .filter(Boolean)
      .join('; ')
    if (details) {
      return `Não foi possível ${acao || 'executar a ação'}: ${details}`
    }
  }

  if (err.response?.message) {
    return `Erro ao ${acao || 'processar'}: ${err.response.message}`
  }

  if (err.message) {
    return err.message
  }

  return `Falha ao ${acao || 'executar a operação'}. Verifique as informações e tente novamente.`
}
