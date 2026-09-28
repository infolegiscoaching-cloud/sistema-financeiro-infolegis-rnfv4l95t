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

export function formatarMensagemErroPt(error: unknown, acao = 'realizar a operação'): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhes: string[] = []

    const mapCampos: Record<string, string> = {
      descricao: 'Descrição',
      valor: 'Valor',
      data_vencimento: 'Data de Vencimento',
      setor: 'Setor',
      cliente: 'Cliente',
      fornecedor: 'Fornecedor',
      conta: 'Conta',
      status: 'Status',
      tipo_documento: 'Tipo de Documento',
      titulo_documento: 'Título do Documento',
      contratante_nome: 'Nome do Contratante',
      token_unico: 'Token do Documento',
    }

    for (const [campo, msg] of Object.entries(fieldErrors)) {
      const nomeCampo = mapCampos[campo] || campo
      let msgTraduzida = msg
      if (msg.toLowerCase().includes('cannot be blank')) {
        msgTraduzida = 'não pode ficar em branco.'
      } else if (msg.toLowerCase().includes('must be positive')) {
        msgTraduzida = 'deve ser um valor positivo.'
      }
      detalhes.push(`${nomeCampo}: ${msgTraduzida}`)
    }

    if (detalhes.length > 0) {
      return `Não foi possível ${acao}. ${detalhes.join(' ')}`
    }

    return `Não foi possível ${acao}. Por favor, verifique os dados informados.`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}
