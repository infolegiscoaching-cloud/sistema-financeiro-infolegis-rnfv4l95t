import { describe, it, expect, vi } from 'vitest'

interface ValidacaoDecisaoSalvamentoParams {
  descricao: string
  valor: string
  dataVencimento: string
  clienteId?: string | null
  setor?: string
}

interface DecisaoSalvamentoResultado {
  sucesso: boolean
  erro?: string
  precisaConfirmacaoSemCliente: boolean
}

/**
 * Função pura que espelha exatamente a lógica de validação e decisão de fluxo do ContasReceber:
 * - Valida campos obrigatórios
 * - Valida valor positivo
 * - Decide se pode salvar direto (com cliente) ou se requer o pop-up de confirmação (sem cliente / nenhum)
 */
export function avaliarDecisaoSalvamentoContaReceber(
  dados: ValidacaoDecisaoSalvamentoParams,
): DecisaoSalvamentoResultado {
  if (!dados.descricao.trim() || !dados.valor || !dados.dataVencimento) {
    return {
      sucesso: false,
      erro: 'Por favor, preencha descrição, valor e data de vencimento.',
      precisaConfirmacaoSemCliente: false,
    }
  }

  const valorNum = parseFloat(dados.valor.replace(',', '.'))
  if (isNaN(valorNum) || valorNum <= 0) {
    return {
      sucesso: false,
      erro: 'Informe um valor numérico positivo maior que zero.',
      precisaConfirmacaoSemCliente: false,
    }
  }

  const semCliente = !dados.clienteId || dados.clienteId === 'nenhum'

  if (semCliente) {
    return {
      sucesso: true,
      precisaConfirmacaoSemCliente: true,
    }
  }

  return {
    sucesso: true,
    precisaConfirmacaoSemCliente: false,
  }
}

describe('Fluxo de decisão de salvamento de contas a receber', () => {
  it('salva direto quando há cliente vinculado', () => {
    const res = avaliarDecisaoSalvamentoContaReceber({
      descricao: 'Mensalidade Curso de Inglês',
      valor: '350.00',
      dataVencimento: '2025-05-10',
      clienteId: 'cliente_123',
      setor: 'cursos_treinamentos',
    })

    expect(res.sucesso).toBe(true)
    expect(res.precisaConfirmacaoSemCliente).toBe(false)
  })

  it('exige confirmação (pop-up) quando cliente não é informado ou é "nenhum"', () => {
    const resSemId = avaliarDecisaoSalvamentoContaReceber({
      descricao: 'Manutenção de Servidor TI',
      valor: '1200.00',
      dataVencimento: '2025-05-15',
      clienteId: '',
      setor: 'ti_infraestrutura',
    })
    expect(resSemId.sucesso).toBe(true)
    expect(resSemId.precisaConfirmacaoSemCliente).toBe(true)

    const resNenhum = avaliarDecisaoSalvamentoContaReceber({
      descricao: 'Consultoria TI Especializada',
      valor: '800.00',
      dataVencimento: '2025-05-20',
      clienteId: 'nenhum',
      setor: 'ti_infraestrutura',
    })
    expect(resNenhum.sucesso).toBe(true)
    expect(resNenhum.precisaConfirmacaoSemCliente).toBe(true)
  })

  it('permite contas de TI (setor ti_infraestrutura ou tecnologia) sem cliente após confirmação', () => {
    const resTi = avaliarDecisaoSalvamentoContaReceber({
      descricao: 'Licença de Software TI Interna',
      valor: '450.00',
      dataVencimento: '2025-05-25',
      clienteId: 'nenhum',
      setor: 'ti_infraestrutura',
    })

    expect(resTi.sucesso).toBe(true)
    expect(resTi.precisaConfirmacaoSemCliente).toBe(true)
  })

  it('rejeita salvamento com campos obrigatórios ausentes', () => {
    const semDescricao = avaliarDecisaoSalvamentoContaReceber({
      descricao: '',
      valor: '100.00',
      dataVencimento: '2025-05-10',
      clienteId: 'cliente_1',
    })
    expect(semDescricao.sucesso).toBe(false)
    expect(semDescricao.erro).toContain('preencha descrição')

    const valorInvalido = avaliarDecisaoSalvamentoContaReceber({
      descricao: 'Serviço',
      valor: '0',
      dataVencimento: '2025-05-10',
      clienteId: 'cliente_1',
    })
    expect(valorInvalido.sucesso).toBe(false)
    expect(valorInvalido.erro).toContain('valor numérico positivo')
  })
})
