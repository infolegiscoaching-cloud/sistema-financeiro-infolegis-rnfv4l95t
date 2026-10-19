import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária/Caixa',
  setor: 'Setor',
  tipo: 'Tipo',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  endereco: 'Endereço',
  cidade: 'Cidade',
  estado: 'Estado',
  cep: 'CEP',
  numero: 'Número',
}

const MENSAGENS_DETALHE_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'is required': 'é obrigatório.',
  'is required.': 'é obrigatório.',
  'must be valid email': 'deve ser um e-mail válido.',
}

function traduzirMensagemIngles(msg: string): string {
  const limpo = String(msg || '').trim()
  if (!limpo) return ''
  if (limpo === 'Failed to update record.' || limpo === 'Failed to update record') {
    return 'Não foi possível atualizar o registro.'
  }
  if (limpo === 'Failed to create record.' || limpo === 'Failed to create record') {
    return 'Não foi possível criar o registro.'
  }
  if (limpo === 'Failed to delete record.' || limpo === 'Failed to delete record') {
    return 'Não foi possível excluir o registro.'
  }
  if (limpo === 'Something went wrong while processing your request.') {
    return 'Ocorreu um erro ao processar sua solicitação no servidor.'
  }
  return limpo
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

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []
    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
      const msgPt =
        MENSAGENS_DETALHE_PT[String(msg).trim().toLowerCase()] || traduzirMensagemIngles(msg)
      detalhes.push(`${nomeCampo}: ${msgPt}`)
    }

    if (detalhes.length > 0) {
      const prefixo = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''
      return `${prefixo}${detalhes.join(' ')}`
    }

    const rawMsg = error.response?.message || error.message
    if (rawMsg) {
      if (rawMsg.includes('Failed to update record')) {
        return acaoContexto
          ? `Não foi possível ${acaoContexto}.`
          : 'Não foi possível atualizar o registro.'
      }
      if (rawMsg.includes('Failed to create record')) {
        return acaoContexto
          ? `Não foi possível ${acaoContexto}.`
          : 'Não foi possível criar o registro.'
      }
      if (rawMsg.includes('Failed to delete record')) {
        return acaoContexto
          ? `Não foi possível ${acaoContexto}.`
          : 'Não foi possível excluir o registro.'
      }
      return traduzirMensagemIngles(rawMsg)
    }

    return acaoContexto
      ? `Não foi possível ${acaoContexto}.`
      : 'Ocorreu um erro na operação com o banco de dados.'
  }

  if (error instanceof Error) {
    if (
      error.message === 'Failed to update record.' ||
      error.message === 'Failed to update record'
    ) {
      return 'Não foi possível atualizar o registro.'
    }
    if (
      error.message === 'Failed to create record.' ||
      error.message === 'Failed to create record'
    ) {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  if (typeof error === 'string') {
    return traduzirMensagemIngles(error)
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'An unexpected error occurred.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.values(fieldErrors)
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  return traduzirMensagemIngles(
    error.response?.message || error.message || 'An unexpected error occurred.',
  )
}
