import pb from '@/lib/pocketbase/client'
import type { ClassificacaoAprendida, Setor, CursoEspecifico } from '@/types/financeiro'

export interface ClassificacaoAprendidaInput {
  user?: string | null
  descricao: string
  termo_chave?: string
  setor: Setor
  curso?: string | null
  origem_lancamento?: 'pagar' | 'receber'
  vezes_usado?: number
}

export const classificacoesService = {
  async listar(): Promise<ClassificacaoAprendida[]> {
    try {
      return await pb.collection('classificacoes_aprendidas').getFullList<ClassificacaoAprendida>({
        sort: '-vezes_usado,-updated',
      })
    } catch (err) {
      console.warn('Erro ao listar classificações aprendidas:', err)
      return []
    }
  },

  async salvarCorrecao(params: {
    descricao: string
    setor: Setor
    curso?: string | null
    origem_lancamento?: 'pagar' | 'receber'
    userId?: string | null
  }): Promise<ClassificacaoAprendida | null> {
    const rawDescricao = params.descricao.trim()
    if (!rawDescricao) return null

    const termoNormalizado = normalizarTexto(rawDescricao)
    if (!termoNormalizado) return null

    try {
      // Verifica se já existe um registro para o mesmo termo exato ou descrição similar
      const records = await pb
        .collection('classificacoes_aprendidas')
        .getList<ClassificacaoAprendida>(1, 1, {
          filter: `termo_chave = "${escapeFilter(termoNormalizado)}"`,
        })

      if (records.items.length > 0) {
        const item = records.items[0]
        const vezesAtual = (item.vezes_usado || 1) + 1
        const atualizado = await pb
          .collection('classificacoes_aprendidas')
          .update<ClassificacaoAprendida>(item.id, {
            setor: params.setor,
            curso: params.curso || null,
            origem_lancamento: params.origem_lancamento || item.origem_lancamento,
            vezes_usado: vezesAtual,
            user: params.userId || item.user || null,
          })
        return atualizado
      }

      // Se não existe, cria novo
      const novo = await pb.collection('classificacoes_aprendidas').create<ClassificacaoAprendida>({
        descricao: rawDescricao,
        termo_chave: termoNormalizado,
        setor: params.setor,
        curso: params.curso || null,
        origem_lancamento: params.origem_lancamento || null,
        vezes_usado: 1,
        user: params.userId || null,
      })
      return novo
    } catch (err) {
      console.warn('Falha ao salvar aprendizado de classificação:', err)
      return null
    }
  },

  async excluir(id: string): Promise<boolean> {
    try {
      return await pb.collection('classificacoes_aprendidas').delete(id)
    } catch (err) {
      console.warn('Erro ao excluir classificação aprendida:', err)
      return false
    }
  },
}

function escapeFilter(val: string): string {
  return val.replace(/["\\]/g, '\\$&')
}

/**
 * Remove acentos, pontuações extras e coloca em minúsculas
 */
export function normalizarTexto(txt: string): string {
  if (!txt) return ''
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// -------------------------------------------------------------
// Dicionário Heurístico de Palavras-Chave por Setor
// -------------------------------------------------------------
interface RegraPalavraChave {
  termo: string
  peso: number
  cursoSugerido?: CursoEspecifico
}

export const REGRAS_HEURISTICAS: Record<Setor, RegraPalavraChave[]> = {
  contabil: [
    { termo: 'material de escritorio', peso: 5 },
    { termo: 'material de escritorio', peso: 5 },
    { termo: 'escritorio', peso: 3 },
    { termo: 'papelaria', peso: 3 },
    { termo: 'taxa de orgao', peso: 5 },
    { termo: 'taxa', peso: 2 },
    { termo: 'orgao', peso: 2 },
    { termo: 'darf', peso: 5 },
    { termo: 'das', peso: 4 },
    { termo: 'simples nacional', peso: 5 },
    { termo: 'fgts', peso: 4 },
    { termo: 'inss', peso: 4 },
    { termo: 'folha de pagamento', peso: 4 },
    { termo: 'honorarios', peso: 4 },
    { termo: 'honorario', peso: 4 },
    { termo: 'honorarios contabeis', peso: 6 },
    { termo: 'contabil', peso: 4 },
    { termo: 'contabilidade', peso: 4 },
    { termo: 'contador', peso: 4 },
    { termo: 'juridico', peso: 4 },
    { termo: 'advocacia', peso: 4 },
    { termo: 'cartorio', peso: 4 },
    { termo: 'alvara', peso: 4 },
    { termo: 'junta comercial', peso: 5 },
    { termo: 'receita federal', peso: 5 },
    { termo: 'tributario', peso: 4 },
    { termo: 'tributo', peso: 3 },
    { termo: 'imposto', peso: 3 },
    { termo: 'auditoria', peso: 4 },
    { termo: 'consultoria contabil', peso: 5 },
    { termo: 'consultoria tributaria', peso: 5 },
    { termo: 'balanco', peso: 4 },
    { termo: 'irpf', peso: 5 },
    { termo: 'irpj', peso: 5 },
    { termo: 'abertura de empresa', peso: 5 },
    { termo: 'alteracao contratual', peso: 5 },
  ],
  marketing: [
    { termo: 'anuncio', peso: 5 },
    { termo: 'anuncios', peso: 5 },
    { termo: 'rede social', peso: 5 },
    { termo: 'redes sociais', peso: 5 },
    { termo: 'instagram', peso: 5 },
    { termo: 'facebook', peso: 5 },
    { termo: 'meta ads', peso: 5 },
    { termo: 'google ads', peso: 5 },
    { termo: 'impulsionamento', peso: 5 },
    { termo: 'trafego', peso: 5 },
    { termo: 'trafego pago', peso: 6 },
    { termo: 'campanha', peso: 4 },
    { termo: 'marketing', peso: 5 },
    { termo: 'publicidade', peso: 4 },
    { termo: 'propaganda', peso: 4 },
    { termo: 'social media', peso: 5 },
    { termo: 'criativo', peso: 3 },
    { termo: 'design grafico', peso: 4 },
    { termo: 'banner', peso: 3 },
    { termo: 'panfleto', peso: 3 },
    { termo: 'flyer', peso: 3 },
    { termo: 'midia', peso: 3 },
    { termo: 'branding', peso: 4 },
    { termo: 'copywriting', peso: 4 },
    { termo: 'influencer', peso: 4 },
    { termo: 'divulgacao', peso: 3 },
    { termo: 'email marketing', peso: 5 },
  ],
  cursos_treinamentos: [
    { termo: 'material didatico', peso: 5 },
    { termo: 'didatico', peso: 4 },
    { termo: 'curso de ingles', peso: 6, cursoSugerido: 'Curso de Inglês' },
    { termo: 'curso ingles', peso: 6, cursoSugerido: 'Curso de Inglês' },
    { termo: 'ingles', peso: 4, cursoSugerido: 'Curso de Inglês' },
    { termo: 'curso de informatica', peso: 6, cursoSugerido: 'Curso de Informática' },
    { termo: 'curso informatica', peso: 6, cursoSugerido: 'Curso de Informática' },
    { termo: 'informatica', peso: 4, cursoSugerido: 'Curso de Informática' },
    { termo: 'empreendedorismo e negocios', peso: 6, cursoSugerido: 'Empreendedorismo e Negócios' },
    { termo: 'empreendedorismo', peso: 4, cursoSugerido: 'Empreendedorismo e Negócios' },
    { termo: 'assistente administrativo', peso: 6, cursoSugerido: 'Assistente Administrativo' },
    { termo: 'administrativo', peso: 3, cursoSugerido: 'Assistente Administrativo' },
    { termo: 'curso', peso: 3 },
    { termo: 'cursos', peso: 3 },
    { termo: 'aula', peso: 3 },
    { termo: 'aulas', peso: 3 },
    { termo: 'treinamento', peso: 5, cursoSugerido: 'Treinamentos' },
    { termo: 'treinamentos', peso: 5, cursoSugerido: 'Treinamentos' },
    { termo: 'palestra', peso: 5, cursoSugerido: 'Palestras' },
    { termo: 'palestras', peso: 5, cursoSugerido: 'Palestras' },
    { termo: 'workshop', peso: 4, cursoSugerido: 'Treinamentos' },
    { termo: 'capacitacao', peso: 4, cursoSugerido: 'Treinamentos' },
    { termo: 'aluno', peso: 3 },
    { termo: 'matricula', peso: 4 },
    { termo: 'mensalidade', peso: 3 },
    { termo: 'professor', peso: 3 },
    { termo: 'instrutor', peso: 3 },
    { termo: 'apostila', peso: 4 },
  ],
  certificado_digital: [
    { termo: 'certificado digital', peso: 7 },
    { termo: 'certificado', peso: 4 },
    { termo: 'e-cpf', peso: 6 },
    { termo: 'ecpf', peso: 6 },
    { termo: 'e-cnpj', peso: 6 },
    { termo: 'ecnpj', peso: 6 },
    { termo: 'icp-brasil', peso: 6 },
    { termo: 'icp brasil', peso: 6 },
    { termo: 'token', peso: 4 },
    { termo: 'smartcard', peso: 4 },
    { termo: 'leitora de cartao', peso: 4 },
    { termo: 'leitora', peso: 3 },
    { termo: 'assinatura digital', peso: 5 },
    { termo: 'validacao digital', peso: 4 },
    { termo: 'midia criptografica', peso: 5 },
    { termo: 'bird id', peso: 5 },
    { termo: 'safeid', peso: 5 },
    { termo: 'serasa', peso: 4 },
    { termo: 'soluti', peso: 4 },
    { termo: 'certisign', peso: 4 },
  ],
}

export interface ResultadoSugestao {
  setor: Setor
  curso?: CursoEspecifico
  confianca: number // 0 a 100
  origemSugestao: 'aprendizado' | 'heuristica'
  justificativa: string // ex: "Baseado em correções anteriores do usuário" ou "Palavra-chave: 'material de escritório'"
}

/**
 * Motor principal de sugestão:
 * 1. Procura primeiro na base de correções aprendidas (aprendizado prévio tem prioridade máxima)
 * 2. Se não encontrar ou match fraco, consulta regras heurísticas de palavras-chave
 */
export function sugerirClassificacao(
  descricao: string,
  classificacoesAprendidas: ClassificacaoAprendida[] = [],
): ResultadoSugestao | null {
  const textoLimpo = normalizarTexto(descricao)
  if (!textoLimpo || textoLimpo.length < 3) return null

  // 1. PRIORIDADE MÁXIMA: APRENDIZADO DO USUÁRIO
  // Match exato ou substring de alta proximidade
  let melhorAprendizado: {
    item: ClassificacaoAprendida
    score: number
  } | null = null

  for (const aprendida of classificacoesAprendidas) {
    const termo = normalizarTexto(aprendida.termo_chave || aprendida.descricao)
    if (!termo) continue

    // Se o texto digitado é exatamente igual ao termo aprendido
    if (textoLimpo === termo) {
      const score = 100 + (aprendida.vezes_usado || 1) * 5
      if (!melhorAprendizado || score > melhorAprendizado.score) {
        melhorAprendizado = { item: aprendida, score }
      }
      continue
    }

    // Se o texto digitado contém o termo aprendido como frase/palavra completa
    if (textoContemTermo(textoLimpo, termo)) {
      const score = 80 + termo.length + (aprendida.vezes_usado || 1) * 2
      if (!melhorAprendizado || score > melhorAprendizado.score) {
        melhorAprendizado = { item: aprendida, score }
      }
      continue
    }

    // Se o termo aprendido contém o texto digitado (ex.: usuário digitou parte significativa)
    if (textoLimpo.length >= 4 && termo.includes(textoLimpo)) {
      const score = 60 + textoLimpo.length
      if (!melhorAprendizado || score > melhorAprendizado.score) {
        melhorAprendizado = { item: aprendida, score }
      }
    }
  }

  if (melhorAprendizado && melhorAprendizado.score >= 60) {
    const item = melhorAprendizado.item
    return {
      setor: item.setor,
      curso: (item.curso as CursoEspecifico) || undefined,
      confianca: Math.min(melhorAprendizado.score, 99),
      origemSugestao: 'aprendizado',
      justificativa: `Baseado em correções anteriores para "${item.descricao}"`,
    }
  }

  // 2. MOTOR HEURÍSTICO (Dicionário de palavras-chave por setor)
  const pontuacoes: Record<Setor, { score: number; matches: string[]; curso?: CursoEspecifico }> = {
    contabil: { score: 0, matches: [] },
    marketing: { score: 0, matches: [] },
    cursos_treinamentos: { score: 0, matches: [] },
    certificado_digital: { score: 0, matches: [] },
  }

  const setores = Object.keys(REGRAS_HEURISTICAS) as Setor[]

  for (const setor of setores) {
    const regras = REGRAS_HEURISTICAS[setor]
    for (const regra of regras) {
      const termoRegra = normalizarTexto(regra.termo)
      if (!termoRegra) continue

      if (textoContemTermo(textoLimpo, termoRegra)) {
        // Frase com mais palavras ganha peso bônus
        const bonusPalavras = termoRegra.split(' ').length > 1 ? 4 : 0
        pontuacoes[setor].score += regra.peso + bonusPalavras
        pontuacoes[setor].matches.push(regra.termo)
        if (regra.cursoSugerido && !pontuacoes[setor].curso) {
          pontuacoes[setor].curso = regra.cursoSugerido
        }
      }
    }
  }

  // Encontra o setor com maior pontuação
  let melhorSetor: Setor | null = null
  let maxScore = 0

  for (const setor of setores) {
    if (pontuacoes[setor].score > maxScore) {
      maxScore = pontuacoes[setor].score
      melhorSetor = setor
    }
  }

  // Precisa de pelo menos um score mínimo para sugerir
  if (melhorSetor && maxScore >= 2) {
    const matchDestaque = pontuacoes[melhorSetor].matches[0] || ''
    return {
      setor: melhorSetor,
      curso: pontuacoes[melhorSetor].curso,
      confianca: Math.min(50 + maxScore * 7, 95),
      origemSugestao: 'heuristica',
      justificativa: `Identificado por "${matchDestaque}"`,
    }
  }

  return null
}

/**
 * Verifica se um texto contém o termo de forma robusta
 */
function textoContemTermo(texto: string, termo: string): boolean {
  if (texto === termo) return true
  // Se o termo tem múltiplas palavras, faz busca direta de substring com boundaries
  if (termo.includes(' ')) {
    return texto.includes(termo)
  }
  // Termo com uma só palavra: regex com fronteira de palavra para não dar falso positivo
  const regex = new RegExp(`(^|\\s)${escapeRegex(termo)}(\\s|$)`, 'i')
  return regex.test(texto)
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
