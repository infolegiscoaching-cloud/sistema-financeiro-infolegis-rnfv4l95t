import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const FIELD_LABELS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_restante: 'Valor restante',
  valor_recebido: 'Valor recebido',
  data_vencimento: 'Data de vencimento',
  data_emissao: 'Data de emissão',
  data_pagamento: 'Data de pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  aluno: 'Aluno',
  turma: 'Turma',
  status: 'Status',
  forma_pagamento: 'Forma de pagamento',
  meio_pagamento: 'Meio de pagamento',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  conta_bancaria: 'Conta bancária',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
  password: 'Senha',
  passwordConfirm: 'Confirmação de senha',
  oldPassword: 'Senha atual',
}

const ERROR_MESSAGE_TRANSLATIONS: Record<string, string> = {
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'The request was autocancelled.': 'A requisição anterior foi cancelada automaticamente.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro inesperado ao processar sua solicitação.',
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Failed to fetch': 'Falha de conexão com o servidor.',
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
  if (typeof error === 'string') {
    return ERROR_MESSAGE_TRANSLATIONS[error] || error
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const errorEntries = Object.entries(fieldErrors)

    if (errorEntries.length > 0) {
      const formattedFields = errorEntries.map(([field, msg]) => {
        const label = FIELD_LABELS_PT[field] || field
        const translatedMsg = ERROR_MESSAGE_TRANSLATIONS[msg] || msg
        return `${label}: ${translatedMsg}`
      })
      return formattedFields.join(' ')
    }

    const rawMsg = error.response?.message || error.message
    if (rawMsg) {
      return ERROR_MESSAGE_TRANSLATIONS[rawMsg] || rawMsg
    }
  }

  if (error instanceof Error) {
    return ERROR_MESSAGE_TRANSLATIONS[error.message] || error.message
  }

  return 'Ocorreu um erro inesperado.'
}

/**
 * Formata um erro para exibição amigável em português para o usuário.
 * Se houver campos específicos que falharam na validação, lista detalhadamente.
 * Se for erro genérico em inglês ("Failed to ..."), faz fallback para "Não foi possível <acao>."
 */
export function formatarMensagemErroPt(erro: unknown, acao?: string): string {
  if (!erro) {
    return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
  }

  if (erro instanceof ClientResponseError) {
    const data = erro.response?.data
    if (data && typeof data === 'object') {
      const fieldDetails: string[] = []
      for (const [campo, item] of Object.entries(data)) {
        if (
          item &&
          typeof item === 'object' &&
          'message' in item &&
          typeof (item as { message: unknown }).message === 'string'
        ) {
          const rawMsg = (item as { message: string }).message
          const msgPt = ERROR_MESSAGE_TRANSLATIONS[rawMsg] || rawMsg
          const labelPt = FIELD_LABELS_PT[campo] || campo
          fieldDetails.push(`${labelPt}: ${msgPt}`)
        }
      }

      if (fieldDetails.length > 0) {
        const prefixo = acao ? `Não foi possível ${acao}: ` : ''
        return `${prefixo}${fieldDetails.join('; ')}`
      }
    }

    const respMsg = erro.response?.message || erro.message
    if (respMsg && ERROR_MESSAGE_TRANSLATIONS[respMsg]) {
      return acao
        ? `Não foi possível ${acao}: ${ERROR_MESSAGE_TRANSLATIONS[respMsg]}`
        : ERROR_MESSAGE_TRANSLATIONS[respMsg]
    }
    if (respMsg && respMsg.startsWith('Failed to')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'
    }
  }

  if (erro instanceof Error) {
    if (ERROR_MESSAGE_TRANSLATIONS[erro.message]) {
      return ERROR_MESSAGE_TRANSLATIONS[erro.message]
    }
    if (erro.message.startsWith('Failed to')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'
    }
    return erro.message
  }

  if (typeof erro === 'string') {
    if (ERROR_MESSAGE_TRANSLATIONS[erro]) {
      return ERROR_MESSAGE_TRANSLATIONS[erro]
    }
    if (erro.startsWith('Failed to')) {
      return acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'
    }
    return erro
  }

  return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
}
