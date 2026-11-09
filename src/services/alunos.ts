import pb from '@/lib/pocketbase/client'
import type {
  Aluno,
  Turma,
  FormaPagamentoAluno,
  MeioPagamentoAluno,
  StatusAluno,
  TipoPagamentoReceber,
  ConfiguracoesEmitente,
  ItemHistoricoCondicao,
} from '@/types/financeiro'
import { rotuloCondicao } from '@/types/financeiro'
import {
  parseNomenclaturasConfig,
  parseNomenclaturasMultiConfig,
  obterPrefixoCurso,
  formatarTituloBoletoCompleto,
} from '@/lib/nomenclaturaBoletos'
import { auditService } from '@/services/audit'

export interface AlunoInput {
  nome: string
  cpf?: string
  email?: string
  telefone?: string
  endereco?: string
  turma: string
  forma_pagamento: FormaPagamentoAluno
  meio_pagamento: MeioPagamentoAluno
  valor: number
  numero_parcelas?: number
  data_vencimento?: string
  data_primeira_parcela?: string
  status?: StatusAluno
  // Novos campos cadastrais
  naturalidade?: string
  profissao?: string
  data_nascimento?: string
  estado_civil?: string
  data_ingresso?: string
  menor_ou_dependente?: boolean
  nome_responsavel?: string
  cpf_responsavel?: string
  rg_responsavel?: string
  orgao_expedidor_responsavel?: string
  uf_orgao_responsavel?: string
  telefone_responsavel?: string
  whatsapp_responsavel?: string
  email_responsavel?: string
  endereco_responsavel?: string
  // Pagamento da taxa/matrícula separado do parcelamento do curso
  valor_matricula?: number
  meio_pagamento_matricula?: MeioPagamentoAluno
  data_pagamento_matricula?: string
  matricula_paga?: boolean
  // Configuração personalizada do boleto
  numero_inicial_boleto?: string
  documentos_gerados?: boolean
  data_documentos_gerados?: string
  documentos_lista?: string
}

// Converter meio de pagamento do aluno para o tipo compatível com contas_receber
export function mapearMeioParaTipoPagamento(meio: MeioPagamentoAluno): TipoPagamentoReceber {
  switch (meio) {
    case 'pix':
      return 'pix'
    case 'cartao':
    case 'debito':
      return 'cartao'
    case 'dinheiro':
      return 'dinheiro'
    case 'boleto':
      return 'boleto'
    default:
      return 'pix'
  }
}

// Nome legível do meio de pagamento
export function labelMeioPagamento(meio: MeioPagamentoAluno): string {
  switch (meio) {
    case 'debito':
      return 'Cartão de Débito'
    case 'pix':
      return 'PIX'
    case 'dinheiro':
      return 'Dinheiro'
    case 'cartao':
      return 'Cartão de Crédito'
    case 'boleto':
      return 'Boleto Bancário'
    default:
      return meio
  }
}

// Helper interno para obter o ID da conta do caixa físico ou primeira conta cadastrada
async function obterContaCaixa(): Promise<string | undefined> {
  try {
    const caixa = await pb.collection('contas').getFirstListItem('tipo = "caixa"')
    if (caixa) return caixa.id
  } catch {
    /* intentionally ignored */
  }
  try {
    const primeira = await pb.collection('contas').getFirstListItem('')
    if (primeira) return primeira.id
  } catch {
    /* intentionally ignored */
  }
  return undefined
}

// Regra permanente: quando o aluno é menor de idade ou dependente financeiro, o RESPONSÁVEL
// é o contratante — nome/CPF/telefone/e-mail/endereço dele devem ir para cliente, boletos,
// termos e contas a receber; sem dependente, tudo segue com os dados do próprio aluno.
function isDependenteMatricula(aluno: Aluno): boolean {
  return Boolean(aluno.menor_ou_dependente) && Boolean((aluno.nome_responsavel || '').trim())
}

function obterDadosContratante(aluno: Aluno): {
  nome: string
  cpf: string
  telefone: string
  email: string
  endereco: string
} {
  if (isDependenteMatricula(aluno)) {
    return {
      nome: (aluno.nome_responsavel || '').trim(),
      cpf: aluno.cpf_responsavel || '',
      telefone: aluno.telefone_responsavel || aluno.whatsapp_responsavel || '',
      email: aluno.email_responsavel || '',
      endereco: aluno.endereco_responsavel || '',
    }
  }
  return {
    nome: aluno.nome || '',
    cpf: aluno.cpf || '',
    telefone: aluno.telefone || '',
    email: aluno.email || '',
    endereco: aluno.endereco || '',
  }
}

// Helper exportado para vincular ou buscar cliente PF correspondente ao aluno/contratante
export { isDependenteMatricula, obterDadosContratante, sincronizarCliente }

// Helper para vincular ou buscar cliente PF correspondente ao aluno
async function sincronizarCliente(aluno: Aluno): Promise<string | undefined> {
  try {
    const contratante = obterDadosContratante(aluno)
    const cpfLimpo = (contratante.cpf || '').replace(/\D/g, '')
    // 1. Tentar localizar por CPF (campo cpf ou cpf_cnpj) se houver
    if (cpfLimpo.length === 11) {
      try {
        const achadoPorCpf = await pb
          .collection('clientes')
          .getFirstListItem(
            `cpf ~ "${cpfLimpo}" || cpf_cnpj ~ "${cpfLimpo}" || cpf_cnpj = "${contratante.cpf?.trim()}"`,
          )
        if (achadoPorCpf) {
          // Atualiza dados faltantes se necessário
          const atualizacoes: Record<string, string> = {}
          if (!achadoPorCpf.telefone && contratante.telefone)
            atualizacoes.telefone = contratante.telefone
          if (!achadoPorCpf.email && contratante.email) atualizacoes.email = contratante.email
          if (!achadoPorCpf.cpf && contratante.cpf) atualizacoes.cpf = contratante.cpf
          if (Object.keys(atualizacoes).length > 0) {
            await pb
              .collection('clientes')
              .update(achadoPorCpf.id, atualizacoes)
              .catch(() => {})
          }
          return achadoPorCpf.id
        }
      } catch {
        /* não achou por cpf, continua */
      }
    }

    // 2. Tentar por nome exato (ou formatado)
    if (contratante.nome && contratante.nome.trim()) {
      try {
        const nomeEscapado = contratante.nome.trim().replace(/"/g, '\\"')
        const achadoPorNome = await pb
          .collection('clientes')
          .getFirstListItem(`nome = "${nomeEscapado}"`)
        if (achadoPorNome) {
          const atualizacoes: Record<string, string> = {}
          if (!achadoPorNome.cpf_cnpj && contratante.cpf) atualizacoes.cpf_cnpj = contratante.cpf
          if (!achadoPorNome.cpf && contratante.cpf) atualizacoes.cpf = contratante.cpf
          if (!achadoPorNome.telefone && contratante.telefone)
            atualizacoes.telefone = contratante.telefone
          if (!achadoPorNome.email && contratante.email) atualizacoes.email = contratante.email
          if (Object.keys(atualizacoes).length > 0) {
            await pb
              .collection('clientes')
              .update(achadoPorNome.id, atualizacoes)
              .catch(() => {})
          }
          return achadoPorNome.id
        }
      } catch {
        /* não achou por nome, continua */
      }
    }

    // 3. Se não existir, cadastrar cliente PF correspondente
    const novoCliente = await pb.collection('clientes').create({
      nome: contratante.nome.trim(),
      tipo: 'pf',
      cpf: contratante.cpf || '',
      cpf_cnpj: contratante.cpf || '',
      telefone: contratante.telefone || '',
      whatsapp: contratante.telefone || '',
      email: contratante.email || '',
      endereco: contratante.endereco || '',
      observacao: isDependenteMatricula(aluno)
        ? 'Cadastrado automaticamente via Matrícula de Aluno (responsável financeiro).'
        : 'Cadastrado automaticamente via Matrícula de Aluno.',
    })
    return novoCliente.id
  } catch (err) {
    console.warn('Não foi possível sincronizar o aluno como cliente:', err)
    return undefined
  }
}

/**
 * Condição atual da matrícula: 'menor_dependente' (responsável é o contratante)
 * ou 'maior_independente' (o próprio aluno é o contratante).
 */
export function condicaoAtualMatricula(
  aluno: Pick<Aluno, 'menor_ou_dependente' | 'nome_responsavel'>,
): 'menor_dependente' | 'maior_independente' {
  return aluno.menor_ou_dependente && (aluno.nome_responsavel || '').trim()
    ? 'menor_dependente'
    : 'maior_independente'
}

/**
 * ALTERAR CONDIÇÃO DA MATRÍCULA (maior/independente <-> menor/dependente).
 * Registra a mudança no histórico persistido (alunos.historico_condicao),
 * preserva os dados do responsável (nunca apaga os campos dele) e devolve a
 * matrícula atualizada. Documentos já emitidos não são alterados: apenas a
 * próxima geração usará o contratante novo, pois a geração lê o banco na hora.
 */
export async function alterarCondicaoMatricula(
  alunoId: string,
  novaCondicao: 'menor_dependente' | 'maior_independente',
  usuario?: string,
): Promise<Aluno> {
  const aluno = await pb.collection('alunos').getOne<Aluno>(alunoId, { expand: 'turma' })
  const condicaoAnterior = condicaoAtualMatricula(aluno)
  if (condicaoAnterior === novaCondicao) {
    return aluno
  }

  const responsavelNome = (aluno.nome_responsavel || '').trim()
  if (novaCondicao === 'menor_dependente' && !responsavelNome) {
    throw new Error(
      'Para marcar como menor/dependente, cadastre primeiro os dados do responsável financeiro (contratante) na edição da matrícula.',
    )
  }

  const historicoAtual = Array.isArray(aluno.historico_condicao) ? aluno.historico_condicao : []

  const entrada: ItemHistoricoCondicao = {
    data: new Date().toISOString(),
    de: condicaoAnterior,
    para: novaCondicao,
    contratante_anterior_nome:
      condicaoAnterior === 'menor_dependente' ? responsavelNome : (aluno.nome || '').trim(),
    contratante_anterior_cpf:
      condicaoAnterior === 'menor_dependente' ? aluno.cpf_responsavel || '' : aluno.cpf || '',
    contratante_novo_nome:
      novaCondicao === 'menor_dependente' ? responsavelNome : (aluno.nome || '').trim(),
    contratante_novo_cpf:
      novaCondicao === 'menor_dependente' ? aluno.cpf_responsavel || '' : aluno.cpf || '',
    usuario,
  }

  const atualizado = await pb.collection('alunos').update<Aluno>(
    alunoId,
    {
      menor_ou_dependente: novaCondicao === 'menor_dependente',
      historico_condicao: [...historicoAtual, entrada],
    },
    { expand: 'turma' },
  )

  auditService.registrar({
    acao: 'Alteração de Condição da Matrícula',
    area: 'Alunos & Matrículas',
    detalhe: `Matrícula de "${aluno.nome}" alterada de ${rotuloCondicao(condicaoAnterior)} para ${rotuloCondicao(novaCondicao)}. Contratante passa a ser ${entrada.contratante_novo_nome || '—'}.`,
  })

  return atualizado
}

/**
 * "Aluno passou a ser o contratante" (ex.: completou 18 anos).
 * Desmarca a condição de dependente, PRESERVA todos os dados do responsável
 * nos campos dele (nada é apagado) e registra no histórico o responsável como
 * contratante anterior, para consulta.
 */
export async function alunoPassouSerContratante(alunoId: string, usuario?: string): Promise<Aluno> {
  const aluno = await pb.collection('alunos').getOne<Aluno>(alunoId, { expand: 'turma' })
  if (!condicaoAtualMatricula(aluno).startsWith('menor')) {
    throw new Error('Esta matrícula já está com o aluno como contratante.')
  }

  const responsavelNome = (aluno.nome_responsavel || '').trim()
  const historicoAtual = Array.isArray(aluno.historico_condicao) ? aluno.historico_condicao : []

  const entrada: ItemHistoricoCondicao = {
    data: new Date().toISOString(),
    de: 'menor_dependente',
    para: 'maior_independente',
    contratante_anterior_nome: responsavelNome,
    contratante_anterior_cpf: aluno.cpf_responsavel || '',
    contratante_novo_nome: (aluno.nome || '').trim(),
    contratante_novo_cpf: aluno.cpf || '',
    motivo: 'Aluno passou a ser o contratante (ex.: completou 18 anos)',
    usuario,
  }

  const atualizado = await pb.collection('alunos').update<Aluno>(
    alunoId,
    {
      menor_ou_dependente: false,
      historico_condicao: [...historicoAtual, entrada],
    },
    { expand: 'turma' },
  )

  auditService.registrar({
    acao: 'Aluno passou a ser o contratante',
    area: 'Alunos & Matrículas',
    detalhe: `Matrícula de "${aluno.nome}": ${responsavelNome || 'responsável'} registrado como contratante anterior; aluno passa a ser o contratante.`,
  })

  return atualizado
}

// Helper para calcular datas de parcelas mês a mês a partir da data inicial
export function calcularDatasParcelas(dataInicial: string, numParcelas: number): string[] {
  const [anoStr, mesStr, diaStr] = dataInicial.slice(0, 10).split('-')
  const ano = parseInt(anoStr, 10)
  const mes = parseInt(mesStr, 10) - 1 // 0-indexed
  const dia = parseInt(diaStr, 10)

  const datas: string[] = []

  for (let i = 0; i < numParcelas; i++) {
    // Para cada mês i, calcular o último dia disponível caso o mês tenha menos dias (ex.: dia 31 em fevereiro)
    const targetMonth = mes + i
    const targetDate = new Date(ano, targetMonth, 1)
    const year = targetDate.getFullYear()
    const month = targetDate.getMonth()
    // Último dia daquele mês
    const maxDia = new Date(year, month + 1, 0).getDate()
    const diaReal = Math.min(dia, maxDia)

    const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(diaReal).padStart(2, '0')}`
    datas.push(dStr)
  }

  return datas
}

// Helper para calcular valores das parcelas com absorção de centavos na última parcela
export function calcularValoresParcelas(valorTotal: number, numParcelas: number): number[] {
  if (numParcelas <= 1) return [valorTotal]
  const totalCentavos = Math.round(valorTotal * 100)
  const parcelaBaseCentavos = Math.floor(totalCentavos / numParcelas)
  const restoCentavos = totalCentavos - parcelaBaseCentavos * numParcelas

  const parcelas: number[] = []
  for (let i = 0; i < numParcelas; i++) {
    // Última parcela absorve a diferença de centavos
    const centavos =
      i === numParcelas - 1 ? parcelaBaseCentavos + restoCentavos : parcelaBaseCentavos
    parcelas.push(centavos / 100)
  }
  return parcelas
}

export const alunosService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<Aluno[]> {
    return await pb.collection('alunos').getFullList<Aluno>({
      sort: options?.sort || '-created',
      filter: options?.filter,
      expand: 'turma',
    })
  },

  async obterPorId(id: string): Promise<Aluno> {
    return await pb.collection('alunos').getOne<Aluno>(id, {
      expand: 'turma',
    })
  },

  async criar(data: AlunoInput): Promise<Aluno> {
    const payload = {
      ...data,
      status: (data.status || 'pendente') as StatusAluno,
      numero_parcelas: data.forma_pagamento === 'parcelado' ? Number(data.numero_parcelas || 1) : 1,
      data_vencimento:
        data.forma_pagamento === 'a_vista' && data.data_vencimento
          ? `${data.data_vencimento.slice(0, 10)} 12:00:00.000Z`
          : null,
      data_primeira_parcela:
        data.forma_pagamento === 'parcelado' && data.data_primeira_parcela
          ? `${data.data_primeira_parcela.slice(0, 10)} 12:00:00.000Z`
          : null,
      data_ingresso: data.data_ingresso ? `${data.data_ingresso.slice(0, 10)} 12:00:00.000Z` : null,
    }

    const alunoCriado = await pb.collection('alunos').create<Aluno>(payload, {
      expand: 'turma',
    })
    auditService.registrar({
      acao: 'Cadastro de Aluno',
      area: 'Alunos & Matrículas',
      detalhe: `Aluno(a) "${alunoCriado.nome}" cadastrado(a) com sucesso.`,
    })
    return alunoCriado
  },

  /**
   * Helper para localizar ou criar turma padrão para um curso do catálogo
   */
  async obterOuCriarTurmaParaCurso(
    cursoNome: string,
    tipo: 'curso' | 'treinamento',
  ): Promise<Turma> {
    const nomeNorm = cursoNome.trim()
    try {
      const encontrada = await pb
        .collection('turmas')
        .getFirstListItem<Turma>(
          `curso = "${nomeNorm.replace(/"/g, '\\"')}" || nome = "${nomeNorm.replace(/"/g, '\\"')}"`,
        )
      if (encontrada) return encontrada
    } catch {
      /* não achou, cria */
    }

    // Criar turma para o curso do catálogo
    const nova = await pb.collection('turmas').create<Turma>({
      nome: `Turma ${nomeNorm}`,
      tipo: tipo,
      curso: nomeNorm,
      ativa: true,
    })
    return nova
  },

  async atualizar(id: string, data: Partial<AlunoInput>): Promise<Aluno> {
    const payload: Record<string, unknown> = { ...data }
    if (data.forma_pagamento === 'a_vista') {
      payload.numero_parcelas = 1
      if (data.data_vencimento) {
        payload.data_vencimento = `${data.data_vencimento.slice(0, 10)} 12:00:00.000Z`
      }
      payload.data_primeira_parcela = null
    } else if (data.forma_pagamento === 'parcelado') {
      if (data.data_primeira_parcela) {
        payload.data_primeira_parcela = `${data.data_primeira_parcela.slice(0, 10)} 12:00:00.000Z`
      }
      payload.data_vencimento = null
    }

    if (data.data_ingresso !== undefined) {
      payload.data_ingresso = data.data_ingresso
        ? `${data.data_ingresso.slice(0, 10)} 12:00:00.000Z`
        : null
    }

    const alunoAtualizado = await pb.collection('alunos').update<Aluno>(id, payload, {
      expand: 'turma',
    })
    auditService.registrar({
      acao: 'Edição de Aluno',
      area: 'Alunos & Matrículas',
      detalhe: `Dados do aluno(a) "${alunoAtualizado.nome}" atualizados.`,
    })
    return alunoAtualizado
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('alunos').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Aluno',
      area: 'Alunos & Matrículas',
      detalhe: `Registro do aluno ID ${id} foi excluído.`,
    })
    return result
  },

  /**
   * CONFIRMAR MATRÍCULA
   * Regras de negócio estritas:
   * 1. Aluno passa a ter status 'matriculado'.
   * 2. Proteção contra confirmação duplicada (lançamentos duplicados).
   * 3. Sincroniza aluno como cliente da empresa (PF) para consistência no Contas a Receber.
   * 4. À VISTA:
   *    - Gera UMA conta a receber recebida (setor: 'cursos_treinamentos', curso/origem, cliente, valor, tipo_pagamento, vencimento/recebimento).
   *    - No caso de dinheiro ou conta caixa padrão, registra também a entrada no caixa no mesmo momento com a descrição completa:
   *      "Matrícula à vista — Aluno: {aluno}, Turma: {turma}, Curso: {curso}, Meio: {meio}"
   * 5. PARCELADO:
   *    - Gera UMA conta a receber POR PARCELA, com vencimentos mês a mês a partir da primeira parcela.
   *    - Descrição: "Parcela X/N — Aluno: {aluno}, Turma: {turma}, {curso} (Meio: {meio})"
   *    - Status: 'pendente' (SEM entrada no caixa imediata; caixa entra quando a parcela for paga).
   */
  async confirmarMatricula(alunoId: string): Promise<{
    aluno: Aluno
    contasReceberCriadas: number
    entradaCaixaRegistrada: boolean
  }> {
    const aluno = await pb.collection('alunos').getOne<Aluno>(alunoId, {
      expand: 'turma',
    })

    if (aluno.status === 'matriculado') {
      throw new Error('A matrícula deste aluno já foi confirmada anteriormente.')
    }

    const turmaNome = aluno.expand?.turma?.nome || 'Turma não especificada'
    const turmaCurso = aluno.expand?.turma?.curso || 'Cursos e Treinamentos'
    const turmaTipoLabel = aluno.expand?.turma?.tipo === 'treinamento' ? 'Treinamento' : 'Curso'
    const meioLabel = labelMeioPagamento(aluno.meio_pagamento)
    const tipoPagamentoReceber = mapearMeioParaTipoPagamento(aluno.meio_pagamento)

    // Obter mapa de nomenclaturas configuradas
    let prefixoCurso = 'BOL'
    try {
      const cfg = await pb.collection('configuracoes_emitente').getList<ConfiguracoesEmitente>(1, 1)
      const map = parseNomenclaturasMultiConfig(cfg.items[0]?.nomenclaturas_boletos_cursos)
      prefixoCurso = obterPrefixoCurso(turmaCurso, map)
    } catch {
      prefixoCurso = obterPrefixoCurso(turmaCurso)
    }

    // Sincronizar cliente PF (contratante = responsável quando aluno menor/dependente)
    const clienteId = await sincronizarCliente(aluno)
    const nomeContratante = obterDadosContratante(aluno).nome || aluno.nome

    // Obter conta caixa destino para recebimento à vista
    const contaCaixaId = await obterContaCaixa()

    let contasCriadas = 0
    let entradaCaixa = false

    // 1. LANÇAMENTO DO PAGAMENTO DA MATRÍCULA SEPARADO (se houver valor de matrícula > 0)
    const valorMatricula = Number(aluno.valor_matricula || 0)
    if (valorMatricula > 0) {
      const meioMatricula = aluno.meio_pagamento_matricula || 'pix'
      const tipoMeioMatricula = mapearMeioParaTipoPagamento(meioMatricula)
      const dataMatriculaStr = aluno.data_pagamento_matricula
        ? aluno.data_pagamento_matricula.slice(0, 10)
        : new Date().toISOString().slice(0, 10)
      const dataMatriculaIso = `${dataMatriculaStr} 12:00:00.000Z`
      const meioMatriculaLabel = labelMeioPagamento(meioMatricula)

      const statusMatricula = aluno.matricula_paga ? 'recebido' : 'pendente'
      const contaDestino = aluno.matricula_paga ? contaCaixaId || null : null

      await pb.collection('contas_receber').create({
        descricao: `Taxa de Matrícula — ${nomeContratante} | Turma: ${turmaNome} | ${turmaTipoLabel}: ${turmaCurso} (Meio: ${meioMatriculaLabel})`,
        setor: 'cursos_treinamentos',
        origem: turmaCurso,
        curso: turmaCurso,
        cliente: clienteId || null,
        valor: valorMatricula,
        data_vencimento: dataMatriculaIso,
        status: statusMatricula,
        data_recebimento: statusMatricula === 'recebido' ? dataMatriculaIso : null,
        tipo_pagamento: tipoMeioMatricula,
        conta: contaDestino,
        conciliado: statusMatricula === 'recebido',
        data_conciliacao: statusMatricula === 'recebido' ? dataMatriculaIso : null,
        origem_vale: '',
        tipo_lancamento: 'taxa_matricula',
      })
      contasCriadas++
      if (statusMatricula === 'recebido') {
        entradaCaixa = true
      }
    }

    // 2. LANÇAMENTO DO CURSO (À VISTA OU PARCELADO)
    if (aluno.forma_pagamento === 'a_vista') {
      const dataVenc = aluno.data_vencimento
        ? aluno.data_vencimento.slice(0, 10)
        : new Date().toISOString().slice(0, 10)
      const dataIso = `${dataVenc} 12:00:00.000Z`

      const descricao = `Curso à vista — ${nomeContratante} | Turma: ${turmaNome} | ${turmaTipoLabel}: ${turmaCurso} | Meio: ${meioLabel}`

      // Gera UMA conta a receber marcada como RECEBIDA com a conta de caixa associada
      await pb.collection('contas_receber').create({
        descricao,
        setor: 'cursos_treinamentos',
        origem: turmaCurso,
        curso: turmaCurso,
        cliente: clienteId || null,
        valor: aluno.valor,
        data_vencimento: dataIso,
        status: 'recebido',
        data_recebimento: dataIso,
        tipo_pagamento: tipoPagamentoReceber,
        conta: contaCaixaId || null,
        conciliado: true,
        data_conciliacao: dataIso,
        origem_vale: '',
        tipo_lancamento: 'curso_a_vista',
      })

      contasCriadas++
      entradaCaixa = true
    } else {
      // PARCELADO (mensalidades do curso):
      const numParcelas =
        aluno.numero_parcelas && aluno.numero_parcelas > 1 ? aluno.numero_parcelas : 2
      const dataPrimeira = aluno.data_primeira_parcela
        ? aluno.data_primeira_parcela.slice(0, 10)
        : new Date().toISOString().slice(0, 10)

      const datas = calcularDatasParcelas(dataPrimeira, numParcelas)
      const valores = calcularValoresParcelas(aluno.valor, numParcelas)

      for (let i = 0; i < numParcelas; i++) {
        const parcelaNum = i + 1
        const dataVencIso = `${datas[i]} 12:00:00.000Z`
        const valorParcela = valores[i]

        // Identificador do título do boleto se houver número inicial ou meio boleto
        let identificadorTitulo = ''
        if (aluno.meio_pagamento === 'boleto' && aluno.numero_inicial_boleto) {
          identificadorTitulo = formatarTituloBoletoCompleto(
            prefixoCurso,
            aluno.numero_inicial_boleto,
            i,
          )
        }

        const sufixoTitulo = identificadorTitulo ? ` | Título: ${identificadorTitulo}` : ''
        const descricao = `Parcela ${parcelaNum}/${numParcelas} — ${nomeContratante} | Turma: ${turmaNome} | ${turmaTipoLabel}: ${turmaCurso} (Meio: ${meioLabel})${sufixoTitulo}`

        // Gera UMA conta a receber POR PARCELA, status 'pendente', SEM entrada no caixa imediata
        await pb.collection('contas_receber').create({
          descricao,
          setor: 'cursos_treinamentos',
          origem: turmaCurso,
          curso: turmaCurso,
          cliente: clienteId || null,
          valor: valorParcela,
          data_vencimento: dataVencIso,
          status: 'pendente',
          tipo_pagamento: tipoPagamentoReceber,
          conta: null,
          conciliado: false,
          origem_vale: '',
          tipo_lancamento: `curso_parcelado_${parcelaNum}_${numParcelas}`,
          identificador_titulo: identificadorTitulo || undefined,
        })
        contasCriadas++
      }
    }

    // Atualiza status do aluno para 'matriculado' com marcação dos documentos gerados
    const documentosLista =
      aluno.meio_pagamento === 'boleto'
        ? 'Ficha Cadastral, Termo de Boletos Bancários e Contrato de Prestação de Serviços'
        : 'Ficha Cadastral e Contrato de Prestação de Serviços'

    const alunoAtualizado = await pb.collection('alunos').update<Aluno>(
      aluno.id,
      {
        status: 'matriculado',
        documentos_gerados: true,
        data_documentos_gerados: new Date().toISOString(),
        documentos_lista: documentosLista,
      },
      {
        expand: 'turma',
      },
    )

    auditService.registrar({
      acao: 'Confirmação de Matrícula',
      area: 'Alunos & Matrículas',
      detalhe: `Matrícula do aluno "${alunoAtualizado.nome}" confirmada. Gerados ${contasCriadas} títulos a receber.`,
    })

    return {
      aluno: alunoAtualizado,
      contasReceberCriadas: contasCriadas,
      entradaCaixaRegistrada: entradaCaixa,
    }
  },
}
