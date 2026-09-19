import { describe, it, expect } from 'vitest'
import {
  extrairSequenciasNumericas,
  extrairTrechoNumericoPrincipal,
  extrairSequenciaNossoNumero,
  decomporNumeroDocSicredi,
  normalizarPrefixoHistorico,
  extrairTotaisRelatorioSicredi,
  parseExtratoSicredi,
  parseExtratoSicrediCompleto,
  calcularSimilaridadeDice,
  parseValorExtrato,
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

  it('decomporNumeroDocSicredi separa prefixo alfabético e sequencial numérico', () => {
    expect(decomporNumeroDocSicredi('INGLES2950')).toEqual({ prefixo: 'INGLES', numero: '2950' })
    expect(decomporNumeroDocSicredi('ADM2026006')).toEqual({ prefixo: 'ADM', numero: '2026006' })
    expect(decomporNumeroDocSicredi('TR248')).toEqual({ prefixo: 'TR', numero: '248' })
    expect(decomporNumeroDocSicredi('INFORM361')).toEqual({ prefixo: 'INFORM', numero: '361' })
    expect(decomporNumeroDocSicredi('2026197')).toEqual({ prefixo: '', numero: '2026197' })
  })

  it('normalizarPrefixoHistorico trata equivalências antigas (INFORM->INFO, TR->TREIN)', () => {
    expect(normalizarPrefixoHistorico('INFORM')).toBe('INFO')
    expect(normalizarPrefixoHistorico('TR')).toBe('TREIN')
    expect(normalizarPrefixoHistorico('INGLES')).toBe('INGLES')
    expect(normalizarPrefixoHistorico('ADM')).toBe('ADM')
  })

  it('extrairSequenciaNossoNumero extrai o trecho numérico essencial', () => {
    expect(extrairSequenciaNossoNumero('26/100107-7')).toBe('100107')
    expect(extrairSequenciaNossoNumero('26/102019-5')).toBe('102019')
    expect(extrairSequenciaNossoNumero('26/102041-1')).toBe('102041')
  })
})

describe('conciliacaoSicredi — FIXTURE REAL: 19 boletos do PDF (relatorioTitulos)', () => {
  const fixturePdfReal = `
Cooperativa: 0911
Conta Corrente: 044281
Impresso em 19/09/2026 13:58:17
Relatório de Boletos
Dados Referentes ao período de:11/09/2026 a 18/09/2026
Consulta Por:Data de Liquidação
Carteira:Todas
Situação do Boleto: Liquidado
Quantidade de Boletos:19
Valor Total R$:4.827,51
Valor Total Liquidação R$:4.606,00
SIMPLES INGLES2950 26/100107-7 JULINDA ANGELICA DOS SANTOS 15/09/2026 14/09/2026 325,00 276,25 LIQUIDADO PIX
SIMPLES INGLES2673 26/100136-0 ROSIMERI DA CRUZ FARIA 10/09/2026 11/09/2026 378,00 389,45 LIQUIDADO
COMPE
SIMPLES INGLES2728 26/100191-3 WILCELENE PEREIRA FRANCA
SOARES 15/09/2026 15/09/2026 399,00 359,00 LIQUIDADO PIX
SIMPLES INGLES2739 26/100214-6 REGIANE ZIGART 15/08/2026 15/09/2026 325,00 337,77 LIQUIDADO
COMPE
SIMPLES INGLES2926 26/100439-4 GENARUSE PORTELA 15/09/2026 14/09/2026 399,00 359,00 LIQUIDADO
COMPE
SIMPLES INGLES3043 26/100566-8 HUMBERTO LUIZ BISOGNIN 15/09/2026 14/09/2026 399,00 359,00 LIQUIDADO PIX
SIMPLES INGLES3139 26/100676-1 VALERIA ZENI 16/09/2026 16/09/2026 378,00 340,00 LIQUIDADO
COMPE
SIMPLES TR248 26/101013-0 TEILA MARIA RODOLPHO FERREIRA 10/09/2026 18/09/2026 89,90 92,80 LIQUIDADO PIX
Beneficiário
0911 - 50 - 007299 - CLEITON DA SILVA FRUTUOSO
Cart. Nº Doc Nosso Nº Pagador Data
Vencimento Data Liquidação Valor (R$) Liquidação (R$) Situação
(página 2:)
SIMPLES TR282 26/101167-6 PATRICIA BARRETOS PRETE 20/09/2026 16/09/2026 69,90 69,90 LIQUIDADO
COMPE
SIMPLES ADM2026006 26/101185-4 DIANIFFER MARTINS CAPELLESSO 15/09/2026 17/09/2026 239,90 247,23 LIQUIDADO PIX
SIMPLES INGLES3446 26/101516-7 HUMBERTO LUIZ BISOGNIN 15/09/2026 14/09/2026 115,00 115,00 LIQUIDADO PIX
SIMPLES TR369 26/101714-3 MARMORARIA SIDROLANDIA 10/09/2026 11/09/2026 296,67 305,65 LIQUIDADO
COMPE
SIMPLES INGLES3494 26/101763-1 EDUARDA PUERTA PEREIRA 10/09/2026 11/09/2026 115,00 118,48 LIQUIDADO PIX
SIMPLES INFORM361 26/102019-5 MARCIA DE CASTRO ORTEGA 15/09/2026 14/09/2026 112,14 112,14 LIQUIDADO
COMPE
SIMPLES 2026197 26/102041-1 LUCILENE JARA LOPES ACOSTA 15/09/2026 15/09/2026 200,00 200,00 LIQUIDADO PIX
SIMPLES INGLES3626 26/102073-0 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 378,00 350,71 LIQUIDADO PIX
SIMPLES INGLES3630 26/102077-2 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 115,00 118,62 LIQUIDADO PIX
SIMPLES INGLES3646 26/102203-1 DENILSA MUNIZ FRANCO 15/09/2026 14/09/2026 378,00 340,00 LIQUIDADO PIX
SIMPLES INGLES3650 26/102207-4 DENILSA MUNIZ FRANCO 15/09/2026 14/09/2026 115,00 115,00 LIQUIDADO PIX
`

  it('extrai exatamente 19 lançamentos do texto real do PDF', () => {
    const lancamentos = parseExtratoSicredi(fixturePdfReal)
    expect(lancamentos.length).toBe(19)
  })

  it('extrai totais do cabeçalho com fidelidade (qtd=19, somaNominal=4827.51, somaLiquidacao=4606.00)', () => {
    const resultado = parseExtratoSicrediCompleto(fixturePdfReal)
    expect(resultado.totaisRelatorio.quantidadeBoletosEsperada).toBe(19)
    expect(resultado.totaisRelatorio.valorTotalEsperado).toBe(4827.51)
    expect(resultado.totaisRelatorio.valorTotalLiquidacaoEsperado).toBe(4606.0)

    // Soma calculada dos 19 lançamentos
    const somaLiquidacao = resultado.lancamentos.reduce((acc, l) => acc + l.valorLiquidado, 0)
    const somaNominal = resultado.lancamentos.reduce((acc, l) => acc + l.valor, 0)

    expect(resultado.lancamentos.length).toBe(19)
    expect(Number(somaLiquidacao.toFixed(2))).toBe(4606.0)
    expect(Number(somaNominal.toFixed(2))).toBe(4827.51)
  })

  it('utiliza a Data de Liquidação como a data da baixa', () => {
    const lancamentos = parseExtratoSicredi(fixturePdfReal)
    // 1º item: JULINDA ANGELICA DOS SANTOS - Vencimento 15/09/2026, Liquidação 14/09/2026
    const julinda = lancamentos.find((l) => l.pagador.includes('JULINDA'))
    expect(julinda).toBeDefined()
    expect(julinda?.data).toBe('2026-09-14') // Liquidação
    expect(julinda?.dataVencimento).toBe('2026-09-15') // Vencimento
    expect(julinda?.valor).toBe(325.0) // Nominal
    expect(julinda?.valorLiquidado).toBe(276.25) // Liquidado
    expect(julinda?.numeroDocumento).toBe('INGLES2950')
    expect(julinda?.nossoNumero).toBe('26/100107-7')
    expect(julinda?.sequenciaNossoNumero).toBe('100107')
    expect(julinda?.prefixoDoc).toBe('INGLES')
    expect(julinda?.sufixoNumeroDoc).toBe('2950')
  })

  it('re-monta linhas quebradas no pagador ("WILCELENE PEREIRA FRANCA \\n SOARES")', () => {
    const lancamentos = parseExtratoSicredi(fixturePdfReal)
    const wilcelene = lancamentos.find((l) => l.pagador.includes('WILCELENE'))
    expect(wilcelene).toBeDefined()
    expect(wilcelene?.pagador).toBe('WILCELENE PEREIRA FRANCA SOARES')
    expect(wilcelene?.nossoNumero).toBe('26/100191-3')
    expect(wilcelene?.valorLiquidado).toBe(359.0)
  })

  it('re-monta situações quebradas em linha seguinte ("LIQUIDADO \\n COMPE")', () => {
    const lancamentos = parseExtratoSicredi(fixturePdfReal)
    const rosimeri = lancamentos.find((l) => l.pagador.includes('ROSIMERI'))
    expect(rosimeri).toBeDefined()
    expect(rosimeri?.situacao).toBe('LIQUIDADO COMPE')
    expect(rosimeri?.valorLiquidado).toBe(389.45)
  })

  it('concilia casos de nomenclaturas antigas (INFORM361, TR248, 2026197) por semelhança', () => {
    const lancamentos = parseExtratoSicredi(fixturePdfReal)

    const contaInform: ContaReceber = {
      id: 'conta_inform_361',
      collectionId: 'pbc_contas_receber',
      collectionName: 'contas_receber',
      descricao: 'CURSO DE INFORMÁTICA - MENSALIDADE',
      curso: 'Curso de Informática',
      setor: 'cursos_treinamentos',
      origem: 'Curso de Informática',
      valor: 112.14,
      data_vencimento: '2026-09-15 12:00:00.000Z',
      numero_documento: 'INFO 26/102019',
      status: 'pendente',
      created: '2026-09-01',
      updated: '2026-09-01',
      expand: {
        cliente: {
          id: 'cli_marcia',
          collectionId: 'pbc_clientes',
          collectionName: 'clientes',
          nome: 'Marcia de Castro Ortega',
          tipo: 'pf',
          created: '2026-09-01',
          updated: '2026-09-01',
        },
      },
    }

    const contaTrein: ContaReceber = {
      id: 'conta_tr_248',
      collectionId: 'pbc_contas_receber',
      collectionName: 'contas_receber',
      descricao: 'TREINAMENTO PROFISSIONAL TEILA',
      curso: 'Treinamentos',
      setor: 'cursos_treinamentos',
      origem: 'Treinamentos',
      valor: 89.9,
      data_vencimento: '2026-09-10 12:00:00.000Z',
      numero_documento: 'TREIN 26/101013',
      status: 'pendente',
      created: '2026-09-01',
      updated: '2026-09-01',
      expand: {
        cliente: {
          id: 'cli_teila',
          collectionId: 'pbc_clientes',
          collectionName: 'clientes',
          nome: 'Teila Maria Rodolpho Ferreira',
          tipo: 'pf',
          created: '2026-09-01',
          updated: '2026-09-01',
        },
      },
    }

    const contaSemPrefixo: ContaReceber = {
      id: 'conta_lucilene',
      collectionId: 'pbc_contas_receber',
      collectionName: 'contas_receber',
      descricao: 'MENSALIDADE LUCILENE JARA',
      valor: 200.0,
      setor: 'cursos_treinamentos',
      origem: 'Curso de Inglês',
      data_vencimento: '2026-09-15 12:00:00.000Z',
      numero_documento: '26/102041',
      status: 'pendente',
      created: '2026-09-01',
      updated: '2026-09-01',
      expand: {
        cliente: {
          id: 'cli_lucilene',
          collectionId: 'pbc_clientes',
          collectionName: 'clientes',
          nome: 'Lucilene Jara Lopes Acosta',
          tipo: 'pf',
          created: '2026-09-01',
          updated: '2026-09-01',
        },
      },
    }

    const lancMarcia = lancamentos.find((l) => l.pagador.includes('MARCIA DE CASTRO'))!
    const lancTeila = lancamentos.find((l) => l.pagador.includes('TEILA MARIA'))!
    const lancLucilene = lancamentos.find((l) => l.pagador.includes('LUCILENE JARA'))!

    expect(lancMarcia).toBeDefined()
    expect(lancTeila).toBeDefined()
    expect(lancLucilene).toBeDefined()

    // 1) Caso Marcia: INFORM361 26/102019-5 ↔ INFO 26/102019
    const matchMarcia = avaliarMatch(lancMarcia, contaInform)
    expect(matchMarcia.nivel).toBe('forte')
    expect(matchMarcia.score).toBeGreaterThanOrEqual(70)

    // 2) Caso Teila: TR248 26/101013-0 ↔ TREIN 26/101013 (tolerância de juros: 89,90 -> 92,80)
    const matchTeila = avaliarMatch(lancTeila, contaTrein)
    expect(matchTeila.nivel).toBe('forte')
    expect(matchTeila.score).toBeGreaterThanOrEqual(70)

    // 3) Caso Lucilene: 2026197 26/102041-1 ↔ 26/102041
    const matchLucilene = avaliarMatch(lancLucilene, contaSemPrefixo)
    expect(matchLucilene.nivel).toBe('forte')
    expect(matchLucilene.score).toBeGreaterThanOrEqual(70)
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
      pagador: 'LIQ. TITULO COBRANCA',
      numeroDocumento: '102007',
      valor: 378.0,
      valorLiquidado: 378.0,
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
      pagador: 'RECEBIMENTO MARCOS VINICIUS',
      numeroDocumento: '',
      valor: 399.0,
      valorLiquidado: 399.0,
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
      pagador: 'PAGTO MARCOS',
      numeroDocumento: '',
      valor: 395.0, // R$ 4 de diferença
      valorLiquidado: 395.0,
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
      pagador: 'CREDITO AVULSO DE TERCEIRO DESCONHECIDO',
      numeroDocumento: '9999999',
      valor: 50.0,
      valorLiquidado: 50.0,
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
      pagador: 'LIQ. TITULO',
      numeroDocumento: '102007',
      valor: 378.0,
      valorLiquidado: 378.0,
      sequenciasNumericas: ['102007'],
    }

    const lancDuvidoso: LancamentoSicredi = {
      id: 'l2',
      linhaOriginal: '16/09/2026 PAGTO MARCOS 395,00 C',
      data: '2026-09-16',
      dataOriginal: '16/09/2026',
      descricao: 'PAGTO MARCOS',
      pagador: 'PAGTO MARCOS',
      numeroDocumento: '',
      valor: 395.0,
      valorLiquidado: 395.0,
      sequenciasNumericas: [],
    }

    const lancSemMatch: LancamentoSicredi = {
      id: 'l3',
      linhaOriginal: '20/09/2026 AVULSO 50,00',
      data: '2026-09-20',
      dataOriginal: '20/09/2026',
      descricao: 'TED AVULSA DESCONHECIDA',
      pagador: 'TED AVULSA DESCONHECIDA',
      numeroDocumento: '',
      valor: 50.0,
      valorLiquidado: 50.0,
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

  it('6) Conciliação dos 9 boletos específicos com vencimentos em meses distantes (ex: ago/set 2026 vs meses anteriores/posteriores)', () => {
    // Casos reais relatados pelo usuário com numero_documento gravado no banco:
    // INGLES 2739 (venc 15/08/2026), INGLES 3494, INGLES 3626, INGLES 3630, TREIN 369, INGLES 2673, TREIN 248, INGLES 3650, ADM 2026006
    const contas9Reais: ContaReceber[] = [
      {
        id: 'c_2739',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | LUIGI',
        valor: 324.94,
        data_vencimento: '2026-08-15 12:00:00.000Z', // Mês anterior: Agosto/2026
        numero_documento: 'INGLES 2739',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-08-01',
        updated: '2026-08-01',
      },
      {
        id: 'c_3494',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | MARIA VALENTINA',
        valor: 115.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'INGLES 3494',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_3626',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | JOÃO OTÁVIO',
        valor: 378.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'INGLES 3626',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_3630',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | JOÃO OTÁVIO',
        valor: 114.94,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'INGLES 3630',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_369',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'TREINAMENTO CÓDIGO DA INFLUÊNCIA JUL/26 | FERNANDO',
        valor: 296.67,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'TREIN 369',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Treinamentos',
        origem: 'Treinamentos',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_2673',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS',
        valor: 378.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'INGLES 2673',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_248',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'TREINAMENTO CÓDIGO DA INFLUÊNCIA FEV/26',
        valor: 89.9,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        numero_documento: 'TREIN 248',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Treinamentos',
        origem: 'Treinamentos',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_3650',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | MATEUS',
        valor: 115.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        numero_documento: 'INGLES 3650',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
      {
        id: 'c_2026006',
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber',
        descricao: 'PARCELA ADM 2026',
        valor: 239.9,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        numero_documento: 'ADM 2026006',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Assistente Administrativo',
        origem: 'Assistente Administrativo',
        created: '2026-09-01',
        updated: '2026-09-01',
      },
    ]

    // Lançamentos no extrato Sicredi com datas em Setembro/2026 (mesmo que a conta c_2739 seja de Agosto/2026)
    const lancamentosSicredi9: LancamentoSicredi[] = [
      {
        id: 'l_2739',
        linhaOriginal:
          'SIMPLES INGLES2739 26/100214-6 REGIANE ZIGART 15/08/2026 15/09/2026 325,00 337,77 LIQUIDADO COMPE',
        data: '2026-09-15',
        dataOriginal: '15/09/2026',
        dataVencimento: '2026-08-15',
        dataVencimentoOriginal: '15/08/2026',
        descricao: 'REGIANE ZIGART',
        pagador: 'REGIANE ZIGART',
        numeroDocumento: 'INGLES2739',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '2739',
        nossoNumero: '26/100214-6',
        sequenciaNossoNumero: '100214',
        valor: 325.0,
        valorLiquidado: 337.77,
        sequenciasNumericas: ['2739', '100214'],
      },
      {
        id: 'l_3494',
        linhaOriginal:
          'SIMPLES INGLES3494 26/101763-1 EDUARDA PUERTA PEREIRA 10/09/2026 11/09/2026 115,00 118,48 LIQUIDADO PIX',
        data: '2026-09-11',
        dataOriginal: '11/09/2026',
        descricao: 'EDUARDA PUERTA PEREIRA',
        pagador: 'EDUARDA PUERTA PEREIRA',
        numeroDocumento: 'INGLES3494',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '3494',
        nossoNumero: '26/101763-1',
        sequenciaNossoNumero: '101763',
        valor: 115.0,
        valorLiquidado: 118.48,
        sequenciasNumericas: ['3494', '101763'],
      },
      {
        id: 'l_3626',
        linhaOriginal:
          'SIMPLES INGLES3626 26/102073-0 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 378,00 350,71 LIQUIDADO PIX',
        data: '2026-09-15',
        dataOriginal: '15/09/2026',
        descricao: 'ISABELA PUERTA PEREIRA MAIHACK',
        pagador: 'ISABELA PUERTA PEREIRA MAIHACK',
        numeroDocumento: 'INGLES3626',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '3626',
        nossoNumero: '26/102073-0',
        sequenciaNossoNumero: '102073',
        valor: 378.0,
        valorLiquidado: 350.71,
        sequenciasNumericas: ['3626', '102073'],
      },
      {
        id: 'l_3630',
        linhaOriginal:
          'SIMPLES INGLES3630 26/102077-2 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 115,00 118,62 LIQUIDADO PIX',
        data: '2026-09-15',
        dataOriginal: '15/09/2026',
        descricao: 'ISABELA PUERTA PEREIRA MAIHACK',
        pagador: 'ISABELA PUERTA PEREIRA MAIHACK',
        numeroDocumento: 'INGLES3630',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '3630',
        nossoNumero: '26/102077-2',
        sequenciaNossoNumero: '102077',
        valor: 115.0,
        valorLiquidado: 118.62,
        sequenciasNumericas: ['3630', '102077'],
      },
      {
        id: 'l_369',
        linhaOriginal:
          'SIMPLES TR369 26/101714-3 MARMORARIA SIDROLANDIA 10/09/2026 11/09/2026 296,67 305,65 LIQUIDADO COMPE',
        data: '2026-09-11',
        dataOriginal: '11/09/2026',
        descricao: 'MARMORARIA SIDROLANDIA',
        pagador: 'MARMORARIA SIDROLANDIA',
        numeroDocumento: 'TR369',
        prefixoDoc: 'TR',
        sufixoNumeroDoc: '369',
        nossoNumero: '26/101714-3',
        sequenciaNossoNumero: '101714',
        valor: 296.67,
        valorLiquidado: 305.65,
        sequenciasNumericas: ['369', '101714'],
      },
      {
        id: 'l_2673',
        linhaOriginal:
          'SIMPLES INGLES2673 26/100136-0 ROSIMERI DA CRUZ FARIA 10/09/2026 11/09/2026 378,00 389,45 LIQUIDADO COMPE',
        data: '2026-09-11',
        dataOriginal: '11/09/2026',
        descricao: 'ROSIMERI DA CRUZ FARIA',
        pagador: 'ROSIMERI DA CRUZ FARIA',
        numeroDocumento: 'INGLES2673',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '2673',
        nossoNumero: '26/100136-0',
        sequenciaNossoNumero: '100136',
        valor: 378.0,
        valorLiquidado: 389.45,
        sequenciasNumericas: ['2673', '100136'],
      },
      {
        id: 'l_248',
        linhaOriginal:
          'SIMPLES TR248 26/101013-0 TEILA MARIA RODOLPHO FERREIRA 10/09/2026 18/09/2026 89,90 92,80 LIQUIDADO PIX',
        data: '2026-09-18',
        dataOriginal: '18/09/2026',
        descricao: 'TEILA MARIA RODOLPHO FERREIRA',
        pagador: 'TEILA MARIA RODOLPHO FERREIRA',
        numeroDocumento: 'TR248',
        prefixoDoc: 'TR',
        sufixoNumeroDoc: '248',
        nossoNumero: '26/101013-0',
        sequenciaNossoNumero: '101013',
        valor: 89.9,
        valorLiquidado: 92.8,
        sequenciasNumericas: ['248', '101013'],
      },
      {
        id: 'l_3650',
        linhaOriginal:
          'SIMPLES INGLES3650 26/102207-4 DENILSA MUNIZ FRANCO 15/09/2026 14/09/2026 115,00 115,00 LIQUIDADO PIX',
        data: '2026-09-14',
        dataOriginal: '14/09/2026',
        descricao: 'DENILSA MUNIZ FRANCO',
        pagador: 'DENILSA MUNIZ FRANCO',
        numeroDocumento: 'INGLES3650',
        prefixoDoc: 'INGLES',
        sufixoNumeroDoc: '3650',
        nossoNumero: '26/102207-4',
        sequenciaNossoNumero: '102207',
        valor: 115.0,
        valorLiquidado: 115.0,
        sequenciasNumericas: ['3650', '102207'],
      },
      {
        id: 'l_2026006',
        linhaOriginal:
          'SIMPLES ADM2026006 26/101185-4 DIANIFFER MARTINS CAPELLESSO 15/09/2026 17/09/2026 239,90 247,23 LIQUIDADO PIX',
        data: '2026-09-17',
        dataOriginal: '17/09/2026',
        descricao: 'DIANIFFER MARTINS CAPELLESSO',
        pagador: 'DIANIFFER MARTINS CAPELLESSO',
        numeroDocumento: 'ADM2026006',
        prefixoDoc: 'ADM',
        sufixoNumeroDoc: '2026006',
        nossoNumero: '26/101185-4',
        sequenciaNossoNumero: '101185',
        valor: 239.9,
        valorLiquidado: 247.23,
        sequenciasNumericas: ['2026006', '101185'],
      },
    ]

    const resultado = conciliarExtratoComContas(lancamentosSicredi9, contas9Reais)

    expect(resultado.length).toBe(9)

    // Todos os 9 lançamentos devem casar com forte e status aceito
    const mapaCasamentos = new Map<string, string>()
    for (const item of resultado) {
      expect(item.contaSugerida).not.toBeNull()
      expect(item.matchInfo?.nivel).toBe('forte')
      expect(item.statusConferencia).toBe('aceito')
      mapaCasamentos.set(item.lancamento.numeroDocumento, item.contaSugerida!.numero_documento!)
    }

    // Validação específica dos 9 numero_documento
    expect(mapaCasamentos.get('INGLES2739')).toBe('INGLES 2739')
    expect(mapaCasamentos.get('INGLES3494')).toBe('INGLES 3494')
    expect(mapaCasamentos.get('INGLES3626')).toBe('INGLES 3626')
    expect(mapaCasamentos.get('INGLES3630')).toBe('INGLES 3630')
    expect(mapaCasamentos.get('TR369')).toBe('TREIN 369')
    expect(mapaCasamentos.get('INGLES2673')).toBe('INGLES 2673')
    expect(mapaCasamentos.get('TR248')).toBe('TREIN 248')
    expect(mapaCasamentos.get('INGLES3650')).toBe('INGLES 3650')
    expect(mapaCasamentos.get('ADM2026006')).toBe('ADM 2026006')
  })

  it('garante EXCLUSIVIDADE estrita 1-para-1 impedindo casamento duplo com a mesma linha (caso real INGLES 2739 e INGLES 3626)', () => {
    // Cenário do bug reportado:
    // Temos uma linha do extrato de R$ 337,77 referente a INGLES 2739
    // E duas contas pendentes: INGLES 2739 (R$ 324,94) e INGLES 3626 (R$ 378,00)
    // Jamais ambas podem ser casadas com essa mesma única linha de extrato!
    const lancamentoUnico: LancamentoSicredi = {
      id: 'l_2739',
      linhaOriginal:
        'SIMPLES INGLES2739 26/102047-3 CLEIDIANE ALVES CORREA 10/09/2026 17/09/2026 324,94 337,77 LIQUIDADO',
      data: '2026-09-17',
      dataOriginal: '17/09/2026',
      descricao: 'CLEIDIANE ALVES CORREA',
      pagador: 'CLEIDIANE ALVES CORREA',
      numeroDocumento: 'INGLES2739',
      prefixoDoc: 'INGLES',
      sufixoNumeroDoc: '2739',
      nossoNumero: '26/102047-3',
      sequenciaNossoNumero: '102047',
      valor: 324.94,
      valorLiquidado: 337.77,
      sequenciasNumericas: ['2739', '102047'],
    }

    const conta2739: ContaReceber = {
      id: 'cr_2739',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Curso de Inglês - Cleidiane Alves Correa',
      valor: 324.94,
      data_vencimento: '2026-09-10',
      status: 'pendente',
      setor: 'cursos_treinamentos',
      origem: 'Inglês',
      curso: 'Inglês',
      tipo_pagamento: 'boleto',
      numero_documento: 'INGLES 2739',
    }

    const conta3626: ContaReceber = {
      id: 'cr_3626',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Curso de Inglês - Maria Santos',
      valor: 378.0,
      data_vencimento: '2026-09-10',
      status: 'pendente',
      setor: 'cursos_treinamentos',
      origem: 'Inglês',
      curso: 'Inglês',
      tipo_pagamento: 'boleto',
      numero_documento: 'INGLES 3626',
    }

    // Executa a conciliação com 1 único lançamento no extrato e as duas contas pendentes
    const resultado = conciliarExtratoComContas([lancamentoUnico], [conta2739, conta3626])

    expect(resultado.length).toBe(1)
    const item = resultado[0]

    // A linha do extrato deve ser atribuída com exclusividade para INGLES 2739 (melhor score exato)
    expect(item.contaSugerida).not.toBeNull()
    expect(item.contaSugerida!.id).toBe('cr_2739')
    expect(item.contaSugerida!.numero_documento).toBe('INGLES 2739')
    expect(item.statusConferencia).toBe('aceito')

    // Se houver 2 lançamentos no extrato (um de 337,77 e outro de 389,45), cada um casa exclusivamente com a sua conta
    const lancamento3626: LancamentoSicredi = {
      id: 'l_3626',
      linhaOriginal:
        'SIMPLES INGLES3626 26/102068-6 MARIA SANTOS 10/09/2026 17/09/2026 378,00 389,45 LIQUIDADO',
      data: '2026-09-17',
      dataOriginal: '17/09/2026',
      descricao: 'MARIA SANTOS',
      pagador: 'MARIA SANTOS',
      numeroDocumento: 'INGLES3626',
      prefixoDoc: 'INGLES',
      sufixoNumeroDoc: '3626',
      nossoNumero: '26/102068-6',
      sequenciaNossoNumero: '102068',
      valor: 378.0,
      valorLiquidado: 389.45,
      sequenciasNumericas: ['3626', '102068'],
    }

    const resultadoDois = conciliarExtratoComContas(
      [lancamentoUnico, lancamento3626],
      [conta2739, conta3626],
    )
    expect(resultadoDois.length).toBe(2)

    // IDs de contas atribuídas devem ser estritamente únicos
    const contasAtribuidas = resultadoDois.map((it) => it.contaSugerida?.id)
    expect(new Set(contasAtribuidas).size).toBe(2)
    expect(resultadoDois[0].contaSugerida?.id).toBe('cr_2739')
    expect(resultadoDois[1].contaSugerida?.id).toBe('cr_3626')
  })

  it('marca linhas cujas contas já estão com status recebido como "ja_baixado" em vez de "sem correspondência"', () => {
    const lancamentoJaBaixado: LancamentoSicredi = {
      id: 'l_pago',
      linhaOriginal:
        'SIMPLES INGLES3626 26/102068-6 MARIA SANTOS 10/09/2026 17/09/2026 378,00 389,45 LIQUIDADO',
      data: '2026-09-17',
      dataOriginal: '17/09/2026',
      descricao: 'MARIA SANTOS',
      pagador: 'MARIA SANTOS',
      numeroDocumento: 'INGLES3626',
      prefixoDoc: 'INGLES',
      sufixoNumeroDoc: '3626',
      nossoNumero: '26/102068-6',
      sequenciaNossoNumero: '102068',
      valor: 378.0,
      valorLiquidado: 389.45,
      sequenciasNumericas: ['3626', '102068'],
    }

    const lancamentoPendenteNovo: LancamentoSicredi = {
      id: 'l_novo',
      linhaOriginal:
        'SIMPLES INGLES3630 26/102100-3 CARLA SOUZA 10/09/2026 17/09/2026 324,94 337,77 LIQUIDADO',
      data: '2026-09-17',
      dataOriginal: '17/09/2026',
      descricao: 'CARLA SOUZA',
      pagador: 'CARLA SOUZA',
      numeroDocumento: 'INGLES3630',
      prefixoDoc: 'INGLES',
      sufixoNumeroDoc: '3630',
      nossoNumero: '26/102100-3',
      sequenciaNossoNumero: '102100',
      valor: 324.94,
      valorLiquidado: 337.77,
      sequenciasNumericas: ['3630', '102100'],
    }

    const contaJaRecebida: ContaReceber = {
      id: 'cr_ja_paga',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Curso de Inglês - Maria Santos',
      valor: 378.0,
      valor_recebido: 389.45,
      data_vencimento: '2026-09-10',
      data_recebimento: '2026-09-17',
      status: 'recebido',
      setor: 'cursos_treinamentos',
      origem: 'Inglês',
      curso: 'Inglês',
      tipo_pagamento: 'boleto',
      numero_documento: 'INGLES 3626',
    }

    const contaPendente: ContaReceber = {
      id: 'cr_pendente',
      collectionId: 'contas_receber',
      collectionName: 'contas_receber',
      descricao: 'Mensalidade Curso de Inglês - Carla Souza',
      valor: 324.94,
      data_vencimento: '2026-09-10',
      status: 'pendente',
      setor: 'cursos_treinamentos',
      origem: 'Inglês',
      curso: 'Inglês',
      tipo_pagamento: 'boleto',
      numero_documento: 'INGLES 3630',
    }

    // Concilia passando tanto contas pendentes quanto contas já recebidas
    const resultado = conciliarExtratoComContas(
      [lancamentoJaBaixado, lancamentoPendenteNovo],
      [contaPendente],
      undefined,
      [contaJaRecebida],
    )

    expect(resultado.length).toBe(2)

    // O lançamento já baixado deve ter status 'ja_baixado' e jaBaixadoAnteriormente = true
    const itemJaBaixado = resultado[0]
    expect(itemJaBaixado.statusConferencia).toBe('ja_baixado')
    expect(itemJaBaixado.jaBaixadoAnteriormente).toBe(true)
    expect(itemJaBaixado.contaJaBaixada?.id).toBe('cr_ja_paga')

    // O lançamento novo pendente deve casar normalmente com a conta pendente
    const itemNovo = resultado[1]
    expect(itemNovo.statusConferencia).toBe('aceito')
    expect(itemNovo.jaBaixadoAnteriormente).toBe(false)
    expect(itemNovo.contaSugerida?.id).toBe('cr_pendente')
  })

  it('identifica corretamente lançamentos faltantes (sem baixa confirmada) para a lista de conferência', () => {
    const lancamentoSemConta: LancamentoSicredi = {
      id: 'l_desconhecido',
      linhaOriginal:
        'SIMPLES MKT9999 26/999999-0 CLIENTE DESCONHECIDO 10/09/2026 17/09/2026 500,00 500,00 LIQUIDADO',
      data: '2026-09-17',
      dataOriginal: '17/09/2026',
      descricao: 'CLIENTE DESCONHECIDO',
      pagador: 'CLIENTE DESCONHECIDO',
      numeroDocumento: 'MKT9999',
      prefixoDoc: 'MKT',
      sufixoNumeroDoc: '9999',
      nossoNumero: '26/999999-0',
      sequenciaNossoNumero: '999999',
      valor: 500.0,
      valorLiquidado: 500.0,
      sequenciasNumericas: ['9999', '999999'],
    }

    const resultado = conciliarExtratoComContas([lancamentoSemConta], [])
    expect(resultado.length).toBe(1)
    expect(resultado[0].contaSugerida).toBeNull()
    expect(resultado[0].statusConferencia).toBe('pendente')

    // Lançamentos faltantes são aqueles com status diferente de 'aceito' e diferente de 'ja_baixado'
    const faltantes = resultado.filter(
      (it) => it.statusConferencia !== 'aceito' && it.statusConferencia !== 'ja_baixado',
    )
    expect(faltantes.length).toBe(1)
    expect(faltantes[0].lancamento.id).toBe('l_desconhecido')
  })

  it('validação dos 19 boletos pós-limpeza: 18 contas prontas para baixa (casamento forte) + 1 já baixado (TR282) e 0 duvidosas', () => {
    // Texto do relatório do Sicredi com os 19 boletos
    const fixture19 = `
Cooperativa: 0911
Conta Corrente: 044281
Impresso em 19/09/2026 13:58:17
Relatório de Boletos
Dados Referentes ao período de:11/09/2026 a 18/09/2026
Consulta Por:Data de Liquidação
Carteira:Todas
Situação do Boleto: Liquidado
Quantidade de Boletos:19
Valor Total R$:4.827,51
Valor Total Liquidação R$:4.606,00
SIMPLES INGLES2950 26/100107-7 JULINDA ANGELICA DOS SANTOS 15/09/2026 14/09/2026 325,00 276,25 LIQUIDADO PIX
SIMPLES INGLES2673 26/100136-0 ROSIMERI DA CRUZ FARIA 10/09/2026 11/09/2026 378,00 389,45 LIQUIDADO COMPE
SIMPLES INGLES2728 26/100191-3 WILCELENE PEREIRA FRANCA SOARES 15/09/2026 15/09/2026 399,00 359,00 LIQUIDADO PIX
SIMPLES INGLES2739 26/100214-6 REGIANE ZIGART 15/08/2026 15/09/2026 325,00 337,77 LIQUIDADO COMPE
SIMPLES INGLES2926 26/100439-4 GENARUSE PORTELA 15/09/2026 14/09/2026 399,00 359,00 LIQUIDADO COMPE
SIMPLES INGLES3043 26/100566-8 HUMBERTO LUIZ BISOGNIN 15/09/2026 14/09/2026 399,00 359,00 LIQUIDADO PIX
SIMPLES INGLES3139 26/100676-1 VALERIA ZENI 16/09/2026 16/09/2026 378,00 340,00 LIQUIDADO COMPE
SIMPLES TR248 26/101013-0 TEILA MARIA RODOLPHO FERREIRA 10/09/2026 18/09/2026 89,90 92,80 LIQUIDADO PIX
SIMPLES TR282 26/101167-6 PATRICIA BARRETOS PRETE 20/09/2026 16/09/2026 69,90 69,90 LIQUIDADO COMPE
SIMPLES ADM2026006 26/101185-4 DIANIFFER MARTINS CAPELLESSO 15/09/2026 17/09/2026 239,90 247,23 LIQUIDADO PIX
SIMPLES INGLES3446 26/101516-7 HUMBERTO LUIZ BISOGNIN 15/09/2026 14/09/2026 115,00 115,00 LIQUIDADO PIX
SIMPLES TR369 26/101714-3 MARMORARIA SIDROLANDIA 10/09/2026 11/09/2026 296,67 305,65 LIQUIDADO COMPE
SIMPLES INGLES3494 26/101763-1 EDUARDA PUERTA PEREIRA 10/09/2026 11/09/2026 115,00 118,48 LIQUIDADO PIX
SIMPLES INFORM361 26/102019-5 MARCIA DE CASTRO ORTEGA 15/09/2026 14/09/2026 112,14 112,14 LIQUIDADO COMPE
SIMPLES 2026197 26/102041-1 LUCILENE JARA LOPES ACOSTA 15/09/2026 15/09/2026 200,00 200,00 LIQUIDADO PIX
SIMPLES INGLES3626 26/102073-0 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 378,00 350,71 LIQUIDADO PIX
SIMPLES INGLES3630 26/102077-2 ISABELA PUERTA PEREIRA MAIHACK 10/09/2026 15/09/2026 115,00 118,62 LIQUIDADO PIX
SIMPLES INGLES3646 26/102203-1 DENILSA MUNIZ FRANCO 15/09/2026 14/09/2026 378,00 340,00 LIQUIDADO PIX
SIMPLES INGLES3650 26/102207-4 DENILSA MUNIZ FRANCO 15/09/2026 14/09/2026 115,00 115,00 LIQUIDADO PIX
`

    const lancamentos = parseExtratoSicredi(fixture19)
    expect(lancamentos.length).toBe(19)

    // A única conta já baixada anteriormente é TREIN 282 (R$ 69,90)
    const contaJaBaixadaTr282: ContaReceber = {
      id: '6zhhclkqgm7l01x',
      collectionId: 'pbc_3347874657',
      collectionName: 'contas_receber',
      descricao: 'TREINAMENTO CÓDIGO DA INFLUÊNCIA',
      numero_documento: 'TREIN 282',
      valor: 69.9,
      valor_recebido: 69.9,
      data_vencimento: '2026-09-20 12:00:00.000Z',
      data_recebimento: '2026-09-16 12:00:00.000Z',
      status: 'recebido',
      setor: 'cursos_treinamentos',
      curso: 'Treinamentos',
      origem: 'Treinamentos',
      conciliado: true,
    }

    // As 18 contas pendentes reais da base limpa e deduplicada
    const contas18Pendentes: ContaReceber[] = [
      {
        id: '66vqx5wejdwg29p',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | LUIGI',
        numero_documento: 'INGLES 2739',
        valor: 324.94,
        data_vencimento: '2026-08-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'w36g7mojfcdowkq',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | MATEUS',
        numero_documento: 'INGLES 3646',
        valor: 378.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'la0123nyds3l35u',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | HELOÍSA',
        numero_documento: 'INGLES 2926',
        valor: 399.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'e3a5r4vtjjhypxe',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | SARAH',
        numero_documento: 'INGLES 3043',
        valor: 399.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'mhx02bczvxfznwk',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | SARAH',
        numero_documento: 'INGLES 3446',
        valor: 115.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'drgtbn6p952xvhc',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | GIULIA',
        numero_documento: 'INGLES 2950',
        valor: 325.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'fgbo7jayif9u31z',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'REGULARIZAÇÃO DA IE',
        numero_documento: 'CONT 2026197',
        valor: 200.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'contabil',
        origem: 'Serviços Contábeis',
      },
      {
        id: 'kyx3klv389mklrb',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INFORMÁTICA',
        numero_documento: 'INFO 361',
        valor: 112.14,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Informática',
        origem: 'Curso de Informática',
      },
      {
        id: 'gp47d2r9gmveuqd',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | ISABELA',
        numero_documento: 'INGLES 2728',
        valor: 399.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'rlr088zutqw3flz',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS',
        numero_documento: 'INGLES 3139',
        valor: 378.0,
        data_vencimento: '2026-09-16 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'dg8qusg0bnxnjnc',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | MARIA VALENTINA',
        numero_documento: 'INGLES 3494',
        valor: 115.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'lv5dogi6r7snoze',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS | JOÃO OTÁVIO',
        numero_documento: 'INGLES 3626',
        valor: 378.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'tcrehfm9cdcdvff',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | JOÃO OTÁVIO',
        numero_documento: 'INGLES 3630',
        valor: 114.94,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'of6a8td04zbyq9w',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'TREINAMENTO CÓDIGO DA INFLUÊNCIA JUL/26 | FERNANDO',
        numero_documento: 'TREIN 369',
        valor: 296.67,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Treinamentos',
        origem: 'Treinamentos',
      },
      {
        id: 'lz5qwe1363i7bbh',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA INGLÊS',
        numero_documento: 'INGLES 2673',
        valor: 378.0,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'd1n0azjieqrfkj2',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'TREINAMENTO CÓDIGO DA INFLUÊNCIA FEV/26',
        numero_documento: 'TREIN 248',
        valor: 89.9,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Treinamentos',
        origem: 'Treinamentos',
      },
      {
        id: 'hvbqks473sr179r',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'MATERIAL INGLÊS | MATEUS',
        numero_documento: 'INGLES 3650',
        valor: 115.0,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
      },
      {
        id: 'pv51gw9dbzdhesq',
        collectionId: 'pbc_3347874657',
        collectionName: 'contas_receber',
        descricao: 'PARCELA ADM 2026',
        numero_documento: 'ADM 2026006',
        valor: 239.9,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'pendente',
        setor: 'cursos_treinamentos',
        curso: 'Assistente Administrativo',
        origem: 'Assistente Administrativo',
      },
    ]

    const resultado = conciliarExtratoComContas(lancamentos, contas18Pendentes, undefined, [
      contaJaBaixadaTr282,
    ])

    expect(resultado.length).toBe(19)

    const itensJaBaixados = resultado.filter((r) => r.statusConferencia === 'ja_baixado')
    const itensAceitos = resultado.filter((r) => r.statusConferencia === 'aceito')
    const itensDuvidosos = resultado.filter((r) => r.matchInfo?.nivel === 'duvidoso')

    // Exatamente 1 já baixado (TR282)
    expect(itensJaBaixados.length).toBe(1)
    expect(itensJaBaixados[0].lancamento.numeroDocumento).toBe('TR282')
    expect(itensJaBaixados[0].contaJaBaixada?.numero_documento).toBe('TREIN 282')

    // Exatamente 18 contas prontas para baixa (casamento forte com status aceito)
    expect(itensAceitos.length).toBe(18)
    for (const item of itensAceitos) {
      expect(item.matchInfo?.nivel).toBe('forte')
      expect(item.contaSugerida).not.toBeNull()
    }

    // ZERO duvidosas
    expect(itensDuvidosos.length).toBe(0)
  })

  it('desdobra linha colapsada de tabela markdown com múltiplos boletos em célula única', () => {
    // Fixture com as 2 páginas do relatório: os 8 primeiros boletos colapsados em uma única linha de tabela markdown,
    // e os 11 seguintes em linhas individuais
    const fixtureComLinhaColapsada = `
Cooperativa: 0911
Conta Corrente: 044281
Impresso em 19/09/2026 13:58:17
Relatório de Boletos
Dados Referentes ao período de:11/09/2026 a 18/09/2026
Consulta Por:Data de Liquidação
Carteira:Todas
Situação do Boleto: Liquidado
Quantidade de Boletos:19
Valor Total R$:4.827,51
Valor Total Liquidação R$:4.606,00

| Cart. | Nº Doc | Nosso Nº | Pagador | Data Vencimento | Data Liquidação | Valor (R$) | Liquidação (R$) | Situação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES | INGLES2950 INGLES2673 INGLES2728 INGLES2739 INGLES2926 INGLES3043 INGLES3139 TR248 | 26/100107-7 26/100136-0 26/100191-3 26/100214-6 26/100439-4 26/100566-8 26/100676-1 26/101013-0 | JULINDA ANGELICA DOS SANTOS ROSIMERI DA CRUZ FARIA WILCELENE PEREIRA FRANCASOARES REGIANE ZIGART GENARUSE PORTELA HUMBERTO LUIZ BISOGNIN VALERIA ZENI TEILA MARIA RODOLPHO FERREIRA | 15/09/2026 14/09/2026 10/09/2026 11/09/2026 15/09/2026 15/09/2026 15/08/2026 15/09/2026 15/09/2026 14/09/2026 15/09/2026 14/09/2026 16/09/2026 16/09/2026 10/09/2026 18/09/2026 | | 325,00 276,25 378,00 389,45 399,00 359,00 325,00 337,77 399,00 359,00 399,00 359,00 378,00 340,00 89,90 92,80 | | LIQUIDADO PIX LIQUIDADO COMPE LIQUIDADO PIX LIQUIDADO COMPE LIQUIDADO COMPE LIQUIDADO PIX LIQUIDADO COMPE LIQUIDADO PIX |
| SIMPLES | TR282 | 26/101167-6 | PATRICIA BARRETOS PRETE | 20/09/2026 | 16/09/2026 | 69,90 | 69,90 | LIQUIDADO COMPE |
| SIMPLES | ADM2026006 | 26/101185-4 | DIANIFFER MARTINS CAPELLESSO | 15/09/2026 | 17/09/2026 | 239,90 | 247,23 | LIQUIDADO PIX |
| SIMPLES | INGLES3446 | 26/101516-7 | HUMBERTO LUIZ BISOGNIN | 15/09/2026 | 14/09/2026 | 115,00 | 115,00 | LIQUIDADO PIX |
| SIMPLES | TR369 | 26/101714-3 | MARMORARIA SIDROLANDIA | 10/09/2026 | 11/09/2026 | 296,67 | 305,65 | LIQUIDADO COMPE |
| SIMPLES | INGLES3494 | 26/101763-1 | EDUARDA PUERTA PEREIRA | 10/09/2026 | 11/09/2026 | 115,00 | 118,48 | LIQUIDADO PIX |
| SIMPLES | INFORM361 | 26/102019-5 | MARCIA DE CASTRO ORTEGA | 15/09/2026 | 14/09/2026 | 112,14 | 112,14 | LIQUIDADO COMPE |
| SIMPLES | 2026197 | 26/102041-1 | LUCILENE JARA LOPES ACOSTA | 15/09/2026 | 15/09/2026 | 200,00 | 200,00 | LIQUIDADO PIX |
| SIMPLES | INGLES3626 | 26/102073-0 | ISABELA PUERTA PEREIRA MAIHACK | 10/09/2026 | 15/09/2026 | 378,00 | 350,71 | LIQUIDADO PIX |
| SIMPLES | INGLES3630 | 26/102077-2 | ISABELA PUERTA PEREIRA MAIHACK | 10/09/2026 | 15/09/2026 | 115,00 | 118,62 | LIQUIDADO PIX |
| SIMPLES | INGLES3646 | 26/102203-1 | DENILSA MUNIZ FRANCO | 15/09/2026 | 14/09/2026 | 378,00 | 340,00 | LIQUIDADO PIX |
| SIMPLES | INGLES3650 | 26/102207-4 | DENILSA MUNIZ FRANCO | 15/09/2026 | 14/09/2026 | 115,00 | 115,00 | LIQUIDADO PIX |
`

    const resultado = parseExtratoSicrediCompleto(fixtureComLinhaColapsada)
    const lancamentos = resultado.lancamentos

    // Deve extrair exatamente 19 lançamentos
    expect(lancamentos.length).toBe(19)

    // Totais do cabeçalho
    expect(resultado.totaisRelatorio.quantidadeBoletosEsperada).toBe(19)
    expect(resultado.totaisRelatorio.valorTotalEsperado).toBe(4827.51)
    expect(resultado.totaisRelatorio.valorTotalLiquidacaoEsperado).toBe(4606.0)

    // Soma dos valores nominais e liquidações
    const somaNominal = lancamentos.reduce((acc, l) => acc + l.valor, 0)
    const somaLiquidacao = lancamentos.reduce((acc, l) => acc + l.valorLiquidado, 0)
    expect(Number(somaNominal.toFixed(2))).toBe(4827.51)
    expect(Number(somaLiquidacao.toFixed(2))).toBe(4606.0)

    // Asserção explícita de que NENHUM lançamento possui numero_documento = "SIMPLES"
    for (const l of lancamentos) {
      expect(l.numeroDocumento).not.toBe('SIMPLES')
    }

    // Verificação detalhada dos 8 boletos desdobrados
    // 1. INGLES2950
    const b1 = lancamentos[0]
    expect(b1.numeroDocumento).toBe('INGLES2950')
    expect(b1.carteira).toBe('SIMPLES')
    expect(b1.nossoNumero).toBe('26/100107-7')
    expect(b1.sequenciaNossoNumero).toBe('100107')
    expect(b1.data).toBe('2026-09-14') // Liquidação
    expect(b1.dataVencimento).toBe('2026-09-15') // Vencimento
    expect(b1.valor).toBe(325.0)
    expect(b1.valorLiquidado).toBe(276.25)
    expect(b1.pagador).toBe('') // Pagador vazio conforme regra

    // 2. INGLES2673
    const b2 = lancamentos[1]
    expect(b2.numeroDocumento).toBe('INGLES2673')
    expect(b2.carteira).toBe('SIMPLES')
    expect(b2.nossoNumero).toBe('26/100136-0')
    expect(b2.sequenciaNossoNumero).toBe('100136')
    expect(b2.data).toBe('2026-09-11') // Liquidação (11/09/2026)
    expect(b2.dataVencimento).toBe('2026-09-10')
    expect(b2.valor).toBe(378.0)
    expect(b2.valorLiquidado).toBe(389.45)
    expect(b2.pagador).toBe('')

    // 3. INGLES2728
    const b3 = lancamentos[2]
    expect(b3.numeroDocumento).toBe('INGLES2728')
    expect(b3.carteira).toBe('SIMPLES')
    expect(b3.nossoNumero).toBe('26/100191-3')
    expect(b3.data).toBe('2026-09-15')
    expect(b3.dataVencimento).toBe('2026-09-15')
    expect(b3.valor).toBe(399.0)
    expect(b3.valorLiquidado).toBe(359.0)

    // 4. INGLES2739
    const b4 = lancamentos[3]
    expect(b4.numeroDocumento).toBe('INGLES2739')
    expect(b4.carteira).toBe('SIMPLES')
    expect(b4.nossoNumero).toBe('26/100214-6')
    expect(b4.data).toBe('2026-09-15')
    expect(b4.dataVencimento).toBe('2026-08-15')
    expect(b4.valor).toBe(325.0)
    expect(b4.valorLiquidado).toBe(337.77)

    // 5. INGLES2926
    const b5 = lancamentos[4]
    expect(b5.numeroDocumento).toBe('INGLES2926')
    expect(b5.carteira).toBe('SIMPLES')
    expect(b5.nossoNumero).toBe('26/100439-4')
    expect(b5.data).toBe('2026-09-14')
    expect(b5.dataVencimento).toBe('2026-09-15')
    expect(b5.valor).toBe(399.0)
    expect(b5.valorLiquidado).toBe(359.0)

    // 6. INGLES3043
    const b6 = lancamentos[5]
    expect(b6.numeroDocumento).toBe('INGLES3043')
    expect(b6.carteira).toBe('SIMPLES')
    expect(b6.nossoNumero).toBe('26/100566-8')
    expect(b6.data).toBe('2026-09-14')
    expect(b6.dataVencimento).toBe('2026-09-15')
    expect(b6.valor).toBe(399.0)
    expect(b6.valorLiquidado).toBe(359.0)

    // 7. INGLES3139
    const b7 = lancamentos[6]
    expect(b7.numeroDocumento).toBe('INGLES3139')
    expect(b7.carteira).toBe('SIMPLES')
    expect(b7.nossoNumero).toBe('26/100676-1')
    expect(b7.data).toBe('2026-09-16')
    expect(b7.dataVencimento).toBe('2026-09-16')
    expect(b7.valor).toBe(378.0)
    expect(b7.valorLiquidado).toBe(340.0)

    // 8. TR248
    const b8 = lancamentos[7]
    expect(b8.numeroDocumento).toBe('TR248')
    expect(b8.carteira).toBe('SIMPLES')
    expect(b8.nossoNumero).toBe('26/101013-0')
    expect(b8.data).toBe('2026-09-18')
    expect(b8.dataVencimento).toBe('2026-09-10')
    expect(b8.valor).toBe(89.9)
    expect(b8.valorLiquidado).toBe(92.8)

    // 9. TR282 (linha individual)
    const b9 = lancamentos[8]
    expect(b9.numeroDocumento).toBe('TR282')
    expect(b9.data).toBe('2026-09-16')
    expect(b9.dataVencimento).toBe('2026-09-20')
    expect(b9.valor).toBe(69.9)
    expect(b9.valorLiquidado).toBe(69.9)
  })

  it('lê corretamente a data de liquidação da coluna de Data Liquidação em tabela Markdown multi-coluna', () => {
    // Caso de linha normal com colunas de vencimento e liquidação separadas
    const markdownLinhaIndividual = `
| Cart. | Nº Doc | Nosso Nº | Pagador | Data Vencimento | Data Liquidação | Valor (R$) | Liquidação (R$) | Situação |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| SIMPLES | INGLES2950 | 26/100107-7 | JULINDA ANGELICA DOS SANTOS | 15/09/2026 | 14/09/2026 | 325,00 | 276,25 | LIQUIDADO PIX |
| SIMPLES | INGLES2673 | 26/100136-0 | ROSIMERI DA CRUZ FARIA | 10/09/2026 | 11/09/2026 | 378,00 | 389,45 | LIQUIDADO COMPE |
`
    const lancamentos = parseExtratoSicredi(markdownLinhaIndividual)
    expect(lancamentos.length).toBe(2)

    // INGLES2950: vencimento 15/09/2026, liquidação 14/09/2026
    expect(lancamentos[0].numeroDocumento).toBe('INGLES2950')
    expect(lancamentos[0].dataVencimento).toBe('2026-09-15')
    expect(lancamentos[0].data).toBe('2026-09-14') // data da baixa é a liquidação
    expect(lancamentos[0].valor).toBe(325.0)
    expect(lancamentos[0].valorLiquidado).toBe(276.25)

    // INGLES2673: vencimento 10/09/2026, liquidação 11/09/2026
    expect(lancamentos[1].numeroDocumento).toBe('INGLES2673')
    expect(lancamentos[1].dataVencimento).toBe('2026-09-10')
    expect(lancamentos[1].data).toBe('2026-09-11') // data da baixa é a liquidação
    expect(lancamentos[1].valor).toBe(378.0)
    expect(lancamentos[1].valorLiquidado).toBe(389.45)
  })

  describe('Extração Real do PDF Sicredi no Navegador (Texto Bruto das 2 Páginas)', () => {
    // 1. Saída BRUTA REAL do conversor toMarkdown antes do pós-processamento (18 boletos, faltando TR282)
    const textoBrutoRealSemTR282 = `|Cooperativa: Conta Corrente: Impresso em Beneficiário 0911 - 50 - 007299 - CLEITON DA SILVA FRUTUOSO Relatório de Boletos Dados Referentes ao período de: Consulta Por: Carteira: Todas Situação do Boleto: Quantidade de Boletos: Valor Total R$: Valor Total Liquidação R$:|0911 044281 19/09/2026 13:58:17 Data de Liquidação Liquidado 4.827,51|11/09/2026 a 18/09/2026 19 4.606,00|||||||
|Cart.|Nº Doc|Nosso Nº|Pagador|DataVencimento|Data Liquidação|Valor (R$)|Liquidação (R$)|Situação|
|SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES|INGLES2950 INGLES2673 INGLES2728 INGLES2739 INGLES2926 INGLES3043 INGLES3139 TR248|26/100107-7 26/100136-0 26/100191-3 26/100214-6 26/100439-4 26/100566-8 26/100676-1 26/101013-0|JULINDA ANGELICA DOS SANTOS ROSIMERI DA CRUZ FARIA WILCELENE PEREIRA FRANCASOARES REGIANE ZIGART GENARUSE PORTELA HUMBERTO LUIZ BISOGNIN VALERIA ZENI TEILA MARIA RODOLPHO FERREIRA|15/09/2026 10/09/2026 15/09/2026 15/08/2026 15/09/2026 15/09/2026 16/09/2026 10/09/2026|14/09/2026 11/09/2026 15/09/2026 15/09/2026 14/09/2026 14/09/2026 16/09/2026 18/09/2026|325,00 378,00 399,00 325,00 399,00 399,00 378,00 89,90|276,25 389,45 359,00 337,77 359,00 359,00 340,00 92,80|LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADOCOMPE LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADO PIX|
|SIMPLES|ADM2026006|26/101185-4|DIANIFFER MARTINS CAPELLESSO|15/09/2026|17/09/2026|239,90|247,23|LIQUIDADO PIX|
|SIMPLES|INGLES3446|26/101516-7|HUMBERTO LUIZ BISOGNIN|15/09/2026|14/09/2026|115,00|115,00|LIQUIDADO PIX|
|SIMPLES|TR369|26/101714-3|MARMORARIA SIDROLANDIA|10/09/2026|11/09/2026|296,67|305,65|LIQUIDADOCOMPE|
|SIMPLES|INGLES3494|26/101763-1|EDUARDA PUERTA PEREIRA|10/09/2026|11/09/2026|115,00|118,48|LIQUIDADO PIX|
|SIMPLES|INFORM361|26/102019-5|MARCIA DE CASTRO ORTEGA|15/09/2026|14/09/2026|112,14|112,14|LIQUIDADOCOMPE|
|SIMPLES|2026197|26/102041-1|LUCILENE JARA LOPES ACOSTA|15/09/2026|15/09/2026|200,00|200,00|LIQUIDADO PIX|
|SIMPLES|INGLES3626|26/102073-0|ISABELA PUERTA PEREIRA MAIHACK|10/09/2026|15/09/2026|378,00|350,71|LIQUIDADO PIX|
|SIMPLES|INGLES3630|26/102077-2|ISABELA PUERTA PEREIRA MAIHACK|10/09/2026|15/09/2026|115,00|118,62|LIQUIDADO PIX|
|SIMPLES|INGLES3646|26/102203-1|DENILSA MUNIZ FRANCO|15/09/2026|14/09/2026|378,00|340,00|LIQUIDADO PIX|
|SIMPLES|INGLES3650|26/102207-4|DENILSA MUNIZ FRANCO|15/09/2026|14/09/2026|115,00|115,00|LIQUIDADO PIX|`

    // 2. Saída REAL do hook com pós-processamento (19 boletos, incluindo TR282 e linha colapsada real de 8)
    const textoBrutoRealExtracao = `|Cooperativa: Conta Corrente: Impresso em Beneficiário 0911 - 50 - 007299 - CLEITON DA SILVA FRUTUOSO Relatório de Boletos Dados Referentes ao período de: Consulta Por: Carteira: Todas Situação do Boleto: Quantidade de Boletos: Valor Total R$: Valor Total Liquidação R$:|0911 044281 19/09/2026 13:58:17 Data de Liquidação Liquidado 4.827,51|11/09/2026 a 18/09/2026 19 4.606,00|||||||
|Cart.|Nº Doc|Nosso Nº|Pagador|DataVencimento|Data Liquidação|Valor (R$)|Liquidação (R$)|Situação|
|SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES SIMPLES|INGLES2950 INGLES2673 INGLES2728 INGLES2739 INGLES2926 INGLES3043 INGLES3139 TR248|26/100107-7 26/100136-0 26/100191-3 26/100214-6 26/100439-4 26/100566-8 26/100676-1 26/101013-0|JULINDA ANGELICA DOS SANTOS ROSIMERI DA CRUZ FARIA WILCELENE PEREIRA FRANCASOARES REGIANE ZIGART GENARUSE PORTELA HUMBERTO LUIZ BISOGNIN VALERIA ZENI TEILA MARIA RODOLPHO FERREIRA|15/09/2026 10/09/2026 15/09/2026 15/08/2026 15/09/2026 15/09/2026 16/09/2026 10/09/2026|14/09/2026 11/09/2026 15/09/2026 15/09/2026 14/09/2026 14/09/2026 16/09/2026 18/09/2026|325,00 378,00 399,00 325,00 399,00 399,00 378,00 89,90|276,25 389,45 359,00 337,77 359,00 359,00 340,00 92,80|LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADOCOMPE LIQUIDADO PIX LIQUIDADOCOMPE LIQUIDADO PIX|
|SIMPLES|TR282|26/101167-6|PATRICIA BARRETOS PRETE|20/09/2026|16/09/2026|69,90|69,90|LIQUIDADO COMPE|
|SIMPLES|ADM2026006|26/101185-4|DIANIFFER MARTINS CAPELLESSO|15/09/2026|17/09/2026|239,90|247,23|LIQUIDADO PIX|
|SIMPLES|INGLES3446|26/101516-7|HUMBERTO LUIZ BISOGNIN|15/09/2026|14/09/2026|115,00|115,00|LIQUIDADO PIX|
|SIMPLES|TR369|26/101714-3|MARMORARIA SIDROLANDIA|10/09/2026|11/09/2026|296,67|305,65|LIQUIDADOCOMPE|
|SIMPLES|INGLES3494|26/101763-1|EDUARDA PUERTA PEREIRA|10/09/2026|11/09/2026|115,00|118,48|LIQUIDADO PIX|
|SIMPLES|INFORM361|26/102019-5|MARCIA DE CASTRO ORTEGA|15/09/2026|14/09/2026|112,14|112,14|LIQUIDADOCOMPE|
|SIMPLES|2026197|26/102041-1|LUCILENE JARA LOPES ACOSTA|15/09/2026|15/09/2026|200,00|200,00|LIQUIDADO PIX|
|SIMPLES|INGLES3626|26/102073-0|ISABELA PUERTA PEREIRA MAIHACK|10/09/2026|15/09/2026|378,00|350,71|LIQUIDADO PIX|
|SIMPLES|INGLES3630|26/102077-2|ISABELA PUERTA PEREIRA MAIHACK|10/09/2026|15/09/2026|115,00|118,62|LIQUIDADO PIX|
|SIMPLES|INGLES3646|26/102203-1|DENILSA MUNIZ FRANCO|15/09/2026|14/09/2026|378,00|340,00|LIQUIDADO PIX|
|SIMPLES|INGLES3650|26/102207-4|DENILSA MUNIZ FRANCO|15/09/2026|14/09/2026|115,00|115,00|LIQUIDADO PIX|`

    it('Problema 2: na saída real de 18 boletos (sem TR282), a soma da liquidação calculada pelo parser deve ser exatamente R$ 4.536,10', () => {
      const parsed = parseExtratoSicrediCompleto(textoBrutoRealSemTR282)
      expect(parsed.lancamentos).toHaveLength(18)
      const somaLiquidacao = parsed.lancamentos.reduce(
        (acc, l) => acc + (l.valorLiquidado ?? l.valor),
        0,
      )
      // A soma dos 18 boletos deve ser R$ 4.536,10 (e NÃO R$ 4.393,75 como ocorria com o pareio incorreto de R$ 142,35)
      expect(Number(somaLiquidacao.toFixed(2))).toBe(4536.1)
    })

    it('extrai os totais do cabeçalho com formato rótulo:valor colado', () => {
      const totais = extrairTotaisRelatorioSicredi(textoBrutoRealExtracao)
      expect(totais.quantidadeBoletosEsperada).toBe(19)
      expect(totais.valorTotalEsperado).toBe(4827.51)
      expect(totais.valorTotalLiquidacaoEsperado).toBe(4606.0)
      expect(totais.cooperativa).toBe('0911')
      expect(totais.contaCorrente).toBe('044281')
      expect(totais.periodo).toBe('11/09/2026 a 18/09/2026')
    })

    it('extrai exatamente todos os 19 boletos, sem perder o TR282 e sem criar itens espúrios', () => {
      const parsed = parseExtratoSicrediCompleto(textoBrutoRealExtracao)
      const lancamentos = parsed.lancamentos

      expect(lancamentos).toHaveLength(19)

      // Totais calculados batem exatamente com o rodapé
      const somaNominal = lancamentos.reduce((acc, l) => acc + l.valor, 0)
      const somaLiquidacao = lancamentos.reduce((acc, l) => acc + (l.valorLiquidado ?? l.valor), 0)

      expect(Number(somaNominal.toFixed(2))).toBe(4827.51)
      expect(Number(somaLiquidacao.toFixed(2))).toBe(4606.0)

      // Nenhum lançamento pode ter "SIMPLES" como numeroDocumento
      for (const l of lancamentos) {
        expect(l.numeroDocumento).not.toBe('SIMPLES')
      }

      // 1. INGLES2950
      expect(lancamentos[0].numeroDocumento).toBe('INGLES2950')
      expect(lancamentos[0].nossoNumero).toBe('26/100107-7')
      expect(lancamentos[0].pagador).toBe('JULINDA ANGELICA DOS SANTOS')
      expect(lancamentos[0].dataVencimento).toBe('2026-09-15')
      expect(lancamentos[0].data).toBe('2026-09-14') // Liquidação
      expect(lancamentos[0].valor).toBe(325.0)
      expect(lancamentos[0].valorLiquidado).toBe(276.25)
      expect(lancamentos[0].situacao).toBe('LIQUIDADO PIX')

      // 2. INGLES2673 com COMPE na linha seguinte
      expect(lancamentos[1].numeroDocumento).toBe('INGLES2673')
      expect(lancamentos[1].nossoNumero).toBe('26/100136-0')
      expect(lancamentos[1].dataVencimento).toBe('2026-09-10')
      expect(lancamentos[1].data).toBe('2026-09-11') // Liquidação
      expect(lancamentos[1].valor).toBe(378.0)
      expect(lancamentos[1].valorLiquidado).toBe(389.45)
      expect(lancamentos[1].situacao).toBe('LIQUIDADO COMPE')

      // 3. INGLES2728 com nome quebrado: WILCELENE PEREIRA FRANCA \n SOARES
      expect(lancamentos[2].numeroDocumento).toBe('INGLES2728')
      expect(lancamentos[2].nossoNumero).toBe('26/100191-3')
      expect(lancamentos[2].pagador).toBe('WILCELENE PEREIRA FRANCA SOARES')
      expect(lancamentos[2].dataVencimento).toBe('2026-09-15')
      expect(lancamentos[2].data).toBe('2026-09-15')
      expect(lancamentos[2].valor).toBe(399.0)
      expect(lancamentos[2].valorLiquidado).toBe(359.0)

      // 4. INGLES2739 com COMPE na linha seguinte
      expect(lancamentos[3].numeroDocumento).toBe('INGLES2739')
      expect(lancamentos[3].nossoNumero).toBe('26/100214-6')
      expect(lancamentos[3].dataVencimento).toBe('2026-08-15')
      expect(lancamentos[3].data).toBe('2026-09-15')
      expect(lancamentos[3].valor).toBe(325.0)
      expect(lancamentos[3].valorLiquidado).toBe(337.77)

      // 5. INGLES2926
      expect(lancamentos[4].numeroDocumento).toBe('INGLES2926')
      expect(lancamentos[4].nossoNumero).toBe('26/100439-4')
      expect(lancamentos[4].dataVencimento).toBe('2026-09-15')
      expect(lancamentos[4].data).toBe('2026-09-14')
      expect(lancamentos[4].valor).toBe(399.0)
      expect(lancamentos[4].valorLiquidado).toBe(359.0)

      // 6. INGLES3043
      expect(lancamentos[5].numeroDocumento).toBe('INGLES3043')
      expect(lancamentos[5].dataVencimento).toBe('2026-09-15')
      expect(lancamentos[5].data).toBe('2026-09-14')

      // 7. INGLES3139
      expect(lancamentos[6].numeroDocumento).toBe('INGLES3139')
      expect(lancamentos[6].dataVencimento).toBe('2026-09-16')
      expect(lancamentos[6].data).toBe('2026-09-16')

      // 8. TR248 (último da página 1)
      expect(lancamentos[7].numeroDocumento).toBe('TR248')
      expect(lancamentos[7].nossoNumero).toBe('26/101013-0')
      expect(lancamentos[7].dataVencimento).toBe('2026-09-10')
      expect(lancamentos[7].data).toBe('2026-09-18')
      expect(lancamentos[7].valor).toBe(89.9)
      expect(lancamentos[7].valorLiquidado).toBe(92.8)

      // 9. TR282 (PRIMEIRO DA PÁGINA 2 - não pode ser perdido!)
      expect(lancamentos[8].numeroDocumento).toBe('TR282')
      expect(lancamentos[8].nossoNumero).toBe('26/101167-6')
      expect(lancamentos[8].pagador).toBe('PATRICIA BARRETOS PRETE')
      expect(lancamentos[8].dataVencimento).toBe('2026-09-20')
      expect(lancamentos[8].data).toBe('2026-09-16') // Liquidação
      expect(lancamentos[8].valor).toBe(69.9)
      expect(lancamentos[8].valorLiquidado).toBe(69.9)
      expect(lancamentos[8].situacao).toBe('LIQUIDADO COMPE')

      // 10. ADM2026006
      expect(lancamentos[9].numeroDocumento).toBe('ADM2026006')
      expect(lancamentos[9].data).toBe('2026-09-17')
      expect(lancamentos[9].valor).toBe(239.9)
      expect(lancamentos[9].valorLiquidado).toBe(247.23)

      // 11. INGLES3446
      expect(lancamentos[10].numeroDocumento).toBe('INGLES3446')
      expect(lancamentos[10].valor).toBe(115.0)
      expect(lancamentos[10].valorLiquidado).toBe(115.0)

      // 12. TR369 (LIQUIDADOCOMPE colado)
      expect(lancamentos[11].numeroDocumento).toBe('TR369')
      expect(lancamentos[11].nossoNumero).toBe('26/101714-3')
      expect(lancamentos[11].pagador).toBe('MARMORARIA SIDROLANDIA')
      expect(lancamentos[11].valor).toBe(296.67)
      expect(lancamentos[11].valorLiquidado).toBe(305.65)
      expect(lancamentos[11].situacao).toBe('LIQUIDADO COMPE')

      // 13. INGLES3494
      expect(lancamentos[12].numeroDocumento).toBe('INGLES3494')

      // 14. INFORM361 (LIQUIDADOCOMPE colado)
      expect(lancamentos[13].numeroDocumento).toBe('INFORM361')
      expect(lancamentos[13].valor).toBe(112.14)
      expect(lancamentos[13].valorLiquidado).toBe(112.14)

      // 15. 2026197
      expect(lancamentos[14].numeroDocumento).toBe('2026197')
      expect(lancamentos[14].nossoNumero).toBe('26/102041-1')
      expect(lancamentos[14].pagador).toBe('LUCILENE JARA LOPES ACOSTA')

      // 16. INGLES3626
      expect(lancamentos[15].numeroDocumento).toBe('INGLES3626')
      expect(lancamentos[15].valorLiquidado).toBe(350.71)

      // 17. INGLES3630
      expect(lancamentos[16].numeroDocumento).toBe('INGLES3630')
      expect(lancamentos[16].valorLiquidado).toBe(118.62)

      // 18. INGLES3646
      expect(lancamentos[17].numeroDocumento).toBe('INGLES3646')
      expect(lancamentos[17].valorLiquidado).toBe(340.0)

      // 19. INGLES3650
      expect(lancamentos[18].numeroDocumento).toBe('INGLES3650')
      expect(lancamentos[18].valorLiquidado).toBe(115.0)
    })

    it('valida conciliação ponta a ponta com as contas pendentes e TR282 já baixado', () => {
      const parsed = parseExtratoSicrediCompleto(textoBrutoRealExtracao)
      const lancamentos = parsed.lancamentos

      const baseContaMock = {
        collectionId: 'pbc_contas_receber',
        collectionName: 'contas_receber' as const,
        setor: 'cursos_treinamentos' as const,
        origem: 'Cursos',
      }

      // Montamos o mock representativo da base real do sistema:
      // 18 contas pendentes + 1 conta já recebida (TREIN 282 / TR282)
      const contasPendentesMock: ContaReceber[] = [
        {
          ...baseContaMock,
          id: 'cp-1',
          descricao: 'Mensalidade Inglês 2950',
          numero_documento: 'INGLES 26/100107',
          identificador_titulo: 'INGLES2950',
          valor: 325.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-2',
          descricao: 'Mensalidade Inglês 2673',
          numero_documento: 'INGLES 26/100136',
          identificador_titulo: 'INGLES2673',
          valor: 378.0,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-3',
          descricao: 'Mensalidade Inglês 2728',
          numero_documento: 'INGLES 26/100191',
          identificador_titulo: 'INGLES2728',
          valor: 399.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-4',
          descricao: 'Mensalidade Inglês 2739',
          numero_documento: 'INGLES 26/100214',
          identificador_titulo: 'INGLES2739',
          valor: 325.0,
          data_vencimento: '2026-08-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-5',
          descricao: 'Mensalidade Inglês 2926',
          numero_documento: 'INGLES 26/100439',
          identificador_titulo: 'INGLES2926',
          valor: 399.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-6',
          descricao: 'Mensalidade Inglês 3043',
          numero_documento: 'INGLES 26/100566',
          identificador_titulo: 'INGLES3043',
          valor: 399.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-7',
          descricao: 'Mensalidade Inglês 3139',
          numero_documento: 'INGLES 26/100676',
          identificador_titulo: 'INGLES3139',
          valor: 378.0,
          data_vencimento: '2026-09-16',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-8',
          descricao: 'Treinamento 248',
          numero_documento: 'TREIN 248',
          identificador_titulo: 'TR248',
          valor: 89.9,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-10',
          descricao: 'Administração 2026006',
          numero_documento: 'ADM 26/101185',
          identificador_titulo: 'ADM2026006',
          valor: 239.9,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-11',
          descricao: 'Mensalidade Inglês 3446',
          numero_documento: 'INGLES 26/101516',
          identificador_titulo: 'INGLES3446',
          valor: 115.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-12',
          descricao: 'Treinamento 369 Marmoraria',
          numero_documento: 'TREIN 369',
          identificador_titulo: 'TR369',
          valor: 296.67,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-13',
          descricao: 'Mensalidade Inglês 3494',
          numero_documento: 'INGLES 26/101763',
          identificador_titulo: 'INGLES3494',
          valor: 115.0,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-14',
          descricao: 'Informática 361',
          numero_documento: 'INFO 361',
          identificador_titulo: 'INFORM361',
          valor: 112.14,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-15',
          descricao: 'Curso 2026197',
          numero_documento: 'CURSO 2026197',
          identificador_titulo: '2026197',
          valor: 200.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-16',
          descricao: 'Mensalidade Inglês 3626',
          numero_documento: 'INGLES 26/102073',
          identificador_titulo: 'INGLES3626',
          valor: 378.0,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-17',
          descricao: 'Mensalidade Inglês 3630',
          numero_documento: 'INGLES 26/102077',
          identificador_titulo: 'INGLES3630',
          valor: 115.0,
          data_vencimento: '2026-09-10',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-18',
          descricao: 'Mensalidade Inglês 3646',
          numero_documento: 'INGLES 26/102203',
          identificador_titulo: 'INGLES3646',
          valor: 378.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
        {
          ...baseContaMock,
          id: 'cp-19',
          descricao: 'Mensalidade Inglês 3650',
          numero_documento: 'INGLES 26/102207',
          identificador_titulo: 'INGLES3650',
          valor: 115.0,
          data_vencimento: '2026-09-15',
          status: 'pendente',
          created: '2026-08-01',
          updated: '2026-08-01',
        },
      ]

      const contaRecebidaTR282: ContaReceber = {
        ...baseContaMock,
        id: 'cr-tr282',
        descricao: 'Treinamento 282',
        numero_documento: 'TREIN 282',
        identificador_titulo: 'TR282',
        valor: 69.9,
        valor_recebido: 69.9,
        data_vencimento: '2026-09-20',
        data_recebimento: '2026-09-16T12:00:00.000Z',
        status: 'recebido',
        created: '2026-08-01',
        updated: '2026-09-16',
      }

      const conciliados = conciliarExtratoComContas(
        lancamentos,
        contasPendentesMock,
        { toleranciaValor: 0.05, janelaDiasVencimento: 15 },
        [contaRecebidaTR282],
      )

      expect(conciliados).toHaveLength(19)

      const fortes = conciliados.filter(
        (c) => c.statusConferencia === 'aceito' && c.matchInfo?.nivel === 'forte',
      )
      const jaBaixados = conciliados.filter((c) => c.statusConferencia === 'ja_baixado')

      expect(fortes).toHaveLength(18)
      expect(jaBaixados).toHaveLength(1)
      expect(jaBaixados[0].lancamento.numeroDocumento).toBe('TR282')
      expect(jaBaixados[0].contaJaBaixada?.numero_documento).toBe('TREIN 282')
    })
  })
})
