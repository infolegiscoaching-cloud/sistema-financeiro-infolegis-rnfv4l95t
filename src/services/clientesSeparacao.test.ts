import { describe, it, expect } from 'vitest'
import pb from '@/lib/pocketbase/client'
import { clientesService } from './clientes'

describe('Validação no banco de dados real: Separação CPF e CNPJ de Clientes', () => {
  it('deve cadastrar empresa PJ com CNPJ com campo CPF vazio e tipo pj', async () => {
    // 1. Criar empresa PJ de teste
    const empresa = await clientesService.criar({
      nome: 'TESTE EMPRESA SEPARACAO LTDA',
      tipo: 'pj',
      cnpj: '11.222.333/0001-81',
      cpf: '',
      cpf_cnpj: '11.222.333/0001-81',
      cidade: 'Brasília',
      estado: 'DF',
    })

    try {
      expect(empresa.id).toBeDefined()
      expect(empresa.tipo).toBe('pj')
      expect(empresa.cnpj).toBe('11.222.333/0001-81')
      expect(empresa.cpf || '').toBe('')

      // 2. Buscar o registro fresco diretamente do banco PocketBase
      const buscado = await clientesService.obterPorId(empresa.id)
      expect(buscado.tipo).toBe('pj')
      expect(buscado.cnpj).toBe('11.222.333/0001-81')
      expect(buscado.cpf || '').toBe('')

      // 3. Simular que alguém abriu a tela / salvou:
      // tipo continua pj e cpf continua vazio mesmo se enviar atualização
      const atualizado = await clientesService.atualizar(empresa.id, {
        nome: 'TESTE EMPRESA SEPARACAO ATUALIZADA LTDA',
        cnpj: '11.222.333/0001-81',
        cpf: '',
        tipo: 'pj',
      })
      expect(atualizado.tipo).toBe('pj')
      expect(atualizado.cnpj).toBe('11.222.333/0001-81')
      expect(atualizado.cpf || '').toBe('')
    } finally {
      // Limpeza do dado de teste
      await clientesService.excluir(empresa.id)
    }
  })

  it('deve cadastrar pessoa física PF com CPF com campo CNPJ vazio e tipo pf', async () => {
    // 1. Criar pessoa física PF de teste
    const pessoa = await clientesService.criar({
      nome: 'TESTE PESSOA FISICA SEPARADA',
      tipo: 'pf',
      cpf: '123.456.789-00',
      cnpj: '',
      cpf_cnpj: '123.456.789-00',
      cidade: 'Campo Grande',
      estado: 'MS',
    })

    try {
      expect(pessoa.id).toBeDefined()
      expect(pessoa.tipo).toBe('pf')
      expect(pessoa.cpf).toBe('123.456.789-00')
      expect(pessoa.cnpj || '').toBe('')

      // 2. Buscar o registro fresco diretamente do banco PocketBase
      const buscado = await clientesService.obterPorId(pessoa.id)
      expect(buscado.tipo).toBe('pf')
      expect(buscado.cpf).toBe('123.456.789-00')
      expect(buscado.cnpj || '').toBe('')
    } finally {
      // Limpeza do dado de teste
      await clientesService.excluir(pessoa.id)
    }
  })

  it('deve manter razão social da empresa e nome do sócio totalmente desvinculados', async () => {
    // 1. Cadastrar empresa PJ com Razão Social e Nome do Sócio
    const cliente = await clientesService.criar({
      nome: 'INFOLEGIS CONSULTORIA E TREINAMENTO LTDA',
      tipo: 'pj',
      nome_socio: 'CLEITON MARTINS',
      cnpj: '12.345.678/0001-90',
    })

    try {
      expect(cliente.id).toBeDefined()
      expect(cliente.nome).toBe('INFOLEGIS CONSULTORIA E TREINAMENTO LTDA')
      expect(cliente.nome_socio).toBe('CLEITON MARTINS')

      // 2. Alterar APENAS o nome do sócio -> Razão social NUNCA pode ser alterada
      const atualizadoSocio = await clientesService.atualizar(cliente.id, {
        nome_socio: 'ROBERTO ALVES DA SILVA',
      })
      expect(atualizadoSocio.nome_socio).toBe('ROBERTO ALVES DA SILVA')
      expect(atualizadoSocio.nome).toBe('INFOLEGIS CONSULTORIA E TREINAMENTO LTDA')

      // 3. Alterar APENAS a razão social -> Nome do sócio permanece intacto
      const atualizadoRazao = await clientesService.atualizar(cliente.id, {
        nome: 'NOVA INFOLEGIS EDUCACIONAL LTDA',
      })
      expect(atualizadoRazao.nome).toBe('NOVA INFOLEGIS EDUCACIONAL LTDA')
      expect(atualizadoRazao.nome_socio).toBe('ROBERTO ALVES DA SILVA')

      // 4. Confirmar persistência no banco
      const fresco = await clientesService.obterPorId(cliente.id)
      expect(fresco.nome).toBe('NOVA INFOLEGIS EDUCACIONAL LTDA')
      expect(fresco.nome_socio).toBe('ROBERTO ALVES DA SILVA')
    } finally {
      await clientesService.excluir(cliente.id)
    }
  })
})
