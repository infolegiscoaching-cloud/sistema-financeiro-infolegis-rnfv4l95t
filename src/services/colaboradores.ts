import pb from '@/lib/pocketbase/client'
import type { Colaborador, SetorColaborador } from '@/types/financeiro'

export interface ColaboradorInput {
  nome: string
  cargo: string
  setor: SetorColaborador
  observacao?: string
}

export const colaboradoresService = {
  async listar(): Promise<Colaborador[]> {
    return await pb.collection('colaboradores').getFullList<Colaborador>({
      sort: 'nome',
    })
  },

  async obterPorId(id: string): Promise<Colaborador> {
    return await pb.collection('colaboradores').getOne<Colaborador>(id)
  },

  async criar(data: ColaboradorInput): Promise<Colaborador> {
    return await pb.collection('colaboradores').create<Colaborador>(data)
  },

  async atualizar(id: string, data: Partial<ColaboradorInput>): Promise<Colaborador> {
    return await pb.collection('colaboradores').update<Colaborador>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('colaboradores').delete(id)
  },
}
