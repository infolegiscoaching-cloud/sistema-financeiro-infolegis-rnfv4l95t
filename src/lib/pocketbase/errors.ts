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
  setor: 'Setor',
  tipo: 'Tipo',
  status: 'Status',
  token: 'Token',
  email: 'E-mail',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Missing required value.': 'é obrigatório.',
  'Value must be unique.': 'já está cadastrado no sistema.',
  'Value must be positive.': 'deve ser positivo.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível remover o registro.',
  'Something went wrong while processing your request.':
    'Ocorreu uma falha inesperada ao processar sua solicitação.',
}

function traduzirMensagemInglesParaPt(mensagem: string): string {
  const limpa = mensagem.trim()
  if (TRADUCOES_MENSAGENS_COMUNS[limpa]) {
    return TRADUCOES_MENSAGENS_COMUNS[limpa]
  }
  if (limpa === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (limpa === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  return limpa
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'processar a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const campos = Object.entries(fieldErrors)

    if (campos.length > 0) {
      const detalhes = campos
        .map(([campo, msg]) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          const msgPt = traduzirMensagemInglesParaPt(msg)
          return `${nomePt}: ${msgPt}`
        })
        .join('. ')
      return `Não foi possível ${acaoContexto}. ${detalhes}`
    }

    if (error.message) {
      const msgPt = traduzirMensagemInglesParaPt(error.message)
      if (msgPt !== error.message || error.message.includes('Failed to')) {
        return `Não foi possível ${acaoContexto}. ${msgPt}`
      }
      return msgPt
    }

    return `Não foi possível ${acaoContexto}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    if (msg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    return msg || `Não foi possível ${acaoContexto}.`
  }

  if (typeof error === 'string' && error.trim()) {
    const msg = error.trim()
    if (msg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    return msg
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const msg = error.message.trim()
      if (msg === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return msg || 'Ocorreu um erro inesperado.'
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemInglesParaPt).join(' ')
  }
  const rawMsg = error.message || ''
  if (rawMsg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return traduzirMensagemInglesParaPt(rawMsg) || 'Ocorreu um erro inesperado.'
}
