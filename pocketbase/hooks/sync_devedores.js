// Hook e Endpoint de Sincronização em Lote de Devedores
// Executa no servidor em uma única transação/operação em lote, evitando estouro de rate-limit no frontend.

// 1. Endpoint HTTP para sincronização sob demanda em lote (chamado via POST /backend/v1/devedores/sync-batch)
routerAdd(
  'POST',
  '/backend/v1/devedores/sync-batch',
  (e) => {
    try {
      const hojeIso = new Date().toISOString().slice(0, 10)

      // Busca todas as contas a receber pendentes com valor > 0
      const contasPendentes = $app.findRecordsByFilter(
        'contas_receber',
        'status = "pendente" && valor > 0',
        'data_vencimento',
        5000,
        0,
      )

      // Busca clientes e alunos para reconciliação precisa em memória
      const todosClientes = $app.findRecordsByFilter('clientes', '', '', 5000, 0)
      const todosAlunos = $app.findRecordsByFilter('alunos', '', '', 5000, 0)
      const todosDevedores = $app.findRecordsByFilter('devedores', '', '', 5000, 0)

      // Mapeamentos de clientes por id, cpf_cnpj e nome minúsculo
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
        const nomeLow = (c.getString('nome') || '').trim().toLowerCase()
        if (nomeLow) {
          clientePorNome[nomeLow] = c
        }
      }

      // Mapeamento de alunos por nome minúsculo e CPF
      const alunoPorNome = {}
      const alunoPorDoc = {}
      for (let i = 0; i < todosAlunos.length; i++) {
        const a = todosAlunos[i]
        const nomeLow = (a.getString('nome') || '').trim().toLowerCase()
        if (nomeLow) {
          alunoPorNome[nomeLow] = a
        }
        const docClean = (a.getString('cpf') || '').replace(/\D/g, '')
        if (docClean.length >= 11) {
          alunoPorDoc[docClean] = a
        }
      }

      // Função interna para extrair nome limpo da pessoa da descrição se não houver cliente
      const extrairNomeDaDescricao = (desc) => {
        if (!desc) return ''
        let texto = desc
        if (texto.indexOf(' — ') !== -1) {
          texto = texto.split(' — ')[1]
        } else if (texto.indexOf(' - ') !== -1) {
          texto = texto.split(' - ')[1]
        }
        if (texto.indexOf(' | ') !== -1) {
          texto = texto.split(' | ')[0]
        }
        if (texto.indexOf('(') !== -1) {
          texto = texto.split('(')[0]
        }
        return texto.trim()
      }

      // Mapeamento de devedores existentes
      // Chave única: doc_<cpf_cnpj_limpo> OU cli_<origem_referencia_id> OU nome_<nome_minusculo>
      const devedorMap = {}

      const gerarChave = (nome, doc, origemId) => {
        const docClean = (doc || '').replace(/\D/g, '')
        if (docClean.length >= 11) return 'doc_' + docClean
        if (origemId) return 'cli_' + origemId
        const n = (nome || '').trim().toLowerCase()
        return n ? 'nome_' + n : ''
      }

      for (let i = 0; i < todosDevedores.length; i++) {
        const d = todosDevedores[i]
        const k = gerarChave(
          d.getString('nome'),
          d.getString('cpf_cnpj'),
          d.getString('origem_referencia_id'),
        )
        if (k && !devedorMap[k]) {
          devedorMap[k] = {
            record: d,
            isNew: false,
            nome: d.getString('nome'),
            tipo: d.getString('tipo') || 'Cliente PF',
            cpf_cnpj: d.getString('cpf_cnpj'),
            telefone: d.getString('telefone'),
            whatsapp: d.getString('whatsapp'),
            email: d.getString('email'),
            setor: d.getString('setor') || 'Contábil',
            centro_custo: d.getString('centro_custo'),
            descricao_divida: d.getString('descricao_divida'),
            valor_total: d.getFloat('valor_total') || 0,
            valor_em_aberto: 0, // será recalculado com as pendências reais
            parcelas_em_aberto: 0,
            data_vencimento: d.getString('data_vencimento'),
            status: d.getString('status') || 'Em aberto',
            origem_referencia_id: d.getString('origem_referencia_id'),
            origem_tipo: d.getString('origem_tipo') || 'cliente',
            observacao: d.getString('observacao'),
          }
        }
      }

      // Consolida todas as contas a receber pendentes
      for (let i = 0; i < contasPendentes.length; i++) {
        const cr = contasPendentes[i]
        const valor = cr.getFloat('valor')
        if (valor <= 0) continue

        const clienteId = cr.getString('cliente')
        let clienteObj = clienteId ? clientePorId[clienteId] : null
        let nomePessoa = ''
        let cpfPessoa = ''
        let telPessoa = ''
        let emailPessoa = ''
        let ehAluno = false

        if (clienteObj) {
          nomePessoa = clienteObj.getString('nome')
          cpfPessoa = clienteObj.getString('cpf_cnpj')
          telPessoa = clienteObj.getString('whatsapp') || clienteObj.getString('telefone')
          emailPessoa = clienteObj.getString('email')
        }

        const descCr = cr.getString('descricao') || ''
        if (!nomePessoa) {
          const nomeExtraido = extrairNomeDaDescricao(descCr)
          const nomeExtraidoLow = nomeExtraido.toLowerCase()
          if (nomeExtraidoLow && alunoPorNome[nomeExtraidoLow]) {
            const al = alunoPorNome[nomeExtraidoLow]
            nomePessoa = al.getString('nome')
            cpfPessoa = al.getString('cpf')
            telPessoa = al.getString('telefone')
            emailPessoa = al.getString('email')
            ehAluno = true
          } else if (nomeExtraidoLow && clientePorNome[nomeExtraidoLow]) {
            const cl = clientePorNome[nomeExtraidoLow]
            nomePessoa = cl.getString('nome')
            cpfPessoa = cl.getString('cpf_cnpj')
            telPessoa = cl.getString('whatsapp') || cl.getString('telefone')
            emailPessoa = cl.getString('email')
          } else {
            nomePessoa = nomeExtraido || descCr
          }
        }

        if (!cpfPessoa) {
          const nomeLow = nomePessoa.trim().toLowerCase()
          if (alunoPorNome[nomeLow]) {
            const al = alunoPorNome[nomeLow]
            cpfPessoa = al.getString('cpf')
            if (!telPessoa) telPessoa = al.getString('telefone')
            if (!emailPessoa) emailPessoa = al.getString('email')
            ehAluno = true
          } else if (clientePorNome[nomeLow]) {
            const cl = clientePorNome[nomeLow]
            cpfPessoa = cl.getString('cpf_cnpj')
            if (!telPessoa) telPessoa = cl.getString('whatsapp') || cl.getString('telefone')
            if (!emailPessoa) emailPessoa = cl.getString('email')
          }
        }

        const setorCr = cr.getString('setor')
        let setorTraduzido = 'Contábil'
        if (setorCr === 'cursos_treinamentos') setorTraduzido = 'Cursos e Treinamentos'
        else if (setorCr === 'marketing') setorTraduzido = 'Marketing'
        else if (setorCr === 'certificado_digital') setorTraduzido = 'Certificado Digital'

        let tipoDev = 'Cliente PJ'
        if (clienteObj && clienteObj.getString('tipo') === 'pf') tipoDev = 'Cliente PF'
        else if (ehAluno || cr.getString('curso') || setorCr === 'cursos_treinamentos')
          tipoDev = 'Aluno'
        else if (cpfPessoa && cpfPessoa.replace(/\D/g, '').length === 11) tipoDev = 'Cliente PF'

        const vencCr = cr.getString('data_vencimento')
        const vencCrIso = vencCr ? vencCr.slice(0, 10) : hojeIso

        const chave = gerarChave(nomePessoa, cpfPessoa, clienteId)
        if (!chave) continue

        if (!devedorMap[chave]) {
          devedorMap[chave] = {
            record: null,
            isNew: true,
            nome: nomePessoa,
            tipo: tipoDev,
            cpf_cnpj: cpfPessoa,
            telefone: telPessoa,
            whatsapp: telPessoa,
            email: emailPessoa,
            setor: setorTraduzido,
            centro_custo: cr.getString('curso') || 'Contas a Receber',
            descricao_divida: descCr,
            valor_total: valor,
            valor_em_aberto: valor,
            parcelas_em_aberto: 1,
            data_vencimento: vencCr,
            status: vencCrIso < hojeIso ? 'Em atraso' : 'Em aberto',
            origem_referencia_id: clienteId,
            origem_tipo: 'cliente',
            observacao: 'Sincronizado automaticamente pelo servidor.',
          }
        } else {
          const item = devedorMap[chave]
          item.valor_em_aberto += valor
          item.valor_total = Math.max(item.valor_total, item.valor_em_aberto)
          item.parcelas_em_aberto += 1
          if (vencCr && (!item.data_vencimento || vencCr < item.data_vencimento)) {
            item.data_vencimento = vencCr
          }
          if (item.data_vencimento && item.data_vencimento.slice(0, 10) < hojeIso) {
            if (item.status !== 'Negociando' && item.valor_em_aberto > 0) {
              item.status = 'Em atraso'
            }
          }
          if (cpfPessoa && !item.cpf_cnpj) item.cpf_cnpj = cpfPessoa
          if (telPessoa && !item.telefone) {
            item.telefone = telPessoa
            item.whatsapp = telPessoa
          }
          if (emailPessoa && !item.email) item.email = emailPessoa
          if (clienteId && !item.origem_referencia_id) item.origem_referencia_id = clienteId
        }
      }

      // Persiste atualizações e criações no banco
      const devedoresCol = $app.findCollectionByNameOrId('devedores')
      let criados = 0
      let atualizados = 0

      const chaves = Object.keys(devedorMap)
      for (let i = 0; i < chaves.length; i++) {
        const item = devedorMap[chaves[i]]
        if (item.valor_em_aberto <= 0 && !item.isNew) {
          // Se não possui mais valor em aberto mas estava cadastrado, marca como Pago/Quitado se estava aberto
          if (item.record && item.record.getString('status') !== 'Pago/Quitado') {
            item.record.set('valor_em_aberto', 0)
            item.record.set('parcelas_em_aberto', 0)
            item.record.set('status', 'Pago/Quitado')
            $app.save(item.record)
            atualizados++
          }
          continue
        }

        if (item.isNew && item.valor_em_aberto > 0) {
          const rec = new Record(devedoresCol)
          rec.set('nome', item.nome)
          rec.set('tipo', item.tipo)
          if (item.cpf_cnpj) rec.set('cpf_cnpj', item.cpf_cnpj)
          if (item.telefone) rec.set('telefone', item.telefone)
          if (item.whatsapp) rec.set('whatsapp', item.whatsapp)
          if (item.email) rec.set('email', item.email)
          rec.set('setor', item.setor)
          rec.set('centro_custo', item.centro_custo || 'Contas a Receber')
          rec.set('descricao_divida', item.descricao_divida)
          rec.set('valor_total', item.valor_total)
          rec.set('valor_em_aberto', item.valor_em_aberto)
          rec.set('parcelas_em_aberto', Math.max(1, item.parcelas_em_aberto))
          if (item.data_vencimento) rec.set('data_vencimento', item.data_vencimento)
          rec.set('status', item.status)
          if (item.origem_referencia_id) {
            rec.set('origem_referencia_id', item.origem_referencia_id)
            rec.set('origem_tipo', 'cliente')
          }
          rec.set('observacao', item.observacao)
          $app.save(rec)
          criados++
        } else if (!item.isNew && item.record) {
          const rec = item.record
          rec.set('valor_total', Math.max(rec.getFloat('valor_total'), item.valor_total))
          rec.set('valor_em_aberto', item.valor_em_aberto)
          rec.set('parcelas_em_aberto', item.parcelas_em_aberto)
          if (item.data_vencimento) rec.set('data_vencimento', item.data_vencimento)
          rec.set('status', item.status)
          if (item.cpf_cnpj && !rec.getString('cpf_cnpj')) rec.set('cpf_cnpj', item.cpf_cnpj)
          if (item.telefone && !rec.getString('telefone')) rec.set('telefone', item.telefone)
          if (item.whatsapp && !rec.getString('whatsapp')) rec.set('whatsapp', item.whatsapp)
          if (item.email && !rec.getString('email')) rec.set('email', item.email)
          $app.save(rec)
          atualizados++
        }
      }

      return e.json(200, {
        success: true,
        criados: criados,
        atualizados: atualizados,
        totalProcessado: chaves.length,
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

    const descCr = e.record.getString('descricao') || ''
    if (!nomeCliente) {
      let extraido = descCr
      if (extraido.indexOf(' — ') !== -1) extraido = extraido.split(' — ')[1]
      else if (extraido.indexOf(' - ') !== -1) extraido = extraido.split(' - ')[1]
      if (extraido.indexOf(' | ') !== -1) extraido = extraido.split(' | ')[0]
      nomeCliente = extraido.trim() || 'Cliente a Receber'
    }

    // Busca se já existe devedor cadastrado com este clienteId ou CPF/CNPJ ou nome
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

    const docClean = (cpfCnpj || '').replace(/\D/g, '')
    if (!devedorEncontrado && docClean.length >= 11) {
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

    if (!devedorEncontrado && nomeCliente) {
      const records = $app.findRecordsByFilter(
        'devedores',
        "nome = '" + nomeCliente.replace(/'/g, "''") + "'",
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
    const hojeIso = new Date().toISOString().slice(0, 10)
    const vencIso = venc ? venc.slice(0, 10) : hojeIso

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
      if (
        venc &&
        (!devedorEncontrado.getString('data_vencimento') ||
          venc < devedorEncontrado.getString('data_vencimento'))
      ) {
        devedorEncontrado.set('data_vencimento', venc)
      }
      if (vencIso < hojeIso && devedorEncontrado.getString('status') !== 'Negociando') {
        devedorEncontrado.set('status', 'Em atraso')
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
      novoDev.set('descricao_divida', descCr)
      novoDev.set('valor_total', valor)
      novoDev.set('valor_em_aberto', valor)
      novoDev.set('parcelas_em_aberto', 1)
      if (venc) novoDev.set('data_vencimento', venc)
      novoDev.set('status', vencIso < hojeIso ? 'Em atraso' : 'Em aberto')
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
    const descCr = e.record.getString('descricao') || ''

    // Se o status virou recebido ou renegociada, abater do devedor correspondente
    const originalRecord = e.record.original ? e.record.original() : null
    const oldStatus = originalRecord ? originalRecord.getString('status') : ''

    if (oldStatus === 'pendente' && (status === 'recebido' || status === 'renegociada')) {
      let dev = null
      if (clienteId) {
        const records = $app.findRecordsByFilter(
          'devedores',
          "origem_referencia_id = '" + clienteId + "'",
          '-created',
          1,
          0,
        )
        if (records && records.length > 0) dev = records[0]
      }

      if (!dev && descCr) {
        let extraido = descCr
        if (extraido.indexOf(' — ') !== -1) extraido = extraido.split(' — ')[1]
        else if (extraido.indexOf(' - ') !== -1) extraido = extraido.split(' - ')[1]
        if (extraido.indexOf(' | ') !== -1) extraido = extraido.split(' | ')[0]
        const nomeCliente = extraido.trim()
        if (nomeCliente) {
          const records = $app.findRecordsByFilter(
            'devedores',
            "nome = '" + nomeCliente.replace(/'/g, "''") + "'",
            '-created',
            1,
            0,
          )
          if (records && records.length > 0) dev = records[0]
        }
      }

      if (dev) {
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
  } catch (err) {
    console.log('Erro no hook update contas_receber:', err)
  }

  e.next()
}, 'contas_receber')
