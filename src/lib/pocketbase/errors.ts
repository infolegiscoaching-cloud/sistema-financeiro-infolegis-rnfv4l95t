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
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

const NOME_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  origem: 'Origem',
  tipo_pessoa: 'Tipo de Pessoa',
  status: 'Status',
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((campo) => {
          const nomePt = NOME_CAMPOS_PT[campo] || campo
          let msgErro = fieldErrors[campo]
          if (msgErro === 'Cannot be blank.') msgErro = 'não pode ficar em branco.'
          else if (msgErro === 'Value must be positive.') msgErro = 'deve ser um valor positivo.'
          return `${nomePt}: ${msgErro}`
        })
        .join('; ')
      return `Não foi possível ${acaoContexto}. Verifique os campos obrigatórios: ${detalhes}`
    }

    if (
      error.message === 'Failed to update record.' ||
      error.response?.message === 'Failed to update record.'
    ) {
      return `Não foi possível ${acaoContexto}. Tente novamente em instantes.`
    }

    return getErrorMessage(error)
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return `Não foi possível ${acaoContexto === 'atualizar' ? 'atualizar o registro.' : `${acaoContexto}.`}`
    }
    return error.message
  }

  return `Não foi possível ${acaoContexto}.`
}
