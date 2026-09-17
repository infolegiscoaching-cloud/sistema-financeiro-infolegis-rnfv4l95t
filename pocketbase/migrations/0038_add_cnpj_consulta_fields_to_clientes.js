migrate(
  (app) => {
    const clientesCol = app.findCollectionByNameOrId('clientes')

    if (!clientesCol.fields.getByName('nome_fantasia')) {
      clientesCol.fields.add(
        new TextField({
          name: 'nome_fantasia',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('situacao_cadastral')) {
      clientesCol.fields.add(
        new TextField({
          name: 'situacao_cadastral',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('data_situacao_cadastral')) {
      clientesCol.fields.add(
        new TextField({
          name: 'data_situacao_cadastral',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('cnae_principal_codigo')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cnae_principal_codigo',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('cnae_principal_descricao')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cnae_principal_descricao',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('natureza_juridica')) {
      clientesCol.fields.add(
        new TextField({
          name: 'natureza_juridica',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('porte')) {
      clientesCol.fields.add(
        new TextField({
          name: 'porte',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('quadro_socios')) {
      clientesCol.fields.add(
        new JSONField({
          name: 'quadro_socios',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('data_abertura')) {
      clientesCol.fields.add(
        new TextField({
          name: 'data_abertura',
          required: false,
        }),
      )
    }

    if (!clientesCol.fields.getByName('capital_social')) {
      clientesCol.fields.add(
        new NumberField({
          name: 'capital_social',
          required: false,
        }),
      )
    }

    app.save(clientesCol)
  },
  (app) => {
    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      const fieldsToRemove = [
        'nome_fantasia',
        'situacao_cadastral',
        'data_situacao_cadastral',
        'cnae_principal_codigo',
        'cnae_principal_descricao',
        'natureza_juridica',
        'porte',
        'quadro_socios',
        'data_abertura',
        'capital_social',
      ]

      for (let i = 0; i < fieldsToRemove.length; i++) {
        const f = fieldsToRemove[i]
        if (clientesCol.fields.getByName(f)) {
          clientesCol.fields.removeByName(f)
        }
      }

      app.save(clientesCol)
    } catch (_) {}
  },
)
