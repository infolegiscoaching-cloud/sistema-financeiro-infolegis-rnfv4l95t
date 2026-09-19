/**
 * Serviço de Consulta e Validação Pública de CNPJ.
 *
 * Integra com fontes públicas gratuitas:
 * 1. BrasilAPI (https://brasilapi.com.br/api/cnpj/v1/{cnpj}) - Fonte Principal
 * 2. ReceitaWS (https://receitaws.com.br/v1/cnpj/{cnpj}) - Fallback
 *
 * Sanitiza dígitos, valida localmente os dígitos verificadores (módulo 11)
 * e normaliza os dados para o formato do sistema Infolegis.
 */

export interface SocioEmpresa {
  nome: string
  qualificacao?: string
  pais?: string
  faixa_etaria?: string
  data_entrada?: string
  cpf_cnpj_socio?: string
}

export interface DadosConsultaCnpj {
  cnpj: string
  cnpjFormatado: string
  razaoSocial: string
  nomeFantasia?: string
  situacaoCadastral: string
  dataSituacaoCadastral?: string
  motivoSituacaoCadastral?: string
  cnaePrincipalCodigo?: string
  cnaePrincipalDescricao?: string
  naturezaJuridica?: string
  porte?: string
  dataAbertura?: string
  capitalSocial?: number
  // Contato
  telefone?: string
  email?: string
  // Endereço
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
  enderecoCompleto?: string
  semNumero?: boolean
  // Quadro societário
  quadroSocios: SocioEmpresa[]
  // Metadados da consulta
  fonteUtilizada: 'brasilapi' | 'receitaws'
  situacaoAtiva: boolean
}

export interface ResultadoConsultaCnpj {
  sucesso: boolean
  dados?: DadosConsultaCnpj
  erro?: string
  invalido?: boolean
  naoEncontrado?: boolean
}

/**
 * Remove caracteres não numéricos.
 */
export function limparCnpj(cnpj: string): string {
  return (cnpj || '').replace(/\D/g, '')
}

/**
 * Aplica máscara de CNPJ: 00.000.000/0000-00.
 */
export function formatarCnpj(cnpj: string): string {
  const digits = limparCnpj(cnpj).slice(0, 14)
  if (digits.length > 12) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{1,2})$/, '$1.$2.$3/$4-$5')
  }
  if (digits.length > 8) {
    return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{1,4})$/, '$1.$2.$3/$4')
  }
  if (digits.length > 5) {
    return digits.replace(/^(\d{2})(\d{3})(\d{1,3})$/, '$1.$2.$3')
  }
  if (digits.length > 2) {
    return digits.replace(/^(\d{2})(\d{1,3})$/, '$1.$2')
  }
  return digits
}

/**
 * Validação algorítmica de CNPJ brasileiro com dígitos verificadores (módulo 11).
 */
export function validarCnpj(cnpj: string): boolean {
  const limpo = limparCnpj(cnpj)
  if (limpo.length !== 14) return false
  if (/^(\d)\1{13}$/.test(limpo)) return false

  let tamanho = limpo.length - 2
  let numeros = limpo.substring(0, tamanho)
  const digitos = limpo.substring(tamanho)
  let soma = 0
  let pos = tamanho - 7
  for (let i = tamanho; i >= 1; i--) {
    soma += parseInt(numeros.charAt(tamanho - i), 10) * pos--
    if (pos < 2) pos = 9
  }
  let resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
  if (resultado !== parseInt(digitos.charAt(0), 10)) return false

  tamanho = tamanho + 1
  numeros = limpo.substring(0, tamanho)
  soma = 0
  pos = tamanho - 7
  for (let i = tamanho; i >= 1; i--) {
    soma += parseInt(numeros.charAt(tamanho - i), 10) * pos--
    if (pos < 2) pos = 9
  }
  resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
  if (resultado !== parseInt(digitos.charAt(1), 10)) return false

  return true
}

/**
 * Verifica se o número informado pela Receita é vazio ou não especificado.
 */
export function isNumeroEnderecoVazio(num?: string | null): boolean {
  if (!num) return true
  const limpo = num.trim().toUpperCase()
  return (
    limpo === '' ||
    limpo === 'S/N' ||
    limpo === 'SN' ||
    limpo === 'SEM NUMERO' ||
    limpo === 'SEM NÚMERO' ||
    limpo === '0'
  )
}

/**
 * Monta endereço consolidado amigável para exibição e salvamento.
 * Nunca perde nome da rua, tipo de via ou número.
 * Se o logradouro original da Receita estiver vazio mas houver bairro (ex.: LOTEAMENTO PORTO SEGURO),
 * usa o bairro como logradouro para não perder a referência.
 */
/**
 * Mapeamento e detecção de tipos de via / logradouros comuns no Brasil.
 */
export const TIPOS_DE_LOGRADOURO_MAP: Record<string, string> = {
  R: 'RUA',
  RUA: 'RUA',
  AV: 'AVENIDA',
  AVENIDA: 'AVENIDA',
  AL: 'ALAMEDA',
  ALAMEDA: 'ALAMEDA',
  TRAV: 'TRAVESSA',
  TRAVESSA: 'TRAVESSA',
  TRV: 'TRAVESSA',
  ROD: 'RODOVIA',
  RODOVIA: 'RODOVIA',
  EST: 'ESTRADA',
  ESTRADA: 'ESTRADA',
  PC: 'PRAÇA',
  PCA: 'PRAÇA',
  PRACA: 'PRAÇA',
  PRAÇA: 'PRAÇA',
  QD: 'QUADRA',
  QDA: 'QUADRA',
  QUADRA: 'QUADRA',
  ST: 'SETOR',
  SETOR: 'SETOR',
  LGO: 'LARGO',
  LARGO: 'LARGO',
  VIA: 'VIA',
  VIAD: 'VIADUTO',
  VIADUTO: 'VIADUTO',
  PASS: 'PASSAGEM',
  PASSAGEM: 'PASSAGEM',
  PRQ: 'PARQUE',
  PARQUE: 'PARQUE',
  BL: 'BLOCO',
  BLOCO: 'BLOCO',
  LOT: 'LOTEAMENTO',
  LOTEAMENTO: 'LOTEAMENTO',
  COND: 'CONDOMÍNIO',
  CONDOMINIO: 'CONDOMÍNIO',
  CHAC: 'CHÁCARA',
  CHACARA: 'CHÁCARA',
  FAZ: 'FAZENDA',
  FAZENDA: 'FAZENDA',
  SIT: 'SÍTIO',
  SITIO: 'SÍTIO',
  REC: 'RECANTO',
  RECANTO: 'RECANTO',
  VER: 'VEREDA',
  VEREDA: 'VEREDA',
  CALC: 'CALÇADA',
  CALCADA: 'CALÇADA',
  ESPL: 'ESPLANADA',
  ESPLANADA: 'ESPLANADA',
  TREV: 'TREVO',
  TREVO: 'TREVO',
  BVD: 'BOULEVARD',
  BOULEVARD: 'BOULEVARD',
}

/**
 * Normaliza abreviações comuns de tipo de via para o nome por extenso em caixa alta.
 */
export function normalizarTipoLogradouro(tipo?: string | null): string {
  if (!tipo) return ''
  const limpo = tipo.trim().toUpperCase().replace(/[.,]/g, '')
  return TIPOS_DE_LOGRADOURO_MAP[limpo] || tipo.trim().toUpperCase()
}

/**
 * Garante que o logradouro venha sempre prefixado com o tipo de via (RUA, AVENIDA, etc.).
 * Trata:
 * 1. Se veio tipoVia explícito (ex.: descricao_tipo_de_logradouro da BrasilAPI):
 *    - Se nomeVia já começa com tipoVia ou sua abreviação, substitui pela versão canônica.
 *    - Caso contrário, prefixa: `${tipoViaNormalizado} ${nomeVia}`
 * 2. Se NÃO veio tipoVia explícito:
 *    - Verifica se a primeira palavra de nomeVia já é um tipo de via (ex.: "AV", "RUA", "RODOVIA", "AVENIDA").
 *      Se for abreviação (ex.: "AV BRASIL"), expande para "AVENIDA BRASIL".
 *    - Se não contiver nenhum tipo de via conhecido, aplica o padrão "RUA" antes do nome.
 */
export function comporLogradouroComTipoVia(
  tipoViaRaw?: string | null,
  nomeViaRaw?: string | null,
): string {
  const tipoViaNorm = normalizarTipoLogradouro(tipoViaRaw)
  let nomeVia = (nomeViaRaw || '').trim()

  if (!nomeVia && !tipoViaNorm) {
    return ''
  }

  if (!nomeVia) {
    return tipoViaNorm
  }

  // Extrai a primeira palavra do nome da via
  const matchPrimeiraPalavra = nomeVia.match(/^([A-Za-zÀ-ÿ0-9]+)[.,]?\s*(.*)$/)
  const primeiraPalavra = matchPrimeiraPalavra ? matchPrimeiraPalavra[1].toUpperCase() : ''
  const restoNome = matchPrimeiraPalavra ? matchPrimeiraPalavra[2].trim() : ''

  // Caso 1: Foi fornecido tipo de via explícito
  if (tipoViaNorm) {
    // Se o nome da via já começa com o próprio tipoViaNorm (ex.: "AVENIDA BRASIL" com tipo "AVENIDA")
    if (
      nomeVia.toUpperCase().startsWith(tipoViaNorm + ' ') ||
      nomeVia.toUpperCase() === tipoViaNorm
    ) {
      return nomeVia
    }

    // Se o nome da via começa com uma abreviação ou sinônimo do mesmo tipo ou de outro
    if (primeiraPalavra && TIPOS_DE_LOGRADOURO_MAP[primeiraPalavra]) {
      const tipoDetectadoNoNome = TIPOS_DE_LOGRADOURO_MAP[primeiraPalavra]
      if (tipoDetectadoNoNome === tipoViaNorm) {
        // Ex.: tipoVia="AVENIDA", nomeVia="AV BRASIL" -> expande para "AVENIDA BRASIL"
        return restoNome ? `${tipoViaNorm} ${restoNome}` : tipoViaNorm
      }
      // Se já começa com outro tipo válido (ex.: tipoVia="RUA", mas nome="AVENIDA BRASIL"), respeita o nome existente
      return `${tipoDetectadoNoNome} ${restoNome}`
    }

    return `${tipoViaNorm} ${nomeVia}`
  }

  // Caso 2: Não foi fornecido tipo de via explícito
  // Verifica se o nome da via já começa com um tipo de logradouro reconhecido
  if (primeiraPalavra && TIPOS_DE_LOGRADOURO_MAP[primeiraPalavra]) {
    const tipoExpandido = TIPOS_DE_LOGRADOURO_MAP[primeiraPalavra]
    return restoNome ? `${tipoExpandido} ${restoNome}` : tipoExpandido
  }

  // Não tem nenhum tipo de via identificável -> prefixa com "RUA" por padrão
  return `RUA ${nomeVia}`
}

export function comporEnderecoCompleto(partes: {
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
}): string {
  const segmentos: string[] = []

  let log = (partes.logradouro || '').trim()
  const numLimpo = (partes.numero || '').trim()

  if (!log && partes.bairro && partes.bairro.trim()) {
    // Se a Receita não preencheu logradouro (apenas bairro/loteamento),
    // o bairro assume o primeiro segmento
    log = partes.bairro.trim()
  }

  if (numLimpo && !isNumeroEnderecoVazio(numLimpo)) {
    log = log ? `${log}, nº ${numLimpo}` : `Nº ${numLimpo}`
  } else if (numLimpo && (numLimpo.toUpperCase() === 'S/N' || numLimpo.toUpperCase() === 'SN')) {
    log = log ? `${log}, S/N` : 'S/N'
  }

  if (partes.complemento && partes.complemento.trim()) {
    log = log ? `${log} - ${partes.complemento.trim()}` : partes.complemento.trim()
  }

  if (log) {
    segmentos.push(log)
  }

  // Adiciona o bairro se ele não for idêntico ao logradouro já usado
  if (partes.bairro && partes.bairro.trim()) {
    const bTrim = partes.bairro.trim()
    if (!log || (log !== bTrim && !log.toLowerCase().startsWith(bTrim.toLowerCase()))) {
      segmentos.push(bTrim)
    }
  }

  return segmentos.join(', ')
}

/**
 * Converte telefones da API para formato amigável.
 */
function normalizarTelefone(tel?: string, ddd?: string): string {
  if (!tel && !ddd) return ''
  let combined = (tel || '').trim()
  if (ddd && !combined.startsWith(ddd) && !combined.includes('(')) {
    combined = `(${ddd}) ${combined}`
  }
  const limpo = combined.replace(/\D/g, '')
  if (limpo.length === 11) {
    return limpo.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
  }
  if (limpo.length === 10) {
    return limpo.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3')
  }
  return combined
}

/**
 * Parser para resposta da BrasilAPI.
 */
interface BrasilApiQsa {
  nome_socio?: string
  qualificacao_socio?: string
  pais?: string
  faixa_etaria?: string
  data_entrada_sociedade?: string
  cnpj_cpf_do_socio?: string
}

interface BrasilApiResponse {
  cnpj?: string
  razao_social?: string
  nome_fantasia?: string
  situacao_cadastral?: number | string
  descricao_situacao_cadastral?: string
  data_situacao_cadastral?: string
  descricao_motivo_situacao_cadastral?: string
  cnae_fiscal?: number | string
  cnae_fiscal_descricao?: string
  codigo_natureza_juridica?: number | string
  natureza_juridica?: string
  porte?: string
  descricao_porte?: string
  data_inicio_atividade?: string
  capital_social?: number
  ddd_telefone_1?: string
  ddd_telefone_2?: string
  email?: string
  descricao_tipo_de_logradouro?: string
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
  qsa?: BrasilApiQsa[]
  message?: string
}

function parseBrasilApiResponse(raw: BrasilApiResponse, cnpjDigits: string): DadosConsultaCnpj {
  const situacaoTexto = (
    raw.descricao_situacao_cadastral ||
    (typeof raw.situacao_cadastral === 'string' ? raw.situacao_cadastral : '') ||
    'INDEFINIDA'
  ).toUpperCase()

  const situacaoAtiva =
    situacaoTexto.includes('ATIVA') ||
    raw.situacao_cadastral === 2 ||
    raw.situacao_cadastral === '2'

  const cnaeCod = raw.cnae_fiscal ? String(raw.cnae_fiscal) : undefined
  const porteTexto = raw.descricao_porte || raw.porte || ''

  const quadroSocios: SocioEmpresa[] = Array.isArray(raw.qsa)
    ? raw.qsa
        .filter((s) => s && s.nome_socio)
        .map((s) => ({
          nome: s.nome_socio || '',
          qualificacao: s.qualificacao_socio || undefined,
          pais: s.pais || undefined,
          faixa_etaria: s.faixa_etaria || undefined,
          data_entrada: s.data_entrada_sociedade || undefined,
          cpf_cnpj_socio: s.cnpj_cpf_do_socio || undefined,
        }))
    : []

  const tel1 = normalizarTelefone(raw.ddd_telefone_1)
  const tel2 = normalizarTelefone(raw.ddd_telefone_2)
  const telefoneFinal = tel1 && tel2 && tel1 !== tel2 ? `${tel1} / ${tel2}` : tel1 || tel2 || ''

  const cepLimpo = (raw.cep || '').replace(/\D/g, '')
  const cepFmt = cepLimpo.length === 8 ? cepLimpo.replace(/^(\d{5})(\d{3})$/, '$1-$2') : raw.cep

  const tipoVia = (raw.descricao_tipo_de_logradouro || '').trim()
  const nomeVia = (raw.logradouro || '').trim()
  const logradouroCombinado = comporLogradouroComTipoVia(tipoVia, nomeVia)

  const numInformado = (raw.numero || '').trim()
  const semNumero = isNumeroEnderecoVazio(numInformado)

  let capSocial: number | undefined
  if (typeof raw.capital_social === 'number' && !isNaN(raw.capital_social)) {
    capSocial = raw.capital_social
  } else if (raw.capital_social !== undefined && raw.capital_social !== null) {
    const parsed = parseFloat(String(raw.capital_social).replace(',', '.'))
    if (!isNaN(parsed)) capSocial = parsed
  }

  const enderecoCompleto = comporEnderecoCompleto({
    logradouro: logradouroCombinado || undefined,
    numero: raw.numero,
    complemento: raw.complemento,
    bairro: raw.bairro,
    municipio: raw.municipio,
    uf: raw.uf,
    cep: cepFmt,
  })

  return {
    cnpj: cnpjDigits,
    cnpjFormatado: formatarCnpj(cnpjDigits),
    razaoSocial: (raw.razao_social || '').trim(),
    nomeFantasia: (raw.nome_fantasia || '').trim() || undefined,
    situacaoCadastral: situacaoTexto,
    dataSituacaoCadastral: raw.data_situacao_cadastral || undefined,
    motivoSituacaoCadastral: raw.descricao_motivo_situacao_cadastral || undefined,
    cnaePrincipalCodigo: cnaeCod,
    cnaePrincipalDescricao: raw.cnae_fiscal_descricao || undefined,
    naturezaJuridica: raw.natureza_juridica || undefined,
    porte: porteTexto || undefined,
    dataAbertura: raw.data_inicio_atividade || undefined,
    capitalSocial: capSocial,
    telefone: telefoneFinal || undefined,
    email: (raw.email || '').trim().toLowerCase() || undefined,
    logradouro: logradouroCombinado || undefined,
    numero: raw.numero || undefined,
    complemento: raw.complemento || undefined,
    bairro: raw.bairro || undefined,
    municipio: raw.municipio || undefined,
    uf: raw.uf ? raw.uf.toUpperCase() : undefined,
    cep: cepFmt || undefined,
    enderecoCompleto: enderecoCompleto || undefined,
    semNumero,
    quadroSocios,
    fonteUtilizada: 'brasilapi',
    situacaoAtiva,
  }
}

/**
 * Parser para resposta da ReceitaWS.
 */
interface ReceitaWsAtividade {
  code?: string
  text?: string
}

interface ReceitaWsSocio {
  nome?: string
  qual?: string
  pais?: string
  nome_rep_legal?: string
  qual_rep_legal?: string
}

interface ReceitaWsResponse {
  status?: string
  message?: string
  cnpj?: string
  nome?: string
  fantasia?: string
  situacao?: string
  data_situacao?: string
  motivo_situacao?: string
  natureza_juridica?: string
  porte?: string
  abertura?: string
  capital_social?: string
  atividade_principal?: ReceitaWsAtividade[]
  logradouro?: string
  numero?: string
  complemento?: string
  bairro?: string
  municipio?: string
  uf?: string
  cep?: string
  email?: string
  telefone?: string
  qsa?: ReceitaWsSocio[]
}

function parseReceitaWsResponse(raw: ReceitaWsResponse, cnpjDigits: string): DadosConsultaCnpj {
  const situacaoTexto = (raw.situacao || 'INDEFINIDA').toUpperCase()
  const situacaoAtiva = situacaoTexto.includes('ATIVA')

  let capSocial: number | undefined
  if (raw.capital_social) {
    const parsed = parseFloat(String(raw.capital_social).replace(',', '.'))
    if (!isNaN(parsed)) capSocial = parsed
  }

  const atvPrincipal = Array.isArray(raw.atividade_principal) && raw.atividade_principal[0]
  const cnaeCod = atvPrincipal?.code ? atvPrincipal.code.replace(/\D/g, '') : undefined
  const cnaeDesc = atvPrincipal?.text

  const quadroSocios: SocioEmpresa[] = Array.isArray(raw.qsa)
    ? raw.qsa
        .filter((s) => s && s.nome)
        .map((s) => ({
          nome: s.nome || '',
          qualificacao: s.qual || undefined,
          pais: s.pais || undefined,
        }))
    : []

  const cepLimpo = (raw.cep || '').replace(/\D/g, '')
  const cepFmt = cepLimpo.length === 8 ? cepLimpo.replace(/^(\d{5})(\d{3})$/, '$1-$2') : raw.cep

  const numInformado = (raw.numero || '').trim()
  const semNumero = isNumeroEnderecoVazio(numInformado)

  const logradouroReceitaWs = comporLogradouroComTipoVia('', raw.logradouro || '')

  const enderecoCompleto = comporEnderecoCompleto({
    logradouro: logradouroReceitaWs || undefined,
    numero: raw.numero,
    complemento: raw.complemento,
    bairro: raw.bairro,
    municipio: raw.municipio,
    uf: raw.uf,
    cep: cepFmt,
  })

  return {
    cnpj: cnpjDigits,
    cnpjFormatado: formatarCnpj(cnpjDigits),
    razaoSocial: (raw.nome || '').trim(),
    nomeFantasia: (raw.fantasia || '').trim() || undefined,
    situacaoCadastral: situacaoTexto,
    dataSituacaoCadastral: raw.data_situacao,
    motivoSituacaoCadastral: raw.motivo_situacao || undefined,
    cnaePrincipalCodigo: cnaeCod,
    cnaePrincipalDescricao: cnaeDesc || undefined,
    naturezaJuridica: raw.natureza_juridica || undefined,
    porte: raw.porte || undefined,
    dataAbertura: raw.abertura || undefined,
    capitalSocial: capSocial,
    telefone: normalizarTelefone(raw.telefone) || undefined,
    email: (raw.email || '').trim().toLowerCase() || undefined,
    logradouro: logradouroReceitaWs || undefined,
    numero: raw.numero || undefined,
    complemento: raw.complemento || undefined,
    bairro: raw.bairro || undefined,
    municipio: raw.municipio || undefined,
    uf: raw.uf ? raw.uf.toUpperCase() : undefined,
    cep: cepFmt || undefined,
    enderecoCompleto: enderecoCompleto || undefined,
    semNumero,
    quadroSocios,
    fonteUtilizada: 'receitaws',
    situacaoAtiva,
  }
}

/**
 * Consulta de CNPJ com BrasilAPI (primária) e ReceitaWS (fallback).
 */
export async function consultarCnpjPublico(cnpjInput: string): Promise<ResultadoConsultaCnpj> {
  const digits = limparCnpj(cnpjInput)

  if (!digits || digits.length !== 14) {
    return {
      sucesso: false,
      invalido: true,
      erro: 'CNPJ deve conter 14 dígitos numéricos.',
    }
  }

  if (!validarCnpj(digits)) {
    return {
      sucesso: false,
      invalido: true,
      erro: 'CNPJ inválido. Verifique o número digitado ou preencha os dados manualmente.',
    }
  }

  // 1. Tentar fonte principal: BrasilAPI
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 9000)

    const resp = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${digits}`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    })
    clearTimeout(timeoutId)

    if (resp.status === 200) {
      const data = (await resp.json()) as BrasilApiResponse
      if (data && (data.razao_social || data.cnpj)) {
        return {
          sucesso: true,
          dados: parseBrasilApiResponse(data, digits),
        }
      }
    } else if (resp.status === 404) {
      // Tenta fallback mesmo assim, caso BrasilAPI esteja desatualizada
    }
  } catch (err) {
    console.warn('Falha na consulta BrasilAPI para CNPJ:', digits, err)
  }

  // 2. Fallback: ReceitaWS
  try {
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 9000)

    const resp = await fetch(`https://receitaws.com.br/v1/cnpj/${digits}`, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    })
    clearTimeout(timeoutId)

    if (resp.status === 200) {
      const data = (await resp.json()) as ReceitaWsResponse
      if (data && data.status === 'ERROR') {
        return {
          sucesso: false,
          naoEncontrado: true,
          erro: 'CNPJ não encontrado na consulta pública. Você pode preencher os dados manualmente.',
        }
      }
      if (data && (data.nome || data.cnpj)) {
        return {
          sucesso: true,
          dados: parseReceitaWsResponse(data, digits),
        }
      }
    } else if (resp.status === 404) {
      return {
        sucesso: false,
        naoEncontrado: true,
        erro: 'CNPJ não encontrado na consulta pública. Você pode preencher os dados manualmente.',
      }
    }
  } catch (err) {
    console.warn('Falha no fallback ReceitaWS para CNPJ:', digits, err)
  }

  return {
    sucesso: false,
    naoEncontrado: true,
    erro: 'CNPJ não encontrado na consulta pública ou instabilidade temporária. Você pode preencher os dados manualmente.',
  }
}
