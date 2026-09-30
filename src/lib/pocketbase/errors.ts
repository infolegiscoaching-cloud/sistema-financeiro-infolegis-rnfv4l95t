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
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  cliente_id: 'Cliente',
  setor_id: 'Setor',
  subdivisao_id: 'Subdivisão',
  aluno_id: 'Aluno',
  turma_id: 'Turma',
  status: 'Status',
  meio_pagamento: 'Forma de Pagamento',
  assinatura_nome: 'Nome do Assinante',
  assinatura_imagem: 'Imagem da Assinatura',
  token_unico: 'Token do Documento',
  pacote_token: 'Token do Pacote',
  motivo_recusa: 'Motivo da Recusa',
}

const TRADUCOES_MENSAGENS_COMUNS: Record<string, string> = {
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'The request was authed as': 'Sessão sem permissão para esta operação.',
  'Something went wrong while processing your request.':
    'Ocorreu um erro ao processar sua requisição.',
}

function traduzirMensagemIngles(msg: string): string {
  if (TRADUCOES_MENSAGENS_COMUNS[msg]) {
    return TRADUCOES_MENSAGENS_COMUNS[msg]
  }
  if (msg.includes('Failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (msg.includes('Failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (msg.includes('Cannot be blank')) {
    return 'não pode ficar em branco.'
  }
  return msg
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto ? `Não foi possível ${acaoContexto}. ` : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const detalhesCampos = Object.entries(fieldErrors).map(([campo, msg]) => {
      const nomePt = DICIONARIO_CAMPOS_PT[campo] || campo
      let mensagemPt = msg
      if (msg.toLowerCase().includes('cannot be blank') || msg.toLowerCase().includes('required')) {
        mensagemPt = 'não pode ficar em branco.'
      } else if (msg.toLowerCase().includes('positive')) {
        mensagemPt = 'deve ser um valor positivo.'
      }
      return `${nomePt}: ${mensagemPt}`
    })

    if (detalhesCampos.length > 0) {
      return `${prefixoAcao}${detalhesCampos.join(' ')}`
    }

    const rawMsg = error.response?.message || error.message
    if (rawMsg) {
      return `${prefixoAcao}${traduzirMensagemIngles(rawMsg)}`
    }
  }

  if (error instanceof Error) {
    if (error.message.includes('Failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (error.message.includes('Failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    return error.message
  }

  return 'Ocorreu um erro inesperado.'
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemIngles(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => traduzirMensagemIngles(m)).join(' ')
  }
  return traduzirMensagemIngles(error.message || 'Ocorreu um erro inesperado.')
}
