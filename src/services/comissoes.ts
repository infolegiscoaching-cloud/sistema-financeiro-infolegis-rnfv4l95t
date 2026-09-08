import pb from '@/lib/pocketbase/client'
import type { Comissao, TipoComissao, StatusComissao } from '@/types/financeiro'

export interface ComissaoInput {
  colaborador: string
  tipo: TipoComissao
  valor_venda: number
  percentual?: number | null
  valor_comissao: number
  data: string
  status?: StatusComissao
  data_pagamento?: string | null
  observacao?: string
}

export const comissoesService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<Comissao[]> {
    return await pb.collection('comissoes').getFullList<Comissao>({
      sort: options?.sort || '-data',
      filter: options?.filter,
      expand: 'colaborador',
    })
  },

  async obterPorId(id: string): Promise<Comissao> {
    return await pb.collection('comissoes').getOne<Comissao>(id, {
      expand: 'colaborador',
    })
  },

  async criar(data: ComissaoInput): Promise<Comissao> {
    return await pb.collection('comissoes').create<Comissao>(data, {
      expand: 'colaborador',
    })
  },

  async atualizar(id: string, data: Partial<ComissaoInput>): Promise<Comissao> {
    return await pb.collection('comissoes').update<Comissao>(id, data, {
      expand: 'colaborador',
    })
  },

  async alternarStatus(id: string, novoStatus: StatusComissao): Promise<Comissao> {
    const dataPagamento = novoStatus === 'Pago' ? new Date().toISOString() : null
    return await pb.collection('comissoes').update<Comissao>(
      id,
      {
        status: novoStatus,
        data_pagamento: dataPagamento,
      },
      {
        expand: 'colaborador',
      },
    )
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('comissoes').delete(id)
  },
}
