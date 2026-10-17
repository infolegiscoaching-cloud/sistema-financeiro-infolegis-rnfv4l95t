import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_pago: 'Valor pago',
  valor_recebido: 'Valor recebido',
  saldo_restante: 'Saldo restante',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  turma: 'Turma',
  devedor: 'Devedor',
  tipo_pessoa: 'Tipo de pessoa',
  tipo_saida: 'Tipo de saída',
  tipo_pagamento: 'Forma de pagamento',
  conta: 'Conta bancária',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  observacao: 'Observação',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  cpf_cnpj: 'CPF/CNPJ',
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  endereco: 'Endereço',
  cidade: 'Cidade',
  estado: 'Estado',
  cep: 'CEP',
  percentual: 'Percentual',
  base_calculo: 'Base de cálculo',
  numero: 'Número',
  data: 'Data',
  natureza: 'Natureza',
}

export const MENSAGENS_INGLES_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'o valor deve ser positivo.',
  'value must be positive': 'o valor deve ser positivo.',
  'failed to create record.': 'Não foi possível cadastrar o registro.',
  'failed to create record': 'Não foi possível cadastrar o registro.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro inesperado ao processar a requisição.',
  'the request was canceled.': 'A requisição foi cancelada.',
}

export function traduzirMensagemIngles(msg: string): string {
  if (!msg) return ''
  const trimmed = msg.trim()
  const lower = trimmed.toLowerCase()
  if (MENSAGENS_INGLES_PT[lower]) {
    return MENSAGENS_INGLES_PT[lower]
  }
  // Substituições comuns em regex
  if (/cannot be blank/i.test(trimmed)) {
    return 'não pode ficar em branco.'
  }
  if (/must be positive/i.test(trimmed)) {
    return 'deve ser um valor positivo.'
  }
  if (/failed to update record/i.test(trimmed)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (/failed to create record/i.test(trimmed)) {
    return 'Não foi possível cadastrar o registro.'
  }
  return trimmed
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
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      if (/failed to update record/i.test(error.message)) {
        return 'Não foi possível atualizar o registro.'
      }
      if (/failed to create record/i.test(error.message)) {
        return 'Não foi possível cadastrar o registro.'
      }
      return error.message
    }
    return 'Ocorreu um erro inesperado.'
  }

  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemIngles(m)).join(' ')
  }

  const rawMsg = error.message || ''
  if (/failed to update record/i.test(rawMsg)) {
    return 'Não foi possível atualizar o registro.'
  }
  if (/failed to create record/i.test(rawMsg)) {
    return 'Não foi possível cadastrar o registro.'
  }

  return traduzirMensagemIngles(rawMsg) || 'Ocorreu um erro inesperado.'
}

export function formatarMensagemErroPt(error: unknown, acaoTexto?: string): string {
  const acaoAmigavel = acaoTexto ? acaoTexto.trim() : 'realizar esta operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomeCampoPt = NOMES_CAMPOS_PT[campo] || campo
      const msgPt = traduzirMensagemIngles(mensagem)
      return `${nomeCampoPt}: ${msgPt}`
    })

    if (detalhesCampos.length > 0) {
      return `Não foi possível ${acaoAmigavel}. Verifique os seguintes campos:\n- ${detalhesCampos.join(
        '\n- ',
      )}`
    }

    if (error.status === 404) {
      return `Registro não encontrado ao tentar ${acaoAmigavel}.`
    }
    if (error.status === 403) {
      return `Você não possui permissão suficiente para ${acaoAmigavel}.`
    }
    if (error.status === 401) {
      return `Sessão expirada. Faça login novamente para ${acaoAmigavel}.`
    }

    return `Não foi possível ${acaoAmigavel}. Por favor, tente novamente.`
  }

  if (error instanceof Error) {
    const raw = error.message || ''
    if (/failed to update record/i.test(raw)) {
      return 'Não foi possível atualizar o registro.'
    }
    if (/failed to create record/i.test(raw)) {
      return 'Não foi possível cadastrar o registro.'
    }
    return raw || `Não foi possível ${acaoAmigavel}.`
  }

  return `Não foi possível ${acaoAmigavel}.`
}
