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
  cliente: 'Cliente',
  curso: 'Curso',
  setor: 'Setor',
  origem: 'Origem',
  conta: 'Conta Bancária / Caixa',
  tipo_pagamento: 'Forma de Pagamento',
  numero_documento: 'Número do Documento',
  status: 'Situação',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (m === 'Cannot be blank.' || m === 'Value cannot be blank.') return 'não pode ficar em branco.'
  if (m === 'Value must be positive.') return 'deve ser um valor positivo.'
  if (m === 'Value must be unique.') return 'já está cadastrado no sistema.'
  if (m === 'Failed to update record.') return 'falha ao atualizar o registro.'
  if (m === 'Failed to create record.') return 'falha ao criar o registro.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const campos = Object.entries(fieldErrors)

    if (campos.length > 0) {
      const detalhes = campos
        .map(([campo, msg]) => {
          const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
          return `${nomeCampo}: ${traduzirMensagemCampo(msg)}`
        })
        .join('; ')
      return `Não foi possível ${acaoContexto}. ${detalhes}`
    }

    if (
      error.response?.message === 'Failed to update record.' ||
      error.message === 'Failed to update record.'
    ) {
      return `Não foi possível ${acaoContexto}. O registro não pôde ser atualizado no servidor.`
    }

    if (
      error.response?.message === 'Failed to create record.' ||
      error.message === 'Failed to create record.'
    ) {
      return `Não foi possível ${acaoContexto}. O registro não pôde ser criado no servidor.`
    }

    return `Não foi possível ${acaoContexto}. ${error.message || ''}`.trim()
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record.')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoContexto}. Ocorreu um erro inesperado.`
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
    return msgs.map(traduzirMensagemCampo).join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
