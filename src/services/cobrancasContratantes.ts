import pb from '@/lib/pocketbase/client'
import type { Aluno, ContaReceber, Cliente } from '@/types/financeiro'
import { isDependenteMatricula, obterDadosContratante } from '@/services/alunos'

export interface AlunoBeneficiarioResumo {
  id: string
  nome: string
  cpf?: string
  turmaNome?: string
  cursoNome?: string
  menorOuDependente: boolean
  nomeResponsavel?: string
  statusMatricula?: string
}

export interface CobrancaItemContratante {
  conta: ContaReceber
  alunoId?: string
  alunoNome?: string
  cursoNome?: string
  turmaNome?: string
  beneficiarioRotulo: string
  isVencida: boolean
  diasAtraso: number
  saldoEfetivo: number
  valorPagoEfetivo: number
}

export interface GrupoContratante {
  chave: string // identificador único do agrupador (cpf limpo ou nome normalizado)
  nomeContratante: string
  cpfContratante: string
  telefoneContratante: string
  emailContratante: string
  enderecoContratante: string
  tipoContratante: 'responsavel' | 'proprio_aluno'
  clienteId?: string
  clienteObj?: Cliente | null
  alunos: AlunoBeneficiarioResumo[]
  totalAlunosVinculados: number
  cobrancas: CobrancaItemContratante[]
  // Métricas agregadas
  totalEmAberto: number
  totalVencido: number
  totalPagoPeriodo: number
  totalGeral: number
  qtdTitulosEmAberto: number
  qtdTitulosVencidos: number
  qtdTitulosPagos: number
}

export interface FiltrosCobrancasContratante {
  busca?: string
  situacao?: 'todas' | 'em_aberto' | 'vencidas' | 'pagas'
  dataInicio?: string // YYYY-MM-DD
  dataFim?: string // YYYY-MM-DD
}

export interface MetricasGeraisContratantes {
  totalContratantes: number
  totalAlunosAtendidos: number
  totalEmAbertoGeral: number
  totalVencidoGeral: number
  totalPagoGeral: number
  contratantesComAtraso: number
}

/**
 * Normaliza string para chave de agrupamento case/espaço insensível
 */
export function normalizarChave(str?: string): string {
  if (!str) return ''
  return str
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
}

export function limparCpf(cpf?: string): string {
  if (!cpf) return ''
  return cpf.replace(/\D/g, '')
}

/**
 * Determina se a conta é vencida (vencimento já passou e possui saldo restante > 0 e status pendente)
 */
export function verificarContaVencida(
  dataVencimento?: string,
  dataBase: Date = new Date(),
): { isVencida: boolean; diasAtraso: number } {
  if (!dataVencimento) return { isVencida: false, diasAtraso: 0 }
  const hoje = new Date(dataBase)
  hoje.setHours(0, 0, 0, 0)

  const [ano, mes, dia] = dataVencimento.split('T')[0].split('-').map(Number)
  if (!ano) return { isVencida: false, diasAtraso: 0 }
  const venc = new Date(ano, (mes || 1) - 1, dia || 1)
  venc.setHours(0, 0, 0, 0)

  const diffMs = hoje.getTime() - venc.getTime()
  const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24))

  return {
    isVencida: diffDias > 0,
    diasAtraso: Math.max(0, diffDias),
  }
}

/**
 * Calcula saldo restante real de uma conta a receber, seguindo a regra
 * adotada no sistema financeiro e dashboard executivo.
 */
export function calcularSaldoRestanteReal(c: ContaReceber): number {
  if (c.status === 'recebido') return 0
  if (c.status === 'renegociada') return 0

  if (c.saldo_restante !== undefined && c.saldo_restante !== null) {
    const s = Number(c.saldo_restante)
    if (s > 0) return s
    // Se saldo_restante === 0 mas total_recebido === 0 e valor_recebido === 0,
    // verifica se é dívida importada ou pendente sem baixa registrada
    const rec = Number(c.total_recebido || c.valor_recebido || 0)
    if (rec === 0 && Number(c.valor || 0) > 0) {
      return Number(c.valor || 0)
    }
    return s
  }

  return Number(c.valor || 0)
}

/**
 * Calcula valor pago de uma conta a receber
 */
export function calcularValorPagoReal(c: ContaReceber): number {
  if (c.status === 'recebido') {
    return Number(c.total_recebido || c.valor_recebido || c.valor || 0)
  }
  return Number(c.total_recebido || c.valor_recebido || 0)
}

/**
 * Identifica se uma conta está em aberto segundo os critérios do painel:
 * status pendente com saldo_restante > 0, ignorando quitados e renegociados.
 */
export function isContaEmAberto(c: ContaReceber): boolean {
  if (c.status === 'recebido' || c.status === 'renegociada') return false
  return calcularSaldoRestanteReal(c) > 0
}

/**
 * Agrupa cobranças e alunos por contratante responsável financeiro.
 *
 * Regras:
 * - Para menor_ou_dependente=true e nome_responsavel preenchido, o contratante é o responsável.
 * - Para maior/independente, o contratante é o próprio aluno.
 * - Se um responsável tiver 2+ alunos vinculados (ou mesmo CPF/nome), eles aparecem agrupados sob o mesmo contratante.
 * - As cobranças são associadas ao contratante via vínculo com cliente (clienteId) ou por correspondência de CPF/Nome
 *   na descrição ou dados da conta.
 */
export function agruparPorContratante(
  alunos: Aluno[],
  contasReceber: ContaReceber[],
  clientes: Cliente[] = [],
  filtros?: FiltrosCobrancasContratante,
  dataBase: Date = new Date(),
): {
  grupos: GrupoContratante[]
  metricas: MetricasGeraisContratantes
} {
  // Map de clientes por ID e por CPF
  const clientesPorId = new Map<string, Cliente>()
  const clientesPorCpf = new Map<string, Cliente>()
  const clientesPorNome = new Map<string, Cliente>()

  for (const cli of clientes) {
    if (cli.id) clientesPorId.set(cli.id, cli)
    const cpfLimpo = limparCpf(cli.cpf || cli.cpf_cnpj)
    if (cpfLimpo.length === 11) clientesPorCpf.set(cpfLimpo, cli)
    const nomeNorm = normalizarChave(cli.nome)
    if (nomeNorm) clientesPorNome.set(nomeNorm, cli)
  }

  // Mapa de grupos por chave única (cpf limpo do contratante ou nome normalizado)
  const gruposMap = new Map<string, GrupoContratante>()

  // 1. Processar cada aluno e registrar o contratante e beneficiário
  for (const aluno of alunos) {
    const isDep = isDependenteMatricula(aluno)
    const dadosContratante = obterDadosContratante(aluno)

    const cpfContratanteLimpo = limparCpf(dadosContratante.cpf)
    const nomeContratanteNorm = normalizarChave(dadosContratante.nome)

    // Chave única do agrupamento
    const chave =
      cpfContratanteLimpo.length === 11
        ? `cpf_${cpfContratanteLimpo}`
        : `nome_${nomeContratanteNorm || aluno.id}`

    let grupo = gruposMap.get(chave)
    if (!grupo) {
      // Tentar associar cliente cadastrado
      let clienteEncontrado: Cliente | null = null
      if (cpfContratanteLimpo.length === 11 && clientesPorCpf.has(cpfContratanteLimpo)) {
        clienteEncontrado = clientesPorCpf.get(cpfContratanteLimpo) || null
      } else if (nomeContratanteNorm && clientesPorNome.has(nomeContratanteNorm)) {
        clienteEncontrado = clientesPorNome.get(nomeContratanteNorm) || null
      }

      grupo = {
        chave,
        nomeContratante:
          dadosContratante.nome ||
          (isDep ? aluno.nome_responsavel || '' : aluno.nome) ||
          'Sem Nome',
        cpfContratante: dadosContratante.cpf || '',
        telefoneContratante: dadosContratante.telefone || '',
        emailContratante: dadosContratante.email || '',
        enderecoContratante: dadosContratante.endereco || '',
        tipoContratante: isDep ? 'responsavel' : 'proprio_aluno',
        clienteId: clienteEncontrado?.id,
        clienteObj: clienteEncontrado,
        alunos: [],
        totalAlunosVinculados: 0,
        cobrancas: [],
        totalEmAberto: 0,
        totalVencido: 0,
        totalPagoPeriodo: 0,
        totalGeral: 0,
        qtdTitulosEmAberto: 0,
        qtdTitulosVencidos: 0,
        qtdTitulosPagos: 0,
      }
      gruposMap.set(chave, grupo)
    }

    // Se o contratante em algum momento atua como responsável de dependente, atualiza o tipo
    if (isDep) {
      grupo.tipoContratante = 'responsavel'
      if (!grupo.telefoneContratante && dadosContratante.telefone) {
        grupo.telefoneContratante = dadosContratante.telefone
      }
      if (!grupo.emailContratante && dadosContratante.email) {
        grupo.emailContratante = dadosContratante.email
      }
      if (!grupo.enderecoContratante && dadosContratante.endereco) {
        grupo.enderecoContratante = dadosContratante.endereco
      }
    }

    // Registrar o aluno beneficiário (evitando duplicar se o mesmo aluno for listado duas vezes)
    const jaExiste = grupo.alunos.some((a) => a.id === aluno.id)
    if (!jaExiste) {
      grupo.alunos.push({
        id: aluno.id,
        nome: aluno.nome,
        cpf: aluno.cpf,
        turmaNome: aluno.expand?.turma?.nome,
        cursoNome: aluno.expand?.turma?.curso,
        menorOuDependente: isDep,
        nomeResponsavel: aluno.nome_responsavel,
        statusMatricula: aluno.status,
      })
      grupo.totalAlunosVinculados = grupo.alunos.length
    }
  }

  // Helper para localizar grupo pelo clienteId, pelo CPF ou pelo nome do contratante/aluno
  function localizarGrupoParaConta(conta: ContaReceber): {
    grupo: GrupoContratante | null
    alunoIdentificado: Aluno | null
  } {
    // 1. Tentar por cliente direto
    if (conta.cliente) {
      for (const g of gruposMap.values()) {
        if (g.clienteId && g.clienteId === conta.cliente) {
          // Achar qual aluno deste grupo bate melhor com a descrição
          const descNorm = normalizarChave(conta.descricao)
          const aluno = g.alunos.find((a) => descNorm.includes(normalizarChave(a.nome)))
          return {
            grupo: g,
            alunoIdentificado: aluno ? alunos.find((al) => al.id === aluno.id) || null : null,
          }
        }
      }

      // Se o cliente existe no mapa de clientes mas o grupo ainda não tem clienteId setado
      const cli = clientesPorId.get(conta.cliente)
      if (cli) {
        const cpfCli = limparCpf(cli.cpf || cli.cpf_cnpj)
        const nomeCli = normalizarChave(cli.nome)
        for (const g of gruposMap.values()) {
          const gCpf = limparCpf(g.cpfContratante)
          const gNome = normalizarChave(g.nomeContratante)
          if ((cpfCli.length === 11 && cpfCli === gCpf) || (nomeCli && nomeCli === gNome)) {
            g.clienteId = cli.id
            g.clienteObj = cli
            const descNorm = normalizarChave(conta.descricao)
            const aluno = g.alunos.find((a) => descNorm.includes(normalizarChave(a.nome)))
            return {
              grupo: g,
              alunoIdentificado: aluno ? alunos.find((al) => al.id === aluno.id) || null : null,
            }
          }
        }
      }
    }

    // 2. Tentar por menção de nome de responsável ou aluno na descrição da conta
    const descNorm = normalizarChave(conta.descricao)
    if (descNorm) {
      // Primeiro tenta encontrar contratante/responsável mencionado na descrição
      for (const g of gruposMap.values()) {
        const gNome = normalizarChave(g.nomeContratante)
        if (gNome && gNome.length >= 4 && descNorm.includes(gNome)) {
          const aluno = g.alunos.find((a) => descNorm.includes(normalizarChave(a.nome)))
          return {
            grupo: g,
            alunoIdentificado: aluno ? alunos.find((al) => al.id === aluno.id) || null : null,
          }
        }
      }

      // Depois tenta encontrar aluno mencionado na descrição
      for (const g of gruposMap.values()) {
        for (const al of g.alunos) {
          const alNome = normalizarChave(al.nome)
          if (alNome && alNome.length >= 4 && descNorm.includes(alNome)) {
            return {
              grupo: g,
              alunoIdentificado: alunos.find((a) => a.id === al.id) || null,
            }
          }
        }
      }
    }

    return { grupo: null, alunoIdentificado: null }
  }

  // 2. Associar as contas a receber aos grupos de contratantes
  for (const conta of contasReceber) {
    const { grupo, alunoIdentificado } = localizarGrupoParaConta(conta)
    if (!grupo) continue

    const urgencia = verificarContaVencida(conta.data_vencimento, dataBase)
    const saldoEfetivo = calcularSaldoRestanteReal(conta)
    const valorPagoEfetivo = calcularValorPagoReal(conta)
    const isVencida = urgencia.isVencida && isContaEmAberto(conta)

    // Se identificou aluno específico, usa dados dele; caso contrário, se o grupo tiver só 1 aluno, vincula a ele
    const alunoVinculado =
      alunoIdentificado ||
      (grupo.alunos.length === 1 ? alunos.find((a) => a.id === grupo.alunos[0].id) : null)

    const beneficiarioRotulo = alunoVinculado
      ? alunoVinculado.nome
      : grupo.alunos.length === 1
        ? grupo.alunos[0].nome
        : 'Aluno do Responsável'

    const cobrancaItem: CobrancaItemContratante = {
      conta,
      alunoId: alunoVinculado?.id,
      alunoNome:
        alunoVinculado?.nome || (grupo.alunos.length === 1 ? grupo.alunos[0].nome : undefined),
      cursoNome: alunoVinculado?.expand?.turma?.curso || (conta.curso as string | undefined),
      turmaNome: alunoVinculado?.expand?.turma?.nome,
      beneficiarioRotulo,
      isVencida,
      diasAtraso: urgencia.diasAtraso,
      saldoEfetivo,
      valorPagoEfetivo,
    }

    grupo.cobrancas.push(cobrancaItem)
  }

  // 3. Aplicar filtros e calcular os totais por grupo
  const gruposFiltrados: GrupoContratante[] = []

  const termoBusca = filtros?.busca ? normalizarChave(filtros.busca) : ''
  const situacaoFiltro = filtros?.situacao || 'todas'
  const dataIniFiltro = filtros?.dataInicio ? filtros.dataInicio.slice(0, 10) : ''
  const dataFimFiltro = filtros?.dataFim ? filtros.dataFim.slice(0, 10) : ''

  for (const grupo of gruposMap.values()) {
    // Filtragem de busca: localiza por responsável OU por qualquer um dos alunos vinculados OU CPF
    if (termoBusca) {
      const nomeContrNorm = normalizarChave(grupo.nomeContratante)
      const cpfLimpo = limparCpf(grupo.cpfContratante)
      const bateuContratante = nomeContrNorm.includes(termoBusca) || cpfLimpo.includes(termoBusca)

      const bateuAlgumAluno = grupo.alunos.some((a) => {
        const nomeAlNorm = normalizarChave(a.nome)
        const cpfAlLimpo = limparCpf(a.cpf)
        return nomeAlNorm.includes(termoBusca) || cpfAlLimpo.includes(termoBusca)
      })

      if (!bateuContratante && !bateuAlgumAluno) {
        continue
      }
    }

    // Filtragem das cobranças por data e situação (se aplicável ao período)
    const cobrancasDoGrupo = grupo.cobrancas.filter((item) => {
      const c = item.conta
      const dataVenc = c.data_vencimento ? c.data_vencimento.slice(0, 10) : ''
      const dataRec = c.data_recebimento ? c.data_recebimento.slice(0, 10) : ''
      const dataRef = c.status === 'recebido' && dataRec ? dataRec : dataVenc

      if (dataIniFiltro && dataRef && dataRef < dataIniFiltro) return false
      if (dataFimFiltro && dataRef && dataRef > dataFimFiltro) return false

      if (situacaoFiltro === 'em_aberto') {
        return isContaEmAberto(c)
      }
      if (situacaoFiltro === 'vencidas') {
        return item.isVencida
      }
      if (situacaoFiltro === 'pagas') {
        return c.status === 'recebido' || item.valorPagoEfetivo > 0
      }

      return true
    })

    // Se houver filtro de situação e o contratante não tiver cobranças correspondentes, podemos pular
    if (situacaoFiltro !== 'todas' && cobrancasDoGrupo.length === 0) {
      continue
    }

    // Calcular métricas agregadas deste contratante considerando as cobranças filtradas
    // (ou todas se não houver filtro de período/situação)
    let totalEmAberto = 0
    let totalVencido = 0
    let totalPago = 0
    let totalGeral = 0
    let qtdAberto = 0
    let qtdVencidos = 0
    let qtdPagos = 0

    for (const item of cobrancasDoGrupo) {
      const valorBase = Number(item.conta.valor || 0)
      totalGeral += valorBase

      if (isContaEmAberto(item.conta)) {
        totalEmAberto += item.saldoEfetivo
        qtdAberto++
      }

      if (item.isVencida) {
        totalVencido += item.saldoEfetivo
        qtdVencidos++
      }

      if (item.conta.status === 'recebido' || item.valorPagoEfetivo > 0) {
        totalPago += item.valorPagoEfetivo
        qtdPagos++
      }
    }

    grupo.cobrancas = cobrancasDoGrupo.sort((a, b) => {
      const vA = a.conta.data_vencimento || ''
      const vB = b.conta.data_vencimento || ''
      return vA.localeCompare(vB)
    })

    grupo.totalEmAberto = Number(totalEmAberto.toFixed(2))
    grupo.totalVencido = Number(totalVencido.toFixed(2))
    grupo.totalPagoPeriodo = Number(totalPago.toFixed(2))
    grupo.totalGeral = Number(totalGeral.toFixed(2))
    grupo.qtdTitulosEmAberto = qtdAberto
    grupo.qtdTitulosVencidos = qtdVencidos
    grupo.qtdTitulosPagos = qtdPagos

    gruposFiltrados.push(grupo)
  }

  // Ordenar grupos: primeiro os com mais pendências vencidas, depois em aberto, depois nome
  gruposFiltrados.sort((a, b) => {
    if (b.totalVencido !== a.totalVencido) return b.totalVencido - a.totalVencido
    if (b.totalEmAberto !== a.totalEmAberto) return b.totalEmAberto - a.totalEmAberto
    return a.nomeContratante.localeCompare(b.nomeContratante, 'pt-BR')
  })

  // 4. Métricas consolidadas gerais
  let totalEmAbertoGeral = 0
  let totalVencidoGeral = 0
  let totalPagoGeral = 0
  let contratantesComAtraso = 0
  const alunosAtendidosSet = new Set<string>()

  for (const g of gruposFiltrados) {
    totalEmAbertoGeral += g.totalEmAberto
    totalVencidoGeral += g.totalVencido
    totalPagoGeral += g.totalPagoPeriodo
    if (g.totalVencido > 0) {
      contratantesComAtraso++
    }
    for (const al of g.alunos) {
      alunosAtendidosSet.add(al.id)
    }
  }

  return {
    grupos: gruposFiltrados,
    metricas: {
      totalContratantes: gruposFiltrados.length,
      totalAlunosAtendidos: alunosAtendidosSet.size,
      totalEmAbertoGeral: Number(totalEmAbertoGeral.toFixed(2)),
      totalVencidoGeral: Number(totalVencidoGeral.toFixed(2)),
      totalPagoGeral: Number(totalPagoGeral.toFixed(2)),
      contratantesComAtraso,
    },
  }
}

/**
 * Carrega todos os dados do PocketBase necessários para alimentar a visão de contratantes
 */
export async function carregarDadosCobrancasContratantes(): Promise<{
  alunos: Aluno[]
  contasReceber: ContaReceber[]
  clientes: Cliente[]
}> {
  const [alunosRes, contasRes, clientesRes] = await Promise.all([
    pb.collection('alunos').getFullList<Aluno>({
      expand: 'turma',
      sort: 'nome',
    }),
    pb.collection('contas_receber').getFullList<ContaReceber>({
      filter:
        "setor = 'cursos_treinamentos' || origem ~ 'Curso' || origem ~ 'Treinamento' || curso != ''",
      sort: '-data_vencimento',
    }),
    pb.collection('clientes').getFullList<Cliente>({
      sort: 'nome',
    }),
  ])

  return {
    alunos: alunosRes,
    contasReceber: contasRes,
    clientes: clientesRes,
  }
}
