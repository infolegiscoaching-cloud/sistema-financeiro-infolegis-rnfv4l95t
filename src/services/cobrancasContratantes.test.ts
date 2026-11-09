import { describe, it, expect } from 'vitest'
import {
  agruparPorContratante,
  verificarContaVencida,
  calcularSaldoRestanteReal,
  isContaEmAberto,
  limparCpf,
  normalizarChave,
} from './cobrancasContratantes'
import type { Aluno, ContaReceber, Cliente } from '@/types/financeiro'

describe('cobrancasContratantes service', () => {
  it('limpa CPF e normaliza chaves corretamente', () => {
    expect(limparCpf('123.456.789-00')).toBe('12345678900')
    expect(limparCpf('')).toBe('')
    expect(normalizarChave('  Maria da SILVA  ')).toBe('maria da silva')
    expect(normalizarChave('José Érico Álvares')).toBe('jose erico alvares')
  })

  it('determina se conta está vencida em relação à data base', () => {
    const dataBase = new Date(2026, 8, 15) // 15/Set/2026
    const vencida = verificarContaVencida('2026-09-10 12:00:00.000Z', dataBase)
    expect(vencida.isVencida).toBe(true)
    expect(vencida.diasAtraso).toBe(5)

    const aVencer = verificarContaVencida('2026-09-20 12:00:00.000Z', dataBase)
    expect(aVencer.isVencida).toBe(false)
    expect(aVencer.diasAtraso).toBe(0)

    const hoje = verificarContaVencida('2026-09-15 12:00:00.000Z', dataBase)
    expect(hoje.isVencida).toBe(false)
  })

  it('calcula saldo restante real seguindo regra do painel financeiro', () => {
    const contaRecebida = {
      id: 'c1',
      descricao: 'Curso Informática',
      valor: 200,
      data_vencimento: '2026-10-10',
      status: 'recebido',
      saldo_restante: 0,
      total_recebido: 200,
    } as unknown as ContaReceber
    expect(calcularSaldoRestanteReal(contaRecebida)).toBe(0)
    expect(isContaEmAberto(contaRecebida)).toBe(false)

    const contaPendenteComSaldo = {
      id: 'c2',
      descricao: 'Curso Informática',
      valor: 200,
      data_vencimento: '2026-10-10',
      status: 'pendente',
      saldo_restante: 120,
      total_recebido: 80,
    } as unknown as ContaReceber
    expect(calcularSaldoRestanteReal(contaPendenteComSaldo)).toBe(120)
    expect(isContaEmAberto(contaPendenteComSaldo)).toBe(true)

    // Dívida importada com saldo zerado e sem recebimento
    const contaImportada = {
      id: 'c3',
      descricao: 'Mensalidade importada',
      valor: 189,
      data_vencimento: '2026-10-10',
      status: 'pendente',
      saldo_restante: 0,
      total_recebido: 0,
      valor_recebido: 0,
    } as unknown as ContaReceber
    expect(calcularSaldoRestanteReal(contaImportada)).toBe(189)
    expect(isContaEmAberto(contaImportada)).toBe(true)
  })

  it('agrupa quando um responsável possui 2 ou mais alunos vinculados', () => {
    const alunos: Aluno[] = [
      {
        id: 'aluno-1',
        nome: 'Enzo Gabriel Soares',
        cpf: '111.111.111-11',
        menor_ou_dependente: true,
        nome_responsavel: 'Marcos Vinicius Soares',
        cpf_responsavel: '999.888.777-66',
        telefone_responsavel: '(67) 99999-1111',
        status: 'matriculado',
        expand: {
          turma: { id: 't1', nome: 'Turma Inglês Kids', tipo: 'curso', curso: 'Curso de Inglês' },
        },
      } as Aluno,
      {
        id: 'aluno-2',
        nome: 'Valentina Soares',
        cpf: '222.222.222-22',
        menor_ou_dependente: true,
        nome_responsavel: 'Marcos Vinicius Soares',
        cpf_responsavel: '999.888.777-66',
        telefone_responsavel: '(67) 99999-1111',
        status: 'matriculado',
        expand: {
          turma: { id: 't2', nome: 'Turma Robótica', tipo: 'curso', curso: 'Curso de Informática' },
        },
      } as Aluno,
    ]

    const clientes: Cliente[] = [
      {
        id: 'cli-marcos',
        nome: 'Marcos Vinicius Soares',
        cpf: '999.888.777-66',
        cpf_cnpj: '999.888.777-66',
        tipo: 'pf',
      } as Cliente,
    ]

    const contas: ContaReceber[] = [
      {
        id: 'cr-1',
        cliente: 'cli-marcos',
        descricao: 'Parcela 1/12 — Marcos Vinicius Soares | Enzo Gabriel Soares',
        valor: 150,
        data_vencimento: '2026-09-01 12:00:00.000Z',
        status: 'pendente',
        saldo_restante: 150,
      } as ContaReceber,
      {
        id: 'cr-2',
        cliente: 'cli-marcos',
        descricao: 'Parcela 1/12 — Marcos Vinicius Soares | Valentina Soares',
        valor: 180,
        data_vencimento: '2026-10-01 12:00:00.000Z',
        status: 'pendente',
        saldo_restante: 180,
      } as ContaReceber,
    ]

    const dataBase = new Date(2026, 8, 15) // 15/Set/2026
    const { grupos, metricas } = agruparPorContratante(
      alunos,
      contas,
      clientes,
      undefined,
      dataBase,
    )

    expect(grupos.length).toBe(1)
    const grupoMarcos = grupos[0]
    expect(grupoMarcos.nomeContratante).toBe('Marcos Vinicius Soares')
    expect(grupoMarcos.cpfContratante).toBe('999.888.777-66')
    expect(grupoMarcos.tipoContratante).toBe('responsavel')
    expect(grupoMarcos.totalAlunosVinculados).toBe(2)
    expect(grupoMarcos.alunos.map((a) => a.nome)).toEqual([
      'Enzo Gabriel Soares',
      'Valentina Soares',
    ])

    // Duas cobranças associadas juntas
    expect(grupoMarcos.cobrancas.length).toBe(2)
    // Uma vencida (01/Set) e uma a vencer (01/Out)
    expect(grupoMarcos.totalEmAberto).toBe(330)
    expect(grupoMarcos.totalVencido).toBe(150)
    expect(grupoMarcos.qtdTitulosVencidos).toBe(1)
    expect(grupoMarcos.qtdTitulosEmAberto).toBe(2)

    // Cada cobrança identifica o aluno correto
    const cobrancaEnzo = grupoMarcos.cobrancas.find((c) => c.beneficiarioRotulo.includes('Enzo'))
    const cobrancaValentina = grupoMarcos.cobrancas.find((c) =>
      c.beneficiarioRotulo.includes('Valentina'),
    )
    expect(cobrancaEnzo?.alunoNome).toBe('Enzo Gabriel Soares')
    expect(cobrancaValentina?.alunoNome).toBe('Valentina Soares')

    expect(metricas.totalContratantes).toBe(1)
    expect(metricas.totalAlunosAtendidos).toBe(2)
    expect(metricas.totalEmAbertoGeral).toBe(330)
    expect(metricas.totalVencidoGeral).toBe(150)
  })

  it('mantém aluno maior/independente como o próprio contratante', () => {
    const alunos: Aluno[] = [
      {
        id: 'aluno-adulto',
        nome: 'Carlos Eduardo Oliveira',
        cpf: '333.333.333-33',
        menor_ou_dependente: false,
        nome_responsavel: '',
        status: 'matriculado',
        expand: {
          turma: {
            id: 't3',
            nome: 'Turma Informática',
            tipo: 'curso',
            curso: 'Curso de Informática',
          },
        },
      } as Aluno,
    ]

    const clientes: Cliente[] = [
      {
        id: 'cli-carlos',
        nome: 'Carlos Eduardo Oliveira',
        cpf: '333.333.333-33',
        tipo: 'pf',
      } as Cliente,
    ]

    const contas: ContaReceber[] = [
      {
        id: 'cr-3',
        cliente: 'cli-carlos',
        descricao: 'Parcela 1/12 — Carlos Eduardo Oliveira',
        valor: 200,
        data_vencimento: '2026-10-10 12:00:00.000Z',
        status: 'recebido',
        total_recebido: 200,
      } as ContaReceber,
    ]

    const { grupos } = agruparPorContratante(alunos, contas, clientes)
    expect(grupos.length).toBe(1)
    expect(grupos[0].nomeContratante).toBe('Carlos Eduardo Oliveira')
    expect(grupos[0].tipoContratante).toBe('proprio_aluno')
    expect(grupos[0].totalPagoPeriodo).toBe(200)
    expect(grupos[0].totalEmAberto).toBe(0)
  })

  it('filtra por busca tanto pelo responsável quanto pelo aluno', () => {
    const alunos: Aluno[] = [
      {
        id: 'a1',
        nome: 'Pedro Henrique',
        cpf: '111',
        menor_ou_dependente: true,
        nome_responsavel: 'Ana Paula Rocha',
        status: 'matriculado',
      } as Aluno,
      {
        id: 'a2',
        nome: 'Beatriz Silva',
        cpf: '222',
        menor_ou_dependente: false,
        status: 'matriculado',
      } as Aluno,
    ]

    // Busca pelo nome do aluno dependente
    const resAluno = agruparPorContratante(alunos, [], [], { busca: 'Pedro' })
    expect(resAluno.grupos.length).toBe(1)
    expect(resAluno.grupos[0].nomeContratante).toBe('Ana Paula Rocha')

    // Busca pelo nome do responsável
    const resResp = agruparPorContratante(alunos, [], [], { busca: 'Ana Paula' })
    expect(resResp.grupos.length).toBe(1)
    expect(resResp.grupos[0].nomeContratante).toBe('Ana Paula Rocha')

    // Busca pelo outro aluno
    const resBeatriz = agruparPorContratante(alunos, [], [], { busca: 'Beatriz' })
    expect(resBeatriz.grupos.length).toBe(1)
    expect(resBeatriz.grupos[0].nomeContratante).toBe('Beatriz Silva')
  })
})
