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
      if (error.message.includes('Failed to create record')) {
        return 'Não foi possível criar o registro.'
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
  if (error.message?.includes('Failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  setor: 'Setor',
  origem: 'Origem / Subsetor',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária',
  nome: 'Nome',
  subdivisoes: 'Subdivisões',
}

export function formatarMensagemErroPt(error: unknown, acaoFallback?: string): string {
  const acao = acaoFallback || 'concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, mensagem]) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          let msgPt = mensagem
          if (mensagem.includes('Cannot be blank')) {
            msgPt = 'é obrigatório'
          } else if (mensagem.includes('must be positive')) {
            msgPt = 'deve ser positivo'
          }
          return `${nomePt}: ${msgPt}`
        })
        .join('. ')
      return `Não foi possível ${acao}: ${detalhes}.`
    }

    if (error.message?.includes('Failed to update record')) {
      return `Não foi possível ${acao}. Verifique os campos e tente novamente.`
    }
    if (error.message?.includes('Failed to create record')) {
      return `Não foi possível ${acao}. Verifique os campos e tente novamente.`
    }
    return error.message || `Não foi possível ${acao}.`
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

  return `Não foi possível ${acao}.`
}
