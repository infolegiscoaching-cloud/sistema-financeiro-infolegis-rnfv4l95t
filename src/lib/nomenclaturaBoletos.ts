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
  if (!cursoOuTurma) return 'INGLES'
  const map = configMap || NOMENCLATURAS_PADRAO

  // 1. Busca exata (com e sem trim)
  const chaveExata = cursoOuTurma.trim()
  if (map[chaveExata]) return map[chaveExata].trim().toUpperCase()
  if (map[cursoOuTurma]) return map[cursoOuTurma].trim().toUpperCase()

  // 1.1 Busca case-insensitive em chaves customizadas ou padrão cadastradas no map
  const c = chaveExata.toLowerCase()
  for (const [k, v] of Object.entries(map)) {
    if (k.toLowerCase() === c && v) {
      return v.trim().toUpperCase()
    }
  }

  // 2. Busca por substring / heurística
  if (c.includes('inglês') || c.includes('ingles'))
    return (map['Curso de Inglês'] || 'INGLES').trim().toUpperCase()
  if (c.includes('informát') || c.includes('informat'))
    return (map['Curso de Informática'] || 'INFO').trim().toUpperCase()
  if (c.includes('administra') || c.includes('assistente'))
    return (map['Assistente Administrativo'] || map['Curso de Assistente Administrativo'] || 'ADM')
      .trim()
      .toUpperCase()
  if (c.includes('contáb') || c.includes('contab'))
    return (map['Serviços Contábeis'] || 'CONT').trim().toUpperCase()
  if (c.includes('marketing') || c.includes('mkt'))
    return (map['Marketing'] || 'MKT').trim().toUpperCase()
  if (c.includes('negocia') || c.includes('reneg'))
    return (map['Negociação'] || 'RENEG').trim().toUpperCase()
  if (c.includes('empreend'))
    return (map['Empreendedorismo e Negócios'] || 'RENEG').trim().toUpperCase()
  if (c.includes('treina')) return (map['Treinamentos'] || 'TREIN').trim().toUpperCase()
  if (c.includes('palestr')) return (map['Palestras'] || 'PALEST').trim().toUpperCase()

  // 2.1 Heurística sobre entradas dinâmicas adicionadas pelo usuário (se o nome do curso cadastrado está contido no nome da turma ou vice-versa)
  for (const [k, v] of Object.entries(map)) {
    const kNorm = k.toLowerCase().trim()
    if (kNorm.length >= 3 && (c.includes(kNorm) || kNorm.includes(c)) && v) {
      return v.trim().toUpperCase()
    }
  }

  // Fallback: sigla limpa
  const limpo = cursoOuTurma.replace(/[^A-Za-z0-9]/g, '').toUpperCase()
  return limpo.substring(0, 6) || 'INGLES'
}

/**
 * Obtém a lista de opções de nomenclaturas (chave descritiva e prefixo),
 * combinando os padrões com as personalizações salvas nas configurações.
 */
export function listarOpcoesNomenclaturas(
  configMap?: Record<string, string>,
): Array<{ label: string; prefixo: string }> {
  const map = configMap ? { ...NOMENCLATURAS_PADRAO, ...configMap } : { ...NOMENCLATURAS_PADRAO }
  const itens: Array<{ label: string; prefixo: string }> = []
  const prefixosVistos = new Set<string>()

  // Ordem de apresentação consistente com a interface de Configurações
  const chavesOrdenadas = [
    'Curso de Inglês',
    'Curso de Informática',
    'Assistente Administrativo',
    'Serviços Contábeis',
    'Marketing',
    'Negociação',
    'Treinamentos',
    'Palestras',
  ]

  for (const chave of chavesOrdenadas) {
    const prefixo = (map[chave] || '').trim().toUpperCase()
    if (prefixo) {
      itens.push({ label: chave, prefixo })
      prefixosVistos.add(`${chave}:::${prefixo}`)
    }
  }

  // Adiciona outras chaves personalizadas caso existam na configuração
  for (const [chave, prefixoBruto] of Object.entries(map)) {
    if (chavesOrdenadas.includes(chave)) continue
    const prefixo = (prefixoBruto || '').trim().toUpperCase()
    const chaveTrim = chave.trim()
    const chaveUnica = `${chaveTrim}:::${prefixo}`
    if (prefixo && chaveTrim && !prefixosVistos.has(chaveUnica)) {
      itens.push({ label: chaveTrim, prefixo })
      prefixosVistos.add(chaveUnica)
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
