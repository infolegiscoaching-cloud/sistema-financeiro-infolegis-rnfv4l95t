import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

/**
 * Mapeamento de nomes de campos técnicos (API/banco) para português amigável.
 */
export const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_recebido: 'Valor recebido',
  valor_pago: 'Valor pago',
  valor_ajuste: 'Valor do ajuste',
  saldo_restante: 'Saldo restante',
  data_vencimento: 'Data de vencimento',
  data_recebimento: 'Data de recebimento',
  data_pagamento: 'Data de pagamento',
  data_fechamento: 'Data de fechamento',
  data: 'Data',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  colaborador: 'Colaborador',
  setor: 'Setor',
  origem: 'Origem',
  conta: 'Conta bancária',
  conta_origem: 'Conta de origem',
  conta_destino: 'Conta de destino',
  status: 'Status',
  tipo_pagamento: 'Forma de pagamento',
  tipo_pessoa: 'Tipo de pessoa',
  tipo: 'Tipo',
  numero_documento: 'Número do documento',
  identificador_titulo: 'Identificador do título',
  observacao: 'Observação',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  nome: 'Nome',
  nome_socio: 'Nome do sócio',
  nome_fantasia: 'Nome fantasia',
  razao_social: 'Razão social',
  email: 'E-mail',
  telefone: 'Telefone',
  endereco: 'Endereço',
  cidade: 'Cidade',
  estado: 'Estado',
  cep: 'CEP',
  percentual: 'Percentual',
  base_calculo: 'Base de cálculo',
  setores: 'Setores',
  subsetores: 'Subsetores',
  ativo: 'Ativo',
  matricula_id: 'Matrícula',
  turma_id: 'Turma',
  curso: 'Curso',
  curso_id: 'Curso',
  password: 'Senha',
  passwordConfirm: 'Confirmação de senha',
  oldPassword: 'Senha atual',
  token: 'Token',
  role: 'Perfil de acesso',
}

/**
 * Tradução de mensagens de erro comuns de validação do PocketBase.
 */
const TRADUCOES_MENSAGENS_VALIDACAO: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'must be unique.': 'já está em uso e deve ser único.',
  'must be unique': 'já está em uso e deve ser único.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'failed to create record.': 'não foi possível cadastrar o registro.',
  'failed to update record.': 'não foi possível atualizar o registro.',
  'failed to delete record.': 'não foi possível excluir o registro.',
  'failed to authenticate.': 'falha de autenticação.',
  'the request was cancelled.': 'a requisição foi cancelada.',
}

/**
 * Traduz o nome técnico de um campo para português legível.
 */
export function traduzirNomeCampo(campo: string): string {
  if (NOMES_CAMPOS_PT[campo]) {
    return NOMES_CAMPOS_PT[campo]
  }
  const limpo = campo.replace(/_/g, ' ')
  return limpo.charAt(0).toUpperCase() + limpo.slice(1)
}

/**
 * Traduz mensagem individual de erro para português amigável.
 */
export function traduzirMensagemValidacao(msg: string): string {
  if (!msg) return 'valor inválido.'
  const lower = msg.toLowerCase().trim()
  if (TRADUCOES_MENSAGENS_VALIDACAO[lower]) {
    return TRADUCOES_MENSAGENS_VALIDACAO[lower]
  }
  for (const [chave, traducao] of Object.entries(TRADUCOES_MENSAGENS_VALIDACAO)) {
    if (lower.includes(chave)) {
      return traducao
    }
  }
  return msg
}

/**
 * Extrai os erros por campo do payload de resposta do PocketBase.
 */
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
 * Extrai os erros por campo já traduzidos para português (nome e mensagem).
 */
export function extractFieldErrorsPt(error: unknown): Record<string, string> {
  const brutos = extractFieldErrors(error)
  const traduzidos: Record<string, string> = {}
  for (const [campo, msg] of Object.entries(brutos)) {
    traduzidos[traduzirNomeCampo(campo)] = traduzirMensagemValidacao(msg)
  }
  return traduzidos
}

/**
 * Traduz mensagens técnicas de erro em inglês para português claro.
 */
export function traduzirMensagemErroIngles(mensagem: string): string {
  if (!mensagem) return 'Ocorreu um erro inesperado.'
  const limpo = mensagem.trim()
  const lower = limpo.toLowerCase()

  if (lower.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower.includes('failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (lower.includes('failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }
  if (lower.includes('failed to authenticate')) {
    return 'Credenciais inválidas ou sessão expirada.'
  }
  if (lower.includes('the request was cancelled')) {
    return 'A requisição foi cancelada.'
  }
  if (lower.includes('something went wrong while processing your request')) {
    return 'Ocorreu um erro interno ao processar a solicitação no servidor.'
  }
  if (lower.includes('failed to fetch') || lower.includes('networkerror')) {
    return 'Falha de comunicação com o servidor. Verifique sua conexão com a internet.'
  }

  return limpo
}

/**
 * Obtém mensagem de erro geral ou concatenada a partir de qualquer erro (SDK ou genérico),
 * traduzindo automaticamente frases comuns para português.
 */
export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    const raw = error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
    return traduzirMensagemErroIngles(raw)
  }

  const fieldErrors = extractFieldErrorsPt(error)
  const fieldEntries = Object.entries(fieldErrors)
  if (fieldEntries.length > 0) {
    return fieldEntries.map(([campo, msg]) => `${campo}: ${msg}`).join(' ')
  }

  const rawMsg = error.message || error.response?.message || ''
  if (rawMsg) {
    return traduzirMensagemErroIngles(rawMsg)
  }

  return 'Ocorreu um erro inesperado ao comunicar com o banco de dados.'
}

/**
 * Formata mensagem amigável em português para exibição em toasts e modais,
 * contextualizando a ação solicitada (ex.: "salvar a receita", "atualizar o cliente").
 *
 * @param error Erro capturado no bloco catch (ClientResponseError, Error ou unknown)
 * @param acao Ação em português que falhou (ex: "atualizar a receita", "cadastrar subdivisão")
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? acao.trim() : ''
  const prefixo = acaoTexto
    ? `Não foi possível ${acaoTexto}.`
    : 'Não foi possível concluir a operação.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrorsPt(error)
    const entries = Object.entries(fieldErrors)
    if (entries.length > 0) {
      const detalhes = entries.map(([campo, msg]) => `${campo}: ${msg}`).join(' | ')
      return `${prefixo} Detalhes: ${detalhes}`
    }

    const rawMsg = error.message || error.response?.message || ''
    const msgTraduzida = traduzirMensagemErroIngles(rawMsg)
    if (msgTraduzida && !msgTraduzida.toLowerCase().includes('failed to update record')) {
      return `${prefixo} Motivo: ${msgTraduzida}`
    }
    return prefixo
  }

  if (error instanceof Error) {
    const rawMsg = error.message
    const msgTraduzida = traduzirMensagemErroIngles(rawMsg)

    // Se a mensagem já for a tradução de "failed to...", ou se for idêntica à bruta traduzida:
    if (
      rawMsg.toLowerCase().includes('failed to update record') ||
      rawMsg.toLowerCase().includes('failed to create record')
    ) {
      return msgTraduzida
    }

    // Se o erro genérico for em português ou já contiver mensagem detalhada do usuário/servidor
    return msgTraduzida
  }

  return prefixo
}
