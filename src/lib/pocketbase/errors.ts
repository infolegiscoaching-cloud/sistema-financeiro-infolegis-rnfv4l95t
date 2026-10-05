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
  data_emissao: 'Data de Emissão',
  status: 'Status',
  setor: 'Setor',
  cliente: 'Cliente',
  subdivisao: 'Subdivisão',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  cpf_cnpj: 'CPF/CNPJ',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Value must be positive.': 'o valor deve ser positivo.',
}

export function formatarMensagemErroPt(error: unknown, acaoTexto = 'executar a operação'): string {
  if (error instanceof ClientResponseError) {
    const data = error.response?.data
    if (data && typeof data === 'object') {
      const detalhes: string[] = []
      for (const [campo, item] of Object.entries(data)) {
        if (item && typeof item === 'object' && 'message' in item) {
          const rawMsg = String((item as { message: unknown }).message || '')
          const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
          const msgTraduzida = TRADUCOES_MENSAGENS_COMUNS[rawMsg] || rawMsg
          detalhes.push(`${nomeCampo}: ${msgTraduzida}`)
        }
      }
      if (detalhes.length > 0) {
        return `Não foi possível ${acaoTexto}. Verifique: ${detalhes.join('; ')}`
      }
    }
    const msg = error.message || ''
    if (TRADUCOES_MENSAGENS_COMUNS[msg]) {
      return `Não foi possível ${acaoTexto}. ${TRADUCOES_MENSAGENS_COMUNS[msg]}`
    }
    return `Não foi possível ${acaoTexto}. ${msg || 'Erro no servidor.'}`
  }

  if (error instanceof Error) {
    const msg = error.message
    if (msg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    if (msg === 'Failed to delete record.') {
      return 'Não foi possível excluir o registro.'
    }
    return msg
  }

  return `Não foi possível ${acaoTexto}. Erro desconhecido.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      if (error.message === 'Failed to create record.') {
        return 'Não foi possível criar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  const base = error.message || ''
  if (base === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return base || 'Ocorreu um erro inesperado.'
}
