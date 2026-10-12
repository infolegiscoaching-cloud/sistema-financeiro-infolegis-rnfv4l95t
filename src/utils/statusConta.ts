import { parseDataLocalZerada } from './datasFinanceiras'

export type TipoContaFinanceira = 'receber' | 'pagar'

export type SituacaoContaDerivada = 'recebido' | 'pago' | 'renegociada' | 'vencido' | 'a_vencer'

export interface ObterStatusContaParams {
  status?: string | null
  dataVencimento?: string | null
  tipo: TipoContaFinanceira
  dataBase?: Date
}

export interface StatusContaInfo {
  situacao: SituacaoContaDerivada
  label: string
  badgeClass: string
  corTexto: string
  corIcone: string
  icone: 'CheckCircle2' | 'AlertTriangle' | 'Clock' | 'Handshake'
  isQuitado: boolean
  isVencido: boolean
  isAVencer: boolean
  isRenegociada: boolean
}

/**
 * Deriva o status temporal de uma conta financeira a partir do status do banco e da data de vencimento.
 *
 * Regras:
 * - Com baixa ('recebido' para receber / 'pago' para pagar) => Recebido / Pago (verde)
 * - 'renegociada' (comum em receber) => Renegociada (âmbar)
 * - Sem baixa e vencimento < hoje (data local zerada) => Vencido (vermelho/rose)
 * - Sem baixa e vencimento >= hoje (ou sem vencimento) => A vencer (âmbar)
 */
export function obterStatusConta({
  status,
  dataVencimento,
  tipo,
  dataBase = new Date(),
}: ObterStatusContaParams): StatusContaInfo {
  const statusNorm = (status || 'pendente').trim().toLowerCase()

  // 1. Quitado / Baixado
  if (statusNorm === 'recebido' || (tipo === 'receber' && statusNorm === 'pago')) {
    return {
      situacao: 'recebido',
      label: 'Recebido',
      badgeClass:
        'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 font-medium',
      corTexto: 'text-emerald-400',
      corIcone: 'text-emerald-400',
      icone: 'CheckCircle2',
      isQuitado: true,
      isVencido: false,
      isAVencer: false,
      isRenegociada: false,
    }
  }

  if (statusNorm === 'pago' || (tipo === 'pagar' && statusNorm === 'recebido')) {
    return {
      situacao: 'pago',
      label: 'Pago',
      badgeClass:
        'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 hover:bg-emerald-500/20 font-medium',
      corTexto: 'text-emerald-400',
      corIcone: 'text-emerald-400',
      icone: 'CheckCircle2',
      isQuitado: true,
      isVencido: false,
      isAVencer: false,
      isRenegociada: false,
    }
  }

  // 2. Renegociada
  if (statusNorm === 'renegociada' || statusNorm === 'renegociado') {
    return {
      situacao: 'renegociada',
      label: 'Renegociada',
      badgeClass:
        'bg-purple-500/10 text-purple-400 border border-purple-500/25 hover:bg-purple-500/20 font-medium',
      corTexto: 'text-purple-400',
      corIcone: 'text-purple-400',
      icone: 'Handshake',
      isQuitado: false,
      isVencido: false,
      isAVencer: false,
      isRenegociada: true,
    }
  }

  // 3. Sem data de vencimento informada => tratar como "A vencer"
  if (!dataVencimento) {
    return {
      situacao: 'a_vencer',
      label: 'A vencer',
      badgeClass:
        'bg-amber-500/10 text-amber-400 border border-amber-500/25 hover:bg-amber-500/20 font-medium',
      corTexto: 'text-amber-400',
      corIcone: 'text-amber-400',
      icone: 'Clock',
      isQuitado: false,
      isVencido: false,
      isAVencer: true,
      isRenegociada: false,
    }
  }

  const dataVenc = parseDataLocalZerada(dataVencimento)
  if (!dataVenc) {
    return {
      situacao: 'a_vencer',
      label: 'A vencer',
      badgeClass:
        'bg-amber-500/10 text-amber-400 border border-amber-500/25 hover:bg-amber-500/20 font-medium',
      corTexto: 'text-amber-400',
      corIcone: 'text-amber-400',
      icone: 'Clock',
      isQuitado: false,
      isVencido: false,
      isAVencer: true,
      isRenegociada: false,
    }
  }

  const hoje = new Date(dataBase.getFullYear(), dataBase.getMonth(), dataBase.getDate(), 0, 0, 0, 0)
  const diffMs = dataVenc.getTime() - hoje.getTime()

  // Se vencimento for menor que hoje => Vencido
  if (diffMs < 0) {
    return {
      situacao: 'vencido',
      label: 'Em atraso',
      badgeClass:
        'bg-rose-500/10 text-rose-400 border border-rose-500/25 hover:bg-rose-500/20 font-medium',
      corTexto: 'text-rose-400',
      corIcone: 'text-rose-400',
      icone: 'AlertTriangle',
      isQuitado: false,
      isVencido: true,
      isAVencer: false,
      isRenegociada: false,
    }
  }

  // Se vencimento for hoje ou futuro => A vencer
  return {
    situacao: 'a_vencer',
    label: 'A vencer',
    badgeClass:
      'bg-amber-500/10 text-amber-400 border border-amber-500/25 hover:bg-amber-500/20 font-medium',
    corTexto: 'text-amber-400',
    corIcone: 'text-amber-400',
    icone: 'Clock',
    isQuitado: false,
    isVencido: false,
    isAVencer: true,
    isRenegociada: false,
  }
}
