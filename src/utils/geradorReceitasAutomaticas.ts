/**
 * Helper para geração e cálculo de parcelamento e recorrência de receitas.
 * Atende às regras financeiras do Sistema Infolegis:
 * - Divisão do valor total em N parcelas (última parcela absorve resíduo de centavos)
 * - Vencimentos mensais preservando o dia do mês e ajustando fins de mês (ex: dia 31 em fevereiro vira 28/29)
 * - Recorrências em frequência: mensal, semanal, quinzenal ou a cada X dias
 * - Nomenclatura das parcelas: "Descrição — Parcela X/N"
 * - Nomenclatura das recorrências: "Descrição (1/N)" ou similar identificador
 */

export type ModalidadeReceita = 'unica' | 'parcelada' | 'recorrente'

export type FrequenciaRecorrencia = 'mensal' | 'semanal' | 'quinzenal' | 'dias'

export interface ItemReceitaGerada {
  numero: number
  total: number
  descricao: string
  valor: number
  dataVencimento: string // YYYY-MM-DD
  numeroDocumento?: string
}

/**
 * Adiciona meses a uma data YYYY-MM-DD mantendo o dia base original
 * e ajustando para o último dia válido do mês de destino quando necessário.
 * Exemplo: 2025-01-31 + 1 mês => 2025-02-28 (ou 29 em ano bissexto)
 */
export function adicionarMesesAjustandoFimDoMes(
  dataIso: string,
  mesesParaAdicionar: number,
): string {
  const [anoStr, mesStr, diaStr] = dataIso.split('-')
  const ano = parseInt(anoStr, 10)
  const mes = parseInt(mesStr, 10) // 1 a 12
  const dia = parseInt(diaStr, 10)

  // Calcula o novo ano e mês
  const mesTotal = mes - 1 + mesesParaAdicionar
  const novoAno = ano + Math.floor(mesTotal / 12)
  const novoMes0 = ((mesTotal % 12) + 12) % 12 // 0 a 11
  const novoMes = novoMes0 + 1 // 1 a 12

  // Último dia do novo mês (passando 0 no dia do próximo mês)
  const ultimoDiaDoMes = new Date(novoAno, novoMes, 0).getDate()
  const diaAjustado = Math.min(dia, ultimoDiaDoMes)

  const anoFormatado = String(novoAno).padStart(4, '0')
  const mesFormatado = String(novoMes).padStart(2, '0')
  const diaFormatado = String(diaAjustado).padStart(2, '0')

  return `${anoFormatado}-${mesFormatado}-${diaFormatado}`
}

/**
 * Adiciona dias corridos a uma data YYYY-MM-DD
 */
export function adicionarDiasCorridos(dataIso: string, diasParaAdicionar: number): string {
  const [anoStr, mesStr, diaStr] = dataIso.split('-')
  const data = new Date(parseInt(anoStr, 10), parseInt(mesStr, 10) - 1, parseInt(diaStr, 10))
  data.setDate(data.getDate() + diasParaAdicionar)

  const ano = data.getFullYear()
  const mes = String(data.getMonth() + 1).padStart(2, '0')
  const dia = String(data.getDate()).padStart(2, '0')

  return `${ano}-${mes}-${dia}`
}

/**
 * Gera as parcelas dividindo o valor total entre N parcelas.
 * A última parcela absorve os centavos residuais.
 * Vencimentos são calculados mensalmente com ajuste de fim de mês.
 */
export function gerarNumeroBoletoParcela(
  numeroBase: string,
  indiceParcela: number, // 0-based
): string {
  if (!numeroBase || !numeroBase.trim()) {
    return ''
  }
  const base = numeroBase.trim()
  if (indiceParcela === 0) {
    return base
  }

  // Verifica se a base possui sequência de dígitos compatível
  const match = base.match(/^(.*?)(\d+)([^\d]*)$/)
  if (match) {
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

  // Caso contrário, sufixo sequencial -01, -02...
  const sufixoSequencial = String(indiceParcela + 1).padStart(2, '0')
  return `${base}-${sufixoSequencial}`
}

export function gerarParcelasReceita(params: {
  descricaoBase: string
  valorTotal: number
  numeroParcelas: number
  dataPrimeiraParcela: string // YYYY-MM-DD
  numeroBoletoBase?: string
}): ItemReceitaGerada[] {
  const { descricaoBase, valorTotal, numeroParcelas, dataPrimeiraParcela, numeroBoletoBase } =
    params
  const desc = (descricaoBase || '').trim() || 'Receita'

  if (numeroParcelas <= 0 || valorTotal <= 0 || !dataPrimeiraParcela) {
    return []
  }

  const n = Math.floor(numeroParcelas)
  // Valor arredondado para baixo nas primeiras N-1 parcelas
  const centavosTotais = Math.round(valorTotal * 100)
  const centavosPorParcelaPadrao = Math.floor(centavosTotais / n)
  const centavosUltima = centavosTotais - centavosPorParcelaPadrao * (n - 1)

  const valorPadrao = centavosPorParcelaPadrao / 100
  const valorUltima = centavosUltima / 100

  const itens: ItemReceitaGerada[] = []

  for (let i = 1; i <= n; i++) {
    const isUltima = i === n
    const valorParcela = isUltima ? valorUltima : valorPadrao
    const vencimento = adicionarMesesAjustandoFimDoMes(dataPrimeiraParcela, i - 1)

    const numeroDocParcela = numeroBoletoBase
      ? gerarNumeroBoletoParcela(numeroBoletoBase, i - 1)
      : undefined

    itens.push({
      numero: i,
      total: n,
      descricao: `${desc} — Parcela ${i}/${n}`,
      valor: Number(valorParcela.toFixed(2)),
      dataVencimento: vencimento,
      numeroDocumento: numeroDocParcela || undefined,
    })
  }

  return itens
}

/**
 * Gera as receitas recorrentes conforme a frequência e número de repetições.
 * Cada repetição tem o valor informado (por ocorrência).
 */
export function gerarRecorrenciasReceita(params: {
  descricaoBase: string
  valorPorPeriodo: number
  frequencia: FrequenciaRecorrencia
  intervaloPersonalizadoDias?: number
  dataInicio: string // YYYY-MM-DD
  quantidadeRepeticoes: number
}): ItemReceitaGerada[] {
  const {
    descricaoBase,
    valorPorPeriodo,
    frequencia,
    intervaloPersonalizadoDias = 30,
    dataInicio,
    quantidadeRepeticoes,
  } = params

  const desc = (descricaoBase || '').trim() || 'Receita'

  if (quantidadeRepeticoes <= 0 || valorPorPeriodo <= 0 || !dataInicio) {
    return []
  }

  const n = Math.floor(quantidadeRepeticoes)
  const itens: ItemReceitaGerada[] = []

  for (let i = 1; i <= n; i++) {
    let vencimento: string

    if (i === 1) {
      vencimento = dataInicio
    } else {
      const indice = i - 1
      switch (frequencia) {
        case 'mensal':
          vencimento = adicionarMesesAjustandoFimDoMes(dataInicio, indice)
          break
        case 'quinzenal':
          vencimento = adicionarDiasCorridos(dataInicio, indice * 15)
          break
        case 'semanal':
          vencimento = adicionarDiasCorridos(dataInicio, indice * 7)
          break
        case 'dias': {
          const dias = Math.max(1, Math.floor(intervaloPersonalizadoDias))
          vencimento = adicionarDiasCorridos(dataInicio, indice * dias)
          break
        }
        default:
          vencimento = adicionarMesesAjustandoFimDoMes(dataInicio, indice)
      }
    }

    itens.push({
      numero: i,
      total: n,
      descricao: n > 1 ? `${desc} (${i}/${n})` : desc,
      valor: Number(valorPorPeriodo.toFixed(2)),
      dataVencimento: vencimento,
    })
  }

  return itens
}
