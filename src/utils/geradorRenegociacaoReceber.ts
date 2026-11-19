/**
 * Gerador de parcelas de renegociação de contas a receber.
 * Divide o valor atualizado do acordo em N parcelas mês a mês,
 * ajustando a diferença de centavos na ÚLTIMA parcela para que a
 * soma bata exatamente com o valor negociado.
 */

export interface ParcelaRenegociacao {
  numero: number
  total: number
  valor: number
  dataVencimento: string // YYYY-MM-DD
  numeroDocumento: string | null
}

/** Adiciona `meses` meses a uma data YYYY-MM-DD com ancoragem no fim do mês (29/01 + 1 mês → 28/02). */
export function adicionarMesesRenegociacao(dataIso: string, meses: number): string {
  const apenasData = (dataIso || '').slice(0, 10)
  const [ano, mes, dia] = apenasData.split('-').map(Number)
  if (!ano || !mes || !dia) return apenasData

  const base = new Date(Date.UTC(ano, mes - 1, dia))
  const diaOriginal = base.getUTCDate()
  base.setUTCMonth(base.getUTCMonth() + meses)
  if (base.getUTCDate() !== diaOriginal) {
    // Mês de destino mais curto: ancorar no último dia do mês
    base.setUTCDate(0)
  }
  return base.toISOString().slice(0, 10)
}

interface OpcoesGerarParcelasRenegociacao {
  valorTotal: number
  quantidadeParcelas: number
  primeiroVencimento: string // YYYY-MM-DD
  primeiroNumeroDocumento?: string | null
  prefixoParcela?: string // rótulo opcional, ex.: "REN 2026-001"
}

/**
 * Gera as parcelas do acordo. A soma das parcelas é exatamente `valorTotal`
 * (divisão em centavos, diferença corrigida na última parcela).
 */
export function gerarParcelasRenegociacao({
  valorTotal,
  quantidadeParcelas,
  primeiroVencimento,
  primeiroNumeroDocumento,
  prefixoParcela,
}: OpcoesGerarParcelasRenegociacao): ParcelaRenegociacao[] {
  const total = Math.round(Number(valorTotal) * 100)
  const qtd = Math.floor(Number(quantidadeParcelas))
  if (!isFinite(total) || total <= 0 || !isFinite(qtd) || qtd <= 0 || !primeiroVencimento) {
    return []
  }

  const qtdFinal = Math.min(qtd, 120)
  const valorCentavos = Math.floor(total / qtdFinal)
  const resto = total - valorCentavos * qtdFinal

  const docBase = (primeiroNumeroDocumento || '').trim()
  const rotulo = (prefixoParcela || '').trim()

  const parcelas: ParcelaRenegociacao[] = []
  for (let i = 0; i < qtdFinal; i++) {
    const centavos = valorCentavos + (i === qtdFinal - 1 ? resto : 0)
    let doc: string | null = null
    if (docBase) {
      doc = qtdFinal > 1 ? `${docBase}/${String(i + 1).padStart(2, '0')}` : docBase
      if (rotulo && !docBase.toUpperCase().startsWith(rotulo.toUpperCase())) {
        doc = `${rotulo} ${doc}`
      }
    } else if (rotulo) {
      doc = `${rotulo} ${String(i + 1).padStart(2, '0')}`
    }

    parcelas.push({
      numero: i + 1,
      total: qtdFinal,
      valor: centavos / 100,
      dataVencimento: adicionarMesesRenegociacao(primeiroVencimento, i),
      numeroDocumento: doc,
    })
  }
  return parcelas
}
