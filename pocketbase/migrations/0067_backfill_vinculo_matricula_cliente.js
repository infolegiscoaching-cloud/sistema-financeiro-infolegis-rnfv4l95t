migrate(
  (app) => {
    // 0067: Vincular lançamentos de contas_receber gerados por matrículas aos respectivos clientes (PF)
    // e garantir criação do cadastro de cliente quando o aluno não possuir ainda cadastro em clientes.
    // Também sincroniza / atualiza os devedores correspondentes para que fiquem devidamente vinculados.

    const clientesCol = app.findCollectionByNameOrId('clientes')
    const contasReceberCol = app.findCollectionByNameOrId('contas_receber')

    // 1. Carrega todos os alunos
    const alunos = app.findRecordsByFilter('alunos', '', '', 5000, 0)
    // 2. Carrega todos os clientes
    const clientes = app.findRecordsByFilter('clientes', '', '', 5000, 0)

    // Mapa de clientes existentes por CPF e por Nome
    const clientePorCpf = {}
    const clientePorNome = {}

    for (let i = 0; i < clientes.length; i++) {
      const c = clientes[i]
      const cpfLimpo = (c.getString('cpf') || c.getString('cpf_cnpj') || '').replace(/\D/g, '')
      if (cpfLimpo.length === 11) {
        clientePorCpf[cpfLimpo] = c
      }
      const nomeLow = (c.getString('nome') || '').trim().toLowerCase()
      if (nomeLow) {
        clientePorNome[nomeLow] = c
      }
    }

    // Mapa alunoId -> clienteId
    const alunoToClienteId = {}

    for (let i = 0; i < alunos.length; i++) {
      const al = alunos[i]
      const cpfAl = (al.getString('cpf') || '').replace(/\D/g, '')
      const nomeAl = (al.getString('nome') || '').trim()
      const nomeAlLow = nomeAl.toLowerCase()

      let clienteRec = null
      if (cpfAl.length === 11 && clientePorCpf[cpfAl]) {
        clienteRec = clientePorCpf[cpfAl]
      } else if (nomeAlLow && clientePorNome[nomeAlLow]) {
        clienteRec = clientePorNome[nomeAlLow]
      }

      // Se ainda não existir cliente para esse aluno, cria agora
      if (!clienteRec && nomeAl) {
        const novo = new Record(clientesCol)
        novo.set('nome', nomeAl)
        novo.set('tipo', 'pf')
        novo.set('cpf', al.getString('cpf') || '')
        novo.set('cpf_cnpj', al.getString('cpf') || '')
        novo.set('telefone', al.getString('telefone') || '')
        novo.set('whatsapp', al.getString('telefone') || '')
        novo.set('email', al.getString('email') || '')
        novo.set('endereco', al.getString('endereco') || '')
        novo.set('observacao', 'Cadastrado automaticamente via Matrícula de Aluno.')
        app.save(novo)

        clienteRec = novo
        if (cpfAl.length === 11) clientePorCpf[cpfAl] = novo
        if (nomeAlLow) clientePorNome[nomeAlLow] = novo
      }

      if (clienteRec) {
        alunoToClienteId[al.id] = clienteRec.id
      }
    }

    // 3. Atualiza os lançamentos de contas_receber que estão com cliente vazio ("Não atribuído")
    // e que claramente pertencem a um aluno (descrição contém nome do aluno ou turma/curso)
    const contasSemCliente = app.findRecordsByFilter(
      'contas_receber',
      "cliente = '' || cliente = null",
      '',
      5000,
      0,
    )

    let vinculadasCount = 0

    for (let i = 0; i < contasSemCliente.length; i++) {
      const cr = contasSemCliente[i]
      const desc = cr.getString('descricao') || ''
      const descLow = desc.toLowerCase()

      let clienteIdDestino = null

      // Percorre todos os alunos para verificar se a descrição referencia o nome do aluno
      for (let j = 0; j < alunos.length; j++) {
        const al = alunos[j]
        const nomeAl = (al.getString('nome') || '').trim()
        if (nomeAl && descLow.indexOf(nomeAl.toLowerCase()) !== -1) {
          clienteIdDestino = alunoToClienteId[al.id]
          break
        }
      }

      // Se não encontrou por aluno, verifica se é um cliente existente cujo nome está na descrição
      if (!clienteIdDestino) {
        const nomesClientes = Object.keys(clientePorNome)
        for (let k = 0; k < nomesClientes.length; k++) {
          const nLow = nomesClientes[k]
          if (nLow.length >= 4 && descLow.indexOf(nLow) !== -1) {
            clienteIdDestino = clientePorNome[nLow].id
            break
          }
        }
      }

      if (clienteIdDestino) {
        cr.set('cliente', clienteIdDestino)
        app.save(cr)
        vinculadasCount++
      }
    }

    console.log('Migração 0067: Lançamentos vinculados com sucesso a clientes:', vinculadasCount)

    // 4. Sincronizar devedores vinculando origem_referencia_id ao cliente correspondente
    const devedores = app.findRecordsByFilter('devedores', '', '', 5000, 0)
    for (let i = 0; i < devedores.length; i++) {
      const dev = devedores[i]
      const nomeDevLow = (dev.getString('nome') || '').trim().toLowerCase()
      const docClean = (dev.getString('cpf_cnpj') || '').replace(/\D/g, '')

      let cliAchado = null
      if (docClean.length === 11 && clientePorCpf[docClean]) {
        cliAchado = clientePorCpf[docClean]
      } else if (nomeDevLow && clientePorNome[nomeDevLow]) {
        cliAchado = clientePorNome[nomeDevLow]
      }

      if (cliAchado) {
        let mudou = false
        if (
          !dev.getString('origem_referencia_id') ||
          dev.getString('origem_referencia_id') !== cliAchado.id
        ) {
          dev.set('origem_referencia_id', cliAchado.id)
          dev.set('origem_tipo', 'cliente')
          mudou = true
        }
        if (!dev.getString('cpf_cnpj') && cliAchado.getString('cpf_cnpj')) {
          dev.set('cpf_cnpj', cliAchado.getString('cpf_cnpj'))
          mudou = true
        }
        if (!dev.getString('telefone') && cliAchado.getString('telefone')) {
          dev.set('telefone', cliAchado.getString('telefone'))
          mudou = true
        }
        if (!dev.getString('email') && cliAchado.getString('email')) {
          dev.set('email', cliAchado.getString('email'))
          mudou = true
        }
        if (mudou) {
          app.save(dev)
        }
      }
    }
  },
  (app) => {
    // Reversão não necessária para backfill de consistência de chaves estrangeiras
  },
)
