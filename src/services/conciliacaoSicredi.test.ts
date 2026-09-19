import { describe, it, expect } from 'vitest'
import {
  extrairSequenciasNumericas,
  extrairTrechoNumericoPrincipal,
  calcularSimilaridadeDice,
  parseValorExtrato,
  parseExtratoSicredi,
  avaliarMatch,
  conciliarExtratoComContas,
  LancamentoSicredi,
} from './conciliacaoSicredi'
import type { ContaReceber } from '@/types/financeiro'

describe('conciliacaoSicredi — extração e utilitários', () => {
  it('extrairSequenciasNumericas extrai tokens de 3 ou mais dígitos', () => {
    const tokens = extrairSequenciasNumericas('INGLES 26/102007 Boleto 00190')
    expect(tokens).toContain('102007')
    expect(tokens).toContain('00190')
    expect(tokens).toContain('190') // versão sem zeros à esquerda
    expect(tokens).not.toContain('26') // tem menos de 3 dígitos
  })

  it('extrairTrechoNumericoPrincipal obtém o número chave para comparação', () => {
    expect(extrairTrechoNumericoPrincipal('INGLES 26/102007')).toBe('102007')
    expect(extrairTrechoNumericoPrincipal('102007')).toBe('102007')
    expect(extrairTrechoNumericoPrincipal('INFO 361')).toBe('361')
    expect(extrairTrechoNumericoPrincipal('CONT 2026197')).toBe('2026197')
    expect(extrairTrechoNumericoPrincipal('26/102007')).toBe('102007')
  })

  it('calcularSimilaridadeDice calcula proximidade textual', () => {
    const simExata = calcularSimilaridadeDice('CLEITON FRUTUOSO', 'Cleiton Frutuoso')
    expect(simExata).toBe(1)

    const simAlta = calcularSimilaridadeDice('ISABELA DA SILVA', 'ISABELA SILVA')
    expect(simAlta).toBeGreaterThan(0.7)

    const simBaixa = calcularSimilaridadeDice('CURSO INGLES', 'SERVICOS CONTABEIS')
    expect(simBaixa).toBeLessThan(0.3)
  })

  it('parseValorExtrato faz o parsing correto de formatos brasileiros', () => {
    expect(parseValorExtrato('378,00')).toBe(378.0)
    expect(parseValorExtrato('R$ 1.250,50')).toBe(1250.5)
    expect(parseValorExtrato('69,90')).toBe(69.9)
    expect(parseValorExtrato('0,00')).toBe(0.0)
  })
})

describe('conciliacaoSicredi — parser de extrato', () => {
  it('faz parse de tabela Markdown típica de extrato/relatório Sicredi', () => {
    const markdownSicredi = `
# BANCO COOPERATIVO SICREDI
Extrato de Conta Corrente - Período 01/09/2026 a 30/09/2026

| Data | Lançamento | Nº Doc | Valor |
| --- | --- | --- | --- |
| 15/09/2026 | LIQ. TITULO COBRANCA | 102007 | 378,00 C |
| 15/09/2026 | PIX RECEBIDO JOAO SILVA | 987654 | 112,14 C |
| 16/09/2026 | TARIFA BANCARIA | 000123 | 4,50 D |
| 16/09/2026 | LIQ COB ELETRONICA ALUNO MARCOS | 361 | 399,00 C |
`
    const lancamentos = parseExtratoSicredi(markdownSicredi)
    expect(lancamentos.length).toBe(3) // 3 créditos (a tarifa de débito é ignorada)

    expect(lancamentos[0].data).toBe('2026-09-15')
    expect(lancamentos[0].numeroDocumento).toBe('102007')
    expect(lancamentos[0].valor).toBe(378.0)

    expect(lancamentos[1].data).toBe('2026-09-15')
    expect(lancamentos[1].valor).toBe(112.14)

    expect(lancamentos[2].data).toBe('2026-09-16')
    expect(lancamentos[2].numeroDocumento).toBe('361')
    expect(lancamentos[2].valor).toBe(399.0)
  })

  it('faz parse de linhas de texto corrido sem tabela Markdown', () => {
    const texto = `
15/09/2026 LIQ. TITULO COBRANCA 102007 R$ 378,00 C
16/09/2026 REGULARIZACAO DOC 2026197 200,00 C
`
    const lancamentos = parseExtratoSicredi(texto)
    expect(lancamentos.length).toBe(2)
    expect(lancamentos[0].data).toBe('2026-09-15')
    expect(lancamentos[0].numeroDocumento).toBe('102007')
    expect(lancamentos[0].valor).toBe(378.0)
  })
})

describe('conciliacaoSicredi — motor de conciliação em 2 níveis', () => {
  const contaNova: ContaReceber = {
    id: 'conta_1',
    collectionId: 'pbc_contas_receber',
    collectionName: 'contas_receber',
    descricao: 'PARCELA INGLÊS',
    valor: 378.0,
    data_vencimento: '2026-09-15 12:00:00.000Z',
    numero_documento: 'INGLES 26/102007',
    status: 'pendente',
    setor: 'cursos_treinamentos',
    created: '2026-09-01',
    updated: '2026-09-01',
    origem: 'Curso de Inglês',
  }

  const contaAntigaSemelhante: ContaReceber = {
    id: 'conta_2',
    collectionId: 'pbc_contas_receber',
    collectionName: 'contas_receber',
    descricao: 'MENSALIDADE ALUNO MARCOS VINICIUS',
    valor: 399.0,
    data_vencimento: '2026-09-16 12:00:00.000Z',
    numero_documento: 'BOL-MARCOS-361-A',
    status: 'pendente',
    setor: 'cursos_treinamentos',
    created: '2026-09-01',
    updated: '2026-09-01',
    origem: 'Curso de Inglês',
    expand: {
      cliente: {
        id: 'cli_marcos',
        collectionId: 'pbc_clientes',
        collectionName: 'clientes',
        nome: 'Marcos Vinicius da Silva',
        tipo: 'pf',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
    },
  }

  const contaDiferente: ContaReceber = {
    id: 'conta_3',
    collectionId: 'pbc_contas_receber',
    collectionName: 'contas_receber',
    descricao: 'SERVICOS CONTABEIS EMPRESA XYZ',
    valor: 1500.0,
    data_vencimento: '2026-09-30 12:00:00.000Z',
    numero_documento: 'CONT 888999',
    status: 'pendente',
    setor: 'contabil',
    origem: 'Serviços Contábeis',
    created: '2026-09-01',
    updated: '2026-09-01',
  }

  it('1) Casamento EXATO do trecho numérico para boletos novos ("102007" ↔ "INGLES 26/102007") -> forte', () => {
    const lancamento: LancamentoSicredi = {
      id: 'l1',
      linhaOriginal: '15/09/2026 LIQ. TITULO 102007 378,00 C',
      data: '2026-09-15',
      dataOriginal: '15/09/2026',
      descricao: 'LIQ. TITULO COBRANCA',
      numeroDocumento: '102007',
      valor: 378.0,
      sequenciasNumericas: ['102007'],
    }

    const match = avaliarMatch(lancamento, contaNova)
    expect(match.tipo).toBe('exato')
    expect(match.nivel).toBe('forte')
    expect(match.score).toBeGreaterThanOrEqual(95)
    expect(match.motivos.some((m) => m.includes('Trecho numérico do boleto idêntico'))).toBe(true)
  })

  it('2) Conciliação por SEMELHANÇA para boletos antigos com sobreposição numérica e texto -> pontuando forte', () => {
    const lancamentoSemelhante: LancamentoSicredi = {
      id: 'l2',
      linhaOriginal: '16/09/2026 RECEBIMENTO MARCOS VINICIUS 399,00 C',
      data: '2026-09-16',
      dataOriginal: '16/09/2026',
      descricao: 'RECEBIMENTO MARCOS VINICIUS REF 361',
      numeroDocumento: '',
      valor: 399.0,
      sequenciasNumericas: ['361'],
    }

    const match = avaliarMatch(lancamentoSemelhante, contaAntigaSemelhante)
    expect(match.tipo).toBe('semelhanca')
    expect(match.nivel).toBe('forte')
    expect(match.score).toBeGreaterThanOrEqual(65)
    expect(match.sequenciasCoincidentes).toContain('361')
  })

  it('3) Tolerância de valor e identificação de casamento duvidoso quando há divergência de valor ou texto parcial', () => {
    const lancamentoDuvidoso: LancamentoSicredi = {
      id: 'l3',
      linhaOriginal: '16/09/2026 PAGTO CURSO MARCOS 395,00 C',
      data: '2026-09-16',
      descricao: 'PAGTO MARCOS',
      numeroDocumento: '',
      valor: 395.0, // R$ 4 de diferença (fora da tolerância normal de tarifa)
      dataOriginal: '16/09/2026',
      sequenciasNumericas: [],
    }

    const match = avaliarMatch(lancamentoDuvidoso, contaAntigaSemelhante)
    expect(match.nivel).toBe('duvidoso')
    expect(match.score).toBeLessThan(65)
    expect(match.score).toBeGreaterThanOrEqual(30)
  })

  it('4) Caso de lançamento sem correspondência nenhuma com as contas cadastradas', () => {
    const lancamentoDesconhecido: LancamentoSicredi = {
      id: 'l_desconhecido',
      linhaOriginal: '20/09/2026 CREDITO AVULSO TED 50,00 C',
      data: '2026-09-20',
      dataOriginal: '20/09/2026',
      descricao: 'CREDITO AVULSO DE TERCEIRO DESCONHECIDO',
      numeroDocumento: '9999999',
      valor: 50.0,
      sequenciasNumericas: ['9999999'],
    }

    const contas = [contaNova, contaAntigaSemelhante, contaDiferente]
    const resultado = conciliarExtratoComContas([lancamentoDesconhecido], contas)

    expect(resultado.length).toBe(1)
    expect(resultado[0].contaSugerida).toBeNull()
    expect(resultado[0].statusConferencia).toBe('pendente')
  })

  it('5) conciliarExtratoComContas pré-marca fortes como aceitos e duvidosos como pendentes', () => {
    const lancExato: LancamentoSicredi = {
      id: 'l1',
      linhaOriginal: '15/09/2026 LIQ 102007',
      data: '2026-09-15',
      dataOriginal: '15/09/2026',
      descricao: 'LIQ. TITULO',
      numeroDocumento: '102007',
      valor: 378.0,
      sequenciasNumericas: ['102007'],
    }

    const lancDuvidoso: LancamentoSicredi = {
      id: 'l2',
      linhaOriginal: '16/09/2026 PAGTO MARCOS 395,00 C',
      data: '2026-09-16',
      dataOriginal: '16/09/2026',
      descricao: 'PAGTO MARCOS',
      numeroDocumento: '',
      valor: 395.0,
      sequenciasNumericas: [],
    }

    const lancSemMatch: LancamentoSicredi = {
      id: 'l3',
      linhaOriginal: '20/09/2026 AVULSO 50,00',
      data: '2026-09-20',
      dataOriginal: '20/09/2026',
      descricao: 'TED AVULSA DESCONHECIDA',
      numeroDocumento: '',
      valor: 50.0,
      sequenciasNumericas: [],
    }

    const contas = [contaNova, contaAntigaSemelhante, contaDiferente]
    const resultado = conciliarExtratoComContas([lancExato, lancDuvidoso, lancSemMatch], contas)

    expect(resultado.length).toBe(3)

    // O exato deve estar casado com contaNova e pré-marcado como 'aceito'
    expect(resultado[0].contaSugerida?.id).toBe(contaNova.id)
    expect(resultado[0].matchInfo?.nivel).toBe('forte')
    expect(resultado[0].statusConferencia).toBe('aceito')

    // O duvidoso deve estar com matchInfo duvidoso e statusConferencia 'pendente'
    expect(resultado[1].matchInfo?.nivel).toBe('duvidoso')
    expect(resultado[1].statusConferencia).toBe('pendente')

    // O sem correspondência deve ter contaSugerida null
    expect(resultado[2].contaSugerida).toBeNull()
    expect(resultado[2].statusConferencia).toBe('pendente')
  })
})
