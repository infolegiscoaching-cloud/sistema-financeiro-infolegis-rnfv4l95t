import { describe, it, expect } from 'vitest'
import {
  calcularRankingInadimplencia,
  isContaReceberInadimplente,
  gerarChaveDevedor,
  calcularDiasAtraso,
  tituloAtendeFiltroPeriodo,
} from './rankingInadimplencia'
import type { ContaReceber } from '@/types/financeiro'

describe('Cálculos da Análise de Inadimplência e Ranking de Devedores', () => {
  // Data base fixada para testes: 2026-10-15
  const dataBaseFixa = new Date(2026, 9, 15, 12, 0, 0) // 15 de Outubro de 2026

  const criarContaMock = (dados: {
    id: string
    descricao?: string
    vencimento: string
    valor: number
    saldoRestante?: number | null
    status?: string
    clienteId?: string
    clienteNome?: string
    clienteDoc?: string
    origemVale?: boolean
    tipoLancamento?: string
  }): ContaReceber =>
    ({
      id: dados.id,
      descricao: dados.descricao || `Conta ${dados.id}`,
      data_vencimento: dados.vencimento,
      valor: dados.valor,
      saldo_restante: dados.saldoRestante ?? null,
      status: dados.status || 'pendente',
      cliente: dados.clienteId,
      origem_vale: dados.origemVale,
      tipo_lancamento: dados.tipoLancamento,
      expand: {
        cliente: dados.clienteNome
          ? {
              id: dados.clienteId || `cli_${dados.id}`,
              nome: dados.clienteNome,
              cpf_cnpj: dados.clienteDoc,
              tipo: dados.clienteDoc && dados.clienteDoc.length > 14 ? 'pj' : 'pf',
            }
          : undefined,
      },
    }) as unknown as ContaReceber

  describe('isContaReceberInadimplente', () => {
    it('retorna true para conta pendente com vencimento no passado e saldo > 0', () => {
      const conta = criarContaMock({
        id: '1',
        vencimento: '2026-10-10', // 5 dias atrás
        valor: 500,
      })
      expect(isContaReceberInadimplente(conta, dataBaseFixa)).toBe(true)
    })

    it('retorna false para conta recebida / paga', () => {
      const conta = criarContaMock({
        id: '2',
        vencimento: '2026-10-10',
        valor: 500,
        status: 'recebido',
      })
      expect(isContaReceberInadimplente(conta, dataBaseFixa)).toBe(false)
    })

    it('retorna false para conta cancelada ou renegociada', () => {
      const contaCancelada = criarContaMock({
        id: '3',
        vencimento: '2026-10-10',
        valor: 500,
        status: 'cancelado',
      })
      const contaReneg = criarContaMock({
        id: '4',
        vencimento: '2026-10-10',
        valor: 500,
        status: 'renegociada',
      })
      expect(isContaReceberInadimplente(contaCancelada, dataBaseFixa)).toBe(false)
      expect(isContaReceberInadimplente(contaReneg, dataBaseFixa)).toBe(false)
    })

    it('retorna false para conta que vence hoje ou no futuro (não está vencida)', () => {
      const contaHoje = criarContaMock({
        id: '5',
        vencimento: '2026-10-15', // hoje
        valor: 500,
      })
      const contaFutura = criarContaMock({
        id: '6',
        vencimento: '2026-10-20', // futuro
        valor: 500,
      })
      expect(isContaReceberInadimplente(contaHoje, dataBaseFixa)).toBe(false)
      expect(isContaReceberInadimplente(contaFutura, dataBaseFixa)).toBe(false)
    })

    it('retorna false para vales e adiantamentos operacionais', () => {
      const vale1 = criarContaMock({
        id: '7',
        vencimento: '2026-10-10',
        valor: 500,
        origemVale: true,
      })
      const vale2 = criarContaMock({
        id: '8',
        vencimento: '2026-10-10',
        valor: 500,
        tipoLancamento: 'estorno_vale',
      })
      expect(isContaReceberInadimplente(vale1, dataBaseFixa)).toBe(false)
      expect(isContaReceberInadimplente(vale2, dataBaseFixa)).toBe(false)
    })

    it('retorna false se saldo_restante for zero (já quitado parcialmente por completo)', () => {
      const conta = criarContaMock({
        id: '9',
        vencimento: '2026-10-10',
        valor: 500,
        saldoRestante: 0,
      })
      expect(isContaReceberInadimplente(conta, dataBaseFixa)).toBe(false)
    })
  })

  describe('gerarChaveDevedor', () => {
    it('agrupa pelo CPF/CNPJ quando disponível', () => {
      const chave1 = gerarChaveDevedor('Fulano Silva', '123.456.789-00', 'cli_1')
      const chave2 = gerarChaveDevedor('Fulano S.', '12345678900', 'cli_2')
      expect(chave1).toBe('doc_12345678900')
      expect(chave2).toBe(chave1)
    })

    it('agrupa pelo clienteId quando sem documento', () => {
      const chave = gerarChaveDevedor('Beltrano', '', 'cli_999')
      expect(chave).toBe('cli_999')
    })

    it('faz fallback para o nome normalizado quando sem documento e sem ID', () => {
      const chave = gerarChaveDevedor('  Cicrano de Oliveira  ')
      expect(chave).toBe('nome_cicrano de oliveira')
    })
  })

  describe('calcularDiasAtraso', () => {
    it('calcula dias de atraso com precisão', () => {
      expect(calcularDiasAtraso('2026-10-14', dataBaseFixa)).toBe(1)
      expect(calcularDiasAtraso('2026-10-05', dataBaseFixa)).toBe(10)
      expect(calcularDiasAtraso('2026-09-15', dataBaseFixa)).toBe(30)
      expect(calcularDiasAtraso('2026-10-15', dataBaseFixa)).toBe(0)
    })
  })

  describe('tituloAtendeFiltroPeriodo', () => {
    it('filtra corretamente pelos últimos 30 dias', () => {
      // 2026-10-15:
      // 2026-10-05 -> 10 dias de atraso (dentro de 30)
      // 2026-08-01 -> 75 dias de atraso (fora de 30)
      expect(
        tituloAtendeFiltroPeriodo('2026-10-05', {
          periodo: '30d',
          dataBase: dataBaseFixa,
        }),
      ).toBe(true)
      expect(
        tituloAtendeFiltroPeriodo('2026-08-01', {
          periodo: '30d',
          dataBase: dataBaseFixa,
        }),
      ).toBe(false)
    })

    it('filtra corretamente por intervalo customizado', () => {
      const opt = {
        periodo: 'custom' as const,
        dataInicio: '2026-09-01',
        dataFim: '2026-09-30',
        dataBase: dataBaseFixa,
      }
      expect(tituloAtendeFiltroPeriodo('2026-09-15', opt)).toBe(true)
      expect(tituloAtendeFiltroPeriodo('2026-10-05', opt)).toBe(false)
      expect(tituloAtendeFiltroPeriodo('2026-08-15', opt)).toBe(false)
    })
  })

  describe('calcularRankingInadimplencia', () => {
    it('ordena pelos mais antigos em atraso primeiro e calcula o peso no caixa', () => {
      // Devedor A: vencimento há 100 dias (2026-07-07), deve R$ 2.000
      const c1 = criarContaMock({
        id: 'c1',
        vencimento: '2026-07-07',
        valor: 2000,
        clienteNome: 'Empresa Alfa Ltda',
        clienteDoc: '11.222.333/0001-44',
      })

      // Devedor B: 2 títulos (vencimento há 10 dias e há 50 dias), deve R$ 3.000 total
      // Vencimento mais antigo: 50 dias (2026-08-26)
      const c2 = criarContaMock({
        id: 'c2',
        vencimento: '2026-08-26', // ~50 dias
        valor: 2000,
        clienteNome: 'Beta Comércio',
        clienteDoc: '22.333.444/0001-55',
      })
      const c3 = criarContaMock({
        id: 'c3',
        vencimento: '2026-10-05', // 10 dias
        valor: 1000,
        clienteNome: 'Beta Comércio',
        clienteDoc: '22.333.444/0001-55',
      })

      // Devedor C: vencimento há 5 dias (2026-10-10), deve R$ 5.000 (maior valor, mas menos antigo)
      const c4 = criarContaMock({
        id: 'c4',
        vencimento: '2026-10-10', // 5 dias
        valor: 5000,
        clienteNome: 'Gama Serviços',
        clienteDoc: '33.444.555/0001-66',
      })

      const resultado = calcularRankingInadimplencia([c1, c2, c3, c4], {
        periodo: 'todos',
        dataBase: dataBaseFixa,
      })

      expect(resultado.quantidadeDevedores).toBe(3)
      expect(resultado.quantidadeTotalTitulosVencidos).toBe(4)
      expect(resultado.totalInadimplente).toBe(10000) // 2000 + 3000 + 5000

      // ORDENAÇÃO: Mais antigo primeiro!
      // 1º Alfa (100 dias)
      // 2º Beta (50 dias)
      // 3º Gama (5 dias)
      expect(resultado.ranking[0].nome).toBe('Empresa Alfa Ltda')
      expect(resultado.ranking[0].maiorDiasAtraso).toBe(100)
      expect(resultado.ranking[0].valorVencido).toBe(2000)
      expect(resultado.ranking[0].pesoPercentual).toBe(20) // 2000 / 10000 = 20%
      expect(resultado.ranking[0].quantidadeTitulosVencidos).toBe(1)

      expect(resultado.ranking[1].nome).toBe('Beta Comércio')
      expect(resultado.ranking[1].maiorDiasAtraso).toBe(50)
      expect(resultado.ranking[1].valorVencido).toBe(3000)
      expect(resultado.ranking[1].pesoPercentual).toBe(30) // 3000 / 10000 = 30%
      expect(resultado.ranking[1].quantidadeTitulosVencidos).toBe(2)

      expect(resultado.ranking[2].nome).toBe('Gama Serviços')
      expect(resultado.ranking[2].maiorDiasAtraso).toBe(5)
      expect(resultado.ranking[2].valorVencido).toBe(5000)
      expect(resultado.ranking[2].pesoPercentual).toBe(50) // 5000 / 10000 = 50%
      expect(resultado.ranking[2].quantidadeTitulosVencidos).toBe(1)
    })

    it('respeita baixas parciais usando saldo_restante', () => {
      const c = criarContaMock({
        id: 'cp1',
        vencimento: '2026-10-01',
        valor: 1000,
        saldoRestante: 350, // baixou 650
        clienteNome: 'Cliente Parcial',
        clienteDoc: '999.888.777-66',
      })

      const resultado = calcularRankingInadimplencia([c], {
        periodo: 'todos',
        dataBase: dataBaseFixa,
      })

      expect(resultado.totalInadimplente).toBe(350)
      expect(resultado.ranking[0].valorVencido).toBe(350)
      expect(resultado.ranking[0].titulosVencidos[0].valorPendente).toBe(350)
      expect(resultado.ranking[0].titulosVencidos[0].valorOriginal).toBe(1000)
    })

    it('ignora títulos fora do filtro de período', () => {
      const cAntiga = criarContaMock({
        id: 'c_antiga',
        vencimento: '2026-06-01', // atraso de mais de 120 dias
        valor: 2000,
        clienteNome: 'Cliente Antigão',
        clienteDoc: '111.222.333-44',
      })
      const cRecente = criarContaMock({
        id: 'c_recente',
        vencimento: '2026-10-01', // 14 dias de atraso
        valor: 800,
        clienteNome: 'Cliente Recente',
        clienteDoc: '555.666.777-88',
      })

      // Filtrando últimos 30 dias
      const resultado30d = calcularRankingInadimplencia([cAntiga, cRecente], {
        periodo: '30d',
        dataBase: dataBaseFixa,
      })

      expect(resultado30d.quantidadeDevedores).toBe(1)
      expect(resultado30d.ranking[0].nome).toBe('Cliente Recente')
      expect(resultado30d.totalInadimplente).toBe(800)
      expect(resultado30d.ranking[0].pesoPercentual).toBe(100)
    })
  })
})
