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
  setor: 'Setor',
  origem: 'Origem',
  conta: 'Conta',
  status: 'Status',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors)
      .map(([campo, msg]) => {
        const nomePt = NOMES_CAMPOS_PT[campo] || campo
        const msgPt =
          msg === 'Cannot be blank.'
            ? 'não pode ficar em branco'
            : msg === 'Value must be positive.'
              ? 'deve ser positivo'
              : msg
        return `${nomePt}: ${msgPt}`
      })
      .filter(Boolean)

    if (detalhes.length > 0) {
      return `Não foi possível ${acaoContexto}: ${detalhes.join('; ')}`
    }

    if (
      error.response?.message === 'Failed to update record.' ||
      error.message === 'Failed to update record.'
    ) {
      return `Não foi possível ${acaoContexto}. Verifique os dados e tente novamente.`
    }

    if (error.response?.message) {
      return error.response.message
    }
  }

  const rawMsg = error instanceof Error ? error.message : String(error)
  if (rawMsg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return rawMsg || `Não foi possível ${acaoContexto}.`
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
