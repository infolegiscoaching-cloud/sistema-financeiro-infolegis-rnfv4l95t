import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  setor: 'Setor',
  origem: 'Origem / Subdivisão',
  curso: 'Curso',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  status: 'Situação / Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária',
  tipo_pagamento: 'Forma de Pagamento',
  data_recebimento: 'Data de Recebimento',
  valor_recebido: 'Valor Recebido',
  data_pagamento: 'Data de Pagamento',
  valor_pago: 'Valor Pago',
  numero_documento: 'Número do Documento',
}

const TRADUCOES_MENSAGENS_VALIDACAO: Record<string, string> = {
  'cannot be blank': 'não pode ficar em branco.',
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive': 'deve ser um valor positivo.',
  'value must be positive.': 'deve ser um valor positivo.',
  'invalid date': 'data inválida.',
  'invalid date.': 'data inválida.',
}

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

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeAmigavel = NOMES_CAMPOS_PT[campo] || campo
      const msgLower = (msg || '').toLowerCase().trim()
      const msgTraduzida = TRADUCOES_MENSAGENS_VALIDACAO[msgLower] || msg
      return `${nomeAmigavel}: ${msgTraduzida}`
    })

    const acao = acaoContexto
      ? `Não foi possível ${acaoContexto}`
      : 'Não foi possível concluir a operação'

    if (detalhesCampos.length > 0) {
      return `${acao}. Por favor, verifique os campos: ${detalhesCampos.join(', ')}`
    }

    if (error.status === 400) {
      return `${acao}. Dados inválidos ou campos obrigatórios não preenchidos.`
    }
    if (error.status === 404) {
      return `${acao}. O registro solicitado não foi encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `${acao}. Você não tem permissão para realizar esta operação.`
    }

    return `${acao}. ${error.message || 'Tente novamente.'}`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  if (error.message?.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'An unexpected error occurred.'
}
