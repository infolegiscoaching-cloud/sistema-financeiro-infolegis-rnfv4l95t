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
  vencimento: 'Data de Vencimento',
  data_vencimento: 'Data de Vencimento',
  cliente_id: 'Cliente',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  conta_bancaria: 'Conta Bancária',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be unique|already exists/i.test(m)) return 'já cadastrado.'
  if (/invalid email/i.test(m)) return 'formato de e-mail inválido.'
  return m
}

export function formatarMensagemErroPt(error: unknown, contextoAcao?: string): string {
  const acao = contextoAcao ? contextoAcao.trim() : 'realizar a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const nomePt = NOMES_CAMPOS_PT[k] || k
          const detalhe = traduzirMensagemCampo(fieldErrors[k])
          return `${nomePt}: ${detalhe}`
        })
        .join('; ')
      return `Não foi possível ${acao}. ${detalhes}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acao}: registro não encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acao}: permissão negada.`
    }

    return `Não foi possível ${acao}. Por favor, tente novamente.`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    if (/failed to update record/i.test(raw)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(raw)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(raw)) {
      return 'Não foi possível excluir o registro.'
    }
    return raw || `Não foi possível ${acao}.`
  }

  return `Não foi possível ${acao}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const raw = error.message.trim()
      if (/failed to update record/i.test(raw)) {
        return 'Não foi possível atualizar o registro.'
      }
      return raw || 'Ocorreu um erro inesperado.'
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : 'Não foi possível atualizar o registro.'
}
