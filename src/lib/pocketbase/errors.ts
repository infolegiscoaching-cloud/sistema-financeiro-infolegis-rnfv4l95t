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

const MAPEAMENTO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  vencimento: 'Vencimento',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  setor_id: 'Setor',
  subsetor: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser positivo.',
  'value must be positive': 'deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to create record': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
}

function traduzirMensagemIngles(msg: string): string {
  const normalizada = msg.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS_COMUNS[normalizada]) {
    return TRADUCOES_MENSAGENS_COMUNS[normalizada]
  }
  if (normalizada.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (normalizada.includes('failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  return msg
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoTexto: string = 'realizar a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = MAPEAMENTO_CAMPOS_PT[campo] || campo
          const msgTraduzida = traduzirMensagemIngles(msg)
          return `${nomeCampo}: ${msgTraduzida}`
        })
        .join(', ')
      return `Não foi possível ${acaoTexto}. Verifique os campos: ${detalhes}`
    }

    const rawMsg = error.response?.message || error.message
    if (!rawMsg || rawMsg.toLowerCase().includes('failed to')) {
      return `Não foi possível ${acaoTexto}. Tente novamente mais tarde.`
    }
    return traduzirMensagemIngles(rawMsg)
  }

  if (error instanceof Error) {
    if (error.message.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoTexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemIngles(m)).join(' ')
  }
  return traduzirMensagemIngles(error.message || 'Ocorreu um erro inesperado.')
}
