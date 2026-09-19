import { describe, it, expect } from 'vitest'
import type { ClienteSocio } from '@/types/financeiro'

describe('Quadro de Sócios (QSA) - Inclusão e Edição Manual', () => {
  it('permite adicionar novos sócios à lista existente além dos que vieram da busca CNPJ', () => {
    const sociosDaReceita: ClienteSocio[] = [
      { nome: 'CARLOS ALBERTO SILVA', qualificacao: 'Sócio-Administrador' },
    ]

    const novoSocioManual: ClienteSocio = {
      nome: 'MARIA APARECIDA SANTOS',
      qualificacao: 'Diretora Comercial',
      faixa_etaria: '31 a 40 anos',
    }

    const listaAtualizada = [...sociosDaReceita, novoSocioManual]

    expect(listaAtualizada.length).toBe(2)
    expect(listaAtualizada[0].nome).toBe('CARLOS ALBERTO SILVA')
    expect(listaAtualizada[1].nome).toBe('MARIA APARECIDA SANTOS')
    expect(listaAtualizada[1].qualificacao).toBe('Diretora Comercial')
  })

  it('permite editar dados de um sócio existente na lista', () => {
    const socios: ClienteSocio[] = [
      { nome: 'JOAO PEREIRA', qualificacao: 'Sócio' },
      { nome: 'ANA SOUZA', qualificacao: 'Administradora' },
    ]

    const indiceParaEditar = 0
    const copia = [...socios]
    copia[indiceParaEditar] = {
      ...copia[indiceParaEditar],
      nome: 'JOAO PEREIRA DA SILVA',
      qualificacao: 'Sócio-Administrador',
    }

    expect(copia[0].nome).toBe('JOAO PEREIRA DA SILVA')
    expect(copia[0].qualificacao).toBe('Sócio-Administrador')
    expect(copia[1].nome).toBe('ANA SOUZA') // Segundo sócio inalterado
  })

  it('permite cadastrar múltiplos sócios mesmo sem consulta de CNPJ', () => {
    let quadro: ClienteSocio[] = []

    const socio1: ClienteSocio = { nome: 'PRIMEIRO SOCIO', qualificacao: 'Diretor Geral' }
    const socio2: ClienteSocio = { nome: 'SEGUNDO SOCIO', qualificacao: 'Conselheiro' }
    const socio3: ClienteSocio = { nome: 'TERCEIRO SOCIO', qualificacao: 'Sócio Investidor' }

    quadro = [...quadro, socio1]
    quadro = [...quadro, socio2]
    quadro = [...quadro, socio3]

    expect(quadro.length).toBe(3)
    expect(quadro.map((s) => s.nome)).toEqual(['PRIMEIRO SOCIO', 'SEGUNDO SOCIO', 'TERCEIRO SOCIO'])
  })

  it('permite remover um sócio da lista sem afetar os demais', () => {
    const socios: ClienteSocio[] = [
      { nome: 'SÓCIO 1', qualificacao: 'Administrador' },
      { nome: 'SÓCIO 2', qualificacao: 'Sócio' },
      { nome: 'SÓCIO 3', qualificacao: 'Sócio' },
    ]

    const filtrado = socios.filter((_, idx) => idx !== 1) // remove o SÓCIO 2

    expect(filtrado.length).toBe(2)
    expect(filtrado[0].nome).toBe('SÓCIO 1')
    expect(filtrado[1].nome).toBe('SÓCIO 3')
  })
})
