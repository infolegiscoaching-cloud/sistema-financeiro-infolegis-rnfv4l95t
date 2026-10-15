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
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      if (error.message === 'Failed to create record.') {
        return 'Não foi possível criar o registro.'
      }
      if (error.message === 'Failed to delete record.') {
        return 'Não foi possível remover o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado'
  }
  const rawMsg = error.response?.message || error.message
  if (rawMsg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (rawMsg === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (rawMsg === 'Failed to delete record.') {
    return 'Não foi possível remover o registro.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : rawMsg || 'Ocorreu um erro inesperado'
}

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  nome: 'Nome',
  documento: 'Documento',
  cpf_cnpj: 'CPF/CNPJ',
  cnpj: 'CNPJ',
  cpf: 'CPF',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  subdivisao: 'Subdivisão',
  setor: 'Setor',
  email: 'E-mail',
  telefone: 'Telefone',
}

const MENSAGENS_VALIDACAO_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser um valor positivo.',
  'value must be unique.': 'já está em uso.',
  'invalid email.': 'e-mail inválido.',
}

/**
 * Formata mensagens de erro técnicas do PocketBase ou genéricas para português claro
 */
export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acao = acaoContexto ? ` ${acaoContexto}` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomePt = NOMES_CAMPOS_PT[campo.toLowerCase()] || campo
      const msgLower = (msg || '').toLowerCase()
      const traduzida = MENSAGENS_VALIDACAO_PT[msgLower] || msg
      detalhes.push(`${nomePt}: ${traduzida}`)
    }

    if (detalhes.length > 0) {
      return `Não foi possível${acao}. Verifique os campos: ${detalhes.join('; ')}`
    }

    const raw = error.response?.message || error.message
    if (raw && !raw.includes('Failed to')) {
      return raw
    }
    return `Não foi possível${acao}. Verifique as permissões ou os dados informados.`
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    if (error.message === 'Failed to delete record.') {
      return 'Não foi possível excluir o registro.'
    }
    return error.message
  }

  return `Não foi possível${acao}. Erro inesperado.`
}
