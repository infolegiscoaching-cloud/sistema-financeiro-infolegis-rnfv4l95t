import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

/**
 * Traduções de mensagens técnicas (em inglês) do PocketBase para português.
 * Aplicadas de forma global e case-insensitive sobre o texto original.
 */
const TRADUCOES_MENSAGENS: Array<[RegExp, string]> = [
  [/failed to create record\.?/gi, 'Não foi possível criar o registro.'],
  [/failed to update record\.?/gi, 'Não foi possível atualizar o registro.'],
  [/failed to delete record\.?/gi, 'Não foi possível remover o registro.'],
  [/failed to fetch\.?/gi, 'Falha de conexão com o servidor.'],
  [/network error\.?/gi, 'Falha de conexão com o servidor.'],
  [/cannot be blank\.?/gi, 'não pode ficar em branco.'],
  [/value must be positive\.?/gi, 'deve ser um valor positivo.'],
  [/must be a valid date\.?/gi, 'deve ser uma data válida.'],
  [/must be a valid email address\.?/gi, 'deve ser um e-mail válido.'],
  [/value must be greater or equal to \d+\.?/gi, 'deve ser maior ou igual ao mínimo permitido.'],
  [/validation not passed\.?/gi, 'validação não passou.'],
  [/the request is invalid\.?/gi, 'a requisição é inválida.'],
]

/**
 * Rótulos em português para os campos mais comuns do sistema,
 * usados ao detalhar erros de validação por campo.
 */
const ROTULOS_CAMPOS: Record<string, string> = {
  nome: 'Nome',
  descricao: 'Descrição',
  valor: 'Valor',
  valor_original: 'Valor original',
  valor_recebido: 'Valor recebido',
  valor_parcela: 'Valor da parcela',
  quantidade: 'Quantidade',
  data: 'Data',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_competencia: 'Data de competência',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  turma: 'Turma',
  curso: 'Curso',
  setor: 'Setor',
  subsetor: 'Subsetor',
  categoria: 'Categoria',
  conta: 'Conta',
  status: 'Status',
  tipo: 'Tipo',
  observacoes: 'Observações',
  documento: 'Documento',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
  senha: 'Senha',
  password: 'Senha',
  parceiro: 'Parceiro',
  periodo: 'Período',
  arquivo: 'Arquivo',
  arquivo_nome: 'Nome do arquivo',
  numero_documento: 'Número do documento',
  forma_pagamento: 'Forma de pagamento',
  codigo: 'Código',
}

function traduzirTextoIngles(texto: string): string {
  let saida = texto
  for (const [padrao, traducao] of TRADUCOES_MENSAGENS) {
    saida = saida.replace(padrao, traducao)
  }
  return saida
}

function rotuloCampo(campo: string): string {
  const rotulo = ROTULOS_CAMPOS[campo]
  if (rotulo) return rotulo
  const legivel = campo.replace(/_/g, ' ')
  return legivel.charAt(0).toUpperCase() + legivel.slice(1)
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

/**
 * Formata uma mensagem de erro em português claro.
 *
 * - Para erros do PocketBase com `acao` informada: prefixa com
 *   "Não foi possível <acao>." e anexa os erros de campo traduzidos
 *   (ex.: "Descrição: não pode ficar em branco.").
 * - Para mensagens técnicas conhecidas em inglês, traduz para português.
 * - Qualquer outra mensagem é devolvida como está.
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const mensagemBruta =
    error instanceof Error ? error.message : typeof error === 'string' ? error : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes = Object.entries(fieldErrors).map(
      ([campo, mensagem]) => `${rotuloCampo(campo)}: ${traduzirTextoIngles(mensagem)}`,
    )
    if (acao) {
      const base = `Não foi possível ${acao}.`
      return detalhes.length > 0 ? `${base} ${detalhes.join(' ')}` : base
    }
    if (detalhes.length > 0) return detalhes.join(' ')
    return traduzirTextoIngles(mensagemBruta || error.message)
  }

  const traduzida = traduzirTextoIngles(mensagemBruta)
  return traduzida
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    const mensagem = error instanceof Error ? error.message : 'An unexpected error occurred.'
    return traduzirTextoIngles(mensagem)
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirTextoIngles(m)).join(' ')
  }
  return traduzirTextoIngles(error.message || 'An unexpected error occurred.')
}
