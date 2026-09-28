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

// Cache em memória com TTL curto (3 minutos) para evitar requisições redundantes da lista de clientes
const CACHE_TTL_MS = 3 * 60 * 1000
let cacheClientes: Cliente[] | null = null
let cacheTimestamp = 0

export const clientesService = {
  /** Invalida manualmente o cache em memória (ex.: via eventos de Realtime ou após mutações) */
  invalidarCache(): void {
    cacheClientes = null
    cacheTimestamp = 0
  },

  async listar(forcarAtualizacao = false): Promise<Cliente[]> {
    const agora = Date.now()
    if (!forcarAtualizacao && cacheClientes && agora - cacheTimestamp < CACHE_TTL_MS) {
      return cacheClientes
    }

    const records = await pb.collection('clientes').getFullList<Cliente>({
      sort: 'nome',
    })
    cacheClientes = records
    cacheTimestamp = agora
    return records
  },

  async obterPorId(id: string): Promise<Cliente> {
    // Se o cliente já estiver no cache atualizado, podemos usar como fallback rápido
    if (cacheClientes) {
      const emCache = cacheClientes.find((c) => c.id === id)
      if (emCache) return emCache
    }
    return await pb.collection('clientes').getOne<Cliente>(id)
  },

  async criar(data: ClienteInput): Promise<Cliente> {
    const criado = await pb.collection('clientes').create<Cliente>(data)
    clientesService.invalidarCache()
    return criado
  },

  async atualizar(id: string, data: Partial<ClienteInput>): Promise<Cliente> {
    const atualizado = await pb.collection('clientes').update<Cliente>(id, data)
    clientesService.invalidarCache()
    return atualizado
  },

  async excluir(id: string): Promise<boolean> {
    const res = await pb.collection('clientes').delete(id)
    clientesService.invalidarCache()
    return res
  },
}
