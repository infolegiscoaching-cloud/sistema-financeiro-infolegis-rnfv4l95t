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
  setor: 'Setor',
  origem: 'Origem',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta',
  tipo_pagamento: 'Forma de Pagamento',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  password: 'Senha',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be valid/i.test(m)) return 'formato inválido.'
  if (/already exists|must be unique/i.test(m)) return 'já está cadastrado.'
  return m
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
    return `${nomeCampo}: ${traduzirMensagemCampo(msg)}`
  })
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (!error) return 'Ocorreu um erro inesperado.'

  const prefixoAcao = acaoContexto
    ? `Não foi possível ${acaoContexto}.`
    : 'Não foi possível atualizar o registro.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
      return `${nomeCampo}: ${traduzirMensagemCampo(msg)}`
    })

    if (detalhes.length > 0) {
      return `${prefixoAcao} ${detalhes.join(' ')}`
    }
    return prefixoAcao
  }

  if (error instanceof Error) {
    if (
      error.message === 'Failed to update record.' ||
      error.message === 'Failed to create record.'
    ) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return prefixoAcao
}
