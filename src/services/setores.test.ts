import { describe, it, expect } from 'vitest'
import { parseSubdivisoes, mesclarSetoresComFallback } from './setores'
import { SETORES, type SetorConfigRecord } from '@/types/financeiro'

describe('setoresService helpers', () => {
  it('parseSubdivisoes lida com arrays, strings JSON e strings simples', () => {
    expect(parseSubdivisoes([' Honorários ', 'Consultoria', ''])).toEqual([
      'Honorários',
      'Consultoria',
    ])

    expect(parseSubdivisoes('["Abertura de Empresa", "Honorários"]')).toEqual([
      'Abertura de Empresa',
      'Honorários',
    ])

    expect(parseSubdivisoes('Honorários, Consultoria, Serviços Contábeis')).toEqual([
      'Honorários',
      'Consultoria',
      'Serviços Contábeis',
    ])

    expect(parseSubdivisoes(null)).toEqual([])
    expect(parseSubdivisoes(undefined)).toEqual([])
  })

  it('mesclarSetoresComFallback retorna o padrão SETORES quando a coleção estiver vazia', () => {
    const resultado = mesclarSetoresComFallback(null)
    expect(resultado.contabil.subdivisoes).toEqual(SETORES.contabil.subdivisoes)
    expect(resultado.marketing.subdivisoes).toEqual(SETORES.marketing.subdivisoes)
    expect(resultado.cursos_treinamentos.subdivisoes).toEqual(
      SETORES.cursos_treinamentos.subdivisoes,
    )
    expect(resultado.certificado_digital.subdivisoes).toEqual(
      SETORES.certificado_digital.subdivisoes,
    )
  })

  it('mesclarSetoresComFallback substitui subdivisões do setor customizado sem afetar os outros', () => {
    const recordsCustomizados: Partial<SetorConfigRecord>[] = [
      {
        id: '1',
        setor: 'contabil',
        nome: 'Contábil',
        subdivisoes: [
          'Honorários',
          'Consultoria',
          'Serviços Contábeis',
          'Abertura de Empresa',
          'Alteração Cadastral',
        ],
      },
    ]

    const resultado = mesclarSetoresComFallback(recordsCustomizados as SetorConfigRecord[])
    expect(resultado.contabil.subdivisoes).toContain('Abertura de Empresa')
    expect(resultado.contabil.subdivisoes).toContain('Alteração Cadastral')
    expect(resultado.contabil.subdivisoes.length).toBe(5)

    // Os outros continuam intactos com seus padrões
    expect(resultado.marketing.subdivisoes).toEqual(SETORES.marketing.subdivisoes)
    expect(resultado.cursos_treinamentos.subdivisoes).toEqual(
      SETORES.cursos_treinamentos.subdivisoes,
    )
  })
})
