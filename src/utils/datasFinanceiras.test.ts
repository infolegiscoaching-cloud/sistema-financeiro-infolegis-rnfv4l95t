import { describe, it, expect } from 'vitest'
import { calcularUrgenciaConta, parseDataLocalZerada, obterHojeLocalIso } from './datasFinanceiras'

describe('datasFinanceiras', () => {
  it('parseDataLocalZerada trata YYYY-MM-DD e strings com espaço PocketBase', () => {
    const d1 = parseDataLocalZerada('2026-10-15')
    expect(d1).not.toBeNull()
    expect(d1?.getFullYear()).toBe(2026)
    expect(d1?.getMonth()).toBe(9) // outubro = 9
    expect(d1?.getDate()).toBe(15)
    expect(d1?.getHours()).toBe(0)

    const d2 = parseDataLocalZerada('2026-10-15 12:00:00.000Z')
    expect(d2).not.toBeNull()
    expect(d2?.getFullYear()).toBe(2026)
    expect(d2?.getMonth()).toBe(9)
    expect(d2?.getDate()).toBe(15)

    const d3 = parseDataLocalZerada('2026-10-15T12:00:00.000Z')
    expect(d3).not.toBeNull()
    expect(d3?.getDate()).toBe(15)
  })

  it('calcula corretamente contas futuras como a_vencer e nunca como vencida', () => {
    const dataBase = new Date(2026, 8, 16) // 16 de setembro de 2026

    // Vence amanhã (17/09)
    const urgAmanha = calcularUrgenciaConta('2026-09-17 12:00:00.000Z', dataBase)
    expect(urgAmanha.dias).toBe(1)
    expect(urgAmanha.status).toBe('a_vencer')
    expect(urgAmanha.textoBadge).toBe('Vence amanhã')

    // Vence em 5 dias (21/09)
    const urg5Dias = calcularUrgenciaConta('2026-09-21 12:00:00.000Z', dataBase)
    expect(urg5Dias.dias).toBe(5)
    expect(urg5Dias.status).toBe('a_vencer')
    expect(urg5Dias.textoBadge).toBe('Vence em 5 dias')

    // Vence no mês que vem (10/10)
    const urgMesQueVem = calcularUrgenciaConta('2026-10-10 12:00:00.000Z', dataBase)
    expect(urgMesQueVem.dias).toBeGreaterThan(0)
    expect(urgMesQueVem.status).toBe('a_vencer')
  })

  it('calcula hoje como status hoje', () => {
    const dataBase = new Date(2026, 8, 16)
    const urgHoje = calcularUrgenciaConta('2026-09-16 12:00:00.000Z', dataBase)
    expect(urgHoje.dias).toBe(0)
    expect(urgHoje.status).toBe('hoje')
    expect(urgHoje.textoBadge).toBe('Vence hoje!')
  })

  it('calcula vencidas no passado com quantidade de dias correta', () => {
    const dataBase = new Date(2026, 8, 16)

    // Venceu ontem (15/09)
    const urgOntem = calcularUrgenciaConta('2026-09-15 12:00:00.000Z', dataBase)
    expect(urgOntem.dias).toBe(-1)
    expect(urgOntem.diasAbs).toBe(1)
    expect(urgOntem.status).toBe('vencida')
    expect(urgOntem.textoBadge).toBe('Vencida há 1 dia')

    // Venceu há 6 dias (10/09)
    const urg6Dias = calcularUrgenciaConta('2026-09-10 12:00:00.000Z', dataBase)
    expect(urg6Dias.dias).toBe(-6)
    expect(urg6Dias.diasAbs).toBe(6)
    expect(urg6Dias.status).toBe('vencida')
    expect(urg6Dias.textoBadge).toBe('Vencida há 6 dias')
  })

  it('obterHojeLocalIso formata corretamente YYYY-MM-DD', () => {
    const ref = new Date(2026, 8, 16, 23, 50, 0)
    expect(obterHojeLocalIso(ref)).toBe('2026-09-16')
  })
})
