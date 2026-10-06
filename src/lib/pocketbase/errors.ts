import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

// Mapeamento amigável de nomes técnicos de campos para rótulos em português
const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  tipo_pagamento: 'Forma de pagamento',
  forma_pagamento: 'Forma de pagamento',
  tipo_pessoa: 'Tipo de pessoa',
  tipo_saida: 'Tipo de saída',
  setor: 'Setor',
  origem: 'Origem/Subdivisão',
  curso: 'Curso',
  numero_documento: 'Número do documento',
  cpf_cnpj: 'CPF/CNPJ',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
}

// Mapeamento de mensagens técnicas do PocketBase para português claro
function traduzirMensagemValidacao(mensagem: string): string {
  const limpa = mensagem.trim().replace(/\.$/, '')
  const minuscula = limpa.toLowerCase()

  if (
    minuscula.includes('cannot be blank') ||
    minuscula.includes('is required') ||
    minuscula.includes('cannot be empty')
  ) {
    return 'não pode ficar em branco.'
  }
  if (
    minuscula.includes('must be positive') ||
    minuscula.includes('value must be positive') ||
    minuscula.includes('greater than 0')
  ) {
    return 'deve ser positivo.'
  }
  if (minuscula.includes('must be unique') || minuscula.includes('already exists')) {
    return 'já está em uso / já cadastrado.'
  }
  if (minuscula.includes('invalid') || minuscula.includes('not a valid')) {
    return 'é inválido.'
  }

  return `${limpa}.`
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
 * Traduz mensagens técnicas comuns em inglês para português
 */
function traduzirMensagemGenerica(msg: string): string {
  const m = msg.trim()
  if (/failed to update record/i.test(m)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (/failed to create record/i.test(m)) {
    return 'Não foi possível criar o registro.'
  }
  if (/failed to delete record/i.test(m)) {
    return 'Não foi possível excluir o registro.'
  }
  if (/failed to authenticate/i.test(m)) {
    return 'Falha na autenticação.'
  }
  if (/something went wrong/i.test(m) || /an unexpected error occurred/i.test(m)) {
    return 'Ocorreu um erro inesperado no servidor.'
  }
  return m
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemGenerica(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const entries = Object.entries(fieldErrors)
  if (entries.length > 0) {
    const mensagens = entries.map(([campo, msg]) => {
      const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
      return `${nomeCampo}: ${traduzirMensagemValidacao(msg)}`
    })
    return mensagens.join(' ')
  }
  return traduzirMensagemGenerica(error.message || 'Ocorreu um erro inesperado.')
}

/**
 * Formata erros de operações do PocketBase e erros genéricos para uma mensagem amigável em português.
 * Se houver campos detalhados de validação (ex: descricao: "Cannot be blank."), traduz cada campo.
 * @param error Erro capturado (ClientResponseError, Error genérico ou unknown)
 * @param acaoContexto Descrição da ação que falhou (ex: 'atualizar a receita', 'salvar a conciliação')
 */
export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto ? `Não foi possível ${acaoContexto}.` : null

  // Se não for ClientResponseError do PocketBase
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const msg = error.message.trim()
      if (/failed to update record/i.test(msg)) {
        return 'Não foi possível atualizar o registro.'
      }
      if (/failed to create record/i.test(msg)) {
        return 'Não foi possível criar o registro.'
      }
      if (/failed to delete record/i.test(msg)) {
        return 'Não foi possível excluir o registro.'
      }
      return msg || 'Ocorreu um erro inesperado.'
    }
    return prefixoAcao || 'Ocorreu um erro inesperado ao processar a solicitação.'
  }

  // Erro do PocketBase (ClientResponseError)
  const fieldErrors = extractFieldErrors(error)
  const entries = Object.entries(fieldErrors)

  if (entries.length > 0) {
    const detalhes = entries.map(([campo, msg]) => {
      const nomePt = NOMES_CAMPOS_PT[campo] || campo
      const msgPt = traduzirMensagemValidacao(msg)
      return `${nomePt}: ${msgPt}`
    })

    const detalhesTexto = detalhes.join(' ')
    return prefixoAcao ? `${prefixoAcao} ${detalhesTexto}` : detalhesTexto
  }

  // Sem detalhes de campo, checar código de status
  if (error.status === 404) {
    return prefixoAcao
      ? `${prefixoAcao} Registro não encontrado.`
      : 'O registro solicitado não foi encontrado.'
  }
  if (error.status === 403 || error.status === 401) {
    return prefixoAcao
      ? `${prefixoAcao} Você não tem permissão para realizar esta operação.`
      : 'Você não tem permissão para realizar esta operação.'
  }

  if (error.status >= 500) {
    return prefixoAcao
      ? `${prefixoAcao} Erro interno no servidor. Tente novamente em alguns instantes.`
      : 'Erro interno no servidor. Tente novamente em alguns instantes.'
  }

  // Caso genérico com acaoContexto
  if (prefixoAcao) {
    return `${prefixoAcao} Verifique os dados informados e tente novamente.`
  }

  return traduzirMensagemGenerica(error.message || 'Ocorreu um erro ao processar os dados.')
}
