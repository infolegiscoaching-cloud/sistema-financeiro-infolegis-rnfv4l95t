import pb from '@/lib/pocketbase/client'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'

export const contasPagarService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<ContaPagar[]> {
    const records = await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: options?.sort || 'data_vencimento',
      filter: options?.filter,
      expand: 'fornecedor,conta',
    })
    return records
  },

  async criar(data: {
    descricao: string
    setor: string
    valor: number
    data_vencimento: string
    status?: string
    fornecedor?: string
    tipo_saida?: string
    data_pagamento?: string
    conta?: string
    conciliado?: boolean
    data_conciliacao?: string
    centro_custo?: string
    forma_pagamento?: string
    observacao?: string
  }): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').create<ContaPagar>(data, {
      expand: 'fornecedor,conta',
    })
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      valor: number
      data_vencimento: string
      status: string
      fornecedor: string | null
      tipo_saida: string | null
      data_pagamento: string | null
      conta: string | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      observacao: string | null
    }>,
  ): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').update<ContaPagar>(id, data, {
      expand: 'fornecedor,conta',
    })
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaPagar> {
    const now = new Date().toISOString()
    return await pb.collection('contas_pagar').update<ContaPagar>(
      id,
      {
        conciliado,
        data_conciliacao: conciliado ? now : null,
      },
      {
        expand: 'fornecedor,conta',
      },
    )
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_pagar').delete(id)
  },
}

export const contasReceberService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<ContaReceber[]> {
    const records = await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: options?.sort || 'data_vencimento',
      filter: options?.filter,
      expand: 'cliente,conta',
    })
    return records
  },

  async criar(data: {
    descricao: string
    setor: string
    origem: string
    valor: number
    data_vencimento: string
    cliente?: string
    curso?: string
    tipo_pagamento?: string
    conta?: string
    status?: string
    data_recebimento?: string
    centro_custo?: string
    forma_pagamento?: string
    observacao?: string
  }): Promise<ContaReceber> {
    return await pb.collection('contas_receber').create<ContaReceber>(data, {
      expand: 'cliente,conta',
    })
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      origem: string
      valor: number
      data_vencimento: string
      cliente: string | null
      curso: string | null
      tipo_pagamento: string | null
      conta: string | null
      status: string
      data_recebimento: string | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      observacao: string | null
    }>,
  ): Promise<ContaReceber> {
    return await pb.collection('contas_receber').update<ContaReceber>(id, data, {
      expand: 'cliente,conta',
    })
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaReceber> {
    const now = new Date().toISOString()
    return await pb.collection('contas_receber').update<ContaReceber>(
      id,
      {
        conciliado,
        data_conciliacao: conciliado ? now : null,
      },
      {
        expand: 'cliente,conta',
      },
    )
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_receber').delete(id)
  },
}
