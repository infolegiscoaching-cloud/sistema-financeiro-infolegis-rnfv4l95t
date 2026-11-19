import PocketBase from 'pocketbase'

/**
 * Serviço de Renegociação de Contas a Receber.
 * Reutiliza a coleção de acordos (migração 0039) e os vínculos
 * criados pela migração 0122 em contas_receber.
 */
import pb from '@/lib/pocketbase/client'
import type { ContaReceber } from '@/types/financeiro'
import type { AcordoRenegociacao } from '@/types/financeiro'
import { formatarMensagemErroPt } from '@/lib/pocketbase/errors'

export interface ContaOrigemDetalhe {
  id: string
  descricao: string
  numero_documento: string | null
  valor: number
}

export interface ParcelaGeradaDetalhe {
  id: string
  descricao: string
  numero_documento: string | null
  valor: number
  data_vencimento: string | null
}

export interface CriarRenegociacaoParams {
  contasOrigem: ContaReceber[]
  valorAtualizado: number
  quantidadeParcelas: number
  primeiroVencimento: string
  primeiroNumeroDocumento?: string | null
  descricao: string
  usuarioNome?: string
}

const COLECAO = 'acordos_renegociacao'

export const renegociacaoService = {
  /**
   * Executa a renegociação:
   * 1. Cria o acordo com os detalhes das contas de origem;
   * 2. Gera as novas contas a receber vinculadas ao acordo;
   * 3. Atualiza as contas de origem: status "Renegociada" e vínculo ao acordo,
   *    preservando integralmente os dados e valores originais.
   */
  async criarRenegociacao(params: CriarRenegociacaoParams): Promise<AcordoRenegociacao> {
    const {
      contasOrigem,
      valorAtualizado,
      quantidadeParcelas,
      primeiroVencimento,
      primeiroNumeroDocumento,
      descricao,
      usuarioNome,
    } = params

    if (!contasOrigem.length) {
      throw new Error('Nenhuma conta selecionada para renegociar.')
    }
    if (!isFinite(valorAtualizado) || valorAtualizado <= 0) {
      throw new Error('Valor atualizado inválido para a renegociação.')
    }
    if (!Number.isInteger(quantidadeParcelas) || quantidadeParcelas < 1) {
      throw new Error('Quantidade de parcelas inválida.')
    }

    const valorOriginalTotal = contasOrigem.reduce((acc, c) => acc + Number(c.valor || 0), 0)

    const codigo = `REN-${Date.now().toString(36).toUpperCase()}`
    const contasOrigemDetalhes = contasOrigem.map((c) => ({
      id: c.id,
      descricao: c.descricao,
      numero_documento: c.numero_documento || null,
      valor: Number(c.valor || 0),
    }))

    // Título vindo de matrícula com menor/dependente: contratante = responsável financeiro
    const primeira = contasOrigem[0]
    let contratante_nome = primeira?.expand?.cliente?.nome || ''
    let contratante_cpf_cnpj = primeira?.expand?.cliente?.cpf_cnpj || ''
    let contratante_telefone = primeira?.expand?.cliente?.telefone || ''
    let contratante_email = primeira?.expand?.cliente?.email || ''
    let aluno_beneficiario_nome = ''

    try {
      const { isDependenteMatricula, obterDadosContratante } = await import('@/services/alunos')
      const alunosVinculados = primeira?.matricula_id
        ? await (
            await import('@/services/alunos')
          ).alunosService.buscarPorMatricula?.(primeira.matricula_id)
        : null

      if (
        alunosVinculados &&
        !Array.isArray(alunosVinculados) &&
        isDependenteMatricula(alunosVinculados)
      ) {
        const dados = obterDadosContratante(alunosVinculados)
        contratante_nome = dados.nome || contratante_nome
        contratante_cpf_cnpj = dados.cpf_cnpj || contratante_cpf_cnpj
        contratante_telefone = dados.telefone || contratante_telefone
        contratante_email = dados.email || contratante_email
        aluno_beneficiario_nome = dados.aluno_beneficiario_nome || ''
      }
    } catch {
      // Sem vínculo com matrícula: mantém dados do cliente vinculado
    }

    // 1. Cria o acordo
    let acordoId: string
    try {
      const acordo = await pb.collection(COLECAO).create({
        codigo,
        devedor_nome: contratante_nome || 'Cliente não informado',
        devedor_cpf_cnpj: contratante_cpf_cnpj || null,
        devedor_telefone: contratante_telefone || null,
        devedor_email: contratante_email || null,
        aluno_beneficiario_nome: aluno_beneficiario_nome || null,
        contas_originais_ids: JSON.stringify(contasOrigem.map((c) => c.id)),
        contas_originais_detalhes: JSON.stringify(contasOrigemDetalhes),
        valor_total_original: valorOriginalTotal,
        valor_renegociado: valorAtualizado,
        numero_parcelas: quantidadeParcelas,
        status: 'Ativo',
        observacao: descricao || null,
        criado_por_nome: usuarioNome || null,
        data_acordo: new Date().toISOString(),
      })
      acordoId = acordo.id
    } catch (err) {
      throw new Error(formatarMensagemErroPt(err, 'criar o acordo de renegociação'))
    }

    // 2. Gera as novas contas a receber
    try {
      for (let i = 0; i < quantidadeParcelas; i++) {
        const vencimento = adicionarMes(primeiroVencimento, i)
        const valorParcela = calcularParcela(valorAtualizado, quantidadeParcelas, i)
        const numeroDoc = primeiroNumeroDocumento
          ? quantidadeParcelas > 1
            ? `${primeiroNumeroDocumento}/${String(i + 1).padStart(2, '0')}`
            : primeiroNumeroDocumento
          : null

        await pb.collection('contas_receber').create({
          descricao: descricao || `Renegociação ${codigo} — parcela ${i + 1}`,
          setor: primeira.setor,
          origem: primeira.origem || null,
          valor: valorParcela,
          data_vencimento: `${vencimento} 12:00:00.000Z`,
          cliente: primeira.cliente || null,
          curso: primeira.curso || null,
          tipo_pagamento: primeira.tipo_pagamento || 'pix',
          conta: primeira.conta || null,
          status: 'pendente',
          tipo_pessoa: primeira.tipo_pessoa || 'pj',
          numero_documento: numeroDoc,
          parcela_numero: i + 1,
          parcela_total: quantidadeParcelas,
          acordo_renegociacao: acordoId,
          origem_renegociacao: JSON.stringify({
            acordo: codigo,
            acordo_id: acordoId,
            contas_originais_ids: contasOrigem.map((c) => c.id),
            valor_total_original: valorOriginalTotal,
            valor_renegociado: valorAtualizado,
            quantidade_parcelas: quantidadeParcelas,
            data_acordo: new Date().toISOString(),
            descricao: descricao || null,
          }),
        })
      }
    } catch (err) {
      throw new Error(formatarMensagemErroPt(err, 'gerar as novas parcelas'))
    }

    // 3. Marca as contas de origem como Renegociadas e vincula ao acordo
    try {
      for (const conta of contasOrigem) {
        await pb.collection('contas_receber').update(conta.id, {
          status: 'renegociada',
          acordo_renegociacao: acordoId,
          renegociacao_origem: JSON.stringify({
            acordo: codigo,
            acordo_id: acordoId,
            contas_originais_ids: contasOrigem.map((c) => c.id),
            valor_total_original: valorOriginalTotal,
            valor_renegociado: valorAtualizado,
            quantidade_parcelas: quantidadeParcelas,
            data_acordo: new Date().toISOString(),
            descricao: descricao || null,
          }),
        })
      }
    } catch (err) {
      throw new Error(formatarMensagemErroPt(err, 'atualizar as contas originais'))
    }

    return {
      id: acordoId,
      codigo,
      valor_total_original: valorOriginalTotal,
      valor_renegociado: valorAtualizado,
      numero_parcelas: quantidadeParcelas,
      data_acordo: new Date().toISOString(),
      observacao: descricao,
    } as AcordoRenegociacao
  },

  /** Busca o acordo de renegociação vinculado a uma conta (origem ou gerada). */
  async buscarAcordoDaConta(conta: ContaReceber): Promise<AcordoRenegociacao | null> {
    const campoAcordo = conta.acordo_renegociacao
    if (campoAcordo && typeof campoAcordo === 'string') {
      try {
        return (await pb.collection(COLECAO).getOne(campoAcordo)) as AcordoRenegociacao
      } catch {
        return null
      }
    }
    // Sem vínculo direto: tenta pelos campos JSON de renegociação
    if (conta.renegociacao_origem || conta.origem_renegociacao) {
      const json = conta.renegociacao_origem || conta.origem_renegociacao
      try {
        const dados =
          typeof json === 'string' ? (JSON.parse(json) as Record<string, unknown>) : json
        const acordoRef = (dados as Record<string, unknown>).acordo_id as string | undefined
        if (acordoRef) {
          return (await pb.collection(COLECAO).getOne(acordoRef)) as AcordoRenegociacao
        }
      } catch {
        return null
      }
    }
    return null
  },
}

/** Adiciona `meses` a uma data YYYY-MM-DD com ancoragem no fim do mês. */
function adicionarMes(dataIso: string, meses: number): string {
  const [ano, mes, dia] = (dataIso || '').slice(0, 10).split('-').map(Number)
  if (!ano || !mes || !dia) return dataIso
  const base = new Date(Date.UTC(ano, mes - 1, dia))
  const diaOriginal = base.getUTCDate()
  base.setUTCMonth(base.getUTCMonth() + meses)
  if (base.getUTCDate() !== diaOriginal) {
    base.setUTCDate(0)
  }
  return base.toISOString().slice(0, 10)
}

/** Divide o valor em parcelas com correção de centavos na última. */
function calcularParcela(valorTotal: number, quantidade: number, indice: number): number {
  const totalCentavos = Math.round(valorTotal * 100)
  const centavosBase = Math.floor(totalCentavos / quantidade)
  const resto = totalCentavos - centavosBase * quantidade
  const centavos = centavosBase + (indice === quantidade - 1 ? resto : 0)
  return centavos / 100
}
