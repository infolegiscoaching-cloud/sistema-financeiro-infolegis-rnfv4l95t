import { describe, it, expect } from 'vitest'
import {
  NOMENCLATURAS_PADRAO,
  obterPrefixoCurso,
  obterTodasSiglasDoCurso,
  obterCursoPorPrefixo,
  siglaPertenceAoCurso,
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
    expect(obterPrefixoCurso('Empreendedorismo e Negócios')).toBe('CEN')
    expect(obterPrefixoCurso(null)).toBe('INGLES')
  })

  it('matching inambíguo: Empreendedorismo e Negócios puxa APENAS CEN e Negociação puxa APENAS RENEG', () => {
    // Casos para Empreendedorismo e Negócios
    expect(obterPrefixoCurso('Empreendedorismo e Negócios')).toBe('CEN')
    expect(obterPrefixoCurso('Empreendedorismo')).toBe('CEN')
    expect(obterPrefixoCurso('Turma de Empreendedorismo')).toBe('CEN')
    expect(obterPrefixoCurso('Curso de Empreendedorismo e Negócios 2026')).toBe('CEN')
    expect(obterPrefixoCurso('CEN')).toBe('CEN')

    // Casos para Negociação / Acordo
    expect(obterPrefixoCurso('Negociação')).toBe('RENEG')
    expect(obterPrefixoCurso('Renegociação')).toBe('RENEG')
    expect(obterPrefixoCurso('Acordo de Renegociação')).toBe('RENEG')
    expect(obterPrefixoCurso('RENEG')).toBe('RENEG')

    // Garantir que as siglas não se misturam
    expect(siglaPertenceAoCurso('CEN', 'Empreendedorismo e Negócios')).toBe(true)
    expect(siglaPertenceAoCurso('RENEG', 'Empreendedorismo e Negócios')).toBe(false)

    expect(siglaPertenceAoCurso('RENEG', 'Negociação')).toBe(true)
    expect(siglaPertenceAoCurso('CEN', 'Negociação')).toBe(false)

    // Resolução de curso por prefixo
    expect(obterCursoPorPrefixo('CEN')).toBe('Empreendedorismo e Negócios')
    expect(obterCursoPorPrefixo('RENEG')).toBe('Negociação')

    // Todas as siglas retornadas para cada área
    const siglasEmpreend = obterTodasSiglasDoCurso('Empreendedorismo e Negócios')
    expect(siglasEmpreend).toContain('CEN')
    expect(siglasEmpreend).not.toContain('RENEG')

    const siglasReneg = obterTodasSiglasDoCurso('Negociação')
    expect(siglasReneg).toContain('RENEG')
    expect(siglasReneg).not.toContain('CEN')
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

  it('suporta múltiplas siglas por curso e as reconhece em todas as funções', () => {
    const configMulti = {
      ...NOMENCLATURAS_PADRAO,
      'Curso de Inglês': ['INGLES', 'ENG', 'KIDS'],
      'Certificado Digital': ['CERT', 'CD', 'TOKEN'],
    }

    // Todas as siglas retornadas
    expect(obterTodasSiglasDoCurso('Curso de Inglês', configMulti)).toEqual([
      'INGLES',
      'ENG',
      'KIDS',
    ])
    expect(obterPrefixoCurso('Curso de Inglês', configMulti)).toBe('INGLES')

    // Pertencimento
    expect(siglaPertenceAoCurso('ENG', 'Curso de Inglês', configMulti)).toBe(true)
    expect(siglaPertenceAoCurso('KIDS', 'Curso de Inglês', configMulti)).toBe(true)
    expect(siglaPertenceAoCurso('INFO', 'Curso de Inglês', configMulti)).toBe(false)
    expect(siglaPertenceAoCurso('TOKEN', 'Certificado Digital', configMulti)).toBe(true)

    // Localizar curso por prefixo/sigla
    expect(obterCursoPorPrefixo('ENG', configMulti)).toBe('Curso de Inglês')
    expect(obterCursoPorPrefixo('KIDS', configMulti)).toBe('Curso de Inglês')
    expect(obterCursoPorPrefixo('TOKEN', configMulti)).toBe('Certificado Digital')
    expect(obterCursoPorPrefixo('CD', configMulti)).toBe('Certificado Digital')
    expect(obterCursoPorPrefixo('DESCONHECIDO', configMulti)).toBeNull()

    // listarOpcoesNomenclaturas lista cada sigla separadamente para autocompletar
    const opcoes = listarOpcoesNomenclaturas(configMulti)
    expect(opcoes.some((o) => o.label === 'Curso de Inglês' && o.prefixo === 'INGLES')).toBe(true)
    expect(opcoes.some((o) => o.label === 'Curso de Inglês' && o.prefixo === 'ENG')).toBe(true)
    expect(opcoes.some((o) => o.label === 'Curso de Inglês' && o.prefixo === 'KIDS')).toBe(true)
    expect(opcoes.some((o) => o.label === 'Certificado Digital' && o.prefixo === 'TOKEN')).toBe(
      true,
    )

    // Decomposição de número de documento com sigla secundária
    const dec = decomporNumeroDocumento('ENG 26/102007', opcoes)
    expect(dec).toEqual({ prefixo: 'ENG', numero: '26/102007' })
    const decToken = decomporNumeroDocumento('TOKEN 001/2026', opcoes)
    expect(decToken).toEqual({ prefixo: 'TOKEN', numero: '001/2026' })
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
