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

const DICIONARIO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária',
  tipo_pagamento: 'Forma de Pagamento',
  forma_pagamento: 'Forma de Pagamento',
  origem: 'Origem',
  setor: 'Setor',
  tipo_pessoa: 'Tipo de Pessoa (PJ / PF)',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoPadrao = acaoContexto ? `Não foi possível ${acaoContexto}.` : 'Ocorreu um erro.'

  if (error instanceof ClientResponseError) {
    const rawMsg = error.response?.message || error.message || ''
    const fieldMap = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldMap)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries.map(([campo, msg]) => {
        const campoFormatado = DICIONARIO_CAMPOS_PT[campo] || campo
        const msgFormatada = TRADUCOES_MENSAGENS_COMUNS[msg.toLowerCase()] || msg
        return `${campoFormatado}: ${msgFormatada}`
      })
      return `${prefixoPadrao} ${detalhes.join(' ')}`
    }

    const traduzida = TRADUCOES_MENSAGENS_COMUNS[rawMsg.trim().toLowerCase()]
    if (traduzida) {
      return traduzida
    }

    if (rawMsg && !rawMsg.toLowerCase().includes('failed to')) {
      return `${prefixoPadrao} ${rawMsg}`
    }

    return prefixoPadrao
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    const traduzida = TRADUCOES_MENSAGENS_COMUNS[msg.toLowerCase()]
    if (traduzida) {
      return traduzida
    }
    return msg || prefixoPadrao
  }

  return prefixoPadrao
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const msg = error.message.trim()
      const traduzida = TRADUCOES_MENSAGENS_COMUNS[msg.toLowerCase()]
      return traduzida || msg
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  const rawMsg = error.message || ''
  const traduzida = TRADUCOES_MENSAGENS_COMUNS[rawMsg.trim().toLowerCase()]
  return traduzida || rawMsg || 'Ocorreu um erro inesperado.'
}
