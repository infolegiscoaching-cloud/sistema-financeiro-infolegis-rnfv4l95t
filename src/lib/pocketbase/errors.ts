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
  const acao = acaoFallback ? ` ao ${acaoFallback}` : ''
  if (!error) return `Ocorreu um erro inesperado${acao}.`

  if (error instanceof ClientResponseError) {
    const status = error.status
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) {
      return msgs.join(' ')
    }
    if (status === 404) {
      return `Registro não encontrado${acao}.`
    }
    if (status === 403 || status === 401) {
      return `Você não possui permissão para realizar esta operação.`
    }
    if (status === 400) {
      return error.message || `Dados inválidos fornecidos${acao}.`
    }
    if (status >= 500) {
      return `Erro interno do servidor${acao}. Tente novamente em instantes.`
    }
    if (error.message) {
      return error.message
    }
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to fetch') || error.message.includes('NetworkError')) {
      return `Falha na conexão com o servidor. Verifique sua conexão com a internet.`
    }
    return error.message
  }

  if (typeof error === 'string') {
    return error
  }

  return `Ocorreu um erro inesperado${acao}.`
}
