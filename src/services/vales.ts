import pb from '@/lib/pocketbase/client'
import type {
  ValeAdiantamento,
  TipoValeAdiantamento,
  StatusValeAdiantamento,
} from '@/types/financeiro'

export interface ValeAdiantamentoInput {
  colaborador: string
  tipo: TipoValeAdiantamento
  valor: number
  data: string
  observacao?: string
  status: StatusValeAdiantamento
}

export const valesService = {
  async listar(): Promise<ValeAdiantamento[]> {
    return await pb.collection('vales_adiantamentos').getFullList<ValeAdiantamento>({
      sort: '-data',
      expand: 'colaborador',
    })
  },

  async obterPorId(id: string): Promise<ValeAdiantamento> {
    return await pb.collection('vales_adiantamentos').getOne<ValeAdiantamento>(id, {
      expand: 'colaborador',
    })
  },

  async criar(data: ValeAdiantamentoInput): Promise<ValeAdiantamento> {
    return await pb.collection('vales_adiantamentos').create<ValeAdiantamento>(data, {
      expand: 'colaborador',
    })
  },

  async atualizar(id: string, data: Partial<ValeAdiantamentoInput>): Promise<ValeAdiantamento> {
    return await pb.collection('vales_adiantamentos').update<ValeAdiantamento>(id, data, {
      expand: 'colaborador',
    })
  },

  async alternarStatus(id: string, statusAtual: StatusValeAdiantamento): Promise<ValeAdiantamento> {
    const novoStatus: StatusValeAdiantamento =
      statusAtual === 'Pendente' ? 'Descontado' : 'Pendente'
    return await pb
      .collection('vales_adiantamentos')
      .update<ValeAdiantamento>(id, { status: novoStatus }, { expand: 'colaborador' })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('vales_adiantamentos').delete(id)
  },
}
