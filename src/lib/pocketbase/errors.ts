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

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? traduzirTexto(error.message) : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0
    ? msgs.join(' ')
    : traduzirTexto(error.message) || 'Ocorreu um erro inesperado.'
}

const TRADUCOES_COMUNS: Array<[RegExp, string]> = [
  [/failed to create record/i, 'Não foi possível criar o registro.'],
  [/failed to update record/i, 'Não foi possível atualizar o registro.'],
  [/failed to delete record/i, 'Não foi possível excluir o registro.'],
  [/validation not null/i, 'Valor obrigatório não informado.'],
  [/validation is required/i, 'Valor obrigatório não informado.'],
  [/cannot be blank/i, 'Campo não pode ficar em branco.'],
  [/value must be positive/i, 'O valor deve ser positivo.'],
  [/missing required/i, 'Campo obrigatório não informado.'],
]

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  descricao_completa: 'Descrição completa',
  valor: 'Valor',
  valor_total: 'Valor total',
  valor_recebido: 'Valor recebido',
  valor_pago: 'Valor pago',
  data: 'Data',
  data_vencimento: 'Data de vencimento',
  data_competencia: 'Data de competência',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  status: 'Status',
  forma_pagamento: 'Forma de pagamento',
  categoria: 'Categoria',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  matricula: 'Matrícula',
  contrato: 'Contrato',
  observacoes: 'Observações',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  documento: 'Documento',
}

/**
 * Formata a mensagem de erro do PocketBase em português, com contexto da ação
 * realizada (ex.: "atualizar a receita"). Nunca remove: regra permanente do usuário.
 */
export function formatarMensagemErroPt(error: unknown, acao: string): string {
  const acaoTexto = (acao || 'salvar o registro').trim()

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    if (Object.keys(fieldErrors).length > 0) {
      const detalhes = Object.entries(fieldErrors)
        .map(([campo, mensagem]) => {
          const nomeCampo = NOMES_CAMPOS_PT[campo] || campo.replace(/_/g, ' ')
          return `${nomeCampo}: ${traduzirTexto(mensagem)}`
        })
        .join('. ')
      return `Não foi possível ${acaoTexto}. Verifique: ${detalhes}.`
    }
    return `Não foi possível ${acaoTexto}. ${traduzirTexto(error.message || '')}`.trim()
  }

  if (error instanceof Error) {
    const texto = traduzirTexto(error.message)
    if (/failed to (update|create|delete) record/i.test(error.message)) {
      return `Não foi possível ${acaoTexto}. ${texto}`
    }
    return texto
  }

  return `Não foi possível ${acaoTexto}.`
}

function traduzirTexto(texto: string): string {
  if (!texto) return texto
  for (const [regex, traducao] of TRADUCOES_COMUNS) {
    if (regex.test(texto)) return traducao
  }
  return texto
}
