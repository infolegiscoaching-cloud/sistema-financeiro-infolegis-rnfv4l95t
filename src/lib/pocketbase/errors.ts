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
  vencimento: 'Vencimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  status: 'Status',
  data: 'Data',
}

const TRADUCOES_ERROS_CAMPOS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'failed to create record.': 'não foi possível criar o registro.',
  'failed to update record.': 'não foi possível atualizar o registro.',
}

export function formatarMensagemErroPt(error: unknown, acaoTexto?: string): string {
  const acao = acaoTexto ? acaoTexto.trim() : 'realizar a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomePt = NOMES_CAMPOS_PT[campo.toLowerCase()] || campo
          const msgPt = TRADUCOES_ERROS_CAMPOS[msg.trim().toLowerCase()] || msg
          return `${nomePt}: ${msgPt}`
        })
        .join(' ')
      return `Não foi possível ${acao}. ${detalhes}`
    }

    const rawMsg = error.message?.trim().toLowerCase()
    if (rawMsg === 'failed to update record.' || rawMsg === 'failed to update record') {
      return `Não foi possível ${acao}. Não foi possível atualizar o registro.`
    }
    if (rawMsg === 'failed to create record.' || rawMsg === 'failed to create record') {
      return `Não foi possível ${acao}. Não foi possível cadastrar o registro.`
    }
    return `Não foi possível ${acao}.`
  }

  if (error instanceof Error) {
    const rawMsg = error.message.trim().toLowerCase()
    if (rawMsg === 'failed to update record.' || rawMsg === 'failed to update record') {
      return 'Não foi possível atualizar o registro.'
    }
    if (rawMsg === 'failed to create record.' || rawMsg === 'failed to create record') {
      return 'Não foi possível cadastrar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acao}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const rawMsg = error.message.trim().toLowerCase()
      if (rawMsg === 'failed to update record.' || rawMsg === 'failed to update record') {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomePt = NOMES_CAMPOS_PT[campo.toLowerCase()] || campo
    const msgPt = TRADUCOES_ERROS_CAMPOS[msg.trim().toLowerCase()] || msg
    return `${nomePt}: ${msgPt}`
  })
  if (msgs.length > 0) return msgs.join(' ')
  const rawMsg = error.message?.trim().toLowerCase()
  if (rawMsg === 'failed to update record.' || rawMsg === 'failed to update record') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
