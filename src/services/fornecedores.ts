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

// Cache em memória de curto prazo (3 minutos) com invalidação automática em mutações
// Acelera a abertura do Contas a Pagar e de filtros de fornecedor
let cacheFornecedores: { dados: Fornecedor[]; timestamp: number } | null = null
const TTL_CACHE_MS = 3 * 60 * 1000

export const fornecedoresService = {
  async listar(forcarAtualizacao = false): Promise<Fornecedor[]> {
    const agora = Date.now()
    if (
      !forcarAtualizacao &&
      cacheFornecedores &&
      agora - cacheFornecedores.timestamp < TTL_CACHE_MS
    ) {
      return cacheFornecedores.dados
    }

    const records = await pb.collection('fornecedores').getFullList<Fornecedor>({
      sort: 'nome',
    })

    cacheFornecedores = {
      dados: records,
      timestamp: agora,
    }

    return records
  },

  invalidarCache(): void {
    cacheFornecedores = null
  },

  async obterPorId(id: string): Promise<Fornecedor> {
    return await pb.collection('fornecedores').getOne<Fornecedor>(id)
  },

  async criar(data: FornecedorInput): Promise<Fornecedor> {
    const novo = await pb.collection('fornecedores').create<Fornecedor>(data)
    this.invalidarCache()
    return novo
  },

  async atualizar(id: string, data: Partial<FornecedorInput>): Promise<Fornecedor> {
    const atualizado = await pb.collection('fornecedores').update<Fornecedor>(id, data)
    this.invalidarCache()
    return atualizado
  },

  async excluir(id: string): Promise<boolean> {
    const resultado = await pb.collection('fornecedores').delete(id)
    this.invalidarCache()
    return resultado
  },
}
