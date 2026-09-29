import { describe, it, expect } from 'vitest'
import { gerarNumeroBoletoParcela } from '../utils/geradorReceitasAutomaticas'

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

describe('Regras de baixa de boleto pago por PIX ou outra forma', () => {
  interface SimularBaixaParams {
    contaOriginal: {
      tipo_pagamento?: string
      numero_documento?: string
      identificador_titulo?: string
    }
    tipoPagamentoEscolhidoModal: string
    numeroDocumentoDigitadoModal?: string
    contaNome?: string
  }

  function calcularResultadoBaixa(params: SimularBaixaParams) {
    const { contaOriginal, tipoPagamentoEscolhidoModal, numeroDocumentoDigitadoModal } = params
    const isOriginalBoleto =
      contaOriginal.tipo_pagamento === 'boleto' ||
      Boolean(contaOriginal.numero_documento && contaOriginal.numero_documento.trim())

    let tipoPagamentoFinal = contaOriginal.tipo_pagamento || tipoPagamentoEscolhidoModal
    const formaQuitacaoFinal: string | null = tipoPagamentoEscolhidoModal
    let numeroDocFinal = ''

    if (isOriginalBoleto) {
      tipoPagamentoFinal = contaOriginal.tipo_pagamento || 'boleto'
      numeroDocFinal =
        contaOriginal.numero_documento ||
        contaOriginal.identificador_titulo ||
        (numeroDocumentoDigitadoModal || '').trim() ||
        ''
    } else if (tipoPagamentoEscolhidoModal === 'boleto') {
      tipoPagamentoFinal = 'boleto'
      numeroDocFinal =
        (numeroDocumentoDigitadoModal || '').trim() ||
        contaOriginal.numero_documento ||
        contaOriginal.identificador_titulo ||
        ''
    } else {
      tipoPagamentoFinal = contaOriginal.tipo_pagamento || tipoPagamentoEscolhidoModal
      if (contaOriginal.numero_documento && contaOriginal.numero_documento.trim()) {
        numeroDocFinal = contaOriginal.numero_documento.trim()
      } else {
        numeroDocFinal = `${tipoPagamentoEscolhidoModal.toUpperCase()} — Conta Sicredi`
      }
    }

    return {
      tipo_pagamento: tipoPagamentoFinal,
      forma_quitacao: formaQuitacaoFinal,
      numero_documento: numeroDocFinal,
    }
  }

  it('preserva tipo_pagamento boleto e numero_documento original quando cliente paga por PIX', () => {
    const resultado = calcularResultadoBaixa({
      contaOriginal: {
        tipo_pagamento: 'boleto',
        numero_documento: 'INGLES 26/102007',
        identificador_titulo: 'INGLES 26/102007',
      },
      tipoPagamentoEscolhidoModal: 'pix',
    })

    // Deve MANTER intacto o boleto e seu número
    expect(resultado.tipo_pagamento).toBe('boleto')
    expect(resultado.numero_documento).toBe('INGLES 26/102007')
    // Deve registrar a forma como foi pago separadamente
    expect(resultado.forma_quitacao).toBe('pix')
  })

  it('baixa de boleto por dinheiro ou cartão também mantém boleto e registra forma_quitacao', () => {
    const resultado = calcularResultadoBaixa({
      contaOriginal: {
        tipo_pagamento: 'boleto',
        numero_documento: '00190.00009 01234.567890',
      },
      tipoPagamentoEscolhidoModal: 'dinheiro',
    })

    expect(resultado.tipo_pagamento).toBe('boleto')
    expect(resultado.numero_documento).toBe('00190.00009 01234.567890')
    expect(resultado.forma_quitacao).toBe('dinheiro')
  })

  it('garante que parcelas sequenciais de boleto tenham números únicos e distintos', () => {
    const base = 'INGLES 26/102007'
    const parcela1 = gerarNumeroBoletoParcela(base, 0)
    const parcela2 = gerarNumeroBoletoParcela(base, 1)
    const parcela3 = gerarNumeroBoletoParcela(base, 2)

    expect(parcela1).toBe('INGLES 26/102007')
    expect(parcela2).toBe('INGLES 26/102008')
    expect(parcela3).toBe('INGLES 26/102009')
    expect(parcela1).not.toBe(parcela2)
    expect(parcela2).not.toBe(parcela3)
  })
})
