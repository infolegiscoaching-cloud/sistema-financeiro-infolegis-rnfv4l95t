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

const MAPA_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_restante: 'Valor restante',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  setor: 'Setor',
  subdivisao: 'Subdivisão',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_competencia: 'Data de competência',
  forma_pagamento: 'Forma de pagamento',
  meio_pagamento: 'Meio de pagamento',
  status: 'Status',
  nome: 'Nome',
  email: 'E-mail',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  endereco: 'Endereço',
  turma: 'Turma',
  numero_parcelas: 'Número de parcelas',
  percentual: 'Percentual',
}

const MAPA_MENSAGENS_PT: Record<string, string> = {
  'cannot be blank.': 'não pode ficar em branco.',
  'cannot be blank': 'não pode ficar em branco.',
  'value must be positive.': 'deve ser positivo.',
  'value must be positive': 'deve ser positivo.',
  'failed to update record.': 'Não foi possível atualizar o registro.',
  'failed to update record': 'Não foi possível atualizar o registro.',
  'failed to create record.': 'Não foi possível criar o registro.',
  'failed to create record': 'Não foi possível criar o registro.',
  'failed to delete record.': 'Não foi possível excluir o registro.',
  'failed to delete record': 'Não foi possível excluir o registro.',
  'something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua solicitação.',
  'the request was cancelled.': 'A requisição foi cancelada.',
}

function traduzirMensagemIngles(msg: string): string {
  const normalizada = msg.trim().toLowerCase()
  return MAPA_MENSAGENS_PT[normalizada] || msg
}

export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const acaoTexto = acao ? `Não foi possível ${acao}.` : 'Não foi possível realizar a operação.'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, mensagem]) => {
      const nomePt = MAPA_CAMPOS_PT[campo] || campo
      const msgPt = traduzirMensagemIngles(mensagem)
      return `${nomePt}: ${msgPt}`
    })

    if (detalhesCampos.length > 0) {
      return `${acaoTexto} ${detalhesCampos.join(' ')}`
    }

    const mensagemPocketBase = error.response?.message || error.message
    if (mensagemPocketBase) {
      const traduzida = traduzirMensagemIngles(mensagemPocketBase)
      if (traduzida !== mensagemPocketBase) {
        return acao ? `${acaoTexto} ${traduzida}` : traduzida
      }
    }

    return acaoTexto
  }

  if (error instanceof Error) {
    const raw = error.message.trim()
    const traduzida = traduzirMensagemIngles(raw)
    if (traduzida !== raw) {
      return traduzida
    }
    return raw || acaoTexto
  }

  return acaoTexto
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      const raw = error.message.trim()
      const traduzida = traduzirMensagemIngles(raw)
      return traduzida || raw
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map(traduzirMensagemIngles).join(' ')
  }
  const rawMsg = error.message || 'Ocorreu um erro inesperado.'
  return traduzirMensagemIngles(rawMsg)
}
