import { describe, it, expect } from 'vitest'
import { transferenciasCaixaService } from './transferenciasCaixa'
import type { ContaPagar, ContaReceber, TransferenciaCaixa } from '@/types/financeiro'

describe('transferenciasCaixaService.calcularSaldosCaixas', () => {
  it('calcula saldos PJ e PF separadamente e consolida saldo geral idêntico', () => {
    const contasReceberBaixadas: Partial<ContaReceber>[] = [
      { id: '1', valor_recebido: 1000, tipo_pessoa: 'pj' },
      { id: '2', valor_recebido: 500, tipo_pessoa: 'pf' },
      { id: '3', valor_recebido: 200 }, // sem tipo definido -> deve adotar 'pj'
    ]

    const contasPagarBaixadas: Partial<ContaPagar>[] = [
      { id: 'p1', valor_pago: 400, tipo_pessoa: 'pj' },
      { id: 'p2', valor_pago: 100, tipo_pessoa: 'pf' },
    ]

    const transferencias: Partial<TransferenciaCaixa>[] = [
      { id: 't1', origem: 'pj', destino: 'pf', valor: 300 },
    ]

    const resultado = transferenciasCaixaService.calcularSaldosCaixas({
      contasReceberBaixadas: contasReceberBaixadas as ContaReceber[],
      contasPagarBaixadas: contasPagarBaixadas as ContaPagar[],
      transferencias: transferencias as TransferenciaCaixa[],
    })

    // Entradas PJ: 1000 + 200 = 1200
    // Saídas PJ: 400
    // Transferência enviada PJ->PF: 300
    // Saldo PJ = 1200 - 400 - 300 = 500
    expect(resultado.entradasPJ).toBe(1200)
    expect(resultado.saidasPJ).toBe(400)
    expect(resultado.transferenciasEnviadasPJ).toBe(300)
    expect(resultado.saldoPJ).toBe(500)

    // Entradas PF: 500
    // Saídas PF: 100
    // Transferência recebida PJ->PF: 300
    // Saldo PF = 500 - 100 + 300 = 700
    expect(resultado.entradasPF).toBe(500)
    expect(resultado.saidasPF).toBe(100)
    expect(resultado.transferenciasRecebidasPF).toBe(300)
    expect(resultado.saldoPF).toBe(700)

    // Saldo Geral = 500 + 700 = 1200 (ou 1700 entradas - 500 saídas)
    expect(resultado.saldoGeral).toBe(1200)
    expect(resultado.saldoGeral).toBe(resultado.saldoPJ + resultado.saldoPF)
    expect(resultado.totalEntradas).toBe(1700)
    expect(resultado.totalSaidas).toBe(500)
  })

  it('transferências recíprocas se anulam sem distorcer saldo geral', () => {
    const contasReceberBaixadas: Partial<ContaReceber>[] = [
      { id: '1', valor_recebido: 1000, tipo_pessoa: 'pj' },
    ]
    const contasPagarBaixadas: Partial<ContaPagar>[] = []
    const transferencias: Partial<TransferenciaCaixa>[] = [
      { id: 't1', origem: 'pj', destino: 'pf', valor: 250 },
      { id: 't2', origem: 'pf', destino: 'pj', valor: 250 },
    ]

    const resultado = transferenciasCaixaService.calcularSaldosCaixas({
      contasReceberBaixadas: contasReceberBaixadas as ContaReceber[],
      contasPagarBaixadas: contasPagarBaixadas as ContaPagar[],
      transferencias: transferencias as TransferenciaCaixa[],
    })

    expect(resultado.saldoPJ).toBe(1000)
    expect(resultado.saldoPF).toBe(0)
    expect(resultado.saldoGeral).toBe(1000)
  })
})
