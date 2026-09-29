migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    if (!col.fields.getByName('forma_quitacao')) {
      col.fields.add(
        new TextField({
          name: 'forma_quitacao',
          required: false,
        }),
      )
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    if (col.fields.getByName('forma_quitacao')) {
      col.fields.removeByName('forma_quitacao')
      app.save(col)
    }
  },
)
