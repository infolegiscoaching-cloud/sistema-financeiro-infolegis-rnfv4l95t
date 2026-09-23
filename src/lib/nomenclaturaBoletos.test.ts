import { describe, it, expect } from 'vitest'
import {
  NOMENCLATURAS_PADRAO,
  obterPrefixoCurso,
  listarOpcoesNomenclaturas,
  decomporNumeroDocumento,
  formatarTituloBoletoCompleto,
} from './nomenclaturaBoletos'

describe('nomenclaturaBoletos utilitário', () => {
  it('obterPrefixoCurso mapeia corretamente setores/cursos', () => {
    expect(obterPrefixoCurso('Curso de Inglês')).toBe('INGLES')
    expect(obterPrefixoCurso('Curso de Informática')).toBe('INFO')
    expect(obterPrefixoCurso('Assistente Administrativo')).toBe('ADM')
    expect(obterPrefixoCurso('Serviços Contábeis')).toBe('CONT')
    expect(obterPrefixoCurso('Marketing')).toBe('MKT')
    expect(obterPrefixoCurso('Treinamentos')).toBe('TREIN')
    expect(obterPrefixoCurso('Palestras')).toBe('PALEST')
    expect(obterPrefixoCurso('Negociação')).toBe('RENEG')
    expect(obterPrefixoCurso(null)).toBe('INGLES')
  })

  it('obterPrefixoCurso reconhece cursos customizados cadastrados dinamicamente', () => {
    const configMap = {
      ...NOMENCLATURAS_PADRAO,
      'Certificado Digital': 'CERT',
      'Oratória e Comunicação': 'ORAT',
    }

    // Busca exata
    expect(obterPrefixoCurso('Certificado Digital', configMap)).toBe('CERT')
    // Busca por heurística/substring
    expect(obterPrefixoCurso('Turma de Certificado Digital 2026', configMap)).toBe('CERT')
    expect(obterPrefixoCurso('Oratória e Comunicação Avançada', configMap)).toBe('ORAT')
  })

  it('listarOpcoesNomenclaturas inclui cursos novos customizados', () => {
    const configMap = {
      ...NOMENCLATURAS_PADRAO,
      'Certificado Digital': 'CERT',
    }
    const opcoes = listarOpcoesNomenclaturas(configMap)
    expect(opcoes.some((o) => o.label === 'Certificado Digital' && o.prefixo === 'CERT')).toBe(true)
  })

  it('listarOpcoesNomenclaturas lista os prefixos esperados', () => {
    const opcoes = listarOpcoesNomenclaturas()
    const prefixos = opcoes.map((o) => o.prefixo)
    expect(prefixos).toContain('INGLES')
    expect(prefixos).toContain('INFO')
    expect(prefixos).toContain('ADM')
    expect(prefixos).toContain('CONT')
    expect(prefixos).toContain('MKT')
    expect(prefixos).toContain('RENEG')
    expect(prefixos).toContain('TREIN')
    expect(prefixos).toContain('PALEST')
  })

  it('decomporNumeroDocumento separa prefixo conhecido e número de documento', () => {
    const opcoes = listarOpcoesNomenclaturas()

    const r1 = decomporNumeroDocumento('INGLES 26/102007', opcoes)
    expect(r1).toEqual({ prefixo: 'INGLES', numero: '26/102007' })

    const r2 = decomporNumeroDocumento('ADM 00190.00009', opcoes)
    expect(r2).toEqual({ prefixo: 'ADM', numero: '00190.00009' })

    const r3 = decomporNumeroDocumento('26/102007', opcoes)
    expect(r3).toEqual({ prefixo: '', numero: '26/102007' })

    const r4 = decomporNumeroDocumento('', opcoes)
    expect(r4).toEqual({ prefixo: '', numero: '' })

    const r5 = decomporNumeroDocumento(undefined, opcoes)
    expect(r5).toEqual({ prefixo: '', numero: '' })
  })

  it('formatarTituloBoletoCompleto concatena prefixo e número com zero-fill quando aplicável', () => {
    const res = formatarTituloBoletoCompleto('INGLES', '26/102007', 0)
    expect(res).toBe('INGLES 26/102007')

    const resParcela2 = formatarTituloBoletoCompleto('INGLES', '26/102007', 1)
    expect(resParcela2).toBe('INGLES 26/102008')
  })
})
