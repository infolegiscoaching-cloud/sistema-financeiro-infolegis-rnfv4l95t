migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contas_pagar')

    // Nomes canônicos usados pelo frontend (tipos, gerador e serviço).
    if (!col.fields.getByName('parcelamento_id')) {
      col.fields.add(new TextField({ name: 'parcelamento_id' }))
    }
    if (!col.fields.getByName('valor_total_parcelamento')) {
      col.fields.add(new NumberField({ name: 'valor_total_parcelamento' }))
    }

    // Migra os dados gravados com os nomes antigos (grupo_id/grupo_tipo/valor_total_grupo).
    try {
      const registros = app.findRecordsByFilter(
        'contas_pagar',
        'grupo_id != "" && (parcelamento_id = "" || parcelamento_id = null)',
        '',
        0,
        0,
      )
      for (const r of registros) {
        r.set('parcelamento_id', r.getString('grupo_id'))
        if (r.getString('grupo_tipo')) {
          // grupo_tipo gravava 'parcelado' | 'recorrente'; a periodicidade já tem campo próprio
          r.set('recorrencia_periodicidade', r.getString('grupo_tipo'))
        }
        if (r.get('valor_total_grupo')) {
          r.set('valor_total_parcelamento', r.get('valor_total_grupo'))
        }
        app.save(r)
      }
    } catch (_) {
      // Sem registros legados: nada a fazer.
    }

    // Remove os campos antigos, se ainda existirem.
    for (const nome of ['grupo_id', 'grupo_tipo', 'valor_total_grupo']) {
      const f = col.fields.getByName(nome)
      if (f) col.fields.removeByName(nome)
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contas_pagar')
    for (const nome of ['parcelamento_id', 'valor_total_parcelamento']) {
      const f = col.fields.getByName(nome)
      if (f) col.fields.removeByName(nome)
    }
    app.save(col)
  },
)
