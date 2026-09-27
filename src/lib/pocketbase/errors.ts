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

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  numero_documento: 'Número do Documento',
  observacoes: 'Observações',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
}

function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be valid/i.test(m)) return 'valor inválido.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/already exists/i.test(m)) return 'já cadastrado.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acao: string = 'realizar a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldEntries = Object.entries(fieldErrors)

    if (fieldEntries.length > 0) {
      const detalhes = fieldEntries
        .map(([campo, msg]) => {
          const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
          return `${nomeCampo}: ${traduzirMensagemValidacao(msg)}`
        })
        .join('; ')
      return `Não foi possível ${acao}. Verifique os campos: ${detalhes}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acao}: registro não encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acao}: permissão negada.`
    }
    if (error.message && /failed to (update|create|delete) record/i.test(error.message)) {
      return `Não foi possível ${acao}. Ocorreu uma falha ao atualizar o registro no servidor.`
    }
    return `Não foi possível ${acao}. ${error.message || 'Erro inesperado no servidor.'}`
  }

  if (error instanceof Error) {
    if (/failed to (update|create|delete) record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acao}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (/failed to (update|create|delete) record/i.test(error.message)) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) return msgs.join(' ')
  if (error.message && /failed to (update|create|delete) record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
