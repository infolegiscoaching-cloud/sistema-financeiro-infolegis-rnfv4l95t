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
  cliente_id: 'Cliente',
  setor: 'Setor',
  subsetor: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  matricula_id: 'Matrícula',
  tipo_documento: 'Tipo de documento',
  titulo_documento: 'Título do documento',
  token_unico: 'Token único',
  contratante_nome: 'Nome do contratante',
  contratante_cpf: 'CPF do contratante',
  contratante_telefone: 'Telefone do contratante',
  assinatura_nome: 'Nome do assinante',
  assinatura_imagem: 'Assinatura',
}

const TRADUCOES_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'an unexpected error occurred.': 'Ocorreu um erro inesperado.',
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data
    const detalhes: string[] = []

    if (rawData && typeof rawData === 'object') {
      for (const [campo, item] of Object.entries(rawData)) {
        if (item && typeof item === 'object' && 'message' in item) {
          const rawMsg = String((item as { message: unknown }).message || '').trim()
          const tradMsg = TRADUCOES_MENSAGENS_PT[rawMsg.toLowerCase()] || rawMsg
          const nomeAmigavel = NOMES_CAMPOS_PT[campo] || campo
          detalhes.push(`${nomeAmigavel}: ${tradMsg}`)
        }
      }
    }

    const prefixo = acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'
    if (detalhes.length > 0) {
      return `${prefixo} ${detalhes.join(' ')}`
    }

    const msg = error.message?.trim() || ''
    const msgTraduzida = TRADUCOES_MENSAGENS_PT[msg.toLowerCase()] || msg
    if (msgTraduzida && msgTraduzida !== msg) {
      return msgTraduzida
    }
    return prefixo
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    const msgLower = msg.toLowerCase()
    if (TRADUCOES_MENSAGENS_PT[msgLower]) {
      return TRADUCOES_MENSAGENS_PT[msgLower]
    }
    return msg || 'Ocorreu um erro inesperado.'
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const msg = error.message.trim()
      const msgLower = msg.toLowerCase()
      if (TRADUCOES_MENSAGENS_PT[msgLower]) {
        return TRADUCOES_MENSAGENS_PT[msgLower]
      }
      return msg
    }
    return 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  const raw = error.message || 'An unexpected error occurred.'
  return TRADUCOES_MENSAGENS_PT[raw.toLowerCase()] || raw
}
