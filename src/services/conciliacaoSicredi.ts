import pb from '@/lib/pocketbase/client'
import { decomporNumeroDocumento } from '@/lib/nomenclaturaBoletos'
import type { ContaReceber } from '@/types/financeiro'

export interface LancamentoSicredi {
  id: string // Identificador temporário único do lançamento lido
  linhaOriginal: string
  data: string // Formato YYYY-MM-DD
  dataOriginal: string // ex "15/09/2026"
  descricao: string
  numeroDocumento: string // Nº Doc extraído ou limpo
  valor: number // Valor positivo do crédito
  sequenciasNumericas: string[] // Tokens numéricos de 3+ dígitos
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

export interface ItemConciliacaoSicredi {
  lancamento: LancamentoSicredi
  // Candidato atualmente selecionado (ou null se ignorado/sem correspondência)
  contaSugerida: ContaReceber | null
  matchInfo: MatchDetalhes | null
  // Status de aceitação pelo usuário na tela de conferência
  statusConferencia: 'aceito' | 'ignorado' | 'pendente'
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
export function extrairTrechoNumericoPrincipal(numeroDoc?: string | null): string {
  if (!numeroDoc) return ''
  const { numero } = decomporNumeroDocumento(numeroDoc)
  const limpo = (numero || numeroDoc).trim()

  // Se tem barra (ex: "26/102007"), pega a parte após a barra
  if (limpo.includes('/')) {
    const partes = limpo.split('/')
    const depoisBarra = partes[partes.length - 1].replace(/\D/g, '')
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
 * Parser resiliente de Markdown/Texto do Extrato Sicredi.
 * Procura por linhas ou tabelas com data, descrição, documento e valor de crédito.
 * Lida com relatórios de liquidação de cobrança Sicredi e extratos bancários de conta corrente.
 */
export function parseExtratoSicredi(textoOuMarkdown: string): LancamentoSicredi[] {
  if (!textoOuMarkdown || !textoOuMarkdown.trim()) return []

  const lancamentos: LancamentoSicredi[] = []
  const linhas = textoOuMarkdown.split(/\r?\n/)

  let idCounter = 1

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i].trim()
    if (!linha) continue

    // Ignora linhas puras de cabeçalho ou rodapé típicas do Sicredi
    const linhaUpper = linha.toUpperCase()
    if (
      linhaUpper.includes('PÁGINA') ||
      linhaUpper.includes('BANCO COOPERATIVO SICREDI') ||
      linhaUpper.includes('SALDO ANTERIOR') ||
      linhaUpper.includes('TOTAL DOS CRÉDITOS') ||
      linhaUpper.includes('TOTAL DAS ENTRADAS') ||
      linhaUpper.includes('TOTAL GERAL') ||
      linhaUpper.startsWith('|---') ||
      linhaUpper.startsWith('| DATA |') ||
      linhaUpper.startsWith('DATA |')
    ) {
      continue
    }

    // Caso 1: Linha de tabela Markdown (separada por '|')
    if (linha.includes('|')) {
      const colunas = linha
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 0)

      if (colunas.length >= 3) {
        // Procura coluna com data DD/MM/YYYY
        let colDataIndex = -1
        let dataIso: string | null = null
        let dataBrOriginal = ''

        for (let colIdx = 0; colIdx < colunas.length; colIdx++) {
          const matchData = colunas[colIdx].match(/\b(\d{2}\/\d{2}\/\d{2,4})\b/)
          if (matchData) {
            const iso = parseDataBrParaIso(matchData[1])
            if (iso) {
              dataIso = iso
              dataBrOriginal = matchData[1]
              colDataIndex = colIdx
              break
            }
          }
        }

        if (dataIso && colDataIndex !== -1) {
          // Procura coluna de valor (ex: "378,00" ou "378,00 C" ou "+378,00")
          let valorEncontrado: number | null = null
          let colValorIndex = -1
          let isDebito = false

          for (let colIdx = colunas.length - 1; colIdx >= 0; colIdx--) {
            if (colIdx === colDataIndex) continue
            const col = colunas[colIdx]

            // Se tiver indicador de débito explícito ("D" ou "-"), marca
            if (/\b\d+[,.]\d{2}\s*D\b/i.test(col) || col.startsWith('-')) {
              isDebito = true
              break
            }

            // Expressão para capturar valor monetário
            const matchVal = col.match(/(?:R\$\s*)?([+-]?\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})/i)
            if (matchVal) {
              const val = parseValorExtrato(matchVal[1])
              if (val !== null && val > 0) {
                // Checa se a coluna indica crédito (ou sem indicador D)
                if (col.includes('-') || /\bD\b/i.test(col)) {
                  isDebito = true
                  break
                }
                valorEncontrado = val
                colValorIndex = colIdx
                break
              }
            }
          }

          if (valorEncontrado !== null && !isDebito) {
            // As demais colunas compõem descrição e número de documento
            const colunasRestantes = colunas.filter(
              (_, idx) => idx !== colDataIndex && idx !== colValorIndex,
            )

            let docEncontrado = ''
            const descricoes: string[] = []

            for (const col of colunasRestantes) {
              // Se a coluna é puramente numérica ou tem formato típico de boleto / seu número / título
              if (/^\d{3,15}$/.test(col) && !docEncontrado) {
                docEncontrado = col
              } else {
                // Procura menção a DOC, SEU NUMERO, BOLETO, TITULO
                const matchDoc = col.match(
                  /(?:DOC|DOCUMENTO|TITULO|TÍTULO|SEU\s*NUM|BOLETO)[:\s]*([A-Z0-9_\-./]+)/i,
                )
                if (matchDoc && !docEncontrado) {
                  docEncontrado = matchDoc[1]
                }
                descricoes.push(col)
              }
            }

            const descricaoFinal = descricoes.join(' ').replace(/\s+/g, ' ').trim()
            // Se ainda não encontrou doc, tenta extrair da descrição
            if (!docEncontrado) {
              const matchDoc = descricaoFinal.match(
                /(?:DOC|DOCUMENTO|TITULO|TÍTULO|SEU\s*NUM|BOLETO)[:\s]*([A-Z0-9_\-./]+)/i,
              )
              if (matchDoc) {
                docEncontrado = matchDoc[1]
              }
            }

            const seqs = extrairSequenciasNumericas(`${docEncontrado} ${descricaoFinal} ${linha}`)

            lancamentos.push({
              id: `sicredi_${idCounter++}`,
              linhaOriginal: linha,
              data: dataIso,
              dataOriginal: dataBrOriginal,
              descricao: descricaoFinal || 'Crédito Sicredi',
              numeroDocumento: docEncontrado,
              valor: valorEncontrado,
              sequenciasNumericas: seqs,
            })
            continue
          }
        }
      }
    }

    // Caso 2: Linhas de texto corridas (ex: "15/09/2026 LIQ. TITULO COBRANCA 102007 378,00 C")
    const matchLinha = linha.match(
      /\b(\d{2}\/\d{2}\/\d{2,4})\b\s+(.+?)\s+(?:R\$\s*)?(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})\s*(C|\+|CRÉDITO|CREDITO)?(?:\s|$)/i,
    )

    if (matchLinha) {
      const dataBr = matchLinha[1]
      const meio = matchLinha[2].trim()
      const valStr = matchLinha[3]
      const flagCredito = matchLinha[4]

      // Ignora se for débito explícito (D ou -)
      if (linhaUpper.includes(`${valStr} D`) || linha.includes(`-${valStr}`)) {
        continue
      }

      const dataIso = parseDataBrParaIso(dataBr)
      const valor = parseValorExtrato(valStr)

      if (dataIso && valor && valor > 0) {
        // Ignora linhas que são saldos
        if (meio.toUpperCase().includes('SALDO')) {
          continue
        }

        // Tenta achar número de documento no meio
        let doc = ''
        const matchDoc = meio.match(
          /(?:DOC|DOCUMENTO|TITULO|TÍTULO|SEU\s*NUM|BOLETO)[:\s]*([A-Z0-9_\-./]+)/i,
        )
        if (matchDoc) {
          doc = matchDoc[1]
        } else {
          // Procura token numérico isolado de 4 a 12 dígitos
          const tokens = meio.split(/\s+/)
          for (const t of tokens) {
            if (/^\d{4,12}$/.test(t) && !doc) {
              doc = t
            }
          }
        }

        const seqs = extrairSequenciasNumericas(`${doc} ${meio} ${linha}`)

        lancamentos.push({
          id: `sicredi_${idCounter++}`,
          linhaOriginal: linha,
          data: dataIso,
          dataOriginal: dataBr,
          descricao: meio,
          numeroDocumento: doc,
          valor: valor,
          sequenciasNumericas: seqs,
        })
      }
    }
  }

  return lancamentos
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
  const diferencaValor = Math.abs(lancamento.valor - valorConta)
  const dataVenc = conta.data_vencimento ? conta.data_vencimento.slice(0, 10) : ''
  const diferencaDias = dataVenc ? diferencaDiasDatas(lancamento.data, dataVenc) : 999

  const motivos: string[] = []
  let score = 0
  let tipo: TipoCasamento = 'nenhum'

  // 1. Extração do trecho numérico principal da conta e do extrato
  const trechoExtrato = extrairTrechoNumericoPrincipal(lancamento.numeroDocumento)
  const trechoConta = extrairTrechoNumericoPrincipal(
    conta.numero_documento || conta.identificador_titulo,
  )

  // 1.1 CASAMENTO EXATO DO TRECHO NUMÉRICO PRINCIPAL
  const matchExatoDocumento = Boolean(trechoExtrato && trechoConta && trechoExtrato === trechoConta)

  // Também verifica se o número do documento da conta contém exatamente o trecho do extrato
  const numContaRaw = (conta.numero_documento || conta.identificador_titulo || '').trim()
  const contemExato = Boolean(
    trechoExtrato && trechoExtrato.length >= 4 && numContaRaw.includes(trechoExtrato),
  )

  if (matchExatoDocumento || contemExato) {
    tipo = 'exato'
    score += 70
    motivos.push(
      `Trecho numérico do boleto idêntico ("${trechoExtrato}" ↔ "${numContaRaw || trechoConta}")`,
    )

    if (diferencaValor <= tolerancia) {
      score += 25
      motivos.push(`Valor idêntico (R$ ${valorConta.toFixed(2)})`)
    } else if (diferencaValor <= 3.5) {
      // Aceita tarifa bancária Sicredi (R$ 2 a 3,50)
      score += 15
      motivos.push(
        `Valor próximo com possível desconto de tarifa bancária (dif: R$ ${diferencaValor.toFixed(2)})`,
      )
    }

    if (diferencaDias <= janelaDias) {
      score += 5
      motivos.push(`Vencimento próximo da data de crédito (${diferencaDias} dias de diferença)`)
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
      sequenciasCoincidentes: trechoExtrato ? [trechoExtrato] : [],
    }
  }

  // 2. CONCILIAÇÃO POR SEMELHANÇA (Boletos antigos ou nomenclatura divergente)
  tipo = 'semelhanca'

  // 2.1 Sobreposição de sequências numéricas parciais (tokens numéricos de 3+ dígitos)
  const seqsConta = extrairSequenciasNumericas(
    `${conta.numero_documento || ''} ${conta.identificador_titulo || ''} ${conta.descricao || ''}`,
  )

  const sequenciasCoincidentes: string[] = []
  for (const s of lancamento.sequenciasNumericas) {
    if (seqsConta.includes(s)) {
      sequenciasCoincidentes.push(s)
    }
  }

  if (sequenciasCoincidentes.length > 0) {
    score += 40 + sequenciasCoincidentes.length * 5
    motivos.push(`Sequências numéricas em comum: ${sequenciasCoincidentes.join(', ')}`)
  }

  // 2.2 Similaridade de caracteres com nome do cliente / curso / descrição
  const nomeCliente = conta.expand?.cliente?.nome || ''
  const cursoConta = conta.curso || conta.origem || ''
  const textoContaGeral = `${nomeCliente} ${cursoConta} ${conta.descricao}`

  const simCliente = nomeCliente ? calcularSimilaridadeDice(lancamento.descricao, nomeCliente) : 0
  const simGeral = calcularSimilaridadeDice(lancamento.descricao, textoContaGeral)
  const maxSimilaridade = Math.max(simCliente, simGeral)

  if (maxSimilaridade >= 0.6) {
    score += 30
    motivos.push(
      `Similaridade de texto alta (${Math.round(maxSimilaridade * 100)}%) com "${nomeCliente || conta.descricao}"`,
    )
  } else if (maxSimilaridade >= 0.35) {
    score += 15
    motivos.push(`Similaridade de texto parcial (${Math.round(maxSimilaridade * 100)}%)`)
  }

  // 2.3 Igualdade de valor com tolerância
  if (diferencaValor <= tolerancia) {
    score += 25
    motivos.push(`Valor idêntico (R$ ${valorConta.toFixed(2)})`)
  } else if (diferencaValor <= 3.5) {
    score += 15
    motivos.push(
      `Diferença pequena de valor compatível com tarifa (R$ ${diferencaValor.toFixed(2)})`,
    )
  } else if (diferencaValor <= 10.0) {
    score += 5
    motivos.push(`Diferença de valor moderada (R$ ${diferencaValor.toFixed(2)})`)
  }

  // 2.4 Vencimento próximo da data do crédito
  if (diferencaDias <= 3) {
    score += 15
    motivos.push(`Vencimento quase simultâneo ao crédito (${diferencaDias} dia(s))`)
  } else if (diferencaDias <= janelaDias) {
    score += 8
    motivos.push(`Vencimento dentro da janela de ${janelaDias} dias (${diferencaDias} dias)`)
  }

  // Determinação do nível:
  // - Forte: score >= 65 OU (valor idêntico + sobreposição numérica) OU (valor idêntico + similaridade alta)
  // - Duvidoso: score entre 30 e 64
  // - Nenhum: score < 30
  let nivel: NivelCasamento = 'nenhum'

  if (
    score >= 65 ||
    (diferencaValor <= tolerancia && sequenciasCoincidentes.length > 0) ||
    (diferencaValor <= tolerancia && maxSimilaridade >= 0.6)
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
export function conciliarExtratoComContas(
  lancamentos: LancamentoSicredi[],
  contasEmAberto: ContaReceber[],
  opcoes?: OpcoesConciliacao,
): ItemConciliacaoSicredi[] {
  const itensResultado: ItemConciliacaoSicredi[] = []
  const contasJaAtribuidas = new Set<string>()

  // 1ª PASSAGEM: Casamentos Fortes Exatos
  const resultadosPreliminares: Array<{
    lancamento: LancamentoSicredi
    candidatos: Array<{ conta: ContaReceber; matchInfo: MatchDetalhes }>
  }> = []

  for (const lanc of lancamentos) {
    const candidatos: Array<{ conta: ContaReceber; matchInfo: MatchDetalhes }> = []

    for (const conta of contasEmAberto) {
      const match = avaliarMatch(lanc, conta, opcoes)
      if (match.score >= 30) {
        candidatos.push({ conta, matchInfo: match })
      }
    }

    // Ordena candidatos por maior score
    candidatos.sort((a, b) => b.matchInfo.score - a.matchInfo.score)
    resultadosPreliminares.push({ lancamento: lanc, candidatos })
  }

  // Ordena lançamentos para atribuir primeiro os que têm casamento mais forte
  const indicesOrdenados = resultadosPreliminares
    .map((item, idx) => ({
      idx,
      topScore: item.candidatos[0]?.matchInfo.score || 0,
      tipo: item.candidatos[0]?.matchInfo.tipo || 'nenhum',
    }))
    .sort((a, b) => b.topScore - a.topScore)

  const itensMapeados = new Map<number, ItemConciliacaoSicredi>()

  for (const { idx } of indicesOrdenados) {
    const { lancamento, candidatos } = resultadosPreliminares[idx]

    // Pega o melhor candidato que ainda não foi atribuído a outro lançamento
    const melhorDisponivel = candidatos.find((c) => !contasJaAtribuidas.has(c.conta.id))

    if (melhorDisponivel) {
      contasJaAtribuidas.add(melhorDisponivel.conta.id)

      const outrosCandidatos = candidatos.filter((c) => c.conta.id !== melhorDisponivel.conta.id)

      itensMapeados.set(idx, {
        lancamento,
        contaSugerida: melhorDisponivel.conta,
        matchInfo: melhorDisponivel.matchInfo,
        statusConferencia: melhorDisponivel.matchInfo.nivel === 'forte' ? 'aceito' : 'pendente',
        candidatosAlternativos: outrosCandidatos,
      })
    } else {
      // Sem correspondência disponível
      itensMapeados.set(idx, {
        lancamento,
        contaSugerida: null,
        matchInfo: null,
        statusConferencia: 'pendente',
        candidatosAlternativos: candidatos,
      })
    }
  }

  // Mantém a ordem original dos lançamentos do extrato
  for (let i = 0; i < lancamentos.length; i++) {
    const item = itensMapeados.get(i)
    if (item) {
      itensResultado.push(item)
    }
  }

  return itensResultado
}

/**
 * Serviço frontend para chamada ao endpoint de extração do PDF do Sicredi
 */
export const extratoSicrediService = {
  async extrairTextoPdf(
    file: File,
  ): Promise<{ success: boolean; markdown: string; fileName: string; truncated: boolean }> {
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
