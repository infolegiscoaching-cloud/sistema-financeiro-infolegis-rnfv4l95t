import type { Setor } from '@/types/financeiro'

/**
 * Deriva de forma inteligente o setor apropriado para contas a pagar e contas a receber
 * quando o setor estiver ausente, vazio ou não selecionado.
 *
 * Prioridades:
 * 1. Setor já preenchido e não vazio (mantém)
 * 2. Se houver curso preenchido -> 'cursos_treinamentos'
 * 3. Análise da origem e descrição por palavras-chave heurísticas
 * 4. Fallback padrão seguro: 'contabil'
 */
export function derivarSetorContas(params: {
  setor?: string | null
  origem?: string | null
  curso?: string | null
  descricao?: string | null
}): Setor {
  const setorAtual = (params.setor || '').trim()
  if (setorAtual) {
    return setorAtual as Setor
  }

  const curso = (params.curso || '').trim().toLowerCase()
  if (curso) {
    return 'cursos_treinamentos'
  }

  const origem = (params.origem || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  const descricao = (params.descricao || '')
    .toLowerCase()
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')

  // 1. Cursos e Treinamentos
  const termosCursos = [
    'curso',
    'treina',
    'palestra',
    'ingles',
    'english',
    'informa',
    'negocio',
    'administra',
    'material',
    'aluno',
    'matricula',
  ]
  if (
    termosCursos.some((t) => origem.includes(t)) ||
    termosCursos.some((t) => descricao.includes(t))
  ) {
    return 'cursos_treinamentos'
  }

  // 2. Marketing
  const termosMkt = ['market', 'mkt', 'propagan', 'publicid', 'anuncio', 'campanha']
  if (termosMkt.some((t) => origem.includes(t)) || termosMkt.some((t) => descricao.includes(t))) {
    return 'marketing'
  }

  // 3. Certificado Digital
  const termosCD = ['certif', 'token', 'ecpf', 'ecnpj', 'a1', 'a3', 'serasa', 'soluti']
  if (termosCD.some((t) => origem.includes(t)) || termosCD.some((t) => descricao.includes(t))) {
    return 'certificado_digital'
  }

  // 4. Contábil
  const termosContabil = [
    'honor',
    'contab',
    'fiscal',
    'societ',
    'abertura',
    'alteracao',
    'regularizacao',
    'simples',
    'fgts',
    'darf',
    'inss',
    'gps',
    'coaching',
    'consultoria',
    'receitas operacionais',
  ]
  if (
    termosContabil.some((t) => origem.includes(t)) ||
    termosContabil.some((t) => descricao.includes(t))
  ) {
    return 'contabil'
  }

  // Padrão do sistema
  return 'contabil'
}
