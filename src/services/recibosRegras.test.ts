import { describe, it, expect } from 'vitest'
import { calcularValorReciboContaReceber } from './recibosRegras'

describe('calcularValorReciboContaReceber', () => {
  it('usa valor_recebido quando existir e for maior que zero', () => {
    // Exemplo do prompt: nominal R$ 378,00, liquidado R$ 337,77 com desconto/tarifa
    const conta = {
      valor: 378,
      valor_recebido: 337.77,
    }
    expect(calcularValorReciboContaReceber(conta)).toBe(337.77)
  })

  it('usa valor nominal quando valor_recebido for nulo, indefinido ou zero', () => {
    expect(calcularValorReciboContaReceber({ valor: 250, valor_recebido: null })).toBe(250)
    expect(calcularValorReciboContaReceber({ valor: 250, valor_recebido: undefined })).toBe(250)
    expect(calcularValorReciboContaReceber({ valor: 250, valor_recebido: 0 })).toBe(250)
  })

  it('usa valor_recebido quando houver juros (valor recebido maior que o nominal)', () => {
    const conta = {
      valor: 500,
      valor_recebido: 525.5,
    }
    expect(calcularValorReciboContaReceber(conta)).toBe(525.5)
  })

  it('ignora valor_recebido se for negativo ou NaN, caindo para o nominal', () => {
    expect(calcularValorReciboContaReceber({ valor: 150, valor_recebido: -10 })).toBe(150)
    expect(calcularValorReciboContaReceber({ valor: 150, valor_recebido: NaN })).toBe(150)
  })

  it('retorna zero se nem valor_recebido nem valor nominal forem válidos', () => {
    expect(calcularValorReciboContaReceber({ valor: 0, valor_recebido: 0 })).toBe(0)
    // @ts-expect-error teste de robustez para objeto malformado
    expect(calcularValorReciboContaReceber({})).toBe(0)
  })
})
