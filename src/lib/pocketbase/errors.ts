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
  status: 'Status',
  setor: 'Setor',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  tipo_pagamento: 'Forma de Pagamento',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const MAPEAMENTO_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'failed to update record.': 'não foi possível atualizar o registro.',
  'failed to create record.': 'não foi possível criar o registro.',
  'failed to delete record.': 'não foi possível remover o registro.',
  'something went wrong while processing your request.':
    'ocorreu uma instabilidade ao processar a requisição.',
}

function traduzirMensagemIngles(texto: string): string {
  const norm = texto.trim().toLowerCase()
  if (MAPEAMENTO_MENSAGENS_PT[norm]) {
    return MAPEAMENTO_MENSAGENS_PT[norm]
  }
  if (norm.includes('failed to update record')) {
    return 'não foi possível atualizar o registro.'
  }
  if (norm.includes('failed to create record')) {
    return 'não foi possível criar o registro.'
  }
  if (norm.includes('failed to delete record')) {
    return 'não foi possível excluir o registro.'
  }
  return texto
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixo = acaoContexto
    ? `Não foi possível ${acaoContexto}.`
    : 'Não foi possível completar a operação.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries
        .map(([campo, msg]) => {
          const nomeCampoPt = MAPEAMENTO_CAMPOS_PT[campo] || campo
          const msgPt = traduzirMensagemIngles(msg)
          return `${nomeCampoPt}: ${msgPt}`
        })
        .join('; ')
      return `${prefixo} ${detalhes}`
    }

    const rawMsg = error.response?.message || error.message || ''
    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return `${prefixo} Verifique se os dados estão preenchidos corretamente.`
    }
    if (rawMsg) {
      const traduzida = traduzirMensagemIngles(rawMsg)
      if (traduzida !== rawMsg) {
        return `${prefixo} ${traduzida.charAt(0).toUpperCase() + traduzida.slice(1)}`
      }
      return `${prefixo} ${rawMsg}`
    }
    return `${prefixo} Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    if (error.message.trim().toLowerCase() === 'failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.trim().toLowerCase() === 'failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado. Tente novamente mais tarde.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().toLowerCase() === 'failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }

  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  if (error.message && error.message.toLowerCase().includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
