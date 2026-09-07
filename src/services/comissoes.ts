import pb from '@/lib/pocketbase/client'
import type { Comissao, TipoComissao } from '@/types/financeiro'

export interface ComissaoInput {
  colaborador: string
  tipo: TipoComissao
  valor_venda: number
  percentual?: number | null
  valor_comissao: number
  data: string
  observacao?: string
}

export const comissoesService = {
  async listar(): Promise<Comissao[]> {
    return await pb.collection('comissoes').getFullList<Comissao>({
      sort: '-data',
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

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('comissoes').delete(id)
  },
}
