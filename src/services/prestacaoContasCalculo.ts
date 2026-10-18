import type {
  ContaReceber,
  ContaPagar,
  ParceiroPrestacaoContas,
  DetalhamentoParceiroCalculado,
  DespesaPrestacaoContas,
  Setor,
} from '@/types/financeiro'

/**
 * Normaliza e extrai o subsetor/origem de uma conta a receber.
 */
export function extrairSubsetorReceita(r: ContaReceber): string {
  if (r.curso && typeof r.curso === 'string' && r.curso.trim()) {
    return r.curso.trim()
  }
  if (r.origem && typeof r.origem === 'string' && r.origem.trim()) {
    return r.origem.trim()
  }
  return ''
}

/**
 * Normaliza e extrai o subsetor/origem de uma conta a pagar.
 */
export function extrairSubsetorDespesa(d: ContaPagar): string {
  if (d.curso && typeof d.curso === 'string' && d.curso.trim()) {
    return d.curso.trim()
  }
  if (d.origem && typeof d.origem === 'string' && d.origem.trim()) {
    return d.origem.trim()
  }
  return ''
}

/**
 * Verifica se um lançamento pertence aos setores e subsetores configurados do parceiro.
 * Se parceiro.subsetores tiver itens, exige que a origem/subsetor ou curso do lançamento bata com um dos itens.
 * Se parceiro.subsetores estiver vazio, inclui tudo do(s) setor(es) configurado(s).
 */
export function lancamentoPertenceAoParceiro(
  setorLancamento: Setor | string,
  subsetorLancamento: string,
  setoresPermitidos: (Setor | string)[],
  subsetoresPermitidos: string[],
): boolean {
  // 1. O setor do lançamento deve estar entre os setores permitidos
  if (!setoresPermitidos || setoresPermitidos.length === 0) {
    return false
  }
  const setorNormalizado = String(setorLancamento).toLowerCase().trim()
  const setorValido = setoresPermitidos.some(
    (s) => String(s).toLowerCase().trim() === setorNormalizado,
  )
  if (!setorValido) {
    return false
  }

  // 2. Se houver subsetores configurados, o subsetor do lançamento deve bater com algum deles
  if (subsetoresPermitidos && subsetoresPermitidos.length > 0) {
    if (!subsetorLancamento || !subsetorLancamento.trim()) {
      return false
    }
    const subLancNormalizado = subsetorLancamento.toLowerCase().trim()
    return subsetoresPermitidos.some((sub) => sub.toLowerCase().trim() === subLancNormalizado)
  }

  // Se não tem filtro específico de subsetor, vale para o setor inteiro
  return true
}

/**
 * Verifica se um lançamento atende ao filtro opcional de setores e subsetores da tela.
 * - Se setoresFiltro estiver vazio: aceita qualquer setor.
 * - Se setoresFiltro tiver itens: o setor do lançamento deve estar na lista.
 * - Se subsetoresFiltro tiver itens: o subsetor/origem do lançamento deve bater com um dos subsetores filtrados.
 *   (Se subsetoresFiltro estiver vazio, não restringe por subsetor).
 */
export function lancamentoAtendeFiltro(
  setorLancamento: Setor | string,
  subsetorLancamento: string,
  setoresFiltro?: (Setor | string)[],
  subsetoresFiltro?: string[],
): boolean {
  // 1. Filtro de setor
  if (setoresFiltro && setoresFiltro.length > 0) {
    const setorNorm = String(setorLancamento || '')
      .toLowerCase()
      .trim()
    const setorValido = setoresFiltro.some((s) => String(s).toLowerCase().trim() === setorNorm)
    if (!setorValido) {
      return false
    }
  }

  // 2. Filtro de subsetor
  if (subsetoresFiltro && subsetoresFiltro.length > 0) {
    const subNorm = String(subsetorLancamento || '')
      .toLowerCase()
      .trim()
    if (!subNorm) {
      return false
    }
    const subValido = subsetoresFiltro.some((sub) => sub.toLowerCase().trim() === subNorm)
    if (!subValido) {
      return false
    }
  }

  return true
}

export interface ResumoSetorCalculado {
  setor: string
  totalReceitas: number
  totalDespesas: number
  saldoLucro: number
  quantidadeReceitas: number
  quantidadeDespesas: number
}

/**
 * Motor de cálculo puro para fechamento de repasse por parceiro.
 *
 * Regras:
 * - Base LUCRO:
 *   receita dos setores/origens vinculados no mês - despesas desses mesmos setores/origens no mês = lucro.
 *   Repasse = lucro * (percentual / 100).
 *   Se lucro <= 0, repasse = 0 (e marca lucroNegativo = true).
 * - Base RECEITA:
 *   Repasse = receita dos setores/origens vinculados no mês * (percentual / 100).
 *   Despesas NÃO são deduzidas e NÃO afetam o cálculo do repasse.
 * - Desconsidera lançamentos de adiantamentos/vales ou renegociações puras.
 */
export interface OpcoesCalculoFechamento {
  filtroSetores?: (Setor | string)[]
  filtroSubsetores?: string[]
  receitasSelecionadasIds?: string[]
  subdivisaoFiltro?: string
  percentuaisCustomizados?: Record<string, number>
  despesasPrestacao?: DespesaPrestacaoContas[]
}

export function calcularRepasseParceiro(
  parceiro: Pick<
    ParceiroPrestacaoContas,
    'id' | 'nome' | 'percentual' | 'base_calculo' | 'setores' | 'subsetores' | 'chave_identificador'
  >,
  receitasMes: ContaReceber[],
  despesasMes: ContaPagar[],
  opcoes?: OpcoesCalculoFechamento,
): DetalhamentoParceiroCalculado {
  const setores = (parceiro.setores || []) as Setor[]
  const subsetores = (parceiro.subsetores || []) as string[]
  const baseCalculo = parceiro.base_calculo || 'lucro'
  const percentual = Number(parceiro.percentual || 0)

  const filtroSetores = opcoes?.filtroSetores
  const filtroSubsetores = opcoes?.filtroSubsetores

  // 1. Filtrar receitas válidas do mês
  const receitasFiltradas = receitasMes.filter((r) => {
    // Ignorar vales e adiantamentos
    if (r.origem_vale || r.tipo_lancamento === 'vale_adiantamento' || r.status === 'renegociada') {
      return false
    }
    const sub = extrairSubsetorReceita(r)
    // Primeiro verifica se pertence às regras cadastradas do parceiro
    if (!lancamentoPertenceAoParceiro(r.setor, sub, setores, subsetores)) {
      return false
    }
    // Segundo verifica se atende ao filtro de visualização da tela
    if (!lancamentoAtendeFiltro(r.setor, sub, filtroSetores, filtroSubsetores)) {
      return false
    }
    // Se foram especificadas receitas selecionadas para este cálculo
    if (opcoes?.receitasSelecionadasIds && !opcoes.receitasSelecionadasIds.includes(r.id)) {
      return false
    }
    // Se foi aplicado filtro de subdivisão/origem (ex: matrículas, mensalidades)
    if (opcoes?.subdivisaoFiltro && opcoes.subdivisaoFiltro !== 'todas') {
      const descNorm = (r.descricao || '').toLowerCase()
      const origNorm = (r.origem || '').toLowerCase()
      if (opcoes.subdivisaoFiltro === 'matriculas') {
        const ehMatricula = descNorm.includes('matr') || origNorm.includes('matr')
        if (!ehMatricula) return false
      } else if (opcoes.subdivisaoFiltro === 'mensalidades') {
        const ehMatricula = descNorm.includes('matr') || origNorm.includes('matr')
        if (ehMatricula) return false
      }
    }
    return true
  })

  // 2. Filtrar despesas válidas do mês
  const despesasFiltradas = despesasMes.filter((d) => {
    // Ignorar vales e adiantamentos
    if (
      d.origem_vale ||
      d.tipo_lancamento === 'vale_adiantamento' ||
      d.tipo_saida === 'vale' ||
      d.tipo_saida === 'adiantamento'
    ) {
      return false
    }
    const sub = extrairSubsetorDespesa(d)
    // Primeiro verifica se pertence às regras cadastradas do parceiro
    if (!lancamentoPertenceAoParceiro(d.setor, sub, setores, subsetores)) {
      return false
    }
    // Segundo verifica se atende ao filtro de visualização da tela
    if (!lancamentoAtendeFiltro(d.setor, sub, filtroSetores, filtroSubsetores)) {
      return false
    }
    return true
  })

  // 3. Somatórios
  const receitasTotal = receitasFiltradas.reduce((acc, r) => acc + Number(r.valor || 0), 0)

  // Despesas lançadas específicas da prestação de contas (ex: guias, taxas, certificado digital)
  const chaveParceiro = (parceiro.nome || '').toLowerCase().trim()
  const parceiroId = parceiro.id || ''
  const chaveIdentificador = (parceiro.chave_identificador || '').toLowerCase().trim()

  const despesasPrestacaoFiltradas = (opcoes?.despesasPrestacao || []).filter((dp) => {
    if (!dp.parceiro && !dp.parceiro_identificador) return true
    if (dp.parceiro && (dp.parceiro === parceiroId || dp.parceiro === chaveParceiro)) return true
    if (
      dp.parceiro_identificador &&
      (dp.parceiro_identificador.toLowerCase() === chaveParceiro ||
        dp.parceiro_identificador.toLowerCase() === chaveIdentificador)
    ) {
      return true
    }
    return false
  })

  const totalDespesasPrestacao = despesasPrestacaoFiltradas.reduce(
    (acc, dp) => acc + Number(dp.valor || 0),
    0,
  )

  // Para base LUCRO (ex: Adão): se houver despesas específicas lançadas na prestação de contas,
  // ou se houver despesas do mês cadastradas no contas_pagar, consolida.
  // No caso específico do Adão com despesas da prestação (guias, taxas, certificado),
  // somam-se as despesas da prestação às despesas dos setores.
  // Respeita valor_pago quando disponível e maior que zero (baixa efetiva), com fallback para valor.
  const somarValorEfetivoDespesa = (d: ContaPagar) => {
    if (d.valor_pago !== undefined && d.valor_pago !== null && Number(d.valor_pago) > 0) {
      return Number(d.valor_pago)
    }
    return Number(d.valor || 0)
  }

  const despesasTotal =
    despesasFiltradas.reduce((acc, d) => acc + somarValorEfetivoDespesa(d), 0) +
    totalDespesasPrestacao
  const lucroCalculado = receitasTotal - despesasTotal

  // 4. Aplicação da base de cálculo
  let baseAplicada = 0
  let valorRepasse = 0
  let lucroNegativo = false

  // Verificar se há percentuais individuais por receita (via percentuais_parceiros ou opcoes.percentuaisCustomizados)
  const itensDetalhados = receitasFiltradas.map((r) => {
    const val = Number(r.valor || 0)
    // Busca percentual específico: 1) em opcoes.percentuaisCustomizados; 2) no r.percentuais_parceiros
    let pct = percentual
    const percsConta = (r.percentuais_parceiros || {}) as Record<string, number>
    if (opcoes?.percentuaisCustomizados && opcoes.percentuaisCustomizados[r.id] !== undefined) {
      pct = Number(opcoes.percentuaisCustomizados[r.id])
    } else if (percsConta[parceiroId] !== undefined) {
      pct = Number(percsConta[parceiroId])
    } else if (percsConta[chaveParceiro] !== undefined) {
      pct = Number(percsConta[chaveParceiro])
    }

    const valorRep = Math.round(((val * pct) / 100 + Number.EPSILON) * 100) / 100
    return {
      contaId: r.id,
      descricao: r.descricao || '',
      setor: r.setor || '',
      origem: extrairSubsetorReceita(r),
      valor: val,
      percentualAplicado: pct,
      valorRepasseCalculado: valorRep,
    }
  })

  const haPercentualIndividual = itensDetalhados.some((it) => it.percentualAplicado !== percentual)

  if (baseCalculo === 'lucro') {
    baseAplicada = lucroCalculado
    if (lucroCalculado <= 0) {
      lucroNegativo = true
      valorRepasse = 0
    } else {
      // Se houver percentuais individuais por receita em base lucro:
      // A taxa média ponderada de percentual das receitas é aplicada sobre o lucro apurado,
      // ou se todas tiverem o mesmo percentual, aplica o percentual padrão sobre o lucro apurado.
      if (haPercentualIndividual && receitasTotal > 0) {
        const somaRepassesIndividuais = itensDetalhados.reduce(
          (acc, it) => acc + it.valorRepasseCalculado,
          0,
        )
        const percentualMedioPonderado = (somaRepassesIndividuais / receitasTotal) * 100
        valorRepasse = (lucroCalculado * percentualMedioPonderado) / 100
      } else {
        valorRepasse = (lucroCalculado * percentual) / 100
      }
    }
  } else {
    // Base RECEITA (ex: Jael): soma individual se houver percentuais individuais ou cálculo direto
    // Despesas NÃO são deduzidas e NÃO afetam o cálculo do repasse
    baseAplicada = receitasTotal
    if (haPercentualIndividual) {
      valorRepasse = itensDetalhados.reduce((acc, it) => acc + it.valorRepasseCalculado, 0)
    } else {
      valorRepasse = (receitasTotal * percentual) / 100
    }
  }

  // Arredondamento padrão para 2 casas decimais
  const valorRepasseArredondado = Math.round((valorRepasse + Number.EPSILON) * 100) / 100

  return {
    parceiroId: parceiro.id || '',
    parceiroNome: parceiro.nome,
    percentual,
    baseCalculo,
    setores,
    subsetores,
    receitasTotal: Math.round((receitasTotal + Number.EPSILON) * 100) / 100,
    despesasTotal: Math.round((despesasTotal + Number.EPSILON) * 100) / 100,
    lucroCalculado: Math.round((lucroCalculado + Number.EPSILON) * 100) / 100,
    baseAplicada: Math.round((baseAplicada + Number.EPSILON) * 100) / 100,
    valorRepasse: valorRepasseArredondado,
    lucroNegativo,
    quantidadeReceitas: receitasFiltradas.length,
    quantidadeDespesas: despesasFiltradas.length + despesasPrestacaoFiltradas.length,
    percentualPorReceitaUtilizado: haPercentualIndividual,
    itensDetalhados,
    despesasLancadas: despesasPrestacaoFiltradas.map((d) => ({
      id: d.id,
      descricao: d.descricao,
      valor: Number(d.valor || 0),
      data: d.data,
      categoria: d.categoria,
      observacao: d.observacao,
    })),
  }
}

/**
 * Calcula o resumo por setor (receita total, despesa total e lucro) cruzando receita e despesa do mesmo setor/subsetor.
 * Considera apenas lançamentos válidos e respeita os filtros aplicados.
 */
export function calcularResumoPorSetor(
  receitasMes: ContaReceber[],
  despesasMes: ContaPagar[],
  opcoes?: OpcoesCalculoFechamento,
): ResumoSetorCalculado[] {
  const filtroSetores = opcoes?.filtroSetores
  const filtroSubsetores = opcoes?.filtroSubsetores

  // Receitas válidas
  const receitasValidas = receitasMes.filter((r) => {
    if (r.origem_vale || r.tipo_lancamento === 'vale_adiantamento' || r.status === 'renegociada') {
      return false
    }
    const sub = extrairSubsetorReceita(r)
    return lancamentoAtendeFiltro(r.setor, sub, filtroSetores, filtroSubsetores)
  })

  // Despesas válidas
  const despesasValidas = despesasMes.filter((d) => {
    if (
      d.origem_vale ||
      d.tipo_lancamento === 'vale_adiantamento' ||
      d.tipo_saida === 'vale' ||
      d.tipo_saida === 'adiantamento'
    ) {
      return false
    }
    const sub = extrairSubsetorDespesa(d)
    return lancamentoAtendeFiltro(d.setor, sub, filtroSetores, filtroSubsetores)
  })

  // Mapear por setor
  const mapa = new Map<
    string,
    {
      totalReceitas: number
      totalDespesas: number
      quantidadeReceitas: number
      quantidadeDespesas: number
    }
  >()

  // Se houver filtroSetores explícito, já inicializa o mapa com esses setores para garantir que apareçam mesmo zerados
  if (filtroSetores && filtroSetores.length > 0) {
    for (const s of filtroSetores) {
      const key = String(s)
      if (!mapa.has(key)) {
        mapa.set(key, {
          totalReceitas: 0,
          totalDespesas: 0,
          quantidadeReceitas: 0,
          quantidadeDespesas: 0,
        })
      }
    }
  }

  for (const r of receitasValidas) {
    const s = String(r.setor || 'outros')
    const atual = mapa.get(s) || {
      totalReceitas: 0,
      totalDespesas: 0,
      quantidadeReceitas: 0,
      quantidadeDespesas: 0,
    }
    atual.totalReceitas += Number(r.valor || 0)
    atual.quantidadeReceitas += 1
    mapa.set(s, atual)
  }

  for (const d of despesasValidas) {
    const s = String(d.setor || 'outros')
    const atual = mapa.get(s) || {
      totalReceitas: 0,
      totalDespesas: 0,
      quantidadeReceitas: 0,
      quantidadeDespesas: 0,
    }
    const valorEfetivo =
      d.valor_pago !== undefined && d.valor_pago !== null && Number(d.valor_pago) > 0
        ? Number(d.valor_pago)
        : Number(d.valor || 0)
    atual.totalDespesas += valorEfetivo
    atual.quantidadeDespesas += 1
    mapa.set(s, atual)
  }

  const resultado: ResumoSetorCalculado[] = []
  mapa.forEach((dados, setor) => {
    const recRound = Math.round((dados.totalReceitas + Number.EPSILON) * 100) / 100
    const despRound = Math.round((dados.totalDespesas + Number.EPSILON) * 100) / 100
    const saldo = Math.round((recRound - despRound + Number.EPSILON) * 100) / 100
    resultado.push({
      setor,
      totalReceitas: recRound,
      totalDespesas: despRound,
      saldoLucro: saldo,
      quantidadeReceitas: dados.quantidadeReceitas,
      quantidadeDespesas: dados.quantidadeDespesas,
    })
  })

  // Ordenar por total de receitas desc
  return resultado.sort((a, b) => b.totalReceitas - a.totalReceitas)
}

/**
 * Calcula o consolidado de todos os parceiros ativos para um determinado mês.
 * Aceita opções de filtro para recalcular ao vivo por setor e subsetor.
 */
export function calcularFechamentoMensal(
  parceiros: ParceiroPrestacaoContas[],
  receitasMes: ContaReceber[],
  despesasMes: ContaPagar[],
  opcoes?: OpcoesCalculoFechamento,
): {
  itens: DetalhamentoParceiroCalculado[]
  totalRepasse: number
  totalReceitasApuradas: number
  totalDespesasApuradas: number
  totalLucroApurado: number
  resumoSetores: ResumoSetorCalculado[]
} {
  const parceirosAtivos = parceiros.filter((p) => p.ativo !== false)
  const itens = parceirosAtivos.map((p) =>
    calcularRepasseParceiro(p, receitasMes, despesasMes, opcoes),
  )

  const totalRepasse = itens.reduce((acc, it) => acc + it.valorRepasse, 0)
  const totalReceitasApuradas = itens.reduce((acc, it) => acc + it.receitasTotal, 0)
  const totalDespesasApuradas = itens.reduce((acc, it) => acc + it.despesasTotal, 0)
  const totalLucroApurado = itens.reduce((acc, it) => acc + it.lucroCalculado, 0)

  const resumoSetores = calcularResumoPorSetor(receitasMes, despesasMes, opcoes)

  return {
    itens,
    totalRepasse: Math.round((totalRepasse + Number.EPSILON) * 100) / 100,
    totalReceitasApuradas: Math.round((totalReceitasApuradas + Number.EPSILON) * 100) / 100,
    totalDespesasApuradas: Math.round((totalDespesasApuradas + Number.EPSILON) * 100) / 100,
    totalLucroApurado: Math.round((totalLucroApurado + Number.EPSILON) * 100) / 100,
    resumoSetores,
  }
}
