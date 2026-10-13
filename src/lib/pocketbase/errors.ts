import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const DICIONARIO_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_restante: 'Valor Restante',
  saldo_restante: 'Saldo Restante',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  vencimento: 'Vencimento',
  status: 'Status',
  cliente_id: 'Cliente',
  cliente: 'Cliente',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  parceiro_id: 'Parceiro',
  tipo_pagamento: 'Forma de Pagamento',
  observacao: 'Observação',
  observacoes: 'Observações',
  email: 'E-mail',
  password: 'Senha',
  name: 'Nome',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
}

const DICIONARIO_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'the value must be unique.': 'já está em uso e deve ser único.',
  'value must be positive.': 'deve ser um valor positivo.',
  'value must be positive': 'deve ser um valor positivo.',
  'the length must be between': 'o tamanho deve respeitar os limites permitidos.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar a solicitação.',
}

export function traduzirMensagemErroIngles(mensagem: string): string {
  const msgLower = (mensagem || '').trim().toLowerCase()
  for (const [en, pt] of Object.entries(DICIONARIO_MENSAGENS)) {
    if (msgLower === en || msgLower.startsWith(en) || msgLower.includes(en)) {
      return pt
    }
  }
  return mensagem
}

export function traduzirCampoPt(campo: string): string {
  const chave = campo.toLowerCase().trim()
  if (DICIONARIO_CAMPOS[chave]) return DICIONARIO_CAMPOS[chave]
  // Fallback: capitaliza e substitui underscore por espaço
  return chave
    .split('_')
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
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
      const msg = error.message
      if (msg.toLowerCase().includes('failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      if (msg.toLowerCase().includes('failed to create record')) {
        return 'Não foi possível criar o registro.'
      }
      if (msg.toLowerCase().includes('failed to delete record')) {
        return 'Não foi possível excluir o registro.'
      }
      return msg
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemErroIngles(m)).join(' ')
  }
  const rawMsg = error.message || ''
  if (rawMsg.toLowerCase().includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return traduzirMensagemErroIngles(rawMsg) || 'Ocorreu um erro inesperado.'
}

/**
 * Formata um erro do PocketBase ou erro genérico em uma mensagem clara e amigável em português.
 * Se houver campos com erro de validação (ex: descricao: "Cannot be blank."), lista com seus rótulos traduzidos.
 * Exemplo de saída: "Não foi possível salvar a conciliação: Descrição: não pode ficar em branco."
 */
export function formatarMensagemErroPt(error: unknown, acaoTexto?: string): string {
  const prefixoAcao = acaoTexto
    ? `Não foi possível ${acaoTexto}`
    : 'Não foi possível realizar a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const labelCampo = traduzirCampoPt(campo)
      const msgTraduzida = traduzirMensagemErroIngles(mensagem)
      return `${labelCampo}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      return `${prefixoAcao}: ${detalhesCampos.join('; ')}.`
    }

    const rawMsg = error.message || ''
    if (rawMsg && !rawMsg.toLowerCase().includes('failed to')) {
      return `${prefixoAcao}: ${traduzirMensagemErroIngles(rawMsg)}`
    }

    return `${prefixoAcao}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (msg.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (msg.toLowerCase().includes('failed to delete record')) {
      return 'Não foi possível excluir o registro.'
    }
    if (msg) {
      return msg
    }
  }

  return `${prefixoAcao}. Erro inesperado.`
}
