import { useMemo } from 'react'
import { useConfiguracoes } from '@/contexts/ConfiguracoesContext'
import {
  TELEFONE_PADRAO_ATENDIMENTO,
  TELEFONE_PADRAO_FINANCEIRO,
  TELEFONE_PADRAO_FINANCEIRO_FIXO,
} from '@/services/configuracoes'

export type ContextoTelefone = 'financeiro' | 'atendimento' | 'vendas' | 'geral'

/**
 * Remove todos os caracteres não numéricos
 */
export function limparDigitosTelefone(tel?: string | null): string {
  if (!tel) return ''
  return String(tel).replace(/\D/g, '')
}

/**
 * Formata um número de telefone brasileiro conforme o tamanho (8 ou 9 dígitos com DDD):
 * - 10 dígitos (DDD + 8 dígitos, ex: 6798554802): (67) 9855-4802
 * - 11 dígitos (DDD + 9 dígitos, ex: 67999329516): (67) 99932-9516
 * Suporta também números menores/maiores com fallback seguro.
 */
export function formatarTelefoneExibicao(tel?: string | null): string {
  const digitos = limparDigitosTelefone(tel)
  if (!digitos) return ''

  // Se já tem DDI 55 no início (ex: 5567999329516 ou 556798554802)
  let local = digitos
  if (local.startsWith('55') && (local.length === 12 || local.length === 13)) {
    local = local.slice(2)
  }

  // 11 dígitos: DDD (2) + 9 dígitos (5 + 4) -> (XX) XXXXX-XXXX
  if (local.length === 11) {
    return local.replace(/^(\d{2})(\d{5})(\d{4})$/, '($1) $2-$3')
  }

  // 10 dígitos: DDD (2) + 8 dígitos (4 + 4) -> (XX) XXXX-XXXX
  if (local.length === 10) {
    return local.replace(/^(\d{2})(\d{4})(\d{4})$/, '($1) $2-$3')
  }

  // 9 dígitos (sem DDD): XXXXX-XXXX
  if (local.length === 9) {
    return local.replace(/^(\d{5})(\d{4})$/, '$1-$2')
  }

  // 8 dígitos (sem DDD): XXXX-XXXX
  if (local.length === 8) {
    return local.replace(/^(\d{4})(\d{4})$/, '$1-$2')
  }

  return tel || ''
}

/**
 * Formata para link wa.me/55...
 * Garante o DDI 55 se ausente
 */
export function formatarTelefoneWhatsAppLink(tel?: string | null): string {
  const digitos = limparDigitosTelefone(tel)
  if (!digitos) return ''
  if (digitos.startsWith('55')) return digitos
  return `55${digitos}`
}

export interface TelefonesSistema {
  atendimentoRaw: string
  financeiroRaw: string
  financeiroFixoRaw: string
  atendimentoFormatado: string
  financeiroFormatado: string
  financeiroFixoFormatado: string
  atendimentoWhatsApp: string
  financeiroWhatsApp: string
  obterTelefone: (contexto: ContextoTelefone) => {
    raw: string
    formatado: string
    whatsapp: string
    linkWaMe: (mensagem?: string) => string
  }
}

/**
 * Hook centralizador dos telefones do sistema.
 * Carrega a configuração do backend com fallback para:
 * - Atendimento / Vendas: 6798554802
 * - Financeiro: 67999329516
 */
export function useTelefones(): TelefonesSistema {
  const { emitente } = useConfiguracoes()

  return useMemo(() => {
    const rawAtendimento =
      limparDigitosTelefone(emitente.telefoneAtendimento) || TELEFONE_PADRAO_ATENDIMENTO
    const rawFinanceiro =
      limparDigitosTelefone(emitente.telefoneFinanceiro) || TELEFONE_PADRAO_FINANCEIRO
    const rawFinanceiroFixo = TELEFONE_PADRAO_FINANCEIRO_FIXO

    const formatadoAtendimento = formatarTelefoneExibicao(rawAtendimento)
    const formatadoFinanceiroMovel = formatarTelefoneExibicao(rawFinanceiro)
    const formatadoFinanceiroFixo = formatarTelefoneExibicao(rawFinanceiroFixo)

    // Formatação combinada centralizada para o contexto financeiro: fixo + WhatsApp celular
    const formatadoFinanceiro = `${formatadoFinanceiroFixo} e ${formatadoFinanceiroMovel}`

    const waAtendimento = formatarTelefoneWhatsAppLink(rawAtendimento)
    const waFinanceiro = formatarTelefoneWhatsAppLink(rawFinanceiro)

    const obterTelefone = (contexto: ContextoTelefone) => {
      const isFinanceiro = contexto === 'financeiro'
      const raw = isFinanceiro ? rawFinanceiro : rawAtendimento
      const formatado = isFinanceiro ? formatadoFinanceiro : formatadoAtendimento
      const whatsapp = isFinanceiro ? waFinanceiro : waAtendimento

      const linkWaMe = (mensagem?: string) => {
        const query = mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''
        return `https://wa.me/${whatsapp}${query}`
      }

      return {
        raw,
        formatado,
        whatsapp,
        linkWaMe,
      }
    }

    return {
      atendimentoRaw: rawAtendimento,
      financeiroRaw: rawFinanceiro,
      financeiroFixoRaw: rawFinanceiroFixo,
      atendimentoFormatado: formatadoAtendimento,
      financeiroFormatado: formatadoFinanceiro,
      financeiroFixoFormatado: formatadoFinanceiroFixo,
      atendimentoWhatsApp: waAtendimento,
      financeiroWhatsApp: waFinanceiro,
      obterTelefone,
    }
  }, [emitente.telefoneAtendimento, emitente.telefoneFinanceiro])
}
