migrate(
  (app) => {
    // Campos aditivos de vínculo de renegociação em contas_receber (nunca destrutivos)
    const col = app.findCollectionByNameOrId('contas_receber')
    let alterou = false

    if (!col.fields.getByName('renegociacao_id')) {
      col.fields.add(new TextField({ name: 'renegociacao_id' }))
      alterou = true
    }
    if (!col.fields.getByName('renegociacao_papel')) {
      col.fields.add(new TextField({ name: 'renegociacao_papel' }))
      alterou = true
    }
    if (!col.fields.getByName('renegociacao_origem_ids')) {
      col.fields.add(new JSONField({ name: 'renegociacao_origem_ids' }))
      alterou = true
    }

    if (alterou) {
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_receber')
    let alterou = false
    for (const nome of ['renegociacao_id', 'renegociacao_papel', 'renegociacao_origem_ids']) {
      if (col.fields.getByName(nome)) {
        col.fields.removeByName(nome)
        alterou = true
      }
    }
    if (alterou) {
      app.save(col)
    }
  },
)
