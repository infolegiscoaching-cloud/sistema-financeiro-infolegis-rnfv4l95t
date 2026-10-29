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
  data_vencimento: 'Data de vencimento',
  data_emissao: 'Data de emissão',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  status: 'Status',
  forma_pagamento: 'Forma de pagamento',
  observacao: 'Observação',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
}

const MAPEAMENTO_MENSAGENS_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar a solicitação.',
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  // Mensagem direta se for string
  if (typeof error === 'string') {
    if (error === 'Failed to update record.') return 'Não foi possível atualizar o registro.'
    return error
  }

  // Tratamento de ClientResponseError do PocketBase
  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data
    if (rawData && typeof rawData === 'object') {
      const detalhesCampos: string[] = []
      for (const [campo, item] of Object.entries(rawData)) {
        const nomeAmigavel = MAPEAMENTO_CAMPOS_PT[campo] || campo
        let msgCampo = ''
        if (
          item &&
          typeof item === 'object' &&
          'message' in item &&
          typeof (item as { message: unknown }).message === 'string'
        ) {
          msgCampo = (item as { message: string }).message
        } else if (typeof item === 'string') {
          msgCampo = item
        }
        if (msgCampo) {
          const traduzida = MAPEAMENTO_MENSAGENS_PT[msgCampo] || msgCampo
          detalhesCampos.push(`${nomeAmigavel}: ${traduzida}`)
        }
      }
      if (detalhesCampos.length > 0) {
        return `Não foi possível ${acaoContexto}. Verifique os campos: ${detalhesCampos.join('; ')}`
      }
    }

    if (error.response?.message) {
      const msg = error.response.message
      if (MAPEAMENTO_MENSAGENS_PT[msg])
        return `Não foi possível ${acaoContexto}. ${MAPEAMENTO_MENSAGENS_PT[msg]}`
      if (msg === 'Failed to update record.') return `Não foi possível ${acaoContexto}.`
    }

    return `Não foi possível ${acaoContexto}.`
  }

  // Tratamento de Error padrão do JS
  if (error instanceof Error) {
    if (error.message === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message === 'Failed to create record.') {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoContexto}.`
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
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
