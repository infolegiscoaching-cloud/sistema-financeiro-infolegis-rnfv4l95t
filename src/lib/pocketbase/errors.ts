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

const TRADUCOES_INGLES_PT: Record<string, string> = {
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar a solicitação.',
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Must be a valid email.': 'deve ser um e-mail válido.',
}

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  cliente_id: 'Cliente',
  aluno_id: 'Aluno',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      const msgPt = TRADUCOES_INGLES_PT[msg] || msg
      detalhes.push(`${nomePt}: ${msgPt}`)
    }

    const prefixo = acaoContexto
      ? `Não foi possível ${acaoContexto}.`
      : 'Não foi possível concluir a operação.'

    if (detalhes.length > 0) {
      return `${prefixo} ${detalhes.join(' ')}`
    }

    if (error.message && TRADUCOES_INGLES_PT[error.message]) {
      return `${prefixo} ${TRADUCOES_INGLES_PT[error.message]}`
    }

    return prefixo
  }

  if (error instanceof Error) {
    if (TRADUCOES_INGLES_PT[error.message]) {
      return TRADUCOES_INGLES_PT[error.message]
    }
    return error.message
  }

  if (typeof error === 'string') {
    if (TRADUCOES_INGLES_PT[error]) {
      return TRADUCOES_INGLES_PT[error]
    }
    return error
  }

  return acaoContexto
    ? `Não foi possível ${acaoContexto}.`
    : 'Ocorreu um erro inesperado ao processar a solicitação.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) return msgs.join(' ')
    if (error.message && TRADUCOES_INGLES_PT[error.message]) {
      return TRADUCOES_INGLES_PT[error.message]
    }
    return error.message || 'Ocorreu um erro inesperado.'
  }

  if (error instanceof Error) {
    if (TRADUCOES_INGLES_PT[error.message]) {
      return TRADUCOES_INGLES_PT[error.message]
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}
