import { describe, it, expect } from 'vitest'
import pb from './client'

describe('Verificação da Limpeza Permanente e Preservação de Dados', () => {
  const colecoesLimpeza = [
    'contas_pagar',
    'contas_receber',
    'clientes',
    'fornecedores',
    'devedores',
    'cobrancas_historico',
    'acordos_renegociacao',
    'recibos',
    'alunos',
    'vales_adiantamentos',
  ]

  for (const col of colecoesLimpeza) {
    it(`coleção ${col} deve conter exatamente 0 registros após limpeza permanente`, async () => {
      const res = await pb.collection(col).getList(1, 10)
      console.log(`[TEST CHECK] ${col} totalItems:`, res.totalItems)
      expect(res.totalItems).toBe(0)
      expect(res.items.length).toBe(0)
    })
  }

  it('coleções preservadas devem manter seus registros intactos', async () => {
    const users = await pb.collection('users').getList(1, 10)
    expect(users.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] users total:', users.totalItems)

    const contas = await pb.collection('contas').getList(1, 10)
    expect(contas.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] contas total:', contas.totalItems)

    const emitente = await pb.collection('configuracoes_emitente').getList(1, 10)
    expect(emitente.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] configuracoes_emitente total:', emitente.totalItems)

    const turmas = await pb.collection('turmas').getList(1, 10)
    expect(turmas.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] turmas total:', turmas.totalItems)

    const colaboradores = await pb.collection('colaboradores').getList(1, 10)
    expect(colaboradores.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] colaboradores total:', colaboradores.totalItems)

    const audit = await pb.collection('audit_log').getList(1, 10)
    expect(audit.totalItems).toBeGreaterThan(0)
    console.log('[TEST CHECK] audit_log total:', audit.totalItems)
  })
})
