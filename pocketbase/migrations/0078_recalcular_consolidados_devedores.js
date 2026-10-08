// Migração 0078: Recalcular consolidados de todos os devedores a partir das contas a receber reais.
// Garante que a coleção 'devedores' reflita a soma real das contas pendentes (usando saldo_restante > 0 se houver, senão valor),
// a menor data de vencimento pendente, parcelas em aberto e o status correto ('Pago/Quitado', 'Em atraso' ou 'Em aberto').

migrate(
  (app) => {
    const hojeIso = new Date().toISOString().slice(0, 10)

    // 1. Busca todas as contas a receber com status 'pendente'
    const contasPendentes = app.findRecordsByFilter(
      'contas_receber',
      'status = "pendente"',
      'data_vencimento',
      10000,
      0,
    )

    // 2. Busca clientes e devedores cadastrados
    const todosClientes = app.findRecordsByFilter('clientes', '', '', 10000, 0)
    const todosDevedores = app.findRecordsByFilter('devedores', '', '', 10000, 0)

    // Mapeamentos de clientes por id, cpf_cnpj limpo e nome normalizado
    const clientePorId = {}
    const clientePorDoc = {}
    const clientePorNome = {}
    for (let i = 0; i < todosClientes.length; i++) {
      const c = todosClientes[i]
      clientePorId[c.id] = c
      const docClean = (c.getString('cpf_cnpj') || '').replace(/\D/g, '')
      if (docClean.length >= 11) {
        clientePorDoc[docClean] = c
      }
      const nomeNorm = (c.getString('nome') || '').trim().toLowerCase()
      if (nomeNorm) {
        clientePorNome[nomeNorm] = c
      }
    }

    // Chave canônica unificada: doc_<cpf_cnpj_limpo> > cli_<origem_id> > nome_<nome_normalizado>
    const gerarChave = (nome, doc, origemId) => {
      const docClean = (doc || '').replace(/\D/g, '')
      if (docClean.length >= 11) return 'doc_' + docClean
      if (origemId) return 'cli_' + origemId
      const n = (nome || '').trim().toLowerCase()
      return n ? 'nome_' + n : ''
    }

    // Agrupador de totais reais por chave canônica
    // { somaAberto: number, parcelas: number, menorVenc: string, menorVencIso: string, temVencido: boolean, nomes: string[] }
    const agregados = {}

    for (let i = 0; i < contasPendentes.length; i++) {
      const cr = contasPendentes[i]

      // Valor efetivo em aberto: usa saldo_restante se > 0, senão valor
      const saldoRestante = cr.getFloat('saldo_restante')
      const valorOriginal = cr.getFloat('valor')
      const valorEfetivo = saldoRestante > 0 ? saldoRestante : valorOriginal
      if (valorEfetivo <= 0) continue

      const clienteId = cr.getString('cliente')
      const clienteObj = clienteId ? clientePorId[clienteId] : null

      let nomePessoa = ''
      let cpfPessoa = ''

      if (clienteObj) {
        nomePessoa = clienteObj.getString('nome')
        cpfPessoa = clienteObj.getString('cpf_cnpj')
      }

      if (!nomePessoa) {
        nomePessoa = cr.getString('descricao') || ''
      }

      const chave = gerarChave(nomePessoa, cpfPessoa, clienteId)
      if (!chave) continue

      if (!agregados[chave]) {
        agregados[chave] = {
          somaAberto: 0,
          parcelas: 0,
          menorVenc: '',
          menorVencIso: '',
          temVencido: false,
        }
      }

      const item = agregados[chave]
      item.somaAberto += valorEfetivo
      item.parcelas += 1

      const venc = cr.getString('data_vencimento')
      const vencIso = venc ? venc.slice(0, 10) : ''
      if (vencIso) {
        if (!item.menorVencIso || vencIso < item.menorVencIso) {
          item.menorVencIso = vencIso
          item.menorVenc = venc
        }
        if (vencIso < hojeIso) {
          item.temVencido = true
        }
      }
    }

    // 3. Atualiza cada registro de devedor existente
    let atualizados = 0
    let quitados = 0

    for (let i = 0; i < todosDevedores.length; i++) {
      const d = todosDevedores[i]
      const chave = gerarChave(
        d.getString('nome'),
        d.getString('cpf_cnpj'),
        d.getString('origem_referencia_id'),
      )

      const agregado = chave ? agregados[chave] : null

      if (agregado && agregado.somaAberto > 0) {
        const novoAberto = Math.round(agregado.somaAberto * 100) / 100
        const totalAtual = d.getFloat('valor_total')
        const statusAtual = d.getString('status')

        d.set('valor_em_aberto', novoAberto)
        d.set('valor_total', Math.max(totalAtual, novoAberto))
        d.set('parcelas_em_aberto', agregado.parcelas)

        if (agregado.menorVenc) {
          d.set('data_vencimento', agregado.menorVenc)
        }

        if (statusAtual === 'Negociando') {
          d.set('status', 'Negociando')
        } else if (agregado.temVencido) {
          d.set('status', 'Em atraso')
        } else {
          d.set('status', 'Em aberto')
        }

        app.save(d)
        atualizados++
      } else {
        // Devedor não possui contas pendentes no sistema -> quitado
        const statusAtual = d.getString('status')
        const valorAtual = d.getFloat('valor_em_aberto')

        if (valorAtual > 0 || statusAtual !== 'Pago/Quitado') {
          d.set('valor_em_aberto', 0)
          d.set('parcelas_em_aberto', 0)
          d.set('status', 'Pago/Quitado')
          app.save(d)
          quitados++
        }
      }
    }

    console.log(
      `[Migração 0078] Recalculados devedores: ${atualizados} atualizados com pendências, ${quitados} quitados. Total devedores avaliados: ${todosDevedores.length}`,
    )
  },
  (app) => {
    // Reversão não é necessária pois é um recálculo de dados consolidados derivados de contas_receber.
  },
)
