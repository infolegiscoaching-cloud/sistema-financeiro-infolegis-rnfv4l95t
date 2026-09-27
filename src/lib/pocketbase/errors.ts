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
  data_pagamento: 'Data de Pagamento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  observacoes: 'Observações',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/failed to update record/i.test(m)) return 'não foi possível atualizar o registro.'
  if (/failed to create record/i.test(m)) return 'não foi possível criar o registro.'
  if (/failed to delete record/i.test(m)) return 'não foi possível excluir o registro.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors).map(([campo, erro]) => {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      return `${nomePt}: ${traduzirMensagemValidacao(erro)}`
    })

    const prefixo = acaoContexto
      ? `Não foi possível ${acaoContexto}.`
      : 'Não foi possível completar a operação.'

    if (detalhes.length > 0) {
      return `${prefixo} Motivo: ${detalhes.join('; ')}`
    }

    if (error.status === 404) {
      return `${prefixo} Registro não encontrado no servidor.`
    }
    if (error.status === 403 || error.status === 401) {
      return `${prefixo} Permissão insuficiente ou sessão expirada.`
    }
    return `${prefixo} ${traduzirMensagemValidacao(error.message)}`
  }

  if (error instanceof Error && error.message) {
    return error.message
  }

  return acaoContexto ? `Não foi possível ${acaoContexto}.` : 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }

  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0
    ? msgs.join(' ')
    : traduzirMensagemValidacao(error.message) || 'Ocorreu um erro inesperado.'
}
