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
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}

function primeiraLetraMaiuscula(texto: string): string {
  if (!texto) return texto
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

/**
 * Traduz erros do PocketBase para português, com mensagem amigável.
 * `acao` é a ação no infinitivo (ex.: "salvar o registro") e é usada no
 * fallback "Não foi possível <acao>." quando o erro não é reconhecido.
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  let mensagemBase: string | null = null
  const errosCampos = extractFieldErrors(error)

  if (error instanceof ClientResponseError) {
    // Mensagem padrão do PocketBase vem em inglês ("Failed to create record.")
    if (error.message && !/^failed to /i.test(error.message)) {
      mensagemBase = error.message
    }
  } else if (error instanceof Error) {
    mensagemBase = error.message
  }

  // Detalha erros de validação por campo, quando existirem.
  if (Object.keys(errosCampos).length > 0) {
    const detalhes = Object.entries(errosCampos)
      .map(([campo, msg]) => {
        const rotulo = ROTULOS_CAMPOS[campo] ?? campo
        return `${rotulo}: ${msg}`
      })
      .join('. ')
    if (mensagemBase) return `${mensagemBase}. ${primeiraLetraMaiuscula(detalhes)}`
    return primeiraLetraMaiuscula(detalhes) + '.'
  }

  if (mensagemBase) {
    const traduzida = TRADUCOES_ERRO[mensagemBase] ?? traduzirFraseComum(mensagemBase)
    return traduzida
  }

  if (acao) return `Não foi possível ${acao}.`
  return 'Ocorreu um erro inesperado.'
}

const ROTULOS_CAMPOS: Record<string, string> = {
  nome: 'Nome',
  nome_completo: 'Nome completo',
  nome_responsavel: 'Nome do responsável',
  email: 'E-mail',
  senha: 'Senha',
  password: 'Senha',
  oldPassword: 'Senha atual',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  valor: 'Valor',
  vencimento: 'Vencimento',
  aluno: 'Aluno',
  cliente: 'Cliente',
  curso: 'Curso',
  turma: 'Turma',
  status: 'Situação',
  motivo: 'Motivo',
}

const TRADUCOES_ERRO: Record<string, string> = {
  'Failed to create record.': 'Não foi possível salvar o registro.',
  'Failed to update record.': 'Não foi possível salvar as alterações.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'The request is invalid.': 'A solicitação é inválida.',
  'Invalid request parameters.': 'Parâmetros inválidos.',
  'Unauthorized.': 'Sessão expirada. Faça login novamente.',
  'The user is not authorized.': 'Você não tem permissão para esta ação.',
}

function traduzirFraseComum(msg: string): string {
  // Pequenos ajustes para frases frequentes, mantendo o texto original
  // quando não há tradução mapeada.
  return msg
    .replace(/^Failed to create record\.$/i, 'Não foi possível salvar o registro.')
    .replace(/^Failed to update record\.$/i, 'Não foi possível salvar as alterações.')
    .replace(/^Failed to delete record\.$/i, 'Não foi possível excluir o registro.')
}
