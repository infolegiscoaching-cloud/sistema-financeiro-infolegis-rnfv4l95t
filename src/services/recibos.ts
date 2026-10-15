import pb from '@/lib/pocketbase/client'
import type { Recibo, TipoRecibo, OrigemRecibo, NaturezaRecibo } from '@/types/financeiro'
import { auditService } from '@/services/audit'

export interface ReciboInput {
  numero?: number
  tipo: TipoRecibo
  origem: OrigemRecibo
  natureza: NaturezaRecibo
  referencia_id?: string
  nome_pessoa: string
  documento?: string
  endereco?: string
  valor: number
  data: string
  descricao: string
  forma_pagamento?: string
  observacao?: string
}

export const recibosService = {
  async listar(): Promise<Recibo[]> {
    return await pb.collection('recibos').getFullList<Recibo>({
      sort: '-numero',
    })
  },

  async obterPorId(id: string): Promise<Recibo> {
    return await pb.collection('recibos').getOne<Recibo>(id)
  },

  async buscarPorReferencia(referenciaId: string): Promise<Recibo | null> {
    if (!referenciaId) return null
    try {
      const records = await pb.collection('recibos').getFullList<Recibo>({
        filter: `referencia_id = '${referenciaId}'`,
        limit: 1,
      })
      return records[0] || null
    } catch {
      return null
    }
  },

  async proximoNumero(): Promise<number> {
    try {
      const records = await pb.collection('recibos').getList<Recibo>(1, 1, {
        sort: '-numero',
      })
      if (records.items.length > 0 && records.items[0].numero) {
        return records.items[0].numero + 1
      }
    } catch (err) {
      console.warn('Erro ao obter último número de recibo:', err)
    }
    return 1001
  },

  async criar(data: ReciboInput): Promise<Recibo> {
    const numeroFinal = data.numero || (await this.proximoNumero())
    const rec = await pb.collection('recibos').create<Recibo>({
      ...data,
      numero: numeroFinal,
    })
    auditService.registrar({
      acao: 'Emissão de Recibo',
      area: 'Recibos',
      detalhe: `Recibo Nº ${rec.numero} emitido para ${rec.nome_pessoa} no valor de R$ ${Number(rec.valor || 0).toFixed(2)}.`,
    })
    return rec
  },

  async atualizar(id: string, data: Partial<ReciboInput>): Promise<Recibo> {
    const updated = await pb.collection('recibos').update<Recibo>(id, data)
    auditService.registrar({
      acao: 'Edição de Recibo',
      area: 'Recibos',
      detalhe: `Recibo Nº ${updated.numero} atualizado.`,
    })
    return updated
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('recibos').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Recibo',
      area: 'Recibos',
      detalhe: `Recibo ID ${id} excluído do sistema.`,
    })
    return result
  },
}
