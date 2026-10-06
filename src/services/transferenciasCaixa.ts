import pb from '@/lib/pocketbase/client'
import type {
  TransferenciaCaixa,
  TransferenciaCaixaInput,
  SaldoCaixasResumo,
  ContaPagar,
  ContaReceber,
} from '@/types/financeiro'
import { auditService } from '@/services/audit'

export const transferenciasCaixaService = {
  /**
   * Lista todas as transferências entre caixas ordenadas por data decrescente.
   */
  async listar(options?: { filter?: string; sort?: string }): Promise<TransferenciaCaixa[]> {
    return await pb.collection('transferencias_caixa').getFullList<TransferenciaCaixa>({
      sort: options?.sort || '-data,-created',
      filter: options?.filter,
    })
  },

  /**
   * Cria uma nova transferência entre caixas (movimentação interna, sem afetar DRE / receitas / despesas).
   */
  async criar(data: TransferenciaCaixaInput): Promise<TransferenciaCaixa> {
    if (data.origem === data.destino) {
      throw new Error('O caixa de origem e o caixa de destino não podem ser iguais.')
    }
    if (!data.valor || Number(data.valor) <= 0) {
      throw new Error('Informe um valor de transferência válido maior que zero.')
    }
    if (!data.data) {
      throw new Error('A data da transferência é obrigatória.')
    }

    const payload = {
      origem: data.origem,
      destino: data.destino,
      valor: Number(data.valor),
      data:
        data.data.includes('T') || data.data.includes(' ')
          ? data.data
          : `${data.data} 12:00:00.000Z`,
      observacao: data.observacao || '',
      responsavel: data.responsavel || (pb.authStore.record ? pb.authStore.record.id : null),
      responsavel_nome:
        data.responsavel_nome ||
        (pb.authStore.record ? pb.authStore.record.name || pb.authStore.record.email || '' : ''),
    }

    const record = await pb.collection('transferencias_caixa').create<TransferenciaCaixa>(payload)

    const labelOrigem = record.origem === 'pj' ? 'Caixa PJ' : 'Caixa PF'
    const labelDestino = record.destino === 'pj' ? 'Caixa PJ' : 'Caixa PF'

    auditService.registrar({
      acao: 'Transferência entre Caixas',
      area: 'Fluxo de Caixa',
      detalhe: `Transferência interna de R$ ${Number(record.valor).toFixed(2)} de ${labelOrigem} para ${labelDestino} em ${record.data ? record.data.slice(0, 10) : ''}.`,
    })

    return record
  },

  /**
   * Exclui um registro de transferência caso necessário (reversão operacional).
   */
  async excluir(id: string): Promise<boolean> {
    const result = await pb.collection('transferencias_caixa').delete(id)
    auditService.registrar({
      acao: 'Exclusão de Transferência entre Caixas',
      area: 'Fluxo de Caixa',
      detalhe: `Transferência ID ${id} excluída do sistema.`,
    })
    return result
  },

  /**
   * Calcula de forma pura e derivativa os saldos dos dois caixas (PJ e PF)
   * a partir das contas recebidas, contas pagas e transferências internas.
   *
   * As transferências internas movem saldo entre PJ e PF, mas sua soma líquida
   * no saldo geral é zero (+ valor no destino, - valor na origem), mantendo o saldo geral idêntico.
   */
  calcularSaldosCaixas(params: {
    contasReceberBaixadas: ContaReceber[]
    contasPagarBaixadas: ContaPagar[]
    transferencias: TransferenciaCaixa[]
  }): SaldoCaixasResumo {
    const { contasReceberBaixadas, contasPagarBaixadas, transferencias } = params

    // 1. Entradas por tipo de pessoa (respeita saldo recebido / valor efetivo)
    let entradasPJ = 0
    let entradasPF = 0

    contasReceberBaixadas.forEach((cr) => {
      // Ignora vales/estornos já filtrados pelo sistema se houver
      if (cr.origem_vale || cr.tipo_lancamento === 'estorno_vale') return

      const valorEfetivo = Number(cr.valor_recebido || cr.valor || 0)
      const tipo = (cr.tipo_pessoa || 'pj') === 'pf' ? 'pf' : 'pj'
      if (tipo === 'pf') {
        entradasPF += valorEfetivo
      } else {
        entradasPJ += valorEfetivo
      }
    })

    // 2. Saídas por tipo de pessoa (respeita valor_pago / valor efetivo)
    let saidasPJ = 0
    let saidasPF = 0

    contasPagarBaixadas.forEach((cp) => {
      if (
        cp.origem_vale ||
        cp.tipo_lancamento === 'vale_adiantamento' ||
        cp.tipo_saida === 'vale' ||
        cp.tipo_saida === 'adiantamento'
      ) {
        return
      }

      const valorEfetivo = Number(cp.valor_pago || cp.valor || 0)
      const tipo = (cp.tipo_pessoa || 'pj') === 'pf' ? 'pf' : 'pj'
      if (tipo === 'pf') {
        saidasPF += valorEfetivo
      } else {
        saidasPJ += valorEfetivo
      }
    })

    // 3. Transferências internas
    let transferenciasRecebidasPJ = 0 // de PF para PJ
    let transferenciasEnviadasPJ = 0 // de PJ para PF
    let transferenciasRecebidasPF = 0 // de PJ para PF
    let transferenciasEnviadasPF = 0 // de PF para PJ

    transferencias.forEach((t) => {
      const v = Number(t.valor || 0)
      if (v <= 0) return

      if (t.origem === 'pj' && t.destino === 'pf') {
        transferenciasEnviadasPJ += v
        transferenciasRecebidasPF += v
      } else if (t.origem === 'pf' && t.destino === 'pj') {
        transferenciasEnviadasPF += v
        transferenciasRecebidasPJ += v
      }
    })

    // 4. Saldos derivados
    const saldoPJ = entradasPJ - saidasPJ + transferenciasRecebidasPJ - transferenciasEnviadasPJ
    const saldoPF = entradasPF - saidasPF + transferenciasRecebidasPF - transferenciasEnviadasPF

    const totalEntradas = entradasPJ + entradasPF
    const totalSaidas = saidasPJ + saidasPF
    const saldoGeral = saldoPJ + saldoPF // equivalente a totalEntradas - totalSaidas

    return {
      entradasPJ,
      saidasPJ,
      transferenciasRecebidasPJ,
      transferenciasEnviadasPJ,
      saldoPJ,

      entradasPF,
      saidasPF,
      transferenciasRecebidasPF,
      transferenciasEnviadasPF,
      saldoPF,

      saldoGeral,
      totalEntradas,
      totalSaidas,
    }
  },
}
