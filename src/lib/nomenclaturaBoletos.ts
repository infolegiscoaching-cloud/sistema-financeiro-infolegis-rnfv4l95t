/**
 * Utilitários para gestão de nomenclatura de boletos por curso
 * e sequenciamento de números de títulos bancários.
 */

export const NOMENCLATURAS_PADRAO: Record<string, string> = {
  'Curso de Inglês': 'INGLES',
  'Curso de Informática': 'INFO',
  'Assistente Administrativo': 'ADM',
  'Serviços Contábeis': 'CONT',
  Marketing: 'MKT',
  Negociação: 'RENEG',
  'Empreendedorismo e Negócios': 'RENEG',
  Treinamentos: 'TREIN',
  Palestras: 'PALEST',
}

/**
 * Normaliza e obtém o mapa de nomenclaturas configuradas, mesclando com os padrões.
 */
export function parseNomenclaturasConfig(jsonStr?: string | null): Record<string, string> {
  if (!jsonStr) return { ...NOMENCLATURAS_PADRAO }
  try {
    const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr
    return { ...NOMENCLATURAS_PADRAO, ...parsed }
  } catch {
    return { ...NOMENCLATURAS_PADRAO }
  }
}

/**
 * Obtém o prefixo de nomenclatura para um dado curso ou nome de turma.
 */
export function obterPrefixoCurso(
  cursoOuTurma?: string | null,
  configMap?: Record<string, string>,
): string {
  if (!cursoOuTurma) return 'BOL'
  const map = configMap || NOMENCLATURAS_PADRAO

  // 1. Busca exata
  if (map[cursoOuTurma]) return map[cursoOuTurma]

  // 2. Busca por substring / heurística
  const c = cursoOuTurma.toLowerCase()
  if (c.includes('inglês') || c.includes('ingles')) return map['Curso de Inglês'] || 'INGLES'
  if (c.includes('informát') || c.includes('informat')) return map['Curso de Informática'] || 'INFO'
  if (c.includes('administra') || c.includes('assistente'))
    return map['Assistente Administrativo'] || 'ADM'
  if (c.includes('contáb') || c.includes('contab')) return map['Serviços Contábeis'] || 'CONT'
  if (c.includes('marketing') || c.includes('mkt')) return map['Marketing'] || 'MKT'
  if (c.includes('negocia') || c.includes('reneg')) return map['Negociação'] || 'RENEG'
  if (c.includes('empreend')) return map['Empreendedorismo e Negócios'] || 'RENEG'
  if (c.includes('treina')) return map['Treinamentos'] || 'TREIN'
  if (c.includes('palestr')) return map['Palestras'] || 'PALEST'

  // Fallback: sigla limpa
  const limpo = cursoOuTurma.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return limpo.substring(0, 6) || 'BOL'
}

/**
 * Incrementa a parte numérica sequencialmente a partir de uma base informada.
 * Suporta formatos como:
 * - "26/102007" -> "26/102007", "26/102008", "26/102009"
 * - "102007" -> "102007", "102008", "102009"
 * - "0001" -> "0001", "0002", "0003"
 * - "2026/001-9" -> "2026/001-9", "2026/002-9", ...
 *
 * Se o índice for 0 (primeira parcela), retorna a própria base informada.
 */
export function incrementarNumeroBoleto(base: string, indiceParcela: number): string {
  if (!base || base.trim() === '') {
    return ''
  }

  const str = base.trim()
  if (indiceParcela === 0) {
    return str
  }

  // Verifica se há separador com prefixo e número sequencial, ex: "26/102007"
  // Regex para capturar última sequência de dígitos
  const match = str.match(/^(.*?)(\d+)([^\d]*)$/)
  if (!match) {
    return `${str}-${indiceParcela + 1}`
  }

  const prefixo = match[1]
  const digitos = match[2]
  const sufixo = match[3]

  const tamanhoDigitos = digitos.length
  try {
    const num = BigInt(digitos)
    const proximoNum = num + BigInt(indiceParcela)
    const proximaStr = proximoNum.toString().padStart(tamanhoDigitos, '0')
    return `${prefixo}${proximaStr}${sufixo}`
  } catch {
    const num = parseInt(digitos, 10)
    const proximoNum = num + indiceParcela
    const proximaStr = String(proximoNum).padStart(tamanhoDigitos, '0')
    return `${prefixo}${proximaStr}${sufixo}`
  }
}

/**
 * Gera o identificador completo do título com nomenclatura e número sequencial:
 * Exemplo: "INGLES 26/102007"
 */
export function formatarTituloBoletoCompleto(
  prefixoCurso: string,
  baseNumeroBoleto: string,
  indiceParcela: number,
): string {
  const numero = incrementarNumeroBoleto(baseNumeroBoleto, indiceParcela)
  if (!numero) return ''
  const prefixoLimpo = (prefixoCurso || '').trim().toUpperCase()
  if (prefixoLimpo) {
    return `${prefixoLimpo} ${numero}`
  }
  return numero
}
