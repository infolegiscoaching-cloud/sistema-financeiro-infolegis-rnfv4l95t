// Geração de parcelas e ocorrências para lançamentos parcelados/recorrentes
// de Contas a Pagar. Cada item gerado vira um registro independente em
// contas_pagar, todos compartilhando o mesmo parcelamento_id (grupo).

export type PeriodicidadeRecorrencia =
  | 'mensal'
  | 'semanal'
  | 'quinzenal'
  | 'trimestral'
  | 'semestral'
  | 'anual'

export interface OpcaoRecorrencia {
  valor: PeriodicidadeRecorrencia
  rotulo: string
}

export const TIPOS_RECORRENCIA: OpcaoRecorrencia[] = [
  { valor: 'mensal', rotulo: 'Mensal' },
  { valor: 'semanal', rotulo: 'Semanal' },
  { valor: 'quinzenal', rotulo: 'Quinzenal' },
  { valor: 'trimestral', rotulo: 'Trimestral' },
  { valor: 'semestral', rotulo: 'Semestral' },
  { valor: 'anual', rotulo: 'Anual' },
]

export const ROTULO_RECORRENCIA = new Map(TIPOS_RECORRENCIA.map((t) => [t.valor, t.rotulo]))

/** Gera um id de grupo curto e legível (ex.: pag-1h2k9f). */
export function novoIdGrupo(): string {
  const rand = Math.random().toString(36).slice(2, 8)
  return `pag-${Date.now().toString(36)}${rand}`
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

function paraData(data: string): Date {
  const [a, m, d] = data.slice(0, 10).split('-').map(Number)
  return new Date(a, (m || 1) - 1, d || 1)
}

function paraIso(data: Date): string {
  return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())}`
}

/** Soma N meses preservando o dia (clamp no último dia do mês, ex. 31/01 → 28/02). */
function somarMeses(data: Date, meses: number): Date {
  const dia = data.getDate()
  const alvo = new Date(data.getFullYear(), data.getMonth() + meses, 1)
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  return new Date(alvo.getFullYear(), alvo.getMonth(), Math.min(dia, ultimoDia))
}

/**
 * Datas de vencimento de cada parcela/ocorrência, a partir do primeiro
 * vencimento, seguindo a periodicidade escolhida.
 */
export function calcularVencimentos(
  primeiroVencimento: string,
  quantidade: number,
  periodicidade: PeriodicidadeRecorrencia,
): string[] {
  if (!primeiroVencimento || !Number.isFinite(quantidade) || quantidade < 1 || quantidade > 360) {
    return []
  }
  const base = paraData(primeiroVencimento)
  if (Number.isNaN(base.getTime())) return []

  const passoMeses =
    periodicidade === 'mensal'
      ? 1
      : periodicidade === 'trimestral'
        ? 3
        : periodicidade === 'semestral'
          ? 6
          : periodicidade === 'anual'
            ? 12
            : 0

  const datas: string[] = []
  let atual = base
  for (let i = 0; i < quantidade; i++) {
    datas.push(paraIso(atual))
    if (periodicidade === 'semanal') {
      atual = new Date(atual.getFullYear(), atual.getMonth(), atual.getDate() + 7)
    } else if (periodicidade === 'quinzenal') {
      atual = new Date(atual.getFullYear(), atual.getMonth(), atual.getDate() + 14)
    } else {
      atual = somarMeses(base, (i + 1) * passoMeses)
    }
  }
  return datas
}

/**
 * Divide o valor total em N parcelas iguais de centavos exatos, ajustando a
 * diferença de arredondamento na ÚLTIMA parcela para o total fechar exato.
 */
export function distribuirValorTotal(valorTotal: number, quantidade: number): number[] {
  if (!Number.isFinite(valorTotal) || valorTotal <= 0) return []
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > 360) return []

  const totalCentavos = Math.round(valorTotal * 100)
  const base = Math.floor(totalCentavos / quantidade)
  const sobra = totalCentavos - base * quantidade

  return Array.from(
    { length: quantidade },
    (_, i) => (base + (i === quantidade - 1 ? sobra : 0)) / 100,
  )
}

/**
 * Números de documento sequenciais a partir do primeiro número informado
 * (ex.: 001 → 001, 002, 003). Sem primeiro número, devolve strings vazias.
 */
export function gerarNumerosDocumento(primeiroNumero: string, quantidade: number): string[] {
  const bruto = (primeiroNumero || '').trim()
  if (!bruto) {
    return Array.from({ length: quantidade }, () => '')
  }

  const match = bruto.match(/^(.*?)(\d+)(\s*)$/)
  if (!match) {
    // Sem sufixo numérico: repete o mesmo texto em todas as parcelas
    return Array.from({ length: quantidade }, () => bruto)
  }

  const prefixo = match[1]
  const largura = match[2].length
  const inicial = parseInt(match[2], 10)
  return Array.from({ length: quantidade }, (_, i) =>
    String(inicial + i).padStart(largura, '0'),
  ).map((n) => `${prefixo}${n}`)
}

export interface ParcelaGerada {
  valor: number
  data_vencimento: string
  numero_documento: string
  parcelamento_id: string
  parcela_numero: number
  parcela_total: number
  valor_total_parcelamento: number
  recorrencia_periodicidade: PeriodicidadeRecorrencia | null
}

interface OpcoesBase {
  quantidade: number
  primeiroVencimento: string
  primeiroNumeroDocumento?: string
  grupoId?: string
}

const LIMITE_LANCAMENTOS = 360

/** Gera as parcelas de um lançamento PARCELADO (valor total dividido). */
export function gerarParcelas(
  opcoes: OpcoesBase & { valorTotal: number; tipoRecorrencia?: PeriodicidadeRecorrencia },
): ParcelaGerada[] {
  const periodicidade = opcoes.tipoRecorrencia || 'mensal'
  const valores = distribuirValorTotal(opcoes.valorTotal, opcoes.quantidade)
  const datas = calcularVencimentos(opcoes.primeiroVencimento, opcoes.quantidade, periodicidade)
  const numeros = gerarNumerosDocumento(
    opcoes.primeiroNumeroDocumento || '',
    Math.max(opcoes.quantidade, 0),
  )

  if (valores.length === 0 || datas.length !== opcoes.quantidade) return []

  const grupoId = opcoes.grupoId || novoIdGrupo()
  return datas.map((dataVencimento, i) => ({
    valor: valores[i],
    data_vencimento: dataVencimento,
    numero_documento: numeros[i] || '',
    parcelamento_id: grupoId,
    parcela_numero: i + 1,
    parcela_total: opcoes.quantidade,
    valor_total_parcelamento: Math.round(opcoes.valorTotal * 100) / 100,
    recorrencia_periodicidade: null,
  }))
}

/** Gera as ocorrências de um lançamento RECORRENTE (valor por ocorrência). */
export function gerarOcorrenciasRecorrentes(
  opcoes: OpcoesBase & {
    valorOcorrencia: number
    periodicidade: PeriodicidadeRecorrencia
  },
): ParcelaGerada[] {
  const { valorOcorrencia, quantidade, primeiroVencimento, periodicidade } = opcoes
  if (!Number.isFinite(valorOcorrencia) || valorOcorrencia <= 0) return []
  if (!Number.isInteger(quantidade) || quantidade < 1 || quantidade > LIMITE_LANCAMENTOS) return []

  const datas = calcularVencimentos(primeiroVencimento, quantidade, periodicidade)
  if (datas.length !== quantidade) return []

  const numeros = gerarNumerosDocumento(opcoes.primeiroNumeroDocumento || '', quantidade)
  const grupoId = opcoes.grupoId || novoIdGrupo()
  const valorArredondado = Math.round(valorOcorrencia * 100) / 100

  return datas.map((dataVencimento, i) => ({
    valor: valorArredondado,
    data_vencimento: dataVencimento,
    numero_documento: numeros[i] || '',
    parcelamento_id: grupoId,
    parcela_numero: i + 1,
    parcela_total: quantidade,
    valor_total_parcelamento: Math.round(valorArredondado * quantidade * 100) / 100,
    recorrencia_periodicidade: periodicidade,
  }))
}
