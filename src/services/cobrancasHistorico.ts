import pb from '@/lib/pocketbase/client'
import type {
  CobrancaHistoricoItem,
  CanalCobranca,
  TomCobranca,
  ResultadoCobranca,
} from '@/types/financeiro'

export interface CobrancaHistoricoInput {
  devedor?: string
  nome_contato: string
  canal: CanalCobranca
  data_hora: string
  tom: TomCobranca
  teor_mensagem?: string
  resposta_devedor?: string
  resultado?: ResultadoCobranca
  proximos_passos?: string
  data_proximo_contato?: string
  valor_cobrado?: number
  sucesso?: boolean
}

export const cobrancasHistoricoService = {
  async listar(options?: {
    filter?: string
    sort?: string
    limit?: number
  }): Promise<CobrancaHistoricoItem[]> {
    try {
      return await pb.collection('cobrancas_historico').getFullList<CobrancaHistoricoItem>({
        filter: options?.filter,
        sort: options?.sort || '-data_hora,-created',
        expand: 'devedor',
      })
    } catch (err) {
      console.warn('Erro ao listar histórico de cobranças:', err)
      return []
    }
  },

  async listarPorDevedor(devedorId: string): Promise<CobrancaHistoricoItem[]> {
    try {
      return await pb.collection('cobrancas_historico').getFullList<CobrancaHistoricoItem>({
        filter: `devedor = "${devedorId}"`,
        sort: '-data_hora,-created',
      })
    } catch (err) {
      console.warn(`Erro ao listar cobranças do devedor ${devedorId}:`, err)
      return []
    }
  },

  async criar(data: CobrancaHistoricoInput): Promise<CobrancaHistoricoItem> {
    const record = await pb.collection('cobrancas_historico').create<CobrancaHistoricoItem>(data)
    try {
      const { auditService } = await import('@/services/audit')
      await auditService.registrar({
        acao: 'Registro de Cobrança',
        area: 'Cobrança',
        detalhe: `Contato via ${data.canal} com "${data.nome_contato}" registrado. Tom: ${data.tom}. Resultado: ${data.resultado || 'sem_resposta'}.`,
      })
    } catch {
      // Ignora erro de auditoria
    }
    return record
  },

  async atualizar(
    id: string,
    data: Partial<CobrancaHistoricoInput>,
  ): Promise<CobrancaHistoricoItem> {
    return await pb.collection('cobrancas_historico').update<CobrancaHistoricoItem>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('cobrancas_historico').delete(id)
  },
}
