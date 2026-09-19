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

  it('deve criar cliente PJ com CNPJ válido e CPF do sócio vazio com sucesso no banco real', async () => {
    // Caso de uso relatado pelo usuário: empresa PJ preenchida via CNPJ com CPF do sócio vazio
    const cliente = await clientesService.criar({
      nome: 'CLEITON DA SILVA FRUTUOSO',
      tipo: 'pj',
      cnpj: '22.587.394/0001-69',
      cpf: '',
      nome_socio: '',
      cpf_cnpj: '22.587.394/0001-69',
      cidade: 'Sidrolândia',
      estado: 'MS',
    })

    try {
      expect(cliente.id).toBeDefined()
      expect(cliente.nome).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(cliente.cnpj).toBe('22.587.394/0001-69')
      expect(cliente.tipo).toBe('pj')
      expect(cliente.cpf || '').toBe('')
      expect(cliente.nome_socio || '').toBe('')

      // Validar persistência lendo diretamente do banco PocketBase
      const lido = await clientesService.obterPorId(cliente.id)
      expect(lido.id).toBe(cliente.id)
      expect(lido.nome).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(lido.cnpj).toBe('22.587.394/0001-69')
      expect(lido.cpf || '').toBe('')
    } finally {
      await clientesService.excluir(cliente.id)
    }
  })

  it('deve criar cliente PF com CPF válido e sem CNPJ com sucesso no banco real', async () => {
    // Caso PF exclusivo sem CNPJ
    const clientePF = await clientesService.criar({
      nome: 'ANA PAULA FERREIRA',
      tipo: 'pf',
      cpf: '987.654.321-00',
      cnpj: '',
      cpf_cnpj: '987.654.321-00',
      cidade: 'Campo Grande',
      estado: 'MS',
    })

    try {
      expect(clientePF.id).toBeDefined()
      expect(clientePF.nome).toBe('ANA PAULA FERREIRA')
      expect(clientePF.cpf).toBe('987.654.321-00')
      expect(clientePF.cnpj || '').toBe('')
      expect(clientePF.tipo).toBe('pf')

      const lido = await clientesService.obterPorId(clientePF.id)
      expect(lido.nome).toBe('ANA PAULA FERREIRA')
      expect(lido.cpf).toBe('987.654.321-00')
      expect(lido.cnpj || '').toBe('')
    } finally {
      await clientesService.excluir(clientePF.id)
    }
  })

  it('deve salvar com bloco oposto preenchido e preservar ambos os lados sem exclusão mútua (tipo não condiciona gravação)', async () => {
    // Requisito 1: Ao selecionar Pessoa Física com dados da PJ preenchidos (ou vice-versa), salvar os dois blocos juntos
    const clienteMisto = await clientesService.criar({
      nome: 'FRUTUOSO CONTABILIDADE LTDA',
      tipo: 'pf', // Selecionou PF mesmo com dados de PJ
      cnpj: '22.587.394/0001-69',
      cpf: '123.456.789-00',
      nome_socio: 'CLEITON DA SILVA FRUTUOSO',
      cidade: 'Sidrolândia',
      estado: 'MS',
    })

    try {
      expect(clienteMisto.id).toBeDefined()
      expect(clienteMisto.nome).toBe('FRUTUOSO CONTABILIDADE LTDA')
      expect(clienteMisto.cnpj).toBe('22.587.394/0001-69')
      expect(clienteMisto.nome_socio).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(clienteMisto.cpf).toBe('123.456.789-00')

      // Verificar leitura fresca
      const lido = await clientesService.obterPorId(clienteMisto.id)
      expect(lido.nome).toBe('FRUTUOSO CONTABILIDADE LTDA')
      expect(lido.cnpj).toBe('22.587.394/0001-69')
      expect(lido.nome_socio).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(lido.cpf).toBe('123.456.789-00')

      // Alterar tipo para 'pj' via atualização mantendo ambos os blocos
      const atualizado = await clientesService.atualizar(clienteMisto.id, {
        tipo: 'pj',
      })
      expect(atualizado.tipo).toBe('pj')
      expect(atualizado.cnpj).toBe('22.587.394/0001-69')
      expect(atualizado.nome_socio).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(atualizado.cpf).toBe('123.456.789-00')
    } finally {
      await clientesService.excluir(clienteMisto.id)
    }
  })

  it('deve preservar ambos os dados de PF (nome do sócio e CPF) e PJ (razão social e CNPJ) ao editar outros campos (ex.: telefone)', async () => {
    // Validação mandatória do requisito:
    // Criar cliente gravando razão social, CNPJ, nome do sócio e CPF
    const cliente = await clientesService.criar({
      nome: 'EMPRESA ALFA SERVICOS LTDA',
      tipo: 'pj',
      cnpj: '11.222.333/0001-44',
      nome_socio: 'MARIA APARECIDA DOS SANTOS',
      cpf: '123.456.789-00',
      telefone: '(61) 98888-1111',
      email: 'contato@alfaservicos.com.br',
    })

    try {
      expect(cliente.id).toBeDefined()
      expect(cliente.nome).toBe('EMPRESA ALFA SERVICOS LTDA')
      expect(cliente.cnpj).toBe('11.222.333/0001-44')
      expect(cliente.nome_socio).toBe('MARIA APARECIDA DOS SANTOS')
      expect(cliente.cpf).toBe('123.456.789-00')

      // Atualizar APENAS o telefone
      const atualizadoTel = await clientesService.atualizar(cliente.id, {
        telefone: '(61) 99999-2222',
      })

      expect(atualizadoTel.telefone).toBe('(61) 99999-2222')
      expect(atualizadoTel.nome).toBe('EMPRESA ALFA SERVICOS LTDA')
      expect(atualizadoTel.cnpj).toBe('11.222.333/0001-44')
      expect(atualizadoTel.nome_socio).toBe('MARIA APARECIDA DOS SANTOS')
      expect(atualizadoTel.cpf).toBe('123.456.789-00')

      // Atualizar apenas o sócio e CPF -> Razão Social e CNPJ permanecem intactos
      const atualizadoPF = await clientesService.atualizar(cliente.id, {
        nome_socio: 'CARLOS ALBERTO PEREIRA',
        cpf: '987.654.321-99',
      })
      expect(atualizadoPF.nome_socio).toBe('CARLOS ALBERTO PEREIRA')
      expect(atualizadoPF.cpf).toBe('987.654.321-99')
      expect(atualizadoPF.nome).toBe('EMPRESA ALFA SERVICOS LTDA')
      expect(atualizadoPF.cnpj).toBe('11.222.333/0001-44')

      // Atualizar apenas a Razão Social e CNPJ -> Sócio e CPF permanecem intactos
      const atualizadoPJ = await clientesService.atualizar(cliente.id, {
        nome: 'NOVA EMPRESA BETA LTDA',
        cnpj: '55.666.777/0001-88',
      })
      expect(atualizadoPJ.nome).toBe('NOVA EMPRESA BETA LTDA')
      expect(atualizadoPJ.cnpj).toBe('55.666.777/0001-88')
      expect(atualizadoPJ.nome_socio).toBe('CARLOS ALBERTO PEREIRA')
      expect(atualizadoPJ.cpf).toBe('987.654.321-99')

      // Verificar persistência final
      const persistido = await clientesService.obterPorId(cliente.id)
      expect(persistido.nome).toBe('NOVA EMPRESA BETA LTDA')
      expect(persistido.cnpj).toBe('55.666.777/0001-88')
      expect(persistido.nome_socio).toBe('CARLOS ALBERTO PEREIRA')
      expect(persistido.cpf).toBe('987.654.321-99')
      expect(persistido.telefone).toBe('(61) 99999-2222')
    } finally {
      await clientesService.excluir(cliente.id)
    }
  })

  it('deve validar no banco real que alterar endereço de cliente PJ existente preserva razão social, CNPJ, sócio, CPF e contatos intactos', async () => {
    // Cenário real reportado pelo usuário:
    // "quando vai editar o campo do endereço porque puxou os dados apaga a outra parte também"
    // Criamos um cliente PJ com dados completos:
    const clienteOriginal = await clientesService.criar({
      nome: 'INFOLEGIS TECNOLOGIA E AUDITORIA LTDA',
      tipo: 'pj',
      cnpj: '11.222.333/0001-81',
      nome_socio: 'CLEITON MARTINS DO VALE',
      cpf: '123.456.789-00',
      telefone: '(67) 98765-4321',
      email: 'financeiro@infolegis.com.br',
      endereco: 'RUA ORIGINAL, 100 - CENTRO',
      cidade: 'CAMPO GRANDE',
      estado: 'MS',
      cep: '79000-000',
      nome_fantasia: 'INFOLEGIS AUDITORIA',
      situacao_cadastral: 'ATIVA',
      cnae_principal_codigo: '6920-6/01',
      cnae_principal_descricao: 'Atividades de contabilidade',
    })

    try {
      expect(clienteOriginal.id).toBeDefined()
      expect(clienteOriginal.nome).toBe('INFOLEGIS TECNOLOGIA E AUDITORIA LTDA')
      expect(clienteOriginal.cnpj).toBe('11.222.333/0001-81')
      expect(clienteOriginal.nome_socio).toBe('CLEITON MARTINS DO VALE')
      expect(clienteOriginal.cpf).toBe('123.456.789-00')
      expect(clienteOriginal.telefone).toBe('(67) 98765-4321')
      expect(clienteOriginal.email).toBe('financeiro@infolegis.com.br')
      expect(clienteOriginal.endereco).toBe('RUA ORIGINAL, 100 - CENTRO')

      // Simular a edição onde o usuário altera APENAS o endereço:
      const payloadAtualizacao = {
        endereco: 'NOVO ENDEREÇO ALTERADO: AV AFONSO PENA, 3500 - JARDIM DOS ESTADOS',
        // Campos preservados do original:
        nome: clienteOriginal.nome,
        nome_socio: clienteOriginal.nome_socio,
        cnpj: clienteOriginal.cnpj,
        cpf: clienteOriginal.cpf,
        telefone: clienteOriginal.telefone,
        email: clienteOriginal.email,
        cidade: clienteOriginal.cidade,
        estado: clienteOriginal.estado,
        cep: clienteOriginal.cep,
        nome_fantasia: clienteOriginal.nome_fantasia,
        situacao_cadastral: clienteOriginal.situacao_cadastral,
      }

      const atualizado = await clientesService.atualizar(clienteOriginal.id, payloadAtualizacao)

      // Verificar que o endereço mudou:
      expect(atualizado.endereco).toBe(
        'NOVO ENDEREÇO ALTERADO: AV AFONSO PENA, 3500 - JARDIM DOS ESTADOS',
      )
      // Conferir que razão social, CNPJ, sócio, CPF e contatos permanecem intactos:
      expect(atualizado.nome).toBe('INFOLEGIS TECNOLOGIA E AUDITORIA LTDA')
      expect(atualizado.cnpj).toBe('11.222.333/0001-81')
      expect(atualizado.nome_socio).toBe('CLEITON MARTINS DO VALE')
      expect(atualizado.cpf).toBe('123.456.789-00')
      expect(atualizado.telefone).toBe('(67) 98765-4321')
      expect(atualizado.email).toBe('financeiro@infolegis.com.br')
      expect(atualizado.cidade).toBe('CAMPO GRANDE')
      expect(atualizado.estado).toBe('MS')

      // Verificar buscando diretamente do banco de dados PocketBase:
      const lidoDoBanco = await clientesService.obterPorId(clienteOriginal.id)
      expect(lidoDoBanco.endereco).toBe(
        'NOVO ENDEREÇO ALTERADO: AV AFONSO PENA, 3500 - JARDIM DOS ESTADOS',
      )
      expect(lidoDoBanco.nome).toBe('INFOLEGIS TECNOLOGIA E AUDITORIA LTDA')
      expect(lidoDoBanco.cnpj).toBe('11.222.333/0001-81')
      expect(lidoDoBanco.nome_socio).toBe('CLEITON MARTINS DO VALE')
      expect(lidoDoBanco.cpf).toBe('123.456.789-00')
      expect(lidoDoBanco.telefone).toBe('(67) 98765-4321')
      expect(lidoDoBanco.email).toBe('financeiro@infolegis.com.br')
    } finally {
      await clientesService.excluir(clienteOriginal.id)
    }
  })

  it('deve persistir e separar no banco real o endereço do sócio e o endereço da empresa PJ, mantendo o tipo PF selecionado mesmo com CNPJ gravado', async () => {
    // Caso de Cliente MEI: cadastrado como PF, possui CNPJ e endereço residencial separado do endereço comercial
    const clienteMeiCriado = await clientesService.criar({
      nome: 'PAULO CESAR MEI',
      tipo: 'pf', // Selecionado como PF pelo usuário
      nome_socio: 'PAULO CESAR MARTINS',
      cpf: '333.444.555-66',
      cnpj: '22.333.444/0001-55',
      // Endereço Comercial da Empresa PJ
      endereco: 'AV AFONSO PENA, 500, SALA 12',
      cidade: 'CAMPO GRANDE',
      estado: 'MS',
      cep: '79005-000',
      // Endereço Residencial Próprio do Sócio PF
      endereco_socio: 'RUA DAS FLORES, 120, CASA',
      cidade_socio: 'DOURADOS',
      estado_socio: 'MS',
      cep_socio: '79800-111',
    })

    try {
      expect(clienteMeiCriado.id).toBeDefined()
      expect(clienteMeiCriado.tipo).toBe('pf')
      expect(clienteMeiCriado.cnpj).toBe('22.333.444/0001-55')
      expect(clienteMeiCriado.cpf).toBe('333.444.555-66')
      expect(clienteMeiCriado.endereco).toBe('AV AFONSO PENA, 500, SALA 12')
      expect(clienteMeiCriado.endereco_socio).toBe('RUA DAS FLORES, 120, CASA')
      expect(clienteMeiCriado.cidade_socio).toBe('DOURADOS')

      // Simular edição que altera APENAS o endereço residencial do sócio:
      const atualizado = await clientesService.atualizar(clienteMeiCriado.id, {
        tipo: 'pf', // Usuário manteve PF
        endereco_socio: 'NOVA RUA DO SOCIO, 999',
        cidade_socio: 'BONITO',
        estado_socio: 'MS',
        cep_socio: '79290-000',
      })

      // O tipo PF é preservado, o endereço da PJ não muda e o do sócio é atualizado:
      expect(atualizado.tipo).toBe('pf')
      expect(atualizado.endereco).toBe('AV AFONSO PENA, 500, SALA 12')
      expect(atualizado.endereco_socio).toBe('NOVA RUA DO SOCIO, 999')
      expect(atualizado.cidade_socio).toBe('BONITO')

      // Verificar direto no PocketBase:
      const lido = await clientesService.obterPorId(clienteMeiCriado.id)
      expect(lido.tipo).toBe('pf')
      expect(lido.cnpj).toBe('22.333.444/0001-55')
      expect(lido.endereco).toBe('AV AFONSO PENA, 500, SALA 12')
      expect(lido.endereco_socio).toBe('NOVA RUA DO SOCIO, 999')
      expect(lido.cidade_socio).toBe('BONITO')
    } finally {
      await clientesService.excluir(clienteMeiCriado.id)
    }
  })
})
