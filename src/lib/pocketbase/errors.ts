import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export const TRADUCOES_ERROS_POCKETBASE: Array<{ match: RegExp; para: string }> = [
  { match: /^Failed to create record\.$/i, para: 'Não foi possível criar o registro.' },
  { match: /^Failed to update record\.$/i, para: 'Não foi possível atualizar o registro.' },
  { match: /^Failed to delete record\.$/i, para: 'Não foi possível excluir o registro.' },
]

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  nome: 'Nome',
  data: 'Data',
  status: 'Status',
  cliente: 'Cliente',
  aluno: 'Aluno',
  turma: 'Turma',
  curso: 'Curso',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  endereco: 'Endereço',
}

const TRADUCOES_MENSAGENS_CAMPO: Array<{ match: RegExp; para: string }> = [
  {
    match: /cannot be blank|must not be empty|não pode ficar vazio/i,
    para: 'não pode ficar em branco',
  },
  { match: /value must be positive|must be greater than/i, para: 'deve ser maior que zero' },
  { match: /invalid format/i, para: 'formato inválido' },
  { match: /already exists/i, para: 'já existe' },
  { match: /must be a valid email/i, para: 'deve ser um e-mail válido' },
]

function traduzirMensagemCampo(msg: string): string {
  for (const t of TRADUCOES_MENSAGENS_CAMPO) {
    if (t.match.test(msg)) return t.para
  }
  return msg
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

function traduzirMensagemTecnica(msg: string): string {
  for (const t of TRADUCOES_ERROS_POCKETBASE) {
    if (t.match.test(msg)) return t.para
  }
  return msg
}

function nomeCampoAmigavel(field: string): string {
  return TRADUCOES_CAMPOS[field] || field.replace(/_/g, ' ')
}

/**
 * Formata uma mensagem de erro técnica (do PocketBase ou genérica) em português
 * amigável, incluindo o contexto da ação realizada ("atualizar a receita").
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  // Erros do PocketBase (ClientResponseError)
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors).map(
      ([field, msg]) => `${nomeCampoAmigavel(field)}: ${traduzirMensagemCampo(msg)}.`,
    )

    if (detalhes.length > 0) {
      const prefixo = acao ? `Não foi possível ${acao}` : 'Erro ao processar a solicitação'
      return `${prefixo}. ${detalhes.join(' ')}`
    }

    const traduzida = traduzirMensagemTecnica(error.message || '')
    if (traduzida !== (error.message || '')) {
      const prefixo = acao ? `Não foi possível ${acao}` : 'Erro ao processar a solicitação'
      return `${prefixo}. ${traduzida}`
    }
    // Mensagem técnica sem tradução conhecida: usa o contexto da ação
    return acao ? `Não foi possível ${acao}.` : error.message || 'Erro ao processar a solicitação.'
  }

  // Erros genéricos (Error nativo): mantém a mensagem original se já estiver em português
  if (error instanceof Error) {
    const traduzida = traduzirMensagemTecnica(error.message || '')
    if (traduzida !== (error.message || '')) {
      return traduzida
    }
    return error.message || 'Erro inesperado.'
  }

  return acao ? `Não foi possível ${acao}.` : 'Erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) {
      return Object.entries(extractFieldErrors(error))
        .map(([field, msg]) => `${nomeCampoAmigavel(field)}: ${traduzirMensagemCampo(msg)}.`)
        .join(' ')
    }
    return traduzirMensagemTecnica(error.message || '') || 'Erro inesperado.'
  }
  if (error instanceof Error) {
    return traduzirMensagemTecnica(error.message || '') || error.message
  }
  return 'Erro inesperado.'
}
