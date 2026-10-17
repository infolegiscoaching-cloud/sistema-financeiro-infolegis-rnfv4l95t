import { pb } from '@/lib/pocketbase/client'
import type { Tarefa, TarefaInput } from '@/types/tarefas'

export const tarefasService = {
  async listar(): Promise<Tarefa[]> {
    return await pb.collection('tarefas').getFullList<Tarefa>({
      sort: '-created',
      requestKey: null,
    })
  },

  async obterPorId(id: string): Promise<Tarefa> {
    return await pb.collection('tarefas').getOne<Tarefa>(id, {
      requestKey: null,
    })
  },

  async criar(dados: TarefaInput): Promise<Tarefa> {
    return await pb.collection('tarefas').create<Tarefa>(dados, {
      requestKey: null,
    })
  },

  async atualizar(id: string, dados: Partial<TarefaInput>): Promise<Tarefa> {
    return await pb.collection('tarefas').update<Tarefa>(id, dados, {
      requestKey: null,
    })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('tarefas').delete(id, {
      requestKey: null,
    })
  },
}
