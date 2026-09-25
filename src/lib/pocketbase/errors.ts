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
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message?.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_recebimento: 'Data de recebimento',
  cliente: 'Cliente',
  setor: 'Setor',
  tipo_pagamento: 'Tipo de pagamento',
  conta: 'Conta bancária',
  status: 'Status',
  numero_documento: 'Número do documento',
  identificador_titulo: 'Identificador do título',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'failed to update record.': 'não foi possível atualizar o registro.',
  'failed to create record.': 'não foi possível criar o registro.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
}

export function formatarMensagemErroPt(error: unknown, acao = 'salvar o registro'): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys.map((campo) => {
        const nomeCampo = TRADUCOES_CAMPOS[campo] || campo
        const msgOriginal = fieldErrors[campo]
        const msgTraduzida = TRADUCOES_MENSAGENS[msgOriginal.toLowerCase()] || msgOriginal
        return `${nomeCampo}: ${msgTraduzida}`
      })
      return `Não foi possível ${acao}. ${detalhes.join(' ')}`
    }

    if (error.message?.toLowerCase().includes('failed to update record')) {
      return `Não foi possível ${acao}. O registro não pôde ser atualizado no servidor.`
    }
    if (error.message?.toLowerCase().includes('failed to create record')) {
      return `Não foi possível ${acao}. Não foi possível criar o registro no servidor.`
    }
    return `Não foi possível ${acao}: ${error.message || 'erro interno do servidor.'}`
  }

  if (error instanceof Error) {
    if (error.message?.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acao}. Ocorreu uma falha inesperada.`
}
