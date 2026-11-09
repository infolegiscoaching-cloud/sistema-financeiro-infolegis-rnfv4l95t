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
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta de caixa',
  tipo_pagamento: 'Tipo de pagamento',
  setor: 'Setor',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
}

function traduzirDetalheCampo(msg: string): string {
  if (!msg) return 'campo inválido.'
  const lower = msg.toLowerCase()
  if (lower.includes('cannot be blank')) return 'não pode ficar em branco.'
  if (lower.includes('must be positive')) return 'deve ser um valor positivo.'
  if (lower.includes('must be valid') || lower.includes('invalid')) return 'formato inválido.'
  if (lower.includes('must be unique')) return 'já está cadastrado e precisa ser único.'
  return msg
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}. Tente novamente.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries
        .map(([campo, msg]) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          return `${nomePt}: ${traduzirDetalheCampo(msg)}`
        })
        .join('; ')
      return `Não foi possível ${acaoContexto}: ${detalhes}`
    }

    if (error.status === 0) {
      return 'Servidor indisponível ou problema de conexão com a internet. Verifique sua rede e tente novamente.'
    }
    if (error.status === 401 || error.status === 403) {
      return 'Acesso não autorizado para esta operação.'
    }
    if (error.status === 404) {
      return 'Registro não encontrado no banco de dados.'
    }
    return `Não foi possível ${acaoContexto}. Ocorreu uma inconsistência no servidor.`
  }

  const rawMsg = error instanceof Error ? error.message : String(error)
  if (rawMsg.includes('Failed to update record') || rawMsg.includes('Failed to create record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return rawMsg || `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (
        error.message.includes('Failed to update record') ||
        error.message.includes('Failed to create record')
      ) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirDetalheCampo).join(' ')
  }
  if (
    error.message.includes('Failed to update record') ||
    error.message.includes('Failed to create record')
  ) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado no servidor.'
}
