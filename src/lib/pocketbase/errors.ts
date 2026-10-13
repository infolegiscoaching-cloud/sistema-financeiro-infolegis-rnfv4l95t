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

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  origem: 'Subdivisão',
  conta: 'Conta bancária',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Missing required value.': 'é obrigatório.',
  'Value must be unique.': 'já está cadastrado e deve ser único.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'The request was cancelled.': 'A requisição foi cancelada.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
}

function traduzirMensagemIngles(msg: string): string {
  if (!msg) return ''
  if (TRADUCOES_MENSAGENS[msg]) return TRADUCOES_MENSAGENS[msg]
  if (msg.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (msg.includes('Failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  return msg
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeCampoPt = TRADUCOES_CAMPOS[campo] || campo
      const msgPt = traduzirMensagemIngles(msg)
      return `${nomeCampoPt}: ${msgPt}`
    })

    if (detalhesCampos.length > 0) {
      return `${prefixoAcao}${detalhesCampos.join(' ')}`.trim()
    }

    const msgOriginal = error.message || ''
    const msgTraduzida = traduzirMensagemIngles(msgOriginal)
    if (msgTraduzida && msgTraduzida !== msgOriginal) {
      return msgTraduzida
    }

    if (prefixoAcao) {
      return `${prefixoAcao}Verifique os dados e tente novamente.`.trim()
    }
  }

  if (error instanceof Error) {
    const traduzido = traduzirMensagemIngles(error.message)
    if (traduzido !== error.message) {
      return traduzido
    }
    return error.message
  }

  if (typeof error === 'string') {
    const traduzido = traduzirMensagemIngles(error)
    return traduzido
  }

  return `${prefixoAcao}Ocorreu um erro inesperado.`.trim()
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
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  return traduzirMensagemIngles(error.message) || 'Ocorreu um erro inesperado.'
}
