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
 * Formata erros do PocketBase / genéricos para mensagens amigáveis em Português.
 * NUNCA remover esta função deste arquivo para evitar quebras de build no sistema.
 */
export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}. Tente novamente.`

  const rawMsg = getErrorMessage(error)
  const lower = rawMsg.toLowerCase()

  if (
    lower.includes('unique') ||
    lower.includes('já cadastrado') ||
    lower.includes('already exists')
  ) {
    return `Não foi possível ${acaoContexto}: já existe um registro idêntico com este valor.`
  }
  if (
    lower.includes('validation') ||
    lower.includes('cannot be blank') ||
    lower.includes('required')
  ) {
    return `Não foi possível ${acaoContexto}: preencha todos os campos obrigatórios corretamente.`
  }
  if (
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('não autorizado')
  ) {
    return `Permissão insuficiente para ${acaoContexto}.`
  }
  if (lower.includes('not found') || lower.includes('não encontrado')) {
    return `Registro não encontrado ao tentar ${acaoContexto}.`
  }
  if (lower.includes('network') || lower.includes('failed to fetch') || lower.includes('conexão')) {
    return `Falha de conexão com o servidor ao tentar ${acaoContexto}. Verifique sua internet.`
  }

  return rawMsg
    ? `Erro ao ${acaoContexto}: ${rawMsg}`
    : `Não foi possível ${acaoContexto}. Tente novamente.`
}
