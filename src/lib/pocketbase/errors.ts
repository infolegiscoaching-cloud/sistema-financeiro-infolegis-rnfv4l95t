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
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária/Caixa',
  status: 'Status',
  nome: 'Nome',
  telefone: 'Telefone',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  setor: 'Setor',
  subdivisoes: 'Subdivisões',
}

const TRADUCOES_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank': 'não pode ficar em branco.',
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive': 'o valor deve ser positivo.',
  'value must be positive.': 'o valor deve ser positivo.',
  'must be a valid url': 'deve ser uma URL válida.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
}

export function formatarMensagemErroPt(error: unknown, contextoAcao?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const nomeCampo = NOMES_CAMPOS_PT[k] || k
          const rawMsg = fieldErrors[k] || ''
          const lower = rawMsg.toLowerCase()
          const traduzida = TRADUCOES_MENSAGENS_PT[lower] || rawMsg
          return `${nomeCampo}: ${traduzida}`
        })
        .join(' ')

      const prefixo = contextoAcao ? `Não foi possível ${contextoAcao}. ` : ''
      return `${prefixo}${detalhes}`.trim()
    }

    const rawMsg = (error.message || '').trim()
    const lower = rawMsg.toLowerCase()
    if (TRADUCOES_MENSAGENS_PT[lower]) {
      return TRADUCOES_MENSAGENS_PT[lower]
    }
    if (rawMsg.includes('Failed to update record')) {
      return contextoAcao
        ? `Não foi possível ${contextoAcao}. Verifique os campos e tente novamente.`
        : 'Não foi possível atualizar o registro.'
    }
    if (rawMsg.includes('Failed to create record')) {
      return contextoAcao
        ? `Não foi possível ${contextoAcao}. Verifique os dados informados.`
        : 'Não foi possível criar o registro.'
    }
    return rawMsg || 'Ocorreu um erro ao processar a operação.'
  }

  if (error instanceof Error) {
    const rawMsg = error.message.trim()
    const lower = rawMsg.toLowerCase()
    if (TRADUCOES_MENSAGENS_PT[lower]) {
      return TRADUCOES_MENSAGENS_PT[lower]
    }
    if (rawMsg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    return rawMsg
  }

  return 'Ocorreu um erro inesperado. Tente novamente.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'An unexpected error occurred.'
}
