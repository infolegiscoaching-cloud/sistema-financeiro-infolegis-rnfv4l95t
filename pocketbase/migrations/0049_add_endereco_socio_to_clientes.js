migrate(
  (app) => {
    const clientesCol = app.findCollectionByNameOrId('clientes')

    if (!clientesCol.fields.getByName('endereco_socio')) {
      clientesCol.fields.add(
        new TextField({
          name: 'endereco_socio',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('cidade_socio')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cidade_socio',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('estado_socio')) {
      clientesCol.fields.add(
        new TextField({
          name: 'estado_socio',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('cep_socio')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cep_socio',
          required: false,
        }),
      )
    }

    app.save(clientesCol)
  },
  (app) => {
    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      if (clientesCol.fields.getByName('endereco_socio')) {
        clientesCol.fields.removeByName('endereco_socio')
      }
      if (clientesCol.fields.getByName('cidade_socio')) {
        clientesCol.fields.removeByName('cidade_socio')
      }
      if (clientesCol.fields.getByName('estado_socio')) {
        clientesCol.fields.removeByName('estado_socio')
      }
      if (clientesCol.fields.getByName('cep_socio')) {
        clientesCol.fields.removeByName('cep_socio')
      }
      app.save(clientesCol)
    } catch (_) {}
  },
)
