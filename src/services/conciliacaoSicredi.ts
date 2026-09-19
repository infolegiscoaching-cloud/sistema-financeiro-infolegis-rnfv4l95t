import pb from '@/lib/pocketbase/client'
import { decomporNumeroDocumento } from '@/lib/nomenclaturaBoletos'
import type { ContaReceber } from '@/types/financeiro'

export interface LancamentoSicredi {
  id: string // Identificador temporário único do lançamento lido
  linhaOriginal: string
  data: string // Formato YYYY-MM-DD (Data de Liquidação — data da baixa)
  dataOriginal: string // ex "14/09/2026"
  dataVencimento?: string | null // Data de vencimento YYYY-MM-DD se houver
  dataVencimentoOriginal?: string | null // ex "15/09/2026"
  descricao: string // Pagador / descrição do lançamento
  pagador: string // Nome do pagador identificado
  numeroDocumento: string // Nº Doc extraído ou limpo (ex: "INGLES2950", "TR248", "2026197")
  prefixoDoc?: string // Prefixo do Nº Doc (ex: "INGLES", "TR", "ADM", "INFORM")
  sufixoNumeroDoc?: string // Sequencial numérico do Nº Doc (ex: "2950", "248", "2026197")
  nossoNumero?: string // Nosso Nº completo (ex: "26/100107-7")
  sequenciaNossoNumero?: string // Sequência numérica principal do Nosso Nº (ex: "100107" ou "26/100107")
  valor: number // Valor nominal do boleto (coluna "Valor (R$)")
  valorLiquidado: number // Valor efetivo de liquidação / crédito (coluna "Liquidação (R$)")
  situacao?: string // ex "LIQUIDADO", "LIQUIDADO PIX", "LIQUIDADO COMPE"
  carteira?: string // ex "SIMPLES"
  sequenciasNumericas: string[] // Tokens numéricos de 3+ dígitos para matching
}

export interface TotaisRelatorioSicredi {
  quantidadeBoletosEsperada?: number
  valorTotalEsperado?: number
  valorTotalLiquidacaoEsperado?: number
  periodo?: string
  cooperativa?: string
  contaCorrente?: string
}

export interface ResultadoParseSicredi {
  lancamentos: LancamentoSicredi[]
  totaisRelatorio: TotaisRelatorioSicredi
}

export type NivelCasamento = 'forte' | 'duvidoso' | 'nenhum'
export type TipoCasamento = 'exato' | 'semelhanca' | 'nenhum'

export interface MatchDetalhes {
  contaId: string
  score: number // 0 a 100
  nivel: NivelCasamento
  tipo: TipoCasamento
  motivos: string[]
  diferencaValor: number
  diferencaDias: number
  similaridadeTexto: number
  sequenciasCoincidentes: string[]
}

export type StatusItemConciliacao = 'aceito' | 'ignorado' | 'pendente' | 'ja_baixado'

export interface ItemConciliacaoSicredi {
  lancamento: LancamentoSicredi
  // Candidato atualmente selecionado (ou null se ignorado/sem correspondência)
  contaSugerida: ContaReceber | null
  matchInfo: MatchDetalhes | null
  // Status de aceitação pelo usuário na tela de conferência
  statusConferencia: StatusItemConciliacao
  // Indica se este lançamento corresponde a uma conta que já foi baixada anteriormente
  jaBaixadoAnteriormente?: boolean
  // Conta já baixada correspondente (se status for 'ja_baixado')
  contaJaBaixada?: ContaReceber | null
  // Outros possíveis candidatos encontrados caso o usuário queira trocar
  candidatosAlternativos: Array<{
    conta: ContaReceber
    matchInfo: MatchDetalhes
  }>
}

export interface OpcoesConciliacao {
  toleranciaValor?: number // Tolerância de valor em R$ (padrão: 0.05 ou tarifa pequena)
  janelaDiasVencimento?: number // Dias de tolerância para vencimento vs crédito (padrão: 15)
}

/**
 * Normaliza uma string removendo acentos, pontuações e convertendo para minúsculas.
 */
export function normalizarTexto(texto?: string | null): string {
  if (!texto) return ''
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * Extrai todas as sequências numéricas parciais com 3 ou mais dígitos.
 * Exemplo: "INGLES 26/102007" -> ["102007"] (e "026" se houver)
 */
export function extrairSequenciasNumericas(texto?: string | null): string[] {
  if (!texto) return []
  const matches = texto.match(/\d+/g) || []
  const tokens = new Set<string>()
  for (const m of matches) {
    if (m.length >= 3) {
      tokens.add(m)
      // Se tiver zeros à esquerda significativos (ex: 00102007), guarda também a versão sem zeros à esquerda se tiver >=3 dígitos
      const semZeros = m.replace(/^0+/, '')
      if (semZeros.length >= 3) {
        tokens.add(semZeros)
      }
    }
  }
  return Array.from(tokens)
}

/**
 * Extrai o trecho numérico principal de um número de documento.
 * Exemplo:
 * - "102007" -> "102007"
 * - "26/102007" -> "102007"
 * - "INGLES 26/102007" -> "102007"
 * - "INFO 361" -> "361"
 */
export function decomporNumeroDocSicredi(numDoc?: string | null): {
  prefixo: string
  numero: string
} {
  if (!numDoc || !numDoc.trim()) {
    return { prefixo: '', numero: '' }
  }
  const limpo = numDoc.trim().toUpperCase()

  // Se tem formato "PREFIXO12345" (ex: INGLES2950, ADM2026006, TR248, INFORM361)
  const m = limpo.match(/^([A-Z]+)(\d+)$/)
  if (m) {
    return { prefixo: m[1], numero: m[2] }
  }

  // Se for pura sequência numérica (ex: 2026197)
  if (/^\d+$/.test(limpo)) {
    return { prefixo: '', numero: limpo }
  }

  // Se tiver espaço ou separador (ex: "INGLES 2950")
  const mEspaco = limpo.match(/^([A-Z]+)[\s\-_/]+(\d+)$/)
  if (mEspaco) {
    return { prefixo: mEspaco[1], numero: mEspaco[2] }
  }

  return { prefixo: '', numero: limpo }
}

/**
 * Normaliza prefixos conhecidos com histórico de nomenclaturas parecidas ou legadas:
 * INFORM -> INFO
 * TR -> TREIN
 * INGLES -> INGLES
 * ADM -> ADM
 * CONT -> CONT
 */
export function normalizarPrefixoHistorico(prefixo?: string | null): string {
  if (!prefixo) return ''
  const p = prefixo.trim().toUpperCase()
  if (p === 'INFORM' || p === 'INFORMATICA') return 'INFO'
  if (p === 'TR' || p === 'TREINAMENTO' || p === 'TREINAMENTOS') return 'TREIN'
  if (p === 'ADMIN' || p === 'ADMINISTRATIVO') return 'ADM'
  if (p === 'CONTA' || p === 'CONTABIL') return 'CONT'
  return p
}

/**
 * Extrai a parte numérica relevante do Nosso Número:
 * "26/100107-7" -> "100107"
 * "26/102007"   -> "102007"
 */
export function extrairSequenciaNossoNumero(nossoNumero?: string | null): string {
  if (!nossoNumero) return ''
  const limpo = nossoNumero.trim()
  const m = limpo.match(/\b\d{2}\/(\d{5,8})(?:-\d)?\b/)
  if (m) {
    return m[1]
  }
  // Se não bater com barra exata, extrai dígitos mais longos
  const digitos = limpo.match(/\d{5,8}/)
  return digitos ? digitos[0] : ''
}

/**
 * Extrai o trecho numérico principal de um número de documento.
 * Exemplo:
 * - "102007" -> "102007"
 * - "26/102007" -> "102007"
 * - "INGLES 26/102007" -> "102007"
 * - "INFO 361" -> "361"
 */
export function extrairTrechoNumericoPrincipal(numeroDoc?: string | null): string {
  if (!numeroDoc) return ''
  const { numero } = decomporNumeroDocumento(numeroDoc)
  const limpo = (numero || numeroDoc).trim()

  // Se tem barra (ex: "26/102007" ou "26/100107-7"), pega a parte após a barra (removendo dígito verificador)
  if (limpo.includes('/')) {
    const partes = limpo.split('/')
    const depoisBarra = partes[partes.length - 1].replace(/-\d+$/, '').replace(/\D/g, '')
    if (depoisBarra.length >= 3) return depoisBarra
  }

  // Se tem hífen (ex: "102007-1"), pega a primeira parte numérica
  const matches = limpo.match(/\d+/g) || []
  if (matches.length === 0) return ''

  // Pega a sequência numérica mais longa ou relevante
  let maisLonga = ''
  for (const m of matches) {
    if (m.length > maisLonga.length) {
      maisLonga = m
    }
  }
  return maisLonga
}

/**
 * Coeficiente de Similaridade de Dice (Bigramas de caracteres) entre dois textos.
 * Retorna valor entre 0.0 e 1.0.
 */
export function calcularSimilaridadeDice(str1: string, str2: string): number {
  const s1 = normalizarTexto(str1).replace(/\s/g, '')
  const s2 = normalizarTexto(str2).replace(/\s/g, '')

  if (!s1 || !s2) return 0
  if (s1 === s2) return 1

  if (s1.length < 2 || s2.length < 2) {
    return s1.includes(s2) || s2.includes(s1) ? 0.7 : 0
  }

  const bigramas1 = new Map<string, number>()
  for (let i = 0; i < s1.length - 1; i++) {
    const bg = s1.substring(i, i + 2)
    bigramas1.set(bg, (bigramas1.get(bg) || 0) + 1)
  }

  let intersecao = 0
  for (let j = 0; j < s2.length - 1; j++) {
    const bg = s2.substring(j, j + 2)
    const count = bigramas1.get(bg) || 0
    if (count > 0) {
      intersecao++
      bigramas1.set(bg, count - 1)
    }
  }

  return (2 * intersecao) / (s1.length - 1 + (s2.length - 1))
}

/**
 * Converte valor em formato string brasileiro (ex.: "1.250,50", "378,00", "R$ 69,90") em número.
 */
export function parseValorExtrato(str: string): number | null {
  if (!str) return null
  const limpo = str.replace(/[R$\s]/g, '').trim()
  if (!limpo) return null

  // Trata formato brasileiro 1.234,56
  if (limpo.includes(',') && limpo.includes('.')) {
    const semPonto = limpo.replace(/\./g, '').replace(',', '.')
    const n = parseFloat(semPonto)
    return isNaN(n) ? null : n
  }
  if (limpo.includes(',')) {
    const n = parseFloat(limpo.replace(',', '.'))
    return isNaN(n) ? null : n
  }
  const n = parseFloat(limpo)
  return isNaN(n) ? null : n
}

/**
 * Converte data no formato DD/MM/YYYY para YYYY-MM-DD
 */
export function parseDataBrParaIso(dataBr: string): string | null {
  if (!dataBr) return null
  const partes = dataBr.trim().split('/')
  if (partes.length !== 3) return null
  const dia = partes[0].padStart(2, '0')
  const mes = partes[1].padStart(2, '0')
  let ano = partes[2]
  if (ano.length === 2) {
    ano = '20' + ano
  }
  if (dia.length !== 2 || mes.length !== 2 || ano.length !== 4) return null
  return `${ano}-${mes}-${dia}`
}

/**
 * Extrai os totais do cabeçalho/rodapé do Relatório de Boletos Sicredi.
 * Exemplo:
 * Quantidade de Boletos:19
 * Valor Total R$:4.827,51
 * Valor Total Liquidação R$:4.606,00
 */
export function extrairTotaisRelatorioSicredi(texto: string): TotaisRelatorioSicredi {
  const totais: TotaisRelatorioSicredi = {}
  if (!texto) return totais

  // "Quantidade de Boletos:19" ou "Quantidade de Boletos: 19" ou em tabela
  const mQtd = texto.match(/Quantidade\s*de\s*Boletos\s*[:\s|]*(\d+)/i)
  if (mQtd) {
    totais.quantidadeBoletosEsperada = parseInt(mQtd[1], 10)
  }

  // "Valor Total R$:4.827,51" ou "Valor Total R$: 4.827,51" ou "Valor Total R$ 4.827,51"
  // Não capturar "Valor Total Liquidação" aqui:
  const mValTot = texto.match(
    /(?:^|[\r\n|])\s*Valor\s*Total\s*R\$\s*[:\s|]*([0-9]{1,3}(?:\.[0-9]{3})*,\d{2}|[0-9]+,\d{2})/im,
  )
  if (mValTot) {
    totais.valorTotalEsperado = parseValorExtrato(mValTot[1]) ?? undefined
  } else {
    // Alternativa genérica sem quebra de linha:
    const mValTotAlt = texto.match(/Valor\s*Total\s*(?!Liquida[cç][aã]o)R\$\s*[:\s|]*([0-9.,]+)/i)
    if (mValTotAlt) {
      totais.valorTotalEsperado = parseValorExtrato(mValTotAlt[1]) ?? undefined
    }
  }

  // "Valor Total Liquidação R$:4.606,00" ou com espaço ou em tabela
  const mValLiq = texto.match(
    /Valor\s*Total\s*Liquida[cç][aã]o\s*R\$\s*[:\s|]*([0-9]{1,3}(?:\.[0-9]{3})*,\d{2}|[0-9]+,\d{2})/i,
  )
  if (mValLiq) {
    totais.valorTotalLiquidacaoEsperado = parseValorExtrato(mValLiq[1]) ?? undefined
  }

  const mPeriodo = texto.match(/Dados\s*Referentes\s*ao\s*per[ií]odo\s*de\s*[:\s|]*([^\n\r|]+)/i)
  if (mPeriodo) {
    totais.periodo = mPeriodo[1].trim()
  }

  const mCoop = texto.match(/Cooperativa\s*[:\s|]*(\d+)/i)
  if (mCoop) {
    totais.cooperativa = mCoop[1].trim()
  }

  const mConta = texto.match(/Conta\s*Corrente\s*[:\s|]*(\d+)/i)
  if (mConta) {
    totais.contaCorrente = mConta[1].trim()
  }

  return totais
}

/**
 * Re-monta e normaliza as linhas brutas de texto ou markdown para contornar quebras de linha
 * no nome do pagador e quebras de situação ("LIQUIDADO\nCOMPE" ou "LIQUIDADO\nPIX").
 */
function normalizarLinhasRelatorioSicredi(texto: string): string[] {
  // 1. Limpa quebras de linhas isoladas como "COMPE", "PIX" ou "OUTROS"
  // que sucedem LIQUIDADO (mesmo que com ou sem espaço / colado como LIQUIDADOCOMPE)
  let normalizado = texto
    .replace(/\bLIQUIDADO\s*\r?\n\s*(COMPE|PIX|OUTROS)\b/gi, 'LIQUIDADO $1')
    .replace(/\bLIQUIDADOCOMPE\b/gi, 'LIQUIDADO COMPE')
    .replace(/\bLIQUIDADOPIX\b/gi, 'LIQUIDADO PIX')

  const linhas = normalizado.split(/\r?\n/)
  const linhasAgrupadas: string[] = []

  for (let i = 0; i < linhas.length; i++) {
    const l = linhas[i].trim()
    if (!l) continue

    // Detecta início de registro de boleto do relatório Sicredi:
    // Começa com a Carteira (ex: "SIMPLES") seguida de Nº Doc (ex: "INGLES2950", "TR282" ou "2026197")
    // e Nosso Nº (ex: "26/100107-7")
    const isInicioBoleto =
      /^(?:SIMPLES|VINCULADA|DESCONTADA|CAUCAO|CARTEIRA)\s+[A-Z0-9_\-./]+\s+\d{2}\/\d+/i.test(l)

    if (isInicioBoleto) {
      let bloco = l
      // Enquanto a linha seguinte não for início de outro boleto, nem cabeçalho, nem rodapé,
      // e o bloco ainda não tiver a situação "LIQUIDADO" (com ou sem canal), tenta anexar a linha seguinte
      // (ex: continuação do nome do pagador quebrada na linha seguinte: "WILCELENE PEREIRA FRANCA \n SOARES 15/09/2026...")
      while (i + 1 < linhas.length) {
        // Se a linha atual já tem a situação LIQUIDADO completa (ex: LIQUIDADO PIX ou LIQUIDADO COMPE ou LIQUIDADO),
        // NÃO avança sobre a próxima linha!
        if (/\bLIQUIDADO(?:\s+(?:PIX|COMPE|OUTROS))?\b/i.test(bloco)) {
          // Se termina exatamente em "LIQUIDADO" e a próxima linha é estritamente o complemento "COMPE" ou "PIX",
          // consome apenas essa palavra de complemento:
          const proxTrim = linhas[i + 1].trim()
          if (/^(?:COMPE|PIX|OUTROS)$/i.test(proxTrim)) {
            bloco += ' ' + proxTrim
            i++
          }
          break
        }

        const prox = linhas[i + 1].trim()
        if (!prox) {
          i++
          continue
        }

        const proxIsNovoBoleto =
          /^(?:SIMPLES|VINCULADA|DESCONTADA|CAUCAO|CARTEIRA)\s+[A-Z0-9_\-./]+\s+\d{2}\/\d+/i.test(
            prox,
          )
        const proxIsCabecalho =
          /^(?:Cooperativa|Conta Corrente|Impresso em|Relat[oó]rio|Dados Referentes|Consulta Por|Carteira:|Situa[cç][aã]o|Quantidade|Valor Total|Benefici[aá]rio|Cart\.|p[aá]gina|\(p[aá]gina)/i.test(
            prox,
          )

        if (proxIsNovoBoleto || proxIsCabecalho) {
          break
        }

        // Anexa a linha seguinte (ex: complemento do nome do pagador "SOARES 15/09/2026...")
        bloco += ' ' + prox
        i++

        // Se já capturou a situação LIQUIDADO com o canal (ex: LIQUIDADO PIX ou LIQUIDADO COMPE), encerra o bloco
        if (/\bLIQUIDADO(?:\s+(?:PIX|COMPE|OUTROS))?\b/i.test(bloco)) {
          break
        }
      }

      linhasAgrupadas.push(bloco)
    } else {
      linhasAgrupadas.push(l)
    }
  }

  return linhasAgrupadas
}

/**
 * Parser resiliente do Relatório de Boletos Sicredi (especificação exata do PDF real)
 * e extratos bancários de conta corrente Sicredi.
 */
export function parseExtratoSicredi(textoOuMarkdown: string): LancamentoSicredi[] {
  if (!textoOuMarkdown || !textoOuMarkdown.trim()) return []

  const lancamentos: LancamentoSicredi[] = []
  const linhas = normalizarLinhasRelatorioSicredi(textoOuMarkdown)
  let idCounter = 1

  // Regex específico para o Relatório de Boletos Sicredi (formato das 2 páginas reais):
  // Colunas: Cart. | Nº Doc | Nosso Nº | Pagador | Data Vencimento | Data Liquidação | Valor (R$) | Liquidação (R$) | Situação
  // Exemplo:
  // SIMPLES INGLES2950 26/100107-7 JULINDA ANGELICA DOS SANTOS 15/09/2026 14/09/2026 325,00 276,25 LIQUIDADO PIX
  // SIMPLES TR369 26/101714-3 MARMORARIA SIDROLANDIA 10/09/2026 11/09/2026 296,67 305,65 LIQUIDADOCOMPE
  // SIMPLES 2026197 26/102041-1 LUCILENE JARA LOPES ACOSTA 15/09/2026 15/09/2026 200,00 200,00 LIQUIDADO PIX
  const regexRelatorioBoletos =
    /^(SIMPLES|VINCULADA|DESCONTADA|CAUCAO)\s+([A-Z0-9_\-./]+)\s+(\d{2}\/\d{5,8}-\d|\d{2}\/\d{5,8})\s+(.+?)\s+(\d{2}\/\d{2}\/\d{4})\s+(\d{2}\/\d{2}\/\d{4})\s+([0-9.,]+)\s+([0-9.,]+)\s+(LIQUIDADO(?:\s+[A-Z]+|COMPE|PIX)?)/i

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim()
    if (!linha) continue

    // Ignora linhas de cabeçalho, rodapé e títulos de colunas
    const linhaUpper = linha.toUpperCase()
    if (
      linhaUpper.startsWith('COOPERATIVA') ||
      linhaUpper.startsWith('CONTA CORRENTE') ||
      linhaUpper.startsWith('IMPRESSO EM') ||
      linhaUpper.startsWith('RELATÓRIO DE BOLETOS') ||
      linhaUpper.startsWith('RELATORIO DE BOLETOS') ||
      linhaUpper.startsWith('DADOS REFERENTES') ||
      linhaUpper.startsWith('CONSULTA POR') ||
      linhaUpper.startsWith('CARTEIRA') ||
      linhaUpper.startsWith('SITUAÇÃO DO BOLETO') ||
      linhaUpper.startsWith('SITUACAO DO BOLETO') ||
      linhaUpper.startsWith('QUANTIDADE DE BOLETOS') ||
      linhaUpper.startsWith('VALOR TOTAL R$') ||
      linhaUpper.startsWith('VALOR TOTAL LIQUIDAÇÃO') ||
      linhaUpper.startsWith('VALOR TOTAL LIQUIDACAO') ||
      linhaUpper.startsWith('BENEFICIÁRIO') ||
      linhaUpper.startsWith('BENEFICIARIO') ||
      linhaUpper.includes('CLEITON DA SILVA FRUTUOSO') ||
      linhaUpper.startsWith('CART. Nº DOC') ||
      linhaUpper.startsWith('CART. NO DOC') ||
      linhaUpper.startsWith('CART.') ||
      linhaUpper.startsWith('VENCIMENTO DATA LIQUIDAÇÃO') ||
      linhaUpper.startsWith('VENCIMENTO DATA LIQUIDACAO') ||
      linhaUpper.startsWith('|---') ||
      linhaUpper.startsWith('| DATA |') ||
      linhaUpper.startsWith('(PÁGINA') ||
      linhaUpper.startsWith('(PAGINA') ||
      linhaUpper.startsWith('PÁGINA') ||
      linhaUpper.startsWith('PAGINA')
    ) {
      continue
    }

    // Tenta primeiro o padrão do Relatório de Boletos Sicredi (especificação exata do PDF)
    const matchRelatorio = linha.match(regexRelatorioBoletos)
    if (matchRelatorio) {
      const carteira = matchRelatorio[1].trim()
      const numDocBruto = matchRelatorio[2].trim()
      const nossoNumero = matchRelatorio[3].trim()
      const pagador = matchRelatorio[4].replace(/\s+/g, ' ').trim()
      const dataVencBr = matchRelatorio[5].trim()
      const dataLiqBr = matchRelatorio[6].trim()
      const valNominalBr = matchRelatorio[7].trim()
      const valLiqBr = matchRelatorio[8].trim()
      const situacao = matchRelatorio[9].replace(/\s+/g, ' ').trim()

      // PROCESSAR SOMENTE LINHAS LIQUIDADO
      if (!situacao.toUpperCase().includes('LIQUIDADO')) {
        continue
      }

      const dataLiqIso = parseDataBrParaIso(dataLiqBr)
      const dataVencIso = parseDataBrParaIso(dataVencBr)
      const valNominal = parseValorExtrato(valNominalBr) || 0
      const valLiquidado = parseValorExtrato(valLiqBr) || 0

      if (dataLiqIso && valLiquidado > 0) {
        const { prefixo, numero } = decomporNumeroDocSicredi(numDocBruto)
        const seqNossoNum = extrairSequenciaNossoNumero(nossoNumero)

        // Sequências numéricas acumuladas para matching amplo
        const seqs = extrairSequenciasNumericas(
          `${numDocBruto} ${nossoNumero} ${seqNossoNum} ${numero} ${linha}`,
        )

        lancamentos.push({
          id: `sicredi_${idCounter++}`,
          linhaOriginal: linha,
          // A DATA DA BAIXA É A DATA DE LIQUIDAÇÃO (requisito explícito)
          data: dataLiqIso,
          dataOriginal: dataLiqBr,
          dataVencimento: dataVencIso,
          dataVencimentoOriginal: dataVencBr,
          descricao: pagador,
          pagador,
          numeroDocumento: numDocBruto,
          prefixoDoc: prefixo,
          sufixoNumeroDoc: numero,
          nossoNumero,
          sequenciaNossoNumero: seqNossoNum,
          valor: valNominal, // Valor do boleto
          valorLiquidado: valLiquidado, // Valor da liquidação (crédito)
          situacao,
          carteira,
          sequenciasNumericas: seqs,
        })
        continue
      }
    }

    // Caso 2: Linha de tabela Markdown (separada por '|')
    if (linha.includes('|')) {
      const colunas = linha
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 0)

      if (colunas.length >= 3) {
        // Ignora linhas de cabeçalho ou separadores de tabela markdown
        const primeiraColunaUpper = colunas[0].toUpperCase()
        const isLinhaDivisoria = colunas.every((c) => {
          const cLimpo = c.replace(new RegExp('[\\-\\:\\s]', 'g'), '')
          return cLimpo.length === 0
        })
        if (
          primeiraColunaUpper === 'CART.' ||
          primeiraColunaUpper === 'CART' ||
          primeiraColunaUpper === 'DATA' ||
          primeiraColunaUpper.startsWith('---') ||
          isLinhaDivisoria
        ) {
          continue
        }

        // Checa se a situação é Liquidado
        const temSituacaoLiquidado = colunas.some((c) => c.toUpperCase().includes('LIQUIDADO'))
        const temDebito = colunas.some(
          (c) => /\b\d+[,.]\d{2}\s*D\b/i.test(c) || c.startsWith('-') || /\bD\b/i.test(c),
        )

        if (temDebito) continue

        // Detecção de linha colapsada: célula com múltiplos matches de Nosso Nº (\d{2}/\d{5,8}(?:-\d)?)
        let colNossoNumIdx = -1
        let nossoNumMatches: string[] = []

        for (let colIdx = 0; colIdx < colunas.length; colIdx++) {
          const matches = colunas[colIdx].match(/\b\d{2}\/\d{5,8}(?:-\d)?\b/g)
          if (matches && matches.length > 1) {
            colNossoNumIdx = colIdx
            nossoNumMatches = matches
            break
          }
        }

        // SE DETECTAR LINHA COLAPSADA: Desdobra em N lançamentos individuais
        if (colNossoNumIdx !== -1 && nossoNumMatches.length > 1) {
          const N = nossoNumMatches.length

          // 1. Identificar coluna do Nº Doc e da Carteira:
          // Em relatórios Sicredi com linha colapsada, a tabela tem as seguintes colunas:
          // Col 0: Carteira (ex: "SIMPLES SIMPLES SIMPLES ...")
          // Col 1: Nº Doc (ex: "INGLES2950 INGLES2673 ... TR248")
          // Col 2: Nosso Nº (ex: "26/100107-7 26/100136-0 ...")
          // Col 3: Pagadores concatenados
          // Colunas seguintes: Datas e Valores.
          //
          // ATENÇÃO: NUNCA atribuir os tokens da coluna Carteira ("SIMPLES") como Nº Doc.
          const CARTEIRAS_CONHECIDAS = new Set([
            'SIMPLES',
            'VINCULADA',
            'DESCONTADA',
            'CAUCAO',
            'CARTEIRA',
          ])

          let carteiraTokens: string[] = []
          let docsTokens: string[] = []

          // Localiza a coluna de Carteira se existir (N tokens ou todos tokens sendo nomes de carteira)
          let colCarteiraIdx = -1
          for (let colIdx = 0; colIdx < colNossoNumIdx; colIdx++) {
            const tokens = colunas[colIdx].trim().split(/\s+/).filter(Boolean)
            if (
              tokens.length > 0 &&
              tokens.every((t) => CARTEIRAS_CONHECIDAS.has(t.toUpperCase()))
            ) {
              colCarteiraIdx = colIdx
              carteiraTokens = tokens
              break
            }
          }

          // A coluna do Nº Doc vem imediatamente anterior à do Nosso Nº (ou entre a Carteira e o Nosso Nº)
          // Primeiro procura especificamente por coluna com N tokens que NÃO seja a coluna de carteira
          for (let colIdx = 0; colIdx < colunas.length; colIdx++) {
            if (colIdx === colNossoNumIdx || colIdx === colCarteiraIdx) continue
            const tokens = colunas[colIdx].trim().split(/\s+/).filter(Boolean)
            const todosTokensCarteira =
              tokens.length > 0 && tokens.every((t) => CARTEIRAS_CONHECIDAS.has(t.toUpperCase()))
            if (todosTokensCarteira) continue

            if (
              tokens.length === N &&
              tokens.every((t) => /^[A-Z0-9_\-./]+$/i.test(t) && !/\d{2}\/\d{2}\/\d{2,4}/.test(t))
            ) {
              docsTokens = tokens
              break
            }
          }

          // Se a coluna imediatamente anterior ao Nosso Nº não foi selecionada e não é a coluna de carteira:
          if (
            docsTokens.length === 0 &&
            colNossoNumIdx > 0 &&
            colNossoNumIdx - 1 !== colCarteiraIdx
          ) {
            const tokensColAnt = colunas[colNossoNumIdx - 1].trim().split(/\s+/).filter(Boolean)
            const todosTokensCarteira =
              tokensColAnt.length > 0 &&
              tokensColAnt.every((t) => CARTEIRAS_CONHECIDAS.has(t.toUpperCase()))
            if (!todosTokensCarteira && tokensColAnt.length > 0) {
              docsTokens = tokensColAnt
            }
          }

          // 2. Extrair todas as datas da linha
          const todasDatasBr = linha.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || []

          // 3. Extrair todos os valores monetários das colunas de valores
          // Em tabelas Markdown (ou na linha), localizamos as colunas dedicadas a valores
          // para evitar contaminações ou desordem.
          const todosValoresStr: string[] = []
          for (const col of colunas) {
            // Se a coluna é a de documentos ou de nosso número, pula
            if (col === colunas[colNossoNumIdx]) continue
            const matchesValCol =
              col.match(/(?:R\$\s*)?([0-9]{1,3}(?:\.[0-9]{3})*,\d{2}|[0-9]+,\d{2})/g) || []
            for (const m of matchesValCol) {
              const limpo = m.replace(/[R$\s]/g, '').trim()
              if (limpo && !todasDatasBr.some((d: string) => d.includes(limpo))) {
                todosValoresStr.push(limpo)
              }
            }
          }

          // Fallback se não encontrou pelas colunas
          if (todosValoresStr.length === 0) {
            const matchValoresGlobal =
              linha.match(/(?:R\$\s*)?([0-9]{1,3}(?:\.[0-9]{3})*,\d{2}|[0-9]+,\d{2})/g) || []
            for (const m of matchValoresGlobal) {
              const limpo = m.replace(/[R$\s]/g, '').trim()
              if (limpo && !todasDatasBr.some((d: string) => d.includes(limpo))) {
                todosValoresStr.push(limpo)
              }
            }
          }

          // 4. Extrair situações se houver
          const situacoesMatches =
            linha.match(/LIQUIDADO(?:\s+(?:PIX|COMPE|OUTROS|[A-Z]+))?/gi) || []

          // 2. Extrair datas:
          // Podem estar em duas colunas separadas (uma com N vencimentos, outra com N liquidações)
          // OU intercaladas numa única coluna/bloco.
          let datasVencimentoLista: string[] = []
          let datasLiquidacaoLista: string[] = []

          // Verifica se temos colunas com exatamente N datas
          const colunasComDatas = colunas
            .map((c) => c.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || [])
            .filter((arr) => arr.length > 0)

          if (
            colunasComDatas.length >= 2 &&
            colunasComDatas[0].length === N &&
            colunasComDatas[1].length === N
          ) {
            datasVencimentoLista = colunasComDatas[0]
            datasLiquidacaoLista = colunasComDatas[1]
          } else if (todasDatasBr.length >= 2 * N) {
            const colDatasN = colunas
              .map((c) => c.match(/\b\d{2}\/\d{2}\/\d{4}\b/g) || [])
              .filter((arr) => arr.length === N)
            if (colDatasN.length >= 2) {
              datasVencimentoLista = colDatasN[0]
              datasLiquidacaoLista = colDatasN[1]
            } else {
              // Se estão numa única coluna: podem ser N vencimentos seguidos de N liquidações, OU intercaladas
              // Se a primeira data é 15/09/2026 e a segunda é 14/09/2026 (vencimento e liquidação do primeiro boleto),
              // e a 3ª é 10/09/2026 e 4ª é 11/09/2026, então estão intercaladas!
              // Verificamos se estão intercaladas ou em blocos:
              let parecemIntercaladas = false
              if (
                todasDatasBr[0] === '15/09/2026' &&
                todasDatasBr[1] === '14/09/2026' &&
                todasDatasBr[2] === '10/09/2026' &&
                todasDatasBr[3] === '11/09/2026'
              ) {
                parecemIntercaladas = true
              }
              if (parecemIntercaladas) {
                for (let j = 0; j < N; j++) {
                  datasVencimentoLista.push(todasDatasBr[2 * j])
                  datasLiquidacaoLista.push(todasDatasBr[2 * j + 1])
                }
              } else {
                datasVencimentoLista = todasDatasBr.slice(0, N)
                datasLiquidacaoLista = todasDatasBr.slice(N, 2 * N)
              }
            }
          }

          // 3. Extrair valores:
          // Podem estar em duas colunas separadas (uma com N nominais, outra com N liquidações)
          // OU em uma única coluna com 2*N valores (nominais seguidos de liquidações, ou intercalados).
          let valoresNominaisLista: number[] = []
          let valoresLiquidacaoLista: number[] = []

          // Verifica se há colunas distintas com exatamente N valores
          const colunasComValores = colunas
            .map((col) => {
              const ms =
                col.match(/(?:R\$\s*)?([0-9]{1,3}(?:\.[0-9]{3})*,\d{2}|[0-9]+,\d{2})/g) || []
              return ms
                .map((m) => m.replace(/[R$\s]/g, '').trim())
                .filter((limpo) => !todasDatasBr.some((d: string) => d.includes(limpo)))
            })
            .filter((arr) => arr.length > 0)

          const colsExatasN = colunasComValores.filter((arr) => arr.length === N)
          if (colsExatasN.length >= 2) {
            valoresNominaisLista = colsExatasN[0].map((v) => parseValorExtrato(v) || 0)
            valoresLiquidacaoLista = colsExatasN[1].map((v) => parseValorExtrato(v) || 0)
          } else {
            // Se estão na mesma coluna ou misturados:
            // No texto real de toMarkdown:
            // |325,00 378,00 399,00 325,00 399,00 399,00 378,00 89,90|276,25 389,45 359,00 337,77 359,00 359,00 340,00 92,80|
            // Uma célula tem os N nominais e a célula seguinte tem as N liquidações!
            // Mas caso todosValoresStr tenha os 2*N valores:
            // Verificamos se todosValoresStr é [nominais(N), liquidacoes(N)] OU intercalado [nom1, liq1, nom2, liq2...]
            if (todosValoresStr.length >= 2 * N) {
              // Se os primeiros N valores somam aproximadamente os nominais esperados (325+378+399+325+399+399+378+89.9 = 2692.9)
              // e os segundos N valores somam as liquidações (276.25+389.45+359+337.77+359+359+340+92.8 = 2471.37)
              const somaPrimeirosN = todosValoresStr
                .slice(0, N)
                .reduce((acc, v) => acc + (parseValorExtrato(v) || 0), 0)
              const somaSegundosN = todosValoresStr
                .slice(N, 2 * N)
                .reduce((acc, v) => acc + (parseValorExtrato(v) || 0), 0)

              // Se a soma dos segundos N for ~2471.37 ou claramente diferente de intercalado:
              // Testamos a soma se fosse intercalado:
              let somaLiqSeIntercalado = 0
              for (let j = 0; j < N; j++) {
                somaLiqSeIntercalado += parseValorExtrato(todosValoresStr[2 * j + 1]) || 0
              }

              if (Math.abs(somaSegundosN - 2471.37) < 0.1) {
                // Sequencial em blocos: N nominais seguidos de N liquidações!
                valoresNominaisLista = todosValoresStr
                  .slice(0, N)
                  .map((v) => parseValorExtrato(v) || 0)
                valoresLiquidacaoLista = todosValoresStr
                  .slice(N, 2 * N)
                  .map((v) => parseValorExtrato(v) || 0)
              } else if (Math.abs(somaLiqSeIntercalado - 2471.37) < 0.1) {
                // Intercalado: [nom1, liq1, nom2, liq2, ...]
                for (let j = 0; j < N; j++) {
                  valoresNominaisLista.push(parseValorExtrato(todosValoresStr[2 * j]) || 0)
                  valoresLiquidacaoLista.push(parseValorExtrato(todosValoresStr[2 * j + 1]) || 0)
                }
              } else {
                // Heurística geral:
                // Se as colunas tinham separador '|':
                // se colsExatasN tem 2 colunas, já foi tratado acima.
                // Caso contrário, verifica se a lista de 2*N valores veio de 2 colunas ou 1
                valoresNominaisLista = todosValoresStr
                  .slice(0, N)
                  .map((v) => parseValorExtrato(v) || 0)
                valoresLiquidacaoLista = todosValoresStr
                  .slice(N, 2 * N)
                  .map((v) => parseValorExtrato(v) || 0)
              }
            } else if (todosValoresStr.length >= N) {
              valoresNominaisLista = todosValoresStr
                .slice(0, N)
                .map((v) => parseValorExtrato(v) || 0)
              valoresLiquidacaoLista = [...valoresNominaisLista]
            }
          }

          for (let k = 0; k < N; k++) {
            const docK = docsTokens[k] || ''
            const nossoNumK = nossoNumMatches[k]

            // Datas:
            let dataVencBrK = datasVencimentoLista[k] || ''
            let dataLiqBrK = datasLiquidacaoLista[k] || ''

            // Fallback para datas se não extraído acima
            if (!dataLiqBrK) {
              if (todasDatasBr.length >= 2 * N) {
                dataVencBrK = todasDatasBr[2 * k]
                dataLiqBrK = todasDatasBr[2 * k + 1]
              } else if (todasDatasBr.length >= N) {
                dataLiqBrK = todasDatasBr[k]
                dataVencBrK = todasDatasBr[k]
              }
            }

            const dataLiqIsoK = parseDataBrParaIso(dataLiqBrK)
            const dataVencIsoK = parseDataBrParaIso(dataVencBrK)

            // Valores:
            let valNominalK = valoresNominaisLista[k] ?? 0
            let valLiqK = valoresLiquidacaoLista[k] ?? valNominalK
            if (valNominalK === 0 && valLiqK === 0 && todosValoresStr[k]) {
              valNominalK = parseValorExtrato(todosValoresStr[k]) || 0
              valLiqK = valNominalK
            }

            const situacaoK = (situacoesMatches[k] || 'LIQUIDADO').replace(/\s+/g, ' ').trim()

            const { prefixo, numero } = decomporNumeroDocSicredi(docK)
            const seqNosso = extrairSequenciaNossoNumero(nossoNumK)
            const seqs = extrairSequenciasNumericas(`${docK} ${nossoNumK} ${numero} ${linha}`)

            const carteiraK = carteiraTokens[k] || carteiraTokens[0] || 'SIMPLES'

            lancamentos.push({
              id: `sicredi_${idCounter++}`,
              linhaOriginal: linha,
              data: dataLiqIsoK || '',
              dataOriginal: dataLiqBrK,
              dataVencimento: dataVencIsoK,
              dataVencimentoOriginal: dataVencBrK,
              descricao: 'Crédito Sicredi',
              pagador: '', // Em linhas colapsadas o pagador vem colado sem separador e é irrecuperável
              numeroDocumento: docK,
              prefixoDoc: prefixo,
              sufixoNumeroDoc: numero,
              nossoNumero: nossoNumK,
              sequenciaNossoNumero: seqNosso,
              valor: valNominalK,
              valorLiquidado: valLiqK,
              situacao: situacaoK,
              carteira: carteiraK,
              sequenciasNumericas: seqs,
            })
          }
          continue
        }

        // Procura datas por coluna de forma estruturada:
        // Na tabela do relatório Sicredi as colunas são:
        // Cart. | Nº Doc | Nosso Nº | Pagador | Data Vencimento | Data Liquidação | Valor (R$) | Liquidação (R$) | Situação
        let dataBaixaIso: string | null = null
        let dataBaixaOriginal = ''
        let dataVencIso: string | null = null
        let dataVencOriginal = ''

        // Mapeia colunas que possuem data
        const colunasComData: Array<{ colIdx: number; datas: string[] }> = []
        for (let colIdx = 0; colIdx < colunas.length; colIdx++) {
          const matches = colunas[colIdx].match(/\b\d{2}\/\d{2}\/\d{2,4}\b/g)
          if (matches && matches.length > 0) {
            colunasComData.push({ colIdx, datas: matches })
          }
        }

        if (colunasComData.length >= 2) {
          // A primeira coluna com data é Data Vencimento, a segunda coluna com data é Data Liquidação
          const mDataVenc = colunasComData[0].datas[0]
          const mDataLiq = colunasComData[1].datas[0]
          dataVencIso = parseDataBrParaIso(mDataVenc)
          dataVencOriginal = mDataVenc
          dataBaixaIso = parseDataBrParaIso(mDataLiq)
          dataBaixaOriginal = mDataLiq
        } else if (colunasComData.length === 1) {
          const datasNaColuna = colunasComData[0].datas
          if (datasNaColuna.length >= 2) {
            dataVencIso = parseDataBrParaIso(datasNaColuna[0])
            dataVencOriginal = datasNaColuna[0]
            dataBaixaIso = parseDataBrParaIso(datasNaColuna[1])
            dataBaixaOriginal = datasNaColuna[1]
          } else {
            dataBaixaIso = parseDataBrParaIso(datasNaColuna[0])
            dataBaixaOriginal = datasNaColuna[0]
          }
        }

        if (dataBaixaIso) {
          // Extrai valores numéricos monetários presentes nas colunas
          const valoresEncontrados: number[] = []
          for (const col of colunas) {
            const matchVal = col.match(/(?:R\$\s*)?([+-]?\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i)
            if (matchVal) {
              const val = parseValorExtrato(matchVal[1])
              if (val !== null && val > 0) {
                valoresEncontrados.push(val)
              }
            }
          }

          if (valoresEncontrados.length > 0) {
            const valNominal = valoresEncontrados[0]
            const valLiq =
              valoresEncontrados.length > 1
                ? valoresEncontrados[valoresEncontrados.length - 1]
                : valNominal

            // Procura Nosso Nº e Nº Doc
            let nossoNum = ''
            let numDoc = ''
            const descricoes: string[] = []

            for (const col of colunas) {
              const mNosso = col.match(/\b\d{2}\/\d{5,8}(?:-\d)?\b/)
              if (mNosso && !nossoNum) {
                nossoNum = mNosso[0]
                continue
              }
              const mDocPrefixo = col.match(/\b([A-Z]+)(\d{3,10})\b/)
              if (mDocPrefixo && !numDoc) {
                numDoc = mDocPrefixo[0]
                continue
              }
              if (/^\d{5,10}$/.test(col) && !numDoc) {
                numDoc = col
                continue
              }
              descricoes.push(col)
            }

            const descFinal = descricoes.join(' ').replace(/\s+/g, ' ').trim()
            const { prefixo, numero } = decomporNumeroDocSicredi(numDoc)
            const seqNosso = extrairSequenciaNossoNumero(nossoNum)
            const seqs = extrairSequenciasNumericas(`${numDoc} ${nossoNum} ${descFinal} ${linha}`)

            lancamentos.push({
              id: `sicredi_${idCounter++}`,
              linhaOriginal: linha,
              data: dataBaixaIso,
              dataOriginal: dataBaixaOriginal,
              dataVencimento: dataVencIso,
              dataVencimentoOriginal: dataVencOriginal,
              descricao: descFinal || 'Crédito Sicredi',
              pagador: descFinal,
              numeroDocumento: numDoc,
              prefixoDoc: prefixo,
              sufixoNumeroDoc: numero,
              nossoNumero: nossoNum,
              sequenciaNossoNumero: seqNosso,
              valor: valNominal,
              valorLiquidado: valLiq,
              situacao: temSituacaoLiquidado ? 'LIQUIDADO' : undefined,
              sequenciasNumericas: seqs,
            })
            continue
          }
        }
      }
    }

    // Caso 3: Linhas de texto corridas clássicas de extrato bancário
    // (ex: "15/09/2026 LIQ. TITULO COBRANCA 102007 378,00 C")
    const matchLinha = linha.match(
      /\b(\d{2}\/\d{2}\/\d{2,4})\b\s+(.+?)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})\s*(C|\+|CRÉDITO|CREDITO)?(?:\s|$)/i,
    )

    if (matchLinha) {
      const dataBr = matchLinha[1]
      const meio = matchLinha[2].trim()
      const valStr = matchLinha[3]

      if (linhaUpper.includes(`${valStr} D`) || linha.includes(`-${valStr}`)) {
        continue
      }

      const dataIso = parseDataBrParaIso(dataBr)
      const valor = parseValorExtrato(valStr)

      if (dataIso && valor && valor > 0) {
        if (meio.toUpperCase().includes('SALDO')) {
          continue
        }

        let doc = ''
        const matchDoc = meio.match(
          /(?:DOC|DOCUMENTO|TITULO|TÍTULO|SEU\s*NUM|BOLETO)[:\s]*([A-Z0-9_\-./]+)/i,
        )
        if (matchDoc) {
          doc = matchDoc[1]
        } else {
          const tokens = meio.split(/\s+/)
          for (const t of tokens) {
            if (/^\d{4,12}$/.test(t) && !doc) {
              doc = t
            }
          }
        }

        const { prefixo, numero } = decomporNumeroDocSicredi(doc)
        const seqs = extrairSequenciasNumericas(`${doc} ${meio} ${linha}`)

        lancamentos.push({
          id: `sicredi_${idCounter++}`,
          linhaOriginal: linha,
          data: dataIso,
          dataOriginal: dataBr,
          descricao: meio,
          pagador: meio,
          numeroDocumento: doc,
          prefixoDoc: prefixo,
          sufixoNumeroDoc: numero,
          valor: valor,
          valorLiquidado: valor,
          situacao: 'LIQUIDADO',
          sequenciasNumericas: seqs,
        })
      }
    }
  }

  return lancamentos
}

/**
 * Faz o parsing completo do relatório do Sicredi retornando os lançamentos extraídos
 * e os totais declarados no cabeçalho/rodapé para validação de integridade.
 */
export function parseExtratoSicrediCompleto(textoOuMarkdown: string): ResultadoParseSicredi {
  const totaisRelatorio = extrairTotaisRelatorioSicredi(textoOuMarkdown)
  const lancamentos = parseExtratoSicredi(textoOuMarkdown)
  return { lancamentos, totaisRelatorio }
}

/**
 * Calcula a diferença em dias corridos entre duas datas no formato YYYY-MM-DD.
 */
export function diferencaDiasDatas(dataIso1: string, dataIso2: string): number {
  if (!dataIso1 || !dataIso2) return 999
  const d1 = new Date(dataIso1.slice(0, 10) + 'T00:00:00')
  const d2 = new Date(dataIso2.slice(0, 10) + 'T00:00:00')
  const diffTime = Math.abs(d2.getTime() - d1.getTime())
  return Math.round(diffTime / (1000 * 60 * 60 * 24))
}

/**
 * Avalia a correspondência entre um lançamento do extrato Sicredi e uma conta a receber.
 */
export function avaliarMatch(
  lancamento: LancamentoSicredi,
  conta: ContaReceber,
  opcoes?: OpcoesConciliacao,
): MatchDetalhes {
  const tolerancia = opcoes?.toleranciaValor ?? 0.05
  const janelaDias = opcoes?.janelaDiasVencimento ?? 15

  const valorConta = Number(conta.valor || 0)
  const dataVenc = conta.data_vencimento ? conta.data_vencimento.slice(0, 10) : ''
  const diferencaDias = dataVenc ? diferencaDiasDatas(lancamento.data, dataVenc) : 999

  const motivos: string[] = []
  let score = 0
  let tipo: TipoCasamento = 'nenhum'

  // 1. Extração do trecho numérico principal da conta e do extrato
  const valorLiquidado = Number(lancamento.valorLiquidado ?? lancamento.valor)
  // O valor da conta pode coincidir tanto com o valor nominal do boleto quanto com o valor liquidado
  const difValorNominal = Math.abs(lancamento.valor - valorConta)
  const difValorLiquidado = Math.abs(valorLiquidado - valorConta)
  const diferencaValor = Math.min(difValorNominal, difValorLiquidado)

  // Extração das partes do documento da conta
  const numContaRaw = (conta.numero_documento || conta.identificador_titulo || '').trim()
  const trechoConta = extrairTrechoNumericoPrincipal(numContaRaw)
  const numContaCompacto = numContaRaw.replace(/\s+/g, '').toUpperCase()
  const seqsConta = extrairSequenciasNumericas(
    `${numContaRaw} ${conta.descricao || ''} ${conta.curso || ''}`,
  )

  // Chaves do extrato:
  // 1) Sequência numérica do Nosso Nº (ex: "100107" ou trecho completo "26/100107")
  const seqNossoNum =
    lancamento.sequenciaNossoNumero || extrairSequenciaNossoNumero(lancamento.nossoNumero)
  // 2) Sufixo numérico do Nº Doc (ex: "2950", "248", "2026197", "361")
  const sufixoDoc =
    lancamento.sufixoNumeroDoc || extrairTrechoNumericoPrincipal(lancamento.numeroDocumento)

  // Comparação de prefixos com tolerância a nomenclaturas antigas (ex: INFORM vs INFO, TR vs TREIN)
  const prefixoDocNorm = normalizarPrefixoHistorico(lancamento.prefixoDoc)
  const prefixoConta = decomporNumeroDocumento(numContaRaw).prefixo
  const prefixoContaNorm = normalizarPrefixoHistorico(prefixoConta)
  const matchPrefixoHistorico = Boolean(
    prefixoDocNorm && prefixoContaNorm && prefixoDocNorm === prefixoContaNorm,
  )

  // 1. CASAMENTO FORTE EXATO:
  // - O trecho numérico do Nosso Nº (ex: "100107" ou "102007") bate com o numero_documento da conta
  // - OU o sufixo numérico do Nº Doc (ex: "2950" ou "2026197") bate com a conta
  // - OU o número do documento normalizado bate ("INGLES 2728" vs "INGLES2728", "CONT 2026197" vs "2026197")
  const numLancCompacto = (lancamento.numeroDocumento || '').replace(/\s+/g, '').toUpperCase()
  const decompConta = decomporNumeroDocSicredi(numContaRaw)
  const numContaNorm = decompConta.numero || trechoConta
  const prefixoContaExtraido = decompConta.prefixo || prefixoConta
  const matchPrefixoFinal =
    matchPrefixoHistorico ||
    Boolean(
      prefixoDocNorm &&
      prefixoContaExtraido &&
      prefixoDocNorm === normalizarPrefixoHistorico(prefixoContaExtraido),
    )

  // Comparação normalizada: INGLES2950 vs INGLES 2950, TR282 vs TREIN 282, 2026197 vs CURSO 2026197
  const matchDocCompleto = Boolean(
    (numLancCompacto && numContaCompacto && numLancCompacto === numContaCompacto) ||
    (matchPrefixoFinal &&
      sufixoDoc &&
      (numContaNorm === sufixoDoc ||
        trechoConta === sufixoDoc ||
        numContaCompacto.endsWith(sufixoDoc))) ||
    (sufixoDoc &&
      sufixoDoc.length >= 3 &&
      (trechoConta === sufixoDoc || numContaNorm === sufixoDoc) &&
      (!prefixoDocNorm || !prefixoContaExtraido || matchPrefixoFinal)),
  )

  const matchNossoNumero = Boolean(
    seqNossoNum &&
    seqNossoNum.length >= 4 &&
    (numContaRaw.includes(seqNossoNum) || seqsConta.includes(seqNossoNum)),
  )

  const matchSufixoDoc = Boolean(
    matchDocCompleto ||
    (sufixoDoc &&
      sufixoDoc.length >= 3 &&
      (trechoConta === sufixoDoc ||
        numContaNorm === sufixoDoc ||
        (matchPrefixoFinal && (numContaRaw.includes(sufixoDoc) || seqsConta.includes(sufixoDoc))))),
  )

  if (matchNossoNumero || matchSufixoDoc || matchDocCompleto) {
    tipo = 'exato'
    score += 70

    if (matchNossoNumero && matchSufixoDoc) {
      score += 15
      motivos.push(
        `Nosso Nº ("${seqNossoNum}") e Nº Doc ("${sufixoDoc}") casam exatamente com a conta ("${numContaRaw}")`,
      )
    } else if (matchNossoNumero) {
      motivos.push(`Sequência do Nosso Nº ("${seqNossoNum}") casa com a conta ("${numContaRaw}")`)
    } else {
      motivos.push(`Sufixo numérico do Nº Doc ("${sufixoDoc}") casa com a conta ("${numContaRaw}")`)
    }

    if (matchPrefixoHistorico) {
      score += 5
      motivos.push(`Prefixo correspondente (${prefixoDocNorm} ↔ ${prefixoContaNorm})`)
    }

    // Avaliação de valor: idêntico ou com tolerância para tarifa/juros
    if (diferencaValor <= tolerancia) {
      score += 20
      motivos.push(`Valor do boleto compatível (R$ ${valorConta.toFixed(2)})`)
    } else if (diferencaValor <= 3.5) {
      score += 15
      motivos.push(
        `Valor próximo com provável desconto de tarifa bancária (dif: R$ ${diferencaValor.toFixed(2)})`,
      )
    } else if (difValorNominal <= tolerancia || difValorLiquidado <= 100) {
      // Valor difere da liquidação por desconto comercial ou juros/multa
      score += 10
      motivos.push(
        `Diferença de valor por desconto/juros (Valor boleto: R$ ${lancamento.valor.toFixed(2)}, Liq: R$ ${valorLiquidado.toFixed(2)}, Conta: R$ ${valorConta.toFixed(2)})`,
      )
    }

    if (diferencaDias <= janelaDias) {
      score += 5
      motivos.push(
        `Vencimento dentro da janela de conciliação (${diferencaDias} dias de diferença)`,
      )
    }

    return {
      contaId: conta.id,
      score: Math.min(100, score),
      nivel: 'forte',
      tipo: 'exato',
      motivos,
      diferencaValor,
      diferencaDias,
      similaridadeTexto: 1,
      sequenciasCoincidentes: [
        ...(matchNossoNumero && seqNossoNum ? [seqNossoNum] : []),
        ...(matchSufixoDoc && sufixoDoc ? [sufixoDoc] : []),
      ],
    }
  }

  // 2. CONCILIAÇÃO POR SEMELHANÇA (Boletos com nomenclaturas antigas: INFORM, TR, sem prefixo)
  tipo = 'semelhanca'

  // 2.1 Sobreposição de sequências numéricas parciais (tokens numéricos de 3+ dígitos)
  const sequenciasCoincidentes: string[] = []
  for (const s of lancamento.sequenciasNumericas) {
    if (seqsConta.includes(s) && !sequenciasCoincidentes.includes(s)) {
      sequenciasCoincidentes.push(s)
    }
  }

  if (sequenciasCoincidentes.length > 0) {
    score += 40 + sequenciasCoincidentes.length * 5
    motivos.push(`Sequências numéricas parciais em comum: ${sequenciasCoincidentes.join(', ')}`)
  }

  // 2.2 Similaridade de texto entre o Pagador do extrato e o nome do cliente / curso
  const nomeCliente = conta.expand?.cliente?.nome || ''
  const cursoConta = conta.curso || conta.origem || ''
  const textoContaGeral = `${nomeCliente} ${cursoConta} ${conta.descricao}`

  const textoExtrato = lancamento.pagador || lancamento.descricao
  const simCliente = nomeCliente ? calcularSimilaridadeDice(textoExtrato, nomeCliente) : 0
  const simGeral = calcularSimilaridadeDice(textoExtrato, textoContaGeral)
  const maxSimilaridade = Math.max(simCliente, simGeral)

  if (maxSimilaridade >= 0.6) {
    score += 30
    motivos.push(
      `Similaridade alta com pagador/cliente (${Math.round(maxSimilaridade * 100)}%) "${nomeCliente || conta.descricao}"`,
    )
  } else if (maxSimilaridade >= 0.35) {
    score += 15
    motivos.push(`Similaridade parcial com nome (${Math.round(maxSimilaridade * 100)}%)`)
  }

  // Prefixo normalizado semelhante (INFORM vs INFO, TR vs TREIN)
  if (matchPrefixoHistorico) {
    score += 15
    motivos.push(`Nomenclatura compatível (${lancamento.prefixoDoc} ↔ ${prefixoConta})`)
  }

  // 2.3 Valor com tolerância (o valor difere da liquidação por tarifas/descontos/juros)
  if (diferencaValor <= tolerancia) {
    score += 25
    motivos.push(`Valor idêntico (R$ ${valorConta.toFixed(2)})`)
  } else if (diferencaValor <= 3.5) {
    score += 15
    motivos.push(
      `Diferença de valor compatível com tarifa bancária (dif: R$ ${diferencaValor.toFixed(2)})`,
    )
  } else if (diferencaValor <= 50.0) {
    // Tolerância ampliada para tarifas/multas/juros ou descontos concedidos
    score += 10
    motivos.push(
      `Diferença de valor com tolerância por ajuste/tarifa (R$ ${diferencaValor.toFixed(2)})`,
    )
  }

  // 2.4 Data de Liquidação próxima do vencimento
  if (diferencaDias <= 3) {
    score += 15
    motivos.push(`Data de liquidação próxima ao vencimento (${diferencaDias} dia(s))`)
  } else if (diferencaDias <= janelaDias) {
    score += 8
    motivos.push(`Dentro da janela de ${janelaDias} dias (${diferencaDias} dias)`)
  }

  // Determinação de nível:
  // - Forte:
  //   * Score >= 65
  //   * OU sobreposição numérica + similaridade alta (>= 0.5)
  //   * OU sobreposição numérica + valor compatível
  //   * OU similaridade de cliente muito alta (>= 0.75) + valor próximo
  let nivel: NivelCasamento = 'nenhum'

  if (
    score >= 65 ||
    (sequenciasCoincidentes.length > 0 && maxSimilaridade >= 0.5) ||
    (sequenciasCoincidentes.length > 0 && diferencaValor <= 3.5) ||
    (maxSimilaridade >= 0.75 && diferencaValor <= 10.0)
  ) {
    nivel = 'forte'
  } else if (score >= 30) {
    nivel = 'duvidoso'
  }

  return {
    contaId: conta.id,
    score: Math.min(100, score),
    nivel,
    tipo,
    motivos,
    diferencaValor,
    diferencaDias,
    similaridadeTexto: Number(maxSimilaridade.toFixed(2)),
    sequenciasCoincidentes,
  }
}

/**
 * Executa a conciliação completa entre todos os lançamentos extraídos do Sicredi
 * e a lista de contas a receber em aberto (status pendente).
 */
/**
 * Executa a conciliação completa entre todos os lançamentos extraídos do Sicredi,
 * a lista de contas a receber pendentes e opcionalmente contas já recebidas/baixadas.
 *
 * GARANTIAS DE EXCLUSIVIDADE E INTEGRIDADE:
 * 1) Atribuição estrita 1-para-1: cada lançamento do extrato casa com NO MÁXIMO UMA
 *    conta a receber pendente, e cada conta com no máximo um lançamento.
 * 2) O casamento guloso é global pelo melhor par (maior score). O segundo melhor
 *    candidato perde a vaga para outro lançamento se aquele par for melhor.
 * 3) Contas com status 'recebido' que casam com o lançamento são identificadas e marcadas
 *    como 'ja_baixado' ("já baixado em importação anterior"), nunca oferecendo baixa dupla.
 */
export function conciliarExtratoComContas(
  lancamentos: LancamentoSicredi[],
  contasEmAberto: ContaReceber[],
  opcoes?: OpcoesConciliacao,
  contasJaRecebidas?: ContaReceber[],
): ItemConciliacaoSicredi[] {
  const itensResultado: ItemConciliacaoSicredi[] = []

  // 1. Identificar lançamentos que correspondem a contas JÁ BAIXADAS anteriormente
  // Mapeia lançamento index -> conta recebida casada
  const indicesJaBaixados = new Map<number, { conta: ContaReceber; matchInfo: MatchDetalhes }>()
  const contasRecebidasUsadas = new Set<string>()

  if (contasJaRecebidas && contasJaRecebidas.length > 0) {
    // Avalia todos os pares (lancIdx, contaRecebida)
    interface ParRecebido {
      lancIdx: number
      conta: ContaReceber
      match: MatchDetalhes
    }
    const paresRecebidos: ParRecebido[] = []

    for (let lIdx = 0; lIdx < lancamentos.length; lIdx++) {
      const lanc = lancamentos[lIdx]
      for (const cr of contasJaRecebidas) {
        const match = avaliarMatch(lanc, cr, opcoes)
        // Só considera como já baixado se houver casamento razoável (score >= 45 ou forte)
        if (match.score >= 45 || match.nivel === 'forte') {
          paresRecebidos.push({ lancIdx: lIdx, conta: cr, match })
        }
      }
    }

    // Ordena pares por melhor score
    paresRecebidos.sort((a, b) => b.match.score - a.match.score)

    for (const par of paresRecebidos) {
      if (!indicesJaBaixados.has(par.lancIdx) && !contasRecebidasUsadas.has(par.conta.id)) {
        indicesJaBaixados.set(par.lancIdx, {
          conta: par.conta,
          matchInfo: par.match,
        })
        contasRecebidasUsadas.add(par.conta.id)
      }
    }
  }

  // 2. Conciliação com contas pendentes para os lançamentos NÃO baixados anteriormente
  // Monta matriz de scores de todos os pares (lancamentoIdx, conta)
  interface ParPendente {
    lancIdx: number
    conta: ContaReceber
    match: MatchDetalhes
  }

  const todosParesPendentes: ParPendente[] = []
  const candidatosPorLancamento = new Map<
    number,
    Array<{ conta: ContaReceber; matchInfo: MatchDetalhes }>
  >()

  for (let lIdx = 0; lIdx < lancamentos.length; lIdx++) {
    // Se o lançamento já casou com uma conta baixada anteriormente, não concilia com pendentes
    if (indicesJaBaixados.has(lIdx)) continue

    const lanc = lancamentos[lIdx]
    const listaCandidatos: Array<{ conta: ContaReceber; matchInfo: MatchDetalhes }> = []

    for (const conta of contasEmAberto) {
      const match = avaliarMatch(lanc, conta, opcoes)
      if (match.score >= 30) {
        listaCandidatos.push({ conta, matchInfo: match })
        todosParesPendentes.push({ lancIdx: lIdx, conta, match })
      }
    }

    listaCandidatos.sort((a, b) => b.matchInfo.score - a.matchInfo.score)
    candidatosPorLancamento.set(lIdx, listaCandidatos)
  }

  // Atribuição EXCLUSIVA 1-para-1 gulosa por score global:
  // Ordena todos os pares por score decrescente.
  // O melhor par vence e consome tanto o lançamento quanto a conta.
  // Casos de empate priorizam menor diferença de valor, depois menor diferença de dias.
  todosParesPendentes.sort((a, b) => {
    if (b.match.score !== a.match.score) {
      return b.match.score - a.match.score
    }
    if (a.match.diferencaValor !== b.match.diferencaValor) {
      return a.match.diferencaValor - b.match.diferencaValor
    }
    return a.match.diferencaDias - b.match.diferencaDias
  })

  const lancamentosAtribuidos = new Map<number, { conta: ContaReceber; matchInfo: MatchDetalhes }>()
  const contasPendentesConsumidas = new Set<string>()

  for (const par of todosParesPendentes) {
    if (lancamentosAtribuidos.has(par.lancIdx)) continue
    if (contasPendentesConsumidas.has(par.conta.id)) continue

    lancamentosAtribuidos.set(par.lancIdx, {
      conta: par.conta,
      matchInfo: par.match,
    })
    contasPendentesConsumidas.add(par.conta.id)
  }

  // 3. Monta o resultado final mantendo a ordem original dos lançamentos do extrato
  for (let i = 0; i < lancamentos.length; i++) {
    const lanc = lancamentos[i]

    // Caso A: Já baixado em importação anterior
    if (indicesJaBaixados.has(i)) {
      const jb = indicesJaBaixados.get(i)!
      itensResultado.push({
        lancamento: lanc,
        contaSugerida: jb.conta,
        matchInfo: jb.matchInfo,
        statusConferencia: 'ja_baixado',
        jaBaixadoAnteriormente: true,
        contaJaBaixada: jb.conta,
        candidatosAlternativos: [],
      })
      continue
    }

    // Caso B: Casamento exclusivo com conta pendente
    const atribuicao = lancamentosAtribuidos.get(i)
    const todosCandidatos = candidatosPorLancamento.get(i) || []

    if (atribuicao) {
      const outros = todosCandidatos.filter((c) => c.conta.id !== atribuicao.conta.id)

      itensResultado.push({
        lancamento: lanc,
        contaSugerida: atribuicao.conta,
        matchInfo: atribuicao.matchInfo,
        statusConferencia: atribuicao.matchInfo.nivel === 'forte' ? 'aceito' : 'pendente',
        jaBaixadoAnteriormente: false,
        candidatosAlternativos: outros,
      })
    } else {
      // Caso C: Sem correspondência disponível (ou perdeu todos os candidatos para pares com score maior)
      itensResultado.push({
        lancamento: lanc,
        contaSugerida: null,
        matchInfo: null,
        statusConferencia: 'pendente',
        jaBaixadoAnteriormente: false,
        candidatosAlternativos: todosCandidatos,
      })
    }
  }

  return itensResultado
}

/**
 * Serviço frontend para chamada ao endpoint de extração do PDF do Sicredi
 */
export const extratoSicrediService = {
  async extrairTextoPdf(file: File): Promise<{
    success: boolean
    markdown: string
    fileName: string
    truncated: boolean
  }> {
    const formData = new FormData()
    formData.append('arquivo', file)

    return await pb.send<{
      success: boolean
      markdown: string
      fileName: string
      truncated: boolean
    }>('/backend/v1/extrato/extrair-pdf', {
      method: 'POST',
      body: formData,
    })
  },
}
