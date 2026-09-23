migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')

    // Parcelamento em contas a receber
    if (!col.fields.getByName('parcelamento_id')) {
      col.fields.add(new TextField({ name: 'parcelamento_id' }))
    }
    if (!col.fields.getByName('parcela_numero')) {
      col.fields.add(new NumberField({ name: 'parcela_numero', onlyInt: true }))
    }
    if (!col.fields.getByName('parcela_total')) {
      col.fields.add(new NumberField({ name: 'parcela_total', onlyInt: true }))
    }
    if (!col.fields.getByName('valor_total_parcelamento')) {
      col.fields.add(new NumberField({ name: 'valor_total_parcelamento' }))
    }

    // Recebimento parcial
    if (!col.fields.getByName('saldo_restante')) {
      col.fields.add(new NumberField({ name: 'saldo_restante' }))
    }
    if (!col.fields.getByName('total_recebido')) {
      col.fields.add(new NumberField({ name: 'total_recebido' }))
    }
    if (!col.fields.getByName('historico_recebimentos')) {
      col.fields.add(new JSONField({ name: 'historico_recebimentos' }))
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    const fieldsToRemove = [
      'parcelamento_id',
      'parcela_numero',
      'parcela_total',
      'valor_total_parcelamento',
      'saldo_restante',
      'total_recebido',
      'historico_recebimentos',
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
