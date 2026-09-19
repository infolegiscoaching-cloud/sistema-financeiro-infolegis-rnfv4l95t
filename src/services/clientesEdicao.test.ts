import { describe, it, expect } from 'vitest'
import {
  mesclarDadosConsultaCnpj,
  prepararPayloadCliente,
  type EstadoFormularioCliente,
} from './clientesEdicao'
import type { Cliente } from '@/types/financeiro'
import type { DadosConsultaCnpj } from './cnpj'

describe('Regras de Edição de Clientes: Não Sobrescrever Dados e Preservar Campos Não Tocados', () => {
  const mockDadosReceita: DadosConsultaCnpj = {
    cnpj: '11222333000181',
    cnpjFormatado: '11.222.333/0001-81',
    razaoSocial: 'EMPRESA RECEITA FEDERAL S/A',
    nomeFantasia: 'FANTASIA RECEITA',
    situacaoCadastral: 'ATIVA',
    dataSituacaoCadastral: '2020-01-01',
    cnaePrincipalCodigo: '6201500',
    cnaePrincipalDescricao: 'Desenvolvimento de programas de computador sob encomenda',
    naturezaJuridica: '206-2 - Sociedade Empresária Limitada',
    porte: 'DEMAIS',
    dataAbertura: '2015-05-20',
    capitalSocial: 500000,
    telefone: '(61) 3333-4444',
    email: 'contato@receita.gov.br',
    logradouro: 'AV DAS NACOES',
    numero: '100',
    municipio: 'Brasília',
    uf: 'DF',
    cep: '70000-000',
    enderecoCompleto: 'AV DAS NACOES, nº 100, Brasília - DF, CEP 70000-000',
    quadroSocios: [
      {
        nome: 'SOCIO DA RECEITA 1',
        qualificacao: 'Sócio-Administrador',
      },
      {
        nome: 'SOCIO DA RECEITA 2',
        qualificacao: 'Sócio',
      },
    ],
    fonteUtilizada: 'brasilapi',
    situacaoAtiva: true,
  }

  describe('Requisito (a): Busca de CNPJ no modo edição SÓ preenche campos vazios', () => {
    it('não deve sobrescrever razão social, sócios, situação, CNAE ou qualquer dado já gravado/editado', () => {
      // Cliente já gravado com dados customizados pelo usuário
      const formAtualEdicao: EstadoFormularioCliente = {
        nome: 'MEU CLIENTE CUSTOMIZADO LTDA',
        nomeSocio: 'MEU SOCIO GRAVADO',
        tipo: 'pj',
        cpf: '123.456.789-00',
        cnpj: '11.222.333/0001-81',
        telefone: '', // VAZIO: deve preencher com a Receita
        email: 'email.antigo@empresa.com.br', // PREENCHIDO: não sobrescrever
        endereco: 'RUA ORIGINAL 50', // PREENCHIDO (ex: editado pelo usuário): não sobrescrever!
        observacao: 'Cliente VIP',
        nomeFantasia: 'MINHA FANTASIA', // PREENCHIDO: não sobrescrever
        cidade: '', // VAZIO: deve preencher
        estado: '', // VAZIO: deve preencher
        cep: '', // VAZIO: deve preencher
        situacaoCadastral: 'REGULAR INFOTESTE', // PREENCHIDO: não sobrescrever
        dataSituacaoCadastral: '', // VAZIO: deve preencher
        cnaePrincipalCodigo: '9999999', // PREENCHIDO: não sobrescrever
        cnaePrincipalDescricao: 'Atividade Original', // PREENCHIDO: não sobrescrever
        naturezaJuridica: 'Minha Natureza', // PREENCHIDO: não sobrescrever
        porte: 'ME', // PREENCHIDO: não sobrescrever
        quadroSocios: [{ nome: 'SOCIO MEU JA EXISTENTE', qualificacao: 'Administrador' }], // PREENCHIDO: não sobrescrever
        dataAbertura: '2010-01-01', // PREENCHIDO: não sobrescrever
        capitalSocial: 10000, // PREENCHIDO: não sobrescrever
      }

      const mesclado = mesclarDadosConsultaCnpj(formAtualEdicao, mockDadosReceita, {
        isEdicao: true,
      })

      // 1. Dados gravados/editados NUNCA foram sobrescritos
      expect(mesclado.nome).toBe('MEU CLIENTE CUSTOMIZADO LTDA')
      expect(mesclado.nomeSocio).toBe('MEU SOCIO GRAVADO')
      expect(mesclado.cpf).toBe('123.456.789-00')
      expect(mesclado.cnpj).toBe('11.222.333/0001-81')
      expect(mesclado.email).toBe('email.antigo@empresa.com.br')
      expect(mesclado.endereco).toBe('RUA ORIGINAL 50') // Endereço editado foi preservado!
      expect(mesclado.nomeFantasia).toBe('MINHA FANTASIA')
      expect(mesclado.situacaoCadastral).toBe('REGULAR INFOTESTE')
      expect(mesclado.cnaePrincipalCodigo).toBe('9999999')
      expect(mesclado.cnaePrincipalDescricao).toBe('Atividade Original')
      expect(mesclado.naturezaJuridica).toBe('Minha Natureza')
      expect(mesclado.porte).toBe('ME')
      expect(mesclado.dataAbertura).toBe('2010-01-01')
      expect(mesclado.capitalSocial).toBe(10000)
      expect(mesclado.quadroSocios).toEqual([
        { nome: 'SOCIO MEU JA EXISTENTE', qualificacao: 'Administrador' },
      ])

      // 2. Apenas os campos que estavam vazores foram preenchidos
      expect(mesclado.telefone).toBe('(61) 3333-4444')
      expect(mesclado.cidade).toBe('Brasília')
      expect(mesclado.estado).toBe('DF')
      expect(mesclado.cep).toBe('70000-000')
      expect(mesclado.dataSituacaoCadastral).toBe('2020-01-01')
    })

    it('no modo novo cadastro (isEdicao: false), preenche dados da receita normalmente', () => {
      const formNovo: EstadoFormularioCliente = {
        nome: '',
        nomeSocio: '',
        tipo: 'pj',
        cpf: '',
        cnpj: '11.222.333/0001-81',
        telefone: '',
        email: '',
        endereco: '',
        observacao: '',
        nomeFantasia: '',
        cidade: '',
        estado: '',
        cep: '',
        situacaoCadastral: '',
        dataSituacaoCadastral: '',
        cnaePrincipalCodigo: '',
        cnaePrincipalDescricao: '',
        naturezaJuridica: '',
        porte: '',
        quadroSocios: [],
        dataAbertura: '',
        capitalSocial: undefined,
      }

      const mesclado = mesclarDadosConsultaCnpj(formNovo, mockDadosReceita, { isEdicao: false })

      expect(mesclado.nome).toBe('EMPRESA RECEITA FEDERAL S/A')
      expect(mesclado.nomeFantasia).toBe('FANTASIA RECEITA')
      expect(mesclado.cnaePrincipalCodigo).toBe('6201500')
      expect(mesclado.quadroSocios.length).toBe(2)
      expect(mesclado.nomeSocio).toBe('SOCIO DA RECEITA 1')
      expect(mesclado.situacaoCadastral).toBe('ATIVA')
    })
  })

  describe('Requisito (b): Ao salvar, campo vazio no formulário não pode apagar o valor já gravado no banco', () => {
    const registroOriginalNoBanco: Cliente = {
      id: 'cli_teste_123',
      collectionId: 'pbc_279994318',
      collectionName: 'clientes',
      nome: 'ORGANIZACOES TABAJARA LTDA',
      tipo: 'pj',
      cnpj: '11.222.333/0001-81',
      cpf: '987.654.321-00',
      nome_socio: 'CLEITON MARTINS',
      telefone: '(67) 99999-8888',
      email: 'financeiro@tabajara.com.br',
      endereco: 'AV AFONSO PENA, 1200',
      cidade: 'CAMPO GRANDE',
      estado: 'MS',
      cep: '79000-000',
      nome_fantasia: 'TABAJARA ASSESSORIA',
      situacao_cadastral: 'ATIVA',
      cnae_principal_codigo: '6920-6/01',
      cnae_principal_descricao: 'Atividades de contabilidade',
      natureza_juridica: '206-2',
      porte: 'ME',
      quadro_socios: [{ nome: 'CLEITON MARTINS', qualificacao: 'Sócio-Administrador' }],
      data_abertura: '2018-03-10',
      capital_social: 50000,
      created: '2026-01-01',
      updated: '2026-01-01',
    }

    it('deve preservar todos os valores gravados no banco quando campos estiverem vazios no formulário e não foram tocados', () => {
      // Simula que o usuário abriu para editar, apenas alterou o endereço
      // e outros campos vieram vazios (ou não foram alterados)
      const formComEnderecoAlterado: EstadoFormularioCliente = {
        nome: 'ORGANIZACOES TABAJARA LTDA',
        nomeSocio: 'CLEITON MARTINS',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '987.654.321-00',
        endereco: 'NOVO ENDEREÇO: RUA DAS PALMEIRAS, 500', // Campo tocado/alterado
        telefone: '', // Vazio no form (ex: não carregou ou não foi preenchido)
        email: '', // Vazio no form
        cidade: '', // Vazio
        estado: '', // Vazio
        cep: '', // Vazio
        observacao: '',
        nomeFantasia: '', // Vazio
        situacaoCadastral: '', // Vazio
        dataSituacaoCadastral: '',
        cnaePrincipalCodigo: '', // Vazio
        cnaePrincipalDescricao: '', // Vazio
        naturezaJuridica: '', // Vazio
        porte: '', // Vazio
        quadroSocios: [], // Vazio
        dataAbertura: '', // Vazio
        capitalSocial: undefined, // Vazio
      }

      // O usuário tocou apenas no endereço
      const camposTocados = new Set<string>(['endereco'])

      const payload = prepararPayloadCliente({
        form: formComEnderecoAlterado,
        registroOriginal: registroOriginalNoBanco,
        camposTocados,
        tipoFinal: 'pj',
        nomeFinal: 'ORGANIZACOES TABAJARA LTDA',
        socioFinal: 'CLEITON MARTINS',
        cpfFinal: '987.654.321-00',
        cnpjFinal: '11.222.333/0001-81',
        cpfCnpjPrincipal: '11.222.333/0001-81',
      })

      // Endereço novo foi salvo:
      expect(payload.endereco).toBe('NOVO ENDEREÇO: RUA DAS PALMEIRAS, 500')

      // Todos os outros campos preservaram o valor do banco original (NÃO foram apagados com string vazia)
      expect(payload.telefone).toBe('(67) 99999-8888')
      expect(payload.email).toBe('financeiro@tabajara.com.br')
      expect(payload.cidade).toBe('CAMPO GRANDE')
      expect(payload.estado).toBe('MS')
      expect(payload.cep).toBe('79000-000')
      expect(payload.nome_fantasia).toBe('TABAJARA ASSESSORIA')
      expect(payload.situacao_cadastral).toBe('ATIVA')
      expect(payload.cnae_principal_codigo).toBe('6920-6/01')
      expect(payload.cnae_principal_descricao).toBe('Atividades de contabilidade')
      expect(payload.natureza_juridica).toBe('206-2')
      expect(payload.porte).toBe('ME')
      expect(payload.quadro_socios).toEqual([
        { nome: 'CLEITON MARTINS', qualificacao: 'Sócio-Administrador' },
      ])
      expect(payload.data_abertura).toBe('2018-03-10')
      expect(payload.capital_social).toBe(50000)
    })
  })

  describe('Requisito (c): Usuário limpa um campo de propósito e salva -> campo é gravado vazio', () => {
    const registroOriginalNoBanco: Cliente = {
      id: 'cli_teste_456',
      collectionId: 'pbc_279994318',
      collectionName: 'clientes',
      nome: 'EMPRESA COM DADOS PARA LIMPAR LTDA',
      tipo: 'pj',
      cnpj: '11.222.333/0001-81',
      telefone: '(67) 3333-2222',
      email: 'remover@meuemail.com',
      observacao: 'Observacao antiga',
      cidade: 'CAMPO GRANDE',
      created: '2026-01-01',
      updated: '2026-01-01',
    }

    it('deve gravar vazio quando o usuário ativamente limpou o campo no formulário', () => {
      // O usuário abriu o formulário e apagou telefone, email e observacao de propósito
      const formAposLimpar: EstadoFormularioCliente = {
        nome: 'EMPRESA COM DADOS PARA LIMPAR LTDA',
        nomeSocio: '',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '',
        endereco: 'RUA TESTE',
        telefone: '', // Limpou de propósito
        email: '', // Limpou de propósito
        observacao: '', // Limpou de propósito
        cidade: '', // NÃO tocou neste campo (veio vazio ou não editou)
        estado: '',
        cep: '',
        nomeFantasia: '',
        situacaoCadastral: '',
        dataSituacaoCadastral: '',
        cnaePrincipalCodigo: '',
        cnaePrincipalDescricao: '',
        naturezaJuridica: '',
        porte: '',
        quadroSocios: [],
        dataAbertura: '',
        capitalSocial: undefined,
      }

      // Os campos telefone, email e observacao foram tocados pelo usuário
      const camposTocados = new Set<string>(['telefone', 'email', 'observacao'])

      const payload = prepararPayloadCliente({
        form: formAposLimpar,
        registroOriginal: registroOriginalNoBanco,
        camposTocados,
        tipoFinal: 'pj',
        nomeFinal: 'EMPRESA COM DADOS PARA LIMPAR LTDA',
        socioFinal: '',
        cpfFinal: '',
        cnpjFinal: '11.222.333/0001-81',
        cpfCnpjPrincipal: '11.222.333/0001-81',
      })

      // Campos limpos de propósito devem ser salvos vazios:
      expect(payload.telefone).toBe('')
      expect(payload.email).toBe('')
      expect(payload.observacao).toBe('')

      // Campo NÃO tocado preserva o original do banco:
      expect(payload.cidade).toBe('CAMPO GRANDE')
    })
  })
})
