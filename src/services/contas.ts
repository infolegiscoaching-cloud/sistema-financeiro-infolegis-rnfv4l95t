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

/** ID fixo do registro da Conta Sicredi no banco de dados PocketBase */
export const ID_CONTA_SICREDI_PADRAO = '45oclxo59xa0ol8'

/**
 * Retorna o ID da conta bancária padrão (Sicredi como prioridade absoluta).
 * Procura primeiro pelo ID fixo da Sicredi (45oclxo59xa0ol8),
 * em seguida por qualquer conta cuja instituição contenha "Sicredi",
 * com fallback para a primeira conta da lista se existir, ou o fallback fornecido.
 */
export function obterIdContaPadraoSicredi(
  contas: ContaBancaria[],
  fallback: string = 'nenhuma',
): string {
  if (!contas || contas.length === 0) return fallback

  // 1. Prioridade máxima: ID conhecido da Conta Sicredi
  const porId = contas.find((c) => c.id === ID_CONTA_SICREDI_PADRAO)
  if (porId) return porId.id

  // 2. Procura por instituição contendo "Sicredi"
  const porInstituicao = contas.find((c) => (c.instituicao || '').toLowerCase().includes('sicred'))
  if (porInstituicao) return porInstituicao.id

  // 3. Procura por nome contendo "Sicredi"
  const porNome = contas.find((c) => (c.nome || '').toLowerCase().includes('sicred'))
  if (porNome) return porNome.id

  // 4. Fallback: primeira conta cadastrada na lista
  return contas[0].id
}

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
