import pb from '@/lib/pocketbase/client'
import { SETORES, type Setor, type SetorInfo, type SetorConfigRecord } from '@/types/financeiro'

export interface SalvarSubdivisoesInput {
  setor: Setor | string
  subdivisoes: string[]
  nome?: string
  ordem?: number
  cor?: string
  cor_bg?: string
  cor_badge?: string
}

export function parseSubdivisoes(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val
      .map((item) => (typeof item === 'string' ? item.trim() : String(item).trim()))
      .filter((item) => item.length > 0)
  }
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val)
      if (Array.isArray(parsed)) {
        return parseSubdivisoes(parsed)
      }
    } catch {
      // String simples separada por vírgula ou item único
      return val
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
    }
  }
  return []
}

/**
 * Normaliza e mescla os dados vindos do banco de dados com a lista estática
 * padrão de fallback de SETORES em src/types/financeiro.ts.
 */
export function mesclarSetoresComFallback(
  records: SetorConfigRecord[] | null | undefined,
): Record<Setor, SetorInfo> {
  // Clona profundamente o padrão para nunca corromper a constante estática
  const resultado: Record<Setor, SetorInfo> = {
    contabil: {
      ...SETORES.contabil,
      subdivisoes: [...SETORES.contabil.subdivisoes],
    },
    marketing: {
      ...SETORES.marketing,
      subdivisoes: [...SETORES.marketing.subdivisoes],
    },
    cursos_treinamentos: {
      ...SETORES.cursos_treinamentos,
      subdivisoes: [...SETORES.cursos_treinamentos.subdivisoes],
    },
    certificado_digital: {
      ...SETORES.certificado_digital,
      subdivisoes: [...SETORES.certificado_digital.subdivisoes],
    },
  }

  if (!records || records.length === 0) {
    return resultado
  }

  for (const rec of records) {
    const key = rec.setor as Setor
    if (resultado[key]) {
      const subs = parseSubdivisoes(rec.subdivisoes)
      // Se tiver customização salva no banco (mesmo array vazio se limpo intencionalmente,
      // mas se estiver preenchido sobrepõe)
      if (Array.isArray(rec.subdivisoes)) {
        resultado[key].subdivisoes = subs
      }
      if (rec.nome) resultado[key].nome = rec.nome
      if (rec.cor) resultado[key].cor = rec.cor
      if (rec.cor_bg) resultado[key].corBg = rec.cor_bg
      if (rec.cor_badge) resultado[key].corBadge = rec.cor_badge
    }
  }

  return resultado
}

export const setoresService = {
  /**
   * Lista todos os registros da coleção setores_subdivisoes ordenados por ordem.
   */
  async listar(): Promise<SetorConfigRecord[]> {
    try {
      const records = await pb.collection('setores_subdivisoes').getFullList<SetorConfigRecord>({
        sort: 'ordem',
      })
      return records
    } catch (err) {
      console.warn('Erro ao listar setores_subdivisoes no PocketBase:', err)
      return []
    }
  },

  /**
   * Busca a configuração de um setor específico pelo identificador ('contabil', etc).
   */
  async buscarPorSetor(setorKey: Setor | string): Promise<SetorConfigRecord | null> {
    try {
      const record = await pb
        .collection('setores_subdivisoes')
        .getFirstListItem<SetorConfigRecord>(`setor = "${setorKey}"`)
      return record
    } catch {
      return null
    }
  },

  /**
   * Salva ou atualiza a lista de subdivisões de um setor.
   */
  async salvarSubdivisoes(setorKey: Setor, subdivisoes: string[]): Promise<SetorConfigRecord> {
    // Normalizar subdivisões: sem espaços extras, sem vazios, sem duplicados (case-insensitive)
    const subdivisoesLimpas: string[] = []
    const vistos = new Set<string>()

    for (const sub of subdivisoes) {
      const trim = sub.trim()
      if (!trim) continue
      const lower = trim.toLowerCase()
      if (!vistos.has(lower)) {
        vistos.add(lower)
        subdivisoesLimpas.push(trim)
      }
    }

    const existente = await this.buscarPorSetor(setorKey)
    const fallbackInfo = SETORES[setorKey]

    const payload = {
      setor: setorKey,
      nome: existente?.nome || fallbackInfo?.nome || setorKey,
      subdivisoes: subdivisoesLimpas,
      ordem:
        existente?.ordem ??
        (setorKey === 'contabil'
          ? 1
          : setorKey === 'marketing'
            ? 2
            : setorKey === 'cursos_treinamentos'
              ? 3
              : 4),
      cor: existente?.cor || fallbackInfo?.cor,
      cor_bg: existente?.cor_bg || fallbackInfo?.corBg,
      cor_badge: existente?.cor_badge || fallbackInfo?.corBadge,
    }

    if (existente) {
      return await pb
        .collection('setores_subdivisoes')
        .update<SetorConfigRecord>(existente.id, payload)
    }

    return await pb.collection('setores_subdivisoes').create<SetorConfigRecord>(payload)
  },

  /**
   * Adiciona uma nova subdivisão a um setor, validando se já não existe.
   */
  async adicionarSubdivisao(setorKey: Setor, novaSubdivisao: string): Promise<string[]> {
    const nomeLimpo = novaSubdivisao.trim()
    if (!nomeLimpo) {
      throw new Error('O nome da subdivisão não pode estar vazio.')
    }

    const existente = await this.buscarPorSetor(setorKey)
    const subdivisoesAtuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...(SETORES[setorKey]?.subdivisoes || [])]

    const jaExiste = subdivisoesAtuais.some((s) => s.toLowerCase() === nomeLimpo.toLowerCase())
    if (jaExiste) {
      throw new Error(`A subdivisão "${nomeLimpo}" já existe no setor selecionado.`)
    }

    const novasSubdivisoes = [...subdivisoesAtuais, nomeLimpo]
    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Renomeia uma subdivisão existente em um setor.
   */
  async renomearSubdivisao(
    setorKey: Setor,
    nomeAntigo: string,
    novoNome: string,
  ): Promise<string[]> {
    const limpoAntigo = nomeAntigo.trim()
    const limpoNovo = novoNome.trim()

    if (!limpoNovo) {
      throw new Error('O novo nome da subdivisão não pode estar vazio.')
    }

    const existente = await this.buscarPorSetor(setorKey)
    const subdivisoesAtuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...(SETORES[setorKey]?.subdivisoes || [])]

    // Se mudou para outro nome, verificar se o outro já existe
    if (limpoAntigo.toLowerCase() !== limpoNovo.toLowerCase()) {
      const duplicado = subdivisoesAtuais.some((s) => s.toLowerCase() === limpoNovo.toLowerCase())
      if (duplicado) {
        throw new Error(`Já existe uma subdivisão chamada "${limpoNovo}" neste setor.`)
      }
    }

    const novasSubdivisoes = subdivisoesAtuais.map((s) =>
      s.toLowerCase() === limpoAntigo.toLowerCase() ? limpoNovo : s,
    )

    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Remove uma subdivisão de um setor.
   */
  async removerSubdivisao(setorKey: Setor, nomeParaRemover: string): Promise<string[]> {
    const limpo = nomeParaRemover.trim().toLowerCase()
    const existente = await this.buscarPorSetor(setorKey)
    const subdivisoesAtuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...(SETORES[setorKey]?.subdivisoes || [])]

    const novasSubdivisoes = subdivisoesAtuais.filter((s) => s.toLowerCase() !== limpo)

    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Restaura as subdivisões padrão iniciais do código (SETORES) para um setor ou todos.
   */
  async restaurarPadrao(setorKey?: Setor): Promise<void> {
    if (setorKey) {
      const padrao = SETORES[setorKey]
      if (padrao) {
        await this.salvarSubdivisoes(setorKey, padrao.subdivisoes)
      }
    } else {
      const chaves: Setor[] = [
        'contabil',
        'marketing',
        'cursos_treinamentos',
        'certificado_digital',
      ]
      for (const k of chaves) {
        await this.salvarSubdivisoes(k, SETORES[k].subdivisoes)
      }
    }
  },
}
