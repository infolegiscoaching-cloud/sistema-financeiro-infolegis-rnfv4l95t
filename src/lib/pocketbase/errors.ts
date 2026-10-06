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
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  origem: 'Origem',
  status: 'Status',
  tipo_pessoa: 'Tipo de Pessoa (PJ/PF)',
  numero_documento: 'Número do Documento',
  banco: 'Banco',
  conta: 'Conta Bancária',
  forma_pagamento: 'Forma de Pagamento',
  valor_pago: 'Valor Pago',
  valor_recebido: 'Valor Recebido',
  saldo_restante: 'Saldo Restante',
  destino: 'Destino',
  data: 'Data',
  responsavel: 'Responsável',
}

const TRADUCAO_MENSAGENS_COMUNS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor precisa ser positivo.',
  'value must be positive': 'o valor precisa ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to create record': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
}

function traduzirMensagemIngles(msg: string): string {
  const normalizada = msg.trim().toLowerCase()
  if (TRADUCAO_MENSAGENS_COMUNS[normalizada]) {
    return TRADUCAO_MENSAGENS_COMUNS[normalizada]
  }
  return msg
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acao = acaoContexto ? acaoContexto.trim() : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((campo) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          const msgPt = traduzirMensagemIngles(fieldErrors[campo])
          return `${nomePt}: ${msgPt}`
        })
        .join('; ')

      if (acao) {
        return `Não foi possível ${acao}. ${detalhes}`
      }
      return detalhes
    }

    const rawMsg = error.response?.message || error.message || ''
    const rawLower = rawMsg.toLowerCase()
    if (rawLower.includes('failed to update record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível atualizar o registro.'
    }
    if (rawLower.includes('failed to create record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível criar o registro.'
    }
    if (rawLower.includes('failed to delete record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível excluir o registro.'
    }
    if (rawMsg) {
      return acao
        ? `Não foi possível ${acao}: ${traduzirMensagemIngles(rawMsg)}`
        : traduzirMensagemIngles(rawMsg)
    }

    return acao
      ? `Não foi possível ${acao}. Ocorreu um erro inesperado.`
      : 'Ocorreu um erro inesperado.'
  }

  if (error instanceof Error) {
    const rawLower = error.message.toLowerCase()
    if (rawLower.includes('failed to update record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível atualizar o registro.'
    }
    if (rawLower.includes('failed to create record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível criar o registro.'
    }
    if (rawLower.includes('failed to delete record')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível excluir o registro.'
    }
    return error.message
  }

  return acao
    ? `Não foi possível ${acao}. Ocorreu um erro inesperado.`
    : 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const rawLower = error.message.toLowerCase()
      if (rawLower.includes('failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      if (rawLower.includes('failed to create record')) {
        return 'Não foi possível criar o registro.'
      }
      if (rawLower.includes('failed to delete record')) {
        return 'Não foi possível excluir o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  const raw = error.message || 'Ocorreu um erro inesperado.'
  return traduzirMensagemIngles(raw)
}
