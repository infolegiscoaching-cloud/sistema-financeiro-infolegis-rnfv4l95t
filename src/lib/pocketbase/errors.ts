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
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  setor: 'Setor',
  subsetor: 'Subdivisão',
  tipo_documento: 'Tipo de Documento',
  contratante_nome: 'Nome do Contratante',
  matricula_id: 'Matrícula',
  token_unico: 'Token Único',
  pacote_token: 'Token do Pacote',
}

const MENSAGENS_DETALHES_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'must be valid email.': 'informe um e-mail válido.',
}

export function formatarMensagemErroPt(error: unknown, acao = 'executar a operação'): string {
  if (!error) return `Não foi possível ${acao}.`

  // ClientResponseError do PocketBase
  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data || error.data
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    if (rawData && typeof rawData === 'object') {
      for (const [field, val] of Object.entries(rawData)) {
        const nomeAmigavel = NOMES_CAMPOS_PT[field] || field
        let msg = ''
        if (val && typeof val === 'object' && 'message' in val) {
          msg = String((val as { message: unknown }).message || '')
        } else if (typeof val === 'string') {
          msg = val
        }
        const msgPt = MENSAGENS_DETALHES_PT[msg.toLowerCase()] || msg
        if (msgPt) {
          detalhes.push(`${nomeAmigavel}: ${msgPt}`)
        }
      }
    } else if (Object.keys(fieldErrors).length > 0) {
      for (const [field, msg] of Object.entries(fieldErrors)) {
        const nomeAmigavel = NOMES_CAMPOS_PT[field] || field
        const msgPt = MENSAGENS_DETALHES_PT[msg.toLowerCase()] || msg
        detalhes.push(`${nomeAmigavel}: ${msgPt}`)
      }
    }

    if (detalhes.length > 0) {
      return `Não foi possível ${acao}. Corrija os seguintes campos: ${detalhes.join('; ')}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acao}: registro não encontrado.`
    }
    if (error.status === 403) {
      return `Não foi possível ${acao}: permissão negada.`
    }
    if (error.status === 400) {
      return `Não foi possível ${acao}. Verifique os dados informados.`
    }
  }

  const rawMsg = error instanceof Error ? error.message : String(error)
  if (rawMsg.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (rawMsg.includes('Failed to create record')) {
    return 'Não foi possível salvar o registro.'
  }
  if (rawMsg.includes('Failed to delete record')) {
    return 'Não foi possível remover o registro.'
  }

  return rawMsg || `Não foi possível ${acao}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    const raw = error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
    if (raw.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return raw
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message?.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
