import pb from '@/lib/pocketbase/client'
import type { Devedor, TipoDevedor, SetorDevedor, StatusDevedor } from '@/types/financeiro'
import { auditService } from '@/services/audit'

export interface DevedorInput {
  nome: string
  tipo: TipoDevedor
  cpf_cnpj?: string
  telefone?: string
  whatsapp?: string
  consentimento_whatsapp?: boolean
  email?: string
  setor: SetorDevedor
  centro_custo?: string
  descricao_divida?: string
  valor_total: number
  valor_em_aberto: number
  parcelas_em_aberto?: number
  data_vencimento?: string
  status: StatusDevedor
  observacao?: string
  origem_referencia_id?: string
  origem_tipo?: string
}

// Cache em memória de curto prazo (60 segundos) com invalidação automática em mutações
let cacheDevedores: { dados: Devedor[]; timestamp: number } | null = null
const TTL_CACHE_DEVEDORES_MS = 60 * 1000

export const devedoresService = {
  async listar(
    options?: { filter?: string; sort?: string },
    forcarAtualizacao = false,
  ): Promise<Devedor[]> {
    const agora = Date.now()
    const semFiltrosCustom = !options?.filter && (!options?.sort || options.sort === '-created')

    if (
      !forcarAtualizacao &&
      semFiltrosCustom &&
      cacheDevedores &&
      agora - cacheDevedores.timestamp < TTL_CACHE_DEVEDORES_MS
    ) {
      return cacheDevedores.dados
    }

    const records = await pb.collection('devedores').getFullList<Devedor>({
      filter: options?.filter,
      sort: options?.sort || '-created',
    })

    if (semFiltrosCustom) {
      cacheDevedores = {
        dados: records,
        timestamp: agora,
      }
    }

    return records
  },

  invalidarCache(): void {
    cacheDevedores = null
  },

  async obterPorId(id: string): Promise<Devedor> {
    return await pb.collection('devedores').getOne<Devedor>(id)
  },

  async criar(data: DevedorInput): Promise<Devedor> {
    const dev = await pb.collection('devedores').create<Devedor>(data)
    this.invalidarCache()
    auditService.registrar({
      acao: 'Cadastro de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Devedor "${dev.nome}" cadastrado com débito em aberto de R$ ${Number(dev.valor_em_aberto || 0).toFixed(2)}.`,
    })
    return dev
  },

  async atualizar(id: string, data: Partial<DevedorInput>): Promise<Devedor> {
    const updated = await pb.collection('devedores').update<Devedor>(id, data)
    this.invalidarCache()
    auditService.registrar({
      acao: 'Edição de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Devedor "${updated.nome}" atualizado. Status: ${updated.status}.`,
    })
    return updated
  },

  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('devedores').delete(id)
    this.invalidarCache()
    auditService.registrar({
      acao: 'Exclusão de Devedor',
      area: 'Devedores & Cobrança',
      detalhe: `Registro de Devedor ID ${id} excluído.`,
    })
    return result
  },

  /**
   * Dispara a sincronização de devedores no servidor em uma única requisição em lote.
   * Evita estouro de rate-limit HTTP 429 e reconcilia todos os títulos pendentes.
   */
  async sincronizarEmLote(): Promise<{
    success: boolean
    criados: number
    atualizados: number
    totalProcessado: number
  }> {
    const res = await pb.send<{
      success: boolean
      criados: number
      atualizados: number
      totalProcessado: number
    }>('/backend/v1/devedores/sync-batch', { method: 'POST' })
    this.invalidarCache()
    return res
  },

  /**
   * Reconcilia ou cadastra devedor a partir de uma conta a receber individual (uso pontual).
   * A sincronização principal ocorre no servidor em lote.
   */
  async sincronizarContaReceber(conta: {
    id: string
    descricao: string
    valor: number
    saldo_restante?: number
    data_vencimento?: string
    status?: string
    setor?: string
    curso?: string
    cliente?: string
    expand?: {
      cliente?: {
        id?: string
        nome?: string
        cpf_cnpj?: string
        telefone?: string
        whatsapp?: string
        email?: string
        tipo?: string
      }
    }
  }): Promise<Devedor | null> {
    const valorEfetivo =
      conta.saldo_restante !== null && conta.saldo_restante !== undefined
        ? Number(conta.saldo_restante)
        : Number(conta.valor || 0)

    // Só processa se a conta tiver valor e estiver pendente
    if (conta.status !== 'pendente' || valorEfetivo <= 0) {
      return null
    }

    const clienteInfo = conta.expand?.cliente
    const nome = (clienteInfo?.nome || conta.descricao || '').trim()
    if (!nome) return null

    const cpfCnpj = clienteInfo?.cpf_cnpj || ''
    const telefone = clienteInfo?.telefone || ''
    const whatsapp = clienteInfo?.whatsapp || clienteInfo?.telefone || ''
    const email = clienteInfo?.email || ''

    let tipo: TipoDevedor = 'Cliente PJ'
    if (clienteInfo?.tipo === 'pf') tipo = 'Cliente PF'
    else if (conta.curso || conta.setor === 'cursos_treinamentos') tipo = 'Aluno'

    let setor: SetorDevedor = 'Contábil'
    if (conta.setor === 'cursos_treinamentos') setor = 'Cursos e Treinamentos'
    else if (conta.setor === 'marketing') setor = 'Marketing'
    else if (conta.setor === 'certificado_digital') setor = 'Certificado Digital'

    const hojeIso = new Date().toISOString().slice(0, 10)
    const vencIso = conta.data_vencimento ? conta.data_vencimento.slice(0, 10) : hojeIso
    const status: StatusDevedor = vencIso < hojeIso ? 'Em atraso' : 'Em aberto'

    // Busca se já existe devedor cadastrado para este cliente (por origem_referencia_id, cpf_cnpj ou nome)
    let devedorExistente: Devedor | null = null
    const clienteId = conta.cliente || clienteInfo?.id

    try {
      if (clienteId) {
        const porOrigem = await pb.collection('devedores').getFullList<Devedor>({
          filter: `origem_referencia_id = "${clienteId}"`,
          limit: 1,
        })
        if (porOrigem.length > 0) devedorExistente = porOrigem[0]
      }

      if (!devedorExistente && cpfCnpj) {
        const limpo = cpfCnpj.replace(/\D/g, '')
        const todosDevs = await pb.collection('devedores').getFullList<Devedor>({ limit: 200 })
        devedorExistente =
          todosDevs.find(
            (d) => (d.cpf_cnpj || '').replace(/\D/g, '') === limpo && limpo.length >= 11,
          ) || null
      }

      if (!devedorExistente) {
        const porNome = await pb.collection('devedores').getFullList<Devedor>({
          filter: `nome ~ "${nome.replace(/"/g, '')}"`,
          limit: 1,
        })
        if (porNome.length > 0) devedorExistente = porNome[0]
      }
    } catch {
      // continua para criação se falhar busca
    }

    if (devedorExistente) {
      // Atualiza devedor existente
      const novoTotal = Math.max(
        Number(devedorExistente.valor_total || 0),
        Number(devedorExistente.valor_em_aberto || 0) + valorEfetivo,
      )
      const novoAberto = Number(devedorExistente.valor_em_aberto || 0) + valorEfetivo
      const novasParcelas = Number(devedorExistente.parcelas_em_aberto || 1) + 1
      const vencMaisAntigo =
        devedorExistente.data_vencimento && devedorExistente.data_vencimento < vencIso
          ? devedorExistente.data_vencimento
          : conta.data_vencimento

      return await pb.collection('devedores').update<Devedor>(devedorExistente.id, {
        valor_total: novoTotal,
        valor_em_aberto: novoAberto,
        parcelas_em_aberto: novasParcelas,
        data_vencimento: vencMaisAntigo,
        status: status === 'Em atraso' ? 'Em atraso' : devedorExistente.status,
        origem_referencia_id: clienteId || devedorExistente.origem_referencia_id,
        origem_tipo: 'cliente',
      })
    } else {
      // Cria novo devedor vinculado ao cliente
      return await pb.collection('devedores').create<Devedor>({
        nome,
        tipo,
        cpf_cnpj: cpfCnpj || undefined,
        telefone: telefone || undefined,
        whatsapp: whatsapp || undefined,
        email: email || undefined,
        setor,
        centro_custo: conta.curso || 'Contas a Receber',
        descricao_divida: conta.descricao,
        valor_total: valorEfetivo,
        valor_em_aberto: valorEfetivo,
        parcelas_em_aberto: 1,
        data_vencimento: conta.data_vencimento,
        status,
        origem_referencia_id: clienteId || undefined,
        origem_tipo: 'cliente',
        observacao:
          'Devedor sincronizado automaticamente pelo sistema a partir de conta a receber.',
      })
    }
  },
}
