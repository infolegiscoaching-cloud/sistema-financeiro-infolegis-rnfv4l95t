import { DefinicaoParcelaInput } from '@/services/acordos'

export interface ItemTituloOriginal {
  id: string
  valor?: number
  descricao?: string
  data_vencimento?: string
  identificador_titulo?: string
  origem?: string
  setor?: string
  cliente?: string
}

export type PeriodicidadeParcelamento = 'mensal' | 'quinzenal' | 'semanal'

export type ModoAjuste = 'reais' | 'percentual'

export interface ParametrosCalculoRefaturamento {
  titulos: ItemTituloOriginal[]
  idsSelecionados: string[]
  valorJurosInput?: string
  modoJuros?: ModoAjuste
  valorDescontoInput?: string
  modoDesconto?: ModoAjuste
  valorEntrada?: number | ''
  numParcelas: number
  dataPrimeiroVencimento?: string // YYYY-MM-DD
  periodicidade?: PeriodicidadeParcelamento
}

export interface ResultadoCalculoRefaturamento {
  totalSelecionado: number
  jurosCalculado: number
  descontoCalculado: number
  valorComAjuste: number
  totalAParcelar: number
  parcelas: DefinicaoParcelaInput[]
}

/**
 * Converte string brasileira ou padrão numérico para float válido >= 0
 */
export function parseValorAjuste(input?: string): number {
  if (!input) return 0
  const limpo = String(input).replace(',', '.').trim()
  const num = parseFloat(limpo)
  if (isNaN(num) || num <= 0) return 0
  return num
}

/**
 * Calcula a data de vencimento da parcela i com base na periodicidade.
 * Mantém coerência de datas sem drift de fuso horário.
 */
export function calcularDataVencimentoParcela(
  dataBaseIso: string,
  indiceParcela: number,
  periodicidade: PeriodicidadeParcelamento = 'mensal',
): string {
  const [ano, mes, dia] = dataBaseIso.split('-').map(Number)

  let dataVenc: Date
  if (periodicidade === 'semanal') {
    const dBase = new Date(ano, mes - 1, dia)
    dataVenc = new Date(dBase.getTime() + indiceParcela * 7 * 24 * 60 * 60 * 1000)
  } else if (periodicidade === 'quinzenal') {
    const dBase = new Date(ano, mes - 1, dia)
    dataVenc = new Date(dBase.getTime() + indiceParcela * 15 * 24 * 60 * 60 * 1000)
  } else {
    // Mensal
    dataVenc = new Date(ano, mes - 1 + indiceParcela, dia)
  }

  const anoFinal = dataVenc.getFullYear()
  const mesFinal = String(dataVenc.getMonth() + 1).padStart(2, '0')
  const diaFinal = String(dataVenc.getDate()).padStart(2, '0')

  return `${anoFinal}-${mesFinal}-${diaFinal}`
}

/**
 * Lógica pura de cálculo de refaturamento e renegociação:
 * 1. Soma dos títulos selecionados
 * 2. Cálculo dos juros em R$ ou %
 * 3. Cálculo do desconto em R$ ou %
 * 4. Valor com ajuste = max(0, total + juros - desconto)
 * 5. Total a parcelar = max(0, valorComAjuste - entrada)
 * 6. Divisão em N parcelas com centavos absorvidos integralmente pela 1ª parcela
 */
export function calcularRefaturamento(
  params: ParametrosCalculoRefaturamento,
): ResultadoCalculoRefaturamento {
  const {
    titulos,
    idsSelecionados,
    valorJurosInput = '',
    modoJuros = 'reais',
    valorDescontoInput = '',
    modoDesconto = 'reais',
    valorEntrada = 0,
    numParcelas,
    dataPrimeiroVencimento,
    periodicidade = 'mensal',
  } = params

  // 1. Soma dos títulos selecionados
  const totalSelecionado = titulos
    .filter((t) => idsSelecionados.includes(t.id))
    .reduce((sum, t) => sum + Number(t.valor || 0), 0)

  // 2. Juros calculado
  const numJuros = parseValorAjuste(valorJurosInput)
  let jurosCalculado = 0
  if (numJuros > 0) {
    jurosCalculado = modoJuros === 'reais' ? numJuros : (totalSelecionado * numJuros) / 100
  }
  // Arredonda juros a 2 casas
  jurosCalculado = Math.round(jurosCalculado * 100) / 100

  // 3. Desconto calculado
  const numDesc = parseValorAjuste(valorDescontoInput)
  let descontoCalculado = 0
  if (numDesc > 0) {
    descontoCalculado = modoDesconto === 'reais' ? numDesc : (totalSelecionado * numDesc) / 100
  }
  // Arredonda desconto a 2 casas
  descontoCalculado = Math.round(descontoCalculado * 100) / 100

  // 4. Valor com Ajuste = max(0, totalSelecionado + jurosCalculado - descontoCalculado)
  const valorComAjuste = Number(
    Math.max(0, totalSelecionado + jurosCalculado - descontoCalculado).toFixed(2),
  )

  // 5. Total a parcelar (deduzindo a entrada)
  const vEntrada = typeof valorEntrada === 'number' ? Math.max(0, valorEntrada) : 0
  const totalAParcelar = Number(Math.max(0, valorComAjuste - vEntrada).toFixed(2))

  // 6. Projeção de Parcelas
  const parcelas: DefinicaoParcelaInput[] = []
  const n = Math.max(0, Math.floor(numParcelas))

  if (n > 0 && totalAParcelar > 0 && dataPrimeiroVencimento) {
    const valorBase = Math.floor((totalAParcelar / n) * 100) / 100
    const diferencaCentavos = Math.round((totalAParcelar - valorBase * n) * 100) / 100

    for (let i = 0; i < n; i++) {
      // 1ª parcela absorve qualquer resto de centavo
      const vParc = i === 0 ? Number((valorBase + diferencaCentavos).toFixed(2)) : valorBase
      const dataIsoStr = calcularDataVencimentoParcela(dataPrimeiroVencimento, i, periodicidade)

      parcelas.push({
        numero: i + 1,
        valor: vParc,
        data_vencimento: dataIsoStr,
      })
    }
  }

  return {
    totalSelecionado: Number(totalSelecionado.toFixed(2)),
    jurosCalculado,
    descontoCalculado,
    valorComAjuste,
    totalAParcelar,
    parcelas,
  }
}
