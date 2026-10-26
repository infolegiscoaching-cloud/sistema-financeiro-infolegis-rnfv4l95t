import { describe, it, expect } from 'vitest'
import { gerarNumeroBoletoParcela } from '../utils/geradorReceitasAutomaticas'
import { calcularValorContaParaSelecao } from './ContasReceber'
import { derivarSetorContas } from '../utils/derivacaoSetor'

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

describe('Correção de total e fluxo de ações em lote de contas a receber', () => {
  it('calcula valor correto na seleção quando saldo_restante é 0 (ex. R$ 378 + R$ 115 = R$ 493)', () => {
    // Caso exato do bug reportado: contas sem baixa parcial gravadas com saldo_restante: 0
    const conta1 = {
      id: 'c1',
      descricao: 'PARCELA DO CURSO DE INGLES DA MARIA RITA',
      valor: 378,
      saldo_restante: 0,
      status: 'pendente',
    }

    const conta2 = {
      id: 'c2',
      descricao: 'MATERIAL INGLÊS',
      valor: 115,
      saldo_restante: 0,
      status: 'pendente',
    }

    const val1 = calcularValorContaParaSelecao(conta1)
    const val2 = calcularValorContaParaSelecao(conta2)

    expect(val1).toBe(378)
    expect(val2).toBe(115)
    expect(val1 + val2).toBe(493)
  })

  it('calcula valor correto quando status é recebido (usando valor_recebido ou valor)', () => {
    const recebidoComValorRecebido = {
      status: 'recebido',
      valor: 500,
      valor_recebido: 480,
      saldo_restante: 0,
    }
    expect(calcularValorContaParaSelecao(recebidoComValorRecebido)).toBe(480)

    const recebidoSemValorRecebido = {
      status: 'recebido',
      valor: 500,
      valor_recebido: 0,
      saldo_restante: 0,
    }
    expect(calcularValorContaParaSelecao(recebidoSemValorRecebido)).toBe(500)
  })

  it('calcula valor de parcial com saldo_restante > 0', () => {
    const parcial = {
      status: 'pendente',
      valor: 1000,
      saldo_restante: 300,
      total_recebido: 700,
    }
    expect(calcularValorContaParaSelecao(parcial)).toBe(300)
  })

  it('edição em lote de conta recebida: preserva status, forma_quitacao, data_recebimento e atualiza valor e valor_recebido', () => {
    const contaRecebidaOriginal = {
      id: 'rec_1',
      status: 'recebido',
      data_recebimento: '2026-10-15 12:00:00.000Z',
      forma_quitacao: 'pix',
      numero_documento: 'PIX — Conta Sicredi',
      valor: 200,
      valor_recebido: 200,
      setor: 'cursos_treinamentos',
      origem: 'Curso de Inglês',
      curso: 'Curso de Inglês',
      descricao: 'Mensalidade Curso de Inglês',
    }

    // Simula a lógica de montagem do payload em handleConfirmarEdicaoLote para dados: { valor: 250, setor: 'contabil' }
    const dados = {
      valor: 250,
      setor: 'contabil',
      origem: 'Honorários',
    }

    const payload: Record<string, any> = {}

    // Blindagem anti-setor vazio
    payload.setor = derivarSetorContas({
      setor: dados.setor ?? contaRecebidaOriginal.setor,
      origem: dados.origem ?? contaRecebidaOriginal.origem,
      curso: contaRecebidaOriginal.curso,
      descricao: contaRecebidaOriginal.descricao,
    })

    if (dados.setor !== undefined) {
      payload.origem = dados.origem || null
      payload.curso = dados.setor === 'cursos_treinamentos' ? dados.origem || null : null
    }

    if (dados.valor !== undefined) {
      if (contaRecebidaOriginal.status === 'recebido') {
        payload.valor = dados.valor
        payload.valor_recebido = dados.valor
      }
    }

    // Verifica que NÃO altera status, nem forma_quitacao, nem data_recebimento, nem numero_documento
    expect(payload.status).toBeUndefined()
    expect(payload.forma_quitacao).toBeUndefined()
    expect(payload.data_recebimento).toBeUndefined()
    expect(payload.numero_documento).toBeUndefined()

    // Verifica que atualizou valor e valor_recebido
    expect(payload.valor).toBe(250)
    expect(payload.valor_recebido).toBe(250)
    expect(payload.setor).toBe('contabil')
  })

  it('baixa em lote com seleção mista (pendentes + já recebidas): baixa apenas as pendentes e ignora recebidas', () => {
    const selecionadas = [
      { id: '1', status: 'pendente', valor: 300, saldo_restante: 0 },
      { id: '2', status: 'recebido', valor: 500, valor_recebido: 500, forma_quitacao: 'pix' },
      { id: '3', status: 'atrasada', valor: 200, saldo_restante: 0 },
      { id: '4', status: 'renegociada', valor: 400 },
    ]

    // Filtro idêntico ao de handleConfirmarBaixaLote
    const contasParaBaixar = selecionadas.filter(
      (c) => c.status !== 'recebido' && c.status !== 'renegociada',
    )

    expect(contasParaBaixar.map((c) => c.id)).toEqual(['1', '3'])
    expect(contasParaBaixar.length).toBe(2)

    const totalBaixado = contasParaBaixar.reduce(
      (acc, c) => acc + calcularValorContaParaSelecao(c),
      0,
    )
    expect(totalBaixado).toBe(500) // 300 + 200
  })

  describe('Cálculo ao vivo e regras de juros e desconto na baixa (total e parcial)', () => {
    function calcularSaldoAjustadoEFinal(params: {
      saldoRestante: number
      juros: number
      desconto: number
      tipoBaixa: 'total' | 'parcial'
      valorPagoParcial?: number
    }) {
      const { saldoRestante, juros, desconto, tipoBaixa, valorPagoParcial } = params
      const saldoAjustado = Number((saldoRestante + juros - desconto).toFixed(2))
      const valorPagoEfetivo = tipoBaixa === 'total' ? saldoAjustado : Number(valorPagoParcial || 0)
      const saldoFinal = Math.max(
        0,
        Number((saldoRestante + juros - desconto - valorPagoEfetivo).toFixed(2)),
      )
      return {
        saldoAjustado,
        valorPagoEfetivo,
        saldoFinal,
      }
    }

    it('baixa total com juros: juros somam ao saldo e quitação é saldo + juros com saldo final 0', () => {
      const calc = calcularSaldoAjustadoEFinal({
        saldoRestante: 500,
        juros: 50,
        desconto: 0,
        tipoBaixa: 'total',
      })
      expect(calc.saldoAjustado).toBe(550)
      expect(calc.valorPagoEfetivo).toBe(550)
      expect(calc.saldoFinal).toBe(0)
    })

    it('baixa total com desconto: desconto abate do saldo e quitação é saldo - desconto com saldo final 0', () => {
      const calc = calcularSaldoAjustadoEFinal({
        saldoRestante: 1000,
        juros: 0,
        desconto: 100,
        tipoBaixa: 'total',
      })
      expect(calc.saldoAjustado).toBe(900)
      expect(calc.valorPagoEfetivo).toBe(900)
      expect(calc.saldoFinal).toBe(0)
    })

    it('baixa parcial com juros e desconto: saldo final = saldo + juros - desconto - valor pago', () => {
      // Saldo anterior: 1000
      // Juros: +50 => 1050
      // Desconto: -20 => 1030
      // Valor pago nesta baixa parcial: 400
      // Saldo final: 1030 - 400 = 630
      const calc = calcularSaldoAjustadoEFinal({
        saldoRestante: 1000,
        juros: 50,
        desconto: 20,
        tipoBaixa: 'parcial',
        valorPagoParcial: 400,
      })
      expect(calc.saldoAjustado).toBe(1030)
      expect(calc.valorPagoEfetivo).toBe(400)
      expect(calc.saldoFinal).toBe(630)
    })

    it('baixa parcial quitando o saldo ajustado inteiro zera o saldo restante', () => {
      const calc = calcularSaldoAjustadoEFinal({
        saldoRestante: 300,
        juros: 30,
        desconto: 10,
        tipoBaixa: 'parcial',
        valorPagoParcial: 320,
      })
      expect(calc.saldoAjustado).toBe(320)
      expect(calc.valorPagoEfetivo).toBe(320)
      expect(calc.saldoFinal).toBe(0)
    })
  })
})
