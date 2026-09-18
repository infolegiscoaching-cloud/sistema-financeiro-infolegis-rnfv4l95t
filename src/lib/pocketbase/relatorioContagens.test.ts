import { describe, it, expect } from 'vitest'
import pb from './client'

describe('Contagens Finais para Relatório de Limpeza', () => {
  it('imprime contagens detalhadas de todas as coleções', async () => {
    const limpas = [
      'contas_pagar',
      'contas_receber',
      'clientes',
      'fornecedores',
      'devedores',
      'cobrancas_historico',
      'acordos_renegociacao',
      'recibos',
      'alunos',
    ]

    const preservadas = [
      'users',
      'contas',
      'configuracoes_emitente',
      'turmas',
      'colaboradores',
      'comissoes',
      'plr_periodos',
      'plr_distribuicoes',
      'vales_adiantamentos',
      'audit_log',
    ]

    const relatorioLimpas: Record<string, number> = {}
    for (const c of limpas) {
      const res = await pb.collection(c).getList(1, 1)
      relatorioLimpas[c] = res.totalItems
    }

    const relatorioPreservadas: Record<string, number> = {}
    for (const c of preservadas) {
      const res = await pb.collection(c).getList(1, 1)
      relatorioPreservadas[c] = res.totalItems
    }

    // Busca o log de backup e conclusão em audit_log
    const auditRes = await pb.collection('audit_log').getList(1, 5, {
      filter: 'acao = "CONCLUSAO_LIMPEZA_PERMANENTE"',
      sort: '-created',
    })

    const auditBackupRes = await pb.collection('audit_log').getList(1, 1, {
      filter: 'acao = "BACKUP_PRE_EXCLUSAO"',
      sort: '-created',
    })

    console.log('=== RELATÓRIO DETALHADO ===')
    console.log('Coleções Limpas:', JSON.stringify(relatorioLimpas, null, 2))
    console.log('Coleções Preservadas:', JSON.stringify(relatorioPreservadas, null, 2))
    expect(auditRes.items.length).toBeGreaterThan(0)
    const detalhe = auditRes.items[0].detalhe as string
    expect(detalhe.length).toBeGreaterThan(0)
    expect(detalhe.slice(0, 5)).toBe('FAIL')
  })
})
