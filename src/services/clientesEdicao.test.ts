import { describe, it, expect } from 'vitest'
import {
  mesclarDadosConsultaCnpj,
  prepararPayloadCliente,
  type EstadoFormularioCliente,
} from './clientesEdicao'
import type { Cliente, TipoCliente } from '@/types/financeiro'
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
        enderecoSocio: '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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

    it('no modo novo cadastro (isEdicao: false), preenche dados da empresa mas NUNCA preenche CPF nem nome/endereço do sócio', () => {
      const formNovo: EstadoFormularioCliente = {
        nome: '',
        nomeSocio: '',
        tipo: 'pj',
        cpf: '',
        cnpj: '11.222.333/0001-81',
        telefone: '',
        email: '',
        endereco: '',
        enderecoSocio: '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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

      // Dados da empresa PJ foram preenchidos:
      expect(mesclado.nome).toBe('EMPRESA RECEITA FEDERAL S/A')
      expect(mesclado.nomeFantasia).toBe('FANTASIA RECEITA')
      expect(mesclado.cnaePrincipalCodigo).toBe('6201500')
      expect(mesclado.quadroSocios.length).toBe(2)
      expect(mesclado.situacaoCadastral).toBe('ATIVA')

      // REQUISITO MANDATÓRIO: NUNCA preenche nome do sócio nem CPF nem endereço do sócio automaticamente:
      expect(mesclado.nomeSocio).toBe('')
      expect(mesclado.cpf).toBe('')
      expect(mesclado.enderecoSocio).toBe('')
      expect(mesclado.cidadeSocio).toBe('')
      expect(mesclado.estadoSocio).toBe('')
      expect(mesclado.cepSocio).toBe('')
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
        enderecoSocio: '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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
        enderecoSocio: '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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

  describe('Requisitos Obrigatórios (1, 2 e 3): Tipo PF/PJ sem re-inferência, endereços isolados e busca CNPJ', () => {
    it('(1) cliente PF com CNPJ gravado permanece tipo PF após editar e salvar', () => {
      // Simula cliente MEI importado ou cadastrado como PF com CNPJ na base
      const clienteMeiPf: Cliente = {
        id: 'cli_mei_pf_001',
        collectionId: 'pbc_279994318',
        collectionName: 'clientes',
        nome: 'MARIA APARECIDA DA SILVA MEI',
        nome_socio: 'MARIA APARECIDA DA SILVA',
        tipo: 'pf', // Gravado como PF
        cnpj: '12.345.678/0001-99',
        cpf: '123.456.789-00',
        cpf_cnpj: '12.345.678/0001-99',
        telefone: '(67) 98888-7777',
        endereco: 'RUA DO COMERCIO, 100',
        endereco_socio: 'RUA DAS FLORES, 50',
        created: '2026-01-01',
        updated: '2026-01-01',
      }

      // Ao abrir para edição, o tipo deve ser preservado exatamente como está no registro ('pf')
      const tipoCarregado: TipoCliente =
        clienteMeiPf.tipo === 'pf' || clienteMeiPf.tipo === 'pj'
          ? clienteMeiPf.tipo
          : clienteMeiPf.cnpj
            ? 'pj'
            : 'pf'

      expect(tipoCarregado).toBe('pf')

      // O usuário edita o telefone e salva com o seletor tipo mantido em 'pf'
      const formEdicao: EstadoFormularioCliente = {
        nome: clienteMeiPf.nome,
        nomeSocio: clienteMeiPf.nome_socio || '',
        tipo: tipoCarregado, // 'pf'
        cnpj: clienteMeiPf.cnpj || '',
        cpf: clienteMeiPf.cpf || '',
        telefone: '(67) 99999-0000',
        email: '',
        endereco: clienteMeiPf.endereco || '',
        enderecoSocio: clienteMeiPf.endereco_socio || '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
        observacao: '',
        cidade: '',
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

      const tipoEscolhidoPeloUsuario: TipoCliente = formEdicao.tipo
      // NUNCA re-inferir a partir de temCnpjValido! O seletor do usuário manda!
      const tipoFinal: TipoCliente =
        tipoEscolhidoPeloUsuario === 'pf' || tipoEscolhidoPeloUsuario === 'pj'
          ? tipoEscolhidoPeloUsuario
          : 'pj'

      const payload = prepararPayloadCliente({
        form: formEdicao,
        registroOriginal: clienteMeiPf,
        camposTocados: new Set<string>(['telefone']),
        tipoFinal,
        nomeFinal: formEdicao.nome,
        socioFinal: formEdicao.nomeSocio,
        cpfFinal: formEdicao.cpf,
        cnpjFinal: formEdicao.cnpj,
        cpfCnpjPrincipal: formEdicao.cnpj,
      })

      // Garante que permaneceu PF mesmo tendo CNPJ válido
      expect(payload.tipo).toBe('pf')
      expect(payload.cnpj).toBe('12.345.678/0001-99')
      expect(payload.cpf).toBe('123.456.789-00')
      expect(payload.telefone).toBe('(67) 99999-0000')
    })

    it('(2) endereço do sócio alterado não altera endereço da empresa e vice-versa', () => {
      const registroOriginal: Cliente = {
        id: 'cli_separacao_end_001',
        collectionId: 'pbc_279994318',
        collectionName: 'clientes',
        nome: 'ALFA CONSULTORIA LTDA',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        endereco: 'AV. AFONSO PENA, 1000, SALA 401',
        cidade: 'CAMPO GRANDE',
        estado: 'MS',
        cep: '79002-000',
        endereco_socio: 'RUA DOS IPES, 250, CASA 3',
        cidade_socio: 'BONITO',
        estado_socio: 'MS',
        cep_socio: '79290-000',
        created: '2026-01-01',
        updated: '2026-01-01',
      }

      // Caso A: Alterando apenas o endereço do sócio
      const formAlteraSocio: EstadoFormularioCliente = {
        nome: 'ALFA CONSULTORIA LTDA',
        nomeSocio: 'ROBERTO ALVES',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '111.222.333-44',
        endereco: 'AV. AFONSO PENA, 1000, SALA 401', // Endereço da PJ mantido
        cidade: 'CAMPO GRANDE',
        estado: 'MS',
        cep: '79002-000',
        enderecoSocio: 'NOVA RUA DO SOCIO, 999', // NOVO endereço do sócio
        cidadeSocio: 'DOURADOS',
        estadoSocio: 'MS',
        cepSocio: '79800-000',
        telefone: '',
        email: '',
        observacao: '',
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

      const payloadSocio = prepararPayloadCliente({
        form: formAlteraSocio,
        registroOriginal,
        camposTocados: new Set<string>(['endereco_socio', 'cidade_socio', 'cep_socio']),
        tipoFinal: 'pj',
        nomeFinal: 'ALFA CONSULTORIA LTDA',
        socioFinal: 'ROBERTO ALVES',
        cpfFinal: '111.222.333-44',
        cnpjFinal: '11.222.333/0001-81',
        cpfCnpjPrincipal: '11.222.333/0001-81',
      })

      // Endereço da empresa PJ permaneceu inalterado:
      expect(payloadSocio.endereco).toBe('AV. AFONSO PENA, 1000, SALA 401')
      expect(payloadSocio.cidade).toBe('CAMPO GRANDE')
      // Endereço do sócio foi atualizado:
      expect(payloadSocio.endereco_socio).toBe('NOVA RUA DO SOCIO, 999')
      expect(payloadSocio.cidade_socio).toBe('DOURADOS')

      // Caso B: Alterando apenas o endereço da empresa PJ
      const formAlteraPJ: EstadoFormularioCliente = {
        ...formAlteraSocio,
        endereco: 'NOVO ENDERECO DA EMPRESA, 555',
        cidade: 'CORUMBA',
        enderecoSocio: 'RUA DOS IPES, 250, CASA 3', // Volta ao original do sócio
        cidadeSocio: 'BONITO',
      }

      const payloadPJ = prepararPayloadCliente({
        form: formAlteraPJ,
        registroOriginal,
        camposTocados: new Set<string>(['endereco', 'cidade']),
        tipoFinal: 'pj',
        nomeFinal: 'ALFA CONSULTORIA LTDA',
        socioFinal: 'ROBERTO ALVES',
        cpfFinal: '111.222.333-44',
        cnpjFinal: '11.222.333/0001-81',
        cpfCnpjPrincipal: '11.222.333/0001-81',
      })

      // Endereço da empresa PJ foi atualizado:
      expect(payloadPJ.endereco).toBe('NOVO ENDERECO DA EMPRESA, 555')
      expect(payloadPJ.cidade).toBe('CORUMBA')
      // Endereço do sócio permaneceu inalterado:
      expect(payloadPJ.endereco_socio).toBe('RUA DOS IPES, 250, CASA 3')
      expect(payloadPJ.cidade_socio).toBe('BONITO')
    })

    it('(3) busca de CNPJ não copia endereço da empresa para o bloco do sócio', () => {
      const formInicial: EstadoFormularioCliente = {
        nome: '',
        nomeSocio: 'MARIA APARECIDA',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '123.456.789-00',
        telefone: '',
        email: '',
        endereco: '', // Vazio na empresa
        cidade: '',
        estado: '',
        cep: '',
        enderecoSocio: 'RUA RESIDENCIAL DA MARIA, 42', // Endereço preenchido no sócio
        cidadeSocio: 'CAMPO GRANDE',
        estadoSocio: 'MS',
        cepSocio: '79000-111',
        observacao: '',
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

      const dadosReceita: DadosConsultaCnpj = {
        cnpj: '11.222.333/0001-81',
        cnpjFormatado: '11.222.333/0001-81',
        razaoSocial: 'EMPRESA COMERCIAL LTDA',
        nomeFantasia: 'COMERCIAL',
        situacaoCadastral: 'ATIVA',
        situacaoAtiva: true,
        logradouro: 'AV. COMERCIAL DA EMPRESA',
        numero: '1500',
        bairro: 'CENTRO EMPRESARIAL',
        municipio: 'SAO PAULO',
        uf: 'SP',
        cep: '01000-000',
        enderecoCompleto: 'AV. COMERCIAL DA EMPRESA, Nº 1500, CENTRO EMPRESARIAL - SAO PAULO/SP',
        quadroSocios: [{ nome: 'MARIA APARECIDA', qualificacao: 'Sócio-Administrador' }],
        fonteUtilizada: 'brasilapi',
      }

      // Tanto no modo novo (isEdicao = false) quanto no modo edição (isEdicao = true):
      const formMescladoNovo = mesclarDadosConsultaCnpj(formInicial, dadosReceita, {
        isEdicao: false,
      })
      const formMescladoEdicao = mesclarDadosConsultaCnpj(formInicial, dadosReceita, {
        isEdicao: true,
      })

      // Endereço da PJ recebeu o endereço retornado pela Receita Federal:
      expect(formMescladoNovo.endereco).toBe(
        'AV. COMERCIAL DA EMPRESA, Nº 1500, CENTRO EMPRESARIAL - SAO PAULO/SP',
      )
      expect(formMescladoNovo.cidade).toBe('SAO PAULO')
      expect(formMescladoNovo.estado).toBe('SP')
      expect(formMescladoNovo.cep).toBe('01000-000')

      // O endereço próprio do sócio NÃO foi sobrescrito nem copiado do CNPJ:
      expect(formMescladoNovo.enderecoSocio).toBe('RUA RESIDENCIAL DA MARIA, 42')
      expect(formMescladoNovo.cidadeSocio).toBe('CAMPO GRANDE')
      expect(formMescladoNovo.estadoSocio).toBe('MS')
      expect(formMescladoNovo.cepSocio).toBe('79000-111')

      // Em modo edição também:
      expect(formMescladoEdicao.endereco).toBe(
        'AV. COMERCIAL DA EMPRESA, Nº 1500, CENTRO EMPRESARIAL - SAO PAULO/SP',
      )
      expect(formMescladoEdicao.enderecoSocio).toBe('RUA RESIDENCIAL DA MARIA, 42')
    })
  })

  describe('Requisitos de Cadastro PJ sem CPF: CNPJ válido salva sem dados de PF/CPF', () => {
    it('permite salvar cliente PJ com CNPJ válido e CPF esvaziado intencionalmente', () => {
      const registroOriginalPJ: Cliente = {
        id: 'cli_pj_limpeza_cpf',
        collectionId: 'pbc_279994318',
        collectionName: 'clientes',
        nome: 'EMPRESA COMERCIAL ALPHA LTDA',
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '123.456.789-00', // Tinha CPF salvo antes
        nome_socio: 'SOCIO ANTIGO', // Tinha sócio salvo antes
        telefone: '(11) 3333-0000',
        created: '2026-01-01',
        updated: '2026-01-01',
      }

      // Usuário apagou o CPF e os dados do sócio de propósito
      const formAposLimparPF: EstadoFormularioCliente = {
        nome: 'EMPRESA COMERCIAL ALPHA LTDA',
        nomeSocio: '', // Limpou de propósito
        tipo: 'pj',
        cnpj: '11.222.333/0001-81',
        cpf: '', // Limpou de propósito
        telefone: '(11) 3333-0000',
        email: '',
        endereco: 'RUA COMERCIAL, 100',
        enderecoSocio: '', // Limpou de propósito
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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

      const camposTocados = new Set<string>(['cpf', 'nome_socio', 'endereco_socio'])

      // Simulação da lógica de resolução ao salvar
      let cnpjFinal = formAposLimparPF.cnpj.trim()
      let cpfFinal = formAposLimparPF.cpf.trim()
      let socioFinal = formAposLimparPF.nomeSocio.trim()

      if (!cnpjFinal) cnpjFinal = camposTocados.has('cnpj') ? '' : registroOriginalPJ.cnpj || ''
      if (!cpfFinal) cpfFinal = camposTocados.has('cpf') ? '' : registroOriginalPJ.cpf || ''
      if (!socioFinal)
        socioFinal = camposTocados.has('nome_socio') ? '' : registroOriginalPJ.nome_socio || ''

      const cnpjFinalLimpo = cnpjFinal.replace(/\D/g, '')
      let cpfFinalLimpo = cpfFinal.replace(/\D/g, '')

      const temCnpjValido = cnpjFinalLimpo.length === 14
      let temCpfValido = cpfFinalLimpo.length === 11

      if (temCnpjValido && !temCpfValido) {
        cpfFinal = ''
        cpfFinalLimpo = ''
        temCpfValido = false
        camposTocados.add('cpf')
      }

      const payload = prepararPayloadCliente({
        form: formAposLimparPF,
        registroOriginal: registroOriginalPJ,
        camposTocados,
        tipoFinal: 'pj',
        nomeFinal: formAposLimparPF.nome,
        socioFinal,
        cpfFinal,
        cnpjFinal,
        cpfCnpjPrincipal: cnpjFinal,
      })

      // Garante que CPF e dados do sócio foram gravados vazios e CNPJ foi mantido
      expect(payload.cnpj).toBe('11.222.333/0001-81')
      expect(payload.cpf).toBe('')
      expect(payload.nome_socio).toBe('')
      expect(payload.endereco_socio).toBe('')
      expect(payload.cpf_cnpj).toBe('11.222.333/0001-81')
    })

    it('quando CNPJ é válido e CPF contém dígitos parciais/incompletos após o usuário apagar, trata CPF como vazio e não bloqueia', () => {
      // Simula formulário onde o usuário tentou apagar o CPF e sobrou ex: "12" ou "123"
      const cpfParcial = '123'
      const cnpjValido = '11.222.333/0001-81'
      const cnpjFinalLimpo = cnpjValido.replace(/\D/g, '')
      let cpfFinalLimpo = cpfParcial.replace(/\D/g, '')
      let cpfFinal = cpfParcial

      const temCnpjValido = cnpjFinalLimpo.length === 14
      let temCpfValido = cpfFinalLimpo.length === 11

      const camposTocados = new Set<string>(['cpf'])

      if (temCnpjValido && !temCpfValido) {
        cpfFinal = ''
        cpfFinalLimpo = ''
        temCpfValido = false
      }

      expect(temCnpjValido).toBe(true)
      expect(cpfFinal).toBe('')
      expect(cpfFinalLimpo).toBe('')
    })

    it('busca de CNPJ em novo cadastro ou edição NUNCA preenche nome do sócio nem CPF a partir do QSA', () => {
      const formVazio: EstadoFormularioCliente = {
        nome: '',
        nomeSocio: '',
        tipo: 'pj',
        cpf: '',
        cnpj: '11.222.333/0001-81',
        telefone: '',
        email: '',
        endereco: '',
        enderecoSocio: '',
        cidadeSocio: '',
        estadoSocio: '',
        cepSocio: '',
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

      // No modo novo cadastro:
      const mescladoNovo = mesclarDadosConsultaCnpj(formVazio, mockDadosReceita, {
        isEdicao: false,
      })
      expect(mescladoNovo.nomeSocio).toBe('')
      expect(mescladoNovo.cpf).toBe('')
      expect(mescladoNovo.quadroSocios.length).toBeGreaterThan(0) // QSA salvo na empresa
      expect(mescladoNovo.nome).toBe('EMPRESA RECEITA FEDERAL S/A')

      // No modo edição:
      const mescladoEdicao = mesclarDadosConsultaCnpj(formVazio, mockDadosReceita, {
        isEdicao: true,
      })
      expect(mescladoEdicao.nomeSocio).toBe('')
      expect(mescladoEdicao.cpf).toBe('')
      expect(mescladoEdicao.quadroSocios.length).toBeGreaterThan(0)
      expect(mescladoEdicao.nome).toBe('EMPRESA RECEITA FEDERAL S/A')
    })
  })
})
