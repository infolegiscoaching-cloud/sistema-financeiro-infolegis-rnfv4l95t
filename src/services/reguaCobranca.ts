import pb from '@/lib/pocketbase/client'
import type { RecordModel } from 'pocketbase'
import type { Devedor } from '@/types/financeiro'

export type EtapaRegua =
  | 'pre_vencimento'
  | 'vencimento'
  | 'pos_vencimento'
  | 'proposta_acordo'
  | 'concluida'
  | 'pausada'

export type CanalRegua = 'WhatsApp' | 'E-mail' | 'Ligação' | 'Nenhum'

export interface ReguaCobranca extends RecordModel {
  devedor?: string
  etapa: EtapaRegua
  canal: CanalRegua
  proxima_data?: string
  ultima_execucao?: string
  contatos_enviados?: number
  ativo?: boolean
  observacao?: string
  expand?: {
    devedor?: Devedor
  }
}

export const ETAPAS_REGUA: { value: EtapaRegua; label: string; cor: string }[] = [
  { value: 'pre_vencimento', label: 'Pré-vencimento', cor: 'bg-blue-100 text-blue-700' },
  { value: 'vencimento', label: 'Vencimento', cor: 'bg-amber-100 text-amber-700' },
  { value: 'pos_vencimento', label: 'Pós-vencimento', cor: 'bg-orange-100 text-orange-700' },
  { value: 'proposta_acordo', label: 'Proposta de acordo', cor: 'bg-rose-100 text-rose-700' },
  { value: 'concluida', label: 'Concluída', cor: 'bg-emerald-100 text-emerald-700' },
  { value: 'pausada', label: 'Pausada', cor: 'bg-slate-200 text-slate-600' },
]

export interface ResultadoExecucaoRegua {
  success: boolean
  executadoEm: string
  totalDevedores: number
  enviados: number
  ignoradosSemContato: number
  semConsentimento: number
  pausados: number
  concluidos: number
  erros: number
  detalhes: {
    devedor: string
    etapa: string
    canal: string
    ok: boolean
    erro?: string
    motivo?: string
    pausadoAte?: string
  }[]
}

export const reguaCobrancaService = {
  async listar(options?: {
    filter?: string
    sort?: string
    expand?: boolean
  }): Promise<ReguaCobranca[]> {
    try {
      return await pb.collection('regua_cobranca').getFullList<ReguaCobranca>({
        filter: options?.filter,
        sort: options?.sort || '-created',
        expand: options?.expand === false ? undefined : 'devedor',
      })
    } catch (err) {
      console.warn('Erro ao listar régua de cobrança:', err)
      return []
    }
  },

  async atualizar(id: string, data: Partial<ReguaCobranca>): Promise<ReguaCobranca> {
    return await pb.collection('regua_cobranca').update<ReguaCobranca>(id, data)
  },

  async pausar(id: string, motivo?: string): Promise<ReguaCobranca> {
    return await this.atualizar(id, {
      ativo: false,
      etapa: 'pausada',
      observacao: motivo || 'Pausada manualmente.',
    })
  },

  async reativar(id: string): Promise<ReguaCobranca> {
    return await this.atualizar(id, {
      ativo: true,
      etapa: 'pre_vencimento',
      observacao: 'Reativada manualmente.',
    })
  },

  async concluir(id: string): Promise<ReguaCobranca> {
    return await this.atualizar(id, {
      ativo: false,
      etapa: 'concluida',
      observacao: 'Concluída manualmente.',
    })
  },

  async executarAgora(): Promise<ResultadoExecucaoRegua> {
    const res = await pb.send<ResultadoExecucaoRegua>('/backend/v1/regua-cobranca/executar', {
      method: 'POST',
    })
    return res
  },
}
