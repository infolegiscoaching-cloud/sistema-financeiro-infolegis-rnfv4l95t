import pb from '@/lib/pocketbase/client'
import type { ContaBancaria, TipoContaBancaria } from '@/types/financeiro'

export interface ContaInput {
  nome: string
  instituicao: string
  tipo?: TipoContaBancaria
  observacao?: string
}

export const contasService = {
  async listar(): Promise<ContaBancaria[]> {
    const records = await pb.collection('contas').getFullList<ContaBancaria>({
      sort: 'nome',
    })
    return records
  },

  async obter(id: string): Promise<ContaBancaria> {
    return await pb.collection('contas').getOne<ContaBancaria>(id)
  },

  async criar(data: ContaInput): Promise<ContaBancaria> {
    return await pb.collection('contas').create<ContaBancaria>(data)
  },

  async atualizar(id: string, data: Partial<ContaInput>): Promise<ContaBancaria> {
    return await pb.collection('contas').update<ContaBancaria>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('contas').delete(id)
  },
}
