import { describe, it, expect } from 'vitest'
import { derivarSetorContas } from './derivacaoSetor'

describe('derivarSetorContas', () => {
  it('mantém o setor caso já esteja preenchido', () => {
    expect(
      derivarSetorContas({
        setor: 'marketing',
        origem: 'Cursos',
        curso: 'Curso de Inglês',
        descricao: 'Treinamento',
      }),
    ).toBe('marketing')
  })

  it('deriva cursos_treinamentos se houver curso especificado', () => {
    expect(
      derivarSetorContas({
        setor: '',
        curso: 'Curso de Informática',
        origem: '',
        descricao: 'Mensalidade',
      }),
    ).toBe('cursos_treinamentos')
  })

  it('deriva cursos_treinamentos se origem ou descrição contiver "MATERIAL INGLES" ou termos correlatos', () => {
    expect(
      derivarSetorContas({
        setor: '',
        origem: 'MATERIAL INGLES',
        curso: '',
        descricao: 'Parcela 1',
      }),
    ).toBe('cursos_treinamentos')

    expect(
      derivarSetorContas({
        setor: undefined,
        origem: 'Diversos',
        curso: null,
        descricao: 'MATERIAL INGLES 2026',
      }),
    ).toBe('cursos_treinamentos')
  })

  it('deriva marketing para termos de marketing e publicidade', () => {
    expect(
      derivarSetorContas({
        setor: '',
        origem: 'Campanha Tráfego Pago',
        descricao: 'Anúncios Google',
      }),
    ).toBe('marketing')
  })

  it('deriva certificado_digital para certificados, e-CPF e tokens', () => {
    expect(
      derivarSetorContas({
        setor: '',
        origem: 'Emissão e-CNPJ A1',
        descricao: 'Certificado Digital',
      }),
    ).toBe('certificado_digital')
  })

  it('deriva contabil para termos contábeis ou honorários', () => {
    expect(
      derivarSetorContas({
        setor: '',
        origem: 'Honorários Mensais',
        descricao: 'Escrituração Fiscal',
      }),
    ).toBe('contabil')
  })

  it('aplica fallback "contabil" quando não há dados ou não há correspondência clara', () => {
    expect(
      derivarSetorContas({
        setor: '',
        origem: '',
        curso: '',
        descricao: '',
      }),
    ).toBe('contabil')

    expect(
      derivarSetorContas({
        setor: null,
        origem: 'Outros lançamentos sem definição',
        descricao: 'Avulso 123',
      }),
    ).toBe('contabil')
  })
})
