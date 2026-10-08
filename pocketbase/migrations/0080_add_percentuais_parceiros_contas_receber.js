migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    if (!col.fields.getByName('percentuais_parceiros')) {
      col.fields.add(
        new JSONField({
          name: 'percentuais_parceiros',
          required: false,
        }),
      )
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    if (col.fields.getByName('percentuais_parceiros')) {
      col.fields.removeByName('percentuais_parceiros')
      app.save(col)
    }
  },
)
