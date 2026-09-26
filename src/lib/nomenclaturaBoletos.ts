/**
 * Utilitários para gestão de nomenclatura de boletos por curso
 * e sequenciamento de números de títulos bancários.
 */

export const NOMENCLATURAS_PADRAO: Record<string, string | string[]> = {
  'Curso de Inglês': ['INGLES'],
  'Curso de Informática': ['INFO'],
  'Assistente Administrativo': ['ADM'],
  'Serviços Contábeis': ['CONT'],
  Marketing: ['MKT'],
  Negociação: ['RENEG'],
  'Empreendedorismo e Negócios': ['CEN'],
  Treinamentos: ['TREIN'],
  Palestras: ['PALEST'],
}

/**
 * Tipo que representa a configuração flexível de nomenclaturas (aceita string única ou lista de strings).
 */
export type NomenclaturasConfigMap = Record<string, string | string[]>

/**
 * Normaliza um valor de sigla (string ou array) em uma lista de siglas não vazias, limpas e em caixa alta.
 */
export function normalizarSiglas(valor?: string | string[] | null): string[] {
  if (!valor) return []
  const itens = Array.isArray(valor) ? valor : [valor]
  const unicas: string[] = []
  const vistos = new Set<string>()

  for (const item of itens) {
    if (typeof item !== 'string') continue
    const limpo = item.trim().toUpperCase().replace(/\s+/g, '')
    if (limpo && !vistos.has(limpo)) {
      unicas.push(limpo)
      vistos.add(limpo)
    }
  }

  return unicas
}

/**
 * Normaliza e obtém o mapa de nomenclaturas configuradas, mesclando com os padrões.
 * Retorna sempre com arrays normalizados por curso.
 */
export function parseNomenclaturasMultiConfig(
  jsonStr?: string | null | NomenclaturasConfigMap,
): Record<string, string[]> {
  const base: Record<string, string[]> = {}
  for (const [k, v] of Object.entries(NOMENCLATURAS_PADRAO)) {
    base[k] = normalizarSiglas(v)
  }

  if (!jsonStr) return base

  try {
    const parsed = typeof jsonStr === 'string' ? JSON.parse(jsonStr) : jsonStr
    if (!parsed || typeof parsed !== 'object') return base

    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(v)) {
        const siglas = normalizarSiglas(v as string[])
        if (siglas.length > 0) base[k] = siglas
      } else if (typeof v === 'string') {
        const siglas = normalizarSiglas(v)
        if (siglas.length > 0) base[k] = siglas
      }
    }
    return base
  } catch {
    return base
  }
}

/**
 * Normaliza e obtém o mapa de nomenclaturas configuradas, mesclando com os padrões.
 * Mantém retrocompatibilidade retornando Record<string, string> (onde a primeira sigla é o valor),
 * aceitando dados tanto legados (string única) quanto novos (lista de strings).
 */
export function parseNomenclaturasConfig(
  jsonStr?: string | null | NomenclaturasConfigMap,
): Record<string, string> {
  const multi = parseNomenclaturasMultiConfig(jsonStr)
  const legado: Record<string, string> = {}
  for (const [k, siglas] of Object.entries(multi)) {
    legado[k] = siglas[0] || ''
  }
  return legado
}

/**
 * Obtém todas as siglas/prefixos configuradas para um determinado curso.
 */
export function obterTodasSiglasDoCurso(
  cursoOuTurma?: string | null,
  configMap?: NomenclaturasConfigMap,
): string[] {
  if (!cursoOuTurma) {
    const map = parseNomenclaturasMultiConfig(configMap)
    return map['Curso de Inglês'] || ['INGLES']
  }

  const map = parseNomenclaturasMultiConfig(configMap)
  const chaveExata = cursoOuTurma.trim()

  if (map[chaveExata] && map[chaveExata].length > 0) return map[chaveExata]
  if (map[cursoOuTurma] && map[cursoOuTurma].length > 0) return map[cursoOuTurma]

  const c = chaveExata.toLowerCase()
  for (const [k, v] of Object.entries(map)) {
    if (k.toLowerCase() === c && v.length > 0) {
      return v
    }
  }

  // Regras de correspondência estritas para subdivisões com nomes correlatos (ex.: "Empreendedorismo e Negócios" vs "Negociação"):
  // Qualquer menção a "empreend" ou "cen" (sigla ou termo) deve puxar APENAS CEN e NUNCA RENEG
  if (
    c.includes('empreend') ||
    c === 'cen' ||
    c.startsWith('cen ') ||
    c.includes('negócios') ||
    c.includes('negocios')
  ) {
    // Se contém "empreend" ou se refere explicitamente a negócios no contexto de empreendedorismo:
    if (c.includes('empreend') || (!c.includes('reneg') && !c.includes('acordo'))) {
      return map['Empreendedorismo e Negócios'] || ['CEN']
    }
  }

  // Contexto de Negociação / Renegociação / Acordo deve puxar APENAS RENEG e NUNCA CEN
  if (c.includes('reneg') || c.includes('negocia') || c.includes('acordo')) {
    // Garante que nunca caia aqui se for Empreendedorismo
    if (!c.includes('empreend')) {
      return map['Negociação'] || ['RENEG']
    }
  }

  if (c.includes('inglês') || c.includes('ingles')) return map['Curso de Inglês'] || ['INGLES']
  if (c.includes('informát') || c.includes('informat'))
    return map['Curso de Informática'] || ['INFO']
  if (c.includes('administra') || c.includes('assistente'))
    return map['Assistente Administrativo'] || map['Curso de Assistente Administrativo'] || ['ADM']
  if (c.includes('contáb') || c.includes('contab')) return map['Serviços Contábeis'] || ['CONT']
  if (c.includes('marketing') || c.includes('mkt')) return map['Marketing'] || ['MKT']
  if (c.includes('treina')) return map['Treinamentos'] || ['TREIN']
  if (c.includes('palestr')) return map['Palestras'] || ['PALEST']

  // Heurística em entradas dinâmicas cadastradas pelo usuário (ordenando por tamanho decrescente da chave para evitar falso match parcial)
  const entradasOrdenadas = Object.entries(map).sort((a, b) => b[0].length - a[0].length)
  for (const [k, v] of entradasOrdenadas) {
    const kNorm = k.toLowerCase().trim()
    if (kNorm.length >= 3 && (c.includes(kNorm) || kNorm.includes(c)) && v.length > 0) {
      // Isolamento inambíguo: se o termo for Empreendedorismo, NUNCA associar à chave Negociação
      if (
        (kNorm === 'negociação' || kNorm === 'negociacao' || kNorm.includes('reneg')) &&
        (c.includes('empreend') || c.includes('cen'))
      ) {
        continue
      }
      // E vice-versa: se for Negociação, NUNCA associar à chave Empreendedorismo
      if (
        (kNorm.includes('empreend') || kNorm === 'cen') &&
        (c.includes('reneg') || c.includes('acordo'))
      ) {
        continue
      }
      return v
    }
  }

  const limpo = cursoOuTurma.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return [limpo.substring(0, 6) || 'INGLES']
}

/**
 * Obtém o prefixo de nomenclatura principal (o primeiro) para um dado curso ou nome de turma.
 */
export function obterPrefixoCurso(
  cursoOuTurma?: string | null,
  configMap?: NomenclaturasConfigMap,
): string {
  const siglas = obterTodasSiglasDoCurso(cursoOuTurma, configMap)
  return siglas[0] || 'INGLES'
}

/**
 * Verifica se um determinado prefixo/sigla pertence a um curso/área específico.
 */
export function siglaPertenceAoCurso(
  siglaTestar: string,
  curso: string,
  configMap?: NomenclaturasConfigMap,
): boolean {
  if (!siglaTestar || !curso) return false
  const siglaNorm = siglaTestar.trim().toUpperCase()
  const siglasDoCurso = obterTodasSiglasDoCurso(curso, configMap)
  return siglasDoCurso.includes(siglaNorm)
}

/**
 * Localiza o curso correspondente a uma sigla/prefixo informada.
 * Itera sobre TODAS as siglas cadastradas de todos os cursos.
 */
export function obterCursoPorPrefixo(
  prefixo: string,
  configMap?: NomenclaturasConfigMap,
): string | null {
  if (!prefixo) return null
  const pNorm = prefixo.trim().toUpperCase()
  const map = parseNomenclaturasMultiConfig(configMap)

  for (const [curso, siglas] of Object.entries(map)) {
    if (siglas.includes(pNorm)) {
      return curso
    }
  }
  return null
}

/**
 * Obtém a lista de opções de nomenclaturas (chave descritiva e prefixo),
 * combinando os padrões com as personalizações salvas nas configurações.
 * SE um curso tiver múltiplas siglas cadastradas, gera opções individuais
 * para cada sigla (ex.: { label: "Curso de Inglês", prefixo: "INGLES" },
 * { label: "Curso de Inglês", prefixo: "ENG" }), garantindo que o autocompletar
 * e o mapeamento reconheçam todas.
 */
export function listarOpcoesNomenclaturas(
  configMap?: NomenclaturasConfigMap,
): Array<{ label: string; prefixo: string }> {
  const map = parseNomenclaturasMultiConfig(configMap)
  const itens: Array<{ label: string; prefixo: string }> = []
  const vistos = new Set<string>()

  // Ordem de apresentação preferencial
  const chavesOrdenadas = [
    'Curso de Inglês',
    'Curso de Informática',
    'Assistente Administrativo',
    'Serviços Contábeis',
    'Marketing',
    'Empreendedorismo e Negócios',
    'Negociação',
    'Treinamentos',
    'Palestras',
  ]

  for (const chave of chavesOrdenadas) {
    const siglas = map[chave] || []
    for (const prefixo of siglas) {
      const pUpper = prefixo.trim().toUpperCase()
      const chaveUnica = `${chave}:::${pUpper}`
      if (pUpper && !vistos.has(chaveUnica)) {
        itens.push({ label: chave, prefixo: pUpper })
        vistos.add(chaveUnica)
      }
    }
  }

  // Outros cursos personalizados
  for (const [chave, siglas] of Object.entries(map)) {
    if (chavesOrdenadas.includes(chave)) continue
    for (const prefixo of siglas) {
      const pUpper = prefixo.trim().toUpperCase()
      const chaveUnica = `${chave.trim()}:::${pUpper}`
      if (pUpper && chave.trim() && !vistos.has(chaveUnica)) {
        itens.push({ label: chave.trim(), prefixo: pUpper })
        vistos.add(chaveUnica)
      }
    }
  }

  return itens
}

/**
 * Separa um `numero_documento` completo existente em prefixo de nomenclatura e número base.
 * Exemplo: "INGLES 26/102007" -> { prefixo: 'INGLES', numero: '26/102007' }
 *          "26/102007"        -> { prefixo: '',       numero: '26/102007' }
 */
export function decomporNumeroDocumento(
  numeroDoc?: string | null,
  opcoesValidas?: Array<{ prefixo: string }>,
): { prefixo: string; numero: string } {
  if (!numeroDoc || !numeroDoc.trim()) {
    return { prefixo: '', numero: '' }
  }

  const str = numeroDoc.trim()
  const espacoIndex = str.indexOf(' ')

  if (espacoIndex > 0) {
    const possivelPrefixo = str.substring(0, espacoIndex).trim().toUpperCase()
    const resto = str.substring(espacoIndex + 1).trim()

    // Se temos opções válidas, verifica se o prefixo bate com uma delas
    if (opcoesValidas && opcoesValidas.length > 0) {
      const encontrou = opcoesValidas.some((o) => o.prefixo === possivelPrefixo)
      if (encontrou) {
        return { prefixo: possivelPrefixo, numero: resto }
      }
    } else {
      // Sem lista de opções fornecida, se a primeira parte não contiver dígitos puros, assume prefixo
      if (/^[A-Z0-9_\-.]+$/i.test(possivelPrefixo) && !/^\d+$/.test(possivelPrefixo)) {
        return { prefixo: possivelPrefixo, numero: resto }
      }
    }
  }

  return { prefixo: '', numero: str }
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
