migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('recibos')
    if (!col.fields.getByName('endereco')) {
      col.fields.add(
        new TextField({
          name: 'endereco',
          required: false,
        }),
      )
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('recibos')
    const field = col.fields.getByName('endereco')
    if (field) {
      col.fields.removeByName('endereco')
      app.save(col)
    }
  },
)
