import pb from '@/lib/pocketbase/client'
import type { PLRPeriodo, PLRDistribuicao, StatusPLRDistribuicao } from '@/types/financeiro'

export interface PLRPeriodoInput {
  nome?: string
  data_inicio: string
  data_fim: string
  lucro_distribuivel?: number | null
}

export interface PLRDistribuicaoInput {
  periodo: string
  colaborador: string
  percentual?: number | null
  valor: number
  observacao?: string
  status?: StatusPLRDistribuicao
}

export const plrPeriodosService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<PLRPeriodo[]> {
    return await pb.collection('plr_periodos').getFullList<PLRPeriodo>({
      sort: options?.sort || '-data_inicio',
      filter: options?.filter,
    })
  },

  /**
   * Lista períodos que intersectam ou coincidem com o mês de competência (formato 'YYYY-MM')
   * ou retorna todos se nenhum mês for informado.
   */
  async listarPorMes(mesAno?: string): Promise<PLRPeriodo[]> {
    if (!mesAno || !/^\d{4}-\d{2}$/.test(mesAno)) {
      return await this.listar()
    }
    const [anoStr, mesStr] = mesAno.split('-')
    const ano = parseInt(anoStr, 10)
    const mes = parseInt(mesStr, 10)
    const ultimoDia = new Date(ano, mes, 0).getDate()
    const inicioMes = `${mesAno}-01 00:00:00`
    const fimMes = `${mesAno}-${String(ultimoDia).padStart(2, '0')} 23:59:59`

    // Períodos que têm sobreposição com o mês:
    // data_inicio <= fimMes && data_fim >= inicioMes
    const filter = `data_inicio <= '${fimMes}' && data_fim >= '${inicioMes}'`
    return await pb.collection('plr_periodos').getFullList<PLRPeriodo>({
      sort: '-data_inicio',
      filter,
    })
  },

  async obterPorId(id: string): Promise<PLRPeriodo> {
    return await pb.collection('plr_periodos').getOne<PLRPeriodo>(id)
  },

  async criar(data: PLRPeriodoInput): Promise<PLRPeriodo> {
    return await pb.collection('plr_periodos').create<PLRPeriodo>(data)
  },

  async atualizar(id: string, data: Partial<PLRPeriodoInput>): Promise<PLRPeriodo> {
    return await pb.collection('plr_periodos').update<PLRPeriodo>(id, data)
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('plr_periodos').delete(id)
  },
}

export const plrDistribuicoesService = {
  async listar(periodoId?: string): Promise<PLRDistribuicao[]> {
    const options: { sort: string; expand: string; filter?: string } = {
      sort: '-created',
      expand: 'colaborador,periodo',
    }
    if (periodoId) {
      options.filter = `periodo = '${periodoId}'`
    }
    return await pb.collection('plr_distribuicoes').getFullList<PLRDistribuicao>(options)
  },

  async obterPorId(id: string): Promise<PLRDistribuicao> {
    return await pb.collection('plr_distribuicoes').getOne<PLRDistribuicao>(id, {
      expand: 'colaborador,periodo',
    })
  },

  async criar(data: PLRDistribuicaoInput): Promise<PLRDistribuicao> {
    return await pb.collection('plr_distribuicoes').create<PLRDistribuicao>(data, {
      expand: 'colaborador,periodo',
    })
  },

  async atualizar(id: string, data: Partial<PLRDistribuicaoInput>): Promise<PLRDistribuicao> {
    return await pb.collection('plr_distribuicoes').update<PLRDistribuicao>(id, data, {
      expand: 'colaborador,periodo',
    })
  },

  async alternarStatus(id: string, statusAtual: StatusPLRDistribuicao): Promise<PLRDistribuicao> {
    const novoStatus: StatusPLRDistribuicao = statusAtual === 'Pago' ? 'Pendente' : 'Pago'
    return await pb
      .collection('plr_distribuicoes')
      .update<PLRDistribuicao>(id, { status: novoStatus }, { expand: 'colaborador,periodo' })
  },

  async excluir(id: string): Promise<boolean> {
    return await pb.collection('plr_distribuicoes').delete(id)
  },
}
