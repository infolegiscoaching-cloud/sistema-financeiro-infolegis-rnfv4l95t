import { describe, it, expect } from 'vitest'
import {
  calcularProjecaoFluxoCaixa,
  isContaReceberElegivelProjecao,
  isContaPagarElegivelProjecao,
} from '@/utils/projecaoFluxoCaixa'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'

describe('Projeção de Fluxo de Caixa (30 e 60 dias)', () => {
  // Data base fixada: 01 de Outubro de 2026 (Quinta-feira)
  const dataBaseFixa = new Date(2026, 9, 1, 10, 0, 0) // 2026-10-01

  const mockReceber = (
    id: string,
    vencimento: string,
    valor: number,
    opts: Partial<ContaReceber> = {},
  ): ContaReceber =>
    ({
      id,
      descricao: `Receita ${id}`,
      valor,
      saldo_restante: opts.saldo_restante ?? null,
      data_vencimento: vencimento,
      status: opts.status || 'pendente',
      origem_vale: opts.origem_vale,
      tipo_lancamento: opts.tipo_lancamento,
      setor: opts.setor || 'geral',
      expand: {
        cliente: { id: `cli_${id}`, nome: opts.descricao || `Cliente ${id}` },
      },
    }) as unknown as ContaReceber

  const mockPagar = (
    id: string,
    vencimento: string,
    valor: number,
    opts: Partial<ContaPagar> = {},
  ): ContaPagar =>
    ({
      id,
      descricao: `Despesa ${id}`,
      valor,
      data_vencimento: vencimento,
      status: opts.status || 'pendente',
      origem_vale: opts.origem_vale,
      tipo_lancamento: opts.tipo_lancamento,
      tipo_saida: opts.tipo_saida,
      setor: opts.setor || 'geral',
      expand: {
        fornecedor: { id: `forn_${id}`, nome: opts.descricao || `Fornecedor ${id}` },
      },
    }) as unknown as ContaPagar

  describe('Filtros de elegibilidade dos títulos', () => {
    it('ignora títulos recebidos, pagos e renegociados', () => {
      expect(
        isContaReceberElegivelProjecao(mockReceber('1', '2026-10-05', 100, { status: 'pendente' })),
      ).toBe(true)
      expect(
        isContaReceberElegivelProjecao(mockReceber('2', '2026-10-05', 100, { status: 'recebido' })),
      ).toBe(false)
      expect(
        isContaReceberElegivelProjecao(
          mockReceber('3', '2026-10-05', 100, { status: 'renegociada' }),
        ),
      ).toBe(false)
      expect(
        isContaReceberElegivelProjecao(
          mockReceber('4', '2026-10-05', 100, { status: 'cancelada' as any }),
        ),
      ).toBe(false)

      expect(
        isContaPagarElegivelProjecao(mockPagar('1', '2026-10-05', 100, { status: 'pendente' })),
      ).toBe(true)
      expect(
        isContaPagarElegivelProjecao(mockPagar('2', '2026-10-05', 100, { status: 'pago' })),
      ).toBe(false)
      expect(
        isContaPagarElegivelProjecao(
          mockPagar('3', '2026-10-05', 100, { status: 'cancelada' as any }),
        ),
      ).toBe(false)
    })

    it('ignora títulos de vales e estornos operacionais', () => {
      expect(
        isContaReceberElegivelProjecao(mockReceber('5', '2026-10-05', 100, { origem_vale: 'v1' })),
      ).toBe(false)
      expect(
        isContaReceberElegivelProjecao(
          mockReceber('6', '2026-10-05', 100, { tipo_lancamento: 'estorno_vale' }),
        ),
      ).toBe(false)

      expect(
        isContaPagarElegivelProjecao(mockPagar('5', '2026-10-05', 100, { origem_vale: 'v2' })),
      ).toBe(false)
      expect(
        isContaPagarElegivelProjecao(
          mockPagar('6', '2026-10-05', 100, { tipo_lancamento: 'vale_adiantamento' }),
        ),
      ).toBe(false)
      expect(
        isContaPagarElegivelProjecao(mockPagar('7', '2026-10-05', 100, { tipo_saida: 'vale' })),
      ).toBe(false)
    })

    it('ignora títulos sem data de vencimento', () => {
      expect(isContaReceberElegivelProjecao(mockReceber('8', '', 100))).toBe(false)
      expect(isContaPagarElegivelProjecao(mockPagar('8', '', 100))).toBe(false)
    })
  })

  describe('Cálculo de Projeção 30 e 60 dias', () => {
    it('calcula entradas, saídas e saldo final com saldo base inicial', () => {
      // Data base = 2026-10-01
      // 30 dias = até 2026-10-31
      // 60 dias = até 2026-11-30
      const cr1 = mockReceber('cr1', '2026-10-10', 2000) // em 9 dias (<= 30d e <= 60d)
      const cr2 = mockReceber('cr2', '2026-11-15', 3000) // em 45 dias (> 30d e <= 60d)
      const crFora = mockReceber('cr3', '2026-12-15', 5000) // em 75 dias (> 60d, fora)

      const cp1 = mockPagar('cp1', '2026-10-12', 1500) // em 11 dias (<= 30d e <= 60d)
      const cp2 = mockPagar('cp2', '2026-11-20', 1000) // em 50 dias (> 30d e <= 60d)
      const cpFora = mockPagar('cp3', '2026-12-25', 4000) // (> 60d, fora)

      const saldoAtual = 1000

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [cr1, cr2, crFora],
        contasPagar: [cp1, cp2, cpFora],
        saldoAtual,
        dataBase: dataBaseFixa,
      })

      // Projeção 30 dias:
      // Entradas: 2000
      // Saídas: 1500
      // Fluxo líquido: +500
      // Saldo final: 1000 + 500 = 1500
      expect(resultado.projecao30Dias.entradasPrevistas).toBe(2000)
      expect(resultado.projecao30Dias.saidasPrevistas).toBe(1500)
      expect(resultado.projecao30Dias.fluxoLiquidoPrevisto).toBe(500)
      expect(resultado.projecao30Dias.saldoProjetadoFinal).toBe(1500)
      expect(resultado.projecao30Dias.saldoNegativo).toBe(false)
      expect(resultado.projecao30Dias.qtdReceber).toBe(1)
      expect(resultado.projecao30Dias.qtdPagar).toBe(1)

      // Projeção 60 dias:
      // Entradas: 2000 + 3000 = 5000
      // Saídas: 1500 + 1000 = 2500
      // Fluxo líquido: +2500
      // Saldo final: 1000 + 2500 = 3500
      expect(resultado.projecao60Dias.entradasPrevistas).toBe(5000)
      expect(resultado.projecao60Dias.saidasPrevistas).toBe(2500)
      expect(resultado.projecao60Dias.fluxoLiquidoPrevisto).toBe(2500)
      expect(resultado.projecao60Dias.saldoProjetadoFinal).toBe(3500)
      expect(resultado.projecao60Dias.saldoNegativo).toBe(false)
      expect(resultado.projecao60Dias.qtdReceber).toBe(2)
      expect(resultado.projecao60Dias.qtdPagar).toBe(2)
    })

    it('respeita baixas parciais usando saldo_restante', () => {
      // Conta de 5000 com saldo_restante de 1200
      const crParcial = mockReceber('cr_p', '2026-10-10', 5000, { saldo_restante: 1200 })
      const cpNormal = mockPagar('cp_1', '2026-10-15', 500)

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [crParcial],
        contasPagar: [cpNormal],
        saldoAtual: 0,
        dataBase: dataBaseFixa,
      })

      expect(resultado.projecao30Dias.entradasPrevistas).toBe(1200)
      expect(resultado.projecao30Dias.saidasPrevistas).toBe(500)
      expect(resultado.projecao30Dias.saldoProjetadoFinal).toBe(700)
    })

    it('identifica saldo projetado negativo no período', () => {
      const cr = mockReceber('cr', '2026-10-05', 500)
      const cp = mockPagar('cp', '2026-10-10', 3000)

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [cr],
        contasPagar: [cp],
        saldoAtual: 1000,
        dataBase: dataBaseFixa,
      })

      // 1000 + 500 - 3000 = -1500
      expect(resultado.projecao30Dias.saldoProjetadoFinal).toBe(-1500)
      expect(resultado.projecao30Dias.saldoNegativo).toBe(true)
      expect(resultado.temSaldoNegativoNoPeriodo).toBe(true)
    })

    it('ignora títulos já vencidos (urg.dias < 0) na projeção futura', () => {
      // Vencidos antes de 2026-10-01
      const crVencido = mockReceber('cr_antigo', '2026-09-28', 10000)
      const cpVencido = mockPagar('cp_antigo', '2026-09-25', 10000)
      const crHoje = mockReceber('cr_hoje', '2026-10-01', 500)

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [crVencido, crHoje],
        contasPagar: [cpVencido],
        saldoAtual: 200,
        dataBase: dataBaseFixa,
      })

      expect(resultado.projecao30Dias.entradasPrevistas).toBe(500)
      expect(resultado.projecao30Dias.saidasPrevistas).toBe(0)
      expect(resultado.projecao30Dias.saldoProjetadoFinal).toBe(700)
    })
  })

  describe('Agrupamento Semanal (dentro dos 60 dias)', () => {
    it('divide o horizonte em semanas corridas e acumula o saldo projetado ao fim de cada uma', () => {
      // Base: 2026-10-01 (Semana 1: d0 a d6 => 01/10 a 07/10)
      // Semana 2: d7 a d13 => 08/10 a 14/10
      // Semana 3: d14 a d20 => 15/10 a 21/10
      const crS1 = mockReceber('cr_s1', '2026-10-02', 1000) // d1 -> Sem 1
      const cpS1 = mockPagar('cp_s1', '2026-10-05', 400) // d4 -> Sem 1

      const crS2 = mockReceber('cr_s2', '2026-10-10', 500) // d9 -> Sem 2
      const cpS2 = mockPagar('cp_s2', '2026-10-12', 1500) // d11 -> Sem 2

      const cpS3 = mockPagar('cp_s3', '2026-10-18', 2000) // d17 -> Sem 3

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [crS1, crS2],
        contasPagar: [cpS1, cpS2, cpS3],
        saldoAtual: 1000,
        dataBase: dataBaseFixa,
      })

      expect(resultado.semanas.length).toBe(9)

      // Semana 1:
      // Saldo inicial: 1000
      // Entradas: 1000, Saídas: 400 -> resultado: +600
      // Saldo acumulado fim Sem 1: 1600
      const s1 = resultado.semanas[0]
      expect(s1.numeroSemana).toBe(1)
      expect(s1.entradasPrevistas).toBe(1000)
      expect(s1.saidasPrevistas).toBe(400)
      expect(s1.resultadoSemana).toBe(600)
      expect(s1.saldoAcumuladoProjetado).toBe(1600)
      expect(s1.saldoNegativo).toBe(false)
      expect(s1.titulosReceber.length).toBe(1)
      expect(s1.titulosPagar.length).toBe(1)

      // Semana 2:
      // Saldo anterior: 1600
      // Entradas: 500, Saídas: 1500 -> resultado: -1000
      // Saldo acumulado fim Sem 2: 1600 - 1000 = 600
      const s2 = resultado.semanas[1]
      expect(s2.numeroSemana).toBe(2)
      expect(s2.entradasPrevistas).toBe(500)
      expect(s2.saidasPrevistas).toBe(1500)
      expect(s2.resultadoSemana).toBe(-1000)
      expect(s2.saldoAcumuladoProjetado).toBe(600)
      expect(s2.saldoNegativo).toBe(false)

      // Semana 3:
      // Saldo anterior: 600
      // Entradas: 0, Saídas: 2000 -> resultado: -2000
      // Saldo acumulado fim Sem 3: 600 - 2000 = -1400 (NEGATIVO!)
      const s3 = resultado.semanas[2]
      expect(s3.numeroSemana).toBe(3)
      expect(s3.entradasPrevistas).toBe(0)
      expect(s3.saidasPrevistas).toBe(2000)
      expect(s3.resultadoSemana).toBe(-2000)
      expect(s3.saldoAcumuladoProjetado).toBe(-1400)
      expect(s3.saldoNegativo).toBe(true)

      // Verificação de destaque das semanas negativas
      expect(resultado.totalSemanasNegativas).toBeGreaterThanOrEqual(1)
      expect(resultado.primeiraSemanaNegativa?.numeroSemana).toBe(3)
      expect(resultado.temSaldoNegativoNoPeriodo).toBe(true)
      expect(resultado.menorSaldoProjetado.valor).toBeLessThanOrEqual(-1400)
    })

    it('mantém saldo estável nas semanas vazias (sem títulos)', () => {
      const crS1 = mockReceber('cr_s1', '2026-10-02', 500)

      const resultado = calcularProjecaoFluxoCaixa({
        contasReceber: [crS1],
        contasPagar: [],
        saldoAtual: 1000,
        dataBase: dataBaseFixa,
      })

      // Semana 1 acumula para 1500
      expect(resultado.semanas[0].saldoAcumuladoProjetado).toBe(1500)
      // Demais semanas vazias mantêm 1500
      expect(resultado.semanas[1].saldoAcumuladoProjetado).toBe(1500)
      expect(resultado.semanas[8].saldoAcumuladoProjetado).toBe(1500)
      expect(resultado.totalSemanasNegativas).toBe(0)
      expect(resultado.temSaldoNegativoNoPeriodo).toBe(false)
    })
  })
})
