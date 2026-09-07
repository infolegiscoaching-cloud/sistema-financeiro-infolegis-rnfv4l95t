migrate(
  (app) => {
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const contasCol = app.findCollectionByNameOrId('contas')
    const contasId = contasCol.id

    // 1. Adicionar campo 'conta' (relação com a coleção contas) em contas_pagar, se ainda não existir
    if (!cpCol.fields.getByName('conta')) {
      cpCol.fields.add(
        new RelationField({
          name: 'conta',
          collectionId: contasId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    // 2. Adicionar campo 'conciliado' (booleano - NÃO required, padrão falso) em contas_pagar
    if (!cpCol.fields.getByName('conciliado')) {
      cpCol.fields.add(
        new BoolField({
          name: 'conciliado',
          required: false,
        }),
      )
    }

    // 3. Adicionar campo 'data_conciliacao' (data opcional para auditoria) em contas_pagar
    if (!cpCol.fields.getByName('data_conciliacao')) {
      cpCol.fields.add(
        new DateField({
          name: 'data_conciliacao',
          required: false,
        }),
      )
    }

    app.save(cpCol)

    // 4. Adicionar campo 'conciliado' (booleano - NÃO required, padrão falso) em contas_receber
    if (!crCol.fields.getByName('conciliado')) {
      crCol.fields.add(
        new BoolField({
          name: 'conciliado',
          required: false,
        }),
      )
    }

    // 5. Adicionar campo 'data_conciliacao' em contas_receber
    if (!crCol.fields.getByName('data_conciliacao')) {
      crCol.fields.add(
        new DateField({
          name: 'data_conciliacao',
          required: false,
        }),
      )
    }

    app.save(crCol)

    // Adicionar índices se não existirem
    try {
      cpCol.addIndex('idx_contas_pagar_conta', false, 'conta', '')
      cpCol.addIndex('idx_contas_pagar_conciliado', false, 'conciliado', '')
      app.save(cpCol)
    } catch (_) {}

    try {
      crCol.addIndex('idx_contas_receber_conciliado', false, 'conciliado', '')
      app.save(crCol)
    } catch (_) {}

    // Associar contas_pagar existentes a contas bancárias para possibilitar conciliação imediata
    try {
      const contasRecords = app.findRecordsByFilter('contas', '', 'nome', 10, 0)
      if (contasRecords.length > 0) {
        const bbConta =
          contasRecords.find((c) => c.getString('nome').indexOf('Banco do Brasil') !== -1) ||
          contasRecords[0]
        const nubankConta =
          contasRecords.find((c) => c.getString('nome').indexOf('Nubank') !== -1) ||
          contasRecords[0]
        const itauConta =
          contasRecords.find((c) => c.getString('nome').indexOf('Itaú') !== -1) || contasRecords[0]

        const pagamentos = app.findRecordsByFilter('contas_pagar', '', 'created', 50, 0)
        for (let i = 0; i < pagamentos.length; i++) {
          const p = pagamentos[i]
          let changed = false
          if (!p.getString('conta')) {
            // Distribuir entre as contas
            if (
              p.getString('descricao').toLowerCase().indexOf('aluguel') !== -1 ||
              p.getString('descricao').toLowerCase().indexOf('folha') !== -1
            ) {
              p.set('conta', bbConta.id)
            } else if (
              p.getString('descricao').toLowerCase().indexOf('marketing') !== -1 ||
              p.getString('descricao').toLowerCase().indexOf('anúncios') !== -1
            ) {
              p.set('conta', nubankConta.id)
            } else {
              p.set('conta', itauConta.id)
            }
            changed = true
          }

          // Se já estava pago e for os 2 primeiros do mês, marcar como conciliado para demonstração
          if (p.getString('status') === 'pago' && i < 2 && !p.getBool('conciliado')) {
            p.set('conciliado', true)
            p.set('data_conciliacao', p.getString('data_pagamento') || '2026-09-08 12:00:00.000Z')
            changed = true
          }

          if (changed) {
            app.save(p)
          }
        }

        // Também conciliar os 2 primeiros recebimentos que já foram recebidos
        const recebimentos = app.findRecordsByFilter(
          'contas_receber',
          "status = 'recebido'",
          'created',
          10,
          0,
        )
        for (let j = 0; j < Math.min(2, recebimentos.length); j++) {
          const r = recebimentos[j]
          if (!r.getBool('conciliado')) {
            r.set('conciliado', true)
            r.set('data_conciliacao', r.getString('data_recebimento') || '2026-09-08 12:00:00.000Z')
            app.save(r)
          }
        }
      }
    } catch (err) {
      console.log('Aviso ao inicializar vínculo de contas e conciliações: ' + err)
    }
  },
  (app) => {
    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('conta')) cpCol.fields.removeByName('conta')
      if (cpCol.fields.getByName('conciliado')) cpCol.fields.removeByName('conciliado')
      if (cpCol.fields.getByName('data_conciliacao')) cpCol.fields.removeByName('data_conciliacao')
      app.save(cpCol)
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('conciliado')) crCol.fields.removeByName('conciliado')
      if (crCol.fields.getByName('data_conciliacao')) crCol.fields.removeByName('data_conciliacao')
      app.save(crCol)
    } catch (_) {}
  },
)
