import pb from '@/lib/pocketbase/client'
import type { Cliente, TipoCliente } from '@/types/financeiro'

export interface ClienteInput {
  nome: string
  tipo: TipoCliente
  nome_socio?: string
  cpf_cnpj?: string
  cpf?: string
  cnpj?: string
  telefone?: string
  whatsapp?: string
  email?: string
  endereco?: string
  cidade?: string
  estado?: string
  cep?: string
  endereco_socio?: string
  cidade_socio?: string
  estado_socio?: string
  cep_socio?: string
  observacao?: string
  nome_fantasia?: string
  situacao_cadastral?: string
  data_situacao_cadastral?: string
  cnae_principal_codigo?: string
  cnae_principal_descricao?: string
  natureza_juridica?: string
  porte?: string
  quadro_socios?: Cliente['quadro_socios']
  data_abertura?: string
  capital_social?: number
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
