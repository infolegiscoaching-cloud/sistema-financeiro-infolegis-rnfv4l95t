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

const DICIONARIO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  data_pagamento: 'Data de Pagamento',
  setor: 'Setor',
  origem: 'Subdivisão/Origem',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta Bancária/Caixa',
  tipo_pagamento: 'Tipo de Pagamento',
  status: 'Status',
  numero_documento: 'Número do Documento',
  cpf_cnpj: 'CPF/CNPJ',
  nome: 'Nome',
  email: 'E-mail',
}

const DICIONARIO_MENSAGENS_ERRO_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'value must be positive.': 'deve ser um valor positivo maior que zero.',
  'value must be positive': 'deve ser um valor positivo maior que zero.',
  'must be a valid email address.': 'deve ser um e-mail válido.',
  'must be unique.': 'já está cadastrado e precisa ser único.',
  'failed to create record.': 'Não foi possível cadastrar o registro no banco de dados.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to authenticate.': 'Falha de autenticação. Verifique suas credenciais.',
  'the request was cancelled.': 'A requisição foi cancelada.',
  'failed to fetch': 'Não foi possível conectar ao servidor. Verifique sua conexão de rede.',
  'network error': 'Erro de conexão com a rede. Verifique seu sinal de internet.',
}

function traduzirMensagemInglesParaPt(mensagem: string): string {
  if (!mensagem) return ''
  const trimmed = mensagem.trim()
  const lower = trimmed.toLowerCase()

  if (DICIONARIO_MENSAGENS_ERRO_PT[lower]) {
    return DICIONARIO_MENSAGENS_ERRO_PT[lower]
  }

  if (lower.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower.includes('failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (lower.includes('failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }
  if (lower.includes('failed to fetch') || lower.includes('network error')) {
    return 'Falha de comunicação com o servidor. Verifique sua conexão de rede.'
  }

  return trimmed
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acaoPadrao = acaoContexto ? ` ${acaoContexto}` : ' salvar a conta'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = DICIONARIO_CAMPOS_PT[campo] || campo
          const msgTraduzida = traduzirMensagemInglesParaPt(msg)
          return `${nomeCampo}: ${msgTraduzida}`
        })
        .join('; ')
      return `Não foi possível${acaoPadrao}. Verifique os campos informados (${detalhes}).`
    }

    const rawMessage = error.response?.message || error.message
    if (rawMessage) {
      const traduzida = traduzirMensagemInglesParaPt(rawMessage)
      if (
        traduzida &&
        !traduzida.toLowerCase().includes('failed to update record') &&
        !traduzida.toLowerCase().includes('failed to create record')
      ) {
        return traduzida
      }
    }

    return `Não foi possível${acaoPadrao}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    const lower = raw.toLowerCase()
    if (lower.includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (lower.includes('failed to create record')) {
      return 'Não foi possível cadastrar o registro.'
    }
    if (lower.includes('failed to fetch') || lower.includes('network error')) {
      return 'Falha de conexão com o servidor.'
    }
    return raw || `Não foi possível${acaoPadrao}.`
  }

  return `Não foi possível${acaoPadrao}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const lower = error.message.toLowerCase()
      if (lower.includes('failed to update record')) {
        return 'Não foi possível atualizar o registro.'
      }
      if (lower.includes('failed to create record')) {
        return 'Não foi possível cadastrar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }

  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemInglesParaPt(m)).join(' ')
  }

  const raw = error.response?.message || error.message
  if (raw) {
    return traduzirMensagemInglesParaPt(raw)
  }

  return 'Ocorreu um erro inesperado.'
}
