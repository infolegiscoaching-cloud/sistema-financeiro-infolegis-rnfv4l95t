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

const TRADUCOES_ERRO: Array<[RegExp, string]> = [
  [/failed to (create|update|delete) record/i, 'Não foi possível salvar o registro.'],
  [/failed to authenticate/i, 'Não foi possível autenticar. Verifique suas credenciais.'],
  [/value must be positive/i, 'O valor deve ser positivo.'],
  [/cannot be blank/i, 'Este campo não pode ficar em branco.'],
  [/validation (not )?null/i, 'Valor inválido ou ausente.'],
]

function traduzirMensagem(mensagem: string): string | null {
  for (const [padrao, traducao] of TRADUCOES_ERRO) {
    if (padrao.test(mensagem)) return traducao
  }
  return null
}

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  cliente: 'Cliente',
  aluno: 'Aluno',
  vencimento: 'Vencimento',
  data_vencimento: 'Data de vencimento',
  status: 'Status',
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) return traduzirMensagem(error.message) ?? error.message
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagem(m) ?? m).join(' ')
  }
  return traduzirMensagem(error.message || '') ?? (error.message || 'Ocorreu um erro inesperado.')
}

/**
 * Mensagem de erro em pt-BR para o usuário, com contexto opcional da operação
 * (ex.: 'salvar a receita' → "Não foi possível salvar a receita.").
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    if (Object.keys(fieldErrors).length > 0) {
      const detalhes = Object.entries(fieldErrors).map(([campo, msg]) => {
        const nomeCampo = NOMES_CAMPOS_PT[campo] ?? campo
        const msgTraduzida = traduzirMensagem(msg) ?? msg
        return `${nomeCampo}: ${msgTraduzida}`
      })
      return `Não foi possível ${acao ?? 'concluir a operação'}. ${detalhes.join(' ')}`
    }
    const original = traduzirMensagem(error.message || '') ?? error.message
    if (original) {
      return `Não foi possível ${acao ?? 'concluir a operação'}: ${original}`
    }
    return `Não foi possível ${acao ?? 'concluir a operação'}.`
  }
  if (error instanceof Error) {
    const traduzida = traduzirMensagem(error.message)
    if (traduzida) return traduzida
    return error.message
  }
  return `Não foi possível ${acao ?? 'concluir a operação'}.`
}
