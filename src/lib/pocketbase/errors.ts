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
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  setor: 'Setor',
  subsetor: 'Subsetor',
  fornecedor: 'Fornecedor',
  cliente: 'Cliente',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  status: 'Status',
  categoria: 'Categoria',
}

function traduzirMensagemCampo(msg: string): string {
  const m = (msg || '').trim()
  if (m.toLowerCase().includes('cannot be blank')) return 'não pode ficar em branco.'
  if (m.toLowerCase().includes('value must be positive')) return 'deve ser positivo.'
  if (m.toLowerCase().includes('must be a valid')) return 'formato inválido.'
  if (m.toLowerCase().includes('is not unique')) return 'já está cadastrado.'
  return m
}

export function formatarMensagemErroPt(error: unknown, contexto?: string): string {
  if (!error) return 'Ocorreu um erro inesperado.'

  if (typeof error === 'string') {
    if (error.includes('Failed to update record')) {
      return contexto ? `Não foi possível ${contexto}.` : 'Não foi possível atualizar o registro.'
    }
    return error
  }

  if (error instanceof ClientResponseError) {
    const data = (error.data?.data || error.response?.data || {}) as Record<
      string,
      { message?: string } | string
    >

    const campos = Object.keys(data)
    if (campos.length > 0) {
      const detalhes = campos
        .map((campo) => {
          const val = data[campo]
          const rawMsg = typeof val === 'string' ? val : val?.message || ''
          const nomePt = TRADUCOES_CAMPOS[campo] || campo
          const msgPt = traduzirMensagemCampo(rawMsg)
          return `${nomePt}: ${msgPt}`
        })
        .join(' ')

      const prefixo = contexto ? `Não foi possível ${contexto}: ` : 'Erro de validação: '
      return `${prefixo}${detalhes}`
    }

    if (error.status === 400 || error.response?.code === 400) {
      return contexto ? `Não foi possível ${contexto}.` : 'Não foi possível atualizar o registro.'
    }

    if (error.status === 404) {
      return 'Registro não encontrado.'
    }

    if (error.status === 403) {
      return 'Você não tem permissão para realizar esta operação.'
    }

    if (error.message && !error.message.includes('Failed to')) {
      return error.message
    }

    return contexto ? `Não foi possível ${contexto}.` : 'Não foi possível atualizar o registro.'
  }

  if (error instanceof Error) {
    if (
      error.message.includes('Failed to update record') ||
      error.message.includes('Failed to create')
    ) {
      return contexto ? `Não foi possível ${contexto}.` : 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message?.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'An unexpected error occurred.'
}
