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
  valor_original: 'Valor Original',
  valor_recebido: 'Valor Recebido',
  valor_pago: 'Valor Pago',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_competencia: 'Data de Competência',
  categoria: 'Categoria',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  status: 'Status',
  forma_pagamento: 'Forma de Pagamento',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  documento: 'Documento',
  turma: 'Turma',
  curso: 'Curso',
}

function traduzirDetalheCampo(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/value must be valid/i.test(m)) return 'deve ser um valor válido.'
  if (/already exists/i.test(m) || /unique constraint/i.test(m))
    return 'já está cadastrado no sistema.'
  if (/invalid email/i.test(m)) return 'e-mail inválido.'
  return m
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeLegivel = NOMES_CAMPOS_PT[campo] || campo.charAt(0).toUpperCase() + campo.slice(1)
      const detalheTraduzido = traduzirDetalheCampo(msg)
      return `${nomeLegivel}: ${detalheTraduzido}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoContexto}. ${detalhesCampos.join(' ')}`
    }

    if (error.status === 400) {
      return `Não foi possível ${acaoContexto}. Verifique os campos informados e tente novamente.`
    }
    if (error.status === 403) {
      return `Permissão negada ao tentar ${acaoContexto}.`
    }
    if (error.status === 404) {
      return `Registro não encontrado ao tentar ${acaoContexto}.`
    }
    if (error.status >= 500) {
      return `Instabilidade momentânea no servidor ao tentar ${acaoContexto}. Tente novamente em instantes.`
    }
    return `Não foi possível ${acaoContexto}.`
  }

  if (error instanceof Error) {
    return error.message
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message === 'Failed to update record.') {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to create record.') {
    return 'Não foi possível criar o registro.'
  }
  if (error instanceof Error && error.message === 'Failed to delete record.') {
    return 'Não foi possível excluir o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
