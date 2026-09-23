migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('setores_subdivisoes')
    if (!col.fields.getByName('ativo')) {
      col.fields.add(
        new BoolField({
          name: 'ativo',
        }),
      )
      app.save(col)
    }

    // Atualiza os registros existentes garantindo ativo: true
    try {
      app.db().newQuery('UPDATE setores_subdivisoes SET ativo = 1 WHERE ativo IS NULL').execute()
    } catch (_) {}
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('setores_subdivisoes')
      if (col.fields.getByName('ativo')) {
        col.fields.removeByName('ativo')
        app.save(col)
      }
    } catch (_) {}
  },
)
