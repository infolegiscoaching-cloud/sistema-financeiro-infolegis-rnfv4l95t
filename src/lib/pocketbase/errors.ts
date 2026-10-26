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
  setor: 'Setor',
  origem: 'Origem / Categoria',
  curso: 'Curso / Subdivisão',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária',
  tipo_pagamento: 'Forma de Pagamento',
  numero_documento: 'Número do Documento',
  status: 'Status',
  saldo_restante: 'Saldo Restante',
  valor_recebido: 'Valor Recebido',
  total_recebido: 'Total Recebido',
  historico_recebimentos: 'Histórico de Recebimentos',
}

export function traduzirMensagemTecnica(msg: string): string {
  if (!msg) return 'Ocorreu um erro inesperado.'
  const lower = msg.toLowerCase()
  if (lower.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower.includes('failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (lower.includes('failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }
  if (lower.includes('cannot be blank')) {
    return 'não pode ficar em branco.'
  }
  if (lower.includes('must be positive') || lower.includes('value must be positive')) {
    return 'deve ser um valor positivo.'
  }
  if (lower.includes('something went wrong')) {
    return 'Ocorreu um erro no servidor. Tente novamente.'
  }
  return msg
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record.')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomeAmigavel = NOMES_CAMPOS_PT[campo] || campo
    const msgTraduzida = traduzirMensagemTecnica(msg)
    return `${nomeAmigavel}: ${msgTraduzida}`
  })
  if (msgs.length > 0) return msgs.join(' ')
  return traduzirMensagemTecnica(error.message || 'Ocorreu um erro inesperado.')
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record.')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    if (typeof error === 'string') return error
    return `Não foi possível ${acaoContexto}.`
  }

  const fieldErrors = extractFieldErrors(error)
  const detalhes = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomeAmigavel = NOMES_CAMPOS_PT[campo] || campo
    const msgTraduzida = traduzirMensagemTecnica(msg)
    return `${nomeAmigavel}: ${msgTraduzida}`
  })

  if (detalhes.length > 0) {
    return `Não foi possível ${acaoContexto}. Verifique os seguintes campos: ${detalhes.join('; ')}`
  }

  const msgTecnica = error.response?.message || error.message
  if (msgTecnica && !msgTecnica.toLowerCase().includes('failed to')) {
    return traduzirMensagemTecnica(msgTecnica)
  }

  return `Não foi possível ${acaoContexto}. Ocorreu um erro ao processar a requisição.`
}
