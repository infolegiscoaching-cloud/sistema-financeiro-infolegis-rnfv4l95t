import pb from '@/lib/pocketbase/client'
import type {
  ValeAdiantamento,
  TipoValeAdiantamento,
  StatusValeAdiantamento,
} from '@/types/financeiro'

export interface ValeAdiantamentoInput {
  colaborador: string
  tipo: TipoValeAdiantamento
  valor: number
  data: string
  observacao?: string
  status: StatusValeAdiantamento
  conta?: string
}

// Helper interno para obter o ID da conta do caixa padrão caso não seja especificada
async function obterContaCaixaPadrao(contaIdInformada?: string): Promise<string | undefined> {
  if (contaIdInformada) return contaIdInformada
  try {
    const caixa = await pb.collection('contas').getFirstListItem('tipo = "caixa"')
    if (caixa) return caixa.id
  } catch {
    /* intentionally ignored */
  }
  try {
    const primeira = await pb.collection('contas').getFirstListItem('')
    if (primeira) return primeira.id
  } catch {
    /* intentionally ignored */
  }
  return undefined
}

// Helper interno para obter nome do colaborador
async function obterNomeColaborador(colaboradorId: string): Promise<string> {
  try {
    const c = await pb.collection('colaboradores').getOne(colaboradorId)
    return c.nome || 'Colaborador'
  } catch (_) {
    return 'Colaborador'
  }
}

export const valesService = {
  async listar(): Promise<ValeAdiantamento[]> {
    return await pb.collection('vales_adiantamentos').getFullList<ValeAdiantamento>({
      sort: '-data',
      expand: 'colaborador,conta',
    })
  },

  async obterPorId(id: string): Promise<ValeAdiantamento> {
    return await pb.collection('vales_adiantamentos').getOne<ValeAdiantamento>(id, {
      expand: 'colaborador,conta',
    })
  },

  /**
   * 1. Lançamento de vale/adiantamento → saída automática no caixa
   * Cria o registro em vales_adiantamentos e registra a saída correspondente no caixa/conta.
   * Se o vale já for criado como Descontado, cria também a entrada de estorno correspondente.
   */
  async criar(data: ValeAdiantamentoInput): Promise<ValeAdiantamento> {
    const contaDestinoId = await obterContaCaixaPadrao(data.conta)
    const payload = {
      ...data,
      conta: contaDestinoId,
    }

    const valeCriado = await pb
      .collection('vales_adiantamentos')
      .create<ValeAdiantamento>(payload, {
        expand: 'colaborador,conta',
      })

    const nomeColab =
      valeCriado.expand?.colaborador?.nome || (await obterNomeColaborador(valeCriado.colaborador))
    const tipoTexto = valeCriado.tipo || 'Adiantamento'
    const descSaida = `${tipoTexto} — ${nomeColab}`

    // 1. Criar saída no caixa
    try {
      await pb.collection('contas_pagar').create({
        descricao: descSaida,
        setor: 'contabil',
        valor: valeCriado.valor,
        data_vencimento: valeCriado.data,
        status: 'pago',
        tipo_saida: tipoTexto.toLowerCase() === 'vale' ? 'vale' : 'adiantamento',
        data_pagamento: valeCriado.data,
        conta: contaDestinoId || null,
        conciliado: true,
        data_conciliacao: valeCriado.data,
        origem_vale: valeCriado.id,
        tipo_lancamento: 'vale_adiantamento',
      })
    } catch (err) {
      console.error('Erro ao gerar saída automática no caixa para o vale:', err)
    }

    // Se já foi cadastrado diretamente como Descontado, gerar entrada de estorno no caixa
    if (valeCriado.status === 'Descontado') {
      try {
        await pb.collection('contas_receber').create({
          descricao: `Estorno de ${tipoTexto} — ${nomeColab}`,
          setor: 'contabil',
          origem: `Estorno de ${tipoTexto}`,
          valor: valeCriado.valor,
          data_vencimento: valeCriado.data,
          status: 'recebido',
          data_recebimento: valeCriado.data,
          tipo_pagamento: 'dinheiro',
          conta: contaDestinoId || null,
          conciliado: true,
          data_conciliacao: valeCriado.data,
          origem_vale: valeCriado.id,
          tipo_lancamento: 'estorno_vale',
        })
      } catch (err) {
        console.error('Erro ao gerar entrada de estorno automática para o vale descontado:', err)
      }
    }

    return valeCriado
  },

  /**
   * Atualizar vale e sincronizar os lançamentos no caixa.
   */
  async atualizar(id: string, data: Partial<ValeAdiantamentoInput>): Promise<ValeAdiantamento> {
    const valeAntes = await pb.collection('vales_adiantamentos').getOne<ValeAdiantamento>(id)
    const contaDestinoId = data.conta !== undefined ? data.conta : valeAntes.conta
    const payload = {
      ...data,
      conta: contaDestinoId,
    }

    const valeAtualizado = await pb
      .collection('vales_adiantamentos')
      .update<ValeAdiantamento>(id, payload, {
        expand: 'colaborador,conta',
      })

    const nomeColab =
      valeAtualizado.expand?.colaborador?.nome ||
      (await obterNomeColaborador(valeAtualizado.colaborador))
    const tipoTexto = valeAtualizado.tipo || 'Adiantamento'
    const descSaida = `${tipoTexto} — ${nomeColab}`

    // Sincronizar lançamento de saída em contas_pagar
    try {
      const saidas = await pb.collection('contas_pagar').getFullList({
        filter: `origem_vale = "${valeAtualizado.id}"`,
      })
      if (saidas.length > 0) {
        for (const saida of saidas) {
          await pb.collection('contas_pagar').update(saida.id, {
            descricao: descSaida,
            valor: valeAtualizado.valor,
            data_vencimento: valeAtualizado.data,
            data_pagamento: valeAtualizado.data,
            tipo_saida: tipoTexto.toLowerCase() === 'vale' ? 'vale' : 'adiantamento',
            conta: contaDestinoId || null,
            conciliado: true,
            data_conciliacao: valeAtualizado.data,
          })
        }
      } else {
        // Se por ventura não existia saída, cria
        await pb.collection('contas_pagar').create({
          descricao: descSaida,
          setor: 'contabil',
          valor: valeAtualizado.valor,
          data_vencimento: valeAtualizado.data,
          status: 'pago',
          tipo_saida: tipoTexto.toLowerCase() === 'vale' ? 'vale' : 'adiantamento',
          data_pagamento: valeAtualizado.data,
          conta: contaDestinoId || null,
          conciliado: true,
          data_conciliacao: valeAtualizado.data,
          origem_vale: valeAtualizado.id,
          tipo_lancamento: 'vale_adiantamento',
        })
      }
    } catch (err) {
      console.error('Erro ao atualizar saída correspondente ao vale:', err)
    }

    // Se mudou o status, sincronizar estorno
    if (data.status && data.status !== valeAntes.status) {
      if (data.status === 'Descontado') {
        // Criar ou atualizar entrada de estorno
        try {
          const entradas = await pb.collection('contas_receber').getFullList({
            filter: `origem_vale = "${valeAtualizado.id}"`,
          })
          if (entradas.length === 0) {
            await pb.collection('contas_receber').create({
              descricao: `Estorno de ${tipoTexto} — ${nomeColab}`,
              setor: 'contabil',
              origem: `Estorno de ${tipoTexto}`,
              valor: valeAtualizado.valor,
              data_vencimento: valeAtualizado.data,
              status: 'recebido',
              data_recebimento: valeAtualizado.data,
              tipo_pagamento: 'dinheiro',
              conta: contaDestinoId || null,
              conciliado: true,
              data_conciliacao: valeAtualizado.data,
              origem_vale: valeAtualizado.id,
              tipo_lancamento: 'estorno_vale',
            })
          } else {
            for (const ent of entradas) {
              await pb.collection('contas_receber').update(ent.id, {
                descricao: `Estorno de ${tipoTexto} — ${nomeColab}`,
                valor: valeAtualizado.valor,
                data_vencimento: valeAtualizado.data,
                data_recebimento: valeAtualizado.data,
                conta: contaDestinoId || null,
              })
            }
          }
        } catch (err) {
          console.error('Erro ao sincronizar estorno no caixa:', err)
        }
      } else if (data.status === 'Pendente') {
        // Remover lançamentos de estorno se voltou para pendente
        try {
          const entradas = await pb.collection('contas_receber').getFullList({
            filter: `origem_vale = "${valeAtualizado.id}"`,
          })
          for (const ent of entradas) {
            await pb.collection('contas_receber').delete(ent.id)
          }
        } catch (err) {
          console.error('Erro ao remover estorno do vale revertido para pendente:', err)
        }
      }
    } else if (valeAtualizado.status === 'Descontado') {
      // Se continuou descontado mas alterou valor/data/conta, atualizar a entrada de estorno
      try {
        const entradas = await pb.collection('contas_receber').getFullList({
          filter: `origem_vale = "${valeAtualizado.id}"`,
        })
        for (const ent of entradas) {
          await pb.collection('contas_receber').update(ent.id, {
            descricao: `Estorno de ${tipoTexto} — ${nomeColab}`,
            valor: valeAtualizado.valor,
            data_vencimento: valeAtualizado.data,
            data_recebimento: valeAtualizado.data,
            conta: contaDestinoId || null,
          })
        }
      } catch (err) {
        console.error('Erro ao atualizar dados do estorno:', err)
      }
    }

    return valeAtualizado
  },

  /**
   * 2. Marcar como descontado → entrada de estorno no caixa
   * Quando o status do vale mudar de Pendente para Descontado, registrar uma entrada no caixa equivalente.
   * Se o status voltar para Pendente, estornar o estorno (remover o lançamento de entrada), mantendo a consistência.
   */
  async alternarStatus(id: string, statusAtual: StatusValeAdiantamento): Promise<ValeAdiantamento> {
    const novoStatus: StatusValeAdiantamento =
      statusAtual === 'Pendente' ? 'Descontado' : 'Pendente'

    const valeAtualizado = await pb
      .collection('vales_adiantamentos')
      .update<ValeAdiantamento>(id, { status: novoStatus }, { expand: 'colaborador,conta' })

    const nomeColab =
      valeAtualizado.expand?.colaborador?.nome ||
      (await obterNomeColaborador(valeAtualizado.colaborador))
    const tipoTexto = valeAtualizado.tipo || 'Adiantamento'
    const contaDestinoId = await obterContaCaixaPadrao(valeAtualizado.conta)

    if (novoStatus === 'Descontado') {
      // Registrar entrada no caixa (estorno do desconto em folha)
      try {
        const entradasExistentes = await pb.collection('contas_receber').getFullList({
          filter: `origem_vale = "${valeAtualizado.id}"`,
        })

        if (entradasExistentes.length === 0) {
          const hojeIso = new Date().toISOString()
          await pb.collection('contas_receber').create({
            descricao: `Estorno de ${tipoTexto} — ${nomeColab}`,
            setor: 'contabil',
            origem: `Estorno de ${tipoTexto}`,
            valor: valeAtualizado.valor,
            data_vencimento: valeAtualizado.data || hojeIso,
            status: 'recebido',
            data_recebimento: hojeIso,
            tipo_pagamento: 'dinheiro',
            conta: contaDestinoId || null,
            conciliado: true,
            data_conciliacao: hojeIso,
            origem_vale: valeAtualizado.id,
            tipo_lancamento: 'estorno_vale',
          })
        }
      } catch (err) {
        console.error('Erro ao criar entrada de estorno no caixa:', err)
      }
    } else {
      // Revertido para Pendente: remover o estorno para que o caixa reflita apenas a saída em aberto
      try {
        const entradasExistentes = await pb.collection('contas_receber').getFullList({
          filter: `origem_vale = "${valeAtualizado.id}"`,
        })
        for (const ent of entradasExistentes) {
          await pb.collection('contas_receber').delete(ent.id)
        }
      } catch (err) {
        console.error('Erro ao reverter estorno no caixa:', err)
      }
    }

    return valeAtualizado
  },

  /**
   * Excluir vale: remover também os lançamentos automáticos correspondentes em contas_pagar e contas_receber
   */
  async excluir(id: string): Promise<boolean> {
    // 1. Remover saídas associadas
    try {
      const saidas = await pb.collection('contas_pagar').getFullList({
        filter: `origem_vale = "${id}"`,
      })
      for (const s of saidas) {
        await pb.collection('contas_pagar').delete(s.id)
      }
    } catch (err) {
      console.warn('Aviso ao excluir saídas vinculadas ao vale:', err)
    }

    // 2. Remover entradas de estorno associadas
    try {
      const entradas = await pb.collection('contas_receber').getFullList({
        filter: `origem_vale = "${id}"`,
      })
      for (const e of entradas) {
        await pb.collection('contas_receber').delete(e.id)
      }
    } catch (err) {
      console.warn('Aviso ao excluir estornos vinculados ao vale:', err)
    }

    // 3. Excluir o registro do vale
    return await pb.collection('vales_adiantamentos').delete(id)
  },
}
