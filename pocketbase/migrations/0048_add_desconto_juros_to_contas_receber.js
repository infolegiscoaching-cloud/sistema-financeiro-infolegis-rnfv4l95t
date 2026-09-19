migrate(
  (app) => {
    const crCol = app.findCollectionByNameOrId('contas_receber')

    if (!crCol.fields.getByName('tipo_ajuste')) {
      crCol.fields.add(
        new SelectField({
          name: 'tipo_ajuste',
          required: false,
          values: ['nenhum', 'desconto', 'juros'],
          maxSelect: 1,
        }),
      )
    }

    if (!crCol.fields.getByName('valor_ajuste')) {
      crCol.fields.add(
        new NumberField({
          name: 'valor_ajuste',
          required: false,
        }),
      )
    }

    if (!crCol.fields.getByName('tipo_valor_ajuste')) {
      crCol.fields.add(
        new SelectField({
          name: 'tipo_valor_ajuste',
          required: false,
          values: ['reais', 'percentual'],
          maxSelect: 1,
        }),
      )
    }

    if (!crCol.fields.getByName('ajuste_original_input')) {
      crCol.fields.add(
        new NumberField({
          name: 'ajuste_original_input',
          required: false,
        }),
      )
    }

    app.save(crCol)
  },
  (app) => {
    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('tipo_ajuste')) {
        crCol.fields.removeByName('tipo_ajuste')
      }
      if (crCol.fields.getByName('valor_ajuste')) {
        crCol.fields.removeByName('valor_ajuste')
      }
      if (crCol.fields.getByName('tipo_valor_ajuste')) {
        crCol.fields.removeByName('tipo_valor_ajuste')
      }
      if (crCol.fields.getByName('ajuste_original_input')) {
        crCol.fields.removeByName('ajuste_original_input')
      }
      app.save(crCol)
    } catch (_) {}
  },
)
