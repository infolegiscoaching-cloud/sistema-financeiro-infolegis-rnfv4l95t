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

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message && error.message.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

const MAPA_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  setor: 'Setor',
  origem: 'Origem / Subdivisão',
  curso: 'Curso',
  tipo_pagamento: 'Tipo de pagamento',
  status: 'Situação',
}

function traduzirMensagemValidacaoPt(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/invalid/i.test(m)) return 'inválido.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acao = 'executar a operação'): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)
    if (entries.length > 0) {
      const detalhes = entries
        .map(([campo, msg]) => {
          const nomePt = MAPA_CAMPOS_PT[campo] || campo
          return `${nomePt}: ${traduzirMensagemValidacaoPt(msg)}`
        })
        .join(' ')
      return `Não foi possível ${acao}. ${detalhes}`
    }

    if (error.status === 400) {
      return `Não foi possível ${acao}. Verifique os campos informados.`
    }
    if (error.status === 403) {
      return 'Você não possui permissão para executar esta ação.'
    }
    if (error.status === 404) {
      return 'Registro não encontrado.'
    }
  }

  if (error instanceof Error) {
    const msg = error.message
    if (msg.includes('Failed to update record')) {
      return `Não foi possível ${acao === 'atualizar' ? 'atualizar o registro.' : `${acao}.`}`
    }
    return msg
  }

  return `Ocorreu uma falha ao ${acao}. Tente novamente.`
}
