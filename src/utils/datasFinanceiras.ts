/**
 * Utilitários de datas financeiras infalíveis no fuso horário do Brasil.
 * Evita o bug de new Date("YYYY-MM-DD") assumir UTC meia-noite e virar 21:00 do dia anterior no Brasil (-03:00).
 * Evita também quebras em strings no formato PocketBase "YYYY-MM-DD 12:00:00.000Z".
 */

export interface UrgenciaCalculada {
  dias: number // Negativo = vencida, 0 = vence hoje, Positivo = a vencer
  diasAbs: number
  status: 'vencida' | 'hoje' | 'a_vencer'
  nivel: 'vencida' | 'hoje' | 'urgente_7' | 'alerta_15' | 'futura'
  textoBadge: string
  corClass: string
  badgeClass: string
  rowBorderClass: string
}

/**
 * Retorna a data de hoje no fuso local no formato "YYYY-MM-DD"
 */
export function obterHojeLocalIso(dataRef = new Date()): string {
  const ano = dataRef.getFullYear()
  const mes = String(dataRef.getMonth() + 1).padStart(2, '0')
  const dia = String(dataRef.getDate()).padStart(2, '0')
  return `${ano}-${mes}-${dia}`
}

/**
 * Converte qualquer string de data que comece com YYYY-MM-DD para Date local com horas zeradas (00:00:00.000).
 * NUNCA usa new Date(dataStr) diretamente para evitar conversões UTC indesejadas.
 */
export function parseDataLocalZerada(dataStr?: string | null): Date | null {
  if (!dataStr) return null
  const limpo = dataStr.trim()
  if (limpo.length < 10) return null

  // Pega estritamente os 10 primeiros caracteres (YYYY-MM-DD)
  const ymd = limpo.slice(0, 10)
  const partes = ymd.split('-')
  if (partes.length !== 3) return null

  const ano = parseInt(partes[0], 10)
  const mes = parseInt(partes[1], 10)
  const dia = parseInt(partes[2], 10)

  if (isNaN(ano) || isNaN(mes) || isNaN(dia)) return null

  return new Date(ano, mes - 1, dia, 0, 0, 0, 0)
}

/**
 * Calcula a urgência e diferença exata em dias entre a data de vencimento e a data de hoje (ou dataBase).
 *
 * Regra:
 * - diffDias < 0: Vencida há N dias (status: 'vencida')
 * - diffDias === 0: Vence hoje! (status: 'hoje')
 * - diffDias > 0: Contas com vencimento futuro DEVEM aparecer como A VENCER, NUNCA como vencidas! (status: 'a_vencer')
 */
export function calcularUrgenciaConta(
  dataStr?: string | null,
  dataBase: Date = new Date(),
): UrgenciaCalculada {
  if (!dataStr) {
    return {
      dias: 0,
      diasAbs: 0,
      status: 'a_vencer',
      nivel: 'futura',
      textoBadge: 'Sem data',
      corClass: 'text-slate-600',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      rowBorderClass: 'border-l-4 border-l-slate-300',
    }
  }

  const dataVenc = parseDataLocalZerada(dataStr)
  if (!dataVenc) {
    return {
      dias: 0,
      diasAbs: 0,
      status: 'a_vencer',
      nivel: 'futura',
      textoBadge: 'Data inválida',
      corClass: 'text-slate-600',
      badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
      rowBorderClass: 'border-l-4 border-l-slate-300',
    }
  }

  const hoje = new Date(dataBase.getFullYear(), dataBase.getMonth(), dataBase.getDate(), 0, 0, 0, 0)
  const diffMs = dataVenc.getTime() - hoje.getTime()
  const diffDias = Math.round(diffMs / 86400000)
  const diasAbs = Math.abs(diffDias)

  if (diffDias < 0) {
    return {
      dias: diffDias,
      diasAbs,
      status: 'vencida',
      nivel: 'vencida',
      textoBadge: diasAbs === 1 ? 'Vencida há 1 dia' : `Vencida há ${diasAbs} dias`,
      corClass: 'text-rose-700',
      badgeClass: 'bg-rose-500 hover:bg-rose-500 text-white font-bold shadow-xs',
      rowBorderClass: 'border-l-4 border-l-rose-500 bg-rose-50/20',
    }
  }

  if (diffDias === 0) {
    return {
      dias: 0,
      diasAbs: 0,
      status: 'hoje',
      nivel: 'hoje',
      textoBadge: 'Vence hoje!',
      corClass: 'text-amber-700',
      badgeClass: 'bg-amber-500 hover:bg-amber-500 text-white font-bold animate-pulse shadow-xs',
      rowBorderClass: 'border-l-4 border-l-amber-500 bg-amber-50/25',
    }
  }

  if (diffDias === 1) {
    return {
      dias: 1,
      diasAbs: 1,
      status: 'a_vencer',
      nivel: 'urgente_7',
      textoBadge: 'Vence amanhã',
      corClass: 'text-amber-700',
      badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300 font-semibold',
      rowBorderClass: 'border-l-4 border-l-amber-400 bg-amber-50/15',
    }
  }

  if (diffDias <= 7) {
    return {
      dias: diffDias,
      diasAbs,
      status: 'a_vencer',
      nivel: 'urgente_7',
      textoBadge: `Vence em ${diffDias} dias`,
      corClass: 'text-amber-700',
      badgeClass: 'bg-amber-100 text-amber-900 border border-amber-300 font-semibold',
      rowBorderClass: 'border-l-4 border-l-amber-400 bg-amber-50/15',
    }
  }

  if (diffDias <= 15) {
    return {
      dias: diffDias,
      diasAbs,
      status: 'a_vencer',
      nivel: 'alerta_15',
      textoBadge: `Vence em ${diffDias} dias`,
      corClass: 'text-[#0F4C81]',
      badgeClass: 'bg-blue-50 text-[#0F4C81] border border-blue-200 font-semibold',
      rowBorderClass: 'border-l-4 border-l-[#0F4C81] bg-blue-50/10',
    }
  }

  return {
    dias: diffDias,
    diasAbs,
    status: 'a_vencer',
    nivel: 'futura',
    textoBadge: `Vence em ${diffDias} dias`,
    corClass: 'text-slate-600',
    badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
    rowBorderClass: 'border-l-4 border-l-slate-300',
  }
}
