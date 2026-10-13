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
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  tipo: 'Tipo',
  conta_bancaria: 'Conta Bancária',
  email: 'E-mail',
  password: 'Senha',
}

const TRADUCOES_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor precisa ser positivo.',
  'value must be positive': 'o valor precisa ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to create record': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível remover o registro.',
  'failed to delete record': 'Não foi possível remover o registro.',
  'the request was cancelled.': 'A requisição foi cancelada.',
}

function traduzirMensagemIngles(rawMsg: string): string {
  const normalizada = rawMsg.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS_PT[normalizada]) {
    return TRADUCOES_MENSAGENS_PT[normalizada]
  }
  if (normalizada.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (normalizada.includes('failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (normalizada.includes('failed to delete record')) {
    return 'Não foi possível remover o registro.'
  }
  return rawMsg
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto
    ? `Não foi possível ${acaoContexto}`
    : 'Não foi possível concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampoPt = NOMES_CAMPOS_PT[campo] || campo
          const msgPt = traduzirMensagemIngles(msg)
          return `${nomeCampoPt}: ${msgPt}`
        })
        .join('. ')
      return `${prefixoAcao}. ${detalhes}`
    }

    if (error.message) {
      const msgTraduzida = traduzirMensagemIngles(error.message)
      if (msgTraduzida === 'Não foi possível atualizar o registro.') {
        return `${prefixoAcao}.`
      }
      return msgTraduzida
    }

    return `${prefixoAcao}. Tente novamente.`
  }

  if (error instanceof Error) {
    const raw = error.message
    const rawLower = raw.trim().toLowerCase()
    if (rawLower.includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (rawLower.includes('failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (rawLower.includes('failed to delete record')) {
      return 'Não foi possível remover o registro.'
    }
    return raw
  }

  return `${prefixoAcao}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  return traduzirMensagemIngles(error.message || 'Ocorreu um erro inesperado.')
}
