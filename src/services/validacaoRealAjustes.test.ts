import { describe, it, expect } from 'vitest'
import { contasPagarService, contasReceberService } from './financeiro'
import { clientesService } from './clientes'

describe('Validação no banco real: Ajustes Financeiro e Clientes', () => {
  it('deve registrar baixa em contas a pagar com valor_pago diferente e numero_documento', async () => {
    // 1. Criar conta a pagar com valor original R$ 500,00
    const conta = await contasPagarService.criar({
      descricao: 'TESTE AUTOMATIZADO CONTA PAGAR BAIXA',
      setor: 'contabil',
      valor: 500,
      data_vencimento: '2025-05-10 12:00:00.000Z',
      status: 'pendente',
    })

    try {
      expect(conta.id).toBeDefined()
      expect(conta.valor).toBe(500)

      // 2. Dar baixa com desconto/juros: valor pago R$ 480,00, forma boleto e doc informado
      const baixada = await contasPagarService.atualizar(conta.id, {
        status: 'pago',
        forma_pagamento: 'boleto',
        valor_pago: 480,
        numero_documento: 'BOL-TESTE-998877',
        data_pagamento: '2025-05-09 12:00:00.000Z',
      })

      expect(baixada.status).toBe('pago')
      expect(baixada.valor).toBe(500)
      expect(baixada.valor_pago).toBe(480)
      expect(baixada.forma_pagamento).toBe('boleto')
      expect(baixada.numero_documento).toBe('BOL-TESTE-998877')
    } finally {
      // Limpeza de teste
      await contasPagarService.excluir(conta.id)
    }
  })

  it('deve registrar recebimento em contas a receber com valor_recebido e numero_documento', async () => {
    // 1. Criar conta a receber com valor nominal R$ 1200,00
    const contaRec = await contasReceberService.criar({
      descricao: 'TESTE AUTOMATIZADO CONTA RECEBER BAIXA',
      setor: 'marketing',
      origem: 'Geral',
      valor: 1200,
      data_vencimento: '2025-05-15 12:00:00.000Z',
      status: 'pendente',
    })

    try {
      expect(contaRec.id).toBeDefined()

      // 2. Dar baixa com juros: valor recebido R$ 1250,00 e boleto registrado
      const recebida = await contasReceberService.atualizar(contaRec.id, {
        status: 'recebido',
        valor_recebido: 1250,
        numero_documento: 'BOL-REC-112233',
        tipo_pagamento: 'boleto',
        data_recebimento: '2025-05-16 12:00:00.000Z',
      })

      expect(recebida.status).toBe('recebido')
      expect(recebida.valor).toBe(1200)
      expect(recebida.valor_recebido).toBe(1250)
      expect(recebida.numero_documento).toBe('BOL-REC-112233')
      expect(recebida.tipo_pagamento).toBe('boleto')
    } finally {
      await contasReceberService.excluir(contaRec.id)
    }
  })

  it('deve validar no banco que alterar o sócio não afeta a razão social da empresa', async () => {
    const pj = await clientesService.criar({
      nome: 'EMPRESA VALIDACAO REAL LTDA',
      tipo: 'pj',
      nome_socio: 'SOCIO TESTE 1',
      cnpj: '99.888.777/0001-66',
    })

    try {
      expect(pj.id).toBeDefined()
      expect(pj.nome).toBe('EMPRESA VALIDACAO REAL LTDA')
      expect(pj.nome_socio).toBe('SOCIO TESTE 1')

      // Atualiza apenas o sócio
      const atualizado = await clientesService.atualizar(pj.id, {
        nome_socio: 'SOCIO ALTERADO 2',
      })

      expect(atualizado.nome).toBe('EMPRESA VALIDACAO REAL LTDA')
      expect(atualizado.nome_socio).toBe('SOCIO ALTERADO 2')
    } finally {
      await clientesService.excluir(pj.id)
    }
  })
})
