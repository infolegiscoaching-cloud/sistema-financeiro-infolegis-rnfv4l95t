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
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária',
  setor: 'Setor',
  status: 'Status',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/invalid email/i.test(m)) return 'e-mail inválido.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fields = extractFieldErrors(error)
    const fieldEntries = Object.entries(fields)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, mensagem]) => {
          const nomeCampoPt = NOMES_CAMPOS_PT[campo] || campo
          const msgPt = traduzirMensagemValidacao(mensagem)
          return `${nomeCampoPt}: ${msgPt}`
        })
        .join(' ')
      return `Não foi possível ${acaoContexto}. ${detalhes}`
    }

    return `Não foi possível ${acaoContexto}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const m = error.message
    if (/failed to update record/i.test(m)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(m)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(m)) {
      return 'Não foi possível excluir o registro.'
    }
    return m
  }

  return `Não foi possível ${acaoContexto}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (/failed to update record/i.test(error.message)) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
