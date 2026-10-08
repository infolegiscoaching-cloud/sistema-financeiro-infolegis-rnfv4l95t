// Hook e Endpoint de Sincronização em Tempo Real de Devedores
// Executa no servidor mantendo a coleção 'devedores' 100% consistente com 'contas_receber'
// em criações, atualizações (baixas parciais/totais, renegociações, alterações de valor/status) e exclusões.

// 1. Endpoint HTTP para sincronização sob demanda em lote (chamado via POST /backend/v1/devedores/sync-batch)
routerAdd(
  'POST',
  '/backend/v1/devedores/sync-batch',
  (e) => {
    try {
      const hojeIso = new Date().toISOString().slice(0, 10)

      // Busca todas as contas a receber com status 'pendente'
      const contasPendentes = $app.findRecordsByFilter(
        'contas_receber',
        'status = "pendente"',
        'data_vencimento',
        10000,
        0,
      )

      // Busca clientes e devedores cadastrados
      const todosClientes = $app.findRecordsByFilter('clientes', '', '', 10000, 0)
      const todosDevedores = $app.findRecordsByFilter('devedores', '', '', 10000, 0)

      const clientePorId = {}
      for (let i = 0; i < todosClientes.length; i++) {
        const c = todosClientes[i]
        clientePorId[c.id] = c
      }

      const gerarChave = (nome, doc, origemId) => {
        const docClean = (doc || '').replace(/\D/g, '')
        if (docClean.length >= 11) return 'doc_' + docClean
        if (origemId) return 'cli_' + origemId
        const n = (nome || '').trim().toLowerCase()
        return n ? 'nome_' + n : ''
      }

      const agregados = {}

      for (let i = 0; i < contasPendentes.length; i++) {
        const cr = contasPendentes[i]
        const saldoRestanteRaw = cr.get('saldo_restante')
        const valorOriginal = cr.getFloat('valor')
        const valorEfetivo =
          saldoRestanteRaw !== null && saldoRestanteRaw !== undefined && saldoRestanteRaw !== ''
            ? cr.getFloat('saldo_restante')
            : valorOriginal
        if (valorEfetivo <= 0) continue

        const clienteId = cr.getString('cliente')
        const clienteObj = clienteId ? clientePorId[clienteId] : null

        let nomePessoa = ''
        let cpfPessoa = ''
        let telPessoa = ''
        let emailPessoa = ''

        if (clienteObj) {
          nomePessoa = clienteObj.getString('nome')
          cpfPessoa = clienteObj.getString('cpf_cnpj')
          telPessoa = clienteObj.getString('whatsapp') || clienteObj.getString('telefone')
          emailPessoa = clienteObj.getString('email')
        }

        if (!nomePessoa) {
          nomePessoa = cr.getString('descricao') || ''
        }

        const chave = gerarChave(nomePessoa, cpfPessoa, clienteId)
        if (!chave) continue

        if (!agregados[chave]) {
          agregados[chave] = {
            nome: nomePessoa,
            cpf_cnpj: cpfPessoa,
            telefone: telPessoa,
            email: emailPessoa,
            clienteId: clienteId,
            setor: cr.getString('setor'),
            curso: cr.getString('curso'),
            descricao: cr.getString('descricao'),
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

      const devedoresCol = $app.findCollectionByNameOrId('devedores')
      let atualizados = 0
      let criados = 0
      const chavesVisitadas = {}

      for (let i = 0; i < todosDevedores.length; i++) {
        const d = todosDevedores[i]
        const chave = gerarChave(
          d.getString('nome'),
          d.getString('cpf_cnpj'),
          d.getString('origem_referencia_id'),
        )

        if (chave) chavesVisitadas[chave] = true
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

          $app.save(d)
          atualizados++
        } else {
          // Devedor sem saldo em aberto
          const statusAtual = d.getString('status')
          const valorAtual = d.getFloat('valor_em_aberto')

          if (valorAtual > 0 || statusAtual !== 'Pago/Quitado') {
            d.set('valor_em_aberto', 0)
            d.set('parcelas_em_aberto', 0)
            d.set('status', 'Pago/Quitado')
            $app.save(d)
            atualizados++
          }
        }
      }

      // Cria registros para chaves que possuam débito mas ainda não existiam em devedores
      const chavesAgregadas = Object.keys(agregados)
      for (let i = 0; i < chavesAgregadas.length; i++) {
        const k = chavesAgregadas[i]
        if (chavesVisitadas[k]) continue
        const item = agregados[k]
        if (item.somaAberto <= 0) continue

        const novoDev = new Record(devedoresCol)
        novoDev.set('nome', item.nome)
        novoDev.set(
          'tipo',
          item.cpf_cnpj && item.cpf_cnpj.replace(/\D/g, '').length === 11
            ? 'Cliente PF'
            : 'Cliente PJ',
        )
        if (item.cpf_cnpj) novoDev.set('cpf_cnpj', item.cpf_cnpj)
        if (item.telefone) {
          novoDev.set('telefone', item.telefone)
          novoDev.set('whatsapp', item.telefone)
        }
        if (item.email) novoDev.set('email', item.email)
        novoDev.set('setor', item.setor || 'Contábil')
        novoDev.set('centro_custo', item.curso || 'Contas a Receber')
        novoDev.set('descricao_divida', item.descricao || 'Contas a Receber')
        novoDev.set('valor_total', Math.round(item.somaAberto * 100) / 100)
        novoDev.set('valor_em_aberto', Math.round(item.somaAberto * 100) / 100)
        novoDev.set('parcelas_em_aberto', item.parcelas)
        if (item.menorVenc) novoDev.set('data_vencimento', item.menorVenc)
        novoDev.set('status', item.temVencido ? 'Em atraso' : 'Em aberto')
        if (item.clienteId) {
          novoDev.set('origem_referencia_id', item.clienteId)
          novoDev.set('origem_tipo', 'cliente')
        }
        novoDev.set('observacao', 'Criado automaticamente via sincronização de consolidados.')
        $app.save(novoDev)
        criados++
      }

      return e.json(200, {
        success: true,
        criados: criados,
        atualizados: atualizados,
        totalProcessado: todosDevedores.length + criados,
      })
    } catch (err) {
      console.log('Erro na rota /backend/v1/devedores/sync-batch:', err)
      return e.json(500, {
        success: false,
        error: String(err),
      })
    }
  },
  $apis.requireAuth(),
)

// 2. Lifecycle hooks para contas_receber pontuais

// 2.1 Após criação de conta a receber: recalcula devedor
onRecordAfterCreateSuccess((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName !== 'contas_receber') {
    e.next()
    return
  }

  try {
    const recalcular = (clienteId, nomeDevedor) => {
      const hojeIso = new Date().toISOString().slice(0, 10)
      let devedorRec = null

      if (clienteId) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "origem_referencia_id = '" + clienteId + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      let clienteRec = null
      if (clienteId) {
        try {
          clienteRec = $app.findRecordById('clientes', clienteId)
        } catch (_) {}
      }

      const docClean = clienteRec ? (clienteRec.getString('cpf_cnpj') || '').replace(/\D/g, '') : ''

      if (!devedorRec && docClean.length >= 11) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "cpf_cnpj = '" + clienteRec.getString('cpf_cnpj').replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      if (!devedorRec && nomeDevedor) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "nome = '" + nomeDevedor.replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      const nomeFinal =
        (clienteRec ? clienteRec.getString('nome') : '') ||
        (devedorRec ? devedorRec.getString('nome') : '') ||
        nomeDevedor ||
        ''
      const docFinal =
        (clienteRec ? clienteRec.getString('cpf_cnpj') : '') ||
        (devedorRec ? devedorRec.getString('cpf_cnpj') : '') ||
        ''
      const telFinal =
        (clienteRec ? clienteRec.getString('whatsapp') || clienteRec.getString('telefone') : '') ||
        (devedorRec ? devedorRec.getString('whatsapp') || devedorRec.getString('telefone') : '') ||
        ''
      const emailFinal =
        (clienteRec ? clienteRec.getString('email') : '') ||
        (devedorRec ? devedorRec.getString('email') : '') ||
        ''
      const tipoCliente = clienteRec ? clienteRec.getString('tipo') : ''

      const filtros = []
      if (clienteId) filtros.push("cliente = '" + clienteId + "'")
      if (clienteRec && clienteRec.id && clienteRec.id !== clienteId) {
        filtros.push("cliente = '" + clienteRec.id + "'")
      }
      if (!clienteId && !clienteRec && nomeFinal) {
        filtros.push("descricao ~ '" + nomeFinal.replace(/'/g, "''") + "'")
      }

      if (filtros.length === 0) return

      const filtroFinal = 'status = "pendente" && (' + filtros.join(' || ') + ')'
      const contasPendentes = $app.findRecordsByFilter(
        'contas_receber',
        filtroFinal,
        'data_vencimento',
        1000,
        0,
      )

      let somaAberto = 0
      let parcelas = 0
      let menorVenc = ''
      let menorVencIso = ''
      let temVencido = false
      let ultimoSetor = ''
      let ultimoCurso = ''
      let ultimaDescricao = ''

      for (let i = 0; i < contasPendentes.length; i++) {
        const cr = contasPendentes[i]
        const saldoRestanteRaw = cr.get('saldo_restante')
        const valorOriginal = cr.getFloat('valor')
        const valorEfetivo =
          saldoRestanteRaw !== null && saldoRestanteRaw !== undefined && saldoRestanteRaw !== ''
            ? cr.getFloat('saldo_restante')
            : valorOriginal
        if (valorEfetivo <= 0) continue

        somaAberto += valorEfetivo
        parcelas += 1

        const venc = cr.getString('data_vencimento')
        const vencIso = venc ? venc.slice(0, 10) : ''
        if (vencIso) {
          if (!menorVencIso || vencIso < menorVencIso) {
            menorVencIso = vencIso
            menorVenc = venc
          }
          if (vencIso < hojeIso) temVencido = true
        }

        if (!ultimoSetor && cr.getString('setor')) ultimoSetor = cr.getString('setor')
        if (!ultimoCurso && cr.getString('curso')) ultimoCurso = cr.getString('curso')
        if (!ultimaDescricao && cr.getString('descricao'))
          ultimaDescricao = cr.getString('descricao')
      }

      somaAberto = Math.round(somaAberto * 100) / 100

      let setorTraduzido = 'Contábil'
      if (ultimoSetor === 'cursos_treinamentos') setorTraduzido = 'Cursos e Treinamentos'
      else if (ultimoSetor === 'marketing') setorTraduzido = 'Marketing'
      else if (ultimoSetor === 'certificado_digital') setorTraduzido = 'Certificado Digital'

      let tipoDev = 'Cliente PJ'
      if (tipoCliente === 'pf') tipoDev = 'Cliente PF'
      else if (ultimoCurso || ultimoSetor === 'cursos_treinamentos') tipoDev = 'Aluno'
      else if (docFinal.replace(/\D/g, '').length === 11) tipoDev = 'Cliente PF'

      const devedoresCol = $app.findCollectionByNameOrId('devedores')

      if (devedorRec) {
        const statusAtual = devedorRec.getString('status')
        const totalAtual = devedorRec.getFloat('valor_total')

        devedorRec.set('valor_em_aberto', somaAberto)
        devedorRec.set('valor_total', Math.max(totalAtual, somaAberto))
        devedorRec.set('parcelas_em_aberto', parcelas)

        if (menorVenc) devedorRec.set('data_vencimento', menorVenc)

        if (somaAberto <= 0) {
          devedorRec.set('status', 'Pago/Quitado')
        } else if (statusAtual === 'Negociando') {
          devedorRec.set('status', 'Negociando')
        } else if (temVencido) {
          devedorRec.set('status', 'Em atraso')
        } else {
          devedorRec.set('status', 'Em aberto')
        }

        if (docFinal && !devedorRec.getString('cpf_cnpj')) devedorRec.set('cpf_cnpj', docFinal)
        if (telFinal && !devedorRec.getString('telefone')) {
          devedorRec.set('telefone', telFinal)
          devedorRec.set('whatsapp', telFinal)
        }
        if (emailFinal && !devedorRec.getString('email')) devedorRec.set('email', emailFinal)
        if (clienteId && !devedorRec.getString('origem_referencia_id')) {
          devedorRec.set('origem_referencia_id', clienteId)
          devedorRec.set('origem_tipo', 'cliente')
        }

        $app.save(devedorRec)
      } else if (somaAberto > 0 && nomeFinal) {
        const novoDev = new Record(devedoresCol)
        novoDev.set('nome', nomeFinal)
        novoDev.set('tipo', tipoDev)
        if (docFinal) novoDev.set('cpf_cnpj', docFinal)
        if (telFinal) {
          novoDev.set('telefone', telFinal)
          novoDev.set('whatsapp', telFinal)
        }
        if (emailFinal) novoDev.set('email', emailFinal)
        novoDev.set('setor', setorTraduzido)
        novoDev.set('centro_custo', ultimoCurso || 'Contas a Receber')
        novoDev.set('descricao_divida', ultimaDescricao || 'Contas a Receber')
        novoDev.set('valor_total', somaAberto)
        novoDev.set('valor_em_aberto', somaAberto)
        novoDev.set('parcelas_em_aberto', parcelas)
        if (menorVenc) novoDev.set('data_vencimento', menorVenc)
        novoDev.set('status', temVencido ? 'Em atraso' : 'Em aberto')
        if (clienteId || (clienteRec && clienteRec.id)) {
          novoDev.set('origem_referencia_id', clienteId || clienteRec.id)
          novoDev.set('origem_tipo', 'cliente')
        }
        novoDev.set(
          'observacao',
          'Cadastrado e consolidado automaticamente a partir de contas a receber.',
        )
        $app.save(novoDev)
      }
    }

    const clienteId = e.record.getString('cliente')
    const descCr = e.record.getString('descricao') || ''
    recalcular(clienteId, descCr)
  } catch (err) {
    console.log('Erro no hook onRecordAfterCreateSuccess contas_receber:', err)
  }

  e.next()
}, 'contas_receber')

// 2.2 Após atualização de conta a receber: recalcula devedor novo e antigo (cobre baixa parcial/total, renegociação, reabertura, troca de cliente ou valor)
onRecordAfterUpdateSuccess((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName !== 'contas_receber') {
    e.next()
    return
  }

  try {
    const recalcular = (clienteId, nomeDevedor) => {
      const hojeIso = new Date().toISOString().slice(0, 10)
      let devedorRec = null

      if (clienteId) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "origem_referencia_id = '" + clienteId + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      let clienteRec = null
      if (clienteId) {
        try {
          clienteRec = $app.findRecordById('clientes', clienteId)
        } catch (_) {}
      }

      const docClean = clienteRec ? (clienteRec.getString('cpf_cnpj') || '').replace(/\D/g, '') : ''

      if (!devedorRec && docClean.length >= 11) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "cpf_cnpj = '" + clienteRec.getString('cpf_cnpj').replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      if (!devedorRec && nomeDevedor) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "nome = '" + nomeDevedor.replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      const nomeFinal =
        (clienteRec ? clienteRec.getString('nome') : '') ||
        (devedorRec ? devedorRec.getString('nome') : '') ||
        nomeDevedor ||
        ''
      const docFinal =
        (clienteRec ? clienteRec.getString('cpf_cnpj') : '') ||
        (devedorRec ? devedorRec.getString('cpf_cnpj') : '') ||
        ''
      const telFinal =
        (clienteRec ? clienteRec.getString('whatsapp') || clienteRec.getString('telefone') : '') ||
        (devedorRec ? devedorRec.getString('whatsapp') || devedorRec.getString('telefone') : '') ||
        ''
      const emailFinal =
        (clienteRec ? clienteRec.getString('email') : '') ||
        (devedorRec ? devedorRec.getString('email') : '') ||
        ''
      const tipoCliente = clienteRec ? clienteRec.getString('tipo') : ''

      const filtros = []
      if (clienteId) filtros.push("cliente = '" + clienteId + "'")
      if (clienteRec && clienteRec.id && clienteRec.id !== clienteId) {
        filtros.push("cliente = '" + clienteRec.id + "'")
      }
      if (!clienteId && !clienteRec && nomeFinal) {
        filtros.push("descricao ~ '" + nomeFinal.replace(/'/g, "''") + "'")
      }

      if (filtros.length === 0) return

      const filtroFinal = 'status = "pendente" && (' + filtros.join(' || ') + ')'
      const contasPendentes = $app.findRecordsByFilter(
        'contas_receber',
        filtroFinal,
        'data_vencimento',
        1000,
        0,
      )

      let somaAberto = 0
      let parcelas = 0
      let menorVenc = ''
      let menorVencIso = ''
      let temVencido = false

      for (let i = 0; i < contasPendentes.length; i++) {
        const cr = contasPendentes[i]
        const saldoRestanteRaw = cr.get('saldo_restante')
        const valorOriginal = cr.getFloat('valor')
        const valorEfetivo =
          saldoRestanteRaw !== null && saldoRestanteRaw !== undefined && saldoRestanteRaw !== ''
            ? cr.getFloat('saldo_restante')
            : valorOriginal
        if (valorEfetivo <= 0) continue

        somaAberto += valorEfetivo
        parcelas += 1

        const venc = cr.getString('data_vencimento')
        const vencIso = venc ? venc.slice(0, 10) : ''
        if (vencIso) {
          if (!menorVencIso || vencIso < menorVencIso) {
            menorVencIso = vencIso
            menorVenc = venc
          }
          if (vencIso < hojeIso) temVencido = true
        }
      }

      somaAberto = Math.round(somaAberto * 100) / 100

      if (devedorRec) {
        const statusAtual = devedorRec.getString('status')
        const totalAtual = devedorRec.getFloat('valor_total')

        devedorRec.set('valor_em_aberto', somaAberto)
        devedorRec.set('valor_total', Math.max(totalAtual, somaAberto))
        devedorRec.set('parcelas_em_aberto', parcelas)

        if (menorVenc) devedorRec.set('data_vencimento', menorVenc)

        if (somaAberto <= 0) {
          devedorRec.set('status', 'Pago/Quitado')
        } else if (statusAtual === 'Negociando') {
          devedorRec.set('status', 'Negociando')
        } else if (temVencido) {
          devedorRec.set('status', 'Em atraso')
        } else {
          devedorRec.set('status', 'Em aberto')
        }

        $app.save(devedorRec)
      }
    }

    const clienteIdAtual = e.record.getString('cliente')
    const descAtual = e.record.getString('descricao') || ''

    const originalRecord = e.record.original ? e.record.original() : null
    const clienteIdAntigo = originalRecord ? originalRecord.getString('cliente') : ''
    const descAntiga = originalRecord ? originalRecord.getString('descricao') || '' : ''

    recalcular(clienteIdAtual, descAtual)

    if (clienteIdAntigo && clienteIdAntigo !== clienteIdAtual) {
      recalcular(clienteIdAntigo, descAntiga)
    } else if (!clienteIdAtual && descAntiga && descAntiga !== descAtual) {
      recalcular('', descAntiga)
    }
  } catch (err) {
    console.log('Erro no hook onRecordAfterUpdateSuccess contas_receber:', err)
  }

  e.next()
}, 'contas_receber')

// 2.3 Após exclusão de conta a receber: recalcula devedor da conta excluída
onRecordAfterDeleteSuccess((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName !== 'contas_receber') {
    e.next()
    return
  }

  try {
    const recalcular = (clienteId, nomeDevedor) => {
      const hojeIso = new Date().toISOString().slice(0, 10)
      let devedorRec = null

      if (clienteId) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "origem_referencia_id = '" + clienteId + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      let clienteRec = null
      if (clienteId) {
        try {
          clienteRec = $app.findRecordById('clientes', clienteId)
        } catch (_) {}
      }

      const docClean = clienteRec ? (clienteRec.getString('cpf_cnpj') || '').replace(/\D/g, '') : ''

      if (!devedorRec && docClean.length >= 11) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "cpf_cnpj = '" + clienteRec.getString('cpf_cnpj').replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      if (!devedorRec && nomeDevedor) {
        try {
          const records = $app.findRecordsByFilter(
            'devedores',
            "nome = '" + nomeDevedor.replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) devedorRec = records[0]
        } catch (_) {}
      }

      const nomeFinal =
        (clienteRec ? clienteRec.getString('nome') : '') ||
        (devedorRec ? devedorRec.getString('nome') : '') ||
        nomeDevedor ||
        ''

      const filtros = []
      if (clienteId) filtros.push("cliente = '" + clienteId + "'")
      if (clienteRec && clienteRec.id && clienteRec.id !== clienteId) {
        filtros.push("cliente = '" + clienteRec.id + "'")
      }
      if (!clienteId && !clienteRec && nomeFinal) {
        filtros.push("descricao ~ '" + nomeFinal.replace(/'/g, "''") + "'")
      }

      if (filtros.length === 0) return

      const filtroFinal = 'status = "pendente" && (' + filtros.join(' || ') + ')'
      const contasPendentes = $app.findRecordsByFilter(
        'contas_receber',
        filtroFinal,
        'data_vencimento',
        1000,
        0,
      )

      let somaAberto = 0
      let parcelas = 0
      let menorVenc = ''
      let menorVencIso = ''
      let temVencido = false

      for (let i = 0; i < contasPendentes.length; i++) {
        const cr = contasPendentes[i]
        const saldoRestanteRaw = cr.get('saldo_restante')
        const valorOriginal = cr.getFloat('valor')
        const valorEfetivo =
          saldoRestanteRaw !== null && saldoRestanteRaw !== undefined && saldoRestanteRaw !== ''
            ? cr.getFloat('saldo_restante')
            : valorOriginal
        if (valorEfetivo <= 0) continue

        somaAberto += valorEfetivo
        parcelas += 1

        const venc = cr.getString('data_vencimento')
        const vencIso = venc ? venc.slice(0, 10) : ''
        if (vencIso) {
          if (!menorVencIso || vencIso < menorVencIso) {
            menorVencIso = vencIso
            menorVenc = venc
          }
          if (vencIso < hojeIso) temVencido = true
        }
      }

      somaAberto = Math.round(somaAberto * 100) / 100

      if (devedorRec) {
        const statusAtual = devedorRec.getString('status')
        const totalAtual = devedorRec.getFloat('valor_total')

        devedorRec.set('valor_em_aberto', somaAberto)
        devedorRec.set('valor_total', Math.max(totalAtual, somaAberto))
        devedorRec.set('parcelas_em_aberto', parcelas)

        if (menorVenc) devedorRec.set('data_vencimento', menorVenc)

        if (somaAberto <= 0) {
          devedorRec.set('status', 'Pago/Quitado')
        } else if (statusAtual === 'Negociando') {
          devedorRec.set('status', 'Negociando')
        } else if (temVencido) {
          devedorRec.set('status', 'Em atraso')
        } else {
          devedorRec.set('status', 'Em aberto')
        }

        $app.save(devedorRec)
      }
    }

    const clienteId = e.record.getString('cliente')
    const descCr = e.record.getString('descricao') || ''
    recalcular(clienteId, descCr)
  } catch (err) {
    console.log('Erro no hook onRecordAfterDeleteSuccess contas_receber:', err)
  }

  e.next()
}, 'contas_receber')
