import pb from '@/lib/pocketbase/client'
import type { Fornecedor, TipoFornecedor } from '@/types/financeiro'

export interface FornecedorInput {
  nome: string
  tipo: TipoFornecedor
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

export const fornecedoresService = {
  async listar(): Promise<Fornecedor[]> {
    const records = await pb.collection('fornecedores').getFullList<Fornecedor>({
      sort: 'nome',
    })
    return records
  },

  async obterPorId(id: string): Promise<Fornecedor> {
    return await pb.collection('fornecedores').getOne<Fornecedor>(id)
  },

  async criar(data: FornecedorInput): Promise<Fornecedor> {
    return await pb.collection('fornecedores').create<Fornecedor>(data)
  },

  async atualizar(id: string, data: Partial<FornecedorInput>): Promise<Fornecedor> {
    return await pb.collection('fornecedores').update<Fornecedor>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('fornecedores').delete(id)
  },
}
