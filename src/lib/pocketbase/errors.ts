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

const MAPEAMENTO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  status: 'Status',
  conta: 'Conta',
  origem: 'Origem',
  setor: 'Setor',
  tipo: 'Tipo',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  turma: 'Turma',
  observacao: 'Observação',
}

const TRADUCAO_MENSAGENS_COMUNS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'must be a valid email.': 'deve ser um e-mail válido.',
  'failed to create record.': 'não foi possível criar o registro.',
  'failed to update record.': 'não foi possível atualizar o registro.',
  'failed to delete record.': 'não foi possível remover o registro.',
  'something went wrong while processing your request.':
    'ocorreu um erro ao processar sua solicitação.',
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}. Tente novamente.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeCampo = MAPEAMENTO_CAMPOS_PT[campo] || campo
      const msgLimpa = msg.trim().toLowerCase()
      const traduzida = TRADUCAO_MENSAGENS_COMUNS[msgLimpa] || msg
      return `${nomeCampo}: ${traduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoContexto}. ${detalhesCampos.join(' ')}`
    }

    const rawMsg = (error.message || '').trim().toLowerCase()
    if (TRADUCAO_MENSAGENS_COMUNS[rawMsg]) {
      return `Não foi possível ${acaoContexto}. ${TRADUCAO_MENSAGENS_COMUNS[rawMsg]}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acaoContexto}: registro não encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acaoContexto}: você não possui permissão para esta ação.`
    }

    return `Não foi possível ${acaoContexto}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    const rawLower = raw.toLowerCase()

    if (rawLower === 'failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (rawLower === 'failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    if (rawLower === 'failed to delete record.') {
      return 'Não foi possível excluir o registro.'
    }
    if (TRADUCAO_MENSAGENS_COMUNS[rawLower]) {
      return TRADUCAO_MENSAGENS_COMUNS[rawLower]
    }

    return raw || `Não foi possível ${acaoContexto}.`
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const raw = error.message.trim()
    if (raw.toLowerCase() === 'failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (raw.toLowerCase() === 'failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
  }

  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  const rawMsg = (error.message || '').trim().toLowerCase()
  if (TRADUCAO_MENSAGENS_COMUNS[rawMsg]) {
    return TRADUCAO_MENSAGENS_COMUNS[rawMsg]
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
