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

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  status: 'Status',
}

const MENSAGENS_DETALHES_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Invalid email.': 'e-mail inválido.',
  'Failed to authenticate.': 'falha na autenticação.',
}

export function formatarMensagemErroPt(error: unknown, acaoTexto: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((campo) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          const detalheIngles = fieldErrors[campo]
          const detalhePt = MENSAGENS_DETALHES_PT[detalheIngles] || detalheIngles
          return `${nomePt}: ${detalhePt}`
        })
        .join('; ')
      return `Não foi possível ${acaoTexto}. Verifique os campos: ${detalhes}`
    }

    if (
      error.message === 'Failed to update record.' ||
      error.response?.message === 'Failed to update record.'
    ) {
      return `Não foi possível ${acaoTexto}. Verifique os dados e tente novamente.`
    }

    return `Não foi possível ${acaoTexto}. ${error.message}`
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return `Não foi possível ${acaoTexto} o registro.`
    }
    return error.message
  }

  return `Não foi possível ${acaoTexto}. Tente novamente mais tarde.`
}
