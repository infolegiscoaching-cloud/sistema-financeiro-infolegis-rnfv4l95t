import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

// Mapeamento amigável de nomes de campos para português
const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_recebimento: 'Data de recebimento',
  data_pagamento: 'Data de pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subsetor: 'Subdivisão',
  tipo_pagamento: 'Forma de pagamento',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  conta: 'Conta bancária',
  numero_documento: 'Número do documento',
  tipo_ajuste: 'Tipo de ajuste',
  valor_ajuste: 'Valor do ajuste',
}

// Mapeamento de mensagens técnicas comuns do PocketBase/backend para português
const MENSAGENS_COMUNS_PT: Record<string, string> = {
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Falha na autenticação.',
  'The request was cancelled.': 'A requisição foi cancelada.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar a requisição.',
}

// Mapeamento de mensagens de validação de campo
const MENSAGENS_VALIDACAO_PT: Record<string, string> = {
  'Cannot be blank.': 'não pode ficar em branco.',
  'Value must be positive.': 'deve ser um valor positivo.',
  'Must be a valid email.': 'deve ser um e-mail válido.',
  'Must be unique.': 'já está cadastrado no sistema.',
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

/**
 * Traduz e formata erros retornados pelo PocketBase ou exceções em geral
 * para mensagens legíveis em português, permitindo contextualizar a ação.
 *
 * @param error Erro capturado no bloco catch (ClientResponseError, Error ou unknown)
 * @param acao Ação executada (ex: 'atualizar a receita', 'salvar a conciliação')
 * @returns Mensagem pronta em português
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  if (!error) {
    return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
  }

  // 1. Se for ClientResponseError do PocketBase
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    // Se houver erros detalhados de validação por campo
    if (fieldEntries.length > 0) {
      const detalhesTraduzidos = fieldEntries.map(([field, rawMsg]) => {
        const nomeAmigavel = NOMES_CAMPOS_PT[field] || field
        const msgTraduzida = MENSAGENS_VALIDACAO_PT[rawMsg] || rawMsg
        return `${nomeAmigavel}: ${msgTraduzida}`
      })

      const prefixo = acao ? `Não foi possível ${acao}. ` : 'Não foi possível salvar o registro. '
      return `${prefixo}Verifique os seguintes campos: ${detalhesTraduzidos.join(', ')}`
    }

    // Se o backend retornou mensagem de erro de alto nível (ex: 'Failed to update record.')
    const responseMsg = (error.response?.message || error.message || '').trim()
    if (responseMsg && MENSAGENS_COMUNS_PT[responseMsg]) {
      if (acao) {
        return `Não foi possível ${acao}.`
      }
      return MENSAGENS_COMUNS_PT[responseMsg]
    }

    if (acao) {
      return `Não foi possível ${acao}.`
    }
    return 'Não foi possível salvar os dados no servidor.'
  }

  // 2. Se for uma instância padrão de Error
  if (error instanceof Error) {
    const raw = error.message.trim()
    // Caso seja a mensagem padrão do PocketBase vinda como Error comum
    if (MENSAGENS_COMUNS_PT[raw]) {
      return MENSAGENS_COMUNS_PT[raw]
    }
    // Caso seja mensagem já traduzida ou de rede
    return error.message
  }

  // 3. Fallback genérico
  return acao ? `Não foi possível ${acao}.` : 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && MENSAGENS_COMUNS_PT[error.message.trim()]) {
    return MENSAGENS_COMUNS_PT[error.message.trim()]
  }

  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }

  const responseMsg = (error.response?.message || error.message || '').trim()
  if (responseMsg && MENSAGENS_COMUNS_PT[responseMsg]) {
    return MENSAGENS_COMUNS_PT[responseMsg]
  }

  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
