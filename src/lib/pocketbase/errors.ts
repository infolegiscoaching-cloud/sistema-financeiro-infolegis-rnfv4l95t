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

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'An unexpected error occurred.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'An unexpected error occurred.'
}

const FIELD_LABELS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  nome: 'Nome',
  data: 'Data',
  vencimento: 'Vencimento',
  competencia: 'Competência',
  cliente: 'Cliente',
  categoria: 'Categoria',
  conta: 'Conta',
  status: 'Status',
  observacoes: 'Observações',
  email: 'E-mail',
  telefone: 'Telefone',
  cpf_cnpj: 'CPF/CNPJ',
  endereco: 'Endereço',
  aluno: 'Aluno',
  turma: 'Turma',
  contratante: 'Contratante',
}

function traduzirMensagemPb(message: string): string {
  const m = message.toLowerCase()
  if (m.includes('cannot be blank') || m.includes('required')) {
    return 'não pode ficar em branco.'
  }
  if (m.includes('must be a valid') || m.includes('invalid')) {
    return 'está em formato inválido.'
  }
  if (m.includes('value must be positive') || m.includes('must be > 0')) {
    return 'deve ser maior que zero.'
  }
  if (m.includes('not less than') || m.includes('min')) {
    return 'está abaixo do mínimo permitido.'
  }
  if (m.includes('not greater than') || m.includes('max')) {
    return 'está acima do máximo permitido.'
  }
  if (m.includes('must be a date')) {
    return 'deve ser uma data válida.'
  }
  if (m.includes('length must be')) {
    return 'tem tamanho fora do permitido.'
  }
  return message
}

function capitalizar(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export function formatarMensagemErroPt(error: unknown, acao: string): string {
  const prefixo = `Não foi possível ${acao}`
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entradas = Object.entries(fieldErrors)
    if (entradas.length > 0) {
      const detalhes = entradas
        .map(
          ([field, msg]) =>
            `${FIELD_LABELS_PT[field] ?? capitalizar(field)} ${traduzirMensagemPb(msg)}`,
        )
        .join(' ')
      return `${prefixo}. ${detalhes}`
    }
    const raw = error.message || ''
    if (raw.toLowerCase().includes('failed to update record')) {
      return `${prefixo} o registro.`
    }
    if (raw.toLowerCase().includes('failed to create record')) {
      return `${prefixo} o registro.`
    }
    return `${prefixo}. ${raw}`
  }
  if (error instanceof Error) {
    if (error.message.toLowerCase().includes('failed to update record')) {
      return `${prefixo} o registro.`
    }
    if (error.message.toLowerCase().includes('failed to create record')) {
      return `${prefixo} o registro.`
    }
    return error.message
  }
  return `${prefixo}.`
}
