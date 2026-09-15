import pb from '@/lib/pocketbase/client'
import type { AuditLogItem } from '@/types/usuarios'

export interface RegistrarAuditoriaParams {
  acao: string
  area: string
  detalhe?: string
}

export const auditService = {
  /**
   * Registra uma ação de auditoria no banco PocketBase
   */
  async registrar(params: RegistrarAuditoriaParams): Promise<void> {
    try {
      const authRecord = pb.authStore.record
      const data = {
        usuario: authRecord?.id || null,
        usuario_email: authRecord?.email || 'sistema@infolegis.com.br',
        usuario_nome: authRecord?.name || 'Sistema',
        acao: params.acao,
        area: params.area,
        detalhe: params.detalhe || '',
      }

      await pb.collection('audit_log').create(data)
    } catch (err) {
      // Falha de auditoria não deve quebrar a operação principal, mas loga no console
      console.warn('Não foi possível gravar log de auditoria:', err)
    }
  },

  /**
   * Lista logs de auditoria com paginação e ordenação decrescente por data
   */
  async listar(limit = 100): Promise<AuditLogItem[]> {
    const records = await pb.collection('audit_log').getFullList<AuditLogItem>({
      sort: '-created',
      batch: limit,
    })
    return records
  },
}
