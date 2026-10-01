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
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  status: 'Situação',
  numero_documento: 'Número do documento',
  tipo_pagamento: 'Forma de pagamento',
}

const TRADUCOES_MENSAGENS_CAMPO: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser um valor positivo.',
  'must be unique.': 'já existe um registro com este valor.',
  'invalid date.': 'data inválida.',
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    for (const [campo, msgRaw] of Object.entries(fieldErrors)) {
      const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
      const msgMin = String(msgRaw).trim().toLowerCase()
      const msgPt = TRADUCOES_MENSAGENS_CAMPO[msgMin] || msgRaw
      detalhes.push(`${nomeCampo}: ${msgPt}`)
    }

    if (detalhes.length > 0) {
      return `Não foi possível ${acaoContexto}. Motivo(s): ${detalhes.join('; ')}`
    }

    if (
      error.message?.includes('Failed to update record') ||
      error.response?.message?.includes('Failed to update record')
    ) {
      return `Não foi possível ${acaoContexto} no servidor. Verifique os dados informados.`
    }

    if (
      error.message?.includes('Failed to create record') ||
      error.response?.message?.includes('Failed to create record')
    ) {
      return `Não foi possível ${acaoContexto} no servidor. Verifique os dados informados.`
    }

    return `Não foi possível ${acaoContexto}: ${error.message || 'Falha na comunicação com o servidor.'}`
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.includes('Failed to update record.')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoContexto}.`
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
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
