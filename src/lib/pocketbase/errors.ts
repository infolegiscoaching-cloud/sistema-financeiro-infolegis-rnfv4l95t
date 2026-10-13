import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export function traduzirCampoPt(campo: string): string {
  const mapaCampos: Record<string, string> = {
    descricao: 'Descrição',
    valor: 'Valor',
    data_vencimento: 'Data de Vencimento',
    data_pagamento: 'Data de Pagamento',
    data_emissao: 'Data de Emissão',
    cliente: 'Cliente',
    fornecedor: 'Fornecedor',
    status: 'Status',
    conta: 'Conta Bancária',
    setor: 'Setor',
    subsetor: 'Subsetor',
    observacao: 'Observação',
    observacoes: 'Observações',
    valor_pago: 'Valor Pago',
    valor_recebido: 'Valor Recebido',
    saldo_restante: 'Saldo Restante',
    nome: 'Nome',
    email: 'E-mail',
    telefone: 'Telefone',
    cpf: 'CPF',
    cnpj: 'CNPJ',
    documento: 'Documento',
  }

  return mapaCampos[campo] || campo
}

export function traduzirMensagemErroIngles(msg: string): string {
  if (!msg) return ''
  const trimmed = msg.trim()

  const mapaMensagens: Record<string, string> = {
    'Cannot be blank.': 'não pode ficar em branco.',
    'Failed to update record.': 'Não foi possível atualizar o registro.',
    'Failed to create record.': 'Não foi possível criar o registro.',
    'Failed to delete record.': 'Não foi possível excluir o registro.',
    'The request requires valid administrator authorization.':
      'Ação requer autorização de administrador.',
    'Value must be positive.': 'o valor deve ser positivo.',
    'Value must be numeric.': 'o valor deve ser numérico.',
    'Must be a valid email address.': 'deve ser um endereço de e-mail válido.',
    'Must be unique.': 'já está em uso e deve ser único.',
    'Record not found.': 'Registro não encontrado.',
  }

  if (mapaMensagens[trimmed]) {
    return mapaMensagens[trimmed]
  }

  if (trimmed.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (trimmed.includes('Failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (trimmed.includes('Failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }

  return trimmed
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

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const prefixo = acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeCampo = traduzirCampoPt(campo)
      const msgTraduzida = traduzirMensagemErroIngles(msg)
      return `${nomeCampo}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `${prefixo} ${detalhesCampos.join(' ')}`
    }

    const mensagemPocketbase = error.response?.message || error.message
    if (mensagemPocketbase) {
      const traduzida = traduzirMensagemErroIngles(mensagemPocketbase)
      if (traduzida && !traduzida.toLowerCase().includes('failed to')) {
        return traduzida
      }
    }

    return prefixo
  }

  if (error instanceof Error) {
    const msg = error.message
    const traduzida = traduzirMensagemErroIngles(msg)
    if (traduzida !== msg) {
      return traduzida
    }
    return msg || prefixo
  }

  return prefixo
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const trad = traduzirMensagemErroIngles(error.message)
      return trad || error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemErroIngles(m)).join(' ')
  }
  const pbMsg = error.response?.message || error.message
  if (pbMsg) {
    return traduzirMensagemErroIngles(pbMsg)
  }
  return 'Ocorreu um erro inesperado.'
}
