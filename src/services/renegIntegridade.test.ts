import { describe, it, expect, afterAll } from 'vitest'
import pb from '@/lib/pocketbase/client'
import { acordosService } from './acordos'

describe('Validação ao vivo de integridade do módulo RENEG (Skip Cloud / PocketBase)', () => {
  let contaOriginalTesteId: string | null = null
  let acordoCriadoId: string | null = null
  let parcelasCriadasIds: string[] = []

  it('autentica como administrador oficial para os testes', async () => {
    const authData = await pb
      .collection('users')
      .authWithPassword('infolegis.coaching@gmail.com', 'Skip@Pass')
    expect(authData.token).toBeTruthy()
    expect(authData.record.role).toBe('Administrador')
  })

  it('cria uma conta a receber de teste para ser renegociada', async () => {
    const cr = await pb.collection('contas_receber').create({
      descricao: 'Título Teste Integridade QA RENEG',
      setor: 'contabil',
      origem: 'Teste Integridade',
      valor: 500.0,
      data_vencimento: '2026-05-10 12:00:00.000Z',
      status: 'pendente',
      tipo_pagamento: 'boleto',
      identificador_titulo: 'TEST-RENEG-ORIG-01',
      observacao: 'Conta temporária de validação de QA',
    })

    expect(cr.id).toBeTruthy()
    expect(cr.status).toBe('pendente')
    contaOriginalTesteId = cr.id
  })

  it('gera código RENEG sem duplicidade e cria acordo com parcelas e status renegociada', async () => {
    expect(contaOriginalTesteId).toBeTruthy()

    const codigoGerado = await acordosService.gerarProximoCodigoReneg()
    expect(codigoGerado).toMatch(/^RENEG-\d{4}-\d{4}$/)

    // Cria o acordo via serviço
    const acordo = await acordosService.criar({
      devedorNome: 'Devedor Teste QA Integridade',
      contasOriginais: [
        {
          id: contaOriginalTesteId!,
          descricao: 'Título Teste Integridade QA RENEG',
          valor: 500.0,
          data_vencimento: '2026-05-10 12:00:00.000Z',
          identificador_titulo: 'TEST-RENEG-ORIG-01',
          setor: 'contabil',
          origem: 'Teste Integridade',
        },
      ],
      valorTotalOriginal: 500.0,
      valorEntrada: 100.0,
      formaPagamentoEntrada: 'pix',
      parcelas: [
        { numero: 1, valor: 200.0, data_vencimento: '2026-06-10' },
        { numero: 2, valor: 200.0, data_vencimento: '2026-07-10' },
      ],
      observacao: 'Teste automatizado de integridade de acordo RENEG',
    })

    acordoCriadoId = acordo.id
    expect(acordo.codigo).toMatch(/^RENEG-\d{4}-\d{4}$/)
    expect(acordo.status).toBe('Ativo')
    expect(acordo.numero_parcelas).toBe(2)
    expect(acordo.parcelas_geradas?.length).toBe(2)

    // Coleta IDs das parcelas geradas em contas_receber
    parcelasCriadasIds = (acordo.parcelas_geradas || [])
      .map((p) => p.conta_receber_id)
      .filter(Boolean)
    expect(parcelasCriadasIds.length).toBe(2)

    // Verifica que cada parcela foi criada no banco PocketBase com identificador RENEG
    for (const p of acordo.parcelas_geradas || []) {
      expect(p.identificador_titulo).toMatch(/^RENEG-\d{4}-\d{4}$/)
      const crParcela = await pb.collection('contas_receber').getOne(p.conta_receber_id)
      expect(crParcela.status).toBe('pendente')
      expect(crParcela.acordo_renegociacao).toBe(acordo.id)
      expect(crParcela.identificador_titulo).toBe(p.identificador_titulo)
    }

    // Verifica que a conta original virou status 'renegociada'
    const crOriginalAtualizada = await pb.collection('contas_receber').getOne(contaOriginalTesteId!)
    expect(crOriginalAtualizada.status).toBe('renegociada')
    expect(crOriginalAtualizada.acordo_renegociacao).toBe(acordo.id)

    // Verifica que a auditoria registrou a criação do acordo
    const logs = await pb.collection('audit_log').getList(1, 5, {
      filter: `area = 'Acordos de Renegociação'`,
      sort: '-created',
    })
    expect(logs.items.length).toBeGreaterThan(0)
    const logCriacao = logs.items.find((l) => l.acao === 'Criação de Acordo de Renegociação')
    expect(logCriacao).toBeDefined()
    expect(logCriacao?.detalhe).toContain(acordo.codigo)
  })

  afterAll(async () => {
    // LIMPEZA COMPLETA: remove acordo de teste, parcelas geradas, entrada gerada e conta original
    if (acordoCriadoId) {
      try {
        // Encontra qualquer conta vinculada a este acordo (inclusive entrada)
        const contasVinculadas = await pb.collection('contas_receber').getFullList({
          filter: `acordo_renegociacao = '${acordoCriadoId}'`,
        })
        for (const c of contasVinculadas) {
          try {
            await pb.collection('contas_receber').delete(c.id)
          } catch {
            /* ignore */
          }
        }
        await pb.collection('acordos_renegociacao').delete(acordoCriadoId)
      } catch (err) {
        console.warn('Erro ao limpar acordo de teste:', err)
      }
    }

    if (contaOriginalTesteId) {
      try {
        await pb.collection('contas_receber').delete(contaOriginalTesteId)
      } catch {
        /* ignore */
      }
    }
  })
})
