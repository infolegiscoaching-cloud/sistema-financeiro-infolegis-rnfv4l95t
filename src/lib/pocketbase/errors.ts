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

const MAPA_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  subdivisoes: 'Subdivisões',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  ordem: 'Ordem',
  cor: 'Cor',
  ativo: 'Status Ativo',
}

function traduzirMensagemIngles(rawMsg: string): string {
  const m = rawMsg.trim()
  if (m.toLowerCase().includes('cannot be blank')) {
    return 'é obrigatório e não pode ficar em branco.'
  }
  if (m.toLowerCase().includes('value must be positive')) {
    return 'deve ser um valor positivo.'
  }
  if (m.toLowerCase().includes('must be unique')) {
    return 'já está em uso e precisa ser único.'
  }
  if (m.toLowerCase().includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (m.toLowerCase().includes('failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (m.toLowerCase().includes('failed to delete record')) {
    return 'Não foi possível remover o registro.'
  }
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'processar a operação',
): string {
  if (!error) return 'Ocorreu um erro inesperado.'

  // Se for erro bruto em string ou Error genérico
  if (!(error instanceof ClientResponseError)) {
    const rawMsg = error instanceof Error ? error.message : String(error)
    if (rawMsg.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (rawMsg.includes('Failed to create record')) {
      return 'Não foi possível cadastrar o registro.'
    }
    if (rawMsg.includes('Failed to delete record')) {
      return 'Não foi possível remover o registro.'
    }
    return rawMsg || `Não foi possível ${acaoContexto}.`
  }

  // Se o PocketBase retornou erros por campo
  const fieldErrors = extractFieldErrors(error)
  const fieldKeys = Object.keys(fieldErrors)

  if (fieldKeys.length > 0) {
    const detalhes = fieldKeys.map((key) => {
      const nomeLegivel = MAPA_CAMPOS_PT[key] || key
      const detalheOriginal = fieldErrors[key] || ''
      const detalhePt = traduzirMensagemIngles(detalheOriginal)
      return `${nomeLegivel}: ${detalhePt}`
    })
    return `Não foi possível ${acaoContexto}. Verifique os seguintes campos: ${detalhes.join('; ')}`
  }

  // Sem campos específicos no response.data
  const rawMsg = error.response?.message || error.message || ''
  if (rawMsg.includes('Failed to update record')) {
    return `Não foi possível ${acaoContexto}. O registro não pôde ser atualizado no banco de dados.`
  }
  if (rawMsg.includes('Failed to create record')) {
    return `Não foi possível ${acaoContexto}. O registro não pôde ser gravado no banco de dados.`
  }
  if (rawMsg.includes('Failed to delete record')) {
    return `Não foi possível ${acaoContexto}. O registro não pôde ser excluído do banco de dados.`
  }

  if (error.status === 400) {
    return `Dados inválidos ao ${acaoContexto}. Por favor, confira os dados informados e tente novamente.`
  }
  if (error.status === 403 || error.status === 401) {
    return 'Você não tem permissão para realizar esta operação ou sua sessão expirou.'
  }
  if (error.status === 404) {
    return 'O registro solicitado não foi encontrado no sistema.'
  }

  return rawMsg ? traduzirMensagemIngles(rawMsg) : `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      if (error.message.includes('Failed to create record')) {
        return 'Não foi possível cadastrar o registro.'
      }
      if (error.message.includes('Failed to delete record')) {
        return 'Não foi possível remover o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  const raw = error.message || ''
  if (raw.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (raw.includes('Failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (raw.includes('Failed to delete record')) {
    return 'Não foi possível remover o registro.'
  }
  return raw || 'Ocorreu um erro inesperado.'
}
