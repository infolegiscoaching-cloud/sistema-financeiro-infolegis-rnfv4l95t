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

const DICIONARIO_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  vencimento: 'Vencimento',
  data_vencimento: 'Data de Vencimento',
  status: 'Status',
  setor: 'Setor',
  tipo: 'Tipo',
  cliente: 'Cliente',
  aluno: 'Aluno',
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
  if (/must be unique/i.test(m)) return 'já existe um cadastro com este valor.'
  if (/invalid format/i.test(m)) return 'formato inválido.'
  return m
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acao = acaoContexto ? ` ${acaoContexto}` : ' realizar a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeCampoPt = DICIONARIO_CAMPOS_PT[campo.toLowerCase()] || campo
      return `${nomeCampoPt}: ${traduzirMensagemValidacao(msg)}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível${acao}. Verifique os seguintes dados: ${detalhesCampos.join('; ')}`
    }

    if (error.status === 404) {
      return `Registro não encontrado ao tentar${acao}.`
    }
    if (error.status === 403 || error.status === 401) {
      return `Você não tem permissão para${acao}.`
    }

    return `Não foi possível${acao}. Por favor, tente novamente.`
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
    if (error.message.trim()) {
      return error.message
    }
  }

  return `Não foi possível${acao}. Por favor, tente novamente.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && /failed to update record/i.test(error.message)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (error instanceof Error && /failed to create record/i.test(error.message)) {
    return 'Não foi possível criar o registro.'
  }
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? error.message : 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  return msgs.length > 0 ? msgs.join(' ') : error.message || 'Ocorreu um erro inesperado.'
}
