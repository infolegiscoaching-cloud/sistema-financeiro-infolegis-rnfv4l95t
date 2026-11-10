import pb from '@/lib/pocketbase/client'
import type { Aluno, AssinaturaDocumento, Turma } from '@/types/financeiro'
import { rotuloCondicao } from '@/types/financeiro'
import { condicaoAtualMatricula, obterDadosContratante } from '@/services/alunos'
import { obterStatusDocumentosAluno } from '@/services/documentosLote'
import { formatarData } from '@/types/financeiro'

// -------------------------------------------------------------
// Tipos do Relatório de Conferência Cadastral e Contratual
// -------------------------------------------------------------
export type TipoInconsistenciaConferencia =
  | 'menor_sem_responsavel'
  | 'contrato_divergente'
  | 'pendente_prazo'

export interface InconsistenciaConferencia {
  tipo: TipoInconsistenciaConferencia
  rotulo: string
  detalhe: string
}

export interface FiltrosConferencia {
  turmaId: string // '' = todas
  situacao: 'todas' | 'matriculado' | 'pendente'
  condicao: 'todas' | 'menor_dependente' | 'maior_independente'
  dataInicio?: string // ISO (yyyy-mm-dd) — período da matrícula (created)
  dataFim?: string
  prazoPendenteDias: number
}

export interface LinhaConferencia {
  aluno: Aluno
  turmaNome: string
  condicao: 'menor_dependente' | 'maior_independente'
  nomeContratante: string
  cpfContratante: string
  documentosGerados: string[]
  documentosPendentes: string[]
  dataUltimoDocumento?: string
  inconsistencias: InconsistenciaConferencia[]
  diasPendente: number
}

export interface RegistroRelatorioConferencia {
  id: string
  turma_id?: string
  turma_nome?: string
  filtro_situacao?: string
  filtro_condicao?: string
  total_matriculas?: number
  total_inconsistencias?: number
  total_sem_documentos?: number
  inconsistencias?: Array<InconsistenciaConferencia & { aluno_nome?: string; turma_nome?: string }>
  usuario?: string
  usuario_email?: string
  observacao?: string
  created?: string
}

export const ROTULOS_DOCUMENTO: Record<string, string> = {
  ficha_cadastral: 'Ficha Cadastral',
  contrato: 'Contrato',
  termo_boletos: 'Termo de Boletos',
}

const PRAZO_PADRAO_DIAS = 30

function nomeDocumento(tipo: string): string {
  return ROTULOS_DOCUMENTO[tipo] || tipo
}

function diferencaDias(dataIso?: string): number {
  if (!dataIso) return 0
  const ref = new Date(dataIso)
  if (Number.isNaN(ref.getTime())) return 0
  const hoje = new Date()
  return Math.max(0, Math.floor((hoje.getTime() - ref.getTime()) / (1000 * 60 * 60 * 24)))
}

function normalizarNome(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

function nomeDivergente(a: string, b: string): boolean {
  const na = normalizarNome(a)
  const nb = normalizarNome(b)
  return Boolean(na && nb && na !== nb)
}

/** Monta uma linha de conferência. `assinaturasDaMatricula` alimenta a checagem de divergência. */
export function montarLinhaConferencia(
  aluno: Aluno,
  turma?: Turma,
  prazoPendenteDias = PRAZO_PADRAO_DIAS,
  assinaturasDaMatricula: AssinaturaDocumento[] = [],
): LinhaConferencia {
  const condicao = condicaoAtualMatricula(aluno)
  const contratante = obterDadosContratante(aluno)
  const statusDoc = obterStatusDocumentosAluno(aluno)

  const inconsistencias: InconsistenciaConferencia[] = []

  // 1. Menor/dependente sem responsável preenchido
  if (aluno.menor_ou_dependente && !(aluno.nome_responsavel || '').trim()) {
    inconsistencias.push({
      tipo: 'menor_sem_responsavel',
      rotulo: 'Menor/dependente sem responsável',
      detalhe:
        'A matrícula está marcada como menor/dependente, mas não há responsável financeiro (contratante) preenchido.',
    })
  }

  // 2. Documento de assinatura emitido com contratante divergente do contratante atual
  const comContratante = assinaturasDaMatricula.filter((a) => (a.contratante_nome || '').trim())
  for (const assinatura of comContratante) {
    if (nomeDivergente(assinatura.contratante_nome, contratante.nome)) {
      const tipo = ROTULOS_DOCUMENTO[assinatura.tipo_documento] || assinatura.tipo_documento
      inconsistencias.push({
        tipo: 'contrato_divergente',
        rotulo: 'Documento com contratante divergente',
        detalhe: `Documento de ${tipo || 'assinatura'} emitido para "${assinatura.contratante_nome.trim()}", mas o contratante atual é "${contratante.nome}".`,
      })
      break // uma ocorrência é suficiente por linha
    }
  }

  // 3. Documento pendente além do prazo configurável
  const diasPendente = statusDoc.temPendente ? diferencaDias(statusDoc.dataUltimaGeracao) : 0
  if (statusDoc.temPendente && diasPendente > prazoPendenteDias) {
    const nomes = statusDoc.pendentes.map(nomeDocumento).join(', ')
    inconsistencias.push({
      tipo: 'pendente_prazo',
      rotulo: 'Documento pendente além do prazo',
      detalhe: `Documento(s) ${nomes} em aberto há ${diasPendente} dias (limite de ${prazoPendenteDias} dias).`,
    })
  }

  return {
    aluno,
    turmaNome: aluno.expand?.turma?.nome || turma?.nome || '',
    condicao,
    nomeContratante: contratante.nome || '—',
    cpfContratante: contratante.cpf || '',
    documentosGerados: statusDoc.gerados,
    documentosPendentes: statusDoc.pendentes,
    dataUltimoDocumento: statusDoc.dataUltimaGeracao,
    inconsistencias,
    diasPendente,
  }
}

/** Rótulo curto da condição da matrícula para exibição na linha. */
export function rotuloCondicaoCurto(condicao: string): string {
  if (condicao === 'menor_dependente') return 'Menor/Dependente'
  return 'Maior/Independente'
}

// -------------------------------------------------------------
// Carga de dados (matrículas + assinaturas) e montagem do relatório
// -------------------------------------------------------------
function construirFiltroAlunos(f: FiltrosConferencia): string {
  const partes: string[] = []
  if (f.turmaId) partes.push(`turma = "${f.turmaId}"`)
  if (f.situacao !== 'todas') partes.push(`status = "${f.situacao}"`)
  if (f.dataInicio) partes.push(`created >= "${f.dataInicio} 00:00:00"`)
  if (f.dataFim) partes.push(`created <= "${f.dataFim} 23:59:59"`)
  return partes.join(' && ')
}

export const relatorioConferenciaService = {
  /** Carrega as matrículas do período/filtros e monta as linhas com inconsistências. */
  async gerar(filtros: FiltrosConferencia): Promise<LinhaConferencia[]> {
    const filtro = construirFiltroAlunos(filtros)
    const alunos = await pb.collection('alunos').getFullList<Aluno>({
      filter: filtro || undefined,
      sort: 'nome',
      expand: 'turma',
      batch: 500,
    })

    // Filtragem de condição no cliente (depende de lógica: menor_ou_dependente + responsável)
    const alunosFiltrados = alunos.filter((a) => {
      if (filtros.condicao === 'todas') return true
      return condicaoAtualMatricula(a) === filtros.condicao
    })

    // Assinaturas por matrícula (uma consulta única) para checar divergência de contratante
    const mapaAssinaturas = new Map<string, AssinaturaDocumento[]>()
    if (alunosFiltrados.length > 0) {
      try {
        const ids = alunosFiltrados.map((a) => a.id)
        const assinaturas = await pb
          .collection('assinaturas_documentos')
          .getFullList<AssinaturaDocumento>({ sort: '-created', batch: 500 })
        for (const ass of assinaturas) {
          if (ass.matricula_id && ids.includes(ass.matricula_id)) {
            const lista = mapaAssinaturas.get(ass.matricula_id) || []
            lista.push(ass)
            mapaAssinaturas.set(ass.matricula_id, lista)
          }
        }
      } catch {
        // Sem assinaturas não há como detectar divergência — segue com vazio
      }
    }

    return alunosFiltrados.map((aluno) =>
      montarLinhaConferencia(
        aluno,
        aluno.expand?.turma,
        filtros.prazoPendenteDias,
        mapaAssinaturas.get(aluno.id) || [],
      ),
    )
  },

  /** Registra uma execução do relatório com filtros e totais (auditoria). */
  async registrarExecucao(params: {
    filtros: FiltrosConferencia
    linhas: LinhaConferencia[]
    usuarioNome?: string
    usuarioEmail?: string
  }): Promise<void> {
    const inconsistencias = params.linhas.flatMap((l) =>
      l.inconsistencias.map((i) => ({
        ...i,
        aluno_nome: l.aluno.nome,
        turma_nome: l.turmaNome,
      })),
    )
    const totalSemDocumentos = params.linhas.filter((l) => l.documentosGerados.length === 0).length

    await pb.collection('relatorios_conferencia').create({
      turma_id: params.filtros.turmaId || '',
      turma_nome:
        params.linhas.find((l) => l.turmaNome)?.turmaNome ||
        (params.filtros.turmaId ? '' : 'Todas as turmas'),
      filtro_situacao: params.filtros.situacao,
      filtro_condicao: params.filtros.condicao,
      total_matriculas: params.linhas.length,
      total_inconsistencias: inconsistencias.length,
      total_sem_documentos: totalSemDocumentos,
      inconsistencias,
      usuario: params.usuarioNome || '',
      usuario_email: params.usuarioEmail || '',
      observacao: '',
    })
  },

  /** Lista o histórico de execuções do relatório. */
  async listarExecucoes(limit = 50): Promise<RegistroRelatorioConferencia[]> {
    return await pb.collection('relatorios_conferencia').getFullList<RegistroRelatorioConferencia>({
      sort: '-created',
      batch: limit,
    })
  },
}

// -------------------------------------------------------------
// Exportação tabular (CSV) reutilizando dados já calculados
// -------------------------------------------------------------
export function montarLinhasCsvConferencia(linhas: LinhaConferencia[]): string[][] {
  const cabecalho = [
    'Aluno',
    'Contratante',
    'CPF Contratante',
    'Turma',
    'Condição',
    'Documentos Gerados',
    'Documentos Pendentes',
    'Último Documento',
    'Inconsistências',
    'Dias Pendente',
  ]

  const corpo = linhas.map((l) => [
    l.aluno.nome || '',
    l.nomeContratante,
    l.cpfContratante,
    l.turmaNome,
    rotuloCondicao(l.condicao),
    l.documentosGerados.map(nomeDocumento).join('; '),
    l.documentosPendentes.map(nomeDocumento).join('; '),
    l.dataUltimoDocumento ? formatarData(l.dataUltimoDocumento) : '—',
    l.inconsistencias.map((i) => `${i.rotulo}: ${i.detalhe}`).join(' | '),
    l.diasPendente > 0 ? String(l.diasPendente) : '',
  ])

  return [cabecalho, ...corpo]
}

function escaparCsv(valor: string): string {
  if (/[";\n]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`
  }
  return valor
}

export function exportarCsvConferencia(linhas: LinhaConferencia[], nomeArquivo: string): void {
  const linhasCsv = montarLinhasCsvConferencia(linhas)
  const conteudo = linhasCsv.map((l) => l.map(escaparCsv).join(';')).join('\n')
  const blob = new Blob(['\uFEFF' + conteudo], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = nomeArquivo
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
