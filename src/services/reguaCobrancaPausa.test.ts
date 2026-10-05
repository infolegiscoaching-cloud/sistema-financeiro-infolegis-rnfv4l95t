import { describe, it, expect } from 'vitest'

// Função pura que reflete a regra de elegibilidade da régua com pausa por promessa de pagamento
interface DevedorReguaSimulado {
  id: string
  nome: string
  valor_em_aberto: number
  status: string
  consentimento_whatsapp: boolean
}

interface HistoricoSimulado {
  devedor: string
  resultado: string
  data_proximo_contato?: string
}

export function verificarPausaPromessaPagamento(
  devedorId: string,
  historico: HistoricoSimulado[],
  hojeIso: string,
): { pausado: boolean; dataPrometidaIso?: string; motivo?: string } {
  for (const h of historico) {
    if (h.devedor !== devedorId || !h.data_proximo_contato) continue
    const dIso = h.data_proximo_contato.slice(0, 10)
    if (
      dIso > hojeIso &&
      (h.resultado === 'prometeu_pagar' ||
        h.resultado === 'pediu_prazo' ||
        h.resultado === 'contato_agendado' ||
        h.resultado === 'em_negociacao')
    ) {
      return {
        pausado: true,
        dataPrometidaIso: dIso,
        motivo:
          h.resultado === 'prometeu_pagar'
            ? 'Promessa de pagamento'
            : h.resultado === 'pediu_prazo'
              ? 'Novo prazo solicitado'
              : 'Próximo contato agendado',
      }
    }
  }
  return { pausado: false }
}

export function avaliarElegibilidadeRegua(
  devedor: DevedorReguaSimulado,
  historico: HistoricoSimulado[],
  hojeIso: string,
): { acao: 'concluir' | 'pausar' | 'ignorar_lgpd' | 'disparar'; motivo?: string } {
  if (devedor.valor_em_aberto <= 0 || devedor.status === 'Pago/Quitado') {
    return { acao: 'concluir', motivo: 'Débito quitado' }
  }

  const pausa = verificarPausaPromessaPagamento(devedor.id, historico, hojeIso)
  if (pausa.pausado) {
    return { acao: 'pausar', motivo: `Pausado até ${pausa.dataPrometidaIso} (${pausa.motivo})` }
  }

  if (!devedor.consentimento_whatsapp) {
    return { acao: 'ignorar_lgpd', motivo: 'Sem consentimento WhatsApp' }
  }

  return { acao: 'disparar' }
}

describe('Lógica de Elegibilidade da Régua de Cobrança com Pausa', () => {
  const hoje = '2025-05-10'

  it('deve pausar devedor quando houver promessa de pagamento para data futura', () => {
    const dev: DevedorReguaSimulado = {
      id: 'dev-1',
      nome: 'João da Silva',
      valor_em_aberto: 1500,
      status: 'Em atraso',
      consentimento_whatsapp: true,
    }
    const hist: HistoricoSimulado[] = [
      {
        devedor: 'dev-1',
        resultado: 'prometeu_pagar',
        data_proximo_contato: '2025-05-20',
      },
    ]

    const res = avaliarElegibilidadeRegua(dev, hist, hoje)
    expect(res.acao).toBe('pausar')
    expect(res.motivo).toContain('2025-05-20')
    expect(res.motivo).toContain('Promessa de pagamento')
  })

  it('deve retornar à fila normal de disparo se a data prometida já passou e continua com saldo em aberto', () => {
    const dev: DevedorReguaSimulado = {
      id: 'dev-2',
      nome: 'Maria Pereira',
      valor_em_aberto: 800,
      status: 'Em atraso',
      consentimento_whatsapp: true,
    }
    const hist: HistoricoSimulado[] = [
      {
        devedor: 'dev-2',
        resultado: 'prometeu_pagar',
        data_proximo_contato: '2025-05-05', // no passado em relação a 2025-05-10
      },
    ]

    const res = avaliarElegibilidadeRegua(dev, hist, hoje)
    expect(res.acao).toBe('disparar')
  })

  it('deve concluir a régua se o saldo foi quitado mesmo com data futura anotada', () => {
    const dev: DevedorReguaSimulado = {
      id: 'dev-3',
      nome: 'Carlos Santos',
      valor_em_aberto: 0,
      status: 'Pago/Quitado',
      consentimento_whatsapp: true,
    }
    const hist: HistoricoSimulado[] = [
      {
        devedor: 'dev-3',
        resultado: 'prometeu_pagar',
        data_proximo_contato: '2025-05-25',
      },
    ]

    const res = avaliarElegibilidadeRegua(dev, hist, hoje)
    expect(res.acao).toBe('concluir')
  })

  it('deve respeitar a falta de consentimento LGPD caso não esteja pausado por promessa', () => {
    const dev: DevedorReguaSimulado = {
      id: 'dev-4',
      nome: 'Ana Lima',
      valor_em_aberto: 600,
      status: 'Em atraso',
      consentimento_whatsapp: false,
    }
    const hist: HistoricoSimulado[] = []

    const res = avaliarElegibilidadeRegua(dev, hist, hoje)
    expect(res.acao).toBe('ignorar_lgpd')
  })
})
