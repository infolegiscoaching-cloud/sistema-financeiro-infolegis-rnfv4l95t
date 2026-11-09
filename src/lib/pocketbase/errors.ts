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

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? `Não foi possível ${acao}.` : 'Não foi possível concluir a operação.'

  if (!error) return acaoTexto

  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data
    if (rawData && typeof rawData === 'object') {
      const fieldEntries = Object.entries(rawData)
      const fieldMsgs: string[] = []

      for (const [campo, val] of fieldEntries) {
        if (!val) continue
        let detalhe = ''
        if (typeof val === 'string') {
          detalhe = val
        } else if (typeof val === 'object' && 'message' in (val as Record<string, unknown>)) {
          detalhe = String((val as Record<string, unknown>).message || '')
        }

        // Traduz mensagens comuns do PocketBase
        let detalhePt = detalhe
        if (/cannot be blank/i.test(detalhe)) {
          detalhePt = 'não pode ficar em branco.'
        } else if (/must be positive/i.test(detalhe)) {
          detalhePt = 'deve ser um valor positivo.'
        } else if (/unique/i.test(detalhe)) {
          detalhePt = 'já está em uso / duplicado.'
        } else if (/failed to update record/i.test(detalhe)) {
          detalhePt = 'falha ao atualizar o registro.'
        }

        const nomeAmigavelCampo = traduzirNomeCampo(campo)
        if (detalhePt) {
          fieldMsgs.push(`${nomeAmigavelCampo}: ${detalhePt}`)
        }
      }

      if (fieldMsgs.length > 0) {
        return `${acaoTexto} ${fieldMsgs.join(' ')}`
      }
    }

    const respMsg = error.response?.message || error.message || ''
    if (/failed to update record/i.test(respMsg)) {
      return acao ? `${acaoTexto}` : 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(respMsg)) {
      return acao ? `${acaoTexto}` : 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(respMsg)) {
      return acao ? `${acaoTexto}` : 'Não foi possível excluir o registro.'
    }

    return acaoTexto
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (/failed to update record/i.test(msg)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(msg)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(msg)) {
      return 'Não foi possível excluir o registro.'
    }
    return msg || acaoTexto
  }

  if (typeof error === 'string') {
    if (/failed to update record/i.test(error)) {
      return 'Não foi possível atualizar o registro.'
    }
    return error
  }

  return acaoTexto
}

function traduzirNomeCampo(campo: string): string {
  const mapa: Record<string, string> = {
    descricao: 'Descrição',
    valor: 'Valor',
    data_vencimento: 'Data de Vencimento',
    vencimento: 'Vencimento',
    cliente: 'Cliente',
    nome: 'Nome',
    status: 'Status',
    setor: 'Setor',
    tipo: 'Tipo',
    cpf: 'CPF',
    cnpj: 'CNPJ',
    cpf_cnpj: 'CPF/CNPJ',
    telefone: 'Telefone',
    email: 'E-mail',
    observacao: 'Observação',
    saldo_restante: 'Saldo Restante',
    valor_pago: 'Valor Pago',
  }
  return mapa[campo] || campo.charAt(0).toUpperCase() + campo.slice(1)
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const rawData = error.response?.data
    if (rawData && typeof rawData === 'object') {
      const fieldErrors = extractFieldErrors(error)
      const msgs = Object.values(fieldErrors)
      if (msgs.length > 0) return msgs.join(' ')
    }
    const respMsg = error.response?.message || error.message || ''
    if (/failed to update record/i.test(respMsg)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(respMsg)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(respMsg)) {
      return 'Não foi possível excluir o registro.'
    }
    return respMsg || 'Ocorreu um erro inesperado.'
  }
  if (error instanceof Error) {
    if (/failed to update record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(error.message)) {
      return 'Não foi possível criar o registro.'
    }
    if (/failed to delete record/i.test(error.message)) {
      return 'Não foi possível excluir o registro.'
    }
    return error.message || 'Ocorreu um erro inesperado.'
  }
  return 'Ocorreu um erro inesperado.'
}
