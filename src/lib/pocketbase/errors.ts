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

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  setor: 'Setor',
  origem: 'Origem',
  conta: 'Conta bancária',
  status: 'Status',
  data_pagamento: 'Data de Pagamento',
  valor_pago: 'Valor Pago',
  forma_pagamento: 'Forma de Pagamento',
  fornecedor: 'Fornecedor',
}

export function formatarMensagemErroPt(error: unknown, acao = 'salvar o registro'): string {
  if (error instanceof ClientResponseError) {
    const rawMsg = error.message || ''
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => `${NOMES_CAMPOS_PT[k] || k}: ${fieldErrors[k]}`)
        .join(', ')
      return `Não foi possível ${acao}. Verifique os campos (${detalhes}).`
    }

    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return `Não foi possível ${acao}. O registro não pôde ser atualizado no servidor.`
    }

    if (rawMsg.toLowerCase().includes('failed to create record')) {
      return `Não foi possível ${acao}. O registro não pôde ser criado no servidor.`
    }

    if (rawMsg) {
      return rawMsg
    }

    return `Não foi possível ${acao}. Erro de validação dos dados.`
  }

  if (error instanceof Error) {
    if (error.message.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acao}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.toLowerCase().includes('failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message?.toLowerCase().includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'An unexpected error occurred.'
}
