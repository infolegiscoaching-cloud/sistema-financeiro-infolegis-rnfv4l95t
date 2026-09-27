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
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be unique/i.test(m)) return 'já está cadastrado.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/invalid/i.test(m)) return 'está inválido.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomeCampo = NOMES_CAMPOS_PT[campo.toLowerCase()] || campo
      detalhes.push(`${nomeCampo}: ${traduzirMensagemCampo(msg)}`)
    }

    const prefixo = acaoContexto
      ? `Não foi possível ${acaoContexto}.`
      : 'Erro ao processar a operação.'
    if (detalhes.length > 0) {
      return `${prefixo} ${detalhes.join(' ')}`
    }

    if (error.status === 404) {
      return acaoContexto
        ? `Não foi possível ${acaoContexto}: registro não encontrado.`
        : 'Registro não encontrado.'
    }

    if (error.status === 403) {
      return 'Você não tem permissão para realizar esta operação.'
    }

    return prefixo
  }

  if (error instanceof Error) {
    if (/failed to update record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(error.message)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(error.message)) {
      return 'Não foi possível remover o registro.'
    }
    return error.message
  }

  return acaoContexto ? `Não foi possível ${acaoContexto}.` : 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && /failed to update record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
