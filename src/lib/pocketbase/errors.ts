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
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  meio_pagamento: 'Meio de Pagamento',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

const MENSAGENS_DETALHE_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'something went wrong while processing your request.':
    'ocorreu um erro ao processar a requisição.',
}

function traduzirMensagemIngles(rawMsg: string): string {
  const lower = rawMsg.trim().toLowerCase()
  if (lower === 'failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower === 'failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (lower === 'failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }
  if (lower === 'something went wrong while processing your request.') {
    return 'Ocorreu um erro ao processar a solicitação.'
  }
  return rawMsg
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''

  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data || error.data
    const fieldEntries = rawData && typeof rawData === 'object' ? Object.entries(rawData) : []

    const detalhes: string[] = []
    for (const [campo, val] of fieldEntries) {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      let detalheTexto = ''
      if (val && typeof val === 'object' && 'message' in val) {
        detalheTexto = String((val as { message: unknown }).message || '')
      } else if (typeof val === 'string') {
        detalheTexto = val
      }
      const detalheLower = detalheTexto.toLowerCase()
      const detalheTraduzido = MENSAGENS_DETALHE_PT[detalheLower] || detalheTexto
      if (detalheTraduzido) {
        detalhes.push(`${nomePt}: ${detalheTraduzido}`)
      }
    }

    if (detalhes.length > 0) {
      return `${prefixoAcao}${detalhes.join(' ')}`
    }

    const msgOriginal = error.response?.message || error.message
    if (msgOriginal) {
      const msgTraduzida = traduzirMensagemIngles(msgOriginal)
      if (msgTraduzida !== msgOriginal) {
        return prefixoAcao ? `${prefixoAcao}${msgTraduzida}` : msgTraduzida
      }
      return `${prefixoAcao}${msgTraduzida}`
    }

    return `${prefixoAcao}Ocorreu um erro na requisição.`
  }

  if (error instanceof Error) {
    const traduzido = traduzirMensagemIngles(error.message)
    if (traduzido !== error.message) {
      return traduzido
    }
    return error.message
  }

  return `${prefixoAcao}Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  return traduzirMensagemIngles(error.message || 'Ocorreu um erro inesperado.')
}
