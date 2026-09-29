import { describe, it, expect } from 'vitest'
import { obterStatusConta } from './statusConta'

describe('obterStatusConta', () => {
  const dataHoje = new Date(2026, 4, 15, 10, 30, 0) // 15/05/2026

  it('deve retornar "Recebido" para contas a receber quitadas independente da data de vencimento', () => {
    const resVencidaMasPaga = obterStatusConta({
      status: 'recebido',
      dataVencimento: '2026-01-10',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(resVencidaMasPaga.situacao).toBe('recebido')
    expect(resVencidaMasPaga.label).toBe('Recebido')
    expect(resVencidaMasPaga.isQuitado).toBe(true)
    expect(resVencidaMasPaga.icone).toBe('CheckCircle2')

    const resFuturaMasPaga = obterStatusConta({
      status: 'recebido',
      dataVencimento: '2026-09-30',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(resFuturaMasPaga.situacao).toBe('recebido')
    expect(resFuturaMasPaga.label).toBe('Recebido')
  })

  it('deve retornar "Pago" para contas a pagar quitadas', () => {
    const res = obterStatusConta({
      status: 'pago',
      dataVencimento: '2026-02-20',
      tipo: 'pagar',
      dataBase: dataHoje,
    })
    expect(res.situacao).toBe('pago')
    expect(res.label).toBe('Pago')
    expect(res.isQuitado).toBe(true)
  })

  it('deve retornar "Renegociada" quando status for renegociada', () => {
    const res = obterStatusConta({
      status: 'renegociada',
      dataVencimento: '2026-01-01',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res.situacao).toBe('renegociada')
    expect(res.label).toBe('Renegociada')
    expect(res.isRenegociada).toBe(true)
    expect(res.icone).toBe('Handshake')
  })

  it('deve retornar "Vencido" quando sem baixa e vencimento no passado (< hoje)', () => {
    const res = obterStatusConta({
      status: 'pendente',
      dataVencimento: '2026-05-14',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res.situacao).toBe('vencido')
    expect(res.label).toBe('Vencido')
    expect(res.isVencido).toBe(true)
    expect(res.isAVencer).toBe(false)
    expect(res.icone).toBe('AlertTriangle')
    expect(res.badgeClass).toContain('rose')
  })

  it('deve retornar "A vencer" quando sem baixa e vencimento hoje (>= hoje)', () => {
    const res = obterStatusConta({
      status: 'pendente',
      dataVencimento: '2026-05-15',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res.situacao).toBe('a_vencer')
    expect(res.label).toBe('A vencer')
    expect(res.isAVencer).toBe(true)
    expect(res.isVencido).toBe(false)
    expect(res.icone).toBe('Clock')
    expect(res.badgeClass).toContain('amber')
  })

  it('deve retornar "A vencer" quando sem baixa e vencimento futuro (ex.: 01/09/2026 e 30/09/2026)', () => {
    const res1 = obterStatusConta({
      status: 'pendente',
      dataVencimento: '2026-09-01',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res1.situacao).toBe('a_vencer')
    expect(res1.label).toBe('A vencer')
    expect(res1.isAVencer).toBe(true)
    expect(res1.isVencido).toBe(false)

    const res2 = obterStatusConta({
      status: 'pendente',
      dataVencimento: '2026-09-30 12:00:00.000Z',
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res2.situacao).toBe('a_vencer')
    expect(res2.label).toBe('A vencer')
  })

  it('deve tratar conta sem data de vencimento como "A vencer"', () => {
    const res = obterStatusConta({
      status: 'pendente',
      dataVencimento: null,
      tipo: 'receber',
      dataBase: dataHoje,
    })
    expect(res.situacao).toBe('a_vencer')
    expect(res.label).toBe('A vencer')
    expect(res.isAVencer).toBe(true)
  })
})
