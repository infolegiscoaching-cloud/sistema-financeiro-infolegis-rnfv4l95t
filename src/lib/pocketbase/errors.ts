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

export function formatarMensagemErroPt(error: unknown, acaoFallback?: string): string {
  if (!error) return 'Ocorreu um erro inesperado.'
  if (typeof error === 'string') return error

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldMsgs = Object.values(fieldErrors)
    if (fieldMsgs.length > 0) {
      return fieldMsgs.join(' ')
    }
    if (error.response?.message) {
      return error.response.message
    }
    if (error.message) {
      return error.message
    }
  }

  if (error instanceof Error) {
    return error.message
  }

  const obj = error as Record<string, unknown>
  if (typeof obj.message === 'string') {
    return obj.message
  }

  return acaoFallback
    ? `Não foi possível ${acaoFallback}. Tente novamente.`
    : 'Ocorreu um erro inesperado.'
}
