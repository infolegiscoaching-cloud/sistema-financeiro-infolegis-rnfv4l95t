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
  conta: 'Conta Bancária',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  status: 'Status',
  forma_quitacao: 'Forma de Quitação',
  tipo_lancamento: 'Tipo de Lançamento',
  tipo_saida: 'Tipo de Saída',
  tipo_pagamento: 'Tipo de Pagamento',
}

function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/must be unique/i.test(m)) return 'já está em uso e deve ser único.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'executar a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, erro]) => {
      const nomeAmigavel = NOMES_CAMPOS_PT[campo] || campo
      return `${nomeAmigavel}: ${traduzirMensagemValidacao(erro)}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoContexto}. ${detalhesCampos.join(' ')}`
    }

    if (error.status === 404) {
      return `Registro não encontrado ao tentar ${acaoContexto}.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Você não tem permissão para ${acaoContexto}.`
    }

    return `Não foi possível ${acaoContexto}. Tente novamente.`
  }

  if (error instanceof Error) {
    const raw = error.message
    if (/failed to update record/i.test(raw)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(raw)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(raw)) {
      return 'Não foi possível excluir o registro.'
    }
    if (/an unexpected error occurred/i.test(raw)) {
      return `Ocorreu um erro inesperado ao tentar ${acaoContexto}.`
    }
    return raw
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && /failed to update record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && /failed to create record/i.test(error.message)) {
    return 'Não foi possível criar o registro.'
  }
  if (error instanceof Error && /failed to delete record/i.test(error.message)) {
    return 'Não foi possível excluir o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemValidacao).join(' ')
  }
  const rawMsg = error.message || ''
  if (/failed to update record/i.test(rawMsg)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (/failed to create record/i.test(rawMsg)) {
    return 'Não foi possível criar o registro.'
  }
  return rawMsg || 'Ocorreu um erro inesperado.'
}
