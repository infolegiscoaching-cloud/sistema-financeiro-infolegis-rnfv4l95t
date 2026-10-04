import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  forma_pagamento: 'Forma de Pagamento',
  status: 'Status',
  email: 'E-mail',
  password: 'Senha',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemValidacao(mensagemOriginal: string): string {
  const msgLower = (mensagemOriginal || '').toLowerCase().trim()
  if (msgLower.includes('cannot be blank') || msgLower.includes('must not be empty')) {
    return 'não pode ficar em branco.'
  }
  if (msgLower.includes('must be positive') || msgLower.includes('value must be positive')) {
    return 'deve ser um valor positivo.'
  }
  if (msgLower.includes('invalid') || msgLower.includes('is invalid')) {
    return 'contém valor inválido.'
  }
  if (msgLower.includes('unique') || msgLower.includes('already exists')) {
    return 'já está em uso no sistema.'
  }
  return mensagemOriginal
}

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

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'processar a operação',
): string {
  if (error instanceof ClientResponseError) {
    const rawData = (error.response?.data || error.data) as Record<string, any> | undefined
    const detalhesCampos: string[] = []

    if (rawData && typeof rawData === 'object') {
      for (const [campo, item] of Object.entries(rawData)) {
        const msgRaw =
          typeof item === 'object' && item?.message
            ? item.message
            : typeof item === 'string'
              ? item
              : ''
        if (msgRaw) {
          const nomeCampoPt = NOMES_CAMPOS_PT[campo] || campo
          const traduzida = traduzirMensagemValidacao(msgRaw)
          detalhesCampos.push(`${nomeCampoPt}: ${traduzida}`)
        }
      }
    }

    const prefixo = `Não foi possível ${acaoContexto}`
    if (detalhesCampos.length > 0) {
      return `${prefixo}: ${detalhesCampos.join(', ')}`
    }

    if (error.status === 404) {
      return `${prefixo}: registro não encontrado ou já excluído.`
    }
    if (error.status === 403 || error.status === 401) {
      return `${prefixo}: você não possui permissão para esta ação.`
    }

    return `${prefixo}. Verifique os dados informados e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    if (msg.includes('Failed to update record') || msg.includes('Failed to create record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return msg || 'Ocorreu um erro inesperado ao processar a operação.'
  }

  return 'Ocorreu um erro inesperado ao processar a operação.'
}

export function getErrorMessage(error: unknown): string {
  if (
    error instanceof Error &&
    (error.message.includes('Failed to update record') ||
      error.message.includes('Failed to create record'))
  ) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
