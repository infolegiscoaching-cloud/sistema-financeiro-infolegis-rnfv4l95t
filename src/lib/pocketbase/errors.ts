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

// Traduções de erros genéricos comuns (inglês → português)
const TRADUCOES_ERRO_GENERICO: Array<{ padrao: RegExp; substituir: string }> = [
  {
    padrao: /failed to (create|add|save|update|edit|delete) record/i,
    substituir: 'Não foi possível atualizar o registro.',
  },
  {
    padrao: /failed to connect|network error|fetch failed/i,
    substituir: 'Falha de conexão com o servidor. Verifique sua internet.',
  },
  {
    padrao: /unauthorized|invalid or expired token/i,
    substituir: 'Sessão expirada. Faça login novamente.',
  },
]

// Tradução dos nomes de campos mais comuns do sistema
const TRADUCAO_CAMPOS: Record<string, string> = {
  descricao: 'Descrição',
  descricao_detalhada: 'Descrição detalhada',
  valor: 'Valor',
  valor_pago: 'Valor pago',
  valor_recebido: 'Valor recebido',
  data_vencimento: 'Data de vencimento',
  data_pagamento: 'Data de pagamento',
  data_recebimento: 'Data de recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  conta: 'Conta bancária',
  setor: 'Setor',
  origem: 'Origem',
  curso: 'Curso',
  status: 'Situação',
  tipo_pessoa: 'Tipo de conta (PJ/PF)',
  tipo_saida: 'Tipo de saída',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  cpf_cnpj: 'CPF/CNPJ',
  observacao: 'Observação',
  numero_documento: 'Número do documento',
  parcelamento_id: 'Grupo de parcelamento',
  parcela_numero: 'Número da parcela',
  parcela_total: 'Total de parcelas',
}

function traduzirCampo(campo: string): string {
  return TRADUCAO_CAMPOS[campo?.toLowerCase()] || campo
}

// Tradução das mensagens de validação padrão do PocketBase
function traduzirDetalheCampo(mensagem: string): string {
  const msg = (mensagem || '').trim()
  const regras: Array<{ padrao: RegExp; substituir: string }> = [
    { padrao: /cannot be blank/i, substituir: 'não pode ficar em branco' },
    { padrao: /value must be positive/i, substituir: 'o valor deve ser maior que zero' },
    { padrao: /must be a valid email/i, substituir: 'e-mail inválido' },
    {
      padrao: /value must be greater than/i,
      substituir: 'o valor deve ser maior que o mínimo exigido',
    },
  ]
  for (const regra of regras) {
    if (regra.padrao.test(msg)) return `${regra.substituir}.`
  }
  return msg.endsWith('.') ? msg : `${msg}.`
}

/**
 * Converte um erro (do PocketBase ou genérico) numa mensagem clara em
 * português, com o contexto da ação realizada (ex.: "salvar a conciliação").
 * Nunca expõe a mensagem técnica em inglês ao usuário.
 */
export function formatarMensagemErroPt(error: unknown, acao: string): string {
  const acaoLimpa = (acao || 'executar a operação').trim()
  const prefixo = `Não foi possível ${acaoLimpa}`
  const detalhes: string[] = []

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    for (const [campo, mensagem] of Object.entries(fieldErrors)) {
      detalhes.push(`${traduzirCampo(campo)}: ${traduzirDetalheCampo(mensagem)}`)
    }
    if (detalhes.length === 0) {
      const msgOriginal = (error.message || '').trim()
      const traducao = TRADUCOES_ERRO_GENERICO.find((t) => t.padrao.test(msgOriginal))
      detalhes.push(traducao ? traducao.substituir : msgOriginal)
    }
  } else if (error instanceof Error) {
    const msgOriginal = (error.message || '').trim()
    if (msgOriginal) {
      const traducao = TRADUCOES_ERRO_GENERICO.find((t) => t.padrao.test(msgOriginal))
      return traducao ? traducao.substituir : msgOriginal
    }
    return prefixo
  }

  if (detalhes.length > 0 && detalhes.every((d) => d && d.trim())) {
    return `${prefixo}: ${detalhes.join(' ')}`
  }
  return `${prefixo}.`
}
