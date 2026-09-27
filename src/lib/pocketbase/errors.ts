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
  vencimento: 'Vencimento',
  data_vencimento: 'Data de Vencimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  categoria: 'Categoria',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  tipo: 'Tipo',
}

function traduzirDetalheErro(mensagem: string): string {
  const msgTrim = mensagem.trim()
  if (/cannot be blank/i.test(msgTrim)) return 'não pode ficar em branco.'
  if (/value must be positive/i.test(msgTrim)) return 'deve ser um valor positivo.'
  if (/must be unique/i.test(msgTrim)) return 'já está em uso e deve ser único.'
  if (/invalid email/i.test(msgTrim)) return 'e-mail inválido.'
  return msgTrim
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto: string = 'executar a operação',
): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries
        .map(([campo, msg]) => {
          const nomePt = NOMES_CAMPOS_PT[campo] || campo
          const msgPt = traduzirDetalheErro(msg)
          return `${nomePt}: ${msgPt}`
        })
        .join('; ')
      return `Não foi possível ${acaoContexto}. ${detalhes}`
    }

    if (error.status === 404) {
      return `Não foi possível ${acaoContexto}: registro não encontrado.`
    }
    if (error.status === 403) {
      return `Não foi possível ${acaoContexto}: permissão negada.`
    }
    return `Não foi possível ${acaoContexto}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    if (/failed to update record/i.test(error.message)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(error.message)) {
      return 'Não foi possível cadastrar o registro.'
    }
    if (/failed to delete record/i.test(error.message)) {
      return 'Não foi possível remover o registro.'
    }
    return error.message
  }

  return `Não foi possível ${acaoContexto}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (/failed to update record/i.test(error.message)) {
        return 'Não foi possível atualizar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.values(fieldErrors)
  if (msgs.length > 0) {
    return msgs.map(traduzirDetalheErro).join(' ')
  }
  if (error.message && /failed to update record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  return error.message || 'Ocorreu um erro inesperado.'
}
