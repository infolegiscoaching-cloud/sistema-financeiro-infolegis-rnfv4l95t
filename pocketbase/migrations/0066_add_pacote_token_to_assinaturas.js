migrate(
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('assinaturas_documentos')

      if (!col.fields.getByName('pacote_token')) {
        col.fields.add(
          new TextField({
            name: 'pacote_token',
            required: false,
          }),
        )
      }

      if (!col.fields.getByName('pacote_ordem')) {
        col.fields.add(
          new NumberField({
            name: 'pacote_ordem',
            required: false,
            onlyInt: true,
          }),
        )
      }

      col.addIndex('idx_assinaturas_pacote_token', false, 'pacote_token', '')

      app.save(col)
    } catch (err) {
      console.error('Erro na migracao 0066:', err)
      throw err
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('assinaturas_documentos')
      col.removeIndex('idx_assinaturas_pacote_token')
      const fieldPacoteToken = col.fields.getByName('pacote_token')
      if (fieldPacoteToken) {
        col.fields.removeByName('pacote_token')
      }
      const fieldPacoteOrdem = col.fields.getByName('pacote_ordem')
      if (fieldPacoteOrdem) {
        col.fields.removeByName('pacote_ordem')
      }
      app.save(col)
    } catch (_) {}
  },
)
