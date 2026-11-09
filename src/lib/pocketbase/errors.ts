import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

/** Nomes de campo do PocketBase traduzidos para rótulos em português. */
const rotulosCampos: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data: 'Data',
  cliente: 'Cliente',
  aluno: 'Aluno',
  matricula: 'Matrícula',
  usuario: 'Usuário',
  email: 'E-mail',
  nome: 'Nome',
  cpf: 'CPF',
  telefone: 'Telefone',
  curso: 'Curso',
  turma: 'Turma',
  categoria: 'Categoria',
  status: 'Status',
  tipo: 'Tipo',
  arquivo: 'Arquivo',
  senha: 'Senha',
  quantidade: 'Quantidade',
  vencimento: 'Vencimento',
  pago_em: 'Pago em',
  valor_recebido: 'Valor recebido',
  saldo_restante: 'Saldo restante',
}

/** Traduções de mensagens técnicas comuns do PocketBase. */
const traducoesMensagem: Array<{ pattern: RegExp; substituicao: string }> = [
  {
    pattern: /failed to (update|create|delete) record\.?/i,
    substituicao: 'Não foi possível atualizar o registro.',
  },
  {
    pattern: /failed to update record\.?/i,
    substituicao: 'Não foi possível atualizar o registro.',
  },
  { pattern: /failed to create record\.?/i, substituicao: 'Não foi possível criar o registro.' },
  { pattern: /failed to delete record\.?/i, substituicao: 'Não foi possível excluir o registro.' },
  { pattern: /cannot be blank\.?/i, substituicao: 'não pode ficar em branco' },
  { pattern: /value must be positive\.?/i, substituicao: 'deve ser um valor positivo' },
  {
    pattern: /validation not (null|empty) failure/i,
    substituicao: 'campo obrigatório não preenchido',
  },
  {
    pattern: /the request requires valid record authorization token to be set\.?/i,
    substituicao: 'Sessão expirada. Faça login novamente.',
  },
  {
    pattern: /you are not allowed to perform this request\.?/i,
    substituicao: 'Você não tem permissão para executar esta ação.',
  },
  {
    pattern: /record not found/i,
    substituicao: 'Registro não encontrado.',
  },
]

/**
 * Traduz uma mensagem técnica (em inglês) para português.
 * Se não houver tradução conhecida, devolve a mensagem original.
 */
function traduzirMensagem(mensagem: string): string {
  let resultado = mensagem
  for (const t of traducoesMensagem) {
    if (t.pattern.test(resultado)) {
      resultado = resultado.replace(t.pattern, t.substituicao)
    }
  }
  return resultado
}

/** Extrai erros de validação por campo do corpo de resposta do PocketBase. */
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

/** Devolve a primeira mensagem de erro legível de um erro qualquer. */
export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagem(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs
      .map((m) => traduzirMensagem(m))
      .map((m) => m.charAt(0).toUpperCase() + m.slice(1))
      .join(' ')
  }
  return traduzirMensagem(error.message || 'Ocorreu um erro inesperado.')
}

/**
 * Formata uma mensagem de erro amigável em português, combinando o contexto
 * da ação ("salvar a receita") com os detalhes técnicos traduzidos.
 */
export function formatarMensagemErroPt(error: unknown, acao: string): string {
  const acaoTexto = acao?.trim() ? acao.trim() : 'executar a ação'

  // Erro de rede ou genérico (não é do PocketBase): preserva a mensagem original
  // se já estiver em português.
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const traduzida = traduzirMensagem(error.message)
      // Se não houve tradução aplicada (mensagem já em PT ou desconhecida),
      // mantém como está.
      const foiTraduzida = traducoesMensagem.some((t) => t.pattern.test(error.message))
      if (traduzida !== error.message && foiTraduzida) {
        return traduzida.endsWith('.') ? traduzida : `${traduzida}.`
      }
      return error.message
    }
    return `Não foi possível ${acaoTexto}.`
  }

  const errosPorCampo = extractFieldErrors(error)
  const detalhes: string[] = []
  for (const [campo, mensagem] of Object.entries(errosPorCampo)) {
    const rotulo = rotulosCampos[campo] ?? campo
    const msgTraduzida = traduzirMensagem(mensagem)
    detalhes.push(`${rotulo}: ${msgTraduzida}.`)
  }

  if (detalhes.length > 0) {
    return `Não foi possível ${acaoTexto}. ${detalhes.join(' ')}`
  }

  // Sem detalhes por campo: usa a mensagem principal da resposta.
  const mensagemPrincipal = error.response?.message ?? error.message
  const traduzida = traduzirMensagem(mensagemPrincipal)
  return `Não foi possível ${acaoTexto}. ${traduzida}`
}
