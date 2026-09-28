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

export const MAPA_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  status: 'Status',
  setor: 'Setor',
  fornecedor: 'Fornecedor',
  cliente: 'Cliente',
  conta: 'Conta',
  curso: 'Curso',
  tipo_pagamento: 'Forma de Pagamento',
  html_documento: 'HTML do Documento',
  assinatura_imagem: 'Imagem da Assinatura',
  assinatura_nome: 'Nome do Assinante',
  token_unico: 'Token Único',
  tipo_documento: 'Tipo de Documento',
  contratante_nome: 'Nome do Contratante',
  subdivisoes: 'Subdivisões',
  nome: 'Nome',
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acao = acaoContexto ? ` ${acaoContexto}` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors)
      .map(([campo, msg]) => {
        const nomeFormatado = MAPA_CAMPOS_PT[campo] || campo
        const msgPt = traduzirMensagemValidacao(msg)
        return `${nomeFormatado}: ${msgPt}`
      })
      .join('; ')

    if (detalhesCampos) {
      return `Não foi possível${acao}. Verifique os campos: ${detalhesCampos}.`
    }

    if (error.status === 404) {
      return `Não foi possível${acao}: registro não encontrado.`
    }
    if (error.status === 403) {
      return `Não foi possível${acao}: permissão negada.`
    }
    if (error.status === 400) {
      return `Não foi possível${acao}: dados inválidos ou incompletos.`
    }
    return `Não foi possível${acao}. Ocorreu um erro ao comunicar com o servidor.`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (error.message.includes('Failed to delete record')) {
      return 'Não foi possível remover o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

function traduzirMensagemValidacao(msg: string): string {
  if (msg.toLowerCase().includes('cannot be blank')) {
    return 'não pode ficar em branco'
  }
  if (msg.toLowerCase().includes('value must be positive')) {
    return 'deve ser um valor positivo'
  }
  if (msg.toLowerCase().includes('must be no more than')) {
    return 'excedeu o tamanho máximo permitido'
  }
  if (msg.toLowerCase().includes('must be a valid email')) {
    return 'deve ser um e-mail válido'
  }
  return msg
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
