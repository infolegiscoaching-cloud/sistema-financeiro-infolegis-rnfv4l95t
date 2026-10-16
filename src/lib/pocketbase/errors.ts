import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

/**
 * Mapeamento amigável de nomes técnicos de campos do banco de dados (PocketBase)
 * para rótulos legíveis em Português.
 */
export const NOMES_CAMPOS_PT: Record<string, string> = {
  nome: 'Nome',
  email: 'E-mail',
  password: 'Senha',
  passwordConfirm: 'Confirmação de senha',
  oldPassword: 'Senha atual',
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  data: 'Data',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  status: 'Situação',
  percentual: 'Percentual',
  base_calculo: 'Base de cálculo',
  setores: 'Setores vinculados',
  subsetores: 'Subdivisões/Origens',
  observacao: 'Observação',
  chave_identificador: 'Identificador do parceiro',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  saldo_restante: 'Saldo restante',
  valor_pago: 'Valor pago',
  valor_recebido: 'Valor recebido',
  subdivisoes: 'Subdivisões',
  token_unico: 'Token de assinatura',
  titulo_documento: 'Título do documento',
  tipo_documento: 'Tipo do documento',
  contratante_nome: 'Nome do contratante',
  contratante_cpf: 'CPF do contratante',
  mes_referencia: 'Mês de referência',
}

/**
 * Dicionário de tradução de mensagens de erro comuns em inglês geradas pelo PocketBase.
 */
export const MENSAGENS_INGLES_PT: Record<string, string> = {
  'Failed to create record.': 'Não foi possível cadastrar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação. Verifique seu e-mail e senha.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro interno ao processar a solicitação.',
  'The request was rejected by an API rule.':
    'A requisição foi rejeitada por uma regra de permissão ou segurança.',
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Value must be valid.': 'deve ser válido.',
  'Must be a valid email address.': 'deve ser um endereço de e-mail válido.',
  'The value must be unique.': 'já está em uso por outro registro.',
  'Missing required value.': 'é obrigatório e não foi informado.',
  'Missing collection context.': 'Coleção de dados não encontrada no servidor.',
}

/**
 * Traduz uma mensagem técnica individual em inglês para português.
 */
export function traduzirMensagemIngles(msg: string): string {
  if (!msg) return ''
  const limpa = msg.trim()

  if (MENSAGENS_INGLES_PT[limpa]) {
    return MENSAGENS_INGLES_PT[limpa]
  }

  // Comparações parciais frequentes
  if (/cannot be blank/i.test(limpa)) return 'não pode ficar em branco.'
  if (/must be positive/i.test(limpa)) return 'deve ser um valor positivo.'
  if (/must be unique/i.test(limpa)) return 'já está cadastrado no sistema (valor duplicado).'
  if (/failed to create record/i.test(limpa)) return 'Não foi possível salvar o registro.'
  if (/failed to update record/i.test(limpa)) return 'Não foi possível atualizar o registro.'
  if (/failed to delete record/i.test(limpa)) return 'Não foi possível excluir o registro.'
  if (/failed to authenticate/i.test(limpa))
    return 'Falha na autenticação. Verifique suas credenciais.'
  if (/request was rejected by an api rule/i.test(limpa)) {
    return 'Permissão negada para esta operação.'
  }

  return limpa
}

/**
 * Extrai os erros por campo retornados pelo PocketBase em erro.response.data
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
    } else if (typeof detail === 'string') {
      errors[field] = detail
    }
  }
  return errors
}

/**
 * Retorna mensagem de erro amigável, convertendo erros conhecidos em inglês para português.
 */
export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)
    if (entries.length > 0) {
      const msgs = entries.map(([field, msg]) => {
        const campoPt = NOMES_CAMPOS_PT[field] || field
        const msgPt = traduzirMensagemIngles(msg)
        return `${campoPt}: ${msgPt}`
      })
      return msgs.join(' ')
    }

    if (error.message && MENSAGENS_INGLES_PT[error.message.trim()]) {
      return MENSAGENS_INGLES_PT[error.message.trim()]
    }

    if (error.status === 400 && /failed to update record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.status === 400 && /failed to create record/i.test(error.message)) {
      return 'Não foi possível cadastrar o registro.'
    }
    if (error.status === 403) {
      return 'Você não tem permissão para realizar esta operação.'
    }
    if (error.status === 404) {
      return 'Registro não encontrado no servidor.'
    }

    return traduzirMensagemIngles(error.message) || 'Ocorreu um erro inesperado no servidor.'
  }

  if (error instanceof Error) {
    if (/failed to update record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(error.message)) {
      return 'Não foi possível cadastrar o registro.'
    }
    return traduzirMensagemIngles(error.message)
  }

  return 'Ocorreu um erro inesperado.'
}

/**
 * Formata mensagens de erro do PocketBase para exibição em toasts ou alertas em Português.
 *
 * @param error Erro capturado (pode ser ClientResponseError, Error genérico ou desconhecido)
 * @param acao Contexto amigável da ação (ex.: "salvar a receita", "atualizar o parceiro")
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const prefixo = acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhesPt = entries
        .map(([field, msg]) => {
          const campoPt = NOMES_CAMPOS_PT[field] || field
          const msgPt = traduzirMensagemIngles(msg)
          return `${campoPt}: ${msgPt}`
        })
        .join(' ')
      return `${prefixo} ${detalhesPt}`
    }

    // Regras de validação de API ou permissão
    if (error.status === 403 || /api rule/i.test(error.message)) {
      return `${prefixo} Permissão negada pelo servidor ou você precisa fazer login novamente.`
    }

    if (error.status === 404) {
      return `${prefixo} O registro não foi encontrado no servidor.`
    }

    if (error.message && !/failed to (create|update|delete) record/i.test(error.message)) {
      const traduzida = traduzirMensagemIngles(error.message)
      if (traduzida) return `${prefixo} ${traduzida}`
    }

    return prefixo
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    if (/failed to update record/i.test(msg)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(msg)) {
      return 'Não foi possível salvar o registro.'
    }
    if (/failed to delete record/i.test(msg)) {
      return 'Não foi possível excluir o registro.'
    }
    return msg || prefixo
  }

  return prefixo
}
