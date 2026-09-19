import type {
  ContaReceber,
  ContaPagar,
  ParceiroPrestacaoContas,
  DetalhamentoParceiroCalculado,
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
export function calcularRepasseParceiro(
  parceiro: Pick<
    ParceiroPrestacaoContas,
    'id' | 'nome' | 'percentual' | 'base_calculo' | 'setores' | 'subsetores'
  >,
  receitasMes: ContaReceber[],
  despesasMes: ContaPagar[],
): DetalhamentoParceiroCalculado {
  const setores = (parceiro.setores || []) as Setor[]
  const subsetores = (parceiro.subsetores || []) as string[]
  const baseCalculo = parceiro.base_calculo || 'lucro'
  const percentual = Number(parceiro.percentual || 0)

  // 1. Filtrar receitas válidas do mês
  const receitasFiltradas = receitasMes.filter((r) => {
    // Ignorar vales e adiantamentos
    if (r.origem_vale || r.tipo_lancamento === 'vale_adiantamento' || r.status === 'renegociada') {
      return false
    }
    const sub = extrairSubsetorReceita(r)
    return lancamentoPertenceAoParceiro(r.setor, sub, setores, subsetores)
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
    return lancamentoPertenceAoParceiro(d.setor, sub, setores, subsetores)
  })

  // 3. Somatórios
  const receitasTotal = receitasFiltradas.reduce((acc, r) => acc + Number(r.valor || 0), 0)
  const despesasTotal = despesasFiltradas.reduce((acc, d) => acc + Number(d.valor || 0), 0)
  const lucroCalculado = receitasTotal - despesasTotal

  // 4. Aplicação da base de cálculo
  let baseAplicada = 0
  let valorRepasse = 0
  let lucroNegativo = false

  if (baseCalculo === 'lucro') {
    baseAplicada = lucroCalculado
    if (lucroCalculado <= 0) {
      lucroNegativo = true
      valorRepasse = 0
    } else {
      valorRepasse = (lucroCalculado * percentual) / 100
    }
  } else {
    // Base RECEITA: despesas não entram no cálculo do repasse
    baseAplicada = receitasTotal
    valorRepasse = (receitasTotal * percentual) / 100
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
    quantidadeDespesas: despesasFiltradas.length,
  }
}

/**
 * Calcula o consolidado de todos os parceiros ativos para um determinado mês.
 */
export function calcularFechamentoMensal(
  parceiros: ParceiroPrestacaoContas[],
  receitasMes: ContaReceber[],
  despesasMes: ContaPagar[],
): {
  itens: DetalhamentoParceiroCalculado[]
  totalRepasse: number
  totalReceitasApuradas: number
  totalDespesasApuradas: number
  totalLucroApurado: number
} {
  const parceirosAtivos = parceiros.filter((p) => p.ativo !== false)
  const itens = parceirosAtivos.map((p) => calcularRepasseParceiro(p, receitasMes, despesasMes))

  const totalRepasse = itens.reduce((acc, it) => acc + it.valorRepasse, 0)
  const totalReceitasApuradas = itens.reduce((acc, it) => acc + it.receitasTotal, 0)
  const totalDespesasApuradas = itens.reduce((acc, it) => acc + it.despesasTotal, 0)
  const totalLucroApurado = itens.reduce((acc, it) => acc + it.lucroCalculado, 0)

  return {
    itens,
    totalRepasse: Math.round((totalRepasse + Number.EPSILON) * 100) / 100,
    totalReceitasApuradas: Math.round((totalReceitasApuradas + Number.EPSILON) * 100) / 100,
    totalDespesasApuradas: Math.round((totalDespesasApuradas + Number.EPSILON) * 100) / 100,
    totalLucroApurado: Math.round((totalLucroApurado + Number.EPSILON) * 100) / 100,
  }
}
