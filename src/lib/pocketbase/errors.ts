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
  cliente: 'Cliente',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  conta: 'Conta Bancária',
  status: 'Situação',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/invalid/i.test(m)) return 'formato inválido.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? ` ao ${acao.trim()}` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomeLegivel = NOMES_CAMPOS_PT[campo] || campo
      const msgTraduzida = traduzirMensagemCampo(mensagem)
      return `${nomeLegivel}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível${acaoTexto}. Verifique os campos: ${detalhesCampos.join('; ')}`
    }

    if (error.status === 400 || error.message?.includes('Failed to update record')) {
      return `Não foi possível${acaoTexto || ' atualizar o registro'}. Por favor, verifique os dados informados.`
    }

    if (error.status === 404) {
      return `Registro não encontrado${acaoTexto}.`
    }

    if (error.status === 403) {
      return 'Você não tem permissão para realizar esta operação.'
    }

    return error.message && !error.message.includes('Failed to')
      ? error.message
      : `Ocorreu uma falha na operação${acaoTexto}. Tente novamente.`
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado. Tente novamente.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemCampo).join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
