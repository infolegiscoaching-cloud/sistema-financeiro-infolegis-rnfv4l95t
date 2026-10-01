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

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_emissao: 'Data de emissão',
  categoria: 'Categoria',
  setor: 'Setor',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  documento: 'Documento',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be unique.': 'já está em uso / duplicado.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to authenticate.': 'Falha na autenticação.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
}

function traduzirMensagemIngles(msg: string): string {
  const limpa = msg.trim()
  const lower = limpa.toLowerCase()
  if (TRADUCOES_MENSAGENS[lower]) {
    return TRADUCOES_MENSAGENS[lower]
  }
  return limpa
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixo = acaoContexto
    ? `Não foi possível ${acaoContexto}`
    : 'Não foi possível concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = TRADUCOES_CAMPOS[campo] || campo
          const msgTraduzida = traduzirMensagemIngles(msg)
          return `${nomeCampo}: ${msgTraduzida}`
        })
        .join('; ')
      return `${prefixo}: ${detalhes}`
    }

    if (error.message) {
      const trad = traduzirMensagemIngles(error.message)
      if (trad !== error.message) {
        return `${prefixo}: ${trad}`
      }
    }

    return `${prefixo}. Verifique os dados informados.`
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    const lower = raw.toLowerCase()
    if (TRADUCOES_MENSAGENS[lower]) {
      return TRADUCOES_MENSAGENS[lower]
    }
    return raw
  }

  return `${prefixo}. Erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const lower = error.message.trim().toLowerCase()
      if (TRADUCOES_MENSAGENS[lower]) {
        return TRADUCOES_MENSAGENS[lower]
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  const raw = error.message || ''
  const lower = raw.trim().toLowerCase()
  if (TRADUCOES_MENSAGENS[lower]) {
    return TRADUCOES_MENSAGENS[lower]
  }
  return raw || 'Ocorreu um erro inesperado.'
}
