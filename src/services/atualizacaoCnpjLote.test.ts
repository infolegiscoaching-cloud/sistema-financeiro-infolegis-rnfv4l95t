import { describe, it, expect, vi, beforeEach } from 'vitest'
import { verificarDiferencaCnpj, executarAtualizacaoLoteCnpjs } from './atualizacaoCnpjLote'
import { clientesService } from './clientes'
import * as cnpjModule from './cnpj'
import type { Cliente } from '@/types/financeiro'

describe('Serviço de Atualização de CNPJs em Lote (atualizacaoCnpjLote)', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('detecta mudanças cadastrais e PRESERVA dados do sócio e CPF intactos', () => {
    const clienteExistente: Cliente = {
      id: 'cli-001',
      collectionId: 'clientes_col',
      collectionName: 'clientes',
      nome: 'ANTIGA RAZAO SOCIAL LTDA',
      tipo: 'pj',
      cnpj: '22.587.394/0001-69',
      situacao_cadastral: 'SUSPENSA',
      endereco: 'RUA ANTIGA, 10',
      cidade: 'CAMPO GRANDE',
      estado: 'MS',
      cep: '79000-000',
      cnae_principal_codigo: '1234567',
      // DADOS MANDATÓRIOS DO SÓCIO / PF QUE NUNCA DEVEM SER TOCADOS
      nome_socio: 'CLEITON SÓCIO ORIGINAL',
      cpf: '123.456.789-00',
      endereco_socio: 'RUA DO SOCIO RESIDENCIAL, 50',
      cidade_socio: 'SIDROLANDIA',
      estado_socio: 'MS',
      cep_socio: '79170-000',
    }

    const dadosReceita: cnpjModule.DadosConsultaCnpj = {
      cnpj: '22587394000169',
      cnpjFormatado: '22.587.394/0001-69',
      razaoSocial: 'CLEITON DA SILVA FRUTUOSO',
      situacaoCadastral: 'ATIVA',
      situacaoAtiva: true,
      dataSituacaoCadastral: '2015-06-25',
      cnaePrincipalCodigo: '8599604',
      cnaePrincipalDescricao: 'Treinamento',
      capitalSocial: 25000,
      logradouro: 'LOTEAMENTO PORTO SEGURO',
      semNumero: true,
      enderecoCompleto: 'LOTEAMENTO PORTO SEGURO',
      municipio: 'SIDROLANDIA',
      uf: 'MS',
      cep: '79170-000',
      quadroSocios: [],
      fonteUtilizada: 'brasilapi',
    }

    const res = verificarDiferencaCnpj(clienteExistente, dadosReceita)

    expect(res.temMudanca).toBe(true)
    expect(res.camposAlterados).toContain('razão social')
    expect(res.camposAlterados).toContain('situação cadastral')
    expect(res.camposAlterados).toContain('cidade')
    expect(res.camposAlterados).toContain('capital social')

    // Valores novos preenchidos
    expect(res.payload.nome).toBe('CLEITON DA SILVA FRUTUOSO')
    expect(res.payload.situacao_cadastral).toBe('ATIVA')
    expect(res.payload.capital_social).toBe(25000)
    expect(res.payload.endereco).toBe('LOTEAMENTO PORTO SEGURO')

    // PRESERVAÇÃO ESTRITA: Dados de PF/Sócio NUNCA constam no payload
    expect((res.payload as any).nome_socio).toBeUndefined()
    expect((res.payload as any).cpf).toBeUndefined()
    expect((res.payload as any).endereco_socio).toBeUndefined()
    expect((res.payload as any).cidade_socio).toBeUndefined()
    expect((res.payload as any).estado_socio).toBeUndefined()
    expect((res.payload as any).cep_socio).toBeUndefined()
  })

  it('reconhece quando os dados já estão idênticos (semMudanca)', () => {
    const clienteAtual: Cliente = {
      id: 'cli-002',
      collectionId: 'clientes_col',
      collectionName: 'clientes',
      nome: 'CLEITON DA SILVA FRUTUOSO',
      tipo: 'pj',
      cnpj: '22.587.394/0001-69',
      situacao_cadastral: 'ATIVA',
      endereco: 'LOTEAMENTO PORTO SEGURO',
      cidade: 'SIDROLANDIA',
      estado: 'MS',
      cep: '79170-000',
      cnae_principal_codigo: '8599604',
      capital_social: 10000,
    }

    const dadosReceita: cnpjModule.DadosConsultaCnpj = {
      cnpj: '22587394000169',
      cnpjFormatado: '22.587.394/0001-69',
      razaoSocial: 'CLEITON DA SILVA FRUTUOSO',
      situacaoCadastral: 'ATIVA',
      situacaoAtiva: true,
      cnaePrincipalCodigo: '8599604',
      capitalSocial: 10000,
      logradouro: 'LOTEAMENTO PORTO SEGURO',
      enderecoCompleto: 'LOTEAMENTO PORTO SEGURO',
      municipio: 'SIDROLANDIA',
      uf: 'MS',
      cep: '79170-000',
      quadroSocios: [],
      fonteUtilizada: 'brasilapi',
    }

    const res = verificarDiferencaCnpj(clienteAtual, dadosReceita)
    expect(res.temMudanca).toBe(false)
    expect(res.camposAlterados).toHaveLength(0)
  })

  it('executa fluxo em lote reportando progresso e chamando clientesService.atualizar apenas quando há mudança', async () => {
    const clientesTeste: Cliente[] = [
      {
        id: 'c1',
        collectionId: 'clientes_col',
        collectionName: 'clientes',
        nome: 'EMPRESA UM LTDA',
        tipo: 'pj',
        cnpj: '22.587.394/0001-69',
        situacao_cadastral: 'INAPTA',
      },
      {
        id: 'c2',
        collectionId: 'clientes_col',
        collectionName: 'clientes',
        nome: 'EMPRESA DOIS S/A',
        tipo: 'pj',
        cnpj: '33.000.167/0001-01',
        situacao_cadastral: 'ATIVA',
      },
    ]

    vi.spyOn(cnpjModule, 'consultarCnpjPublico').mockImplementation(async (cnpjLimpo) => {
      if (cnpjLimpo === '22587394000169') {
        return {
          sucesso: true,
          dados: {
            cnpj: '22587394000169',
            cnpjFormatado: '22.587.394/0001-69',
            razaoSocial: 'CLEITON DA SILVA FRUTUOSO',
            situacaoCadastral: 'ATIVA',
            situacaoAtiva: true,
            enderecoCompleto: 'LOTEAMENTO PORTO SEGURO',
            quadroSocios: [],
            fonteUtilizada: 'brasilapi',
            capitalSocial: 15000,
          },
        }
      }
      return {
        sucesso: true,
        dados: {
          cnpj: '33000167000101',
          cnpjFormatado: '33.000.167/0001-01',
          razaoSocial: 'EMPRESA DOIS S/A',
          situacaoCadastral: 'ATIVA',
          situacaoAtiva: true,
          quadroSocios: [],
          fonteUtilizada: 'brasilapi',
        },
      }
    })

    const atualizarSpy = vi.spyOn(clientesService, 'atualizar').mockResolvedValue({} as any)

    const progressoEventos: number[] = []

    const resumo = await executarAtualizacaoLoteCnpjs({
      clientesAlvo: clientesTeste,
      intervaloMs: 10, // Rápido para o teste
      onProgresso: (p) => {
        progressoEventos.push(p.atual)
      },
    })

    expect(resumo.total).toBe(2)
    expect(resumo.atualizados).toBe(1) // c1 mudou de INAPTA para ATIVA e nome mudou
    expect(resumo.semMudanca).toBe(1) // c2 já estava idêntico
    expect(resumo.erros).toBe(0)
    expect(atualizarSpy).toHaveBeenCalledTimes(1)
    expect(atualizarSpy).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({
        nome: 'CLEITON DA SILVA FRUTUOSO',
        situacao_cadastral: 'ATIVA',
        capital_social: 15000,
      }),
    )
  })

  it('permite cancelamento por AbortSignal no meio do processo', async () => {
    const clientesTeste: Cliente[] = [
      {
        id: 'c1',
        collectionId: 'clientes_col',
        collectionName: 'clientes',
        nome: 'EMPRESA 1',
        tipo: 'pj',
        cnpj: '22.587.394/0001-69',
      },
      {
        id: 'c2',
        collectionId: 'clientes_col',
        collectionName: 'clientes',
        nome: 'EMPRESA 2',
        tipo: 'pj',
        cnpj: '33.000.167/0001-01',
      },
      {
        id: 'c3',
        collectionId: 'clientes_col',
        collectionName: 'clientes',
        nome: 'EMPRESA 3',
        tipo: 'pj',
        cnpj: '33.592.510/0001-54',
      },
    ]

    vi.spyOn(cnpjModule, 'consultarCnpjPublico').mockResolvedValue({
      sucesso: true,
      dados: {
        cnpj: '22587394000169',
        cnpjFormatado: '22.587.394/0001-69',
        razaoSocial: 'EMPRESA ATUALIZADA',
        situacaoCadastral: 'ATIVA',
        situacaoAtiva: true,
        quadroSocios: [],
        fonteUtilizada: 'brasilapi',
      },
    })

    vi.spyOn(clientesService, 'atualizar').mockResolvedValue({} as any)

    const abortCtrl = new AbortController()

    const prom = executarAtualizacaoLoteCnpjs({
      clientesAlvo: clientesTeste,
      intervaloMs: 50,
      signal: abortCtrl.signal,
      onProgresso: (p) => {
        if (p.atual === 1) {
          abortCtrl.abort()
        }
      },
    })

    const resumo = await prom
    expect(resumo.cancelado).toBe(true)
    expect(resumo.processados).toBeLessThan(3)
  })
})
