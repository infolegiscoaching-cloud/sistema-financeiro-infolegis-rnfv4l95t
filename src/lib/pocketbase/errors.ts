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
  cliente: 'Cliente',
  setor: 'Setor',
  origem: 'Origem / Subdivisão',
  tipo_pagamento: 'Tipo de Pagamento',
  conta: 'Conta Bancária',
  status: 'Situação',
  data_recebimento: 'Data de Recebimento',
  numero_documento: 'Número do Documento',
}

const TRADUCOES_MENSAGENS_CAMPO: Record<string, string> = {
  'cannot be blank': 'não pode ficar em branco.',
  'cannot be blank.': 'não pode ficar em branco.',
  'is required': 'é obrigatório.',
  'is required.': 'é obrigatório.',
  'value must be positive': 'deve ser um valor positivo.',
  'value must be positive.': 'deve ser um valor positivo.',
  'must be greater than 0': 'deve ser maior que zero.',
  'must be greater than 0.': 'deve ser maior que zero.',
}

function traduzirMensagemDetalhe(campo: string, msg: string): string {
  const nomeAmigavel = TRADUCOES_CAMPOS[campo] || campo
  const msgLower = (msg || '').trim().toLowerCase()
  const traducao = TRADUCOES_MENSAGENS_CAMPO[msgLower] || msg
  return `${nomeAmigavel}: ${traducao}`
}

export function formatarMensagemErroPt(error: unknown, acaoFallback = 'salvar o registro'): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors).map(([campo, msg]) =>
      traduzirMensagemDetalhe(campo, msg),
    )

    if (detalhes.length > 0) {
      return `Não foi possível ${acaoFallback}. Verifique os campos: ${detalhes.join('; ')}`
    }

    const rawMessage = (error.message || '').trim()
    if (
      rawMessage.toLowerCase().includes('failed to update record') ||
      rawMessage.toLowerCase().includes('failed to create record')
    ) {
      return `Não foi possível ${acaoFallback}. Ocorreu uma inconsistência nos dados enviados.`
    }

    return `Não foi possível ${acaoFallback}: ${rawMessage || 'Erro desconhecido da base de dados.'}`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    if (raw.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (raw.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível cadastrar o registro.'
    }
    return raw
  }

  return `Não foi possível ${acaoFallback}. Tente novamente mais tarde.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) return msgs.join(' ')
    const raw = error.message || ''
    if (raw.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (raw.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível cadastrar o registro.'
    }
    return raw || 'Ocorreu um erro inesperado.'
  }

  if (error instanceof Error) {
    const raw = error.message
    if (raw.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (raw.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível cadastrar o registro.'
    }
    return raw
  }

  return 'Ocorreu um erro inesperado.'
}
