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

export function formatarMensagemErroPt(error: unknown, acao = 'executar a operação'): string {
  if (!error) return `Não foi possível ${acao}. Tente novamente.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldMsgs = Object.entries(fieldErrors).map(([campo, msg]) => `${campo}: ${msg}`)
    if (fieldMsgs.length > 0) {
      return `Erro ao ${acao}: ${fieldMsgs.join('; ')}`
    }
    if (error.status === 400) {
      return `Dados inválidos ao ${acao}. Verifique os campos preenchidos.`
    }
    if (error.status === 401 || error.status === 403) {
      return `Você não tem permissão para ${acao}.`
    }
    if (error.status === 404) {
      return `Registro não encontrado ao ${acao}.`
    }
    if (error.message) {
      return `Erro ao ${acao}: ${error.message}`
    }
  }

  if (error instanceof Error) {
    return `Erro ao ${acao}: ${error.message}`
  }

  if (typeof error === 'string') {
    return `Erro ao ${acao}: ${error}`
  }

  return `Não foi possível ${acao}. Tente novamente.`
}
