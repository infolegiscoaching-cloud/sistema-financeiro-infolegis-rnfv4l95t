import pb from '@/lib/pocketbase/client'
import {
  formatarMoeda,
  mapearTipoPagamentoReceber,
  type ContaPagar,
  type ContaReceber,
  type ContaReceberInput,
  type ItemHistoricoRecebimento,
  type StatusRecebimento,
} from '@/types/financeiro'
import { auditService } from '@/services/audit'
import { derivarSetorContas } from '@/utils/derivacaoSetor'

export const contasPagarService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<ContaPagar[]> {
    const records = await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: options?.sort || 'data_vencimento',
      filter: options?.filter,
      expand: 'fornecedor,conta',
    })
    return records
  },

  /**
   * Obtém as contas a pagar com status='pago' cuja data_pagamento esteja dentro do mês informado.
   * Usado na Prestação de Contas (Relatório de Detalhamento das Despesas Deduzidas / Conferência).
   */
  async listarPagasPorDataPagamento(mes: string): Promise<ContaPagar[]> {
    if (!mes || !/^\d{4}-\d{2}$/.test(mes)) {
      return []
    }
    const [anoStr, mesStr] = mes.split('-')
    const ano = parseInt(anoStr, 10)
    const mesNum = parseInt(mesStr, 10)
    const ultimoDia = new Date(ano, mesNum, 0).getDate()
    const dataInicio = `${mes}-01`
    const dataFim = `${mes}-${String(ultimoDia).padStart(2, '0')} 23:59:59`

    const filter = `status = 'pago' && data_pagamento >= '${dataInicio}' && data_pagamento <= '${dataFim}'`

    return await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: '-data_pagamento',
      filter,
      expand: 'fornecedor',
      requestKey: null,
    })
  },

  /**
   * Obtém os registros do mês indicado (ou lista completa se mesAno for omitido)
   * de forma otimizada para o Dashboard e Conciliação.
   */
  async listarPorMes(
    mesAno?: string,
    options?: { filter?: string; sort?: string },
  ): Promise<ContaPagar[]> {
    const filterParts: string[] = []

    if (mesAno && /^\d{4}-\d{2}$/.test(mesAno)) {
      const [anoStr, mesStr] = mesAno.split('-')
      const ano = parseInt(anoStr, 10)
      const mes = parseInt(mesStr, 10)
      const ultimoDia = new Date(ano, mes, 0).getDate()
      const dataInicio = `${mesAno}-01`
      const dataFim = `${mesAno}-${String(ultimoDia).padStart(2, '0')} 23:59:59`
      filterParts.push(`data_vencimento >= '${dataInicio}' && data_vencimento <= '${dataFim}'`)
    }

    if (options?.filter) {
      filterParts.push(`(${options.filter})`)
    }

    const filter = filterParts.length > 0 ? filterParts.join(' && ') : undefined

    return await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: options?.sort || 'data_vencimento',
      filter,
      expand: 'fornecedor,conta',
    })
  },

  /**
   * Obtém os registros de contas a pagar dentro de um intervalo de datas (início e fim)
   * de forma otimizada para a apuração de lucros da PLR.
   */
  async listarPorIntervalo(
    dataInicioStr?: string,
    dataFimStr?: string,
    options?: { filter?: string; sort?: string },
  ): Promise<ContaPagar[]> {
    const filterParts: string[] = []

    if (dataInicioStr && dataFimStr) {
      const ini = dataInicioStr.slice(0, 10)
      const fim = dataFimStr.slice(0, 10)
      filterParts.push(
        `data_vencimento >= '${ini} 00:00:00' && data_vencimento <= '${fim} 23:59:59'`,
      )
    }

    if (options?.filter) {
      filterParts.push(`(${options.filter})`)
    }

    const filter = filterParts.length > 0 ? filterParts.join(' && ') : undefined

    return await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: options?.sort || 'data_vencimento',
      filter,
      expand: 'fornecedor,conta',
    })
  },

  async criar(data: {
    descricao: string
    setor: string
    origem?: string
    curso?: string | null
    valor: number
    data_vencimento: string
    status?: string
    tipo_pessoa?: 'pj' | 'pf'
    fornecedor?: string
    tipo_saida?: string
    data_pagamento?: string
    valor_pago?: number | null
    numero_documento?: string | null
    conta?: string
    conciliado?: boolean
    data_conciliacao?: string
    centro_custo?: string
    forma_pagamento?: string
    observacao?: string
    parcelamento_id?: string
    parcela_numero?: number
    parcela_total?: number
    valor_total_parcelamento?: number
    recorrencia_periodicidade?: string | null
  }): Promise<ContaPagar> {
    const payload = { ...data }
    if (!payload.setor || !payload.setor.trim()) {
      payload.setor = derivarSetorContas({
        setor: payload.setor,
        origem: payload.origem,
        curso: payload.curso,
        descricao: payload.descricao,
      })
    }
    const record = await pb.collection('contas_pagar').create<ContaPagar>(payload, {
      expand: 'fornecedor,conta',
    })
    auditService.registrar({
      acao: 'Cadastro de Conta a Pagar',
      area: 'Contas a Pagar',
      detalhe: `Conta "${record.descricao}" valor R$ ${Number(record.valor || 0).toFixed(2)} cadastrada com sucesso.`,
    })
    return record
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      origem: string | null
      curso: string | null
      valor: number
      data_vencimento: string
      status: string
      tipo_pessoa: 'pj' | 'pf'
      fornecedor: string | null
      tipo_saida: string | null
      data_pagamento: string | null
      valor_pago: number | null
      numero_documento: string | null
      conta: string | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      observacao: string | null
      parcela_numero?: number
      parcela_total?: number
      valor_total_parcelamento?: number
      recorrencia_periodicidade?: string | null
    }>,
  ): Promise<ContaPagar> {
    // Blindagem de segurança: ao liquidar como boleto, numero_documento NUNCA deve ser o nome de conta bancária.
    // Se valor_pago for informado como 0 na liquidação, aplicar fallback para não gravar zero.
    const payload = { ...data }
    const isBaixa = payload.status === 'pago'
    if (
      isBaixa &&
      payload.valor_pago !== undefined &&
      payload.valor_pago !== null &&
      Number(payload.valor_pago) <= 0
    ) {
      if (payload.valor && Number(payload.valor) > 0) {
        payload.valor_pago = Number(payload.valor)
      }
    }

    // Blindagem anti-400: se setor estiver ausente ou vazio no payload, ou se o registro atual tiver setor vazio,
    // preencher setor garantindo que a validação de campo obrigatório do PocketBase passe
    if (payload.setor !== undefined && (!payload.setor || !payload.setor.trim())) {
      payload.setor = derivarSetorContas({
        setor: payload.setor,
        origem: payload.origem,
        curso: payload.curso,
        descricao: payload.descricao,
      })
    } else if (payload.setor === undefined) {
      // Quando setor não foi incluído no payload (ex.: baixa simples, edição em lote de outros campos),
      // busca o registro existente se necessário para garantir setor preenchido
      try {
        const atual = await pb.collection('contas_pagar').getOne<ContaPagar>(id)
        if (!atual.setor || !atual.setor.trim()) {
          payload.setor = derivarSetorContas({
            setor: atual.setor,
            origem: payload.origem ?? atual.origem,
            curso: payload.curso ?? (atual.curso as string),
            descricao: payload.descricao ?? atual.descricao,
          })
        }
      } catch (_) {
        // Se falhar ao buscar o registro atual, define setor seguro no payload
        payload.setor = derivarSetorContas({
          origem: payload.origem,
          curso: payload.curso,
          descricao: payload.descricao,
        })
      }
    }

    const updated = await pb.collection('contas_pagar').update<ContaPagar>(id, payload, {
      expand: 'fornecedor,conta',
    })
    auditService.registrar({
      acao: isBaixa ? 'Baixa de Conta a Pagar' : 'Edição de Conta a Pagar',
      area: 'Contas a Pagar',
      detalhe: isBaixa
        ? `Conta a Pagar "${updated.descricao}" (ID: ${id}) quitada no valor de R$ ${Number(updated.valor_pago || updated.valor || 0).toFixed(2)}.`
        : `Conta a Pagar "${updated.descricao}" (ID: ${id}) atualizada. Status: ${updated.status}.`,
    })
    return updated
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaPagar> {
    const now = new Date().toISOString()
    return await this.atualizar(id, {
      conciliado,
      data_conciliacao: conciliado ? now : null,
    })
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('contas_pagar').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Conta a Pagar',
      area: 'Contas a Pagar',
      detalhe: `Registro de Conta a Pagar ID ${id} excluído do sistema.`,
    })
    return result
  },

  /**
   * Cria vários lançamentos de contas a pagar de uma vez (parcelas de um
   * parcelamento ou ocorrências de uma recorrência). Grava cada registro
   * independentemente e registra uma única entrada de auditoria.
   */
  async criarEmLote(
    registros: Array<Parameters<typeof contasPagarService.criar>[0]>,
  ): Promise<ContaPagar[]> {
    const criadas: ContaPagar[] = []
    let primeira: ContaPagar | null = null
    let total = 0
    for (const dados of registros) {
      const record = await contasPagarService.criar(dados)
      if (!primeira) primeira = record
      total += Number(record.valor || 0)
      criadas.push(record)
    }
    if (primeira) {
      auditService.registrar({
        acao: 'Cadastro de Conta a Pagar (em grupo)',
        area: 'Contas a Pagar',
        detalhe: `${criadas.length} lançamentos de "${primeira.descricao}" cadastrados, total R$ ${total.toFixed(2)}.`,
      })
    }
    return criadas
  },

  /** Busca todos os lançamentos irmãos de um mesmo grupo (parcelamento/recorrência). */
  async listarPorGrupo(grupoId: string): Promise<ContaPagar[]> {
    if (!grupoId) return []
    return await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: 'parcela_numero,data_vencimento',
      filter: `parcelamento_id = "${grupoId.replace(/"/g, '\\"')}"`,
      expand: 'fornecedor,conta',
      requestKey: null,
    })
  },

  /** Exclui todos os lançamentos de um grupo (parcelamento/recorrência). */
  async excluirGrupo(grupoId: string): Promise<number> {
    const irmas = await contasPagarService.listarPorGrupo(grupoId)
    let excluidas = 0
    for (const conta of irmas) {
      const ok = await contasPagarService.excluir(conta.id)
      if (ok) excluidas++
    }
    if (excluidas > 0) {
      auditService.registrar({
        acao: 'Exclusão de Grupo de Contas a Pagar',
        area: 'Contas a Pagar',
        detalhe: `${excluidas} lançamentos do grupo ${grupoId} excluídos do sistema.`,
      })
    }
    return excluidas
  },
}

export interface ListarContasReceberOptions {
  filter?: string
  sort?: string
  page?: number
  perPage?: number
  mesAno?: string // Formato 'YYYY-MM'
  fields?: string
}

export interface ListarContasReceberResultado {
  items: ContaReceber[]
  page: number
  perPage: number
  totalItems: number
  totalPages: number
}

export const contasReceberService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<ContaReceber[]> {
    const records = await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: options?.sort || 'data_vencimento',
      filter: options?.filter,
      expand: 'cliente,conta',
    })
    return records
  },

  /**
   * Obtém todas as contas a receber com status pendente (sem filtro de data/mês),
   * excluindo automaticamente os registros de origem_vale.
   * Utilizado especialmente pela conciliação de extratos bancários (ex.: Sicredi).
   */
  async listarPendentesParaConciliacao(): Promise<ContaReceber[]> {
    const filter = "status = 'pendente' && (origem_vale = '' || origem_vale = null)"
    const records = await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: 'data_vencimento',
      filter,
      expand: 'cliente,conta',
    })
    return records
  },

  /**
   * Obtém as contas a receber já com status 'recebido' (excluindo origem_vale),
   * com ordenação pelas mais recentes, para checar na conciliação do extrato
   * se algum lançamento já foi baixado em importação anterior.
   */
  async listarRecebidasParaConciliacao(limite = 500): Promise<ContaReceber[]> {
    const filter = "status = 'recebido' && (origem_vale = '' || origem_vale = null)"
    const records = await pb.collection('contas_receber').getList<ContaReceber>(1, limite, {
      sort: '-data_recebimento,-updated',
      filter,
      expand: 'cliente,conta',
    })
    return records.items
  },

  /**
   * Reabre uma conta a receber que foi baixada erroneamente, voltando o status
   * para 'pendente' e limpando data_recebimento, valor_recebido, descontos/juros e conciliação.
   */
  async reabrirComoPendente(id: string): Promise<ContaReceber> {
    const atual = await pb.collection('contas_receber').getOne<ContaReceber>(id)
    const setorSeguro = derivarSetorContas({
      setor: atual.setor,
      origem: atual.origem,
      curso: atual.curso as string,
      descricao: atual.descricao,
    })
    const atualizada = await pb.collection('contas_receber').update<ContaReceber>(
      id,
      {
        status: 'pendente',
        data_recebimento: null,
        valor_recebido: 0,
        total_recebido: 0,
        saldo_restante: Number(atual.valor || 0),
        historico_recebimentos: [],
        tipo_ajuste: 'nenhum',
        valor_ajuste: 0,
        tipo_valor_ajuste: null,
        ajuste_original_input: 0,
        forma_quitacao: null,
        conciliado: false,
        data_conciliacao: null,
        setor: setorSeguro,
      },
      {
        expand: 'cliente,conta',
      },
    )
    auditService.registrar({
      acao: 'Reabertura de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: `Título "${atualizada.descricao}" (ID: ${id}) reaberto como pendente. Campos de recebimento e conciliação resetados.`,
    })
    return atualizada
  },

  /**
   * Lista contas a receber com paginação e filtro por mês opcional.
   * Quando mesAno é fornecido (ex: '2026-09'), filtra os registros cuja data_vencimento
   * esteja no intervalo desse mês, carregando os dados sob demanda de forma instantânea.
   */
  async listarPaginado(options: ListarContasReceberOptions): Promise<ListarContasReceberResultado> {
    const page = options.page || 1
    const perPage = options.perPage || 50
    const sort = options.sort || 'data_vencimento'

    const filterParts: string[] = []

    if (options.mesAno && /^\d{4}-\d{2}$/.test(options.mesAno)) {
      const [anoStr, mesStr] = options.mesAno.split('-')
      const ano = parseInt(anoStr, 10)
      const mes = parseInt(mesStr, 10)
      const ultimoDia = new Date(ano, mes, 0).getDate()
      const dataInicio = `${options.mesAno}-01`
      const dataFim = `${options.mesAno}-${String(ultimoDia).padStart(2, '0')} 23:59:59`
      filterParts.push(`data_vencimento >= '${dataInicio}' && data_vencimento <= '${dataFim}'`)
    }

    if (options.filter) {
      filterParts.push(`(${options.filter})`)
    }

    const filter = filterParts.length > 0 ? filterParts.join(' && ') : undefined

    const result = await pb.collection('contas_receber').getList<ContaReceber>(page, perPage, {
      sort,
      filter,
      expand: 'cliente,conta',
    })

    return {
      items: result.items,
      page: result.page,
      perPage: result.perPage,
      totalItems: result.totalItems,
      totalPages: result.totalPages,
    }
  },

  /**
   * Obtém os registros do mês indicado (ou lista completa se mesAno for omitido)
   * de forma otimizada para a tela de Contas a Receber.
   */
  async listarPorMes(
    mesAno?: string,
    options?: { filter?: string; sort?: string },
  ): Promise<ContaReceber[]> {
    const filterParts: string[] = []

    if (mesAno && /^\d{4}-\d{2}$/.test(mesAno)) {
      const [anoStr, mesStr] = mesAno.split('-')
      const ano = parseInt(anoStr, 10)
      const mes = parseInt(mesStr, 10)
      const ultimoDia = new Date(ano, mes, 0).getDate()
      const dataInicio = `${mesAno}-01`
      const dataFim = `${mesAno}-${String(ultimoDia).padStart(2, '0')} 23:59:59`
      filterParts.push(`data_vencimento >= '${dataInicio}' && data_vencimento <= '${dataFim}'`)
    }

    if (options?.filter) {
      filterParts.push(`(${options.filter})`)
    }

    const filter = filterParts.length > 0 ? filterParts.join(' && ') : undefined

    return await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: options?.sort || 'data_vencimento',
      filter,
      expand: 'cliente,conta',
    })
  },

  /**
   * Obtém os registros de contas a receber dentro de um intervalo de datas (início e fim)
   * de forma otimizada para a apuração de lucros da PLR.
   */
  async listarPorIntervalo(
    dataInicioStr?: string,
    dataFimStr?: string,
    options?: { filter?: string; sort?: string },
  ): Promise<ContaReceber[]> {
    const filterParts: string[] = []

    if (dataInicioStr && dataFimStr) {
      const ini = dataInicioStr.slice(0, 10)
      const fim = dataFimStr.slice(0, 10)
      filterParts.push(
        `data_vencimento >= '${ini} 00:00:00' && data_vencimento <= '${fim} 23:59:59'`,
      )
    }

    if (options?.filter) {
      filterParts.push(`(${options.filter})`)
    }

    const filter = filterParts.length > 0 ? filterParts.join(' && ') : undefined

    return await pb.collection('contas_receber').getFullList<ContaReceber>({
      sort: options?.sort || 'data_vencimento',
      filter,
      expand: 'cliente,conta',
    })
  },

  async criar(data: {
    descricao: string
    setor: string
    origem: string
    valor: number
    data_vencimento: string
    tipo_pessoa?: 'pj' | 'pf'
    cliente?: string
    curso?: string
    tipo_pagamento?: string
    conta?: string
    status?: string
    data_recebimento?: string
    valor_recebido?: number | null
    saldo_restante?: number | null
    total_recebido?: number | null
    historico_recebimentos?: any
    parcelamento_id?: string | null
    parcela_numero?: number | null
    parcela_total?: number | null
    valor_total_parcelamento?: number | null
    numero_documento?: string | null
    tipo_ajuste?: 'nenhum' | 'desconto' | 'juros' | null
    valor_ajuste?: number | null
    tipo_valor_ajuste?: 'reais' | 'percentual' | null
    ajuste_original_input?: number | null
    centro_custo?: string
    forma_pagamento?: string
    forma_quitacao?: string | null
    tipo_lancamento?: string
    identificador_titulo?: string
    origem_vale?: string
    acordo_renegociacao?: string
    observacao?: string
  }): Promise<ContaReceber> {
    const payload = { ...data }
    if (!payload.setor || !payload.setor.trim()) {
      payload.setor = derivarSetorContas({
        setor: payload.setor,
        origem: payload.origem,
        curso: payload.curso,
        descricao: payload.descricao,
      })
    }
    const record = await pb.collection('contas_receber').create<ContaReceber>(payload, {
      expand: 'cliente,conta',
    })
    auditService.registrar({
      acao: 'Cadastro de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: `Título a receber "${record.descricao}" valor R$ ${Number(record.valor || 0).toFixed(2)} registrado.`,
    })
    return record
  },

  async atualizar(
    id: string,
    data: Partial<{
      descricao: string
      setor: string
      origem: string
      valor: number
      data_vencimento: string
      tipo_pessoa: 'pj' | 'pf'
      cliente: string | null
      curso: string | null
      tipo_pagamento: string | null
      conta: string | null
      status: string
      data_recebimento: string | null
      valor_recebido: number | null
      saldo_restante: number | null
      total_recebido: number | null
      historico_recebimentos: any
      parcelamento_id: string | null
      parcela_numero: number | null
      parcela_total: number | null
      valor_total_parcelamento: number | null
      numero_documento: string | null
      tipo_ajuste: 'nenhum' | 'desconto' | 'juros' | null
      valor_ajuste: number | null
      tipo_valor_ajuste: 'reais' | 'percentual' | null
      ajuste_original_input: number | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      forma_quitacao: string | null
      observacao: string | null
      percentuais_parceiros?: Record<string, number> | null
    }>,
  ): Promise<ContaReceber> {
    const payload = { ...data }
    const isBaixaRecebimento = payload.status === 'recebido'
    // Blindagem anti-zero: se for baixa e valor_recebido for 0 ou <= 0, resgatar valor nominal
    if (
      isBaixaRecebimento &&
      payload.valor_recebido !== undefined &&
      payload.valor_recebido !== null &&
      Number(payload.valor_recebido) <= 0
    ) {
      if (payload.valor && Number(payload.valor) > 0) {
        payload.valor_recebido = Number(payload.valor)
      }
    }

    // Blindagem anti-400: se setor estiver ausente ou vazio no payload, ou se o registro atual tiver setor vazio,
    // preencher setor derivando o valor apropriado para que a validação do PocketBase não falhe
    if (payload.setor !== undefined && (!payload.setor || !payload.setor.trim())) {
      payload.setor = derivarSetorContas({
        setor: payload.setor,
        origem: payload.origem,
        curso: payload.curso,
        descricao: payload.descricao,
      })
    } else if (payload.setor === undefined) {
      // Quando setor não foi incluído no payload (ex.: baixa de recebimento, alteração em lote de vencimento/valor),
      // verifica se o registro existente precisa de setor
      try {
        const atual = await pb.collection('contas_receber').getOne<ContaReceber>(id)
        if (!atual.setor || !atual.setor.trim()) {
          payload.setor = derivarSetorContas({
            setor: atual.setor,
            origem: payload.origem ?? atual.origem,
            curso: payload.curso ?? (atual.curso as string),
            descricao: payload.descricao ?? atual.descricao,
          })
        }
      } catch (_) {
        payload.setor = derivarSetorContas({
          origem: payload.origem,
          curso: payload.curso,
          descricao: payload.descricao,
        })
      }
    }

    const updated = await pb.collection('contas_receber').update<ContaReceber>(id, payload, {
      expand: 'cliente,conta',
    })
    const valorAudit =
      updated.valor_recebido !== undefined &&
      updated.valor_recebido !== null &&
      Number(updated.valor_recebido) > 0
        ? Number(updated.valor_recebido)
        : Number(updated.valor || 0)
    auditService.registrar({
      acao: isBaixaRecebimento ? 'Baixa de Conta a Receber' : 'Edição de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: isBaixaRecebimento
        ? `Título "${updated.descricao}" baixado/recebido no valor de R$ ${valorAudit.toFixed(2)}.`
        : `Título a Receber "${updated.descricao}" (ID: ${id}) atualizado. Status: ${updated.status}.`,
    })
    return updated
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaReceber> {
    const now = new Date().toISOString()
    return await this.atualizar(id, {
      conciliado,
      data_conciliacao: conciliado ? now : null,
    })
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('contas_receber').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: `Registro de Conta a Receber ID ${id} excluído do sistema.`,
    })
    return result
  },

  /**
   * Registra uma baixa (total ou parcial) em uma conta a receber.
   * Regras:
   * - Atualiza valor_recebido e total_recebido (somando o valor da baixa)
   * - Deduz do saldo_restante
   * - Registra a operação no historico_recebimentos (JSON: data, valor, forma_pagamento, observacao, usuario, tipo_baixa, saldo_restante)
   * - O título permanece status='pendente' enquanto saldo_restante > 0 e vira 'recebido' quando o saldo zerar
   * - Validações: valorBaixa > 0 e valorBaixa <= saldoAtual
   */
  async registrarBaixa(
    id: string,
    params: {
      tipoBaixa: 'total' | 'parcial'
      valorBaixa: number
      dataRecebimento: string
      formaPagamento?: string
      contaId?: string | null
      numeroDocumento?: string | null
      observacao?: string | null
      desconto?: number | null
      juros?: number | null
      tipoAjuste?: 'nenhum' | 'desconto' | 'juros' | null
      valorAjuste?: number | null
      tipoValorAjuste?: 'reais' | 'percentual' | null
      ajusteOriginalInput?: number | null
      formaQuitacao?: string | null
      usuarioNome?: string | null
    },
  ): Promise<ContaReceber> {
    const atual = await pb.collection('contas_receber').getOne<ContaReceber>(id)
    const valorNominal = Number(atual.valor || 0)

    // Determina o saldo atual da conta antes desta baixa
    // Se saldo_restante estiver gravado e for > 0, usa ele; senão usa valorNominal - totalJaRecebido
    const totalJaRecebido =
      atual.total_recebido !== undefined &&
      atual.total_recebido !== null &&
      Number(atual.total_recebido) > 0
        ? Number(atual.total_recebido)
        : atual.valor_recebido !== undefined &&
            atual.valor_recebido !== null &&
            atual.status !== 'recebido' &&
            Number(atual.valor_recebido) > 0
          ? Number(atual.valor_recebido)
          : 0

    let saldoAtual =
      atual.saldo_restante !== undefined &&
      atual.saldo_restante !== null &&
      Number(atual.saldo_restante) > 0
        ? Number(atual.saldo_restante)
        : Math.max(0, valorNominal - totalJaRecebido)

    if (saldoAtual <= 0 && valorNominal > 0 && atual.status !== 'recebido') {
      saldoAtual = valorNominal
    }

    // Processamento de Juros/Multa e Desconto
    const juros = Math.max(0, Number(params.juros || 0))
    const desconto = Math.max(0, Number(params.desconto || 0))

    // Saldo ajustado pelos juros e descontos
    // Juros SOMAM ao saldo restante, Desconto ABATE
    const saldoAjustado = Number((saldoAtual + juros - desconto).toFixed(2))

    if (saldoAjustado < 0) {
      throw new Error(
        `O valor do desconto (${formatarMoeda(desconto)}) não pode ser superior ao saldo com juros (${formatarMoeda(saldoAtual + juros)}).`,
      )
    }

    let valorEfetivoBaixa = Number(params.valorBaixa || 0)

    if (params.tipoBaixa === 'total') {
      // Na baixa total, quita o saldo ajustado (saldo + juros - desconto)
      // Se não informado ou diferente, assume o saldo ajustado
      valorEfetivoBaixa = saldoAjustado > 0 ? saldoAjustado : valorEfetivoBaixa
      if (valorEfetivoBaixa <= 0 && saldoAjustado <= 0) {
        valorEfetivoBaixa = 0
      }
    } else {
      // Baixa parcial: validação do valor pago
      if (isNaN(valorEfetivoBaixa) || valorEfetivoBaixa <= 0) {
        throw new Error('Informe um valor de baixa maior que zero.')
      }

      if (valorEfetivoBaixa > saldoAjustado + 0.009) {
        throw new Error(
          `O valor da baixa (${formatarMoeda(valorEfetivoBaixa)}) não pode ser maior que o saldo ajustado (${formatarMoeda(saldoAjustado)}).`,
        )
      }
    }

    const novoSaldoRestante = Math.max(0, Number((saldoAjustado - valorEfetivoBaixa).toFixed(2)))
    const novoTotalRecebido = Number((totalJaRecebido + valorEfetivoBaixa).toFixed(2))

    // O status vira 'recebido' se for baixa total ou se o saldo zerar (<= 0.009)
    const deveQuitar = params.tipoBaixa === 'total' || novoSaldoRestante <= 0.009
    const novoStatus: StatusRecebimento = deveQuitar ? 'recebido' : 'pendente'
    const saldoFinalGravado = deveQuitar ? 0 : novoSaldoRestante

    // Montar histórico de recebimentos com detalhes completos
    const historicoExistente: ItemHistoricoRecebimento[] = Array.isArray(
      atual.historico_recebimentos,
    )
      ? [...atual.historico_recebimentos]
      : []

    const novoItemHistorico: ItemHistoricoRecebimento = {
      data: params.dataRecebimento,
      valor: valorEfetivoBaixa,
      valor_principal: saldoAtual,
      juros: juros > 0 ? juros : undefined,
      desconto: desconto > 0 ? desconto : undefined,
      total_pago: valorEfetivoBaixa,
      forma_pagamento: params.formaPagamento || atual.tipo_pagamento || undefined,
      observacao: params.observacao?.trim() || undefined,
      usuario: params.usuarioNome?.trim() || undefined,
      tipo_baixa: params.tipoBaixa,
      saldo_anterior: saldoAtual,
      saldo_restante: saldoFinalGravado,
    }

    const novoHistorico = [...historicoExistente, novoItemHistorico]

    const setorSeguro = derivarSetorContas({
      setor: atual.setor,
      origem: atual.origem,
      curso: atual.curso as string,
      descricao: atual.descricao,
    })

    const payload: Partial<ContaReceberInput> & Record<string, any> = {
      status: novoStatus,
      data_recebimento: params.dataRecebimento,
      valor_recebido: novoTotalRecebido,
      total_recebido: novoTotalRecebido,
      saldo_restante: saldoFinalGravado,
      historico_recebimentos: novoHistorico,
      setor: setorSeguro,
    }

    if (params.formaPagamento) {
      // Mapeamento blindado: o campo select tipo_pagamento aceita apenas:
      // pix | cartao | dinheiro | boleto | transferencia
      // O rótulo descritivo por extenso é preservado em forma_pagamento e forma_quitacao.
      const tipoEnum = mapearTipoPagamentoReceber(params.formaPagamento)
      payload.tipo_pagamento = tipoEnum || atual.tipo_pagamento
      payload.forma_pagamento = params.formaPagamento
      payload.forma_quitacao = params.formaQuitacao || params.formaPagamento
    }

    if (params.contaId !== undefined) {
      payload.conta = params.contaId && params.contaId !== 'nenhuma' ? params.contaId : null
    }

    if (params.numeroDocumento !== undefined) {
      payload.numero_documento = params.numeroDocumento?.trim() || null
    }

    // Tratamento de tipo_ajuste / valor_ajuste caso informado diretamente ou derivado
    if (juros > 0 && desconto <= 0) {
      payload.tipo_ajuste = 'juros'
      payload.valor_ajuste = juros
      payload.tipo_valor_ajuste = params.tipoValorAjuste || 'reais'
      payload.ajuste_original_input = params.ajusteOriginalInput ?? juros
    } else if (desconto > 0 && juros <= 0) {
      payload.tipo_ajuste = 'desconto'
      payload.valor_ajuste = desconto
      payload.tipo_valor_ajuste = params.tipoValorAjuste || 'reais'
      payload.ajuste_original_input = params.ajusteOriginalInput ?? desconto
    } else if (params.tipoAjuste && params.tipoAjuste !== 'nenhum') {
      payload.tipo_ajuste = params.tipoAjuste
      payload.valor_ajuste = params.valorAjuste ?? null
      payload.tipo_valor_ajuste = params.tipoValorAjuste ?? null
      payload.ajuste_original_input = params.ajusteOriginalInput ?? null
    }

    // Montar observação com detalhes dos ajustes se houver
    const trechosAjuste: string[] = []
    if (juros > 0) trechosAjuste.push(`Juros: +${formatarMoeda(juros)}`)
    if (desconto > 0) trechosAjuste.push(`Desconto: -${formatarMoeda(desconto)}`)
    const infoAjusteTexto = trechosAjuste.length > 0 ? ` (${trechosAjuste.join(', ')})` : ''

    const prefixoBaixa = `[Baixa ${params.tipoBaixa === 'total' ? 'Total' : 'Parcial'} ${params.dataRecebimento.slice(0, 10)}${infoAjusteTexto}]`
    if (params.observacao !== undefined && params.observacao?.trim()) {
      payload.observacao = atual.observacao
        ? `${atual.observacao}\n${prefixoBaixa}: ${params.observacao.trim()}`
        : `${prefixoBaixa}: ${params.observacao.trim()}`
    } else if (trechosAjuste.length > 0) {
      payload.observacao = atual.observacao
        ? `${atual.observacao}\n${prefixoBaixa}: Recebimento efetuado`
        : `${prefixoBaixa}: Recebimento efetuado`
    }

    const updated = await pb.collection('contas_receber').update<ContaReceber>(id, payload, {
      expand: 'cliente,conta',
    })

    auditService.registrar({
      acao:
        params.tipoBaixa === 'parcial'
          ? 'Baixa Parcial de Conta a Receber'
          : 'Baixa de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: `Título "${updated.descricao}" (ID: ${id}) recebeu baixa ${params.tipoBaixa} de R$ ${valorEfetivoBaixa.toFixed(2)}. Saldo restante: R$ ${saldoFinalGravado.toFixed(2)}. Status: ${novoStatus}.`,
    })

    return updated
  },
}

export interface ConciliarBatchParams {
  receber?: Array<string | { id: string; conta?: string }>
  pagar?: Array<string | { id: string; conta?: string }>
  defaultContaId?: string | null
}

export interface ConciliarBatchResult {
  success: boolean
  receberConciliados: number
  pagarConciliados: number
  totalConciliados: number
  erros?: string[] | null
  error?: string
}

export const conciliacaoService = {
  /**
   * Executa a conciliação em lote no servidor em uma única requisição HTTP / transação,
   * evitando rajadas de requisições individuais e estouro de rate-limit (HTTP 429).
   */
  async conciliarEmLote(params: ConciliarBatchParams): Promise<ConciliarBatchResult> {
    return await pb.send<ConciliarBatchResult>('/backend/v1/conciliacao/conciliar-batch', {
      method: 'POST',
      body: params,
    })
  },
}
