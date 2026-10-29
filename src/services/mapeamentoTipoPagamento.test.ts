import { describe, it, expect } from 'vitest'
import { mapearTipoPagamentoReceber } from '@/types/financeiro'

describe('mapearTipoPagamentoReceber', () => {
  it('mapeia Pix corretamente', () => {
    expect(mapearTipoPagamentoReceber('Pix')).toBe('pix')
    expect(mapearTipoPagamentoReceber('PIX')).toBe('pix')
    expect(mapearTipoPagamentoReceber('pix')).toBe('pix')
  })

  it('mapeia Dinheiro corretamente', () => {
    expect(mapearTipoPagamentoReceber('Dinheiro')).toBe('dinheiro')
    expect(mapearTipoPagamentoReceber('Dinheiro em Espécie')).toBe('dinheiro')
    expect(mapearTipoPagamentoReceber('em especie')).toBe('dinheiro')
  })

  it('mapeia Boleto Bancário corretamente', () => {
    expect(mapearTipoPagamentoReceber('Boleto Bancário')).toBe('boleto')
    expect(mapearTipoPagamentoReceber('Boleto')).toBe('boleto')
    expect(mapearTipoPagamentoReceber('BOLETO')).toBe('boleto')
  })

  it('mapeia Transferência Bancária corretamente', () => {
    expect(mapearTipoPagamentoReceber('Transferência Bancária')).toBe('transferencia')
    expect(mapearTipoPagamentoReceber('Transferencia')).toBe('transferencia')
    expect(mapearTipoPagamentoReceber('TED / DOC')).toBe('transferencia')
  })

  it('mapeia Cartão de Débito e Cartão de Crédito para cartao', () => {
    expect(mapearTipoPagamentoReceber('Cartão de Débito')).toBe('cartao')
    expect(mapearTipoPagamentoReceber('Cartão de Crédito')).toBe('cartao')
    expect(mapearTipoPagamentoReceber('Cartao')).toBe('cartao')
    expect(mapearTipoPagamentoReceber('Crédito')).toBe('cartao')
    expect(mapearTipoPagamentoReceber('Débito')).toBe('cartao')
  })

  it('faz fallback para pix se nulo ou indefinido', () => {
    expect(mapearTipoPagamentoReceber(null)).toBe('pix')
    expect(mapearTipoPagamentoReceber(undefined)).toBe('pix')
    expect(mapearTipoPagamentoReceber('')).toBe('pix')
  })
})
