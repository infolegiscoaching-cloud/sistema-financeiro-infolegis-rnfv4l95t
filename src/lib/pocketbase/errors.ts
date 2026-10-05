import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  status: 'Status',
  data_vencimento: 'Data de Vencimento',
  data_emissao: 'Data de Emissão',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  forma_pagamento: 'Forma de Pagamento',
  meio_pagamento: 'Meio de Pagamento',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  saldo_restante: 'Saldo Restante',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'must be unique.': 'já está em uso e deve ser único.',
  'value must be positive.': 'o valor deve ser positivo.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar a requisição no servidor.',
}

export function traduzirMensagemTecnica(msg: string): string {
  const limpa = msg.trim().toLowerCase()
  for (const [en, pt] of Object.entries(TRADUCOES_MENSAGENS)) {
    if (limpa === en || limpa.includes(en)) {
      return pt
    }
  }
  return msg
}

export function extractFieldErrors(error: unknown): FieldErrors {
  if (!(error instanceof ClientResponseError)) return {}
  const data = error.response?.data || error.data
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
  if (error instanceof Error && error.message.trim() === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }

  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemTecnica(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }

  const fields = extractFieldErrors(error)
  const msgs = Object.entries(fields).map(([k, v]) => {
    const nomeCampo = TRADUCOES_CAMPOS[k] || k
    const detalhe = traduzirMensagemTecnica(v)
    return `${nomeCampo}: ${detalhe}`
  })

  if (msgs.length > 0) {
    return msgs.join('; ')
  }

  const rawMsg = error.response?.message || error.message
  if (rawMsg) {
    return traduzirMensagemTecnica(rawMsg)
  }

  return 'Ocorreu um erro inesperado ao comunicar com o servidor.'
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const contexto = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''

  if (error instanceof Error && error.message.trim() === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }

  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return `${contexto}Erro inesperado.`
  }

  const fields = extractFieldErrors(error)
  const itens: string[] = []
  for (const [campo, msg] of Object.entries(fields)) {
    const nomeAmigavel = TRADUCOES_CAMPOS[campo] || campo
    const msgTraduzida = traduzirMensagemTecnica(msg)
    itens.push(`${nomeAmigavel}: ${msgTraduzida}`)
  }

  if (itens.length > 0) {
    return `${contexto}${itens.join(' ')}`
  }

  const rawMsg = error.response?.message || error.message
  if (rawMsg) {
    const trad = traduzirMensagemTecnica(rawMsg)
    return `${contexto}${trad}`
  }

  return `${contexto}Verifique os dados informados.`
}
