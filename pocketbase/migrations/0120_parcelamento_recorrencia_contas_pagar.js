migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contas_pagar')

    // Agrupamento de lançamentos parcelados / recorrentes
    if (!col.fields.getByName('grupo_id')) {
      col.fields.add(new TextField({ name: 'grupo_id' }))
    }
    if (!col.fields.getByName('grupo_tipo')) {
      col.fields.add(new TextField({ name: 'grupo_tipo' }))
    }
    if (!col.fields.getByName('parcela_numero')) {
      col.fields.add(new NumberField({ name: 'parcela_numero', onlyInt: true }))
    }
    if (!col.fields.getByName('parcela_total')) {
      col.fields.add(new NumberField({ name: 'parcela_total', onlyInt: true }))
    }
    if (!col.fields.getByName('valor_total_grupo')) {
      col.fields.add(new NumberField({ name: 'valor_total_grupo' }))
    }
    if (!col.fields.getByName('recorrencia_periodicidade')) {
      col.fields.add(new TextField({ name: 'recorrencia_periodicidade' }))
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_pagar')
    const fieldsToRemove = [
      'grupo_id',
      'grupo_tipo',
      'parcela_numero',
      'parcela_total',
      'valor_total_grupo',
      'recorrencia_periodicidade',
    ]
    for (const name of fieldsToRemove) {
      const f = col.fields.getByName(name)
      if (f) {
        col.fields.removeByName(name)
      }
    }
    app.save(col)
  },
)
