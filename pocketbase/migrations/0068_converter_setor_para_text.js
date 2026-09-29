migrate(
  (app) => {
    // 1. contas_receber: atualizar campo 'setor' para text
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const crField = crCol.fields.getByName('setor')
    if (crField && crField.type !== 'text') {
      crCol.fields.removeByName('setor')
      crCol.fields.add(
        new TextField({
          name: 'setor',
          required: true,
        }),
      )
      app.save(crCol)
    }

    // 2. contas_pagar: atualizar campo 'setor' para text
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    const cpField = cpCol.fields.getByName('setor')
    if (cpField && cpField.type !== 'text') {
      cpCol.fields.removeByName('setor')
      cpCol.fields.add(
        new TextField({
          name: 'setor',
          required: true,
        }),
      )
      app.save(cpCol)
    }

    // 3. classificacoes_aprendidas: atualizar campo 'setor' para text
    try {
      const caCol = app.findCollectionByNameOrId('classificacoes_aprendidas')
      const caField = caCol.fields.getByName('setor')
      if (caField && caField.type !== 'text') {
        caCol.fields.removeByName('setor')
        caCol.fields.add(
          new TextField({
            name: 'setor',
            required: false,
          }),
        )
        app.save(caCol)
      }
    } catch (_) {}

    // 4. devedores: atualizar campo 'setor' para text
    try {
      const devCol = app.findCollectionByNameOrId('devedores')
      const devField = devCol.fields.getByName('setor')
      if (devField && devField.type !== 'text') {
        devCol.fields.removeByName('setor')
        devCol.fields.add(
          new TextField({
            name: 'setor',
            required: false,
          }),
        )
        app.save(devCol)
      }
    } catch (_) {}

    // 5. colaboradores: atualizar campo 'setor' para text
    try {
      const colCol = app.findCollectionByNameOrId('colaboradores')
      const colField = colCol.fields.getByName('setor')
      if (colField && colField.type !== 'text') {
        colCol.fields.removeByName('setor')
        colCol.fields.add(
          new TextField({
            name: 'setor',
            required: false,
          }),
        )
        app.save(colCol)
      }
    } catch (_) {}
  },
  (app) => {
    // Reverter de volta se necessário
  },
)
