import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

// Mapeamento amigável de nomes de campos técnicos para português
const MAPA_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  setor: 'Setor',
  conta: 'Conta Bancária',
  tipo_pagamento: 'Tipo de Pagamento',
  forma_pagamento: 'Forma de Pagamento',
  numero_documento: 'Número do Documento',
  identificador_titulo: 'Identificador do Título',
  cpf_cnpj: 'CPF/CNPJ',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  status: 'Status',
  valor_recebido: 'Valor Recebido',
  valor_pago: 'Valor Pago',
  saldo_restante: 'Saldo Restante',
  taxa_juros: 'Taxa de Juros',
  multa: 'Multa',
  observacao: 'Observação',
}

// Mapeamento de mensagens genéricas em inglês comuns do PocketBase/Go validator
const MAPA_MENSAGENS_DETALHE_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'value must be positive.': 'deve ser um valor positivo.',
  'value must be positive': 'deve ser um valor positivo.',
  'must be greater than 0.': 'deve ser maior que zero.',
  'must be a valid email address.': 'deve ser um e-mail válido.',
  'already exists.': 'já existe cadastrado.',
  'failed to create record.': 'não foi possível criar o registro.',
  'failed to update record.': 'não foi possível atualizar o registro.',
  'failed to delete record.': 'não foi possível excluir o registro.',
}

function traduzirDetalheMensagem(msg: string): string {
  const normalizada = msg.trim().toLowerCase()
  if (MAPA_MENSAGENS_DETALHE_PT[normalizada]) {
    return MAPA_MENSAGENS_DETALHE_PT[normalizada]
  }
  return msg
}

function nomeCampoPt(campo: string): string {
  if (MAPA_CAMPOS_PT[campo]) {
    return MAPA_CAMPOS_PT[campo]
  }
  // Se não estiver no mapa, capitaliza e substitui underscore
  return campo
    .split('_')
    .map((parte) => parte.charAt(0).toUpperCase() + parte.slice(1))
    .join(' ')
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
      if (error.message.includes('Failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      if (error.message.includes('Failed to create record')) {
        return 'Não foi possível criar o registro.'
      }
      if (error.message.includes('Failed to delete record')) {
        return 'Não foi possível excluir o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }

  const fieldErrs = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrs).map(([field, msg]) => {
    const nome = nomeCampoPt(field)
    const detalhe = traduzirDetalheMensagem(msg)
    return `${nome}: ${detalhe}`
  })

  if (msgs.length > 0) {
    return msgs.join(' ')
  }

  const pbMsg = error.response?.message || error.message || ''
  if (pbMsg.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (pbMsg.includes('Failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (pbMsg.includes('Failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }

  return pbMsg || 'Ocorreu um erro inesperado.'
}

/**
 * Formata mensagens de erro técnicas do PocketBase ou exceções JS genéricas
 * em texto claro, amigável e 100% em português para exibição ao usuário final.
 *
 * @param error Objeto de erro capturado (ClientResponseError, Error ou unknown)
 * @param acao Ação que estava sendo executada (ex: 'atualizar a receita', 'salvar a conciliação')
 * @returns Mensagem amigável completa em português
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? acao.trim() : 'concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrs = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrs)

    if (fieldEntries.length > 0) {
      const detalhesFormatados = fieldEntries
        .map(([campo, detalhe]) => `${nomeCampoPt(campo)}: ${traduzirDetalheMensagem(detalhe)}`)
        .join('; ')
      return `Não foi possível ${acaoTexto}. Verifique os campos: ${detalhesFormatados}`
    }

    const rawMsg = error.response?.message || error.message || ''
    if (
      rawMsg.toLowerCase().includes('failed to update record') ||
      rawMsg.toLowerCase().includes('something went wrong') ||
      rawMsg.toLowerCase().includes('failed to authenticate')
    ) {
      return `Não foi possível ${acaoTexto}. Por favor, tente novamente ou verifique as permissões.`
    }

    if (error.status === 404) {
      return `Não foi possível ${acaoTexto}: o registro não foi encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acaoTexto}: acesso não autorizado ou sessão expirada.`
    }

    return `Não foi possível ${acaoTexto}. Erro do servidor (${error.status}): ${rawMsg || 'Operação recusada.'}`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (msg.includes('Failed to update record.')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.includes('Failed to create record.')) {
      return 'Não foi possível criar o registro.'
    }
    if (msg.includes('Failed to delete record.')) {
      return 'Não foi possível excluir o registro.'
    }
    return msg || `Não foi possível ${acaoTexto}.`
  }

  if (typeof error === 'string' && error.trim().length > 0) {
    return error
  }

  return `Não foi possível ${acaoTexto}. Ocorreu uma falha inesperada.`
}
