import pb from '@/lib/pocketbase/client'
import { SETORES, Setor, SetorConfigRecord, SetorInfo } from '@/types/financeiro'

export interface SalvarSubdivisoesInput {
  setor: Setor | string
  subdivisoes: string[]
  nome?: string
  ordem?: number
  cor?: string
  cor_bg?: string
  cor_badge?: string
}

export interface SalvarSetorInput {
  setor?: string // Se vazio/novo, será gerado slug a partir do nome
  nome: string
  subdivisoes?: string[]
  ordem?: number
  cor?: string
  cor_bg?: string
  cor_badge?: string
}

export interface ImpactoRemocaoSetor {
  contasReceber: number
  contasPagar: number
  devedores: number
  classificacoes: number
  podeExcluirDireto: boolean
}

export const PALETA_CORES_PADRAO = [
  {
    cor: '#7DB8FF',
    bg: 'bg-sky-400/10',
    badge: 'bg-sky-400/20 text-sky-300 border border-sky-400/30',
  },
  { cor: '#7C3AED', bg: 'bg-[#7C3AED]/10', badge: 'bg-[#7C3AED] text-white' },
  { cor: '#EA580C', bg: 'bg-[#EA580C]/10', badge: 'bg-[#EA580C] text-white' },
  { cor: '#059669', bg: 'bg-[#059669]/10', badge: 'bg-[#059669] text-white' },
  { cor: '#0284C7', bg: 'bg-[#0284C7]/10', badge: 'bg-[#0284C7] text-white' },
  { cor: '#D97706', bg: 'bg-[#D97706]/10', badge: 'bg-[#D97706] text-white' },
  { cor: '#DC2626', bg: 'bg-[#DC2626]/10', badge: 'bg-[#DC2626] text-white' },
  { cor: '#4F46E5', bg: 'bg-[#4F46E5]/10', badge: 'bg-[#4F46E5] text-white' },
  { cor: '#0D9488', bg: 'bg-[#0D9488]/10', badge: 'bg-[#0D9488] text-white' },
]

/**
 * Normaliza cores de setor legadas que ficam ilegíveis sobre o tema escuro grafite
 * (#0F4C81 / #0C3D68 = azul-marinho escuro). Mapeadas para o azul claro do padrão
 * "Projeção semanal" (card do Dashboard Executivo) — texto azul claro legível.
 */
export const CORES_SETOR_LEGADO_MAP: Record<string, string> = {
  '#0F4C81': '#7DB8FF',
  '#0C3D68': '#7DB8FF',
  '#1E3A8A': '#7DB8FF',
  '#0A3255': '#7DB8FF',
}

/** Cor azul clara legível usada como referência (padrão do card "Projeção semanal") */
export const COR_AZUL_SETOR_PADRAO = '#7DB8FF'

/** Mapeia uma cor de setor (vinda do banco ou do código) para um tom legível no tema escuro */
export function normalizarCorSetor(cor?: string | null): string {
  if (!cor) return COR_AZUL_SETOR_PADRAO
  const normalizada = CORES_SETOR_LEGADO_MAP[cor.trim().toUpperCase()]
  if (normalizada) return normalizada
  return cor.trim()
}

/**
 * Normaliza classes Tailwind de cor de setor gravadas no banco (ex.: cor_bg / cor_badge),
 * trocando classes do azul-marinho escuro ilegível (#0F4C81) por classes seguras do azul
 * claro do padrão "Projeção semanal" (bg-sky-400/10 / badge text-sky-300 translúcido).
 * Classes de outros setores (roxo, laranja, verde...) permanecem intocadas.
 */
export function normalizarClasseCorLegada(classe?: string | null): string {
  if (!classe) return ''
  const legada = /#0F4C81|#0C3D68/i.test(classe)
  if (!legada) return classe
  // Badge sólido com texto branco → badge translúcido azul claro legível sobre o grafite
  if (/text-white/.test(classe)) {
    return 'bg-sky-400/20 text-sky-300 border border-sky-400/30'
  }
  return 'bg-sky-400/10'
}

export function gerarSlugSetor(nome: string): string {
  const normalizado = nome
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return normalizado || `setor_${Date.now()}`
}

/**
 * Converte o campo subdivisoes (que no PocketBase pode vir como JSON array ou string)
 * em um array de strings limpo e sem repetições.
 */
export function parseSubdivisoes(raw: unknown): string[] {
  if (!raw) return []
  if (Array.isArray(raw)) {
    return (
      raw
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        .map((item: any) => {
          if (typeof item === 'string') return item.trim()
          if (item && typeof item === 'object' && item.nome) return String(item.nome).trim()
          return String(item || '').trim()
        })
        .filter((s): s is string => typeof s === 'string' && s.length > 0)
    )
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw)
      return parseSubdivisoes(parsed)
    } catch {
      return raw
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
    }
  }
  return []
}

/**
 * Mescla registros vindos do PocketBase com os padrões de SETORES em src/types/financeiro.ts
 * Se houver registros no banco, eles têm precedência. Setores customizados criados pelo usuário
 * também são preservados e ordenados.
 */
export function mesclarSetoresComFallback(records: SetorConfigRecord[]): Record<string, SetorInfo> {
  const resultado: Record<string, SetorInfo> = {}

  // Se não há nenhum registro no banco, retorna o fallback exato dos padrões de código
  if (!records || records.length === 0) {
    Object.entries(SETORES).forEach(([chave, info]) => {
      resultado[chave] = {
        id: chave,
        nome: info.nome,
        cor: info.cor,
        corBg: info.corBg,
        corBadge: info.corBadge,
        subdivisoes: [...info.subdivisoes],
      }
    })
    return resultado
  }

  // Ordena os registros vindos do banco
  const ordenados = [...records].sort((a, b) => (a.ordem ?? 99) - (b.ordem ?? 99))

  // Popula os setores a partir dos registros do banco
  ordenados.forEach((r, idx) => {
    const chave = r.setor
    if (!chave) return
    // Se estiver explicitamente desativado, não inclui
    if (r.ativo === false) return

    const padrao = (SETORES as Record<string, SetorInfo>)[chave]
    const corIdx = idx % PALETA_CORES_PADRAO.length
    const corPadrao = PALETA_CORES_PADRAO[corIdx]

    const subs = parseSubdivisoes(r.subdivisoes)
    resultado[chave] = {
      id: chave,
      nome: (r.nome && r.nome.trim()) || padrao?.nome || chave,
      cor: normalizarCorSetor(r.cor || padrao?.cor || corPadrao.cor),
      corBg: normalizarClasseCorLegada(r.cor_bg || padrao?.corBg || corPadrao.bg),
      corBadge: normalizarClasseCorLegada(r.cor_badge || padrao?.corBadge || corPadrao.badge),
      subdivisoes: subs.length > 0 ? subs : padrao ? [...padrao.subdivisoes] : [],
    }
  })

  // Se algum dos padrões do código não foi cadastrado ainda nem desativado no banco,
  // inclui-o como padrão caso o banco não tenha nenhum registro (nem ativo nem inativo) dele
  Object.entries(SETORES).forEach(([chave, info]) => {
    const reg = records.find((rec) => rec.setor === chave)
    // Se há registro no banco (seja ativo ou inativo), respeitamos a decisão do banco
    if (!reg) {
      resultado[chave] = {
        id: chave,
        nome: info.nome,
        cor: info.cor,
        corBg: info.corBg,
        corBadge: info.corBadge,
        subdivisoes: [...info.subdivisoes],
      }
    }
  })

  return resultado
}

export const setoresService = {
  /**
   * Retorna todos os registros salvos na coleção 'setores_subdivisoes'.
   */
  async listar(): Promise<SetorConfigRecord[]> {
    try {
      const records = await pb.collection('setores_subdivisoes').getFullList<SetorConfigRecord>({
        sort: 'ordem,created',
      })
      return records
    } catch (err) {
      console.warn('Erro ao listar setores_subdivisoes do PocketBase:', err)
      return []
    }
  },

  /**
   * Retorna um mapa de SetorInfo unindo banco + fallback de código.
   */
  async obterMapaSetores(): Promise<Record<string, SetorInfo>> {
    const records = await this.listar()
    return mesclarSetoresComFallback(records)
  },

  /**
   * Busca um setor específico por sua chave/id.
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
   * Cria um novo setor no banco de dados.
   */
  async criarSetor(input: SalvarSetorInput): Promise<SetorConfigRecord> {
    const nomeLimpo = input.nome.trim()
    if (!nomeLimpo) {
      throw new Error('O nome do setor é obrigatório')
    }

    let chave = input.setor?.trim() || gerarSlugSetor(nomeLimpo)
    // Verificar se já existe setor com esta chave
    const existente = await this.buscarPorSetor(chave)
    if (existente) {
      // Se já existe, garante um sufixo único caso o usuário esteja criando outro com mesmo nome
      chave = `${chave}_${Date.now().toString().slice(-4)}`
    }

    const todos = await this.listar()
    const proximaOrdem =
      input.ordem ?? (todos.length > 0 ? Math.max(...todos.map((t) => t.ordem ?? 0)) + 1 : 10)
    const corIdx = proximaOrdem % PALETA_CORES_PADRAO.length
    const paleta = PALETA_CORES_PADRAO[corIdx]

    const subdivisoes =
      input.subdivisoes && input.subdivisoes.length > 0 ? input.subdivisoes : [nomeLimpo]

    const record = await pb.collection('setores_subdivisoes').create<SetorConfigRecord>({
      setor: chave,
      nome: nomeLimpo,
      subdivisoes,
      ordem: proximaOrdem,
      ativo: true,
      cor: input.cor || paleta.cor,
      cor_bg: input.cor_bg || paleta.bg,
      cor_badge: input.cor_badge || paleta.badge,
    })

    return record
  },

  /**
   * Renomeia o setor e (opcionalmente) atualiza a nomenclatura em todos os registros
   * vinculados em contas_receber, contas_pagar, devedores e classificações aprendidas.
   */
  async renomearSetor(
    setorKey: string,
    novoNome: string,
    opcoes?: {
      cor?: string
      cor_bg?: string
      cor_badge?: string
    },
  ): Promise<SetorConfigRecord> {
    const nomeLimpo = novoNome.trim()
    if (!nomeLimpo) {
      throw new Error('O nome do setor não pode ser vazio')
    }

    const existente = await this.buscarPorSetor(setorKey)
    const fallbackInfo = (SETORES as Record<string, SetorInfo>)[setorKey]

    if (existente) {
      return await pb.collection('setores_subdivisoes').update<SetorConfigRecord>(existente.id, {
        nome: nomeLimpo,
        ativo: true,
        ...(opcoes?.cor ? { cor: opcoes.cor } : {}),
        ...(opcoes?.cor_bg ? { cor_bg: opcoes.cor_bg } : {}),
        ...(opcoes?.cor_badge ? { cor_badge: opcoes.cor_badge } : {}),
      })
    }

    // Se ainda não estava gravado no banco (estava apenas no fallback de código), grava agora
    const todos = await this.listar()
    const record = await pb.collection('setores_subdivisoes').create<SetorConfigRecord>({
      setor: setorKey,
      nome: nomeLimpo,
      subdivisoes: fallbackInfo?.subdivisoes || [nomeLimpo],
      ativo: true,
      ordem:
        setorKey === 'contabil'
          ? 1
          : setorKey === 'marketing'
            ? 2
            : setorKey === 'cursos_treinamentos'
              ? 3
              : setorKey === 'certificado_digital'
                ? 4
                : todos.length + 1,
      cor: opcoes?.cor || fallbackInfo?.cor || '#7DB8FF',
      cor_bg: opcoes?.cor_bg || fallbackInfo?.corBg || 'bg-sky-400/10',
      cor_badge:
        opcoes?.cor_badge ||
        fallbackInfo?.corBadge ||
        'bg-sky-400/20 text-sky-300 border border-sky-400/30',
    })

    return record
  },

  /**
   * Salva as subdivisões de um setor (cria o registro caso ainda não exista no banco).
   */
  async salvarSubdivisoes(setorKey: string, subdivisoes: string[]): Promise<SetorConfigRecord> {
    const existente = await this.buscarPorSetor(setorKey)
    const fallbackInfo = (SETORES as Record<string, SetorInfo>)[setorKey]

    const payload = {
      setor: setorKey,
      nome: existente?.nome || fallbackInfo?.nome || setorKey,
      subdivisoes: subdivisoes.map((s) => s.trim()).filter(Boolean),
      ativo: existente?.ativo !== undefined ? existente.ativo : true,
      ordem:
        existente?.ordem ??
        (setorKey === 'contabil'
          ? 1
          : setorKey === 'marketing'
            ? 2
            : setorKey === 'cursos_treinamentos'
              ? 3
              : setorKey === 'certificado_digital'
                ? 4
                : 10),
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
   * Adiciona uma subdivisão a um setor.
   */
  async adicionarSubdivisao(setorKey: string, novaSubdivisao: string): Promise<string[]> {
    const nomeLimpo = novaSubdivisao.trim()
    if (!nomeLimpo) {
      throw new Error('O nome da subdivisão não pode ser vazio')
    }

    const existente = await this.buscarPorSetor(setorKey)
    const atuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...((SETORES as Record<string, SetorInfo>)[setorKey]?.subdivisoes || [])]

    if (atuais.some((s) => s.toLowerCase() === nomeLimpo.toLowerCase())) {
      throw new Error(`A subdivisão "${nomeLimpo}" já existe neste setor`)
    }

    const novasSubdivisoes = [...atuais, nomeLimpo]
    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Edita o nome de uma subdivisão existente.
   */
  async editarSubdivisao(
    setorKey: string,
    nomeAntigo: string,
    novoNome: string,
  ): Promise<string[]> {
    const antigoLimpo = nomeAntigo.trim()
    const novoLimpo = novoNome.trim()

    if (!novoLimpo) {
      throw new Error('O novo nome da subdivisão não pode ser vazio')
    }

    const existente = await this.buscarPorSetor(setorKey)
    const atuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...((SETORES as Record<string, SetorInfo>)[setorKey]?.subdivisoes || [])]

    const indice = atuais.findIndex((s) => s === antigoLimpo)
    if (indice === -1) {
      throw new Error(`Subdivisão "${antigoLimpo}" não encontrada`)
    }

    const jaExisteOutra = atuais.some(
      (s, idx) => idx !== indice && s.toLowerCase() === novoLimpo.toLowerCase(),
    )
    if (jaExisteOutra) {
      throw new Error(`Já existe uma subdivisão chamada "${novoLimpo}" neste setor`)
    }

    const novasSubdivisoes = [...atuais]
    novasSubdivisoes[indice] = novoLimpo

    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Remove uma subdivisão de um setor.
   * Regra de integridade: todo setor precisa ter pelo menos uma subdivisão ativa.
   * Se a remoção deixaria o setor sem nenhuma subdivisão, lança um erro amigável em pt-BR.
   */
  async removerSubdivisao(setorKey: string, nomeParaRemover: string): Promise<string[]> {
    const existente = await this.buscarPorSetor(setorKey)
    const atuais = existente
      ? parseSubdivisoes(existente.subdivisoes)
      : [...((SETORES as Record<string, SetorInfo>)[setorKey]?.subdivisoes || [])]

    const novasSubdivisoes = atuais.filter((s) => s !== nomeParaRemover.trim())
    if (novasSubdivisoes.length === 0) {
      throw new Error(
        'O setor precisa ter pelo menos uma subdivisão. Cadastre outra antes de remover esta.',
      )
    }

    await this.salvarSubdivisoes(setorKey, novasSubdivisoes)
    return novasSubdivisoes
  },

  /**
   * Verifica quantos registros vinculados existem a um setor antes de excluí-lo.
   */
  async verificarImpactoRemocao(setorKey: string): Promise<ImpactoRemocaoSetor> {
    let crCount = 0
    let cpCount = 0
    let devCount = 0
    let classCount = 0

    try {
      const cr = await pb.collection('contas_receber').getList(1, 1, {
        filter: `setor = "${setorKey}"`,
      })
      crCount = cr.totalItems
    } catch {
      /* intentionally ignored */
    }

    try {
      const cp = await pb.collection('contas_pagar').getList(1, 1, {
        filter: `setor = "${setorKey}"`,
      })
      cpCount = cp.totalItems
    } catch {
      /* intentionally ignored */
    }

    try {
      const dev = await pb.collection('devedores').getList(1, 1, {
        filter: `setor = "${setorKey}"`,
      })
      devCount = dev.totalItems
    } catch {
      /* intentionally ignored */
    }

    try {
      const ca = await pb.collection('classificacoes_aprendidas').getList(1, 1, {
        filter: `setor = "${setorKey}"`,
      })
      classCount = ca.totalItems
    } catch {
      /* intentionally ignored */
    }

    return {
      contasReceber: crCount,
      contasPagar: cpCount,
      devedores: devCount,
      classificacoes: classCount,
      podeExcluirDireto: crCount === 0 && cpCount === 0 && devCount === 0,
    }
  },

  /**
   * Remove um setor do banco.
   * Se for um dos 4 fixos de código, para não reaparecer no fallback ele pode ser marcado como oculto
   * ou deletado (e caso seja deletado, se o usuário reabrir sem nada no banco o fallback aplica).
   * Para permitir remoção permanente até dos fixos, deletamos o registro da coleção e se for um dos fixos
   * criamos um registro com flag especial ou subdivisoes vazias / deletamos.
   */
  async removerSetor(setorKey: string): Promise<void> {
    const existente = await this.buscarPorSetor(setorKey)
    const ehPadrao = Boolean((SETORES as Record<string, SetorInfo>)[setorKey])

    // Verifica se possui vínculos em contas a receber, contas a pagar, devedores ou classificações
    const impacto = await this.verificarImpactoRemocao(setorKey)
    const temVinculos = !impacto.podeExcluirDireto

    if (temVinculos || ehPadrao) {
      // Regra: setor com vínculos (ou nativo do sistema) é inativado (ativo: false),
      // garantindo que não quebre integridade relacional nem histórico
      if (existente) {
        await pb.collection('setores_subdivisoes').update(existente.id, {
          ativo: false,
        })
      } else {
        await pb.collection('setores_subdivisoes').create({
          setor: setorKey,
          nome: (SETORES as Record<string, SetorInfo>)[setorKey]?.nome || setorKey,
          subdivisoes: [],
          ativo: false,
        })
      }
    } else {
      // Sem vínculos e customizado: remoção física direta do banco
      if (existente) {
        await pb.collection('setores_subdivisoes').delete(existente.id)
      }
    }
  },

  /**
   * Restaura as subdivisões para a lista original de código.
   */
  async restaurarPadrao(setorKey?: string): Promise<void> {
    if (setorKey) {
      const padrao = (SETORES as Record<string, SetorInfo>)[setorKey]
      if (padrao) {
        await this.salvarSubdivisoes(setorKey, padrao.subdivisoes)
      }
    } else {
      for (const [key, info] of Object.entries(SETORES)) {
        await this.salvarSubdivisoes(key, info.subdivisoes)
      }
    }
  },
}
