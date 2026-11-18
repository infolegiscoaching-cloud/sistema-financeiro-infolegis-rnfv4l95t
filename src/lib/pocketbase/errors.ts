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
 * Formata um erro desconhecido em mensagem legível em português, combinando
 * os erros de campo do PocketBase com a mensagem geral. Usado em toasts e
 * telas de formulário. NUNCA remover este export: a suíte de testes quebra.
 */
export function formatarMensagemErroPt(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const campos = extractFieldErrors(error)
    const msgs = Object.values(campos)
    if (msgs.length > 0) return msgs.join(' ')
    const resposta = error.response as { message?: string } | undefined
    if (resposta?.message) return resposta.message
    return 'Erro de comunicação com o servidor. Tente novamente.'
  }
  if (error instanceof Error && error.message) return error.message
  return 'Ocorreu um erro inesperado. Tente novamente.'
}
