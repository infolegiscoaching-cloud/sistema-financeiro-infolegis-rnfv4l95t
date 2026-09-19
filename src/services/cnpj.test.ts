import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
  limparCnpj,
  formatarCnpj,
  validarCnpj,
  consultarCnpjPublico,
  comporEnderecoCompleto,
  comporLogradouroComTipoVia,
  normalizarTipoLogradouro,
  isNumeroEnderecoVazio,
  mesclarDadosCnpjFontes,
} from './cnpj'

describe('Serviço de CNPJ e Consulta Pública', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('limparCnpj', () => {
    it('deve remover caracteres não numéricos', () => {
      expect(limparCnpj('12.345.678/0001-95')).toBe('12345678000195')
      expect(limparCnpj(' 11 222 333 / 0001 - 81 ')).toBe('11222333000181')
      expect(limparCnpj('')).toBe('')
    })
  })

  describe('formatarCnpj', () => {
    it('deve aplicar máscara padrão 00.000.000/0000-00', () => {
      expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81')
      expect(formatarCnpj('11222')).toBe('11.222')
    })
  })

  describe('validarCnpj', () => {
    it('deve validar CNPJs reais conhecidos', () => {
      // Petrobras
      expect(validarCnpj('33.000.167/0001-01')).toBe(true)
      // Banco do Brasil
      expect(validarCnpj('00.000.000/0001-91')).toBe(true)
      // Vale S.A.
      expect(validarCnpj('33.592.510/0001-54')).toBe(true)
    })

    it('deve rejeitar CNPJs com dígitos repetidos', () => {
      expect(validarCnpj('00.000.000/0000-00')).toBe(false)
      expect(validarCnpj('11.111.111/1111-11')).toBe(false)
    })

    it('deve rejeitar CNPJs com tamanho incorreto ou dígitos verificadores inválidos', () => {
      expect(validarCnpj('123')).toBe(false)
      expect(validarCnpj('33.000.167/0001-02')).toBe(false) // DV errado
    })
  })

  describe('consultarCnpjPublico', () => {
    it('deve retornar erro para CNPJ inválido antes da requisição', async () => {
      const res = await consultarCnpjPublico('123')
      expect(res.sucesso).toBe(false)
      expect(res.invalido).toBe(true)
      expect(res.erro).toContain('14 dígitos')
    })

    it('deve retornar erro para dígitos verificadores inválidos', async () => {
      const res = await consultarCnpjPublico('11.111.111/1111-11')
      expect(res.sucesso).toBe(false)
      expect(res.invalido).toBe(true)
      expect(res.erro).toContain('CNPJ inválido')
    })

    it('deve buscar na BrasilAPI com sucesso e mapear campos completos sem chamar ReceitaWS', async () => {
      const mockBrasilApiResponse = {
        cnpj: '33000167000101',
        razao_social: 'PETROLEO BRASILEIRO S A PETROBRAS',
        nome_fantasia: 'PETROBRAS',
        descricao_situacao_cadastral: 'ATIVA',
        data_situacao_cadastral: '2005-11-03',
        cnae_fiscal: 1921700,
        cnae_fiscal_descricao: 'Fabricação de produtos do refino de petróleo',
        natureza_juridica: '203-8 - Sociedade de Economia Mista',
        descricao_porte: 'DEMAIS',
        data_inicio_atividade: '1966-09-20',
        capital_social: 205000000000,
        ddd_telefone_1: '2132244477',
        email: 'sac@petrobras.com.br',
        descricao_tipo_de_logradouro: 'AVENIDA',
        logradouro: 'REPUBLICA DO CHILE',
        numero: '65',
        bairro: 'CENTRO',
        municipio: 'RIO DE JANEIRO',
        uf: 'RJ',
        cep: '20031170',
        qsa: [
          {
            nome_socio: 'MAGDA MARIA DE REGINA CHAMBRIARD',
            qualificacao_socio: 'Presidente',
          },
        ],
      }

      const fetchMock = vi.fn().mockResolvedValueOnce({
        status: 200,
        json: async () => mockBrasilApiResponse,
      })
      globalThis.fetch = fetchMock as unknown as typeof fetch

      const res = await consultarCnpjPublico('33.000.167/0001-01')

      expect(res.sucesso).toBe(true)
      expect(res.dados).toBeDefined()
      expect(res.dados?.razaoSocial).toBe('PETROLEO BRASILEIRO S A PETROBRAS')
      expect(res.dados?.nomeFantasia).toBe('PETROBRAS')
      expect(res.dados?.situacaoCadastral).toBe('ATIVA')
      expect(res.dados?.situacaoAtiva).toBe(true)
      expect(res.dados?.porte).toBe('DEMAIS')
      expect(res.dados?.cnaePrincipalCodigo).toBe('1921700')
      expect(res.dados?.quadroSocios.length).toBe(1)
      expect(res.dados?.fonteUtilizada).toBe('brasilapi')
      expect(res.dados?.municipio).toBe('RIO DE JANEIRO')
      expect(res.dados?.uf).toBe('RJ')
      // Logradouro comercial sem duplicação de município/UF/CEP
      expect(res.dados?.enderecoCompleto).toBe('AVENIDA REPUBLICA DO CHILE, nº 65, CENTRO')
      // BrasilAPI estava completa: ReceitaWS NÃO deve ser chamada
      expect(fetchMock).toHaveBeenCalledTimes(1)
    })

    it('deve combinar tipo de logradouro da BrasilAPI caso não venha no nome do logradouro', async () => {
      const mockComTipoSeparado = {
        cnpj: '12345678000195',
        razao_social: 'EMPRESA TESTE LTDA',
        descricao_tipo_de_logradouro: 'RUA',
        logradouro: 'DAS FLORES',
        numero: '123',
        complemento: 'SALA 01',
        bairro: 'JARDIM',
        municipio: 'CAMPO GRANDE',
        uf: 'MS',
        cep: '79000-000',
      }

      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        status: 200,
        json: async () => mockComTipoSeparado,
      }) as unknown as typeof fetch

      const res = await consultarCnpjPublico('12.345.678/0001-95')

      expect(res.sucesso).toBe(true)
      expect(res.dados?.logradouro).toBe('RUA DAS FLORES')
      expect(res.dados?.enderecoCompleto).toBe('RUA DAS FLORES, nº 123 - SALA 01, JARDIM')
    })

    it('deve consultar ReceitaWS e mesclar quando a BrasilAPI vier incompleta (caso real CNPJ 22.587.394/0001-69)', async () => {
      // Caso real: BrasilAPI responde 200 mas com logradouro "", numero "", sem telefone e sem email
      const mockBrasilApiIncompleta = {
        cnpj: '22587394000169',
        razao_social: 'CLEITON DA SILVA FRUTUOSO',
        nome_fantasia: 'INFOLEGIS',
        descricao_situacao_cadastral: 'ATIVA',
        data_situacao_cadastral: '2015-06-25',
        cnae_fiscal: 8599604,
        cnae_fiscal_descricao: 'Treinamento em desenvolvimento profissional e gerencial',
        descricao_tipo_de_logradouro: '',
        logradouro: '',
        numero: '',
        complemento: '',
        bairro: 'LOTEAMENTO PORTO SEGURO',
        municipio: 'SIDROLANDIA',
        uf: 'MS',
        cep: '79170000',
        capital_social: 10000,
        ddd_telefone_1: '',
        email: '',
      }

      // ReceitaWS traz os dados completos: logradouro "RUA MATO GROSSO", número "199", telefone e e-mail
      const mockReceitaWsCompleta = {
        status: 'OK',
        cnpj: '22.587.394/0001-69',
        nome: 'CLEITON DA SILVA FRUTUOSO',
        fantasia: 'INFOLEGIS',
        situacao: 'ATIVA',
        data_situacao: '25/06/2015',
        logradouro: 'RUA MATO GROSSO',
        numero: '199',
        bairro: 'LOTEAMENTO PORTO SEGURO',
        municipio: 'SIDROLANDIA',
        uf: 'MS',
        cep: '79.170-000',
        telefone: '(67) 3272-1234',
        email: 'contato@infolegis.com.br',
        atividade_principal: [
          {
            code: '85.99-6-04',
            text: 'Treinamento em desenvolvimento profissional e gerencial',
          },
        ],
      }

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          status: 200,
          json: async () => mockBrasilApiIncompleta,
        })
        .mockResolvedValueOnce({
          status: 200,
          json: async () => mockReceitaWsCompleta,
        })
      globalThis.fetch = fetchMock as unknown as typeof fetch

      const res = await consultarCnpjPublico('22.587.394/0001-69')

      // Verificações essenciais solicitadas:
      expect(res.sucesso).toBe(true)
      expect(fetchMock).toHaveBeenCalledTimes(2) // Consultou ambas as fontes
      expect(res.dados?.razaoSocial).toBe('CLEITON DA SILVA FRUTUOSO')
      expect(res.dados?.nomeFantasia).toBe('INFOLEGIS')
      // Logradouro e número vieram da ReceitaWS preenchendo a lacuna da BrasilAPI:
      expect(res.dados?.logradouro).toBe('RUA MATO GROSSO')
      expect(res.dados?.numero).toBe('199')
      // O aviso "semNumero" NÃO deve ser emitido pois a ReceitaWS trouxe o número 199
      expect(res.dados?.semNumero).toBe(false)
      // Telefone e e-mail preenchidos da ReceitaWS
      expect(res.dados?.telefone).toBe('(67) 3272-1234')
      expect(res.dados?.email).toBe('contato@infolegis.com.br')
      // Endereço completo com rua, número e bairro
      expect(res.dados?.enderecoCompleto).toBe('RUA MATO GROSSO, nº 199, LOTEAMENTO PORTO SEGURO')
      // Fonte utilizada sinaliza integração consolidada
      expect(res.dados?.fonteUtilizada).toBe('brasilapi+receitaws')
    })

    it('deve marcar semNumero=true e manter aviso apenas quando AMBAS as fontes vierem sem número', async () => {
      // 1. BrasilAPI sem número
      const mockBrasilApiSemNumero = {
        cnpj: '22587394000169',
        razao_social: 'EMPRESA SEM NUMERO LTDA',
        descricao_situacao_cadastral: 'ATIVA',
        logradouro: 'RODOVIA BR 060',
        numero: '',
        bairro: 'ZONA RURAL',
        municipio: 'CAMPO GRANDE',
        uf: 'MS',
        cep: '79000000',
        ddd_telefone_1: '6733221100',
        email: 'empresa@rural.com',
      }

      // 2. ReceitaWS também sem número (ou S/N)
      const mockReceitaWsSemNumero = {
        status: 'OK',
        cnpj: '22.587.394/0001-69',
        nome: 'EMPRESA SEM NUMERO LTDA',
        situacao: 'ATIVA',
        logradouro: 'RODOVIA BR 060',
        numero: 'S/N',
        bairro: 'ZONA RURAL',
        municipio: 'CAMPO GRANDE',
        uf: 'MS',
        cep: '79.000-000',
        telefone: '(67) 3322-1100',
        email: 'empresa@rural.com',
      }

      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          status: 200,
          json: async () => mockBrasilApiSemNumero,
        })
        .mockResolvedValueOnce({
          status: 200,
          json: async () => mockReceitaWsSemNumero,
        })
      globalThis.fetch = fetchMock as unknown as typeof fetch

      const res = await consultarCnpjPublico('22.587.394/0001-69')

      expect(res.sucesso).toBe(true)
      expect(fetchMock).toHaveBeenCalledTimes(2)
      // Ambas as fontes vieram sem número -> semNumero DEVE ser true
      expect(res.dados?.semNumero).toBe(true)
      expect(res.dados?.enderecoCompleto).toBe('RODOVIA BR 060, S/N, ZONA RURAL')
    })

    it('deve usar ReceitaWS como fallback quando a BrasilAPI falhar', async () => {
      // 1ª chamada (BrasilAPI) falha com 500
      // 2ª chamada (ReceitaWS) responde com 200
      const mockReceitaWsResponse = {
        status: 'OK',
        cnpj: '33.592.510/0001-54',
        nome: 'VALE S.A.',
        fantasia: 'VALE',
        situacao: 'ATIVA',
        natureza_juridica: '204-6 - Sociedade Anônima Aberta',
        porte: 'DEMAIS',
        abertura: '10/08/1966',
        capital_social: '77300000000.00',
        atividade_principal: [
          {
            code: '07.10-3-00',
            text: 'Extração de minério de ferro',
          },
        ],
        logradouro: 'PRAIA DE BOTAFOGO',
        numero: '186',
        bairro: 'BOTAFOGO',
        municipio: 'RIO DE JANEIRO',
        uf: 'RJ',
        cep: '22.250-145',
        email: 'ri@vale.com',
        telefone: '(21) 3485-3900',
        qsa: [
          {
            nome: 'GUSTAVO DUARTE PIMENTA',
            qual: 'Diretor-Presidente',
          },
        ],
      }

      globalThis.fetch = vi
        .fn()
        .mockRejectedValueOnce(new Error('BrasilAPI timeout'))
        .mockResolvedValueOnce({
          status: 200,
          json: async () => mockReceitaWsResponse,
        }) as unknown as typeof fetch

      const res = await consultarCnpjPublico('33.592.510/0001-54')

      expect(res.sucesso).toBe(true)
      expect(res.dados?.fonteUtilizada).toBe('receitaws')
      expect(res.dados?.razaoSocial).toBe('VALE S.A.')
      expect(res.dados?.nomeFantasia).toBe('VALE')
      expect(res.dados?.cnaePrincipalCodigo).toBe('0710300')
      expect(res.dados?.cnaePrincipalDescricao).toBe('Extração de minério de ferro')
      expect(res.dados?.quadroSocios.length).toBe(1)
    })

    it('deve sinalizar empresa com situação não ativa (ex: BAIXADA)', async () => {
      const mockBaixada = {
        cnpj: '33000167000101',
        razao_social: 'EMPRESA BAIXADA LTDA',
        descricao_situacao_cadastral: 'BAIXADA',
        data_situacao_cadastral: '2020-01-01',
      }

      globalThis.fetch = vi.fn().mockResolvedValueOnce({
        status: 200,
        json: async () => mockBaixada,
      }) as unknown as typeof fetch

      const res = await consultarCnpjPublico('33.000.167/0001-01')

      expect(res.sucesso).toBe(true)
      expect(res.dados?.situacaoCadastral).toBe('BAIXADA')
      expect(res.dados?.situacaoAtiva).toBe(false)
    })

    it('deve retornar aviso amigável quando CNPJ não for encontrado', async () => {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce({
          status: 404,
          json: async () => ({ message: 'Not found' }),
        })
        .mockResolvedValueOnce({
          status: 200,
          json: async () => ({ status: 'ERROR', message: 'CNPJ não encontrado' }),
        }) as unknown as typeof fetch

      const res = await consultarCnpjPublico('33.000.167/0001-01')

      expect(res.sucesso).toBe(false)
      expect(res.naoEncontrado).toBe(true)
      expect(res.erro).toContain('manualmente')
    })
  })

  describe('comporLogradouroComTipoVia e normalização de tipo de via', () => {
    it('normaliza tipos e abreviações de logradouro comuns', () => {
      expect(normalizarTipoLogradouro('R')).toBe('RUA')
      expect(normalizarTipoLogradouro('av')).toBe('AVENIDA')
      expect(normalizarTipoLogradouro('AL.')).toBe('ALAMEDA')
      expect(normalizarTipoLogradouro('ROD')).toBe('RODOVIA')
      expect(normalizarTipoLogradouro('ESTRADA')).toBe('ESTRADA')
    })

    it('combina tipo de via explícito com nome da via', () => {
      expect(comporLogradouroComTipoVia('RUA', 'DAS FLORES')).toBe('RUA DAS FLORES')
      expect(comporLogradouroComTipoVia('AVENIDA', 'PAULISTA')).toBe('AVENIDA PAULISTA')
    })

    it('não duplica tipo de via se o nome já começar com o mesmo tipo', () => {
      expect(comporLogradouroComTipoVia('AVENIDA', 'AVENIDA PAULISTA')).toBe('AVENIDA PAULISTA')
      expect(comporLogradouroComTipoVia('RUA', 'RUA 15 DE NOVEMBRO')).toBe('RUA 15 DE NOVEMBRO')
    })

    it('expande abreviação presente no nome da via', () => {
      expect(comporLogradouroComTipoVia('AVENIDA', 'AV BRASIL')).toBe('AVENIDA BRASIL')
      expect(comporLogradouroComTipoVia('', 'AV BRASIL')).toBe('AVENIDA BRASIL')
      expect(comporLogradouroComTipoVia('', 'R DAS FLORES')).toBe('RUA DAS FLORES')
    })

    it('garante tipo de via padrão RUA quando nenhum tipo for informado', () => {
      expect(comporLogradouroComTipoVia('', 'SETE DE SETEMBRO')).toBe('RUA SETE DE SETEMBRO')
      expect(comporLogradouroComTipoVia(undefined, 'XV DE NOVEMBRO')).toBe('RUA XV DE NOVEMBRO')
    })

    it('reconhece outros tipos de via já contidos no início sem adicionar RUA', () => {
      expect(comporLogradouroComTipoVia('', 'RODOVIA BR 101')).toBe('RODOVIA BR 101')
      expect(comporLogradouroComTipoVia('', 'PRAÇA DA SÉ')).toBe('PRAÇA DA SÉ')
      expect(comporLogradouroComTipoVia('', 'LOTEAMENTO PORTO SEGURO')).toBe(
        'LOTEAMENTO PORTO SEGURO',
      )
      expect(comporLogradouroComTipoVia('', 'QUADRA 10')).toBe('QUADRA 10')
    })
  })

  describe('mesclarDadosCnpjFontes', () => {
    it('mescla campos vazios da primária com dados da secundária sem sobrescrever dados preenchidos', () => {
      const primaria = {
        cnpj: '22587394000169',
        cnpjFormatado: '22.587.394/0001-69',
        razaoSocial: 'CLEITON DA SILVA FRUTUOSO',
        situacaoCadastral: 'ATIVA',
        situacaoAtiva: true,
        quadroSocios: [],
        fonteUtilizada: 'brasilapi' as const,
        logradouro: 'LOTEAMENTO PORTO SEGURO',
        numero: '',
        bairro: 'LOTEAMENTO PORTO SEGURO',
        municipio: 'SIDROLANDIA',
        uf: 'MS',
        cep: '79170-000',
        semNumero: true,
      }

      const secundaria = {
        cnpj: '22587394000169',
        cnpjFormatado: '22.587.394/0001-69',
        razaoSocial: 'CLEITON DA SILVA FRUTUOSO',
        situacaoCadastral: 'ATIVA',
        situacaoAtiva: true,
        quadroSocios: [],
        fonteUtilizada: 'receitaws' as const,
        logradouro: 'RUA MATO GROSSO',
        numero: '199',
        bairro: 'LOTEAMENTO PORTO SEGURO',
        municipio: 'SIDROLANDIA',
        uf: 'MS',
        cep: '79170-000',
        telefone: '(67) 3272-1234',
        email: 'contato@infolegis.com.br',
        semNumero: false,
      }

      const mesclado = mesclarDadosCnpjFontes(primaria, secundaria)

      expect(mesclado.logradouro).toBe('RUA MATO GROSSO')
      expect(mesclado.numero).toBe('199')
      expect(mesclado.semNumero).toBe(false)
      expect(mesclado.telefone).toBe('(67) 3272-1234')
      expect(mesclado.email).toBe('contato@infolegis.com.br')
      expect(mesclado.enderecoCompleto).toBe('RUA MATO GROSSO, nº 199, LOTEAMENTO PORTO SEGURO')
      expect(mesclado.fonteUtilizada).toBe('brasilapi+receitaws')
    })
  })

  describe('comporEnderecoCompleto e validações de endereço', () => {
    it('monta endereço com logradouro, número e bairro', () => {
      const end = comporEnderecoCompleto({
        logradouro: 'AVENIDA BRASIL',
        numero: '123',
        bairro: 'CENTRO',
      })
      expect(end).toBe('AVENIDA BRASIL, nº 123, CENTRO')
    })

    it('mantém nome de loteamento sem número sem concatenar vírgulas vazias', () => {
      const end = comporEnderecoCompleto({
        logradouro: 'LOTEAMENTO PORTO SEGURO',
        numero: '',
        bairro: 'LOTEAMENTO PORTO SEGURO',
      })
      expect(end).toBe('LOTEAMENTO PORTO SEGURO')
    })

    it('identifica corretamente valores vazios de número com isNumeroEnderecoVazio', () => {
      expect(isNumeroEnderecoVazio('')).toBe(true)
      expect(isNumeroEnderecoVazio(null)).toBe(true)
      expect(isNumeroEnderecoVazio('S/N')).toBe(true)
      expect(isNumeroEnderecoVazio('SN')).toBe(true)
      expect(isNumeroEnderecoVazio('SEM NUMERO')).toBe(true)
      expect(isNumeroEnderecoVazio('0')).toBe(true)
      expect(isNumeroEnderecoVazio('123')).toBe(false)
      expect(isNumeroEnderecoVazio('500 B')).toBe(false)
    })
  })
})
