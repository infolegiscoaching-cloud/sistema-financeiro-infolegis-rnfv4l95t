migrate(
  (app) => {
    const configCol = app.findCollectionByNameOrId('configuracoes_emitente')

    if (!configCol.fields.getByName('valor_minimo_caixa')) {
      configCol.fields.add(
        new NumberField({
          name: 'valor_minimo_caixa',
          required: false,
          min: 0,
        }),
      )
    }

    app.save(configCol)
  },
  (app) => {
    try {
      const configCol = app.findCollectionByNameOrId('configuracoes_emitente')
      if (configCol.fields.getByName('valor_minimo_caixa')) {
        configCol.fields.removeByName('valor_minimo_caixa')
      }
      app.save(configCol)
    } catch (_) {}
  },
)
