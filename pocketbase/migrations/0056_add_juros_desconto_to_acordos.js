migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('acordos_renegociacao')

    if (!col.fields.getByName('valor_juros')) {
      col.fields.add(
        new NumberField({
          name: 'valor_juros',
          required: false,
        }),
      )
    }

    if (!col.fields.getByName('tipo_juros')) {
      col.fields.add(
        new SelectField({
          name: 'tipo_juros',
          required: false,
          values: ['reais', 'percentual'],
          maxSelect: 1,
        }),
      )
    }

    if (!col.fields.getByName('valor_desconto')) {
      col.fields.add(
        new NumberField({
          name: 'valor_desconto',
          required: false,
        }),
      )
    }

    if (!col.fields.getByName('tipo_desconto')) {
      col.fields.add(
        new SelectField({
          name: 'tipo_desconto',
          required: false,
          values: ['reais', 'percentual'],
          maxSelect: 1,
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('acordos_renegociacao')
      if (col.fields.getByName('valor_juros')) {
        col.fields.removeByName('valor_juros')
      }
      if (col.fields.getByName('tipo_juros')) {
        col.fields.removeByName('tipo_juros')
      }
      if (col.fields.getByName('valor_desconto')) {
        col.fields.removeByName('valor_desconto')
      }
      if (col.fields.getByName('tipo_desconto')) {
        col.fields.removeByName('tipo_desconto')
      }
      app.save(col)
    } catch (_) {}
  },
)
