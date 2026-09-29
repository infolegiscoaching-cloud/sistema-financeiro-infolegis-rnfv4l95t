import { describe, it, expect } from 'vitest'
import {
  adicionarMesesAjustandoFimDoMes,
  adicionarDiasCorridos,
  gerarParcelasReceita,
  gerarRecorrenciasReceita,
} from './geradorReceitasAutomaticas'

describe('geradorReceitasAutomaticas', () => {
  describe('adicionarMesesAjustandoFimDoMes', () => {
    it('adiciona 1 mês para dia normal', () => {
      expect(adicionarMesesAjustandoFimDoMes('2025-05-15', 1)).toBe('2025-06-15')
      expect(adicionarMesesAjustandoFimDoMes('2025-05-15', 3)).toBe('2025-08-15')
    })

    it('ajusta dia 31 para meses com 30 dias', () => {
      // 31 de janeiro + 3 meses = 30 de abril
      expect(adicionarMesesAjustandoFimDoMes('2025-01-31', 3)).toBe('2025-04-30')
    })

    it('ajusta dia 31 para fevereiro em ano comum e bissexto', () => {
      // 2025 não é bissexto => 28 de fevereiro
      expect(adicionarMesesAjustandoFimDoMes('2025-01-31', 1)).toBe('2025-02-28')
      // 2024 é bissexto => 29 de fevereiro
      expect(adicionarMesesAjustandoFimDoMes('2024-01-31', 1)).toBe('2024-02-29')
    })

    it('avança virada de ano corretamente', () => {
      expect(adicionarMesesAjustandoFimDoMes('2025-11-10', 3)).toBe('2026-02-10')
    })
  })

  describe('adicionarDiasCorridos', () => {
    it('adiciona dias corridos corretamente', () => {
      expect(adicionarDiasCorridos('2025-01-10', 7)).toBe('2025-01-17')
      expect(adicionarDiasCorridos('2025-01-10', 15)).toBe('2025-01-25')
      expect(adicionarDiasCorridos('2025-01-25', 10)).toBe('2025-02-04')
    })
  })

  describe('gerarParcelasReceita', () => {
    it('divide valor exato sem centavos residuais', () => {
      const parcelas = gerarParcelasReceita({
        descricaoBase: 'Honorários Contábeis',
        valorTotal: 300,
        numeroParcelas: 3,
        dataPrimeiraParcela: '2025-03-10',
      })

      expect(parcelas).toHaveLength(3)
      expect(parcelas[0]).toEqual({
        numero: 1,
        total: 3,
        descricao: 'Honorários Contábeis — Parcela 1/3',
        valor: 100,
        dataVencimento: '2025-03-10',
      })
      expect(parcelas[1]).toEqual({
        numero: 2,
        total: 3,
        descricao: 'Honorários Contábeis — Parcela 2/3',
        valor: 100,
        dataVencimento: '2025-04-10',
      })
      expect(parcelas[2]).toEqual({
        numero: 3,
        total: 3,
        descricao: 'Honorários Contábeis — Parcela 3/3',
        valor: 100,
        dataVencimento: '2025-05-10',
      })
    })

    it('atribui centavos residuais à ÚLTIMA parcela', () => {
      // 100 / 3 = 33.33 + 33.33 + 33.34 = 100.00
      const parcelas = gerarParcelasReceita({
        descricaoBase: 'Contrato',
        valorTotal: 100,
        numeroParcelas: 3,
        dataPrimeiraParcela: '2025-01-15',
      })

      expect(parcelas).toHaveLength(3)
      expect(parcelas[0].valor).toBe(33.33)
      expect(parcelas[1].valor).toBe(33.33)
      expect(parcelas[2].valor).toBe(33.34)
      const soma = parcelas.reduce((acc, p) => acc + p.valor, 0)
      expect(Number(soma.toFixed(2))).toBe(100.0)
    })

    it('ajusta vencimento para dia 31 em meses curtos', () => {
      const parcelas = gerarParcelasReceita({
        descricaoBase: 'Serviço',
        valorTotal: 400,
        numeroParcelas: 4,
        dataPrimeiraParcela: '2025-01-31',
      })

      expect(parcelas[0].dataVencimento).toBe('2025-01-31')
      expect(parcelas[1].dataVencimento).toBe('2025-02-28')
      expect(parcelas[2].dataVencimento).toBe('2025-03-31')
      expect(parcelas[3].dataVencimento).toBe('2025-04-30')
    })

    it('retorna vazio se parâmetros forem inválidos', () => {
      expect(
        gerarParcelasReceita({
          descricaoBase: 'Teste',
          valorTotal: 0,
          numeroParcelas: 3,
          dataPrimeiraParcela: '2025-01-01',
        }),
      ).toEqual([])
      expect(
        gerarParcelasReceita({
          descricaoBase: 'Teste',
          valorTotal: 100,
          numeroParcelas: 0,
          dataPrimeiraParcela: '2025-01-01',
        }),
      ).toEqual([])
    })

    it('atribui números de boleto próprios e únicos para cada parcela quando informado numeroBoletoBase', () => {
      const parcelas = gerarParcelasReceita({
        descricaoBase: 'Contrato Curso',
        valorTotal: 300,
        numeroParcelas: 3,
        dataPrimeiraParcela: '2025-05-10',
        numeroBoletoBase: 'INGLES 26/102007',
      })

      expect(parcelas).toHaveLength(3)
      expect(parcelas[0].numeroDocumento).toBe('INGLES 26/102007')
      expect(parcelas[1].numeroDocumento).toBe('INGLES 26/102008')
      expect(parcelas[2].numeroDocumento).toBe('INGLES 26/102009')

      // Garante que todos são distintos entre si
      const docs = parcelas.map((p) => p.numeroDocumento)
      const unicos = new Set(docs)
      expect(unicos.size).toBe(3)
    })

    it('atribui sufixo sequencial se o número base não tiver sequência numérica no fim', () => {
      const parcelas = gerarParcelasReceita({
        descricaoBase: 'Receita Especial',
        valorTotal: 200,
        numeroParcelas: 2,
        dataPrimeiraParcela: '2025-05-10',
        numeroBoletoBase: 'DOC-ALFA',
      })

      expect(parcelas[0].numeroDocumento).toBe('DOC-ALFA')
      expect(parcelas[1].numeroDocumento).toBe('DOC-ALFA-02')
      expect(parcelas[0].numeroDocumento).not.toBe(parcelas[1].numeroDocumento)
    })
  })

  describe('gerarRecorrenciasReceita', () => {
    it('gera recorrências mensais corretamente com valor por ocorrência', () => {
      const itens = gerarRecorrenciasReceita({
        descricaoBase: 'Assinatura Software',
        valorPorPeriodo: 150,
        frequencia: 'mensal',
        dataInicio: '2025-03-05',
        quantidadeRepeticoes: 4,
      })

      expect(itens).toHaveLength(4)
      expect(itens[0]).toEqual({
        numero: 1,
        total: 4,
        descricao: 'Assinatura Software (1/4)',
        valor: 150,
        dataVencimento: '2025-03-05',
      })
      expect(itens[1].dataVencimento).toBe('2025-04-05')
      expect(itens[2].dataVencimento).toBe('2025-05-05')
      expect(itens[3].dataVencimento).toBe('2025-06-05')
    })

    it('gera recorrências semanais a cada 7 dias', () => {
      const itens = gerarRecorrenciasReceita({
        descricaoBase: 'Aulas Particulares',
        valorPorPeriodo: 80,
        frequencia: 'semanal',
        dataInicio: '2025-02-01',
        quantidadeRepeticoes: 3,
      })

      expect(itens).toHaveLength(3)
      expect(itens[0].dataVencimento).toBe('2025-02-01')
      expect(itens[1].dataVencimento).toBe('2025-02-08')
      expect(itens[2].dataVencimento).toBe('2025-02-15')
    })

    it('gera recorrências quinzenais a cada 15 dias', () => {
      const itens = gerarRecorrenciasReceita({
        descricaoBase: 'Consultoria',
        valorPorPeriodo: 500,
        frequencia: 'quinzenal',
        dataInicio: '2025-02-01',
        quantidadeRepeticoes: 3,
      })

      expect(itens).toHaveLength(3)
      expect(itens[0].dataVencimento).toBe('2025-02-01')
      expect(itens[1].dataVencimento).toBe('2025-02-16')
      expect(itens[2].dataVencimento).toBe('2025-03-03')
    })

    it('gera recorrências personalizadas a cada X dias', () => {
      const itens = gerarRecorrenciasReceita({
        descricaoBase: 'Plano 10 Dias',
        valorPorPeriodo: 200,
        frequencia: 'dias',
        intervaloPersonalizadoDias: 10,
        dataInicio: '2025-01-01',
        quantidadeRepeticoes: 3,
      })

      expect(itens).toHaveLength(3)
      expect(itens[0].dataVencimento).toBe('2025-01-01')
      expect(itens[1].dataVencimento).toBe('2025-01-11')
      expect(itens[2].dataVencimento).toBe('2025-01-21')
    })
  })
})
