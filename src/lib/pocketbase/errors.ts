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
  data_emissao: 'Data de Emissão',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  origem: 'Origem',
  conta_bancaria: 'Conta Bancária',
  nome: 'Nome',
  cpf_cnpj: 'CPF/CNPJ',
  email: 'E-mail',
  telefone: 'Telefone',
  percentual: 'Percentual',
  base_calculo: 'Base de Cálculo',
  turma: 'Turma',
  aluno: 'Aluno',
  numero_documento: 'Número do Documento',
  saldo: 'Saldo',
}

const TRADUCOES_MENSAGENS: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'is required.': 'é obrigatório.',
  'is required': 'é obrigatório.',
  'failed to create record.': 'Não foi possível cadastrar o registro.',
  'failed to create record': 'Não foi possível cadastrar o registro.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
  'the request was aborted.': 'A requisição foi cancelada.',
  'an unexpected error occurred.': 'Ocorreu um erro inesperado.',
  'value must be positive.': 'deve ser positivo.',
  'value must be positive': 'deve ser positivo.',
  'must be a valid email.': 'deve ser um e-mail válido.',
  'value must be unique.': 'já está cadastrado e precisa ser único.',
}

function traduzirTextoIngles(msg: string): string {
  const limpo = msg.trim()
  const lower = limpo.toLowerCase()
  if (TRADUCOES_MENSAGENS[lower]) {
    return TRADUCOES_MENSAGENS[lower]
  }
  if (lower.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower.includes('failed to create record')) {
    return 'Não foi possível cadastrar o registro.'
  }
  if (lower.includes('failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }
  if (lower.includes('cannot be blank')) {
    return 'não pode ficar em branco.'
  }
  return limpo
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const entries = Object.entries(fieldErrors)

    if (entries.length > 0) {
      const detalhes = entries.map(([campo, msg]) => {
        const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
        const msgTraduzida = traduzirTextoIngles(msg)
        return `${nomeCampo}: ${msgTraduzida}`
      })

      const prefixo = acaoContexto
        ? `Não foi possível ${acaoContexto}. Verifique os campos:`
        : 'Verifique os campos inválidos:'
      return `${prefixo} ${detalhes.join('; ')}`
    }

    if (error.message) {
      const msgTrad = traduzirTextoIngles(error.message)
      if (acaoContexto && msgTrad.toLowerCase().includes('não foi possível')) {
        return `Não foi possível ${acaoContexto}.`
      }
      return msgTrad
    }

    return acaoContexto
      ? `Não foi possível ${acaoContexto}.`
      : 'Ocorreu um erro ao processar a requisição.'
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    const msgTrad = traduzirTextoIngles(msg)
    if (msgTrad !== msg) {
      return msgTrad
    }
    return msg || 'Ocorreu um erro inesperado.'
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirTextoIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const fieldErrors = extractFieldErrors(error)
  const msgs = Object.entries(fieldErrors).map(([campo, msg]) => {
    const nomeCampo = NOMES_CAMPOS_PT[campo] || campo
    return `${nomeCampo}: ${traduzirTextoIngles(msg)}`
  })
  if (msgs.length > 0) {
    return msgs.join(' ')
  }
  return traduzirTextoIngles(error.message || 'Ocorreu um erro inesperado.')
}
