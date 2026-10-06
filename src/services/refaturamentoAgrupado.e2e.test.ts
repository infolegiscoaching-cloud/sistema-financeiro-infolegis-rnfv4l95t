import { describe, it, expect, afterAll } from 'vitest'
import pb from '@/lib/pocketbase/client'
import { acordosService } from './acordos'
import { gerarHtmlTermoAcordo } from '@/lib/pdfTermoAcordo'
import { DADOS_EMITENTE_PADRAO } from './configuracoes'

describe('Validação E2E com execução real: Refaturamento Agrupado na Renegociação', () => {
  const idsContasOriginaisTeste: string[] = []
  let devedorTesteId: string | null = null
  let acordoCriadoId: string | null = null

  it('1. Autentica no PocketBase com usuário administrador', async () => {
    const authData = await pb
      .collection('users')
      .authWithPassword('infolegis.coaching@gmail.com', 'Skip@Pass')
    expect(authData.token).toBeTruthy()
    expect(authData.record.role).toBe('Administrador')
  })

  it('2. Cria devedor e múltiplos títulos em atraso para refaturamento agrupado', async () => {
    // 2.1 Cria Devedor de Teste
    const devedor = await pb.collection('devedores').create({
      nome: 'Devedor Teste Refaturamento Agrupado E2E',
      tipo: 'Aluno',
      cpf_cnpj: '111.222.333-44',
      telefone: '(67) 99999-0001',
      whatsapp: '(67) 99999-0001',
      email: 'devedor.refaturamento@infolegis.com.br',
      valor_total: 1200.0,
      valor_em_aberto: 1200.0,
      parcelas_em_aberto: 3,
      status: 'Em atraso',
      descricao_divida: 'Títulos em atraso de cursos e assessoria',
    })
    devedorTesteId = devedor.id
    expect(devedorTesteId).toBeTruthy()

    // 2.2 Cria 3 títulos a receber vencidos
    const titulosDados = [
      {
        descricao: 'Mensalidade Curso Módulo I - Refat E2E',
        valor: 400.0,
        data_vencimento: '2026-01-10 12:00:00.000Z',
        origem: 'Cursos & Treinamentos',
        setor: 'cursos_treinamentos',
        identificador_titulo: 'REFAT-TEST-ORIG-01',
      },
      {
        descricao: 'Mensalidade Curso Módulo II - Refat E2E',
        valor: 400.0,
        data_vencimento: '2026-02-10 12:00:00.000Z',
        origem: 'Cursos & Treinamentos',
        setor: 'cursos_treinamentos',
        identificador_titulo: 'REFAT-TEST-ORIG-02',
      },
      {
        descricao: 'Taxa Material Didático - Refat E2E',
        valor: 400.0,
        data_vencimento: '2026-03-10 12:00:00.000Z',
        origem: 'Assessoria',
        setor: 'contabil',
        identificador_titulo: 'REFAT-TEST-ORIG-03',
      },
    ]

    for (const t of titulosDados) {
      const cr = await pb.collection('contas_receber').create({
        ...t,
        status: 'pendente',
        tipo_pagamento: 'boleto',
        observacao: 'Título teste para validação de refaturamento agrupado',
      })
      idsContasOriginaisTeste.push(cr.id)
    }

    expect(idsContasOriginaisTeste.length).toBe(3)
  })

  it('3. Executa o refaturamento agrupado com juros, desconto e entrada deduzida', async () => {
    // Busca os dados completos dos títulos criados
    const contasOriginaisDetalhes = []
    for (const id of idsContasOriginaisTeste) {
      const rec = await pb.collection('contas_receber').getOne(id)
      contasOriginaisDetalhes.push({
        id: rec.id,
        descricao: rec.descricao,
        valor: rec.valor,
        data_vencimento: rec.data_vencimento,
        identificador_titulo: rec.identificador_titulo,
        origem: rec.origem,
        setor: rec.setor,
      })
    }

    // Parâmetros:
    // Total original: 1200.00 (400 + 400 + 400)
    // Juros: R$ 50.00
    // Desconto: 10% (R$ 120.00)
    // Valor com ajuste = 1200 + 50 - 120 = 1130.00
    // Entrada: R$ 130.00
    // Total a parcelar = 1130 - 130 = 1000.00 em 3 parcelas quinzenais
    // Parcela 1: 333.34 (absorve centavo)
    // Parcela 2: 333.33
    // Parcela 3: 333.33
    const acordo = await acordosService.criar({
      devedorId: devedorTesteId!,
      devedorNome: 'Devedor Teste Refaturamento Agrupado E2E',
      devedorCpfCnpj: '111.222.333-44',
      devedorTelefone: '(67) 99999-0001',
      devedorEmail: 'devedor.refaturamento@infolegis.com.br',
      contasOriginais: contasOriginaisDetalhes,
      valorTotalOriginal: 1200.0,
      valorEntrada: 130.0,
      formaPagamentoEntrada: 'pix',
      valorJuros: 50.0,
      tipoJuros: 'reais',
      valorDesconto: 10.0,
      tipoDesconto: 'percentual',
      modoRefaturamento: true,
      periodicidade: 'quinzenal',
      parcelas: [
        { numero: 1, valor: 333.34, data_vencimento: '2026-05-01' },
        { numero: 2, valor: 333.33, data_vencimento: '2026-05-16' },
        { numero: 3, valor: 333.33, data_vencimento: '2026-05-31' },
      ],
      observacao: 'Refaturamento agrupado executado com sucesso no teste E2E',
    })

    acordoCriadoId = acordo.id
    expect(acordo.id).toBeTruthy()
    expect(acordo.codigo).toMatch(/^RENEG-\d{4}-\d{4}$/)
    expect(acordo.status).toBe('Ativo')
    expect(acordo.numero_parcelas).toBe(3)
    expect(acordo.valor_renegociado).toBe(1000.0)
    expect(acordo.contas_originais_detalhes?.length).toBe(3)
  })

  it('4. Valida persistência real: títulos originais com status renegociada e saldo_restante = 0', async () => {
    for (const id of idsContasOriginaisTeste) {
      const crAtualizada = await pb.collection('contas_receber').getOne(id)
      expect(crAtualizada.status).toBe('renegociada')
      expect(crAtualizada.saldo_restante).toBe(0)
      expect(crAtualizada.acordo_renegociacao).toBe(acordoCriadoId)
      expect(crAtualizada.observacao).toContain('Título refaturado')
    }
  })

  it('5. Valida novas parcelas geradas em contas a receber com status pendente e vinculadas ao acordo', async () => {
    const parcelas = await pb.collection('contas_receber').getFullList({
      filter: `acordo_renegociacao = '${acordoCriadoId}' && status = 'pendente'`,
      sort: 'data_vencimento',
    })

    expect(parcelas.length).toBe(3)
    expect(parcelas[0].valor).toBe(333.34)
    expect(parcelas[1].valor).toBe(333.33)
    expect(parcelas[2].valor).toBe(333.33)

    // Confirma tipo_lancamento e descrições com prefixo de refaturamento
    for (let i = 0; i < parcelas.length; i++) {
      expect(parcelas[i].descricao).toContain('Refaturamento')
      expect(parcelas[i].tipo_lancamento).toBe(`refaturamento_parcela_${i + 1}_3`)
    }

    // Entrada também foi registrada
    const contaEntrada = await pb.collection('contas_receber').getFullList({
      filter: `acordo_renegociacao = '${acordoCriadoId}' && status = 'recebido'`,
    })
    expect(contaEntrada.length).toBe(1)
    expect(contaEntrada[0].valor).toBe(130.0)
    expect(contaEntrada[0].tipo_lancamento).toBe('renegociacao_entrada')
  })

  it('6. Valida que o Devedor foi atualizado para status Negociando com saldo ajustado sem duplicação', async () => {
    const dev = await pb.collection('devedores').getOne(devedorTesteId!)
    expect(dev.status).toBe('Negociando')
    expect(dev.valor_em_aberto).toBe(1000.0) // Saldo renegociado
    expect(dev.parcelas_em_aberto).toBe(3)
    expect(dev.observacao).toContain('Refaturamento agrupado')
  })

  it('7. Valida geração do HTML do Termo de Acordo em PDF contendo títulos originais, setor e origem', async () => {
    const acordoCompleto = await acordosService.obter(acordoCriadoId!)
    const htmlTermo = await gerarHtmlTermoAcordo({
      acordo: acordoCompleto,
      emitente: {
        razaoSocial: DADOS_EMITENTE_PADRAO.razao_social,
        nomeFantasia: DADOS_EMITENTE_PADRAO.nome_fantasia,
        cnpj: DADOS_EMITENTE_PADRAO.cnpj,
        endereco: 'Rua Mato Grosso, 199',
        cidadeUf: 'Sidrolândia - MS',
        cep: '79.170-000',
        telefone1: '(67) 99932-9516',
        telefone2: '(67) 9855-4802',
        telefoneAtendimento: '6798554802',
        telefoneFinanceiro: '67999329516',
        telefones: '(67) 99932-9516 e (67) 9855-4802',
        email: 'infolegis.cursos@gmail.com',
      },
    })

    // Contém código do acordo
    expect(htmlTermo).toContain(acordoCompleto.codigo)
    // Contém nome do devedor
    expect(htmlTermo).toContain('Devedor Teste Refaturamento Agrupado E2E')
    // Contém cada título original e sua origem
    expect(htmlTermo).toContain('Mensalidade Curso Módulo I - Refat E2E')
    expect(htmlTermo).toContain('Cursos &amp; Treinamentos / cursos_treinamentos')
    expect(htmlTermo).toContain('Taxa Material Didático - Refat E2E')
    // Contém detalhe dos juros e descontos
    expect(htmlTermo).toContain('CLÁUSULA 1ª – DOS TÍTULOS E VALORES ORIGINAIS OBJETO DESTE ACORDO')
    expect(htmlTermo).toContain('CLÁUSULA 2ª – DAS CONDIÇÕES E CRONOGRAMA DE PAGAMENTO RENEGOCIADO')
    expect(htmlTermo).toContain('SOMA TOTAL DAS PARCELAS DO ACORDO:')
  })

  afterAll(async () => {
    // Limpeza de todos os registros criados durante o teste
    if (acordoCriadoId) {
      try {
        const contasVinculadas = await pb.collection('contas_receber').getFullList({
          filter: `acordo_renegociacao = '${acordoCriadoId}'`,
        })
        for (const c of contasVinculadas) {
          await pb
            .collection('contas_receber')
            .delete(c.id)
            .catch(() => {})
        }
        await pb
          .collection('acordos_renegociacao')
          .delete(acordoCriadoId)
          .catch(() => {})
      } catch (e) {
        console.warn('Erro ao limpar acordo E2E:', e)
      }
    }

    for (const id of idsContasOriginaisTeste) {
      try {
        await pb
          .collection('contas_receber')
          .delete(id)
          .catch(() => {})
      } catch {
        /* ignore */
      }
    }

    if (devedorTesteId) {
      try {
        await pb
          .collection('devedores')
          .delete(devedorTesteId)
          .catch(() => {})
      } catch {
        /* ignore */
      }
    }
  })
})
