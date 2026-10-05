import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const TRADUCOES_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  vencimento: 'Vencimento',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  numero_documento: 'Número do Documento',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
}

function traduzirMensagemCampo(msg: string): string {
  const limpa = msg.trim()
  if (/cannot be blank/i.test(limpa)) return 'não pode ficar em branco.'
  if (/is required/i.test(limpa)) return 'é obrigatório.'
  if (/value must be positive/i.test(limpa)) return 'deve ser positivo.'
  if (/failed to create/i.test(limpa)) return 'falha ao cadastrar.'
  if (/failed to update/i.test(limpa)) return 'falha ao atualizar.'
  return limpa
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

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  if (error.message === 'Failed to update record.') {
    const fieldErrors = extractFieldErrors(error)
    const keys = Object.keys(fieldErrors)
    if (keys.length === 0) {
      return 'Não foi possível atualizar o registro.'
    }
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? acao.trim() : 'realizar a operação'

  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeLegivel = TRADUCOES_CAMPOS[campo] || campo
      return `${nomeLegivel}: ${traduzirMensagemCampo(msg)}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoTexto}. Verifique os campos: ${detalhesCampos.join('; ')}`
    }

    if (
      error.response?.message === 'Failed to update record.' ||
      error.message === 'Failed to update record.'
    ) {
      return `Não foi possível ${acaoTexto}. Verifique as permissões ou tente novamente.`
    }

    return `Não foi possível ${acaoTexto}: ${getErrorMessage(error)}`
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoTexto}. Ocorreu um erro inesperado.`
}
