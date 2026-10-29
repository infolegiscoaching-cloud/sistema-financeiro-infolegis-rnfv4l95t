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

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_competencia: 'Data de Competência',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  forma_pagamento: 'Forma de Pagamento',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  aluno: 'Aluno',
  turma: 'Turma',
  status: 'Status',
}

const TRADUCOES_MENSAGENS_CAMPO: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser positivo.',
  'value must be positive': 'deve ser positivo.',
  'failed to create record.': 'Não foi possível cadastrar o registro.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
}

export function formatarMensagemErroPt(error: unknown, acaoFallback?: string): string {
  const prefixo = acaoFallback ? `Não foi possível ${acaoFallback}` : 'Ocorreu um erro'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys.map((campo) => {
        const nomeAmigavel = TRADUCOES_CAMPOS[campo] || campo
        const msgOriginal = fieldErrors[campo] || ''
        const traduzida = TRADUCOES_MENSAGENS_CAMPO[msgOriginal.toLowerCase()] || msgOriginal
        return `${nomeAmigavel}: ${traduzida}`
      })
      return `${prefixo}: ${detalhes.join('; ')}`
    }

    const rawMsg = (error.message || '').trim()
    if (TRADUCOES_MENSAGENS_CAMPO[rawMsg.toLowerCase()]) {
      return TRADUCOES_MENSAGENS_CAMPO[rawMsg.toLowerCase()]
    }

    return `${prefixo}. Tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (TRADUCOES_MENSAGENS_CAMPO[msg.toLowerCase()]) {
      return TRADUCOES_MENSAGENS_CAMPO[msg.toLowerCase()]
    }
    return msg || `${prefixo}.`
  }

  return `${prefixo}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && TRADUCOES_MENSAGENS_CAMPO[error.message.toLowerCase()]) {
    return TRADUCOES_MENSAGENS_CAMPO[error.message.toLowerCase()]
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  const rawMsg = (error.message || '').trim()
  if (TRADUCOES_MENSAGENS_CAMPO[rawMsg.toLowerCase()]) {
    return TRADUCOES_MENSAGENS_CAMPO[rawMsg.toLowerCase()]
  }
  return error.message || 'An unexpected error occurred.'
}
