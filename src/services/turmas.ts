import pb from '@/lib/pocketbase/client'
import type { Turma, TipoTurma } from '@/types/financeiro'

export interface TurmaInput {
  nome: string
  tipo: TipoTurma
  curso: string
  ativa?: boolean
}

export const turmasService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<Turma[]> {
    return await pb.collection('turmas').getFullList<Turma>({
      sort: options?.sort || '-created',
      filter: options?.filter,
    })
  },

  async obterPorId(id: string): Promise<Turma> {
    return await pb.collection('turmas').getOne<Turma>(id)
  },

  async criar(data: TurmaInput): Promise<Turma> {
    return await pb.collection('turmas').create<Turma>({
      ...data,
      ativa: data.ativa ?? true,
    })
  },

  async atualizar(id: string, data: Partial<TurmaInput>): Promise<Turma> {
    return await pb.collection('turmas').update<Turma>(id, data)
  },

  async alternarStatus(id: string, ativaAtual: boolean): Promise<Turma> {
    return await pb.collection('turmas').update<Turma>(id, {
      ativa: !ativaAtual,
    })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('turmas').delete(id)
  },
}
