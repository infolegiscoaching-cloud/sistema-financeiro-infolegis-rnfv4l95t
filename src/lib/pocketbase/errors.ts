import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

// Mapeamento amigável de nomes de campos técnicos para rótulos em português
const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de Vencimento',
  data_competencia: 'Data de Competência',
  status: 'Status',
  cliente_id: 'Cliente',
  fornecedor_id: 'Fornecedor',
  aluno_id: 'Aluno',
  turma_id: 'Turma',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  categoria: 'Categoria',
  tipo: 'Tipo',
  nome: 'Nome',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  email: 'E-mail',
  observacao: 'Observação',
  meio_pagamento: 'Forma de Pagamento',
  saldo_restante: 'Saldo Restante',
  valor_pago: 'Valor Pago',
  valor_recebido: 'Valor Recebido',
}

// Mapeamento de mensagens em inglês comuns do PocketBase/Validação para português
function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  const lower = m.toLowerCase()

  if (
    lower.includes('cannot be blank') ||
    lower.includes("can't be blank") ||
    lower.includes('is required')
  ) {
    return 'não pode ficar em branco.'
  }
  if (lower.includes('must be positive') || lower.includes('value must be positive')) {
    return 'deve ser um valor positivo.'
  }
  if (lower.includes('invalid email') || lower.includes('must be a valid email')) {
    return 'deve ser um e-mail válido.'
  }
  if (lower.includes('already exists') || lower.includes('must be unique')) {
    return 'já está cadastrado no sistema.'
  }
  if (lower.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (lower.includes('failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (lower.includes('something went wrong')) {
    return 'Ocorreu um erro inesperado no servidor.'
  }

  return m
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
  if (error instanceof ClientResponseError) {
    const rawMsg = error.message || ''
    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    const msgs = Object.values(extractFieldErrors(error))
    if (msgs.length > 0) {
      return msgs.map(traduzirMensagemValidacao).join(' ')
    }
    return rawMsg || 'Ocorreu um erro na requisição.'
  }

  if (error instanceof Error) {
    if (error.message.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

/**
 * Formata qualquer erro técnico (PocketBase ou genérico) em uma mensagem amigável em português,
 * indicando a ação que falhou e os campos inválidos quando houver.
 *
 * Exemplo: "Não foi possível salvar a conciliação. Descrição: não pode ficar em branco."
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const prefixoAcao = acao ? `Não foi possível ${acao.replace(/^não foi possível\s+/i, '')}.` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomeLegivel = NOMES_CAMPOS_PT[campo] || campo
      const msgTraduzida = traduzirMensagemValidacao(msg)
      return `${nomeLegivel}: ${msgTraduzida}`
    })

    if (detalhesCampos.length > 0) {
      const detalhesTexto = detalhesCampos.join(' ')
      return prefixoAcao ? `${prefixoAcao} ${detalhesTexto}` : detalhesTexto
    }

    const rawMsg = error.message || ''
    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return prefixoAcao
        ? `${prefixoAcao} Não foi possível atualizar o registro.`
        : 'Não foi possível atualizar o registro.'
    }

    if (rawMsg.toLowerCase().includes('failed to create record')) {
      return prefixoAcao
        ? `${prefixoAcao} Não foi possível criar o registro.`
        : 'Não foi possível criar o registro.'
    }

    const msgFinal = traduzirMensagemValidacao(rawMsg)
    return prefixoAcao
      ? `${prefixoAcao} ${msgFinal}`
      : msgFinal || 'Erro de comunicação com o servidor.'
  }

  if (error instanceof Error) {
    const rawMsg = error.message
    if (rawMsg.toLowerCase().includes('failed to update record')) {
      return prefixoAcao
        ? `${prefixoAcao} Não foi possível atualizar o registro.`
        : 'Não foi possível atualizar o registro.'
    }
    if (rawMsg.toLowerCase().includes('failed to create record')) {
      return prefixoAcao
        ? `${prefixoAcao} Não foi possível criar o registro.`
        : 'Não foi possível criar o registro.'
    }
    return rawMsg
  }

  return prefixoAcao ? `${prefixoAcao} Ocorreu um erro inesperado.` : 'Ocorreu um erro inesperado.'
}
