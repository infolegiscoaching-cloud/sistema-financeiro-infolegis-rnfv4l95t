import pb from '@/lib/pocketbase/client'
import type {
  ParceiroPrestacaoContas,
  FechamentoPrestacaoContas,
  DetalhamentoParceiroCalculado,
  DespesaPrestacaoContas,
  CategoriaDespesaPrestacao,
  ContaReceber,
  Setor,
} from '@/types/financeiro'
import { contasPagarService } from '@/services/financeiro'
import { auditService } from '@/services/audit'

export interface DespesaPrestacaoContasInput {
  parceiro: string
  parceiro_identificador?: string
  mes_referencia: string
  descricao: string
  valor: number
  data: string
  categoria: CategoriaDespesaPrestacao
  observacao?: string
}

export const despesasPrestacaoService = {
  async listarPorMes(
    mesReferencia: string,
    parceiroId?: string,
  ): Promise<DespesaPrestacaoContas[]> {
    let filter = `mes_referencia = '${mesReferencia}'`
    if (parceiroId && parceiroId !== 'todos') {
      filter += ` && parceiro = '${parceiroId}'`
    }
    return await pb.collection('prestacao_contas_despesas').getFullList<DespesaPrestacaoContas>({
      filter,
      sort: '-data,created',
    })
  },

  async criar(data: DespesaPrestacaoContasInput): Promise<DespesaPrestacaoContas> {
    const record = await pb.collection('prestacao_contas_despesas').create<DespesaPrestacaoContas>({
      parceiro: data.parceiro,
      parceiro_identificador: data.parceiro_identificador || '',
      mes_referencia: data.mes_referencia,
      descricao: data.descricao.trim(),
      valor: Number(data.valor),
      data: data.data,
      categoria: data.categoria,
      observacao: data.observacao || '',
    })

    auditService.registrar({
      acao: 'Lançamento de Despesa de Prestação de Contas',
      area: 'Prestação de Contas',
      detalhe: `Despesa "${record.descricao}" de R$ ${record.valor.toFixed(2)} (${record.categoria}) lançada no mês ${record.mes_referencia}.`,
    })

    return record
  },

  async atualizar(
    id: string,
    data: Partial<DespesaPrestacaoContasInput>,
  ): Promise<DespesaPrestacaoContas> {
    const payload: Record<string, unknown> = {}
    if (data.descricao !== undefined) payload.descricao = data.descricao.trim()
    if (data.valor !== undefined) payload.valor = Number(data.valor)
    if (data.data !== undefined) payload.data = data.data
    if (data.categoria !== undefined) payload.categoria = data.categoria
    if (data.observacao !== undefined) payload.observacao = data.observacao

    const updated = await pb
      .collection('prestacao_contas_despesas')
      .update<DespesaPrestacaoContas>(id, payload)

    auditService.registrar({
      acao: 'Edição de Despesa de Prestação de Contas',
      area: 'Prestação de Contas',
      detalhe: `Despesa "${updated.descricao}" atualizada para R$ ${updated.valor.toFixed(2)}.`,
    })

    return updated
  },

  async excluir(id: string, descricao?: string): Promise<boolean> {
    const result = await pb.collection('prestacao_contas_despesas').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Despesa de Prestação de Contas',
      area: 'Prestação de Contas',
      detalhe: `Despesa ${descricao ? `"${descricao}"` : `ID ${id}`} excluída da prestação de contas.`,
    })
    return result
  },
}

export interface ParceiroInput {
  nome: string
  percentual: number
  base_calculo: 'lucro' | 'receita'
  setores?: Setor[]
  subsetores?: string[]
  ativo?: boolean
  observacao?: string
  chave_identificador?: string
}

export const parceirosService = {
  async listar(): Promise<ParceiroPrestacaoContas[]> {
    return await pb.collection('prestacao_contas_parceiros').getFullList<ParceiroPrestacaoContas>({
      sort: 'nome',
    })
  },

  async obterPorId(id: string): Promise<ParceiroPrestacaoContas> {
    return await pb.collection('prestacao_contas_parceiros').getOne<ParceiroPrestacaoContas>(id)
  },

  /**
   * Normaliza um nome para comparação sem acentos, pontuação ou maiúsculas.
   */
  normalizarNome(nome: string): string {
    return (nome || '')
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
  },

  /**
   * Localiza um parceiro existente por nome normalizado (ignorando acentos e case).
   * Opcionalmente ignora um parceiro por ID (ao editar).
   */
  async buscarPorNomeNormalizado(
    nome: string,
    ignorarId?: string,
  ): Promise<ParceiroPrestacaoContas | null> {
    const nomeNorm = this.normalizarNome(nome)
    if (!nomeNorm) return null

    const todos = await this.listar()
    const encontrado = todos.find(
      (p) => p.id !== ignorarId && this.normalizarNome(p.nome) === nomeNorm,
    )
    return encontrado || null
  },

  async criar(data: ParceiroInput): Promise<ParceiroPrestacaoContas> {
    const nomeLimpo = data.nome.trim()
    if (!nomeLimpo) {
      throw new Error('O nome do parceiro é obrigatório.')
    }

    // Validação preventiva de duplicidade
    const parceiroExistente = await this.buscarPorNomeNormalizado(nomeLimpo)
    if (parceiroExistente) {
      const err = new Error(
        `Já existe um parceiro cadastrado com o nome "${parceiroExistente.nome}". Deseja editar o parceiro existente?`,
      )
      ;(
        err as unknown as { duplicado?: boolean; parceiroExistente?: ParceiroPrestacaoContas }
      ).duplicado = true
      ;(
        err as unknown as { duplicado?: boolean; parceiroExistente?: ParceiroPrestacaoContas }
      ).parceiroExistente = parceiroExistente
      throw err
    }

    // Deriva chave_identificador removendo acentos antes de filtrar a-z0-9
    const chaveDerivada =
      data.chave_identificador || this.normalizarNome(nomeLimpo).replace(/[^a-z0-9]/g, '')

    const record = await pb
      .collection('prestacao_contas_parceiros')
      .create<ParceiroPrestacaoContas>({
        nome: nomeLimpo,
        percentual: Number(data.percentual),
        base_calculo: data.base_calculo,
        setores: data.setores || [],
        subsetores: data.subsetores || [],
        ativo: data.ativo ?? true,
        observacao: data.observacao || '',
        chave_identificador: chaveDerivada,
      })

    auditService.registrar({
      acao: 'Cadastro de Parceiro',
      area: 'Prestação de Contas',
      detalhe: `Parceiro "${record.nome}" (${record.percentual}% sobre ${record.base_calculo}) cadastrado.`,
    })

    return record
  },

  async atualizar(id: string, data: Partial<ParceiroInput>): Promise<ParceiroPrestacaoContas> {
    const payload: Record<string, unknown> = {}
    if (data.nome !== undefined) {
      const nomeLimpo = data.nome.trim()
      if (!nomeLimpo) {
        throw new Error('O nome do parceiro não pode ficar vazio.')
      }
      // Validação preventiva de duplicidade ignorando o próprio ID
      const parceiroExistente = await this.buscarPorNomeNormalizado(nomeLimpo, id)
      if (parceiroExistente) {
        const err = new Error(
          `Já existe outro parceiro cadastrado com o nome "${parceiroExistente.nome}".`,
        )
        ;(
          err as unknown as { duplicado?: boolean; parceiroExistente?: ParceiroPrestacaoContas }
        ).duplicado = true
        throw err
      }
      payload.nome = nomeLimpo
      if (data.chave_identificador === undefined) {
        payload.chave_identificador = this.normalizarNome(nomeLimpo).replace(/[^a-z0-9]/g, '')
      }
    }
    if (data.percentual !== undefined) payload.percentual = Number(data.percentual)
    if (data.base_calculo !== undefined) payload.base_calculo = data.base_calculo
    if (data.setores !== undefined) payload.setores = data.setores
    if (data.subsetores !== undefined) payload.subsetores = data.subsetores
    if (data.ativo !== undefined) payload.ativo = data.ativo
    if (data.observacao !== undefined) payload.observacao = data.observacao
    if (data.chave_identificador !== undefined)
      payload.chave_identificador = data.chave_identificador

    const updated = await pb
      .collection('prestacao_contas_parceiros')
      .update<ParceiroPrestacaoContas>(id, payload)

    auditService.registrar({
      acao: 'Edição de Parceiro',
      area: 'Prestação de Contas',
      detalhe: `Parceiro "${updated.nome}" atualizado: ${updated.percentual}% sobre ${updated.base_calculo}.`,
    })

    return updated
  },

  /**
   * Salva o percentual de uma conta a receber para um parceiro específico.
   * Guarda no campo JSON percentuais_parceiros da conta a receber.
   */
  async salvarPercentualContaReceber(
    contaId: string,
    parceiroIdentificador: string,
    percentual: number,
  ): Promise<ContaReceber> {
    const conta = await pb.collection('contas_receber').getOne<ContaReceber>(contaId)
    const percsExistentes = (conta.percentuais_parceiros || {}) as Record<string, number>
    const novosPercs = {
      ...percsExistentes,
      [parceiroIdentificador]: Number(percentual),
    }
    return await pb.collection('contas_receber').update<ContaReceber>(contaId, {
      percentuais_parceiros: novosPercs,
    })
  },

  /**
   * Aplica em lote o percentual em várias contas a receber de uma só vez para um parceiro.
   */
  async salvarPercentualEmLote(
    contasIds: string[],
    parceiroIdentificador: string,
    percentual: number,
  ): Promise<void> {
    const promises = contasIds.map(async (id) => {
      try {
        const conta = await pb.collection('contas_receber').getOne<ContaReceber>(id)
        const percsExistentes = (conta.percentuais_parceiros || {}) as Record<string, number>
        const novosPercs = {
          ...percsExistentes,
          [parceiroIdentificador]: Number(percentual),
        }
        await pb.collection('contas_receber').update(id, {
          percentuais_parceiros: novosPercs,
        })
      } catch (err) {
        console.error(`Erro ao atualizar percentual na conta ${id}:`, err)
      }
    })
    await Promise.all(promises)
  },

  async excluir(id: string, nome?: string): Promise<boolean> {
    const result = await pb.collection('prestacao_contas_parceiros').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Parceiro',
      area: 'Prestação de Contas',
      detalhe: `Parceiro ${nome ? `"${nome}"` : `ID ${id}`} excluído do módulo de prestação de contas.`,
    })
    return result
  },
}

export interface ConfirmarFechamentoInput {
  mesReferencia: string // ex: "2026-09"
  dataVencimentoContas: string // ex: "2026-10-10"
  itensDetalhamento: DetalhamentoParceiroCalculado[]
  observacao?: string
  usuario?: { id: string; nome: string }
}

export const prestacaoContasService = {
  async listarFechamentos(): Promise<FechamentoPrestacaoContas[]> {
    return await pb
      .collection('prestacao_contas_fechamentos')
      .getFullList<FechamentoPrestacaoContas>({
        sort: '-mes_referencia',
      })
  },

  async obterFechamentoPorMes(mesReferencia: string): Promise<FechamentoPrestacaoContas | null> {
    try {
      const records = await pb
        .collection('prestacao_contas_fechamentos')
        .getFullList<FechamentoPrestacaoContas>({
          filter: `mes_referencia = '${mesReferencia}'`,
        })
      return records.length > 0 ? records[0] : null
    } catch {
      return null
    }
  },

  /**
   * Confirma o fechamento de um mês:
   * 1. Gera uma conta a pagar para cada parceiro cujo valorRepasse > 0
   *    Descrição: "Repasse {Nome} — Prestação de Contas {MM/AAAA}"
   * 2. Registra o fechamento na collection prestacao_contas_fechamentos com snapshot
   * 3. Registra auditoria
   */
  async confirmarFechamento(input: ConfirmarFechamentoInput): Promise<FechamentoPrestacaoContas> {
    const { mesReferencia, dataVencimentoContas, itensDetalhamento, observacao, usuario } = input

    // Formatar mês para descrição (ex: 2026-09 -> 09/2026)
    const [ano, mes] = mesReferencia.split('-')
    const mesAnoFormatado = `${mes}/${ano}`

    const contasGeradasIds: string[] = []
    const itensAtualizados: DetalhamentoParceiroCalculado[] = []

    for (const item of itensDetalhamento) {
      let contaPagarId: string | undefined

      // Gera conta a pagar se houver valor de repasse
      if (item.valorRepasse > 0) {
        const descricaoConta = `Repasse ${item.parceiroNome} — Prestação de Contas ${mesAnoFormatado}`
        // Identificar setor prioritário ou usar primeiro vinculado
        const setorConta = item.setores && item.setores.length > 0 ? item.setores[0] : 'contabil'

        const contaCriada = await contasPagarService.criar({
          descricao: descricaoConta,
          setor: setorConta,
          origem: 'Prestação de Contas',
          valor: item.valorRepasse,
          data_vencimento: dataVencimentoContas,
          status: 'pendente',
          tipo_saida: 'pagamento',
          observacao: `Conta gerada automaticamente pelo fechamento de prestação de contas de ${mesAnoFormatado}. Base: ${item.baseCalculo.toUpperCase()} (${item.percentual}%). Parceiro: ${item.parceiroNome}.`,
        })

        contaPagarId = contaCriada.id
        contasGeradasIds.push(contaCriada.id)
      }

      itensAtualizados.push({
        ...item,
        contaPagarGeradaId: contaPagarId,
      })
    }

    const totalRepasse = itensAtualizados.reduce((acc, it) => acc + it.valorRepasse, 0)
    const totalReceitas = itensAtualizados.reduce((acc, it) => acc + it.receitasTotal, 0)
    const totalDespesas = itensAtualizados.reduce((acc, it) => acc + it.despesasTotal, 0)
    const totalLucro = itensAtualizados.reduce((acc, it) => acc + it.lucroCalculado, 0)

    // Verifica se já existia registro deste mês (ex: se foi estornado anteriormente)
    const fechamentoExistente = await this.obterFechamentoPorMes(mesReferencia)

    let fechamento: FechamentoPrestacaoContas
    const payload = {
      mes_referencia: mesReferencia,
      status: 'confirmado' as const,
      data_fechamento: new Date().toISOString(),
      data_vencimento_padrao: dataVencimentoContas,
      itens_detalhamento: itensAtualizados,
      total_repasse: Math.round((totalRepasse + Number.EPSILON) * 100) / 100,
      total_receitas_apuradas: Math.round((totalReceitas + Number.EPSILON) * 100) / 100,
      total_despesas_apuradas: Math.round((totalDespesas + Number.EPSILON) * 100) / 100,
      total_lucro_apurado: Math.round((totalLucro + Number.EPSILON) * 100) / 100,
      observacao: observacao || '',
      contas_pagar_geradas_ids: contasGeradasIds,
      fechado_por: usuario?.id || null,
      fechado_por_nome: usuario?.nome || 'Administrador',
    }

    if (fechamentoExistente) {
      fechamento = await pb
        .collection('prestacao_contas_fechamentos')
        .update<FechamentoPrestacaoContas>(fechamentoExistente.id, payload)
    } else {
      fechamento = await pb
        .collection('prestacao_contas_fechamentos')
        .create<FechamentoPrestacaoContas>(payload)
    }

    auditService.registrar({
      acao: 'Fechamento de Prestação de Contas',
      area: 'Prestação de Contas',
      detalhe: `Fechamento do mês ${mesAnoFormatado} confirmado. Total repasse: R$ ${totalRepasse.toFixed(2)}. ${contasGeradasIds.length} conta(s) a pagar gerada(s).`,
    })

    return fechamento
  },

  /**
   * Reabre/estorna um fechamento de mês:
   * 1. Remove as contas a pagar que foram geradas automaticamente para este fechamento (se ainda pendentes)
   * 2. Atualiza o status do fechamento para 'estornado'
   */
  async estornarFechamento(
    fechamentoId: string,
    motivo?: string,
  ): Promise<FechamentoPrestacaoContas> {
    const fechamento = await pb
      .collection('prestacao_contas_fechamentos')
      .getOne<FechamentoPrestacaoContas>(fechamentoId)

    const contasIds = fechamento.contas_pagar_geradas_ids || []
    let excluidas = 0

    for (const contaId of contasIds) {
      try {
        await contasPagarService.excluir(contaId)
        excluidas++
      } catch (err) {
        console.warn(`Não foi possível excluir conta a pagar ${contaId}:`, err)
      }
    }

    const updated = await pb
      .collection('prestacao_contas_fechamentos')
      .update<FechamentoPrestacaoContas>(fechamentoId, {
        status: 'estornado',
        contas_pagar_geradas_ids: [],
        observacao:
          `${fechamento.observacao || ''} [Estornado em ${new Date().toLocaleDateString('pt-BR')}: ${motivo || 'Reabertura solicitada pelo usuário'}]`.trim(),
      })

    auditService.registrar({
      acao: 'Estorno de Prestação de Contas',
      area: 'Prestação de Contas',
      detalhe: `Fechamento do mês ${fechamento.mes_referencia} foi estornado. ${excluidas} conta(s) a pagar removida(s).`,
    })

    return updated
  },
}
