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

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  categoria: 'Categoria',
  tipo: 'Tipo',
  status: 'Status',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
  saldo_restante: 'Saldo Restante',
  valor_recebido: 'Valor Recebido',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
}

const MENSAGENS_COMUNS_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar a requisição.',
  'The requested resource was not found.': 'O recurso solicitado não foi encontrado.',
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acao = acaoContexto
    ? `Não foi possível ${acaoContexto}`
    : 'Não foi possível concluir a ação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys.map((k) => {
        const nomeCampo = NOMES_CAMPOS_PT[k] || k
        const msgRaw = fieldErrors[k]
        const msgTraduzida = MENSAGENS_COMUNS_PT[msgRaw] || msgRaw
        return `${nomeCampo}: ${msgTraduzida}`
      })
      return `${acao}. Verifique os seguintes campos:\n• ${detalhes.join('\n• ')}`
    }

    const rawMsg = error.response?.message || error.message || ''
    if (rawMsg) {
      if (MENSAGENS_COMUNS_PT[rawMsg]) {
        return `${acao}. ${MENSAGENS_COMUNS_PT[rawMsg]}`
      }
      if (rawMsg.includes('Failed to update record')) {
        return `${acao}. Erro ao atualizar os dados.`
      }
      if (rawMsg.includes('Failed to create record')) {
        return `${acao}. Erro ao criar o registro.`
      }
      return `${acao}. ${rawMsg}`
    }

    return `${acao}. Verifique a conexão e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message
    if (msg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    if (msg.includes('Failed to update record')) {
      return `${acao}. Erro ao atualizar os dados.`
    }
    return msg
  }

  return `${acao}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  const msg = error.message || ''
  if (msg === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return msg || 'Ocorreu um erro inesperado.'
}
