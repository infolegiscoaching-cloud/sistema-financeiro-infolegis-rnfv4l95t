import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

// Mapeamento amigável de nomes de campos comuns para português
const LABELS_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_original: 'Valor original',
  data_vencimento: 'Data de vencimento',
  data_emissao: 'Data de emissão',
  data_pagamento: 'Data de pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  turma: 'Turma',
  curso: 'Curso',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  status: 'Status',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  conta_bancaria: 'Conta bancária',
}

// Mapeamento de mensagens técnicas em inglês para português
const MENSAGENS_INGLES_MAP: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'The request was autocancelled.': 'A requisição anterior foi cancelada.',
  'Failed to authenticate.': 'Falha na autenticação. Verifique seu login e senha.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
  'Value must be positive.': 'o valor deve ser positivo.',
  'Value must be unique.': 'já existe um registro com este valor.',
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

export function traduzirMensagemIngles(msg: string): string {
  if (!msg) return msg
  const trimmed = msg.trim()
  if (MENSAGENS_INGLES_MAP[trimmed]) {
    return MENSAGENS_INGLES_MAP[trimmed]
  }
  // Tradução parcial de mensagens frequentes
  if (/^cannot be blank\.?$/i.test(trimmed)) {
    return 'não pode ficar em branco.'
  }
  if (/^failed to update record\.?$/i.test(trimmed)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (/^failed to create record\.?$/i.test(trimmed)) {
    return 'Não foi possível criar o registro.'
  }
  if (/^failed to delete record\.?$/i.test(trimmed)) {
    return 'Não foi possível excluir o registro.'
  }
  if (/^value must be positive\.?$/i.test(trimmed)) {
    return 'o valor deve ser positivo.'
  }
  if (/^value must be unique\.?$/i.test(trimmed)) {
    return 'já cadastrado.'
  }
  return msg
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }

  const fieldErrors = extractFieldErrors(error)
  const entries = Object.entries(fieldErrors)
  if (entries.length > 0) {
    return entries
      .map(([field, msg]) => {
        const rotulo = LABELS_CAMPOS[field] || field
        const traduzida = traduzirMensagemIngles(msg)
        return `${rotulo}: ${traduzida}`
      })
      .join(' ')
  }

  const rawMsg = error.response?.message || error.message || ''
  if (rawMsg) {
    return traduzirMensagemIngles(rawMsg)
  }

  return 'Ocorreu um erro ao comunicar com o servidor.'
}

/**
 * Formata mensagem de erro do PocketBase ou genérica para exibição em português claro.
 * Usada amplamente em telas e modais (ex.: ImportarExtratoSicrediModal, SetoresSubdivisoesTab, etc).
 *
 * @param error Erro capturado (ClientResponseError, Error ou unknown)
 * @param acaoTexto Descrição da ação que falhou (ex: 'salvar a conciliação', 'reabrir a conta')
 */
export function formatarMensagemErroPt(error: unknown, acaoTexto?: string): string {
  const acaoFormatada = acaoTexto ? acaoTexto.trim() : 'realizar a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries
        .map(([field, msg]) => {
          const rotulo = LABELS_CAMPOS[field] || field
          const traduzida = traduzirMensagemIngles(msg)
          return `${rotulo}: ${traduzida}`
        })
        .join(', ')
      return `Não foi possível ${acaoFormatada}. Motivo(s): ${detalhes}`
    }

    const rawMsg = error.response?.message || error.message || ''
    if (rawMsg && !/^failed to (update|create|delete) record\.?$/i.test(rawMsg.trim())) {
      return traduzirMensagemIngles(rawMsg)
    }

    return `Não foi possível ${acaoFormatada}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (/^failed to (update|create|delete) record\.?$/i.test(msg.trim())) {
      return traduzirMensagemIngles(msg)
    }
    return msg || `Não foi possível ${acaoFormatada}.`
  }

  return `Não foi possível ${acaoFormatada}. Ocorreu um erro desconhecido.`
}
