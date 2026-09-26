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
  vencimento: 'Vencimento',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  cliente_id: 'Cliente',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  numero_documento: 'Número do Documento',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'value must be positive.': 'deve ser um valor positivo.',
  'value must be positive': 'deve ser um valor positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
}

function traduzirMensagemTecnica(msg: string): string {
  if (!msg) return ''
  const trimmedLower = msg.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS[trimmedLower]) {
    return TRADUCOES_MENSAGENS[trimmedLower]
  }
  return msg
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoFallback = 'concluir a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomePt = NOMES_CAMPOS_PT[campo.toLowerCase()] || campo
      const msgPt = traduzirMensagemTecnica(mensagem)
      return `${nomePt}: ${msgPt}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoFallback}. ${detalhesCampos.join(' ')}`
    }

    if (
      error.response?.message &&
      error.response.message !== 'Failed to update record.' &&
      error.response.message !== 'Failed to create record.'
    ) {
      const traduzida = traduzirMensagemTecnica(error.response.message)
      return `Não foi possível ${acaoFallback}: ${traduzida}`
    }

    return `Não foi possível ${acaoFallback}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    const trimmed = error.message.trim()
    const trimmedLower = trimmed.toLowerCase()
    if (TRADUCOES_MENSAGENS[trimmedLower]) {
      return TRADUCOES_MENSAGENS[trimmedLower]
    }
    return trimmed || `Não foi possível ${acaoFallback}.`
  }

  return `Não foi possível ${acaoFallback}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const lower = error.message.trim().toLowerCase()
      if (TRADUCOES_MENSAGENS[lower]) {
        return TRADUCOES_MENSAGENS[lower]
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemTecnica).join(' ')
  }
  if (error.message) {
    const lower = error.message.trim().toLowerCase()
    if (TRADUCOES_MENSAGENS[lower]) {
      return TRADUCOES_MENSAGENS[lower]
    }
    return error.message
  }
  return 'Ocorreu um erro inesperado.'
}
