// Sincroniza devedores automaticamente quando uma conta a receber é criada ou atualizada
// Garante reconciliação por cliente/documento/nome evitando duplicação

onRecordAfterCreateSuccess((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName !== 'contas_receber') {
    e.next()
    return
  }

  try {
    const status = e.record.getString('status')
    const valor = e.record.getFloat('valor')
    if (status !== 'pendente' || valor <= 0) {
      e.next()
      return
    }

    const clienteId = e.record.getString('cliente')
    let nomeCliente = ''
    let cpfCnpj = ''
    let telefone = ''
    let whatsapp = ''
    let email = ''
    let tipoCliente = 'pf'

    if (clienteId) {
      try {
        const clienteRec = $app.findRecordById('clientes', clienteId)
        if (clienteRec) {
          nomeCliente = clienteRec.getString('nome')
          cpfCnpj = clienteRec.getString('cpf_cnpj')
          telefone = clienteRec.getString('telefone')
          whatsapp = clienteRec.getString('whatsapp') || clienteRec.getString('telefone')
          email = clienteRec.getString('email')
          tipoCliente = clienteRec.getString('tipo')
        }
      } catch (_) {}
    }

    if (!nomeCliente) {
      nomeCliente = e.record.getString('descricao') || 'Cliente a Receber'
    }

    // Busca se já existe devedor cadastrado com este clienteId ou CPF/CNPJ
    const devedoresCol = $app.findCollectionByNameOrId('devedores')
    let devedorEncontrado = null

    if (clienteId) {
      const records = $app.findRecordsByFilter(
        'devedores',
        "origem_referencia_id = '" + clienteId + "'",
        '-created',
        1,
        0,
      )
      if (records && records.length > 0) {
        devedorEncontrado = records[0]
      }
    }

    if (!devedorEncontrado && cpfCnpj && cpfCnpj.length >= 11) {
      const records = $app.findRecordsByFilter(
        'devedores',
        "cpf_cnpj = '" + cpfCnpj + "'",
        '-created',
        1,
        0,
      )
      if (records && records.length > 0) {
        devedorEncontrado = records[0]
      }
    }

    const setorCr = e.record.getString('setor')
    let setorTraduzido = 'Contábil'
    if (setorCr === 'cursos_treinamentos') setorTraduzido = 'Cursos e Treinamentos'
    else if (setorCr === 'marketing') setorTraduzido = 'Marketing'
    else if (setorCr === 'certificado_digital') setorTraduzido = 'Certificado Digital'

    const curso = e.record.getString('curso')
    let tipoDev = tipoCliente === 'pj' ? 'Cliente PJ' : 'Cliente PF'
    if (curso || setorCr === 'cursos_treinamentos') tipoDev = 'Aluno'

    const venc = e.record.getString('data_vencimento')

    if (devedorEncontrado) {
      // Atualiza valores acumulados
      const atualAberto = devedorEncontrado.getFloat('valor_em_aberto')
      const atualTotal = devedorEncontrado.getFloat('valor_total')
      const parcelas = devedorEncontrado.getInt('parcelas_em_aberto') || 1

      devedorEncontrado.set('valor_em_aberto', atualAberto + valor)
      devedorEncontrado.set('valor_total', Math.max(atualTotal, atualAberto + valor))
      devedorEncontrado.set('parcelas_em_aberto', parcelas + 1)
      if (clienteId && !devedorEncontrado.getString('origem_referencia_id')) {
        devedorEncontrado.set('origem_referencia_id', clienteId)
        devedorEncontrado.set('origem_tipo', 'cliente')
      }
      $app.save(devedorEncontrado)
    } else {
      // Cria devedor
      const novoDev = new Record(devedoresCol)
      novoDev.set('nome', nomeCliente)
      novoDev.set('tipo', tipoDev)
      if (cpfCnpj) novoDev.set('cpf_cnpj', cpfCnpj)
      if (telefone) novoDev.set('telefone', telefone)
      if (whatsapp) novoDev.set('whatsapp', whatsapp)
      if (email) novoDev.set('email', email)
      novoDev.set('setor', setorTraduzido)
      novoDev.set('centro_custo', curso || 'Contas a Receber')
      novoDev.set('descricao_divida', e.record.getString('descricao'))
      novoDev.set('valor_total', valor)
      novoDev.set('valor_em_aberto', valor)
      novoDev.set('parcelas_em_aberto', 1)
      if (venc) novoDev.set('data_vencimento', venc)
      novoDev.set('status', 'Em aberto')
      if (clienteId) {
        novoDev.set('origem_referencia_id', clienteId)
        novoDev.set('origem_tipo', 'cliente')
      }
      novoDev.set('observacao', 'Cadastrado automaticamente a partir de lançamento a receber.')
      $app.save(novoDev)
    }
  } catch (err) {
    console.log('Erro no hook de sincronização automática de devedor:', err)
  }

  e.next()
}, 'contas_receber')

onRecordAfterUpdateSuccess((e) => {
  const collectionName = e.record?.collection()?.name || e.collection?.name || ''
  if (collectionName !== 'contas_receber') {
    e.next()
    return
  }

  try {
    const status = e.record.getString('status')
    const valor = e.record.getFloat('valor')
    const clienteId = e.record.getString('cliente')

    // Se o status virou recebido ou renegociada, abater do devedor correspondente
    const originalRecord = e.record.original ? e.record.original() : null
    const oldStatus = originalRecord ? originalRecord.getString('status') : ''

    if (oldStatus === 'pendente' && (status === 'recebido' || status === 'renegociada')) {
      if (clienteId) {
        const records = $app.findRecordsByFilter(
          'devedores',
          "origem_referencia_id = '" + clienteId + "'",
          '-created',
          1,
          0,
        )
        if (records && records.length > 0) {
          const dev = records[0]
          const atualAberto = dev.getFloat('valor_em_aberto')
          const novoAberto = Math.max(0, atualAberto - valor)
          const parcelas = Math.max(0, (dev.getInt('parcelas_em_aberto') || 1) - 1)

          dev.set('valor_em_aberto', novoAberto)
          dev.set('parcelas_em_aberto', parcelas)
          if (novoAberto <= 0) {
            dev.set('status', 'Pago/Quitado')
          }
          $app.save(dev)
        }
      }
    }
  } catch (err) {
    console.log('Erro no hook update contas_receber:', err)
  }

  e.next()
}, 'contas_receber')
