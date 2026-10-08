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

// Dicionário de tradução de nomes de campos técnicos do PocketBase para rótulos em português
const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_total: 'Valor Total',
  valor_pago: 'Valor Pago',
  valor_recebido: 'Valor Recebido',
  saldo_restante: 'Saldo Restante',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  data_recebimento: 'Data de Recebimento',
  data_fechamento: 'Data de Fechamento',
  data_emissao: 'Data de Emissão',
  status: 'Status',
  situacao: 'Situação',
  setor: 'Setor',
  origem: 'Origem',
  tipo: 'Tipo',
  tipo_lancamento: 'Tipo de Lançamento',
  forma_pagamento: 'Forma de Pagamento',
  forma_recebimento: 'Forma de Recebimento',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  colaborador: 'Colaborador',
  parceiro: 'Parceiro',
  nome: 'Nome',
  email: 'E-mail',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  observacao: 'Observação',
  percentual: 'Percentual',
  base_calculo: 'Base de Cálculo',
  turma: 'Turma',
  curso: 'Curso',
}

// Dicionário de mensagens técnicas frequentes do PocketBase para português
function traduzirMensagemValidacao(msg: string): string {
  const m = msg.trim()
  if (/cannot be blank/i.test(m)) return 'não pode ficar em branco.'
  if (/is required/i.test(m)) return 'é obrigatório.'
  if (/value must be unique/i.test(m)) return 'já está cadastrado e precisa ser único.'
  if (/value must be positive/i.test(m)) return 'deve ser um valor positivo.'
  if (/must be a valid email/i.test(m)) return 'deve ser um e-mail válido.'
  if (/must be a valid date/i.test(m)) return 'deve ser uma data válida.'
  if (/must be a valid number/i.test(m)) return 'deve ser um número válido.'
  if (/must be between/i.test(m)) return 'valor fora dos limites permitidos.'
  if (/failed to create record/i.test(m)) return 'Não foi possível cadastrar o registro.'
  if (/failed to update record/i.test(m)) return 'Não foi possível atualizar o registro.'
  if (/failed to delete record/i.test(m)) return 'Não foi possível excluir o registro.'
  if (/failed to authenticate/i.test(m)) return 'Falha na autenticação.'
  if (/the requested resource wasn't found/i.test(m))
    return 'O registro solicitado não foi encontrado.'
  if (/something went wrong while processing your request/i.test(m)) {
    return 'Ocorreu um erro interno no servidor ao processar a requisição.'
  }
  return m
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const rawMsg = error.response?.message || error.message || ''
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    if (fieldKeys.length > 0) {
      const msgs = fieldKeys.map((campo) => {
        const nomePt = NOMES_CAMPOS_PT[campo] || campo
        const detalhe = traduzirMensagemValidacao(fieldErrors[campo])
        return `${nomePt}: ${detalhe}`
      })
      return msgs.join(' ')
    }

    if (rawMsg) {
      return traduzirMensagemValidacao(rawMsg)
    }

    return 'Ocorreu um erro inesperado ao se comunicar com o servidor.'
  }

  if (error instanceof Error) {
    return traduzirMensagemValidacao(error.message)
  }

  return 'Ocorreu um erro inesperado.'
}

/**
 * Formata um erro do PocketBase ou genérico para uma mensagem clara, amigável e em português (pt-BR).
 * Integra com contexto da ação (ex: 'salvar a receita', 'atualizar subdivisão') e traduz campos obrigatórios.
 *
 * @param error Erro capturado (ClientResponseError, Error ou unknown)
 * @param acaoOuContexto Texto descritivo da ação realizada (ex: 'salvar a receita', 'importar extrato')
 * @returns Mensagem amigável completa em português
 */
export function formatarMensagemErroPt(error: unknown, acaoOuContexto?: string): string {
  const contexto = acaoOuContexto ? acaoOuContexto.trim() : ''

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrors(error)
    const fieldKeys = Object.keys(fieldErrors)

    const prefixo = contexto
      ? `Não foi possível ${contexto}.`
      : 'Não foi possível concluir a operação.'

    if (fieldKeys.length > 0) {
      const detalhes = fieldKeys
        .map((k) => {
          const nomePt = NOMES_CAMPOS_PT[k] || k
          const desc = traduzirMensagemValidacao(fieldErrors[k])
          return `${nomePt}: ${desc}`
        })
        .join(' ')
      return `${prefixo} ${detalhes}`
    }

    const rawMsg = error.response?.message || error.message || ''
    if (rawMsg) {
      const traduzida = traduzirMensagemValidacao(rawMsg)
      // Se a mensagem traduzida já é uma frase completa, usar diretamente ou com prefixo
      if (traduzida.toLowerCase().startsWith('não foi possível')) {
        return traduzida
      }
      return `${prefixo} ${traduzida}`
    }

    return `${prefixo} Verifique os dados informados e tente novamente.`
  }

  if (error instanceof Error) {
    const msg = error.message || ''
    const msgTraduzida = traduzirMensagemValidacao(msg)

    // Se a mensagem original em inglês foi traduzida para "Não foi possível ...", retorna ela
    if (msgTraduzida !== msg) {
      return msgTraduzida
    }

    // Se a mensagem já estiver em português ou customizada, retorna ela
    if (msg.trim()) {
      return msg
    }

    return contexto
      ? `Não foi possível ${contexto}.`
      : 'Ocorreu um erro inesperado ao executar a operação.'
  }

  return contexto ? `Não foi possível ${contexto}.` : 'Ocorreu um erro inesperado.'
}
