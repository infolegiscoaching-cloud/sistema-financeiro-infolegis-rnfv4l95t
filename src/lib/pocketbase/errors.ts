import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  status: 'Status',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  setor: 'Setor',
  conta: 'Conta Bancária',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  tipo: 'Tipo',
}

const TRADUCOES_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
}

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
      const lower = error.message.toLowerCase().trim()
      if (TRADUCOES_MENSAGENS_PT[lower]) {
        return TRADUCOES_MENSAGENS_PT[lower]
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  const msgLower = (error.message || '').toLowerCase().trim()
  if (TRADUCOES_MENSAGENS_PT[msgLower]) {
    return TRADUCOES_MENSAGENS_PT[msgLower]
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof Error && !(error instanceof ClientResponseError)) {
    const msg = error.message || ''
    const msgLower = msg.toLowerCase().trim()
    if (TRADUCOES_MENSAGENS_PT[msgLower]) {
      return TRADUCOES_MENSAGENS_PT[msgLower]
    }
    return msg || `Não foi possível ${acaoContexto}.`
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomeLegivel = NOMES_CAMPOS_PT[campo] || campo
      const msgLower = mensagem.toLowerCase().trim()
      const msgTraduzida = TRADUCOES_MENSAGENS_PT[msgLower] || mensagem
      return `${nomeLegivel}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoContexto}. ${detalhesCampos.join(' ')}`
    }

    const baseMsg = (error.message || '').toLowerCase().trim()
    if (TRADUCOES_MENSAGENS_PT[baseMsg]) {
      return `Não foi possível ${acaoContexto}. ${TRADUCOES_MENSAGENS_PT[baseMsg]}`
    }

    return `Não foi possível ${acaoContexto}. Por favor, verifique os dados informados.`
  }

  return `Não foi possível ${acaoContexto}.`
}
