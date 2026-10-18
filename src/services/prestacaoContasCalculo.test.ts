import { describe, it, expect } from 'vitest'
import {
  calcularRepasseParceiro,
  calcularFechamentoMensal,
  calcularResumoPorSetor,
  lancamentoPertenceAoParceiro,
  lancamentoAtendeFiltro,
  extrairSubsetorReceita,
  extrairSubsetorDespesa,
} from './prestacaoContasCalculo'
import type {
  ContaReceber,
  ContaPagar,
  ParceiroPrestacaoContas,
  DespesaPrestacaoContas,
} from '@/types/financeiro'

describe('Motor de Cálculo de Prestação de Contas', () => {
  const criarReceita = (dados: Partial<ContaReceber>): ContaReceber =>
    ({
      id: 'rec_1',
      descricao: 'Teste Receita',
      setor: 'contabil',
      origem: 'Honorários',
      valor: 1000,
      data_vencimento: '2026-09-10',
      status: 'pendente',
      created: '2026-09-01',
      updated: '2026-09-01',
      collectionId: 'c1',
      collectionName: 'contas_receber',
      ...dados,
    }) as ContaReceber

  const criarDespesa = (dados: Partial<ContaPagar>): ContaPagar =>
    ({
      id: 'desp_1',
      descricao: 'Teste Despesa',
      setor: 'contabil',
      origem: 'Sistemas',
      valor: 400,
      data_vencimento: '2026-09-15',
      status: 'pendente',
      created: '2026-09-01',
      updated: '2026-09-01',
      collectionId: 'c2',
      collectionName: 'contas_pagar',
      ...dados,
    }) as ContaPagar

  it('deve extrair subsetor e curso corretamente', () => {
    const rec1 = criarReceita({ curso: 'Curso de Inglês', origem: 'Cursos' })
    expect(extrairSubsetorReceita(rec1)).toBe('Curso de Inglês')

    const rec2 = criarReceita({ curso: undefined, origem: 'Honorários' })
    expect(extrairSubsetorReceita(rec2)).toBe('Honorários')

    const desp1 = criarDespesa({ curso: 'Curso de Informática', origem: 'Material' })
    expect(extrairSubsetorDespesa(desp1)).toBe('Curso de Informática')

    const desp2 = criarDespesa({ curso: undefined, origem: 'Aluguel' })
    expect(extrairSubsetorDespesa(desp2)).toBe('Aluguel')
  })

  it('deve verificar pertencimento com ou sem filtro de subsetor', () => {
    // Sem filtro de subsetor: aceita qualquer subsetor do setor
    expect(
      lancamentoPertenceAoParceiro(
        'contabil',
        'Honorários',
        ['contabil', 'certificado_digital'],
        [],
      ),
    ).toBe(true)
    expect(
      lancamentoPertenceAoParceiro(
        'marketing',
        'Anúncios',
        ['contabil', 'certificado_digital'],
        [],
      ),
    ).toBe(false)

    // Com filtro de subsetor: aceita apenas se subsetor bater
    expect(
      lancamentoPertenceAoParceiro(
        'cursos_treinamentos',
        'Curso de Inglês',
        ['cursos_treinamentos'],
        ['Curso de Inglês'],
      ),
    ).toBe(true)

    expect(
      lancamentoPertenceAoParceiro(
        'cursos_treinamentos',
        'Curso de Informática',
        ['cursos_treinamentos'],
        ['Curso de Inglês'],
      ),
    ).toBe(false)
  })

  describe('Parceiro Adão — 50% do LUCRO de Contábil + Certificado Digital', () => {
    const adao: ParceiroPrestacaoContas = {
      id: 'adao_1',
      nome: 'Adão',
      percentual: 50,
      base_calculo: 'lucro',
      setores: ['contabil', 'certificado_digital'],
      subsetores: [],
      ativo: true,
      created: '2026-09-01',
      updated: '2026-09-01',
      collectionId: 'cp',
      collectionName: 'prestacao_contas_parceiros',
    }

    it('calcula repasse de 50% sobre o lucro (receitas - despesas)', () => {
      const receitas = [
        criarReceita({ setor: 'contabil', valor: 10000 }),
        criarReceita({ setor: 'certificado_digital', valor: 2000 }),
        criarReceita({ setor: 'marketing', valor: 5000 }), // Não deve entrar
      ]

      const despesas = [
        criarDespesa({ setor: 'contabil', valor: 3000 }),
        criarDespesa({ setor: 'certificado_digital', valor: 1000 }),
        criarDespesa({ setor: 'marketing', valor: 2000 }), // Não deve entrar
      ]

      const resultado = calcularRepasseParceiro(adao, receitas, despesas)

      expect(resultado.receitasTotal).toBe(12000)
      expect(resultado.despesasTotal).toBe(4000)
      expect(resultado.lucroCalculado).toBe(8000)
      expect(resultado.baseAplicada).toBe(8000)
      expect(resultado.valorRepasse).toBe(4000) // 50% de 8000
      expect(resultado.lucroNegativo).toBe(false)
      expect(resultado.quantidadeReceitas).toBe(2)
      expect(resultado.quantidadeDespesas).toBe(2)
    })

    it('retorna repasse 0 e marca lucroNegativo quando as despesas superam receitas', () => {
      const receitas = [criarReceita({ setor: 'contabil', valor: 2000 })]
      const despesas = [criarDespesa({ setor: 'contabil', valor: 3500 })]

      const resultado = calcularRepasseParceiro(adao, receitas, despesas)

      expect(resultado.receitasTotal).toBe(2000)
      expect(resultado.despesasTotal).toBe(3500)
      expect(resultado.lucroCalculado).toBe(-1500)
      expect(resultado.baseAplicada).toBe(-1500)
      expect(resultado.valorRepasse).toBe(0)
      expect(resultado.lucroNegativo).toBe(true)
    })

    it('permite percentual alterável a qualquer momento', () => {
      const adao60 = { ...adao, percentual: 60 }
      const receitas = [criarReceita({ setor: 'contabil', valor: 10000 })]
      const despesas = [criarDespesa({ setor: 'contabil', valor: 2000 })]

      const resultado = calcularRepasseParceiro(adao60, receitas, despesas)
      expect(resultado.lucroCalculado).toBe(8000)
      expect(resultado.valorRepasse).toBe(4800) // 60% de 8000
    })
  })

  describe('Parceira Jael — 30% da RECEITA do setor Cursos e Treinamentos restrito a Curso de Inglês', () => {
    const jael: ParceiroPrestacaoContas = {
      id: 'jael_1',
      nome: 'Jael',
      percentual: 30,
      base_calculo: 'receita',
      setores: ['cursos_treinamentos'],
      subsetores: ['Curso de Inglês'],
      ativo: true,
      created: '2026-09-01',
      updated: '2026-09-01',
      collectionId: 'cp',
      collectionName: 'prestacao_contas_parceiros',
    }

    it('calcula repasse de 30% sobre as receitas do Curso de Inglês ignorando outras turmas e despesas', () => {
      const receitas = [
        criarReceita({
          setor: 'cursos_treinamentos',
          curso: 'Curso de Inglês',
          origem: 'Curso de Inglês',
          valor: 5000,
        }),
        criarReceita({
          setor: 'cursos_treinamentos',
          curso: 'Curso de Informática', // Não deve entrar!
          origem: 'Curso de Informática',
          valor: 3000,
        }),
        criarReceita({
          setor: 'cursos_treinamentos',
          origem: 'Curso de Inglês', // Deve entrar via origem
          valor: 1500,
        }),
      ]

      const despesas = [
        // Despesas do mesmo curso — NÃO devem reduzir o repasse pois a base é RECEITA
        criarDespesa({
          setor: 'cursos_treinamentos',
          curso: 'Curso de Inglês',
          origem: 'Curso de Inglês',
          valor: 2000,
        }),
      ]

      const resultado = calcularRepasseParceiro(jael, receitas, despesas)

      expect(resultado.receitasTotal).toBe(6500) // 5000 + 1500
      expect(resultado.baseAplicada).toBe(6500)
      expect(resultado.valorRepasse).toBe(1950) // 30% de 6500
      expect(resultado.lucroNegativo).toBe(false)
      expect(resultado.quantidadeReceitas).toBe(2)
      // Despesas ainda são rastreadas informativamente para o subsetor se configuradas
      expect(resultado.despesasTotal).toBe(2000)
    })
  })

  describe('Fechamento Mensal Consolidado', () => {
    it('consolida múltiplos parceiros em um fechamento', () => {
      const adao: ParceiroPrestacaoContas = {
        id: 'adao_1',
        nome: 'Adão',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil'],
        subsetores: [],
        ativo: true,
        created: '2026-09-01',
        updated: '2026-09-01',
        collectionId: 'cp',
        collectionName: 'prestacao_contas_parceiros',
      }

      const jael: ParceiroPrestacaoContas = {
        id: 'jael_1',
        nome: 'Jael',
        percentual: 30,
        base_calculo: 'receita',
        setores: ['cursos_treinamentos'],
        subsetores: ['Curso de Inglês'],
        ativo: true,
        created: '2026-09-01',
        updated: '2026-09-01',
        collectionId: 'cp',
        collectionName: 'prestacao_contas_parceiros',
      }

      const receitas = [
        criarReceita({ setor: 'contabil', valor: 10000 }),
        criarReceita({
          setor: 'cursos_treinamentos',
          curso: 'Curso de Inglês',
          valor: 4000,
        }),
      ]

      const despesas = [
        criarDespesa({ setor: 'contabil', valor: 2000 }),
        criarDespesa({
          setor: 'cursos_treinamentos',
          curso: 'Curso de Inglês',
          valor: 1000,
        }),
      ]

      const fechamento = calcularFechamentoMensal([adao, jael], receitas, despesas)

      expect(fechamento.itens).toHaveLength(2)
      // Adão: (10000 - 2000) * 50% = 4000
      expect(fechamento.itens[0].valorRepasse).toBe(4000)
      // Jael: 4000 * 30% = 1200
      expect(fechamento.itens[1].valorRepasse).toBe(1200)

      expect(fechamento.totalRepasse).toBe(5200)
    })
  })

  describe('Validação de Regras Solicitadas na Tarefa', () => {
    it('regra 1: setor marcado sem nenhuma origem específica = considera TODAS as origens daquele setor no cálculo', () => {
      // Parceiro com Contábil sem nenhum subsetor/origem restrita
      const parceiroContabilGeral: ParceiroPrestacaoContas = {
        collectionId: 'pbc_parceiros',
        collectionName: 'prestacao_contas_parceiros',
        id: 'p_contabil_todos',
        nome: 'Parceiro Contábil Geral',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil'],
        subsetores: [], // VAZIO = todas as origens
        ativo: true,
      }

      const receitas = [
        criarReceita({ setor: 'contabil', origem: 'Honorários', valor: 2000 }),
        criarReceita({ setor: 'contabil', origem: 'Consultoria', valor: 3000 }),
        criarReceita({ setor: 'contabil', origem: 'Serviços Contábeis', valor: 5000 }),
        criarReceita({ setor: 'contabil', origem: 'Outra Origem Nova', valor: 1000 }),
        criarReceita({ setor: 'marketing', origem: 'Consultoria', valor: 4000 }), // Setor diferente, ignora
      ]

      const despesas = [
        criarDespesa({ setor: 'contabil', origem: 'Honorários', valor: 1000 }),
        criarDespesa({ setor: 'contabil', origem: 'Consultoria', valor: 500 }),
      ]

      const resultado = calcularRepasseParceiro(parceiroContabilGeral, receitas, despesas)

      // Total receitas = 2000 + 3000 + 5000 + 1000 = 11000
      expect(resultado.receitasTotal).toBe(11000)
      expect(resultado.quantidadeReceitas).toBe(4)
      // Total despesas = 1000 + 500 = 1500
      expect(resultado.despesasTotal).toBe(1500)
      expect(resultado.quantidadeDespesas).toBe(2)
      // Lucro = 11000 - 1500 = 9500 -> 50% = 4750
      expect(resultado.lucroCalculado).toBe(9500)
      expect(resultado.valorRepasse).toBe(4750)
    })

    it('regra 2: setor com origem específica (ex: Contábil restrito a "Consultoria") = apura SOMENTE ela', () => {
      const parceiroConsultoria: ParceiroPrestacaoContas = {
        collectionId: 'pbc_parceiros',
        collectionName: 'prestacao_contas_parceiros',
        id: 'p_consultoria',
        nome: 'Especialista Consultoria',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil'],
        subsetores: ['Consultoria'], // Somente Consultoria
        ativo: true,
      }

      const receitas = [
        criarReceita({ setor: 'contabil', origem: 'Honorários', valor: 8000 }), // Ignora
        criarReceita({ setor: 'contabil', origem: 'Consultoria', valor: 4000 }), // Entra!
        criarReceita({ setor: 'contabil', origem: 'Serviços Contábeis', valor: 2000 }), // Ignora
        criarReceita({ setor: 'marketing', origem: 'Consultoria', valor: 5000 }), // Ignora pois setor é marketing
      ]

      const despesas = [
        criarDespesa({ setor: 'contabil', origem: 'Honorários', valor: 2000 }), // Ignora
        criarDespesa({ setor: 'contabil', origem: 'Consultoria', valor: 1000 }), // Entra!
        criarDespesa({ setor: 'contabil', origem: 'Sistemas', valor: 500 }), // Ignora
      ]

      const resultado = calcularRepasseParceiro(parceiroConsultoria, receitas, despesas)

      // Somente Consultoria de Contábil
      expect(resultado.receitasTotal).toBe(4000)
      expect(resultado.quantidadeReceitas).toBe(1)
      expect(resultado.despesasTotal).toBe(1000)
      expect(resultado.quantidadeDespesas).toBe(1)
      expect(resultado.lucroCalculado).toBe(3000)
      expect(resultado.valorRepasse).toBe(1500) // 50% de 3000
    })

    it('regra 3: origem digitada que ainda não existe em lançamentos = apura R$ 0 sem lançar erro', () => {
      const parceiroNovaOrigem: ParceiroPrestacaoContas = {
        collectionId: 'pbc_parceiros',
        collectionName: 'prestacao_contas_parceiros',
        id: 'p_nova_origem',
        nome: 'Parceiro Origem Inexistente',
        percentual: 40,
        base_calculo: 'lucro',
        setores: ['contabil'],
        subsetores: ['Assessoria Tributária Especial 2026'], // Não existe nos lançamentos
        ativo: true,
      }

      const receitas = [
        criarReceita({ setor: 'contabil', origem: 'Honorários', valor: 15000 }),
        criarReceita({ setor: 'contabil', origem: 'Consultoria', valor: 6000 }),
      ]

      const despesas = [criarDespesa({ setor: 'contabil', origem: 'Aluguel', valor: 2000 })]

      expect(() => {
        const resultado = calcularRepasseParceiro(parceiroNovaOrigem, receitas, despesas)
        expect(resultado.receitasTotal).toBe(0)
        expect(resultado.despesasTotal).toBe(0)
        expect(resultado.lucroCalculado).toBe(0)
        expect(resultado.valorRepasse).toBe(0)
        expect(resultado.quantidadeReceitas).toBe(0)
        expect(resultado.quantidadeDespesas).toBe(0)
        expect(resultado.lucroNegativo).toBe(false)
      }).not.toThrow()
    })
  })

  describe('Filtros Dinâmicos de Setor e Subsetor na Apuração', () => {
    const parceiroGeral: ParceiroPrestacaoContas = {
      collectionId: 'pbc',
      collectionName: 'prestacao_contas_parceiros',
      id: 'p_geral',
      nome: 'Parceiro Geral Cursos e Contábil',
      percentual: 50,
      base_calculo: 'lucro',
      setores: ['contabil', 'cursos_treinamentos'],
      subsetores: [],
      ativo: true,
    }

    const receitas = [
      criarReceita({ id: 'r1', setor: 'contabil', origem: 'Honorários', valor: 10000 }),
      criarReceita({ id: 'r2', setor: 'contabil', origem: 'Consultoria', valor: 5000 }),
      criarReceita({
        id: 'r3',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        valor: 8000,
      }),
      criarReceita({
        id: 'r4',
        setor: 'cursos_treinamentos',
        curso: 'Palestras',
        origem: 'Palestras',
        valor: 3000,
      }),
      criarReceita({
        id: 'r5',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Informática',
        origem: 'Curso de Informática',
        valor: 4000,
      }),
      criarReceita({ id: 'r6', setor: 'marketing', origem: 'Serviços', valor: 2000 }),
    ]

    const despesas = [
      criarDespesa({ id: 'd1', setor: 'contabil', origem: 'Honorários', valor: 2000 }),
      criarDespesa({
        id: 'd2',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        origem: 'Curso de Inglês',
        valor: 3000,
      }),
      criarDespesa({
        id: 'd3',
        setor: 'cursos_treinamentos',
        curso: 'Palestras',
        origem: 'Palestras',
        valor: 1000,
      }),
      criarDespesa({
        id: 'd4',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Informática',
        origem: 'Curso de Informática',
        valor: 1500,
      }),
      criarDespesa({ id: 'd5', setor: 'marketing', origem: 'Serviços', valor: 500 }),
    ]

    it('recalcula a apuração filtrando apenas setor "cursos_treinamentos" com subsetores "Curso de Inglês" e "Palestras"', () => {
      const opcoes = {
        filtroSetores: ['cursos_treinamentos'],
        filtroSubsetores: ['Curso de Inglês', 'Palestras'],
      }

      const fechamento = calcularFechamentoMensal([parceiroGeral], receitas, despesas, opcoes)

      // Apenas r3 (8000) e r4 (3000) = 11000
      expect(fechamento.totalReceitasApuradas).toBe(11000)
      // Apenas d2 (3000) e d3 (1000) = 4000
      expect(fechamento.totalDespesasApuradas).toBe(4000)
      // Lucro = 11000 - 4000 = 7000
      expect(fechamento.totalLucroApurado).toBe(7000)
      // Repasse (50%) = 3500
      expect(fechamento.totalRepasse).toBe(3500)

      // Detalhamento do parceiro
      expect(fechamento.itens[0].receitasTotal).toBe(11000)
      expect(fechamento.itens[0].despesasTotal).toBe(4000)
      expect(fechamento.itens[0].valorRepasse).toBe(3500)
    })

    it('gera resumo por setor considerando o filtro e cruzando receita e despesa do setor', () => {
      const resumoSemFiltro = calcularResumoPorSetor(receitas, despesas)
      expect(resumoSemFiltro.length).toBeGreaterThanOrEqual(3)

      const cont = resumoSemFiltro.find((s) => s.setor === 'contabil')
      expect(cont?.totalReceitas).toBe(15000)
      expect(cont?.totalDespesas).toBe(2000)
      expect(cont?.saldoLucro).toBe(13000)

      // Com filtro restrito a cursos_treinamentos + Curso de Inglês
      const resumoFiltrado = calcularResumoPorSetor(receitas, despesas, {
        filtroSetores: ['cursos_treinamentos'],
        filtroSubsetores: ['Curso de Inglês'],
      })

      expect(resumoFiltrado).toHaveLength(1)
      expect(resumoFiltrado[0].setor).toBe('cursos_treinamentos')
      expect(resumoFiltrado[0].totalReceitas).toBe(8000)
      expect(resumoFiltrado[0].totalDespesas).toBe(3000)
      expect(resumoFiltrado[0].saldoLucro).toBe(5000)
    })

    it('sem seleção nos filtros retorna todos os lançamentos', () => {
      const fechamento = calcularFechamentoMensal([parceiroGeral], receitas, despesas, {
        filtroSetores: [],
        filtroSubsetores: [],
      })

      // Receitas de contabil (15000) + cursos_treinamentos (8000+3000+4000 = 15000) = 30000
      expect(fechamento.totalReceitasApuradas).toBe(30000)
      // Despesas de contabil (2000) + cursos_treinamentos (3000+1000+1500 = 5500) = 7500
      expect(fechamento.totalDespesasApuradas).toBe(7500)
      expect(fechamento.totalLucroApurado).toBe(22500)
      expect(fechamento.totalRepasse).toBe(11250)
    })

    it('suporta seleção de receitas e percentuais individuais por receita', () => {
      const recA = criarReceita({
        id: 'r_cont1',
        setor: 'contabil',
        origem: 'Serviços Contábeis',
        valor: 1000,
        percentuais_parceiros: { adao: 30 },
      })
      const recB = criarReceita({
        id: 'r_cont2',
        setor: 'contabil',
        origem: 'Serviços Contábeis',
        valor: 2000,
        percentuais_parceiros: { adao: 25 },
      })
      const adaoBaseReceita: ParceiroPrestacaoContas = {
        id: 'p_adao',
        nome: 'Adão',
        percentual: 50,
        base_calculo: 'receita',
        setores: ['contabil'],
        subsetores: [],
        ativo: true,
        collectionId: 'cp',
        collectionName: 'prestacao_contas_parceiros',
      }

      // Com seleção de ambas as receitas e percentuais individuais
      const resultado = calcularRepasseParceiro(adaoBaseReceita, [recA, recB], [], {
        receitasSelecionadasIds: ['r_cont1', 'r_cont2'],
      })

      expect(resultado.receitasTotal).toBe(3000)
      // recA: 1000 * 30% = 300; recB: 2000 * 25% = 500. Total = 800
      expect(resultado.valorRepasse).toBe(800)
      expect(resultado.percentualPorReceitaUtilizado).toBe(true)
      expect(resultado.itensDetalhados).toHaveLength(2)
      expect(resultado.itensDetalhados?.[0].percentualAplicado).toBe(30)
      expect(resultado.itensDetalhados?.[1].percentualAplicado).toBe(25)
    })

    it('filtra por subdivisão matrículas vs mensalidades para a Jael', () => {
      const recMatricula = criarReceita({
        id: 'r_mat',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        descricao: 'MATRÍCULA CURSO DE INGLÊS',
        valor: 200,
      })
      const recMensalidade = criarReceita({
        id: 'r_mens',
        setor: 'cursos_treinamentos',
        curso: 'Curso de Inglês',
        descricao: 'PARCELA CURSO DE INGLÊS 01/12',
        valor: 350,
      })
      const jael: ParceiroPrestacaoContas = {
        id: 'p_jael',
        nome: 'Jael',
        percentual: 30,
        base_calculo: 'receita',
        setores: ['cursos_treinamentos'],
        subsetores: ['Curso de Inglês'],
        ativo: true,
        collectionId: 'cp',
        collectionName: 'prestacao_contas_parceiros',
      }

      // Filtro só matrículas
      const resMat = calcularRepasseParceiro(jael, [recMatricula, recMensalidade], [], {
        subdivisaoFiltro: 'matriculas',
      })
      expect(resMat.receitasTotal).toBe(200)
      expect(resMat.valorRepasse).toBe(60)

      // Filtro só mensalidades
      const resMens = calcularRepasseParceiro(jael, [recMatricula, recMensalidade], [], {
        subdivisaoFiltro: 'mensalidades',
      })
      expect(resMens.receitasTotal).toBe(350)
      expect(resMens.valorRepasse).toBe(105)
    })

    it('testa a função auxiliar lancamentoAtendeFiltro diretamente', () => {
      expect(lancamentoAtendeFiltro('contabil', 'Honorários')).toBe(true)
      expect(lancamentoAtendeFiltro('contabil', 'Honorários', ['marketing'])).toBe(false)
      expect(lancamentoAtendeFiltro('contabil', 'Honorários', ['contabil'])).toBe(true)
      expect(lancamentoAtendeFiltro('contabil', 'Honorários', ['contabil'], ['Consultoria'])).toBe(
        false,
      )
      expect(lancamentoAtendeFiltro('contabil', 'Honorários', ['contabil'], ['Honorários'])).toBe(
        true,
      )
    })

    describe('Confronto Receita - Despesas da Prestação = Lucro do Parceiro Adão', () => {
      const adao: ParceiroPrestacaoContas = {
        id: 'adao_1',
        nome: 'Adão',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil', 'certificado_digital'],
        subsetores: [],
        ativo: true,
        chave_identificador: 'adao',
        created: '2026-09-01',
        updated: '2026-09-01',
        collectionId: 'cp',
        collectionName: 'prestacao_contas_parceiros',
      }

      const criarDespesaPrestacao = (
        dados: Partial<DespesaPrestacaoContas>,
      ): DespesaPrestacaoContas =>
        ({
          id: 'dp_1',
          parceiro: 'adao_1',
          parceiro_identificador: 'adao',
          mes_referencia: '2026-09',
          descricao: 'Taxa / Guia',
          valor: 100,
          data: '2026-09-10',
          categoria: 'taxa',
          created: '2026-09-01',
          updated: '2026-09-01',
          collectionId: 'cdp',
          collectionName: 'prestacao_contas_despesas',
          ...dados,
        }) as DespesaPrestacaoContas

      it('deduz guias, taxas e certificado digital antes de apurar o lucro do Adão e aplica o percentual sobre o lucro apurado', () => {
        // Receitas selecionadas do Adão: R$ 10.000 (serviços contábeis) + R$ 2.000 (certificados) = R$ 12.000
        const receitas = [
          criarReceita({
            id: 'r1',
            setor: 'contabil',
            valor: 10000,
            descricao: 'Serviços Contábeis Empresa X',
          }),
          criarReceita({
            id: 'r2',
            setor: 'certificado_digital',
            valor: 2000,
            descricao: 'Emissão Certificado Digital A1',
          }),
        ]

        // Despesas vinculadas da prestação de contas:
        // Guia R$ 500, Taxa R$ 200, Custo Certificado Digital R$ 800, Outros R$ 100 = R$ 1.600
        const despesasPrestacao = [
          criarDespesaPrestacao({
            id: 'dp1',
            descricao: 'Guia DAE / DAS',
            valor: 500,
            categoria: 'guia',
          }),
          criarDespesaPrestacao({
            id: 'dp2',
            descricao: 'Taxa Junta Comercial',
            valor: 200,
            categoria: 'taxa',
          }),
          criarDespesaPrestacao({
            id: 'dp3',
            descricao: 'Custo Emissão Certificado Digital',
            valor: 800,
            categoria: 'certificado_digital',
          }),
          criarDespesaPrestacao({
            id: 'dp4',
            descricao: 'Taxa de Envio',
            valor: 100,
            categoria: 'outros',
          }),
        ]

        const resultado = calcularRepasseParceiro(adao, receitas, [], {
          receitasSelecionadasIds: ['r1', 'r2'],
          despesasPrestacao,
        })

        // 1. Total das receitas selecionadas: 12.000
        expect(resultado.receitasTotal).toBe(12000)
        // 2. Total das despesas lançadas na prestação: 1.600
        expect(resultado.despesasTotal).toBe(1600)
        // 3. Lucro apurado (confronto: 12.000 - 1.600) = 10.400
        expect(resultado.lucroCalculado).toBe(10400)
        expect(resultado.baseAplicada).toBe(10400)
        // 4. Percentual de 50% aplicado sobre o lucro (e NÃO sobre os 12.000 de receita):
        // 50% de 10.400 = 5.200
        expect(resultado.valorRepasse).toBe(5200)
        expect(resultado.lucroNegativo).toBe(false)
        expect(resultado.despesasLancadas).toHaveLength(4)
      })

      it('se o total de despesas superar as receitas do Adão, lucro fica negativo e repasse fica zero', () => {
        const receitas = [criarReceita({ id: 'r1', setor: 'contabil', valor: 1000 })]

        const despesasPrestacao = [
          criarDespesaPrestacao({
            id: 'dp1',
            descricao: 'Guias e Taxas Estaduais',
            valor: 1500,
            categoria: 'guia',
          }),
        ]

        const resultado = calcularRepasseParceiro(adao, receitas, [], {
          receitasSelecionadasIds: ['r1'],
          despesasPrestacao,
        })

        expect(resultado.receitasTotal).toBe(1000)
        expect(resultado.despesasTotal).toBe(1500)
        expect(resultado.lucroCalculado).toBe(-500)
        expect(resultado.valorRepasse).toBe(0)
        expect(resultado.lucroNegativo).toBe(true)
      })

      it('garante que o cálculo da Jael permanece 100% sobre receita e NÃO deduz despesas de prestação', () => {
        const jael: ParceiroPrestacaoContas = {
          id: 'jael_1',
          nome: 'Jael',
          percentual: 30,
          base_calculo: 'receita',
          setores: ['cursos_treinamentos'],
          subsetores: ['Curso de Inglês'],
          ativo: true,
          chave_identificador: 'jael',
          created: '2026-09-01',
          updated: '2026-09-01',
          collectionId: 'cp',
          collectionName: 'prestacao_contas_parceiros',
        }

        const receitasJael = [
          criarReceita({
            id: 'rj1',
            setor: 'cursos_treinamentos',
            curso: 'Curso de Inglês',
            origem: 'Curso de Inglês',
            valor: 10000,
          }),
        ]

        // Mesmo se houver despesas passadas, para base RECEITA o repasse é direto sobre 10.000
        const despesasPrestacao = [
          criarDespesaPrestacao({
            id: 'dp1',
            parceiro: 'jael_1',
            parceiro_identificador: 'jael',
            descricao: 'Material Didático',
            valor: 2000,
            categoria: 'outros',
          }),
        ]

        const resultadoJael = calcularRepasseParceiro(jael, receitasJael, [], {
          receitasSelecionadasIds: ['rj1'],
          despesasPrestacao,
        })

        expect(resultadoJael.receitasTotal).toBe(10000)
        expect(resultadoJael.baseAplicada).toBe(10000)
        // 30% de 10.000 = 3.000, intocado e sem dedução de despesas
        expect(resultadoJael.valorRepasse).toBe(3000)
      })

      it('utiliza valor_pago quando presente na apuração de despesas do parceiro Adão (base lucro)', () => {
        const adao: ParceiroPrestacaoContas = {
          id: 'adao_1',
          nome: 'Adão',
          percentual: 50,
          base_calculo: 'lucro',
          setores: ['contabil', 'certificado_digital'],
          subsetores: [],
          ativo: true,
          chave_identificador: 'adao',
          created: '2026-09-01',
          updated: '2026-09-01',
          collectionId: 'cp',
          collectionName: 'prestacao_contas_parceiros',
        }

        const receitas = [criarReceita({ id: 'r1', setor: 'contabil', valor: 10000 })]

        // Despesa com valor nominal 3000 mas valor_pago 2500 (com desconto obtido na baixa)
        const despesasPagas = [
          criarDespesa({
            id: 'd1',
            setor: 'contabil',
            valor: 3000,
            valor_pago: 2500,
            status: 'pago',
          }),
        ]

        const resultado = calcularRepasseParceiro(adao, receitas, despesasPagas)

        expect(resultado.receitasTotal).toBe(10000)
        expect(resultado.despesasTotal).toBe(2500) // Deve considerar valor_pago
        expect(resultado.lucroCalculado).toBe(7500) // 10000 - 2500
        expect(resultado.valorRepasse).toBe(3750) // 50% de 7500
      })
    })
  })
})
