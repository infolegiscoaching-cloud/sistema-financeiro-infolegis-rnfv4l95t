import pb from '@/lib/pocketbase/client'
import type { CursoTreinamentoCatalogo, TipoItemCatalogo } from '@/types/financeiro'
import { auditService } from '@/services/audit'

export interface CursoTreinamentoInput {
  nome: string
  tipo: TipoItemCatalogo
  valor_padrao?: number
  ativo?: boolean
  descricao?: string
}

export const cursosTreinamentosService = {
  async listar(options?: {
    filter?: string
    sort?: string
    apenasAtivos?: boolean
  }): Promise<CursoTreinamentoCatalogo[]> {
    const filtros: string[] = []
    if (options?.apenasAtivos) {
      filtros.push('ativo != false')
    }
    if (options?.filter) {
      filtros.push(options.filter)
    }

    const filterString = filtros.length > 0 ? filtros.join(' && ') : undefined

    return await pb.collection('cursos_treinamentos').getFullList<CursoTreinamentoCatalogo>({
      sort: options?.sort || 'nome',
      filter: filterString,
    })
  },

  async obterPorId(id: string): Promise<CursoTreinamentoCatalogo> {
    return await pb.collection('cursos_treinamentos').getOne<CursoTreinamentoCatalogo>(id)
  },

  async criar(data: CursoTreinamentoInput): Promise<CursoTreinamentoCatalogo> {
    const record = await pb.collection('cursos_treinamentos').create<CursoTreinamentoCatalogo>({
      nome: data.nome.trim(),
      tipo: data.tipo,
      valor_padrao: typeof data.valor_padrao === 'number' ? data.valor_padrao : 0,
      ativo: data.ativo ?? true,
      descricao: data.descricao?.trim() || '',
    })

    auditService.registrar({
      acao: 'Cadastro de Curso/Treinamento',
      area: 'Turmas (Cursos)',
      detalhe: `${data.tipo} "${data.nome}" adicionado ao catálogo.`,
    })

    return record
  },

  async atualizar(
    id: string,
    data: Partial<CursoTreinamentoInput>,
  ): Promise<CursoTreinamentoCatalogo> {
    const payload: Record<string, unknown> = {}
    if (data.nome !== undefined) payload.nome = data.nome.trim()
    if (data.tipo !== undefined) payload.tipo = data.tipo
    if (data.valor_padrao !== undefined) payload.valor_padrao = data.valor_padrao
    if (data.ativo !== undefined) payload.ativo = data.ativo
    if (data.descricao !== undefined) payload.descricao = data.descricao.trim()

    const record = await pb
      .collection('cursos_treinamentos')
      .update<CursoTreinamentoCatalogo>(id, payload)

    auditService.registrar({
      acao: 'Edição de Curso/Treinamento',
      area: 'Turmas (Cursos)',
      detalhe: `Curso/treinamento "${record.nome}" atualizado no catálogo.`,
    })

    return record
  },

  // Desativar ou ativar o curso (desativar NÃO exclui)
  async alternarStatus(id: string, ativoAtual: boolean): Promise<CursoTreinamentoCatalogo> {
    const novoStatus = !ativoAtual
    const record = await pb.collection('cursos_treinamentos').update<CursoTreinamentoCatalogo>(id, {
      ativo: novoStatus,
    })

    auditService.registrar({
      acao: novoStatus ? 'Ativação de Curso/Treinamento' : 'Desativação de Curso/Treinamento',
      area: 'Turmas (Cursos)',
      detalhe: `Curso/treinamento "${record.nome}" foi ${novoStatus ? 'ativado' : 'desativado'}.`,
    })

    return record
  },
}
