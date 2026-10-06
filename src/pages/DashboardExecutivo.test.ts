import { describe, it, expect } from 'vitest'

describe('Cálculos de Indicadores do Painel do Administrador', () => {
  function calcularVariacaoPercent(
    atual: number,
    anterior: number | null,
  ): { percent: number; direcao: 'up' | 'down' | 'equal' } | null {
    if (anterior === null || anterior === undefined) return null
    if (anterior === 0 && atual === 0) return { percent: 0, direcao: 'equal' }
    if (anterior === 0 && atual > 0) return { percent: 100, direcao: 'up' }
    if (atual === 0 && anterior > 0) return { percent: 100, direcao: 'down' }

    const diff = atual - anterior
    const percent = Number(((diff / Math.abs(anterior)) * 100).toFixed(1))
    if (percent > 0) return { percent, direcao: 'up' }
    if (percent < 0) return { percent: Math.abs(percent), direcao: 'down' }
    return { percent: 0, direcao: 'equal' }
  }

  it('retorna null quando não há dados do mês anterior (sem base de comparação)', () => {
    expect(calcularVariacaoPercent(1500, null)).toBeNull()
  })

  it('calcula variação percentual positiva e negativa corretamente', () => {
    const aumento = calcularVariacaoPercent(1200, 1000)
    expect(aumento).toEqual({ percent: 20, direcao: 'up' })

    const queda = calcularVariacaoPercent(800, 1000)
    expect(queda).toEqual({ percent: 20, direcao: 'down' })

    const estavel = calcularVariacaoPercent(1000, 1000)
    expect(estavel).toEqual({ percent: 0, direcao: 'equal' })
  })

  it('consolida quantidade de devedores distintos sem duplicidade por CPF/CNPJ', () => {
    const titulosAtraso = [
      {
        id: '1',
        cliente: 'cli1',
        expand: { cliente: { id: 'cli1', cpf_cnpj: '111.222.333-44', nome: 'João Silva' } },
      },
      {
        id: '2',
        cliente: 'cli1',
        expand: { cliente: { id: 'cli1', cpf_cnpj: '111.222.333-44', nome: 'João Silva' } },
      },
      {
        id: '3',
        cliente: 'cli2',
        expand: { cliente: { id: 'cli2', cpf_cnpj: '999.888.777-66', nome: 'Maria Santos' } },
      },
    ]

    const devedoresIdsSet = new Set<string>()
    titulosAtraso.forEach((c) => {
      const cliDoc = c.expand?.cliente?.cpf_cnpj?.replace(/\D/g, '')
      const cliId = c.cliente || c.expand?.cliente?.id
      const cliNome = (c.expand?.cliente?.nome || '').trim().toLowerCase()
      const chave =
        cliDoc && cliDoc.length >= 11 ? `doc_${cliDoc}` : cliId ? `id_${cliId}` : `nome_${cliNome}`
      if (chave) devedoresIdsSet.add(chave)
    })

    expect(devedoresIdsSet.size).toBe(2)
  })

  it('calcula saldo do período como entradas menos saídas', () => {
    const entradas = 50000
    const saidas = 32000
    const saldo = entradas - saidas
    expect(saldo).toBe(18000)
  })

  it('valida regras do modal de transferência entre caixas', () => {
    function validarTransferencia(
      origem: string,
      destino: string,
      valorStr: string,
      dataStr: string,
    ) {
      if (origem === destino) {
        return { valido: false, erro: 'A caixa de origem e a de destino devem ser diferentes.' }
      }
      const limpo = valorStr.replace(/\./g, '').replace(',', '.').trim()
      const v = parseFloat(limpo)
      if (isNaN(v) || v <= 0) {
        return { valido: false, erro: 'Informe um valor de transferência válido maior que zero.' }
      }
      if (!dataStr) {
        return { valido: false, erro: 'A data da transferência é obrigatória.' }
      }
      return { valido: true, valor: v }
    }

    expect(validarTransferencia('pj', 'pj', '100', '2025-05-10')).toEqual({
      valido: false,
      erro: 'A caixa de origem e a de destino devem ser diferentes.',
    })

    expect(validarTransferencia('pj', 'pf', '0', '2025-05-10')).toEqual({
      valido: false,
      erro: 'Informe um valor de transferência válido maior que zero.',
    })

    expect(validarTransferencia('pj', 'pf', '-50', '2025-05-10')).toEqual({
      valido: false,
      erro: 'Informe um valor de transferência válido maior que zero.',
    })

    expect(validarTransferencia('pj', 'pf', '1.250,50', '2025-05-10')).toEqual({
      valido: true,
      valor: 1250.5,
    })
  })
})
