import pb from '@/lib/pocketbase/client'
import type { Cliente, TipoCliente } from '@/types/financeiro'

export interface ClienteInput {
  nome: string
  tipo: TipoCliente
  cpf_cnpj?: string
  telefone?: string
  whatsapp?: string
  email?: string
  endereco?: string
  cidade?: string
  estado?: string
  cep?: string
  observacao?: string
}

export const clientesService = {
  async listar(): Promise<Cliente[]> {
    const records = await pb.collection('clientes').getFullList<Cliente>({
      sort: 'nome',
    })
    return records
  },

  async obterPorId(id: string): Promise<Cliente> {
    return await pb.collection('clientes').getOne<Cliente>(id)
  },

  async criar(data: ClienteInput): Promise<Cliente> {
    return await pb.collection('clientes').create<Cliente>(data)
  },

  async atualizar(id: string, data: Partial<ClienteInput>): Promise<Cliente> {
    return await pb.collection('clientes').update<Cliente>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('clientes').delete(id)
  },
}
