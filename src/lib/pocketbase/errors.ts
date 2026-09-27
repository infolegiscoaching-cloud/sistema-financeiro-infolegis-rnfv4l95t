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
  setor: 'Setor',
  data_vencimento: 'Data de Vencimento',
  data_recebimento: 'Data de Recebimento',
  cliente: 'Cliente',
  origem: 'Origem',
  status: 'Status',
  token: 'Token',
  token_unico: 'Token único',
  contratante_nome: 'Nome do Contratante',
  contratante_telefone: 'Telefone do Contratante',
  contratante_email: 'E-mail do Contratante',
  assinatura_nome: 'Nome da Assinatura',
  assinatura_imagem: 'Imagem da Assinatura',
}

const TRADUCOES_ERROS_BRUTOS: Record<string, string> = {
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to authenticate.': 'Falha na autenticação. Verifique seus dados.',
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'the request requires valid record authorization token.':
    'Sessão expirada ou não autorizada. Faça login novamente.',
  'an unexpected error occurred.': 'Ocorreu um erro inesperado.',
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (!error) {
    return acaoContexto ? `Não foi possível ${acaoContexto}.` : 'Ocorreu um erro na operação.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = MAPEAMENTO_CAMPOS_PT[campo] || campo
          let msgTraduzida = msg
          const msgLower = (msg || '').trim().toLowerCase()
          if (TRADUCOES_ERROS_BRUTOS[msgLower]) {
            msgTraduzida = TRADUCOES_ERROS_BRUTOS[msgLower]
          }
          return `${nomeCampo}: ${msgTraduzida}`
        })
        .join('; ')

      if (acaoContexto) {
        return `Não foi possível ${acaoContexto}. Verifique os campos: ${detalhes}.`
      }
      return `Verifique os dados informados: ${detalhes}.`
    }

    const rawMsg = (error.message || '').trim()
    const lower = rawMsg.toLowerCase()
    if (TRADUCOES_ERROS_BRUTOS[lower]) {
      return acaoContexto
        ? `Não foi possível ${acaoContexto}. ${TRADUCOES_ERROS_BRUTOS[lower]}`
        : TRADUCOES_ERROS_BRUTOS[lower]
    }

    if (acaoContexto) {
      return `Não foi possível ${acaoContexto}. Por favor, tente novamente.`
    }
  }

  if (error instanceof Error) {
    const rawMsg = error.message.trim()
    const lower = rawMsg.toLowerCase()
    if (TRADUCOES_ERROS_BRUTOS[lower]) {
      return TRADUCOES_ERROS_BRUTOS[lower]
    }
    return rawMsg
  }

  if (typeof error === 'string') {
    const lower = error.toLowerCase().trim()
    if (TRADUCOES_ERROS_BRUTOS[lower]) {
      return TRADUCOES_ERROS_BRUTOS[lower]
    }
    return error
  }

  return acaoContexto ? `Não foi possível ${acaoContexto}.` : 'Ocorreu uma falha inesperada.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) return msgs.join(' ')
    const raw = (error.message || '').trim().toLowerCase()
    if (TRADUCOES_ERROS_BRUTOS[raw]) return TRADUCOES_ERROS_BRUTOS[raw]
    return error.message || 'Ocorreu um erro inesperado.'
  }

  if (error instanceof Error) {
    const raw = error.message.trim().toLowerCase()
    if (TRADUCOES_ERROS_BRUTOS[raw]) return TRADUCOES_ERROS_BRUTOS[raw]
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}
