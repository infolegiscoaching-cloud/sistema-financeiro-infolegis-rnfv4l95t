import { describe, expect, it } from 'vitest'
import {
  TIPOS_RECORRENCIA,
  calcularVencimentos,
  distribuirValorTotal,
  gerarNumerosDocumento,
  gerarParcelas,
  gerarOcorrenciasRecorrentes,
  type PeriodicidadeRecorrencia,
} from './geradorLancamentosPagar'

const SEM_DOCS = { primeiroNumeroDocumento: '' }

describe('calcularVencimentos', () => {
  it('avança mês a mês a partir do primeiro vencimento', () => {
    const datas = calcularVencimentos('2026-01-31', 3, 'mensal')
    expect(datas).toEqual(['2026-01-31', '2026-02-28', '2026-03-31'])
  })

  it('semanal avança de 7 em 7 dias e quinzenal de 14 em 14', () => {
    expect(calcularVencimentos('2026-01-05', 3, 'semanal')).toEqual([
      '2026-01-05',
      '2026-01-12',
      '2026-01-19',
    ])
    expect(calcularVencimentos('2026-01-05', 2, 'quinzenal')).toEqual(['2026-01-05', '2026-01-19'])
  })

  it('trimestral, semestral e anual avançam o número de meses correspondente', () => {
    expect(calcularVencimentos('2026-01-15', 2, 'trimestral')[1]).toBe('2026-04-15')
    expect(calcularVencimentos('2026-01-15', 2, 'semestral')[1]).toBe('2026-07-15')
    expect(calcularVencimentos('2026-01-15', 2, 'anual')[1]).toBe('2027-01-15')
  })

  it('retorna lista vazia para quantidade inválida', () => {
    expect(calcularVencimentos('2026-01-15', 0, 'mensal')).toEqual([])
    expect(calcularVencimentos('', 3, 'mensal')).toEqual([])
  })

  it('expõe todas as periodicidades oferecidas no formulário', () => {
    expect(TIPOS_RECORRENCIA.map((t) => t.valor)).toEqual([
      'mensal',
      'semanal',
      'quinzenal',
      'trimestral',
      'semestral',
      'anual',
    ])
  })
})

describe('distribuirValorTotal', () => {
  it('divide 300 em 3 parcelas iguais de 100', () => {
    expect(distribuirValorTotal(300, 3)).toEqual([100, 100, 100])
  })

  it('ajusta centavos na última parcela para o total fechar exato', () => {
    const partes = distribuirValorTotal(100, 3)
    expect(partes[0]).toBe(33.33)
    expect(partes[1]).toBe(33.33)
    expect(partes[2]).toBe(33.34)
    expect(partes.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 2)
  })

  it('retorna lista vazia com valores inválidos', () => {
    expect(distribuirValorTotal(0, 3)).toEqual([])
    expect(distribuirValorTotal(100, 0)).toEqual([])
    expect(distribuirValorTotal(100, 400)).toEqual([])
  })
})

describe('gerarNumerosDocumento', () => {
  it('numera em sequência a partir do primeiro número informado', () => {
    expect(gerarNumerosDocumento('001', 3)).toEqual(['001', '002', '003'])
    expect(gerarNumerosDocumento('10', 3)).toEqual(['10', '11', '12'])
  })

  it('preserva o sufixo informado e incrementa a parte numérica final', () => {
    expect(gerarNumerosDocumento('NF-2026-9', 3)).toEqual(['NF-2026-9', 'NF-2026-10', 'NF-2026-11'])
  })

  it('deixa em branco quando o primeiro número não é informado', () => {
    expect(gerarNumerosDocumento('', 3)).toEqual(['', '', ''])
    expect(gerarNumerosDocumento('   ', 2)).toEqual(['', ''])
  })
})

describe('gerarParcelas', () => {
  it('gera uma conta por parcela com posição, total e número sequencial', () => {
    const parcelas = gerarParcelas({
      valorTotal: 300,
      quantidade: 3,
      primeiroVencimento: '2026-01-31',
      primeiroNumeroDocumento: '001',
      tipoRecorrencia: 'mensal',
    })
    expect(parcelas).toHaveLength(3)
    expect(parcelas.map((p) => p.valor)).toEqual([100, 100, 100])
    expect(parcelas.map((p) => p.parcela_numero)).toEqual([1, 2, 3])
    expect(parcelas.every((p) => p.parcela_total === 3)).toBe(true)
    expect(parcelas.map((p) => p.data_vencimento)).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ])
    expect(parcelas.map((p) => p.numero_documento)).toEqual(['001', '002', '003'])
    expect(new Set(parcelas.map((p) => p.parcelamento_id)).size).toBe(1)
  })

  it('fecha o total exato quando o valor não divide igual (100 em 3)', () => {
    const parcelas = gerarParcelas({
      valorTotal: 100,
      quantidade: 3,
      primeiroVencimento: '2026-03-15',
      ...SEM_DOCS,
      tipoRecorrencia: 'mensal',
    })
    expect(parcelas.map((p) => p.valor)).toEqual([33.33, 33.33, 33.34])
    expect(parcelas.reduce((a, p) => a + p.valor, 0)).toBeCloseTo(100, 2)
  })

  it('deixa o número do documento em branco quando não informado', () => {
    const parcelas = gerarParcelas({
      valorTotal: 300,
      quantidade: 2,
      primeiroVencimento: '2026-01-10',
      ...SEM_DOCS,
      tipoRecorrencia: 'mensal',
    })
    expect(parcelas.map((p) => p.numero_documento)).toEqual(['', ''])
  })
})

describe('gerarOcorrenciasRecorrentes', () => {
  it('gera lançamentos independentes com o valor de CADA ocorrência', () => {
    const ocorrencias = gerarOcorrenciasRecorrentes({
      valorOcorrencia: 100,
      quantidade: 3,
      primeiroVencimento: '2026-01-10',
      primeiroNumeroDocumento: '',
      periodicidade: 'mensal' as PeriodicidadeRecorrencia,
    })
    expect(ocorrencias).toHaveLength(3)
    expect(ocorrencias.map((o) => o.valor)).toEqual([100, 100, 100])
    expect(ocorrencias.map((o) => o.data_vencimento)).toEqual([
      '2026-01-10',
      '2026-02-10',
      '2026-03-10',
    ])
    expect(ocorrencias.map((o) => o.parcela_numero)).toEqual([1, 2, 3])
    expect(ocorrencias.every((o) => o.parcela_total === 3)).toBe(true)
    expect(new Set(ocorrencias.map((o) => o.parcelamento_id)).size).toBe(1)
    expect(ocorrencias[0].parcelamento_id).not.toBe(
      gerarParcelas({
        valorTotal: 100,
        quantidade: 3,
        primeiroVencimento: '2026-01-10',
        ...SEM_DOCS,
        tipoRecorrencia: 'mensal',
      })[0].parcelamento_id,
    )
  })

  it('numera as ocorrências a partir do primeiro número do documento informado', () => {
    const ocorrencias = gerarOcorrenciasRecorrentes({
      valorOcorrencia: 250,
      quantidade: 2,
      primeiroVencimento: '2026-01-10',
      primeiroNumeroDocumento: 'DOC-50',
      periodicidade: 'semanal' as PeriodicidadeRecorrencia,
    })
    expect(ocorrencias.map((o) => o.numero_documento)).toEqual(['DOC-50', 'DOC-51'])
    expect(ocorrencias.map((o) => o.data_vencimento)).toEqual(['2026-01-10', '2026-01-17'])
  })

  it('rejeita valores inválidos', () => {
    expect(
      gerarOcorrenciasRecorrentes({
        valorOcorrencia: 0,
        quantidade: 3,
        primeiroVencimento: '2026-01-10',
        ...SEM_DOCS,
        periodicidade: 'mensal' as PeriodicidadeRecorrencia,
      }),
    ).toEqual([])
    expect(
      gerarOcorrenciasRecorrentes({
        valorOcorrencia: 100,
        quantidade: 0,
        primeiroVencimento: '2026-01-10',
        ...SEM_DOCS,
        periodicidade: 'mensal' as PeriodicidadeRecorrencia,
      }),
    ).toEqual([])
  })
})
