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
  data: 'Data',
  data_vencimento: 'Data de Vencimento',
  cliente_id: 'Cliente',
  nome_cliente: 'Nome do Cliente',
  tipo_pagamento: 'Tipo de Pagamento',
  status: 'Status',
  setor: 'Setor',
}

function traduzirMensagemCampo(msg: string): string {
  if (!msg) return 'campo inválido.'
  const m = msg.toLowerCase().trim()
  if (m.includes('cannot be blank') || m.includes('required')) {
    return 'não pode ficar em branco.'
  }
  if (m.includes('must be positive') || m.includes('positive')) {
    return 'deve ser um valor positivo.'
  }
  if (m.includes('invalid')) {
    return 'valor inválido.'
  }
  return msg
}

export function formatarMensagemErroPt(error: unknown, acao = 'processar'): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      return `${nomePt}: ${traduzirMensagemCampo(msg)}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acao}. ${detalhesCampos.join(' ')}`
    }

    if (error.status === 400) {
      return `Não foi possível ${acao}. Os dados informados são inválidos ou incompletos.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acao}. Você não tem permissão para realizar esta operação.`
    }
    if (error.status === 404) {
      return `Não foi possível ${acao}. O registro não foi encontrado.`
    }
    return `Não foi possível ${acao}. Ocorreu uma falha no servidor.`
  }

  if (error instanceof Error) {
    if (
      error.message.includes('Failed to update record') ||
      error.message.includes('Failed to create record')
    ) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acao}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
