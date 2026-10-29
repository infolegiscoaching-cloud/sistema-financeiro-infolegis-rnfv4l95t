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
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  tipo_pagamento: 'Tipo de Pagamento',
  status: 'Status',
  conta: 'Conta Bancária',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemTecnicaPt(msg: string): string {
  if (!msg) return msg
  const trimmed = msg.trim()
  if (trimmed === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (trimmed === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (trimmed === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }
  if (trimmed === 'Cannot be blank.') {
    return 'não pode ficar em branco.'
  }
  if (trimmed === 'Value must be positive.') {
    return 'deve ser um valor positivo.'
  }
  return msg
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const prefixoAcao = acao ? `Não foi possível ${acao}. ` : ''

  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data || error.data
    if (rawData && typeof rawData === 'object') {
      const detalhes: string[] = []
      for (const [campo, item] of Object.entries(rawData)) {
        let msgItem = ''
        if (item && typeof item === 'object' && 'message' in item) {
          msgItem = String((item as { message: unknown }).message || '')
        } else if (typeof item === 'string') {
          msgItem = item
        }
        if (msgItem) {
          const campoPt = NOMES_CAMPOS_PT[campo] || campo.charAt(0).toUpperCase() + campo.slice(1)
          const msgTraduzida = traduzirMensagemTecnicaPt(msgItem)
          detalhes.push(`${campoPt}: ${msgTraduzida}`)
        }
      }
      if (detalhes.length > 0) {
        return `${prefixoAcao}${detalhes.join(' ')}`.trim()
      }
    }

    if (error.response?.message) {
      return `${prefixoAcao}${traduzirMensagemTecnicaPt(error.response.message)}`.trim()
    }
    if (error.message) {
      return `${prefixoAcao}${traduzirMensagemTecnicaPt(error.message)}`.trim()
    }
  }

  if (error instanceof Error) {
    const msg = error.message
    if (msg.includes('Failed to update record.')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.includes('Failed to create record.')) {
      return 'Não foi possível criar o registro.'
    }
    return msg
  }

  if (typeof error === 'string') {
    return traduzirMensagemTecnicaPt(error)
  }

  return `${prefixoAcao}Ocorreu um erro inesperado.`.trim()
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes('Failed to update record.')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemTecnicaPt(m)).join(' ')
  }
  if (error.response?.message) {
    return traduzirMensagemTecnicaPt(error.response.message)
  }
  return traduzirMensagemTecnicaPt(error.message || 'An unexpected error occurred.')
}
