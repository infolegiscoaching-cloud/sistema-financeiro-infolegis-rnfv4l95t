import { describe, it, expect } from 'vitest'
import {
  valorPorExtenso,
  getNomeArquivoRecibo,
  renderizarHtmlReciboCompacto,
} from '@/lib/pdfRecibo'
import type { Recibo } from '@/types/financeiro'
import { EMITENTE_FALLBACK } from '@/contexts/ConfiguracoesContext'

describe('pdfRecibo - utilitários e renderização de via única', () => {
  it('converte valores para extenso corretamente', () => {
    expect(valorPorExtenso(339.58)).toBe(
      'Trezentos e trinta e nove reais e cinquenta e oito centavos',
    )
    expect(valorPorExtenso(1000)).toBe('Um mil reais')
    expect(valorPorExtenso(1.5)).toBe('Um real e cinquenta centavos')
    expect(valorPorExtenso(0)).toBe('zero reais')
  })

  it('gera nome de arquivo padronizado para o recibo', () => {
    const recibo: Recibo = {
      id: 'rec123',
      collectionId: 'col_recibos',
      collectionName: 'recibos',
      numero: 1322,
      tipo: 'Vinculado',
      origem: 'Contas a Receber',
      natureza: 'Entrada',
      nome_pessoa: 'IRACY APARECIDA GONCALVES CAROLINO',
      valor: 339.58,
      data: '2025-03-15T12:00:00Z',
      descricao: 'HONORARIO CONTABIL',
    }
    expect(getNomeArquivoRecibo(recibo)).toBe('Recibo-2025-1322.pdf')
  })

  it('renderiza HTML com dados do emitente, quitação e elementos oficiais Infolegis', () => {
    const recibo: Recibo = {
      id: 'rec12345678',
      collectionId: 'col_recibos',
      collectionName: 'recibos',
      numero: 1322,
      tipo: 'Vinculado',
      origem: 'Contas a Receber',
      natureza: 'Entrada',
      nome_pessoa: 'IRACY APARECIDA GONCALVES CAROLINO',
      documento: '49.044.057/0001-81',
      valor: 339.58,
      data: '2025-03-15T12:00:00Z',
      descricao: 'HONORARIO CONTABIL',
      forma_pagamento: 'Boleto Bancário',
      observacao: 'Recibo gerado automaticamente a partir de Contas a Receber.',
    }

    const html = renderizarHtmlReciboCompacto(recibo, EMITENTE_FALLBACK)

    // Verifica elementos do cabeçalho Infolegis
    expect(html).toContain('INFOLEGIS')
    expect(html).toContain('22.587.394/0001-69')
    expect(html).toContain('Sidrolândia')

    // Verifica número e valor
    expect(html).toContain('Nº 01322')
    expect(html).toContain('339,58')
    expect(html).toContain('Trezentos e trinta e nove reais')

    // Verifica pagador e quitação
    expect(html).toContain('IRACY APARECIDA GONCALVES CAROLINO')
    expect(html).toContain('49.044.057/0001-81')
    expect(html).toContain('HONORARIO CONTABIL')
    expect(html).toContain('Boleto Bancário')
    expect(html).toContain('Damos plena, geral e irrevogável quitação da quantia acima.')
  })
})
