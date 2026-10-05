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

const TRADUCAO_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  conta_bancaria: 'Conta Bancária',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
}

const TRADUCAO_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'invalid value.': 'valor inválido.',
  'something went wrong while processing your request.':
    'ocorreu um erro ao processar sua solicitação.',
  'failed to create record.': 'Não foi possível cadastrar o registro.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível remover o registro.',
  "the requested resource wasn't found.": 'O registro solicitado não foi encontrado.',
}

function traduzirMensagemIngles(texto: string): string {
  if (!texto) return ''
  const minusculo = texto.trim().toLowerCase()
  if (TRADUCAO_MENSAGENS[minusculo]) {
    return TRADUCAO_MENSAGENS[minusculo]
  }
  if (minusculo.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (minusculo.includes('failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (minusculo.includes('failed to delete record')) {
    return 'Não foi possível remover o registro.'
  }
  return texto
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixo = acaoContexto
    ? `Não foi possível ${acaoContexto}.`
    : 'Ocorreu um erro na operação.'

  if (!error) return prefixo

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomePt = TRADUCAO_CAMPOS[campo] || campo
          const msgPt = traduzirMensagemIngles(msg)
          return `${nomePt}: ${msgPt}`
        })
        .join(' ')
      return `${prefixo} ${detalhes}`
    }

    const rawMsg = error.response?.message || error.message || ''
    const msgTraduzida = traduzirMensagemIngles(rawMsg)
    if (msgTraduzida && msgTraduzida !== rawMsg) {
      return msgTraduzida
    }
    if (msgTraduzida && !msgTraduzida.toLowerCase().includes('failed to')) {
      return `${prefixo} ${msgTraduzida}`
    }
    return prefixo
  }

  if (error instanceof Error) {
    const raw = error.message || ''
    const traduzida = traduzirMensagemIngles(raw)
    return traduzida || prefixo
  }

  if (typeof error === 'string') {
    return traduzirMensagemIngles(error) || prefixo
  }

  return prefixo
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
  const raw = error.message || 'Ocorreu um erro inesperado.'
  return traduzirMensagemIngles(raw)
}
