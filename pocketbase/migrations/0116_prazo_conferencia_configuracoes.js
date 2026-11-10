migrate(
  (app) => {
    const configCol = app.findCollectionByNameOrId('configuracoes_emitente')

    if (!configCol.fields.getByName('prazo_conferencia_dias')) {
      configCol.fields.add(
        new NumberField({
          name: 'prazo_conferencia_dias',
          required: false,
          onlyInt: true,
          min: 1,
        }),
      )
    }

    if (!configCol.fields.getByName('prazo_documentos_dias')) {
      configCol.fields.add(
        new NumberField({
          name: 'prazo_documentos_dias',
          required: false,
          onlyInt: true,
          min: 1,
        }),
      )
    }

    app.save(configCol)
  },
  (app) => {
    try {
      const configCol = app.findCollectionByNameOrId('configuracoes_emitente')
      if (configCol.fields.getByName('prazo_conferencia_dias')) {
        configCol.fields.removeByName('prazo_conferencia_dias')
      }
      if (configCol.fields.getByName('prazo_documentos_dias')) {
        configCol.fields.removeByName('prazo_documentos_dias')
      }
      app.save(configCol)
    } catch (_) {}
  },
)
