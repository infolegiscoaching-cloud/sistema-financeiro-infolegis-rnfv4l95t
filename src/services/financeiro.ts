import pb from '@/lib/pocketbase/client'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'

export const contasPagarService = {
  async listar(): Promise<ContaPagar[]> {
    const records = await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: 'data_vencimento',
    })
    return records
  },

  async criar(data: {
    descricao: string
    setor: string
    valor: number
    data_vencimento: string
    status?: string
  }): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').create<ContaPagar>(data)
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      valor: number
      data_vencimento: string
      status: string
    }>,
  ): Promise<ContaPagar> {
    return await pb.collection('contas_pagar').update<ContaPagar>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_pagar').delete(id)
  },
}

export const contasReceberService = {
  async listar(): Promise<ContaReceber[]> {
    const records = await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: 'data_vencimento',
    })
    return records
  },

  async criar(data: {
    descricao: string
    setor: string
    origem: string
    valor: number
    data_vencimento: string
  }): Promise<ContaReceber> {
    return await pb.collection('contas_receber').create<ContaReceber>(data)
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      origem: string
      valor: number
      data_vencimento: string
    }>,
  ): Promise<ContaReceber> {
    return await pb.collection('contas_receber').update<ContaReceber>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas_receber').delete(id)
  },
}
