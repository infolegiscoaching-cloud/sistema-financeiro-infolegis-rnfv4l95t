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
  data: 'Data',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  conta_bancaria: 'Conta Bancária',
  forma_pagamento: 'Forma de Pagamento',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  nome: 'Nome',
  telefone: 'Telefone',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'The request was cancelled.': 'A requisição foi cancelada.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Value must be unique.': 'já está em uso e deve ser único.',
}

function traduzirMensagemIngles(msg: string): string {
  if (!msg) return ''
  const trimmed = msg.trim()
  if (TRADUCOES_MENSAGENS_COMUNS[trimmed]) {
    return TRADUCOES_MENSAGENS_COMUNS[trimmed]
  }
  if (trimmed === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return trimmed
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  if (!error) {
    return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
  }

  // Erro do PocketBase
  if (error instanceof ClientResponseError) {
    const fields = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fields)
      .map(([campo, detalhe]) => {
        const nomeFormatado = NOMES_CAMPOS_PT[campo] || campo.replace(/_/g, ' ')
        const detalhePt = TRADUCOES_MENSAGENS_COMUNS[detalhe.trim()] || detalhe
        return `${nomeFormatado}: ${detalhePt}`
      })
      .filter(Boolean)

    const prefixo = acao ? `Não foi possível ${acao}` : 'Não foi possível concluir a operação'

    if (detalhesCampos.length > 0) {
      return `${prefixo}: ${detalhesCampos.join(', ')}`
    }

    if (
      error.message &&
      error.message !== 'Failed to update record.' &&
      error.message !== 'Failed to create record.'
    ) {
      return `${prefixo}: ${traduzirMensagemIngles(error.message)}`
    }

    return `${prefixo}. Verifique os dados informados e tente novamente.`
  }

  // Erro padrão JavaScript Error
  if (error instanceof Error) {
    const msg = error.message.trim()
    if (msg === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    return traduzirMensagemIngles(msg)
  }

  if (typeof error === 'string') {
    return traduzirMensagemIngles(error)
  }

  return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (error.message === 'Failed to update record.') {
        return 'Não foi possível atualizar o registro.'
      }
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return traduzirMensagemIngles(error.message) || 'Ocorreu um erro inesperado.'
}
