migrate(
  (app) => {
    // 1. contas_pagar
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    if (!cpCol.fields.getByName('valor_pago')) {
      cpCol.fields.add(
        new NumberField({
          name: 'valor_pago',
          required: false,
        }),
      )
    }
    if (!cpCol.fields.getByName('numero_documento')) {
      cpCol.fields.add(
        new TextField({
          name: 'numero_documento',
          required: false,
        }),
      )
    }
    app.save(cpCol)

    // 2. contas_receber
    const crCol = app.findCollectionByNameOrId('contas_receber')
    if (!crCol.fields.getByName('valor_recebido')) {
      crCol.fields.add(
        new NumberField({
          name: 'valor_recebido',
          required: false,
        }),
      )
    }
    if (!crCol.fields.getByName('numero_documento')) {
      crCol.fields.add(
        new TextField({
          name: 'numero_documento',
          required: false,
        }),
      )
    }
    app.save(crCol)

    // 3. clientes
    const clientesCol = app.findCollectionByNameOrId('clientes')
    if (!clientesCol.fields.getByName('nome_socio')) {
      clientesCol.fields.add(
        new TextField({
          name: 'nome_socio',
          required: false,
        }),
      )
    }
    app.save(clientesCol)
  },
  (app) => {
    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('valor_pago')) {
        cpCol.fields.removeByName('valor_pago')
      }
      if (cpCol.fields.getByName('numero_documento')) {
        cpCol.fields.removeByName('numero_documento')
      }
      app.save(cpCol)
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('valor_recebido')) {
        crCol.fields.removeByName('valor_recebido')
      }
      if (crCol.fields.getByName('numero_documento')) {
        crCol.fields.removeByName('numero_documento')
      }
      app.save(crCol)
    } catch (_) {}

    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      if (clientesCol.fields.getByName('nome_socio')) {
        clientesCol.fields.removeByName('nome_socio')
      }
      app.save(clientesCol)
    } catch (_) {}
  },
)
