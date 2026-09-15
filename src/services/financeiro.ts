import pb from '@/lib/pocketbase/client'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'
import { auditService } from '@/services/audit'

export const contasPagarService = {
  async listar(options?: { filter?: string; sort?: string }): Promise<ContaPagar[]> {
    const records = await pb.collection('contas_pagar').getFullList<ContaPagar>({
      sort: options?.sort || 'data_vencimento',
      filter: options?.filter,
      expand: 'fornecedor,conta',
    })
    return records
  },

  async criar(data: {
    descricao: string
    setor: string
    valor: number
    data_vencimento: string
    status?: string
    fornecedor?: string
    tipo_saida?: string
    data_pagamento?: string
    conta?: string
    conciliado?: boolean
    data_conciliacao?: string
    centro_custo?: string
    forma_pagamento?: string
    observacao?: string
  }): Promise<ContaPagar> {
    const record = await pb.collection('contas_pagar').create<ContaPagar>(data, {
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
      valor: number
      data_vencimento: string
      status: string
      fornecedor: string | null
      tipo_saida: string | null
      data_pagamento: string | null
      conta: string | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      observacao: string | null
    }>,
  ): Promise<ContaPagar> {
    const updated = await pb.collection('contas_pagar').update<ContaPagar>(id, data, {
      expand: 'fornecedor,conta',
    })
    auditService.registrar({
      acao: 'Edição de Conta a Pagar',
      area: 'Contas a Pagar',
      detalhe: `Conta a Pagar "${updated.descricao}" (ID: ${id}) atualizada. Status: ${updated.status}.`,
    })
    return updated
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaPagar> {
    const now = new Date().toISOString()
    return await pb.collection('contas_pagar').update<ContaPagar>(
      id,
      {
        conciliado,
        data_conciliacao: conciliado ? now : null,
      },
      {
        expand: 'fornecedor,conta',
      },
    )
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

  async criar(data: {
    descricao: string
    setor: string
    origem: string
    valor: number
    data_vencimento: string
    cliente?: string
    curso?: string
    tipo_pagamento?: string
    conta?: string
    status?: string
    data_recebimento?: string
    centro_custo?: string
    forma_pagamento?: string
    observacao?: string
  }): Promise<ContaReceber> {
    const record = await pb.collection('contas_receber').create<ContaReceber>(data, {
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
      cliente: string | null
      curso: string | null
      tipo_pagamento: string | null
      conta: string | null
      status: string
      data_recebimento: string | null
      conciliado: boolean
      data_conciliacao: string | null
      centro_custo: string | null
      forma_pagamento: string | null
      observacao: string | null
    }>,
  ): Promise<ContaReceber> {
    const updated = await pb.collection('contas_receber').update<ContaReceber>(id, data, {
      expand: 'cliente,conta',
    })
    auditService.registrar({
      acao: 'Edição de Conta a Receber',
      area: 'Contas a Receber',
      detalhe: `Título a Receber "${updated.descricao}" (ID: ${id}) atualizado. Status: ${updated.status}.`,
    })
    return updated
  },

  async alternarConciliacao(id: string, conciliado: boolean): Promise<ContaReceber> {
    const now = new Date().toISOString()
    return await pb.collection('contas_receber').update<ContaReceber>(
      id,
      {
        conciliado,
        data_conciliacao: conciliado ? now : null,
      },
      {
        expand: 'cliente,conta',
      },
    )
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
}
