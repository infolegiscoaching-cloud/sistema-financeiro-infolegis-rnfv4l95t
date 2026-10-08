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
  valor_original: 'Valor Original',
  valor_pago: 'Valor Pago',
  saldo_restante: 'Saldo Restante',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  conta_id: 'Conta Bancária',
  categoria_id: 'Categoria',
  setor_id: 'Setor',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  numero_documento: 'Número do Documento',
  observacao: 'Observação',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const MENSAGENS_DETALHE_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Must be a valid email address.': 'deve ser um e-mail válido.',
  'Failed to update record.': 'não foi possível atualizar o registro.',
  'Failed to create record.': 'não foi possível criar o registro.',
  'Value must be positive.': 'deve ser um valor positivo.',
}

function traduzirMensagemTecnica(msg: string): string {
  if (!msg) return 'Ocorreu um erro inesperado.'
  if (MENSAGENS_DETALHE_PT[msg]) return MENSAGENS_DETALHE_PT[msg]
  if (msg.includes('Failed to update record')) return 'Não foi possível atualizar o registro.'
  if (msg.includes('Failed to create record')) return 'Não foi possível criar o registro.'
  if (msg.includes('Failed to delete record')) return 'Não foi possível excluir o registro.'
  if (msg.includes('Cannot be blank')) return 'não pode ficar em branco.'
  if (msg.includes('Something went wrong')) return 'Ocorreu um erro no servidor.'
  return msg
}

export function formatarMensagemErroPt(error: unknown, acaoOuContexto?: string): string {
  const acao = acaoOuContexto ? acaoOuContexto.trim() : 'realizar a operação'

  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data
    const fieldEntries =
      rawData && typeof rawData === 'object'
        ? Object.entries(rawData as Record<string, unknown>)
        : []

    const detalhesCampos: string[] = []
    for (const [campo, item] of fieldEntries) {
      if (
        item &&
        typeof item === 'object' &&
        'message' in item &&
        typeof (item as { message: unknown }).message === 'string'
      ) {
        const nomeFormatado = NOMES_CAMPOS_PT[campo] || campo
        const msgCampo = (item as { message: string }).message
        const msgFormatada = MENSAGENS_DETALHE_PT[msgCampo] || traduzirMensagemTecnica(msgCampo)
        detalhesCampos.push(`${nomeFormatado}: ${msgFormatada}`)
      }
    }

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acao}: ${detalhesCampos.join(', ')}`
    }

    if (error.message) {
      const msgTraduzida = traduzirMensagemTecnica(error.message)
      if (msgTraduzida !== error.message) {
        return `Não foi possível ${acao}: ${msgTraduzida}`
      }
    }

    return `Não foi possível ${acao}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    return traduzirMensagemTecnica(error.message)
  }

  return `Não foi possível ${acao}. Tente novamente mais tarde.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error
      ? traduzirMensagemTecnica(error.message)
      : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemTecnica).join(' ')
  }
  return traduzirMensagemTecnica(error.message || 'Ocorreu um erro inesperado.')
}
