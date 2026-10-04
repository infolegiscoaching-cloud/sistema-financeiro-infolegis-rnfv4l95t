import { describe, it, expect } from 'vitest'
import {
  calcularTitulosVencendo5Dias,
  calcularTitulosEmAtraso,
  calcularAlertaCaixaBaixo,
  calcularTodosAlertas,
  obterSaldoPendenteReceber,
  obterSaldoPendentePagar,
} from '@/utils/alertasFinanceiros'
import type { ContaPagar, ContaReceber } from '@/types/financeiro'

describe('Cálculos de Alertas Automáticos para o Administrador', () => {
  // Data base fixada para testes reproduzíveis: 15 de Outubro de 2026
  const dataBaseFixa = new Date(2026, 9, 15, 12, 0, 0) // 2026-10-15

  const mockReceber = (
    id: string,
    vencimento: string,
    valor: number,
    saldoRestante?: number | null,
    clienteNome = 'Cliente Teste',
  ): ContaReceber =>
    ({
      id,
      descricao: `Receita ${id}`,
      valor,
      saldo_restante: saldoRestante ?? null,
      data_vencimento: vencimento,
      status: 'pendente',
      expand: {
        cliente: { id: `cli_${id}`, nome: clienteNome },
      },
    }) as unknown as ContaReceber

  const mockPagar = (
    id: string,
    vencimento: string,
    valor: number,
    fornecedorNome = 'Fornecedor Teste',
  ): ContaPagar =>
    ({
      id,
      descricao: `Despesa ${id}`,
      valor,
      data_vencimento: vencimento,
      status: 'pendente',
      expand: {
        fornecedor: { id: `forn_${id}`, nome: fornecedorNome },
      },
    }) as unknown as ContaPagar

  describe('obterSaldoPendenteReceber e obterSaldoPendentePagar', () => {
    it('respeita saldo_restante em baixas parciais de contas a receber', () => {
      const crComBaixaParcial = mockReceber('1', '2026-10-16', 1000, 350)
      expect(obterSaldoPendenteReceber(crComBaixaParcial)).toBe(350)

      const crSemBaixaParcial = mockReceber('2', '2026-10-16', 800)
      expect(obterSaldoPendenteReceber(crSemBaixaParcial)).toBe(800)
    })

    it('retorna valor integral para contas a pagar', () => {
      const cp = mockPagar('1', '2026-10-16', 450)
      expect(obterSaldoPendentePagar(cp)).toBe(450)
    })
  })

  describe('Alerta a: Contas a receber e a pagar vencendo nos próximos 5 dias', () => {
    it('filtra apenas contas que vencem entre hoje e hoje + 5 dias e ordena pelo vencimento mais próximo', () => {
      // dataBaseFixa = 2026-10-15
      // 5 dias = 2026-10-15 até 2026-10-20
      const crVencendoHoje = mockReceber('cr1', '2026-10-15', 500, null, 'Cliente Hoje')
      const crVencendo3Dias = mockReceber('cr2', '2026-10-18', 300, null, 'Cliente 3d')
      const crVencendo6Dias = mockReceber('cr3', '2026-10-21', 1200, null, 'Cliente Longe') // fora da janela
      const crPassada = mockReceber('cr4', '2026-10-14', 900, null, 'Cliente Ontem') // atrasada, fora da janela

      const cpVencendoAmanha = mockPagar('cp1', '2026-10-16', 400, 'Fornecedor Amanhã')
      const cpVencendo5Dias = mockPagar('cp2', '2026-10-20', 700, 'Fornecedor 5d')
      const cpVencendo7Dias = mockPagar('cp3', '2026-10-22', 200, 'Fornecedor Longe') // fora da janela

      const resultado = calcularTitulosVencendo5Dias(
        [crVencendoHoje, crVencendo3Dias, crVencendo6Dias, crPassada],
        [cpVencendoAmanha, cpVencendo5Dias, cpVencendo7Dias],
        dataBaseFixa,
      )

      expect(resultado.qtdTotal).toBe(4)
      expect(resultado.qtdReceber).toBe(2)
      expect(resultado.qtdPagar).toBe(2)
      expect(resultado.totalReceber).toBe(800) // 500 + 300
      expect(resultado.totalPagar).toBe(1100) // 400 + 700
      expect(resultado.totalGeral).toBe(1900)

      // Verificar ordenação cronológica crescente (quem vence primeiro)
      expect(resultado.itens[0].id).toBe('cr_cr1') // 2026-10-15 (hoje)
      expect(resultado.itens[1].id).toBe('cp_cp1') // 2026-10-16 (amanhã)
      expect(resultado.itens[2].id).toBe('cr_cr2') // 2026-10-18 (em 3 dias)
      expect(resultado.itens[3].id).toBe('cp_cp2') // 2026-10-20 (em 5 dias)

      // Verificar dados completos do card
      expect(resultado.itens[0].entidadeNome).toBe('Cliente Hoje')
      expect(resultado.itens[0].diasDiferenca).toBe(0)
      expect(resultado.itens[1].entidadeNome).toBe('Fornecedor Amanhã')
      expect(resultado.itens[1].diasDiferenca).toBe(1)
    })
  })

  describe('Alerta b: Contas em atraso com destaque para as mais antigas primeiro', () => {
    it('filtra títulos com vencimento < hoje e ordena do mais antigo para o mais recente com cálculo exato de dias de atraso', () => {
      // dataBaseFixa = 2026-10-15
      const crAtraso10Dias = mockReceber('cr_antiga', '2026-10-05', 1500, null, 'Cliente Antigo') // -10 dias
      const crAtraso2Dias = mockReceber('cr_recente', '2026-10-13', 350, null, 'Cliente Recente') // -2 dias
      const crEmDia = mockReceber('cr_ok', '2026-10-16', 700)

      const cpAtraso45Dias = mockPagar('cp_muito_antiga', '2026-08-31', 2000, 'Fornecedor Antigão') // mais antiga de todas
      const cpEmDia = mockPagar('cp_ok', '2026-10-15', 300)

      const resultado = calcularTitulosEmAtraso(
        [crAtraso10Dias, crAtraso2Dias, crEmDia],
        [cpAtraso45Dias, cpEmDia],
        dataBaseFixa,
      )

      expect(resultado.qtdTotal).toBe(3)
      expect(resultado.qtdReceber).toBe(2)
      expect(resultado.qtdPagar).toBe(1)
      expect(resultado.totalReceber).toBe(1850)
      expect(resultado.totalPagar).toBe(2000)
      expect(resultado.totalGeral).toBe(3850)

      // Mais antiga PRIMEIRO: 2026-08-31 antes de 2026-10-05 antes de 2026-10-13
      expect(resultado.itens[0].id).toBe('cp_cp_muito_antiga')
      expect(resultado.itens[0].dataVencimento).toBe('2026-08-31')
      expect(resultado.itens[0].diasDiferenca).toBeGreaterThan(40)

      expect(resultado.itens[1].id).toBe('cr_cr_antiga')
      expect(resultado.itens[1].dataVencimento).toBe('2026-10-05')
      expect(resultado.itens[1].diasDiferenca).toBe(10)

      expect(resultado.itens[2].id).toBe('cr_cr_recente')
      expect(resultado.itens[2].dataVencimento).toBe('2026-10-13')
      expect(resultado.itens[2].diasDiferenca).toBe(2)
    })
  })

  describe('Alerta c: Caixa baixo quando saldo projetado de 7 dias fica abaixo do valor mínimo', () => {
    it('dispara alerta de caixa baixo se o saldo projetado for menor que o valor mínimo configurado', () => {
      // dataBaseFixa = 2026-10-15. Janela de 7 dias = até 2026-10-22
      const cr1 = mockReceber('cr1', '2026-10-16', 500) // +500
      const cr2 = mockReceber('cr2', '2026-10-20', 300) // +300
      const crFora = mockReceber('cr3', '2026-10-25', 10000) // fora dos 7 dias

      const cp1 = mockPagar('cp1', '2026-10-17', 1500) // -1500
      const cp2 = mockPagar('cp2', '2026-10-21', 500) // -500

      // Entradas previstas 7d: 800
      // Saídas previstas 7d: 2000
      // Saldo projetado 7d: -1200
      // Mínimo configurado: 3000 -> disparado!
      const alerta = calcularAlertaCaixaBaixo(
        [cr1, cr2, crFora],
        [cp1, cp2],
        3000,
        100,
        dataBaseFixa,
      )

      expect(alerta.configurado).toBe(true)
      expect(alerta.disparado).toBe(true)
      expect(alerta.entradasPrevistas7d).toBe(800)
      expect(alerta.saidasPrevistas7d).toBe(2000)
      expect(alerta.saldoProjetado7d).toBe(-1200)
      expect(alerta.valorMinimo).toBe(3000)
      expect(alerta.diferenca).toBe(-4200) // -1200 - 3000
    })

    it('não dispara alerta quando o saldo projetado está acima ou igual ao valor mínimo', () => {
      const cr1 = mockReceber('cr1', '2026-10-16', 5000)
      const cp1 = mockPagar('cp1', '2026-10-17', 1000)
      // Saldo 7d = +4000. Mínimo = 2500
      const alerta = calcularAlertaCaixaBaixo([cr1], [cp1], 2500, 0, dataBaseFixa)

      expect(alerta.configurado).toBe(true)
      expect(alerta.disparado).toBe(false)
      expect(alerta.saldoProjetado7d).toBe(4000)
    })

    it('mantém estado informativo/neutro se o valor mínimo estiver vazio ou 0', () => {
      const cr1 = mockReceber('cr1', '2026-10-16', 500)
      const cp1 = mockPagar('cp1', '2026-10-17', 1000)
      const alerta = calcularAlertaCaixaBaixo([cr1], [cp1], 0, 0, dataBaseFixa)

      expect(alerta.configurado).toBe(false)
      expect(alerta.disparado).toBe(false)
      expect(alerta.valorMinimo).toBe(0)
    })
  })

  describe('calcularTodosAlertas', () => {
    it('consolida os 3 alertas em uma estrutura única pronta para renderização', () => {
      const resumo = calcularTodosAlertas({
        contasReceberPendentes: [
          mockReceber('cr1', '2026-10-16', 500),
          mockReceber('cr2', '2026-10-05', 800), // atraso
        ],
        contasPagarPendentes: [mockPagar('cp1', '2026-10-18', 400)],
        valorMinimoCaixa: 2000,
        dataBase: dataBaseFixa,
      })

      expect(resumo.vencendo5Dias.qtdTotal).toBe(2)
      expect(resumo.emAtraso.qtdTotal).toBe(1)
      expect(resumo.caixaBaixo.disparado).toBe(true) // entradas 500 - saidas 400 = 100 < 2000
      expect(resumo.totalAlertasCriticos).toBe(2) // 1 de atraso + 1 de caixa baixo
    })
  })
})
