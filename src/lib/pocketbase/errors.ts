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
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Situação',
  banco: 'Conta Bancária',
  origem: 'Origem',
  conta_origem: 'Conta Origem',
  conta_destino: 'Conta Destino',
}

export function formatarMensagemErroPt(error: unknown, acaoTexto = 'executar a operação'): string {
  if (!error) return `Não foi possível ${acaoTexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors)
      .map(([campo, detalhe]) => {
        const nomePt = NOMES_CAMPOS_PT[campo] || campo
        let detalhePt = detalhe
        if (detalhe === 'Cannot be blank.') detalhePt = 'não pode ficar em branco.'
        else if (detalhe === 'Value must be positive.') detalhePt = 'deve ser um valor positivo.'
        else if (detalhe === 'Must be unique.') detalhePt = 'já está cadastrado.'
        return `${nomePt}: ${detalhePt}`
      })
      .join(' ')

    if (detalhesCampos) {
      return `Não foi possível ${acaoTexto}. ${detalhesCampos}`
    }

    if (error.message === 'Failed to update record.') {
      return `Não foi possível ${acaoTexto}. O registro não pôde ser atualizado.`
    }
    if (error.message === 'Failed to create record.') {
      return `Não foi possível ${acaoTexto}. O registro não pôde ser cadastrado.`
    }
    if (error.message === 'Failed to delete record.') {
      return `Não foi possível ${acaoTexto}. O registro não pôde ser excluído.`
    }
  }

  const rawMsg = error instanceof Error ? error.message : typeof error === 'string' ? error : ''

  if (rawMsg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (rawMsg === 'Failed to create record.') {
    return 'Não foi possível salvar o registro.'
  }
  if (rawMsg === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }

  if (rawMsg) return rawMsg

  return `Não foi possível ${acaoTexto}. Verifique as informações e tente novamente.`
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
