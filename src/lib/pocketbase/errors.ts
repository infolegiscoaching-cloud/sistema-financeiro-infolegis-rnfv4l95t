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
  valor_total: 'Valor Total',
  valor_recebido: 'Valor Recebido',
  data_vencimento: 'Data de Vencimento',
  data_competencia: 'Data de Competência',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  setor: 'Setor',
  subsetor: 'Subdivisão',
  categoria: 'Categoria',
  conta: 'Conta Bancária',
  tipo_pagamento: 'Forma de Pagamento',
  status: 'Status',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

function traduzirMensagemErroIngles(msg: string): string {
  const m = msg.trim()
  if (m === 'Cannot be blank.') return 'não pode ficar em branco.'
  if (m === 'Value must be positive.') return 'deve ser positivo.'
  if (m === 'Failed to update record.') return 'Não foi possível atualizar o registro.'
  if (m === 'Failed to create record.') return 'Não foi possível criar o registro.'
  if (m === 'Failed to delete record.') return 'Não foi possível excluir o registro.'
  if (m === 'Failed to authenticate.') return 'Falha na autenticação.'
  if (m.startsWith('Failed to update record')) return 'Não foi possível atualizar o registro.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
          const msgTraduzida = traduzirMensagemErroIngles(msg)
          return `${nomeCampo}: ${msgTraduzida}`
        })
        .join(' ')
      return prefixoAcao ? `${prefixoAcao}${detalhes}` : detalhes
    }

    if (error.message && error.message.includes('Failed to update record')) {
      return prefixoAcao
        ? `${prefixoAcao}Não foi possível atualizar o registro.`
        : 'Não foi possível atualizar o registro.'
    }
    if (error.message && error.message.includes('Failed to create record')) {
      return prefixoAcao
        ? `${prefixoAcao}Não foi possível criar o registro.`
        : 'Não foi possível criar o registro.'
    }
    if (error.message && error.message.includes('Failed to delete record')) {
      return prefixoAcao
        ? `${prefixoAcao}Não foi possível excluir o registro.`
        : 'Não foi possível excluir o registro.'
    }

    const msg = traduzirMensagemErroIngles(error.message || '')
    return prefixoAcao ? `${prefixoAcao}${msg}` : msg || 'Ocorreu um erro inesperado.'
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemErroIngles).join(' ')
  }
  return traduzirMensagemErroIngles(error.message || 'Ocorreu um erro inesperado.')
}
