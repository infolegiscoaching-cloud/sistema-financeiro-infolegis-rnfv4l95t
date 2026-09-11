import pb from '@/lib/pocketbase/client'
import type { Devedor, TipoDevedor, SetorDevedor, StatusDevedor } from '@/types/financeiro'

export interface DevedorInput {
  nome: string
  tipo: TipoDevedor
  cpf_cnpj?: string
  telefone?: string
  whatsapp?: string
  email?: string
  setor: SetorDevedor
  centro_custo?: string
  descricao_divida?: string
  valor_total: number
  valor_em_aberto: number
  parcelas_em_aberto?: number
  data_vencimento?: string
  status: StatusDevedor
  observacao?: string
  origem_referencia_id?: string
  origem_tipo?: string
}

export const devedoresService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<Devedor[]> {
    return await pb.collection('devedores').getFullList<Devedor>({
      filter: options?.filter,
      sort: options?.sort || '-created',
    })
  },

  async obterPorId(id: string): Promise<Devedor> {
    return await pb.collection('devedores').getOne<Devedor>(id)
  },

  async criar(data: DevedorInput): Promise<Devedor> {
    return await pb.collection('devedores').create<Devedor>(data)
  },

  async atualizar(id: string, data: Partial<DevedorInput>): Promise<Devedor> {
    return await pb.collection('devedores').update<Devedor>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('devedores').delete(id)
  },
}
