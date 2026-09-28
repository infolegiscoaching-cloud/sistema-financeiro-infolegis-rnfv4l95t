import pb from '@/lib/pocketbase/client'
import type { ContaBancaria, TipoContaBancaria } from '@/types/financeiro'

export interface ContaInput {
  nome: string
  instituicao: string
  tipo?: TipoContaBancaria
  observacao?: string
}

// Cache em memória com TTL curto (3 minutos) para contas bancárias/caixas
const CACHE_TTL_MS = 3 * 60 * 1000
let cacheContas: ContaBancaria[] | null = null
let cacheTimestamp = 0

export const contasService = {
  /** Invalida manualmente o cache em memória (ex.: via eventos de Realtime ou após mutações) */
  invalidarCache(): void {
    cacheContas = null
    cacheTimestamp = 0
  },

  async listar(forcarAtualizacao = false): Promise<ContaBancaria[]> {
    const agora = Date.now()
    if (!forcarAtualizacao && cacheContas && agora - cacheTimestamp < CACHE_TTL_MS) {
      return cacheContas
    }

    const records = await pb.collection('contas').getFullList<ContaBancaria>({
      sort: 'nome',
    })
    cacheContas = records
    cacheTimestamp = agora
    return records
  },

  async obter(id: string): Promise<ContaBancaria> {
    if (cacheContas) {
      const emCache = cacheContas.find((c) => c.id === id)
      if (emCache) return emCache
    }
    return await pb.collection('contas').getOne<ContaBancaria>(id)
  },

  async criar(data: ContaInput): Promise<ContaBancaria> {
    const criada = await pb.collection('contas').create<ContaBancaria>(data)
    contasService.invalidarCache()
    return criada
  },

  async atualizar(id: string, data: Partial<ContaInput>): Promise<ContaBancaria> {
    const atualizada = await pb.collection('contas').update<ContaBancaria>(id, data)
    contasService.invalidarCache()
    return atualizada
  },

  async excluir(id: string): Promise<boolean> {
    const res = await pb.collection('contas').delete(id)
    contasService.invalidarCache()
    return res
  },
}
