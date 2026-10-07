import { describe, it, expect } from 'vitest'
import {
  limparDigitosTelefone,
  formatarTelefoneExibicao,
  formatarTelefoneWhatsAppLink,
} from './useTelefones'
import {
  TELEFONE_PADRAO_ATENDIMENTO,
  TELEFONE_PADRAO_FINANCEIRO,
  TELEFONE_PADRAO_FINANCEIRO_FIXO,
} from '@/services/configuracoes'

describe('useTelefones helpers', () => {
  it('limpa dígitos corretamente', () => {
    expect(limparDigitosTelefone('(67) 9855-4802')).toBe('6798554802')
    expect(limparDigitosTelefone('(67) 99932-9516')).toBe('67999329516')
    expect(limparDigitosTelefone('')).toBe('')
    expect(limparDigitosTelefone(null)).toBe('')
  })

  it('formata número de atendimento com 8 dígitos pós-DDD (10 dígitos totais)', () => {
    // 6798554802 -> (67) 9855-4802
    expect(formatarTelefoneExibicao('6798554802')).toBe('(67) 9855-4802')
    expect(formatarTelefoneExibicao(TELEFONE_PADRAO_ATENDIMENTO)).toBe('(67) 9855-4802')
  })

  it('formata número do financeiro com 9 dígitos pós-DDD (11 dígitos totais)', () => {
    // 67999329516 -> (67) 99932-9516
    expect(formatarTelefoneExibicao('67999329516')).toBe('(67) 99932-9516')
    expect(formatarTelefoneExibicao(TELEFONE_PADRAO_FINANCEIRO)).toBe('(67) 99932-9516')
  })

  it('formata número fixo do financeiro (67) 3272-5750 (10 dígitos totais)', () => {
    expect(formatarTelefoneExibicao('6732725750')).toBe('(67) 3272-5750')
    expect(formatarTelefoneExibicao(TELEFONE_PADRAO_FINANCEIRO_FIXO)).toBe('(67) 3272-5750')
  })

  it('formata links para wa.me com DDI 55', () => {
    expect(formatarTelefoneWhatsAppLink('6798554802')).toBe('556798554802')
    expect(formatarTelefoneWhatsAppLink('67999329516')).toBe('5567999329516')
    expect(formatarTelefoneWhatsAppLink('5567999329516')).toBe('5567999329516')
  })
})
