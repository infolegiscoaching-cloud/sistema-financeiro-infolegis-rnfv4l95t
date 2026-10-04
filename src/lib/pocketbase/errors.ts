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
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  status: 'Status',
  email: 'E-mail',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be a valid email/i.test(m)) return 'deve ser um e-mail válido.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acaoTexto = 'executar a operação'): string {
  if (!error) return `Não foi possível ${acaoTexto}.`

  // Se for erro com texto em inglês genérico do PocketBase
  const rawMsg = error instanceof Error ? error.message : typeof error === 'string' ? error : ''

  if (rawMsg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (rawMsg === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      const msgPt = traduzirMensagemCampo(msg)
      detalhes.push(`${nomePt}: ${msgPt}`)
    }

    if (detalhes.length > 0) {
      return `Não foi possível ${acaoTexto}. Verifique os campos: ${detalhes.join('; ')}`
    }

    if (error.response?.message) {
      const respMsg = error.response.message
      if (respMsg === 'Failed to update record.') {
        return `Não foi possível ${acaoTexto}. O registro não pôde ser atualizado.`
      }
      if (respMsg === 'Failed to create record.') {
        return `Não foi possível ${acaoTexto}. O registro não pôde ser criado.`
      }
      return `Não foi possível ${acaoTexto}: ${respMsg}`
    }

    return `Não foi possível ${acaoTexto}. Erro HTTP ${error.status || ''}.`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoTexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
