import pb from '@/lib/pocketbase/client'
import { auditService } from '@/services/audit'
import type {
  AcordoRenegociacao,
  ContaOriginalDetalhe,
  ParcelaAcordoResumo,
  StatusAcordoRenegociacao,
  StatusParcelaRenegociacao,
} from '@/types/financeiro'

export interface DefinicaoParcelaInput {
  numero: number
  valor: number
  data_vencimento: string // YYYY-MM-DD
}

export interface CriarAcordoInput {
  devedorId?: string
  devedorNome: string
  devedorCpfCnpj?: string
  devedorTelefone?: string
  devedorEmail?: string
  contratanteNome?: string
  contratanteCpfCnpj?: string
  contratanteTelefone?: string
  contratanteEmail?: string
  alunoBeneficiarioId?: string
  alunoBeneficiarioNome?: string
  tipoContratante?: 'responsavel' | 'proprio_aluno' | 'cliente_direto'
  contasOriginais: ContaOriginalDetalhe[]
  valorTotalOriginal: number
  valorEntrada?: number
  formaPagamentoEntrada?: string
  contaEntradaId?: string
  parcelas: DefinicaoParcelaInput[]
  valorJuros?: number
  tipoJuros?: 'reais' | 'percentual'
  valorDesconto?: number
  tipoDesconto?: 'reais' | 'percentual'
  observacao?: string
  modoRefaturamento?: boolean
  periodicidade?: 'mensal' | 'quinzenal' | 'semanal'
}

export interface RegistrarRecebimentoParcelaInput {
  acordoId: string
  parcelaNumero: number
  dataPagamento: string // YYYY-MM-DD
  formaPagamento?: string
  contaId?: string
  observacao?: string
}

export interface CancelarParcelaInput {
  acordoId: string
  parcelaNumero: number
  motivo?: string
}

/**
 * Retorna o status calculado da parcela:
 * - Se já gravada como paga ou cancelada, mantém
 * - Se pendente e vencimento < hoje, atrasada
 * - Caso contrário, pendente
 */
export function calcularStatusParcela(
  statusBase: StatusParcelaRenegociacao,
  dataVencimento?: string,
): StatusParcelaRenegociacao {
  if (statusBase === 'paga' || statusBase === 'cancelada') {
    return statusBase
  }
  if (!dataVencimento) return 'pendente'
  const hoje = new Date().toISOString().slice(0, 10)
  const venc = dataVencimento.slice(0, 10)
  if (venc < hoje) {
    return 'atrasada'
  }
  return 'pendente'
}

/**
 * Calcula o status geral do acordo com base em suas parcelas:
 * - Se todas canceladas: Cancelado
 * - Se todas concluídas (pagas ou canceladas, com pelo menos uma paga): Concluído
 * - Se alguma estiver atrasada (ou vencida sem pagar): Em atraso
 * - Caso contrário: Ativo
 */
export function calcularStatusAcordo(
  statusGravado: StatusAcordoRenegociacao,
  parcelas: ParcelaAcordoResumo[],
): StatusAcordoRenegociacao {
  if (statusGravado === 'Cancelado') return 'Cancelado'
  if (!parcelas || parcelas.length === 0) return statusGravado

  const statusCalculados = parcelas.map((p) => calcularStatusParcela(p.status, p.data_vencimento))

  const todasCanceladas = statusCalculados.every((st) => st === 'cancelada')
  if (todasCanceladas) return 'Cancelado'

  const todasFinalizadas = statusCalculados.every((st) => st === 'paga' || st === 'cancelada')
  if (todasFinalizadas) return 'Concluído'

  const temAtrasada = statusCalculados.some((st) => st === 'atrasada')
  if (temAtrasada) return 'Em atraso'

  return 'Ativo'
}

export const acordosService = {
  /**
   * Gera o próximo identificador sequencial RENEG por ano, ex: RENEG-2026-0001
   * Procura tanto em contas_receber quanto em acordos_renegociacao para evitar qualquer colisão.
   */
  async gerarProximoCodigoReneg(ano = new Date().getFullYear()): Promise<string> {
    const prefixo = `RENEG-${ano}-`

    // 1. Busca títulos em contas_receber que comecem com esse prefixo
    let maiorSeq = 0
    try {
      const crs = await pb.collection('contas_receber').getFullList({
        filter: `identificador_titulo ~ '${prefixo}'`,
        fields: 'identificador_titulo',
      })
      crs.forEach((item) => {
        const idTitulo = item.identificador_titulo || ''
        if (idTitulo.startsWith(prefixo)) {
          const numPart = parseInt(idTitulo.slice(prefixo.length), 10)
          if (!isNaN(numPart) && numPart > maiorSeq) {
            maiorSeq = numPart
          }
        }
      })
    } catch (e) {
      console.warn('Erro ao verificar sequencial em contas_receber:', e)
    }

    // 2. Busca códigos em acordos_renegociacao
    try {
      const acordos = await pb.collection('acordos_renegociacao').getFullList({
        filter: `codigo ~ '${prefixo}'`,
        fields: 'codigo',
      })
      acordos.forEach((item) => {
        const cod = item.codigo || ''
        if (cod.startsWith(prefixo)) {
          const numPart = parseInt(cod.slice(prefixo.length), 10)
          if (!isNaN(numPart) && numPart > maiorSeq) {
            maiorSeq = numPart
          }
        }
      })
    } catch (e) {
      console.warn('Erro ao verificar sequencial em acordos_renegociacao:', e)
    }

    const proximoNum = maiorSeq + 1
    const pad = String(proximoNum).padStart(4, '0')
    return `${prefixo}${pad}`
  },

  /**
   * Gera múltiplos identificadores sequenciais contíguos (ex: para parcelas)
   */
  async reservarCodigosReneg(
    quantidade: number,
    ano = new Date().getFullYear(),
  ): Promise<string[]> {
    const prefixo = `RENEG-${ano}-`
    let maiorSeq = 0

    try {
      const [crs, acordos] = await Promise.all([
        pb.collection('contas_receber').getFullList({
          filter: `identificador_titulo ~ '${prefixo}'`,
          fields: 'identificador_titulo',
        }),
        pb.collection('acordos_renegociacao').getFullList({
          filter: `codigo ~ '${prefixo}'`,
          fields: 'codigo',
        }),
      ])

      crs.forEach((item) => {
        const idTitulo = item.identificador_titulo || ''
        if (idTitulo.startsWith(prefixo)) {
          const numPart = parseInt(idTitulo.slice(prefixo.length), 10)
          if (!isNaN(numPart) && numPart > maiorSeq) maiorSeq = numPart
        }
      })

      acordos.forEach((item) => {
        const cod = item.codigo || ''
        if (cod.startsWith(prefixo)) {
          const numPart = parseInt(cod.slice(prefixo.length), 10)
          if (!isNaN(numPart) && numPart > maiorSeq) maiorSeq = numPart
        }
      })
    } catch (e) {
      console.warn('Erro ao consultar sequenciais RENEG:', e)
    }

    const codigos: string[] = []
    for (let i = 1; i <= quantidade; i++) {
      const num = maiorSeq + i
      codigos.push(`${prefixo}${String(num).padStart(4, '0')}`)
    }
    return codigos
  },

  /**
   * Lista todos os acordos com dados expandidos
   */
  async listar(options?: { filter?: string; sort?: string }): Promise<AcordoRenegociacao[]> {
    const records = await pb.collection('acordos_renegociacao').getFullList<AcordoRenegociacao>({
      filter: options?.filter,
      sort: options?.sort || '-created',
      expand: 'devedor',
    })

    // Atualiza status dinamicamente para exibição (ex: se alguma parcela venceu sem pagar)
    return records.map((ac) => {
      const statusReal = calcularStatusAcordo(ac.status, ac.parcelas_geradas || [])
      return {
        ...ac,
        status: statusReal,
      }
    })
  },

  /**
   * Obtém um acordo específico por ID
   */
  async obter(id: string): Promise<AcordoRenegociacao> {
    const record = await pb.collection('acordos_renegociacao').getOne<AcordoRenegociacao>(id, {
      expand: 'devedor',
    })
    const statusReal = calcularStatusAcordo(record.status, record.parcelas_geradas || [])
    return {
      ...record,
      status: statusReal,
    }
  },

  /**
   * Cria um novo acordo de renegociação:
   * 1. Reserva códigos RENEG para cada parcela e para o acordo
   * 2. Cria o registro do acordo em acordos_renegociacao
   * 3. Se houver entrada > 0, cria a conta a receber da entrada (já quitada ou a receber)
   * 4. Cria cada parcela em contas_receber vinculada ao acordo, com identificador RENEG
   * 5. Marca todas as contas originais selecionadas com status "renegociada"
   * 6. Atualiza saldo do devedor caso cadastrado
   * 7. Registra auditoria
   */
  async criar(input: CriarAcordoInput): Promise<AcordoRenegociacao> {
    const anoAtual = new Date().getFullYear()
    const numParcelas = input.parcelas.length

    // Reserva 1 código para o acordo + 1 para cada parcela (e opcionalmente 1 para a entrada)
    const totalCodigosNecessarios = 1 + numParcelas
    const codigosReservados = await this.reservarCodigosReneg(totalCodigosNecessarios, anoAtual)

    const codigoAcordo = codigosReservados[0]
    const codigosParcelas = codigosReservados.slice(1)

    const authUser = pb.authStore.record
    const criadoPor = authUser?.id || undefined
    const criadoPorNome = authUser?.name || 'Sistema'

    const valorEntrada = Number(input.valorEntrada || 0)
    const valorRenegociado = input.parcelas.reduce((acc, p) => acc + Number(p.valor || 0), 0)

    // 1. Cria o registro preliminar do acordo
    const acordoData: Partial<AcordoRenegociacao> = {
      codigo: codigoAcordo,
      devedor: input.devedorId || undefined,
      devedor_nome: input.devedorNome,
      devedor_cpf_cnpj: input.devedorCpfCnpj || undefined,
      devedor_telefone: input.devedorTelefone || undefined,
      devedor_email: input.devedorEmail || undefined,
      contratante_nome: input.contratanteNome || input.devedorNome,
      contratante_cpf_cnpj: input.contratanteCpfCnpj || input.devedorCpfCnpj || undefined,
      contratante_telefone: input.contratanteTelefone || input.devedorTelefone || undefined,
      contratante_email: input.contratanteEmail || input.devedorEmail || undefined,
      aluno_beneficiario_id: input.alunoBeneficiarioId || undefined,
      aluno_beneficiario_nome: input.alunoBeneficiarioNome || undefined,
      tipo_contratante: input.tipoContratante || undefined,
      contas_originais_ids: input.contasOriginais.map((c) => c.id),
      contas_originais_detalhes: input.contasOriginais,
      valor_total_original: input.valorTotalOriginal,
      valor_entrada: valorEntrada > 0 ? valorEntrada : undefined,
      valor_renegociado: valorRenegociado,
      valor_juros: input.valorJuros !== undefined ? input.valorJuros : undefined,
      tipo_juros: input.tipoJuros || undefined,
      valor_desconto: input.valorDesconto !== undefined ? input.valorDesconto : undefined,
      tipo_desconto: input.tipoDesconto || undefined,
      numero_parcelas: numParcelas,
      parcelas_geradas: [],
      status: 'Ativo',
      observacao: input.observacao || undefined,
      criado_por: criadoPor,
      criado_por_nome: criadoPorNome,
      data_acordo: new Date().toISOString(),
    }

    const acordoCriado = await pb
      .collection('acordos_renegociacao')
      .create<AcordoRenegociacao>(acordoData)

    const parcelasResumo: ParcelaAcordoResumo[] = []

    // 2. Se houver entrada paga/registrada, cria conta a receber correspondente
    if (valorEntrada > 0) {
      const hoje = new Date().toISOString()
      const dataVencIso = `${hoje.slice(0, 10)} 12:00:00.000Z`
      const crEntrada = await pb.collection('contas_receber').create({
        descricao: `Entrada Acordo ${codigoAcordo} — ${input.devedorNome}`,
        setor: 'contabil',
        origem: `Acordo ${codigoAcordo}`,
        valor: valorEntrada,
        data_vencimento: dataVencIso,
        status: 'recebido',
        data_recebimento: hoje,
        tipo_pagamento: input.formaPagamentoEntrada || 'pix',
        conta: input.contaEntradaId || null,
        conciliado: false,
        tipo_lancamento: 'renegociacao_entrada',
        identificador_titulo: `${codigoAcordo}-ENTRADA`,
        acordo_renegociacao: acordoCriado.id,
        observacao: `Entrada da renegociação ${codigoAcordo}. Devedor: ${input.devedorNome}`,
      })

      // Auditoria da entrada
      await auditService.registrar({
        acao: 'Entrada de Acordo Registrada',
        area: 'Acordos de Renegociação',
        detalhe: `Entrada de ${valorEntrada.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })} registrada no acordo ${codigoAcordo} (CR ID ${crEntrada.id}).`,
      })
    }

    // 3. Cria cada uma das parcelas em contas_receber
    for (let i = 0; i < input.parcelas.length; i++) {
      const p = input.parcelas[i]
      const codigoParcela = codigosParcelas[i]
      const dataVencIso = `${p.data_vencimento} 12:00:00.000Z`
      const desc = input.modoRefaturamento
        ? `Parcela ${p.numero}/${numParcelas} — Refaturamento ${codigoAcordo} | ${input.devedorNome}`
        : `Parcela ${p.numero}/${numParcelas} — Acordo ${codigoAcordo} | ${input.devedorNome} | Título: ${codigoParcela}`

      // Buscar clienteId a partir das contas originais para manter vinculação consistente
      const clienteOrig = input.contasOriginais.find((c) => c.cliente)?.cliente

      const crParcela = await pb.collection('contas_receber').create({
        descricao: desc,
        setor: 'contabil',
        origem: input.modoRefaturamento
          ? `Refaturamento ${codigoAcordo}`
          : `Acordo ${codigoAcordo}`,
        cliente: clienteOrig || null,
        valor: p.valor,
        data_vencimento: dataVencIso,
        status: 'pendente',
        tipo_pagamento: 'boleto',
        conta: null,
        conciliado: false,
        tipo_lancamento: input.modoRefaturamento
          ? `refaturamento_parcela_${p.numero}_${numParcelas}`
          : `renegociacao_parcela_${p.numero}_${numParcelas}`,
        identificador_titulo: codigoParcela,
        acordo_renegociacao: acordoCriado.id,
        observacao: input.modoRefaturamento
          ? `Parcela gerada via Refaturamento agrupado ${codigoAcordo}. Dados para emissão fora do sistema: Título ${codigoParcela}, Venc. ${p.data_vencimento}, Valor R$ ${p.valor.toFixed(2)}.`
          : `Parcela gerada via Acordo de Renegociação ${codigoAcordo}. Dados para emissão fora do sistema: Título ${codigoParcela}, Venc. ${p.data_vencimento}, Valor R$ ${p.valor.toFixed(2)}.`,
      })

      parcelasResumo.push({
        numero: p.numero,
        identificador_titulo: codigoParcela,
        conta_receber_id: crParcela.id,
        valor: p.valor,
        data_vencimento: p.data_vencimento,
        status: 'pendente',
      })
    }

    // 4. Marca as contas originais como 'renegociada' e vincula ao acordo
    for (const cOrig of input.contasOriginais) {
      try {
        const obsAtualizacao = input.modoRefaturamento
          ? `Título refaturado através do Acordo de Refaturamento ${codigoAcordo} em ${new Date().toLocaleDateString('pt-BR')}. Substituído por ${numParcelas} nova(s) parcela(s).`
          : `Título renegociado através do Acordo ${codigoAcordo} em ${new Date().toLocaleDateString('pt-BR')}.`

        await pb.collection('contas_receber').update(cOrig.id, {
          status: 'renegociada',
          saldo_restante: 0,
          acordo_renegociacao: acordoCriado.id,
          observacao: obsAtualizacao,
        })
      } catch (e) {
        console.warn(`Erro ao atualizar conta original ${cOrig.id} para renegociada:`, e)
      }
    }

    // 5. Atualiza o acordo com o array de parcelas geradas
    const acordoAtualizado = await pb.collection('acordos_renegociacao').update<AcordoRenegociacao>(
      acordoCriado.id,
      {
        parcelas_geradas: parcelasResumo,
        status: calcularStatusAcordo('Ativo', parcelasResumo),
      },
      { expand: 'devedor' },
    )

    // 6. Se devedor existir, atualiza status para 'Negociando' e recalcula saldo
    if (input.devedorId) {
      try {
        const obsDevedor = input.modoRefaturamento
          ? `Refaturamento agrupado ${codigoAcordo} firmado em ${new Date().toLocaleDateString('pt-BR')}. Dívida original substituída por ${numParcelas}x parcela(s) refaturada(s).`
          : `Acordo de renegociação ${codigoAcordo} firmado em ${new Date().toLocaleDateString('pt-BR')}. Parcelado em ${numParcelas}x de RENEG.`

        await pb.collection('devedores').update(input.devedorId, {
          status: 'Negociando',
          observacao: obsDevedor,
          valor_em_aberto: valorRenegociado,
          parcelas_em_aberto: numParcelas,
        })
      } catch (e) {
        console.warn('Erro ao atualizar cadastro do devedor:', e)
      }
    }

    // 7. Auditoria do acordo criado
    await auditService.registrar({
      acao: input.modoRefaturamento
        ? 'Refaturamento Agrupado de Dívida'
        : 'Criação de Acordo de Renegociação',
      area: 'Acordos de Renegociação',
      detalhe: `${input.modoRefaturamento ? 'Refaturamento' : 'Acordo'} ${codigoAcordo} criado para "${input.devedorNome}". Dívida original somada: R$ ${input.valorTotalOriginal.toFixed(2)}, Entrada: R$ ${valorEntrada.toFixed(2)}, Condição: ${numParcelas}x de R$ ${(valorRenegociado / numParcelas).toFixed(2)}. ${input.contasOriginais.length} título(s) baixados como renegociados e novas parcelas geradas em contas a receber.`,
    })

    return acordoAtualizado
  },

  /**
   * Registra recebimento de uma parcela do acordo:
   * - Marca a conta_receber vinculada como 'recebido'
   * - Atualiza a parcela dentro do JSON de parcelas_geradas para 'paga'
   * - Recalcula status geral do acordo
   * - Se todas as parcelas foram pagas, atualiza o devedor como Pago/Quitado
   */
  async registrarRecebimentoParcela(
    input: RegistrarRecebimentoParcelaInput,
  ): Promise<AcordoRenegociacao> {
    const acordo = await pb
      .collection('acordos_renegociacao')
      .getOne<AcordoRenegociacao>(input.acordoId)
    const parcelas = [...(acordo.parcelas_geradas || [])]
    const idx = parcelas.findIndex((p) => p.numero === input.parcelaNumero)

    if (idx === -1) {
      throw new Error(
        `Parcela nº ${input.parcelaNumero} não encontrada no acordo ${acordo.codigo}.`,
      )
    }

    const parc = parcelas[idx]

    // 1. Atualiza a conta a receber correspondente
    if (parc.conta_receber_id) {
      try {
        await pb.collection('contas_receber').update(parc.conta_receber_id, {
          status: 'recebido',
          data_recebimento: `${input.dataPagamento} 12:00:00.000Z`,
          tipo_pagamento: input.formaPagamento || 'boleto',
          forma_pagamento: input.formaPagamento,
          conta: input.contaId || null,
        })
      } catch (e) {
        console.warn(`Erro ao baixar conta a receber da parcela ${parc.conta_receber_id}:`, e)
      }
    }

    // 2. Atualiza status no resumo
    parcelas[idx] = {
      ...parc,
      status: 'paga',
      data_pagamento: input.dataPagamento,
      forma_pagamento: input.formaPagamento,
      observacao: input.observacao,
    }

    const novoStatusAcordo = calcularStatusAcordo(acordo.status, parcelas)

    const atualizado = await pb.collection('acordos_renegociacao').update<AcordoRenegociacao>(
      acordo.id,
      {
        parcelas_geradas: parcelas,
        status: novoStatusAcordo,
      },
      { expand: 'devedor' },
    )

    // Se o acordo foi concluído e tem devedor, atualiza status do devedor
    if (novoStatusAcordo === 'Concluído' && acordo.devedor) {
      try {
        await pb.collection('devedores').update(acordo.devedor, {
          status: 'Pago/Quitado',
          valor_em_aberto: 0,
          parcelas_em_aberto: 0,
        })
      } catch (e) {
        console.warn('Erro ao atualizar status do devedor para quitado:', e)
      }
    } else if (acordo.devedor) {
      // Reduz parcelas em aberto
      const parcelasRestantes = parcelas.filter(
        (p) => p.status !== 'paga' && p.status !== 'cancelada',
      )
      const saldoRestante = parcelasRestantes.reduce((acc, p) => acc + p.valor, 0)
      try {
        await pb.collection('devedores').update(acordo.devedor, {
          valor_em_aberto: saldoRestante,
          parcelas_em_aberto: parcelasRestantes.length,
        })
      } catch (e) {
        console.warn('Erro ao abater saldo no devedor:', e)
      }
    }

    // Auditoria
    await auditService.registrar({
      acao: 'Recebimento de Parcela de Acordo',
      area: 'Acordos de Renegociação',
      detalhe: `Parcela ${input.parcelaNumero}/${acordo.numero_parcelas} (${parc.identificador_titulo}) do acordo ${acordo.codigo} registrada como paga. Valor: R$ ${parc.valor.toFixed(2)}.`,
    })

    return atualizado
  },

  /**
   * Cancela uma parcela do acordo (requer ação explícita)
   */
  async cancelarParcela(input: CancelarParcelaInput): Promise<AcordoRenegociacao> {
    const acordo = await pb
      .collection('acordos_renegociacao')
      .getOne<AcordoRenegociacao>(input.acordoId)
    const parcelas = [...(acordo.parcelas_geradas || [])]
    const idx = parcelas.findIndex((p) => p.numero === input.parcelaNumero)

    if (idx === -1) {
      throw new Error(`Parcela nº ${input.parcelaNumero} não encontrada no acordo.`)
    }

    const parc = parcelas[idx]

    // Remove ou cancela a conta a receber correspondente
    if (parc.conta_receber_id) {
      try {
        // Marcamos com observação de cancelamento ou removemos
        await pb.collection('contas_receber').update(parc.conta_receber_id, {
          observacao: `[CANCELADA] Parcela ${parc.numero} cancelada no acordo ${acordo.codigo}. Motivo: ${input.motivo || 'Cancelamento solicitado pelo operador.'}`,
        })
      } catch (e) {
        console.warn('Erro ao atualizar conta a receber de parcela cancelada:', e)
      }
    }

    parcelas[idx] = {
      ...parc,
      status: 'cancelada',
      observacao: input.motivo,
    }

    const novoStatusAcordo = calcularStatusAcordo(acordo.status, parcelas)

    const atualizado = await pb.collection('acordos_renegociacao').update<AcordoRenegociacao>(
      acordo.id,
      {
        parcelas_geradas: parcelas,
        status: novoStatusAcordo,
      },
      { expand: 'devedor' },
    )

    await auditService.registrar({
      acao: 'Cancelamento de Parcela de Acordo',
      area: 'Acordos de Renegociação',
      detalhe: `Parcela ${input.parcelaNumero}/${acordo.numero_parcelas} (${parc.identificador_titulo}) do acordo ${acordo.codigo} cancelada. Motivo: ${input.motivo || 'Sem motivo informado'}.`,
    })

    return atualizado
  },

  /**
   * Cancela um acordo por completo
   */
  async cancelarAcordo(id: string, motivo?: string): Promise<AcordoRenegociacao> {
    const acordo = await pb.collection('acordos_renegociacao').getOne<AcordoRenegociacao>(id)
    const parcelas = (acordo.parcelas_geradas || []).map((p) => ({
      ...p,
      status: (p.status === 'paga' ? 'paga' : 'cancelada') as StatusParcelaRenegociacao,
    }))

    const atualizado = await pb.collection('acordos_renegociacao').update<AcordoRenegociacao>(
      id,
      {
        status: 'Cancelado',
        parcelas_geradas: parcelas,
        observacao: motivo
          ? `${acordo.observacao || ''}\n[Cancelado em ${new Date().toLocaleDateString('pt-BR')}]: ${motivo}`.trim()
          : acordo.observacao,
      },
      { expand: 'devedor' },
    )

    await auditService.registrar({
      acao: 'Cancelamento de Acordo',
      area: 'Acordos de Renegociação',
      detalhe: `Acordo ${acordo.codigo} foi cancelado por completo. Motivo: ${motivo || 'Operação manual'}.`,
    })

    return atualizado
  },

  /**
   * Exclui um acordo de renegociação (útil para testes e rollback)
   */
  async excluir(id: string): Promise<void> {
    const acordo = await pb.collection('acordos_renegociacao').getOne<AcordoRenegociacao>(id)
    // Remove parcelas em contas_receber geradas por este acordo se estiverem pendentes
    if (acordo.parcelas_geradas) {
      for (const p of acordo.parcelas_geradas) {
        if (p.conta_receber_id) {
          try {
            await pb.collection('contas_receber').delete(p.conta_receber_id)
          } catch {
            /* intentionally ignored */
          }
        }
      }
    }
    await pb.collection('acordos_renegociacao').delete(id)
  },
}
