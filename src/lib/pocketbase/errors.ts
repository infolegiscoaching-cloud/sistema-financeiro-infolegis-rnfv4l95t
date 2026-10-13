import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

/**
 * Mapeamento de nomes de campos técnicos do PocketBase para rótulos amigáveis em português
 */
const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_original: 'Valor original',
  valor_recebido: 'Valor recebido',
  valor_pago: 'Valor pago',
  saldo_restante: 'Saldo restante',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_emissao: 'Data de emissão',
  status: 'Status',
  status_recebimento: 'Status de recebimento',
  cliente_id: 'Cliente',
  cliente_nome: 'Nome do cliente',
  fornecedor_id: 'Fornecedor',
  fornecedor_nome: 'Nome do fornecedor',
  setor_id: 'Setor',
  subdivisao_id: 'Subdivisão',
  categoria: 'Categoria',
  numero_documento: 'Número do documento',
  numero_boleto: 'Número do boleto',
  forma_pagamento: 'Forma de pagamento',
  meio_pagamento: 'Meio de pagamento',
  conta_bancaria_id: 'Conta bancária',
  nome: 'Nome',
  email: 'E-mail',
  password: 'Senha',
  passwordConfirm: 'Confirmação de senha',
  oldPassword: 'Senha atual',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  observacoes: 'Observações',
  motivo: 'Motivo',
  arquivo: 'Arquivo',
  comprovante: 'Comprovante',
}

/**
 * Traduz o nome de um campo técnico do PocketBase para português
 */
export function traduzirCampoPt(campo: string): string {
  if (NOMES_CAMPOS_PT[campo]) {
    return NOMES_CAMPOS_PT[campo]
  }
  // Se contiver underline, converter snake_case em Palavras Separadas
  return campo
    .split('_')
    .map((p, idx) => (idx === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p.toLowerCase()))
    .join(' ')
}

/**
 * Mapeamento de mensagens técnicas em inglês para português
 */
const MENSAGENS_INGLES_PT: Record<string, string> = {
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação. Verifique suas credenciais.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
  'The request was cancelled.': 'A requisição foi cancelada.',
  'The requested resource was not found.': 'O recurso solicitado não foi encontrado.',
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Invalid email.': 'e-mail inválido.',
  'Email already exists.': 'este e-mail já está em uso.',
  'Must be unique.': 'já existe um registro com este valor.',
  'Failed to authenticate': 'Falha na autenticação.',
}

/**
 * Traduz mensagens técnicas padrão em inglês para português
 */
export function traduzirMensagemErroIngles(mensagem: string): string {
  if (!mensagem) return ''
  const trimmed = mensagem.trim()
  if (MENSAGENS_INGLES_PT[trimmed]) {
    return MENSAGENS_INGLES_PT[trimmed]
  }
  // Verificar se começa com prefixos conhecidos
  for (const [en, pt] of Object.entries(MENSAGENS_INGLES_PT)) {
    if (trimmed.toLowerCase() === en.toLowerCase()) {
      return pt
    }
  }
  return mensagem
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

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemErroIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }

  const fieldErrors = extractFieldErrors(error)
  const fieldKeys = Object.keys(fieldErrors)
  if (fieldKeys.length > 0) {
    const msgs = fieldKeys.map((k) => {
      const campoFormatado = traduzirCampoPt(k)
      const detalhe = traduzirMensagemErroIngles(fieldErrors[k])
      return `${campoFormatado}: ${detalhe}`
    })
    return msgs.join(' ')
  }

  const rawMsg = error.message || ''
  return traduzirMensagemErroIngles(rawMsg) || 'Ocorreu um erro inesperado.'
}

/**
 * Formata erros (ClientResponseError do PocketBase ou Erros genéricos de rede)
 * em mensagens claras em português brasileiro, adequadas para exibição ao usuário.
 *
 * @param error Erro capturado
 * @param acaoDescricao Contexto da ação executada (ex.: "atualizar a receita", "salvar a conciliação")
 */
export function formatarMensagemErroPt(error: unknown, acaoDescricao?: string): string {
  const acao = acaoDescricao ? acaoDescricao.trim() : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const nomeCampo = traduzirCampoPt(k)
          const msgDetalhe = traduzirMensagemErroIngles(fieldErrors[k])
          return `${nomeCampo}: ${msgDetalhe}`
        })
        .join(', ')

      return acao
        ? `Não foi possível ${acao}. Verifique os campos informados: ${detalhes}`
        : `Erro ao validar dados: ${detalhes}`
    }

    // Se houver mensagem específica da resposta que não seja a genérica
    const rawMsg = error.response?.message || error.message || ''
    if (
      rawMsg &&
      !rawMsg.includes('Failed to update') &&
      !rawMsg.includes('Failed to create') &&
      !rawMsg.includes('Something went wrong')
    ) {
      const traduzida = traduzirMensagemErroIngles(rawMsg)
      return acao ? `Não foi possível ${acao}: ${traduzida}` : traduzida
    }

    if (error.status === 400) {
      return acao
        ? `Não foi possível ${acao}. Verifique os dados enviados e tente novamente.`
        : 'Requisição inválida. Verifique os dados e tente novamente.'
    }
    if (error.status === 401 || error.status === 403) {
      return 'Você não possui permissão para executar esta operação.'
    }
    if (error.status === 404) {
      return 'O registro solicitado não foi encontrado.'
    }
    if (error.status >= 500) {
      return 'Servidor temporariamente indisponível. Tente novamente em instantes.'
    }

    return acao
      ? `Não foi possível ${acao}. Tente novamente.`
      : 'Ocorreu um erro na comunicação com o servidor.'
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    if (
      msg.includes('Failed to update record') ||
      msg.includes('Failed to create record') ||
      msg.includes('Failed to delete record')
    ) {
      return traduzirMensagemErroIngles(msg)
    }
    return traduzirMensagemErroIngles(msg)
  }

  return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
}
