import { ClientResponseError } from 'pocketbase'

export type FieldErrors = Record<string, string>

export const NOMES_CAMPOS_PT: Record<string, string> = {
  descricao: 'Descrição',
  valor: 'Valor',
  valor_pago: 'Valor Pago',
  valor_total: 'Valor Total',
  saldo_restante: 'Saldo Restante',
  data_vencimento: 'Data de Vencimento',
  data_pagamento: 'Data de Pagamento',
  status: 'Status',
  cliente: 'Cliente',
  fornecedor: 'Fornecedor',
  aluno: 'Aluno',
  turma: 'Turma',
  devedor: 'Devedor',
  nome: 'Nome',
  nome_fantasia: 'Nome Fantasia',
  cpf_cnpj: 'CPF/CNPJ',
  cpf: 'CPF',
  cnpj: 'CNPJ',
  telefone: 'Telefone',
  whatsapp: 'WhatsApp',
  email: 'E-mail',
  endereco: 'Endereço',
  cidade: 'Cidade',
  estado: 'Estado',
  cep: 'CEP',
  setor: 'Setor',
  origem: 'Origem',
  tipo: 'Tipo',
  tipo_saida: 'Tipo de Saída',
  forma_pagamento: 'Forma de Pagamento',
  observacao: 'Observação',
  conta_origem: 'Conta de Origem',
  conta_destino: 'Conta de Destino',
  conta: 'Conta Bancária/Caixa',
  numero: 'Número',
  numero_parcelas: 'Número de Parcelas',
  parcelas: 'Parcelas',
  percentual: 'Percentual',
  base_calculo: 'Base de Cálculo',
  chave_identificador: 'Identificador',
  data_ingresso: 'Data de Ingresso',
  data_nascimento: 'Data de Nascimento',
  situacao_cadastral: 'Situação Cadastral',
  senha: 'Senha',
  password: 'Senha',
  passwordConfirm: 'Confirmação de Senha',
  oldPassword: 'Senha Atual',
  role: 'Perfil',
}

export function traduzirNomeCampo(campo: string): string {
  if (!campo) return ''
  const campoLimpo = String(campo).trim()
  if (NOMES_CAMPOS_PT[campoLimpo]) return NOMES_CAMPOS_PT[campoLimpo]
  const semUnderscore = campoLimpo.replace(/_/g, ' ')
  return semUnderscore.charAt(0).toUpperCase() + semUnderscore.slice(1)
}

export function traduzirMensagemValidacao(msg: string): string {
  if (!msg) return ''
  const t = String(msg).trim()

  if (/cannot be blank/i.test(t)) return 'não pode ficar em branco.'
  if (/is required/i.test(t)) return 'é obrigatório.'
  if (/must be positive/i.test(t) || /value must be positive/i.test(t))
    return 'deve ser um valor positivo.'
  if (/must be unique/i.test(t) || /value must be unique/i.test(t))
    return 'já está cadastrado no sistema.'
  if (/invalid email/i.test(t) || /must be a valid email/i.test(t))
    return 'deve ser um e-mail válido.'
  if (/invalid url/i.test(t)) return 'deve ser uma URL válida.'
  if (/failed to authenticate/i.test(t)) return 'Credenciais incorretas ou sessão expirada.'

  return t
}

export function traduzirMensagemErroIngles(msg: string, acao?: string): string {
  if (!msg) return ''
  const t = String(msg).trim()

  if (/failed to update record/i.test(t)) {
    return acao ? `Não foi possível ${acao}.` : 'Não foi possível atualizar o registro.'
  }
  if (/failed to create record/i.test(t)) {
    return acao ? `Não foi possível ${acao}.` : 'Não foi possível criar o registro.'
  }
  if (/failed to delete record/i.test(t)) {
    return acao ? `Não foi possível ${acao}.` : 'Não foi possível excluir o registro.'
  }
  if (/the requested resource wasn't found|record not found|not found/i.test(t)) {
    return 'Registro não encontrado no sistema.'
  }
  if (/failed to authenticate/i.test(t)) {
    return 'Falha na autenticação. Verifique os dados ou faça login novamente.'
  }
  if (/something went wrong while processing your request/i.test(t)) {
    return 'Ocorreu um erro no servidor ao processar a solicitação.'
  }
  if (/an unexpected error occurred/i.test(t)) {
    return 'Ocorreu um erro inesperado.'
  }

  return t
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

export function extractFieldErrorsPt(error: unknown): FieldErrors {
  const rawErrors = extractFieldErrors(error)
  const result: FieldErrors = {}
  for (const [field, rawMsg] of Object.entries(rawErrors)) {
    const nomeAmigavel = traduzirNomeCampo(field)
    const validacaoPt = traduzirMensagemValidacao(rawMsg)
    result[field] = `${nomeAmigavel}: ${validacaoPt}`
  }
  return result
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrorsPt(error)
    const msgs = Object.values(fieldErrors)
    if (msgs.length > 0) return msgs.join(' ')
    if (error.message) {
      return traduzirMensagemErroIngles(error.message)
    }
    return 'Ocorreu um erro ao comunicar com o servidor.'
  }

  if (error instanceof Error) {
    return traduzirMensagemErroIngles(error.message)
  }

  return 'Ocorreu um erro inesperado.'
}

export function formatarMensagemErroPt(error: unknown, acaoContexto?: string): string {
  const prefixoAcao = acaoContexto
    ? `Não foi possível ${acaoContexto.replace(/^não foi possível\s+/i, '')}`
    : 'Não foi possível concluir a operação'

  if (error instanceof ClientResponseError) {
    const fieldErrors = extractFieldErrorsPt(error)
    const msgs = Object.values(fieldErrors)
    if (msgs.length > 0) {
      return `${prefixoAcao}. Detalhes: ${msgs.join(' ')}`
    }
    const msgTraduzida = traduzirMensagemErroIngles(error.message, acaoContexto)
    if (msgTraduzida && !/failed to/i.test(msgTraduzida)) {
      if (msgTraduzida.startsWith('Não foi possível')) {
        return msgTraduzida
      }
      return `${prefixoAcao}: ${msgTraduzida}`
    }
    return `${prefixoAcao}. Verifique os dados e tente novamente.`
  }

  if (error instanceof Error) {
    const msgTraduzida = traduzirMensagemErroIngles(error.message, acaoContexto)
    return msgTraduzida
  }

  if (typeof error === 'string') {
    return traduzirMensagemErroIngles(error, acaoContexto)
  }

  return `${prefixoAcao}.`
}
