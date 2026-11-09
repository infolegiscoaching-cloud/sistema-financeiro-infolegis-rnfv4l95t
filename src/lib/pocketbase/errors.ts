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

const traducoesComuns: Record<string, string> = {
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to fetch.': 'Falha de conexão com o servidor.',
}

const camposPt: Record<string, string> = {
  descricao: 'Descrição',
  description: 'Descrição',
  cliente: 'Cliente',
  aluno: 'Aluno',
  responsavel: 'Responsável',
  responsavel_nome: 'Nome do responsável',
  responsavel_cpf: 'CPF do responsável',
  valor: 'Valor',
  vencimento: 'Vencimento',
  data: 'Data',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  status: 'Status',
  categoria: 'Categoria',
  forma_pagamento: 'Forma de pagamento',
  curso: 'Curso',
}

function traduzirMensagemIngles(mensagem: string): string {
  const chave = mensagem.trim()
  if (traducoesComuns[chave]) return traducoesComuns[chave]
  let texto = chave
  for (const [en, pt] of Object.entries(traducoesComuns)) {
    if (texto.includes(en)) texto = texto.split(en).join(pt)
  }
  return texto
}

/**
 * Converte um erro qualquer (ClientResponseError do PocketBase, Error genérico,
 * string, objeto desconhecido) em uma mensagem em português, pronta para exibição
 * ao usuário. `acao` é o texto da ação que falhou (ex.: 'salvar a receita').
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  let bruto = ''
  let campos: FieldErrors = {}

  if (error instanceof ClientResponseError) {
    bruto = error.response?.message || error.message || ''
    campos = extractFieldErrors(error)
  } else if (error instanceof Error) {
    bruto = error.message
  } else if (typeof error === 'string') {
    bruto = error
  } else if (
    error &&
    typeof error === 'object' &&
    'message' in error &&
    typeof (error as { message: unknown }).message === 'string'
  ) {
    bruto = (error as { message: string }).message
  }

  if (Object.keys(campos).length > 0) {
    const detalhes = Object.entries(campos).map(([campo, mensagem]) => {
      const nomeCampo = camposPt[campo] || campo
      const msgCampo = traduzirMensagemIngles(mensagem).toLowerCase()
      return `${nomeCampo}: ${msgCampo.replace(/^./, (c) => c.toUpperCase())}`
    })
    if (acao) {
      return `Não foi possível ${acao}. ${detalhes.join(' ')}`
    }
    return detalhes.join(' ')
  }

  const mensagemBase = bruto.trim() ? traduzirMensagemIngles(bruto.trim()) : ''
  if (acao && (!mensagemBase || /\b(Failed|record|Error)\b/i.test(bruto))) {
    return `Não foi possível ${acao}.`
  }
  if (mensagemBase) return mensagemBase
  if (acao) return `Não foi possível ${acao}.`
  return 'Ocorreu um erro inesperado.'
}
