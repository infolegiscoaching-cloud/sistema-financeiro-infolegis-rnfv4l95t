import pb from '@/lib/pocketbase/client'
import type { Devedor, TipoDevedor, SetorDevedor, StatusDevedor } from '@/types/financeiro'
import { auditService } from '@/services/audit'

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
    const dev = await pb.collection('devedores').create<Devedor>(data)
    auditService.registrar({
      acao: 'Cadastro de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Devedor "${dev.nome}" cadastrado com débito em aberto de R$ ${Number(dev.valor_em_aberto || 0).toFixed(2)}.`,
    })
    return dev
  },

  async atualizar(id: string, data: Partial<DevedorInput>): Promise<Devedor> {
    const updated = await pb.collection('devedores').update<Devedor>(id, data)
    auditService.registrar({
      acao: 'Edição de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Devedor "${updated.nome}" atualizado. Status: ${updated.status}.`,
    })
    return updated
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('devedores').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Registro de Devedor ID ${id} excluído.`,
    })
    return result
  },
}
