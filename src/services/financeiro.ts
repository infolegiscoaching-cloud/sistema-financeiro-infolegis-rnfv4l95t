import pb from '@/lib/pocketbase/client'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'

export const contasPagarService = {
  async listar(): Promise<ContaPagar[]> {
    const records = await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: 'data_vencimento',
      expand: 'fornecedor',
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
  }): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').create<ContaPagar>(data, {
      expand: 'fornecedor',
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
    }>,
  ): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').update<ContaPagar>(id, data, {
      expand: 'fornecedor',
    })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_pagar').delete(id)
  },
}

export const contasReceberService = {
  async listar(): Promise<ContaReceber[]> {
    const records = await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: 'data_vencimento',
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
    }>,
  ): Promise<ContaReceber> {
    return await pb.collection('contas_receber').update<ContaReceber>(id, data, {
      expand: 'cliente,conta',
    })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_receber').delete(id)
  },
}
