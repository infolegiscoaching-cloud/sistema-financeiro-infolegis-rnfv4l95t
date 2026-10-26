import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const FIELD_LABELS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  status: 'Status',
  setor: 'Setor',
  origem: 'Origem',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  tipo_pagamento: 'Forma de pagamento',
  forma_pagamento: 'Forma de pagamento',
  subdivisoes: 'Subdivisões',
  ordem: 'Ordem',
}

const ERROR_MESSAGES_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to create record.': 'Não foi possível cadastrar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível remover o registro.',
  'Value must be positive.': 'o valor deve ser positivo.',
  'Value must be greater than 0.': 'o valor deve ser maior que zero.',
  'Value must be unique.': 'já existe um registro com este valor.',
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

export function traduzirMensagemTecnica(msg: string): string {
  if (!msg) return msg
  const trimmed = msg.trim()
  if (ERROR_MESSAGES_PT[trimmed]) return ERROR_MESSAGES_PT[trimmed]
  if (trimmed.includes('Failed to update record')) return 'Não foi possível atualizar o registro.'
  if (trimmed.includes('Failed to create record')) return 'Não foi possível cadastrar o registro.'
  if (trimmed.includes('Failed to delete record')) return 'Não foi possível remover o registro.'
  return trimmed
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoFallback = 'realizar a operação',
): string {
  if (!error) return `Não foi possível ${acaoFallback}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomeLegivel = FIELD_LABELS_PT[campo] || campo
      const msgTraduzida = ERROR_MESSAGES_PT[mensagem] || mensagem
      return `${nomeLegivel}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoFallback}. Verifique os campos: ${detalhesCampos.join('; ')}`
    }

    const rawMsg = error.response?.message || error.message
    if (rawMsg) {
      const traduzida = traduzirMensagemTecnica(rawMsg)
      if (traduzida !== rawMsg) return traduzida
    }

    return `Não foi possível ${acaoFallback}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (msg.includes('Failed to update record')) return 'Não foi possível atualizar o registro.'
    if (msg.includes('Failed to create record')) return 'Não foi possível cadastrar o registro.'
    if (msg.includes('Failed to delete record')) return 'Não foi possível remover o registro.'
    if (msg.trim().length > 0) return msg
  }

  return `Não foi possível ${acaoFallback}. Tente novamente.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemTecnica(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomeLegivel = FIELD_LABELS_PT[campo] || campo
    const msgTrad = ERROR_MESSAGES_PT[msg] || msg
    return `${nomeLegivel}: ${msgTrad}`
  })
  if (msgs.length > 0) return msgs.join(' ')
  const rawMsg = error.response?.message || error.message
  return traduzirMensagemTecnica(rawMsg || 'Ocorreu um erro inesperado.')
}
