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

const DICIONARIO_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  vencimento: 'Data de Vencimento',
  data_vencimento: 'Data de Vencimento',
  data_competencia: 'Data de Competência',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  categoria: 'Categoria',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  forma_pagamento: 'Forma de Pagamento',
  meio_pagamento: 'Meio de Pagamento',
  status: 'Status',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  conta_bancaria: 'Conta Bancária',
  observacao: 'Observação',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemPocketBase(msgOriginal: string): string {
  const msgLower = (msgOriginal || '').toLowerCase()
  if (
    msgLower.includes('cannot be blank') ||
    msgLower.includes('is required') ||
    msgLower.includes('missing')
  ) {
    return 'não pode ficar em branco.'
  }
  if (msgLower.includes('value must be positive') || msgLower.includes('must be greater than 0')) {
    return 'deve ser um valor positivo.'
  }
  if (msgLower.includes('invalid') || msgLower.includes('not valid')) {
    return 'valor inválido.'
  }
  if (msgLower.includes('unique') || msgLower.includes('already exists')) {
    return 'já está em uso / cadastrado.'
  }
  return msgOriginal
}

export function formatarMensagemErroPt(error: unknown, acaoOuContexto?: string): string {
  const prefixoAcao = acaoOuContexto
    ? acaoOuContexto.startsWith('salvar') ||
      acaoOuContexto.startsWith('atualizar') ||
      acaoOuContexto.startsWith('cadastrar') ||
      acaoOuContexto.startsWith('reabrir') ||
      acaoOuContexto.startsWith('remover') ||
      acaoOuContexto.startsWith('trocar') ||
      acaoOuContexto.startsWith('restaurar') ||
      acaoOuContexto.startsWith('criar')
      ? `Não foi possível ${acaoOuContexto}.`
      : `Não foi possível realizar ${acaoOuContexto}.`
    : 'Não foi possível concluir a operação.'

  if (error instanceof ClientResponseError) {
    const rawMsg = error.message || ''
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys.map((campo) => {
        const nomeCampo = DICIONARIO_CAMPOS[campo] || campo.charAt(0).toUpperCase() + campo.slice(1)
        const msgPt = traduzirMensagemPocketBase(fieldErrors[campo])
        return `${nomeCampo}: ${msgPt}`
      })
      return `${prefixoAcao} ${detalhes.join(' ')}`
    }

    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return `${prefixoAcao} Verifique os dados informados.`
    }
    if (rawMsg.toLowerCase().includes('failed to create record')) {
      return `${prefixoAcao} Verifique se os campos obrigatórios estão preenchidos.`
    }
    if (rawMsg.toLowerCase().includes('failed to delete record')) {
      return `${prefixoAcao} O registro pode estar vinculado a outros dados.`
    }

    return `${prefixoAcao} ${traduzirMensagemPocketBase(rawMsg)}`.trim()
  }

  if (error instanceof Error) {
    const msg = error.message.trim()
    if (msg.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (msg.toLowerCase().includes('failed to delete record')) {
      return 'Não foi possível remover o registro.'
    }
    if (msg.toLowerCase().includes('network') || msg.toLowerCase().includes('fetch')) {
      return 'Falha de conexão com o servidor. Verifique sua internet.'
    }
    return msg || prefixoAcao
  }

  return prefixoAcao
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    if (error.message.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemPocketBase).join(' ')
  }
  if (error.message && error.message.toLowerCase().includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
