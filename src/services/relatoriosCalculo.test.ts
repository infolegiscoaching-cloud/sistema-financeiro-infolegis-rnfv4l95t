import { describe, it, expect } from 'vitest'
import type { ContaReceber, ContaPagar, AcordoRenegociacao, Devedor } from '@/types/financeiro'

/**
 * Função utilitária que reflete o cálculo de total de títulos selecionados
 * no NovoAcordoModal.
 */
export function calcularTotalTitulosSelecionados(
  contas: Pick<ContaReceber, 'id' | 'valor'>[],
  selecionadasIds: string[],
): number {
  return contas
    .filter((c) => selecionadasIds.includes(c.id))
    .reduce((acc, c) => acc + Number(c.valor || 0), 0)
}

/**
 * Função utilitária que calcula os totais consolidados do Relatório de Renegociações.
 */
export function consolidarTotaisRenegociacoes(acordos: Partial<AcordoRenegociacao>[]) {
  const totalRenegociado = acordos.reduce((sum, a) => sum + Number(a.valor_renegociado || 0), 0)
  const totalOriginal = acordos.reduce((sum, a) => sum + Number(a.valor_total_original || 0), 0)
  const totalEntrada = acordos.reduce((sum, a) => sum + Number(a.valor_entrada || 0), 0)
  const totalParcelas = acordos.reduce((sum, a) => sum + Number(a.numero_parcelas || 0), 0)

  return {
    quantidade: acordos.length,
    totalRenegociado,
    totalOriginal,
    totalEntrada,
    totalParcelas,
  }
}

/**
 * Função utilitária que calcula os totais consolidados do Relatório de Contas a Receber.
 */
export function consolidarTotaisContasReceber(contas: Partial<ContaReceber>[]) {
  const totalValor = contas.reduce((sum, c) => sum + Number(c.valor || 0), 0)
  const totalRecebido = contas.reduce((sum, c) => {
    if (c.status === 'recebido') {
      const valRec =
        c.valor_recebido !== undefined && c.valor_recebido !== null
          ? Number(c.valor_recebido)
          : Number(c.valor || 0)
      return sum + valRec
    }
    // Para pendente com recebimento parcial
    if (
      c.total_recebido !== undefined &&
      c.total_recebido !== null &&
      Number(c.total_recebido) > 0
    ) {
      return sum + Number(c.total_recebido)
    }
    return sum
  }, 0)
  const totalPendente = contas
    .filter((c) => (c.status || 'pendente') === 'pendente')
    .reduce((sum, c) => {
      const saldo =
        c.saldo_restante !== undefined && c.saldo_restante !== null
          ? Number(c.saldo_restante)
          : Number(c.valor || 0)
      return sum + saldo
    }, 0)
  const totalRenegociada = contas
    .filter((c) => c.status === 'renegociada')
    .reduce((sum, c) => sum + Number(c.valor || 0), 0)

  return {
    quantidade: contas.length,
    totalValor,
    totalRecebido,
    totalPendente,
    totalRenegociada,
  }
}

/**
 * Função utilitária que calcula os totais consolidados do Relatório de Contas a Pagar.
 */
export function consolidarTotaisContasPagar(contas: Partial<ContaPagar>[]) {
  const totalValor = contas.reduce((sum, c) => sum + Number(c.valor || 0), 0)
  const totalPago = contas
    .filter((c) => c.status === 'pago')
    .reduce((sum, c) => {
      const valPago =
        c.valor_pago !== undefined && c.valor_pago !== null
          ? Number(c.valor_pago)
          : Number(c.valor || 0)
      return sum + valPago
    }, 0)
  const totalPendente = contas
    .filter((c) => (c.status || 'pendente') === 'pendente')
    .reduce((sum, c) => sum + Number(c.valor || 0), 0)

  return {
    quantidade: contas.length,
    totalValor,
    totalPago,
    totalPendente,
  }
}

/**
 * Função utilitária que consolida a posição de devedores.
 */
export function consolidarTotaisDevedores(devedores: Partial<Devedor>[], hojeIso: string) {
  const totalAberto = devedores.reduce((sum, d) => sum + Number(d.valor_em_aberto || 0), 0)
  const totalGeral = devedores.reduce((sum, d) => sum + Number(d.valor_total || 0), 0)
  const totalParcelasAberto = devedores.reduce(
    (sum, d) => sum + Number(d.parcelas_em_aberto || 0),
    0,
  )

  const totalAtraso = devedores
    .filter((d) => {
      if (d.status === 'Em atraso') return true
      if (d.data_vencimento && d.data_vencimento.slice(0, 10) < hojeIso) {
        return Number(d.valor_em_aberto || 0) > 0
      }
      return false
    })
    .reduce((sum, d) => sum + Number(d.valor_em_aberto || 0), 0)

  return {
    quantidade: devedores.length,
    totalAberto,
    totalAtraso,
    totalGeral,
    totalParcelasAberto,
  }
}

describe('Testes de Cálculo de Acordo e Relatórios Financeiros', () => {
  it('deve recalcular o total da dívida somando apenas os títulos marcados individualmente', () => {
    const contasMock: Pick<ContaReceber, 'id' | 'valor'>[] = [
      { id: 'cr_1', valor: 450.0 },
      { id: 'cr_2', valor: 550.0 },
      { id: 'cr_3', valor: 1000.0 },
    ]

    // Nenhum selecionado
    expect(calcularTotalTitulosSelecionados(contasMock, [])).toBe(0)

    // Apenas cr_1 e cr_3 selecionados (450 + 1000 = 1450)
    expect(calcularTotalTitulosSelecionados(contasMock, ['cr_1', 'cr_3'])).toBe(1450.0)

    // Todos selecionados (450 + 550 + 1000 = 2000)
    expect(calcularTotalTitulosSelecionados(contasMock, ['cr_1', 'cr_2', 'cr_3'])).toBe(2000.0)
  })

  it('deve consolidar totais do Relatório de Renegociações corretamente', () => {
    const acordosMock: Partial<AcordoRenegociacao>[] = [
      {
        id: 'ac_1',
        valor_total_original: 1000,
        valor_entrada: 200,
        valor_renegociado: 800,
        numero_parcelas: 4,
      },
      {
        id: 'ac_2',
        valor_total_original: 2500,
        valor_entrada: 500,
        valor_renegociado: 2000,
        numero_parcelas: 5,
      },
    ]

    const totais = consolidarTotaisRenegociacoes(acordosMock)
    expect(totais.quantidade).toBe(2)
    expect(totais.totalOriginal).toBe(3500)
    expect(totais.totalEntrada).toBe(700)
    expect(totais.totalRenegociado).toBe(2800)
    expect(totais.totalParcelas).toBe(9)
  })

  it('deve consolidar totais do Relatório de Contas a Receber separando pendentes, recebidos e renegociados', () => {
    const contasReceberMock: Partial<ContaReceber>[] = [
      { id: 'cr_1', valor: 500, valor_recebido: 500, status: 'recebido' },
      { id: 'cr_2', valor: 300, status: 'pendente' },
      { id: 'cr_3', valor: 400, status: 'renegociada' },
      { id: 'cr_4', valor: 800, status: 'pendente' },
    ]

    const totais = consolidarTotaisContasReceber(contasReceberMock)
    expect(totais.quantidade).toBe(4)
    expect(totais.totalValor).toBe(2000)
    expect(totais.totalRecebido).toBe(500)
    expect(totais.totalPendente).toBe(1100) // 300 + 800
    expect(totais.totalRenegociada).toBe(400)
  })

  it('deve consolidar totais do Relatório de Contas a Pagar separando pagas e pendentes', () => {
    const contasPagarMock: Partial<ContaPagar>[] = [
      { id: 'cp_1', valor: 1200, valor_pago: 1200, status: 'pago' },
      { id: 'cp_2', valor: 800, status: 'pendente' },
      { id: 'cp_3', valor: 350, status: 'pendente' },
    ]

    const totais = consolidarTotaisContasPagar(contasPagarMock)
    expect(totais.quantidade).toBe(3)
    expect(totais.totalValor).toBe(2350)
    expect(totais.totalPago).toBe(1200)
    expect(totais.totalPendente).toBe(1150)
  })

  it('deve consolidar totais de Devedores e calcular o valor em atraso adequadamente', () => {
    const hojeIso = '2026-09-15'
    const devedoresMock: Partial<Devedor>[] = [
      {
        id: 'dev_1',
        valor_em_aberto: 1500,
        valor_total: 2000,
        parcelas_em_aberto: 3,
        status: 'Em atraso',
      },
      {
        id: 'dev_2',
        valor_em_aberto: 800,
        valor_total: 800,
        parcelas_em_aberto: 1,
        status: 'Em aberto',
        data_vencimento: '2026-09-01T00:00:00Z', // vencido
      },
      {
        id: 'dev_3',
        valor_em_aberto: 600,
        valor_total: 1200,
        parcelas_em_aberto: 2,
        status: 'Negociando',
        data_vencimento: '2026-09-30T00:00:00Z', // a vencer
      },
      {
        id: 'dev_4',
        valor_em_aberto: 0,
        valor_total: 1000,
        parcelas_em_aberto: 0,
        status: 'Pago/Quitado',
      },
    ]

    const totais = consolidarTotaisDevedores(devedoresMock, hojeIso)
    expect(totais.quantidade).toBe(4)
    expect(totais.totalAberto).toBe(2900) // 1500 + 800 + 600
    expect(totais.totalAtraso).toBe(2300) // dev_1 (1500) + dev_2 (800)
    expect(totais.totalParcelasAberto).toBe(6) // 3 + 1 + 2
  })
})
