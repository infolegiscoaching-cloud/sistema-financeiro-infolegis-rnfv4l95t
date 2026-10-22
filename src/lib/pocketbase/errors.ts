import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const FIELD_LABELS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  conta: 'Conta bancária / Caixa',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  setor: 'Setor',
  origem: 'Origem',
  status: 'Status',
  saldo_restante: 'Saldo restante',
  valor_pago: 'Valor pago',
  valor_recebido: 'Valor recebido',
  tipo: 'Tipo',
  token: 'Token',
  role: 'Perfil de acesso',
  percentual: 'Percentual',
}

function traduzirMensagemBruta(msg: string): string {
  const m = msg.trim()
  if (/^Cannot be blank\.?$/i.test(m)) return 'não pode ficar em branco.'
  if (/^Value must be positive\.?$/i.test(m)) return 'deve ser positivo.'
  if (/^Failed to update record\.?$/i.test(m)) return 'Não foi possível atualizar o registro.'
  if (/^Failed to create record\.?$/i.test(m)) return 'Não foi possível cadastrar o registro.'
  if (/^Failed to delete record\.?$/i.test(m)) return 'Não foi possível excluir o registro.'
  if (/^Failed to authenticate\.?$/i.test(m)) return 'Credenciais inválidas.'
  if (/^The request requires valid administrator authorization\.?$/i.test(m)) {
    return 'Requer autorização de administrador.'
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

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const acaoPrefixo = acaoContexto
    ? `Não foi possível ${acaoContexto.trim().replace(/^não foi possível\s+/i, '')}`
    : 'Não foi possível concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((campo) => {
          const rotulo = FIELD_LABELS_PT[campo] || campo
          const detalhe = traduzirMensagemBruta(fieldErrors[campo] || '')
          return `${rotulo}: ${detalhe}`
        })
        .join('; ')
      return `${acaoPrefixo}: ${detalhes}`
    }

    const respMsg = error.response?.message || error.message
    if (
      respMsg &&
      respMsg !== 'Failed to update record.' &&
      respMsg !== 'Failed to create record.'
    ) {
      const trad = traduzirMensagemBruta(respMsg)
      if (trad !== respMsg) return `${acaoPrefixo}. ${trad}`
      return `${acaoPrefixo}. ${respMsg}`
    }

    return `${acaoPrefixo}. Por favor, verifique os dados informados.`
  }

  if (error instanceof Error) {
    const m = error.message.trim()
    if (m === 'Failed to update record.') {
      return 'Não foi possível atualizar o registro.'
    }
    if (m === 'Failed to create record.') {
      return 'Não foi possível cadastrar o registro.'
    }
    if (m === 'Failed to delete record.') {
      return 'Não foi possível excluir o registro.'
    }
    return m
  }

  return `${acaoPrefixo}. Ocorreu um erro inesperado.`
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const msgs = Object.entries(extractFieldErrors(error)).map(([campo, msg]) => {
      const rotulo = FIELD_LABELS_PT[campo] || campo
      return `${rotulo}: ${traduzirMensagemBruta(msg)}`
    })
    if (msgs.length > 0) return msgs.join(' ')
    if (error.response?.message) return traduzirMensagemBruta(error.response.message)
    return traduzirMensagemBruta(error.message || 'Erro inesperado.')
  }
  if (error instanceof Error) {
    return traduzirMensagemBruta(error.message)
  }
  return 'Ocorreu um erro inesperado.'
}
