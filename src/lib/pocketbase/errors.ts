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
  meio_pagamento: 'Forma de Pagamento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
}

function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/value must be unique/i.test(m)) return 'já está cadastrado e deve ser único.'
  if (/invalid email/i.test(m)) return 'e-mail inválido.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoTexto: string = 'realizar esta operação',
): string {
  if (error instanceof ClientResponseError) {
    const fields = extractFieldErrors(error)
    const fieldKeys = Object.keys(fields)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const rotulo = NOMES_CAMPOS_PT[k] || k
          const detalhe = traduzirMensagemValidacao(fields[k])
          return `${rotulo}: ${detalhe}`
        })
        .join(' ')
      return `Não foi possível ${acaoTexto}. Detalhes: ${detalhes}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acaoTexto}: registro não encontrado.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Não foi possível ${acaoTexto}: permissão negada.`
    }
    return `Não foi possível ${acaoTexto}. Ocorreu uma falha no servidor.`
  }

  if (error instanceof Error) {
    const raw = error.message || ''
    if (/failed to update record/i.test(raw)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(raw)) {
      return 'Não foi possível cadastrar o registro.'
    }
    if (/failed to delete record/i.test(raw)) {
      return 'Não foi possível remover o registro.'
    }
    return raw || `Não foi possível ${acaoTexto}.`
  }

  return `Não foi possível ${acaoTexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && /failed to update record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
