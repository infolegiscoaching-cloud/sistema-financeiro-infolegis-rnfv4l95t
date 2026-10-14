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
  data_competencia: 'Data de Competência',
  status: 'Status',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  forma_pagamento: 'Forma de Pagamento',
  conta_bancaria: 'Conta Bancária',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to create record': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
}

function traduzirMensagemTecnica(msg: string): string {
  const normalizada = msg.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS_PT[normalizada]) {
    return TRADUCOES_MENSAGENS_PT[normalizada]
  }
  return msg
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys.map((campo) => {
        const rotulo = NOMES_CAMPOS_PT[campo] || campo
        const detalhe = traduzirMensagemTecnica(fieldErrors[campo])
        return `${rotulo}: ${detalhe}`
      })
      return `Não foi possível ${acaoContexto}. ${detalhes.join('; ')}`
    }

    if (error.response?.message) {
      const traduzida = traduzirMensagemTecnica(error.response.message)
      if (traduzida !== error.response.message) {
        return traduzida
      }
    }

    if (error.message) {
      const traduzida = traduzirMensagemTecnica(error.message)
      if (traduzida !== error.message) {
        return traduzida
      }
    }

    return `Não foi possível ${acaoContexto}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    const traduzida = traduzirMensagemTecnica(raw)
    if (traduzida !== raw) {
      return traduzida
    }
    return raw || `Não foi possível ${acaoContexto}.`
  }

  return `Não foi possível ${acaoContexto}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const traduzida = traduzirMensagemTecnica(error.message)
      return traduzida || error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemTecnica).join(' ')
  }
  const rawMsg = error.response?.message || error.message
  return traduzirMensagemTecnica(rawMsg) || 'Ocorreu um erro inesperado.'
}
