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
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  conta_bancaria: 'Conta Bancária',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

function traduzirDetalheErro(mensagem: string): string {
  if (!mensagem) return 'inválido.'
  const lower = mensagem.toLowerCase()
  if (lower.includes('cannot be blank') || lower.includes('required')) {
    return 'não pode ficar em branco.'
  }
  if (lower.includes('must be positive') || lower.includes('positive')) {
    return 'deve ser um valor positivo.'
  }
  if (lower.includes('must be valid') || lower.includes('invalid')) {
    return 'é inválido.'
  }
  if (lower.includes('already exists') || lower.includes('unique')) {
    return 'já está em uso cadastrado.'
  }
  return mensagem
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixo = acaoContexto
    ? `Não foi possível ${acaoContexto}: `
    : 'Não foi possível concluir a ação: '

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const campos = Object.entries(fieldErrors)
    if (campos.length > 0) {
      const detalhes = campos
        .map(([campo, msg]) => {
          const nomeCampoPt = NOMES_CAMPOS_PT[campo] || campo
          return `${nomeCampoPt}: ${traduzirDetalheErro(msg)}`
        })
        .join('; ')
      return `${prefixo}${detalhes}`
    }

    const msgOriginal = error.message || ''
    if (msgOriginal.includes('Failed to update record')) {
      return `${prefixo}Não foi possível atualizar o registro.`
    }
    if (msgOriginal.includes('Failed to create record')) {
      return `${prefixo}Não foi possível criar o registro.`
    }
    if (msgOriginal.includes('Failed to delete record')) {
      return `${prefixo}Não foi possível excluir o registro.`
    }
    if (msgOriginal) {
      return `${prefixo}${msgOriginal}`
    }
    return `${prefixo}Erro de comunicação com o servidor.`
  }

  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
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
    return msgs.join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
