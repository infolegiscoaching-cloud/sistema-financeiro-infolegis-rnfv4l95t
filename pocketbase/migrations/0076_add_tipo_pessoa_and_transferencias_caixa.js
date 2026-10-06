migrate(
  (app) => {
    // 1. Adicionar campo tipo_pessoa (pj | pf) em contas_pagar se não existir
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    if (!cpCol.fields.getByName('tipo_pessoa')) {
      cpCol.fields.add(
        new SelectField({
          name: 'tipo_pessoa',
          values: ['pj', 'pf'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(cpCol)
    }

    // 2. Adicionar campo tipo_pessoa (pj | pf) em contas_receber se não existir
    const crCol = app.findCollectionByNameOrId('contas_receber')
    if (!crCol.fields.getByName('tipo_pessoa')) {
      crCol.fields.add(
        new SelectField({
          name: 'tipo_pessoa',
          values: ['pj', 'pf'],
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(crCol)
    }

    // 3. Adicionar índices em tipo_pessoa para consultas rápidas
    try {
      cpCol.addIndex('idx_contas_pagar_tipo_pessoa', false, 'tipo_pessoa', '')
      app.save(cpCol)
    } catch (_) {}

    try {
      crCol.addIndex('idx_contas_receber_tipo_pessoa', false, 'tipo_pessoa', '')
      app.save(crCol)
    } catch (_) {}

    // 4. Backfill dos registros antigos em contas_pagar e contas_receber: preencher com 'pj'
    try {
      app
        .db()
        .newQuery(
          "UPDATE contas_pagar SET tipo_pessoa = 'pj' WHERE tipo_pessoa IS NULL OR tipo_pessoa = ''",
        )
        .execute()
    } catch (err) {
      console.log('Aviso ao atualizar tipo_pessoa em contas_pagar: ' + err)
    }

    try {
      app
        .db()
        .newQuery(
          "UPDATE contas_receber SET tipo_pessoa = 'pj' WHERE tipo_pessoa IS NULL OR tipo_pessoa = ''",
        )
        .execute()
    } catch (err) {
      console.log('Aviso ao atualizar tipo_pessoa em contas_receber: ' + err)
    }

    // 5. Criar coleção transferencias_caixa para movimentações internas entre Caixa PJ e Caixa PF
    let transferenciasExiste = null
    try {
      transferenciasExiste = app.findCollectionByNameOrId('transferencias_caixa')
    } catch (_) {}

    if (!transferenciasExiste) {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      const col = new Collection({
        name: 'transferencias_caixa',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'origem',
            type: 'select',
            required: true,
            values: ['pj', 'pf'],
            maxSelect: 1,
          },
          {
            name: 'destino',
            type: 'select',
            required: true,
            values: ['pj', 'pf'],
            maxSelect: 1,
          },
          { name: 'valor', type: 'number', required: true, min: 0.01 },
          { name: 'data', type: 'date', required: true },
          { name: 'observacao', type: 'text', required: false, max: 500 },
          {
            name: 'responsavel',
            type: 'relation',
            collectionId: usersCol.id,
            maxSelect: 1,
            required: false,
          },
          { name: 'responsavel_nome', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_transf_caixa_data ON transferencias_caixa (data)',
          'CREATE INDEX idx_transf_caixa_origem ON transferencias_caixa (origem)',
          'CREATE INDEX idx_transf_caixa_destino ON transferencias_caixa (destino)',
        ],
      })
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('transferencias_caixa')
      app.delete(col)
    } catch (_) {}

    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('tipo_pessoa')) {
        cpCol.fields.removeByName('tipo_pessoa')
        app.save(cpCol)
      }
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('tipo_pessoa')) {
        crCol.fields.removeByName('tipo_pessoa')
        app.save(crCol)
      }
    } catch (_) {}
  },
)
