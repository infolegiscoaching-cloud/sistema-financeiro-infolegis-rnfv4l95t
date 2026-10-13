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
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  origem: 'Origem',
  status: 'Situação',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  turma: 'Turma',
  tipo: 'Tipo',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'the request was autocancelled': 'Requisição cancelada.',
}

function traduzirDetalheErro(mensagem: string): string {
  const normalizada = mensagem.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS_COMUNS[normalizada]) {
    return TRADUCOES_MENSAGENS_COMUNS[normalizada]
  }
  return mensagem
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries
        .map(([campo, msg]) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          const detalhePt = traduzirDetalheErro(msg)
          return `${nomePt}: ${detalhePt}`
        })
        .join('; ')

      if (acaoContexto) {
        return `Não foi possível ${acaoContexto}. Verifique os campos: ${detalhes}`
      }
      return `Verifique os campos: ${detalhes}`
    }

    if (error.status === 404) {
      return acaoContexto
        ? `Não foi possível ${acaoContexto}: registro não encontrado.`
        : 'Registro não encontrado.'
    }
    if (error.status === 403) {
      return acaoContexto
        ? `Não foi possível ${acaoContexto}: permissão insuficiente.`
        : 'Permissão insuficiente para esta ação.'
    }

    if (acaoContexto) {
      return `Não foi possível ${acaoContexto}. Tente novamente.`
    }
    return 'Não foi possível completar a operação no banco de dados.'
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    const msgLower = msg.toLowerCase()

    if (TRADUCOES_MENSAGENS_COMUNS[msgLower]) {
      return TRADUCOES_MENSAGENS_COMUNS[msgLower]
    }

    if (msg.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (msg.includes('Failed to delete record')) {
      return 'Não foi possível excluir o registro.'
    }

    return msg
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    const rawLower = error.trim().toLowerCase()
    if (TRADUCOES_MENSAGENS_COMUNS[rawLower]) {
      return TRADUCOES_MENSAGENS_COMUNS[rawLower]
    }
    return error
  }

  if (acaoContexto) {
    return `Não foi possível ${acaoContexto}. Ocorreu um erro inesperado.`
  }
  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const msgLower = error.message.trim().toLowerCase()
      if (TRADUCOES_MENSAGENS_COMUNS[msgLower]) {
        return TRADUCOES_MENSAGENS_COMUNS[msgLower]
      }
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirDetalheErro).join(' ')
  }
  const rawMsg = error.message || ''
  const rawLower = rawMsg.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS_COMUNS[rawLower]) {
    return TRADUCOES_MENSAGENS_COMUNS[rawLower]
  }
  return rawMsg || 'Ocorreu um erro inesperado.'
}
