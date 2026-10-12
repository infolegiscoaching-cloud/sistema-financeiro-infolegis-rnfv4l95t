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

const MAPEAMENTO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_competencia: 'Data de Competência',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  setor: 'Setor',
  status: 'Status',
  email: 'E-mail',
  nome: 'Nome',
  telefone: 'Telefone',
  documento: 'Documento (CPF/CNPJ)',
}

function traduzirMensagemValidacao(msg: string): string {
  if (!msg) return msg
  const low = msg.toLowerCase()
  if (low.includes('cannot be blank') || low.includes('missing required value')) {
    return 'não pode ficar em branco.'
  }
  if (low.includes('value must be positive') || low.includes('must be greater than 0')) {
    return 'deve ser um valor positivo.'
  }
  if (low.includes('must be unique')) {
    return 'já está em uso e deve ser único.'
  }
  if (low.includes('invalid email')) {
    return 'e-mail inválido.'
  }
  return msg
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const nomePt = MAPEAMENTO_CAMPOS_PT[k] || k
          const detalheTraduzido = traduzirMensagemValidacao(fieldErrors[k])
          return `${nomePt}: ${detalheTraduzido}`
        })
        .join('; ')
      return `Não foi possível ${acaoContexto}. Verifique os campos: ${detalhes}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acaoContexto}: registro não encontrado ou já removido.`
    }
    if (error.status === 403) {
      return `Não foi possível ${acaoContexto}: você não possui permissão para esta ação.`
    }
    if (error.status === 401) {
      return `Sessão expirada. Faça login novamente para ${acaoContexto}.`
    }

    return `Não foi possível ${acaoContexto}. Ocorreu um erro no servidor.`
  }

  if (error instanceof Error) {
    const raw = error.message || ''
    if (raw === 'Failed to update record.' || raw.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (raw === 'Failed to create record.' || raw.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (raw === 'Failed to delete record.' || raw.includes('Failed to delete record')) {
      return 'Não foi possível excluir o registro.'
    }
    return raw
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
