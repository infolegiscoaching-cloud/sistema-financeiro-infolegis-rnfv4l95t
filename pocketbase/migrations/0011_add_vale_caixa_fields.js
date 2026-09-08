migrate(
  (app) => {
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const valesCol = app.findCollectionByNameOrId('vales_adiantamentos')
    const contasCol = app.findCollectionByNameOrId('contas')
    const contasId = contasCol.id

    // 1. Em contas_pagar, adicionar campo 'origem_vale' (text) para guardar o id do vale de origem
    if (!cpCol.fields.getByName('origem_vale')) {
      cpCol.fields.add(
        new TextField({
          name: 'origem_vale',
          required: false,
        }),
      )
    }

    // Adicionar campo 'tipo_lancamento' em contas_pagar (ex: 'normal', 'vale_adiantamento')
    if (!cpCol.fields.getByName('tipo_lancamento')) {
      cpCol.fields.add(
        new TextField({
          name: 'tipo_lancamento',
          required: false,
        }),
      )
    }

    app.save(cpCol)

    // 2. Em contas_receber, adicionar campo 'origem_vale' (text) para guardar o id do vale de origem
    if (!crCol.fields.getByName('origem_vale')) {
      crCol.fields.add(
        new TextField({
          name: 'origem_vale',
          required: false,
        }),
      )
    }

    // Adicionar campo 'tipo_lancamento' em contas_receber (ex: 'normal', 'estorno_vale')
    if (!crCol.fields.getByName('tipo_lancamento')) {
      crCol.fields.add(
        new TextField({
          name: 'tipo_lancamento',
          required: false,
        }),
      )
    }

    app.save(crCol)

    // 3. Em vales_adiantamentos, adicionar relação com a conta bancária/caixa utilizada
    if (!valesCol.fields.getByName('conta')) {
      valesCol.fields.add(
        new RelationField({
          name: 'conta',
          collectionId: contasId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    app.save(valesCol)

    // Adicionar índices se não existirem
    try {
      cpCol.addIndex('idx_contas_pagar_origem_vale', false, 'origem_vale', '')
      app.save(cpCol)
    } catch (_) {}

    try {
      crCol.addIndex('idx_contas_receber_origem_vale', false, 'origem_vale', '')
      app.save(crCol)
    } catch (_) {}

    try {
      valesCol.addIndex('idx_vales_conta', false, 'conta', '')
      app.save(valesCol)
    } catch (_) {}

    // 4. Migrar vales existentes para garantir que o caixa da empresa ou contas reflitam a realidade
    // Se o vale já existe na base de dados, criar os lançamentos correspondentes se ainda não existirem
    try {
      let caixaPadrao = null
      try {
        caixaPadrao = app.findFirstRecordByData('contas', 'tipo', 'caixa')
      } catch (_) {
        const todasContas = app.findRecordsByFilter('contas', '', 'nome', 1, 0)
        if (todasContas.length > 0) caixaPadrao = todasContas[0]
      }

      if (caixaPadrao) {
        const valesExistentes = app.findRecordsByFilter(
          'vales_adiantamentos',
          '',
          'created',
          100,
          0,
        )
        for (let i = 0; i < valesExistentes.length; i++) {
          const vale = valesExistentes[i]
          if (!vale.getString('conta')) {
            vale.set('conta', caixaPadrao.id)
            app.save(vale)
          }

          const colabId = vale.getString('colaborador')
          let colabNome = 'Colaborador'
          try {
            const colabRec = app.findFirstRecordByData('colaboradores', 'id', colabId)
            if (colabRec) colabNome = colabRec.getString('nome')
          } catch (_) {}

          const tipoVale = vale.getString('tipo') || 'Vale'
          const valorVale = vale.getInt('valor')
          const dataVale = vale.getString('data') || '2026-09-01 12:00:00.000Z'
          const statusVale = vale.getString('status') || 'Pendente'

          // Verificar se já tem saída criada para este vale
          const saidasExistentes = app.findRecordsByFilter(
            'contas_pagar',
            "origem_vale = '" + vale.id + "'",
            '',
            1,
            0,
          )

          if (saidasExistentes.length === 0) {
            const recSaida = new Record(cpCol)
            recSaida.set('descricao', tipoVale + ' — ' + colabNome)
            recSaida.set('setor', 'contabil')
            recSaida.set('valor', valorVale)
            recSaida.set('data_vencimento', dataVale)
            recSaida.set('status', 'pago')
            recSaida.set('tipo_saida', tipoVale.toLowerCase() === 'vale' ? 'vale' : 'adiantamento')
            recSaida.set('data_pagamento', dataVale)
            recSaida.set('conta', caixaPadrao.id)
            recSaida.set('conciliado', true)
            recSaida.set('data_conciliacao', dataVale)
            recSaida.set('origem_vale', vale.id)
            recSaida.set('tipo_lancamento', 'vale_adiantamento')
            app.save(recSaida)
          }

          // Se status for Descontado, verificar se já tem entrada de estorno criada
          if (statusVale === 'Descontado') {
            const entradasExistentes = app.findRecordsByFilter(
              'contas_receber',
              "origem_vale = '" + vale.id + "'",
              '',
              1,
              0,
            )

            if (entradasExistentes.length === 0) {
              const recEntrada = new Record(crCol)
              recEntrada.set('descricao', 'Estorno de ' + tipoVale + ' — ' + colabNome)
              recEntrada.set('setor', 'contabil')
              recEntrada.set('origem', 'Estorno de ' + tipoVale)
              recEntrada.set('valor', valorVale)
              recEntrada.set('data_vencimento', dataVale)
              recEntrada.set('status', 'recebido')
              recEntrada.set('data_recebimento', dataVale)
              recEntrada.set('tipo_pagamento', 'dinheiro')
              recEntrada.set('conta', caixaPadrao.id)
              recEntrada.set('conciliado', true)
              recEntrada.set('data_conciliacao', dataVale)
              recEntrada.set('origem_vale', vale.id)
              recEntrada.set('tipo_lancamento', 'estorno_vale')
              app.save(recEntrada)
            }
          }
        }
      }
    } catch (migErr) {
      console.log('Aviso ao sincronizar vales existentes com caixa: ' + migErr)
    }
  },
  (app) => {
    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('origem_vale')) cpCol.fields.removeByName('origem_vale')
      if (cpCol.fields.getByName('tipo_lancamento')) cpCol.fields.removeByName('tipo_lancamento')
      app.save(cpCol)
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('origem_vale')) crCol.fields.removeByName('origem_vale')
      if (crCol.fields.getByName('tipo_lancamento')) crCol.fields.removeByName('tipo_lancamento')
      app.save(crCol)
    } catch (_) {}

    try {
      const valesCol = app.findCollectionByNameOrId('vales_adiantamentos')
      if (valesCol.fields.getByName('conta')) valesCol.fields.removeByName('conta')
      app.save(valesCol)
    } catch (_) {}
  },
)
