import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_total: 'Valor Total',
  cliente: 'Cliente',
  devedor: 'Devedor',
  fornecedor: 'Fornecedor',
  categoria: 'Categoria',
  setor: 'Setor',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  status: 'Status',
  cpf_cnpj: 'CPF/CNPJ',
  nome: 'Nome',
  email: 'E-mail',
  telefone: 'Telefone',
}

const MENSAGENS_DETALHES_PT: Record<string, string> = {
  'cannot be blank': 'não pode ficar em branco.',
  'cannot be blank.': 'não pode ficar em branco.',
  'must be valid': 'está em formato inválido.',
  'must be valid.': 'está em formato inválido.',
  'value must be positive': 'deve ser um valor positivo.',
  'value must be positive.': 'deve ser um valor positivo.',
  'the value must be unique': 'já está cadastrado no sistema.',
  'the value must be unique.': 'já está cadastrado no sistema.',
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

function traduzirMensagemPadrao(mensagem: string): string {
  const limpa = mensagem.trim().toLowerCase()
  if (limpa.includes('failed to update record')) {
    return 'Não foi possível atualizar o registro.'
  }
  if (limpa.includes('failed to create record')) {
    return 'Não foi possível criar o registro.'
  }
  if (limpa.includes('failed to delete record')) {
    return 'Não foi possível excluir o registro.'
  }
  if (limpa.includes('something went wrong')) {
    return 'Ocorreu um erro inesperado no servidor.'
  }
  if (limpa.includes('failed to authenticate')) {
    return 'Falha na autenticação ou credenciais inválidas.'
  }
  if (limpa.includes('not found') || limpa.includes("the requested resource wasn't found")) {
    return 'O registro solicitado não foi encontrado.'
  }
  return mensagem
}

export function formatarMensagemErroPt(
  error: unknown,
  acaoContexto = 'concluir a operação',
): string {
  if (!error) return `Não foi possível ${acaoContexto}.`

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const detalhesTraduzidos = fieldKeys.map((campo) => {
        const nomeFormatado = NOMES_CAMPOS_PT[campo] || campo
        const msgOriginal = fieldErrors[campo]
        const msgPt = MENSAGENS_DETALHES_PT[msgOriginal.trim().toLowerCase()] || msgOriginal
        return `${nomeFormatado}: ${msgPt}`
      })
      return `Não foi possível ${acaoContexto}. Verifique os campos: ${detalhesTraduzidos.join(' ')}`
    }

    const mensagemServidor = error.response?.message || error.message || ''
    if (mensagemServidor.toLowerCase().includes('failed to update record')) {
      return `Não foi possível ${acaoContexto}. Verifique se os dados estão corretos.`
    }
    if (mensagemServidor.toLowerCase().includes('failed to create record')) {
      return `Não foi possível ${acaoContexto}. Verifique se os dados estão preenchidos corretamente.`
    }
    if (mensagemServidor.toLowerCase().includes('failed to delete record')) {
      return `Não foi possível ${acaoContexto}. O registro pode estar vinculado a outros dados.`
    }

    if (mensagemServidor) {
      const traduzida = traduzirMensagemPadrao(mensagemServidor)
      if (traduzida !== mensagemServidor) {
        return traduzida
      }
    }

    return `Não foi possível ${acaoContexto}. (Erro: ${error.status || 'desconhecido'})`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    if (msg.toLowerCase().includes('failed to update record')) {
      return 'Não foi possível atualizar o registro.'
    }
    if (msg.toLowerCase().includes('failed to create record')) {
      return 'Não foi possível criar o registro.'
    }
    if (msg.toLowerCase().includes('failed to delete record')) {
      return 'Não foi possível excluir o registro.'
    }
    return msg || `Não foi possível ${acaoContexto}.`
  }

  return `Não foi possível ${acaoContexto}.`
}

export function getErrorMessage(error: unknown): string {
  if (!(error instanceof ClientResponseError)) {
    if (error instanceof Error) {
      return traduzirMensagemPadrao(error.message)
    }
    return 'Ocorreu um erro inesperado.'
  }
  const msgs = Object.values(extractFieldErrors(error))
  if (msgs.length > 0) {
    return msgs.map((m) => MENSAGENS_DETALHES_PT[m.trim().toLowerCase()] || m).join(' ')
  }
  return traduzirMensagemPadrao(
    error.response?.message || error.message || 'Ocorreu um erro inesperado.',
  )
}
