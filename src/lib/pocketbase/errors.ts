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

// Traduções de mensagens comuns do PocketBase para português
const TRaducoesPocketBase: Record<string, string> = {
  'Failed to create record.': 'Não foi possível criar o registro.',
  'Failed to update record.': 'Não foi possível atualizar o registro.',
  'Failed to delete record.': 'Não foi possível excluir o registro.',
  'Failed to authenticate.': 'Não foi possível autenticar.',
}

const TraducoesCampos: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  cliente: 'Cliente',
  conta: 'Conta',
  setor: 'Setor',
  status: 'Status',
  data_vencimento: 'Data de vencimento',
  data_recebimento: 'Data de recebimento',
  tipo_pagamento: 'Forma de pagamento',
  numero_documento: 'Número do documento',
  identificador_titulo: 'Identificador do título',
  observacao: 'Observação',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
  cpf: 'CPF',
  cpf_cnpj: 'CPF/CNPJ',
  valor_recebido: 'Valor recebido',
  saldo_restante: 'Saldo restante',
}

function traduzirMensagemBruta(mensagem: string): string {
  const semPonto = mensagem.replace(/\.$/, '')
  const traducaoDireta = TRaducoesPocketBase[semPonto + '.']
  if (traducaoDireta) return traducaoDireta

  // "Cannot be blank." → campo obrigatório
  if (/cannot be blank/i.test(mensagem)) return 'não pode ficar em branco'
  if (/value must be positive/i.test(mensagem)) return 'o valor deve ser positivo'
  if (/must be a valid email/i.test(mensagem)) return 'e-mail inválido'
  if (/validation_not_unique/i.test(mensagem)) return 'valor já cadastrado (deve ser único)'
  return mensagem
}

/**
 * Formata uma mensagem de erro técnica (PocketBase ou genérica) em português,
 * com a ação que estava sendo executada: "Não foi possível <acao>: <motivo>".
 */
export function formatarMensagemErroPt(error: unknown, acao?: string): string {
  const prefixo = acao ? `Não foi possível ${acao}` : 'Ocorreu um erro'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    if (Object.keys(fieldErrors).length > 0) {
      const detalhes = Object.entries(fieldErrors)
        .map(([campo, msg]) => {
          const campoPt = TraducoesCampos[campo] || campo
          const msgPt = traduzirMensagemBruta(msg)
          return `${campoPt}: ${msgPt}`
        })
        .join('; ')
      return `${prefixo}. ${detalhes}.`
    }
    const msgBruta = error.response?.message || error.message || ''
    const traduzida = traduzirMensagemBruta(msgBruta)
    if (traduzida && traduzida !== msgBruta) {
      return `${prefixo}. ${traduzida}`
    }
    if (traduzida) {
      return `${prefixo}: ${traduzida}`
    }
    return `${prefixo}.`
  }

  if (error instanceof Error && error.message) {
    // Erro genérico com mensagem em português: devolve a mensagem como está
    if (!/^failed to/i.test(error.message)) {
      return error.message
    }
    return traduzirMensagemBruta(error.message)
  }

  return `${prefixo}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    return error instanceof Error ? formatarMensagemErroPt(error) : 'Erro inesperado.'
  }
  return formatarMensagemErroPt(error)
}
