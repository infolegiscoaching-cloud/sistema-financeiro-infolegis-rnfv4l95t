import { describe, it, expect } from 'vitest'
import {
  calcularRefaturamento,
  calcularDataVencimentoParcela,
  parseValorAjuste,
  type ItemTituloOriginal,
} from './calculoRefaturamento'

describe('Módulo de Cálculo de Refaturamento Agrupado e Renegociação', () => {
  const titulosExemplo: ItemTituloOriginal[] = [
    {
      id: 'cr_1',
      descricao: 'Mensalidade Curso Pós 01/2026',
      valor: 450.0,
      data_vencimento: '2026-01-10',
      origem: 'Cursos & Treinamentos',
      setor: 'cursos_treinamentos',
    },
    {
      id: 'cr_2',
      descricao: 'Mensalidade Curso Pós 02/2026',
      valor: 450.0,
      data_vencimento: '2026-02-10',
      origem: 'Cursos & Treinamentos',
      setor: 'cursos_treinamentos',
    },
    {
      id: 'cr_3',
      descricao: 'Serviço de Consultoria Contábil',
      valor: 600.0,
      data_vencimento: '2026-03-05',
      origem: 'Contabilidade',
      setor: 'contabil',
    },
  ]

  describe('1. Soma dos títulos selecionados (checkboxes e seleção total)', () => {
    it('soma exatamente os títulos selecionados individualmente', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'],
        numParcelas: 1,
      })

      expect(res.totalSelecionado).toBe(900.0)
      expect(res.valorComAjuste).toBe(900.0)
      expect(res.totalAParcelar).toBe(900.0)
    })

    it('retorna zero quando nenhum título for selecionado', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: [],
        numParcelas: 3,
      })

      expect(res.totalSelecionado).toBe(0)
      expect(res.valorComAjuste).toBe(0)
      expect(res.totalAParcelar).toBe(0)
      expect(res.parcelas).toHaveLength(0)
    })

    it('soma todos os títulos quando "marcar todos" seleciona todos os IDs', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2', 'cr_3'],
        numParcelas: 3,
      })

      expect(res.totalSelecionado).toBe(1500.0)
    })
  })

  describe('2. Aplicação de juros e descontos em R$ e %', () => {
    it('aplica acréscimo de juros em Reais (R$)', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        valorJurosInput: '50,00',
        modoJuros: 'reais',
        numParcelas: 2,
      })

      expect(res.jurosCalculado).toBe(50.0)
      expect(res.descontoCalculado).toBe(0)
      expect(res.valorComAjuste).toBe(950.0) // 900 + 50
    })

    it('aplica acréscimo de juros em Percentual (%)', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        valorJurosInput: '10', // 10%
        modoJuros: 'percentual',
        numParcelas: 2,
      })

      expect(res.jurosCalculado).toBe(90.0) // 10% de 900
      expect(res.valorComAjuste).toBe(990.0) // 900 + 90
    })

    it('aplica desconto em Reais (R$)', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        valorDescontoInput: '120.50',
        modoDesconto: 'reais',
        numParcelas: 2,
      })

      expect(res.descontoCalculado).toBe(120.5)
      expect(res.valorComAjuste).toBe(779.5) // 900 - 120.50
    })

    it('aplica desconto em Percentual (%)', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        valorDescontoInput: '15', // 15%
        modoDesconto: 'percentual',
        numParcelas: 2,
      })

      expect(res.descontoCalculado).toBe(135.0) // 15% de 900 = 135
      expect(res.valorComAjuste).toBe(765.0) // 900 - 135
    })

    it('combina juros e descontos simultaneamente (valor com ajuste = total + juros - desconto)', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2', 'cr_3'], // 1500
        valorJurosInput: '100', // +100
        modoJuros: 'reais',
        valorDescontoInput: '5', // 5% de 1500 = 75
        modoDesconto: 'percentual',
        numParcelas: 3,
      })

      expect(res.totalSelecionado).toBe(1500.0)
      expect(res.jurosCalculado).toBe(100.0)
      expect(res.descontoCalculado).toBe(75.0)
      expect(res.valorComAjuste).toBe(1525.0) // 1500 + 100 - 75
    })
  })

  describe('3. Entrada e garantia de valor nunca negativo', () => {
    it('deduz entrada corretamente do valor a parcelar', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        valorEntrada: 300,
        numParcelas: 2,
      })

      expect(res.valorComAjuste).toBe(900.0)
      expect(res.totalAParcelar).toBe(600.0) // 900 - 300
    })

    it('valorComAjuste nunca é negativo mesmo se desconto superar a dívida', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1'], // 450
        valorDescontoInput: '600.00', // Desconto > Dívida
        modoDesconto: 'reais',
        numParcelas: 1,
      })

      expect(res.valorComAjuste).toBe(0)
      expect(res.totalAParcelar).toBe(0)
      expect(res.parcelas).toHaveLength(0)
    })

    it('totalAParcelar nunca é negativo se entrada for maior que valorComAjuste', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1'], // 450
        valorEntrada: 500,
        numParcelas: 2,
      })

      expect(res.valorComAjuste).toBe(450.0)
      expect(res.totalAParcelar).toBe(0)
    })
  })

  describe('4. Divisão em N parcelas e absorção de centavos na 1ª parcela', () => {
    it('divide valor exato sem sobra de centavos', () => {
      const res = calcularRefaturamento({
        titulos: titulosExemplo,
        idsSelecionados: ['cr_1', 'cr_2'], // 900
        numParcelas: 3,
        dataPrimeiroVencimento: '2026-04-10',
      })

      expect(res.parcelas).toHaveLength(3)
      expect(res.parcelas[0].valor).toBe(300.0)
      expect(res.parcelas[1].valor).toBe(300.0)
      expect(res.parcelas[2].valor).toBe(300.0)

      const somaParcelas = res.parcelas.reduce((acc, p) => acc + p.valor, 0)
      expect(somaParcelas).toBe(900.0)
    })

    it('absorve centavos na 1ª parcela quando há dízima/sobra (ex: 1000 / 3)', () => {
      const res = calcularRefaturamento({
        titulos: [
          {
            id: 'cr_1000',
            valor: 1000.0,
            descricao: 'Título de R$ 1000',
          },
        ],
        idsSelecionados: ['cr_1000'],
        numParcelas: 3,
        dataPrimeiroVencimento: '2026-05-15',
      })

      expect(res.parcelas).toHaveLength(3)
      // 1000 / 3 = 333.3333...
      // Base: 333.33
      // 3 * 333.33 = 999.99
      // Diferença = 0.01 absorvido na parcela 1
      expect(res.parcelas[0].numero).toBe(1)
      expect(res.parcelas[0].valor).toBe(333.34)
      expect(res.parcelas[1].valor).toBe(333.33)
      expect(res.parcelas[2].valor).toBe(333.33)

      const somaParcelas = Number(res.parcelas.reduce((acc, p) => acc + p.valor, 0).toFixed(2))
      expect(somaParcelas).toBe(1000.0)
    })

    it('absorve múltiplos centavos na 1ª parcela quando dividido por 7', () => {
      const res = calcularRefaturamento({
        titulos: [
          {
            id: 'cr_100',
            valor: 100.0,
            descricao: 'Título de R$ 100',
          },
        ],
        idsSelecionados: ['cr_100'],
        numParcelas: 7,
        dataPrimeiroVencimento: '2026-06-01',
      })

      expect(res.parcelas).toHaveLength(7)
      // 100 / 7 = 14.2857... -> base 14.28 -> 7 * 14.28 = 99.96 -> sobra 0.04 na parc 1
      expect(res.parcelas[0].valor).toBe(14.32)
      for (let i = 1; i < 7; i++) {
        expect(res.parcelas[i].valor).toBe(14.28)
      }

      const somaParcelas = Number(res.parcelas.reduce((acc, p) => acc + p.valor, 0).toFixed(2))
      expect(somaParcelas).toBe(100.0)
    })
  })

  describe('5. Periodicidades: Mensal, Quinzenal e Semanal', () => {
    it('calcula datas com periodicidade mensal (a cada mês)', () => {
      const res = calcularRefaturamento({
        titulos: [{ id: 't1', valor: 300 }],
        idsSelecionados: ['t1'],
        numParcelas: 3,
        dataPrimeiroVencimento: '2026-01-15',
        periodicidade: 'mensal',
      })

      expect(res.parcelas[0].data_vencimento).toBe('2026-01-15')
      expect(res.parcelas[1].data_vencimento).toBe('2026-02-15')
      expect(res.parcelas[2].data_vencimento).toBe('2026-03-15')
    })

    it('calcula datas com periodicidade quinzenal (a cada 15 dias)', () => {
      const res = calcularRefaturamento({
        titulos: [{ id: 't1', valor: 300 }],
        idsSelecionados: ['t1'],
        numParcelas: 3,
        dataPrimeiroVencimento: '2026-01-10',
        periodicidade: 'quinzenal',
      })

      expect(res.parcelas[0].data_vencimento).toBe('2026-01-10')
      expect(res.parcelas[1].data_vencimento).toBe('2026-01-25')
      expect(res.parcelas[2].data_vencimento).toBe('2026-02-09')
    })

    it('calcula datas com periodicidade semanal (a cada 7 dias)', () => {
      const res = calcularRefaturamento({
        titulos: [{ id: 't1', valor: 300 }],
        idsSelecionados: ['t1'],
        numParcelas: 3,
        dataPrimeiroVencimento: '2026-01-05',
        periodicidade: 'semanal',
      })

      expect(res.parcelas[0].data_vencimento).toBe('2026-01-05')
      expect(res.parcelas[1].data_vencimento).toBe('2026-01-12')
      expect(res.parcelas[2].data_vencimento).toBe('2026-01-19')
    })
  })

  describe('6. Parser de valores e helper de datas', () => {
    it('parseValorAjuste aceita formatos com vírgula ou ponto', () => {
      expect(parseValorAjuste('150,50')).toBe(150.5)
      expect(parseValorAjuste('150.50')).toBe(150.5)
      expect(parseValorAjuste('0')).toBe(0)
      expect(parseValorAjuste('-10')).toBe(0)
      expect(parseValorAjuste('invalido')).toBe(0)
      expect(parseValorAjuste('')).toBe(0)
      expect(parseValorAjuste(undefined)).toBe(0)
    })

    it('calcularDataVencimentoParcela lida corretamente com virada de ano', () => {
      const data = calcularDataVencimentoParcela('2026-12-10', 2, 'mensal')
      expect(data).toBe('2027-02-10')
    })
  })
})
