migrate(
  (app) => {
    // Reabrir como pendente as contas baixadas erroneamente por colisão na importação anterior
    // 1) INGLES 3626 (ID lv5dogi6r7snoze): baixada com valor errado R$ 337,77 e desconto forçado R$ 40,23
    // 2) ADM 2026006 (se estiver baixada erroneamente)
    try {
      const cr3626 = app.findFirstRecordByData('contas_receber', 'id', 'lv5dogi6r7snoze')
      if (cr3626) {
        cr3626.set('status', 'pendente')
        cr3626.set('data_recebimento', '')
        cr3626.set('valor_recebido', 0)
        cr3626.set('tipo_ajuste', 'nenhum')
        cr3626.set('valor_ajuste', 0)
        cr3626.set('tipo_valor_ajuste', '')
        cr3626.set('ajuste_original_input', 0)
        cr3626.set('conciliado', false)
        cr3626.set('data_conciliacao', '')
        app.save(cr3626)
      }
    } catch (err) {
      console.log('Record lv5dogi6r7snoze not found or error:', err)
    }

    try {
      const crsAdm = app.findRecordsByFilter(
        'contas_receber',
        "numero_documento ~ '2026006'",
        '',
        10,
        0,
      )
      for (let i = 0; i < crsAdm.length; i++) {
        const rec = crsAdm[i]
        if (rec.getString('status') === 'recebido') {
          rec.set('status', 'pendente')
          rec.set('data_recebimento', '')
          rec.set('valor_recebido', 0)
          rec.set('tipo_ajuste', 'nenhum')
          rec.set('valor_ajuste', 0)
          rec.set('tipo_valor_ajuste', '')
          rec.set('ajuste_original_input', 0)
          rec.set('conciliado', false)
          rec.set('data_conciliacao', '')
          app.save(rec)
        }
      }
    } catch (err) {
      console.log('Record ADM 2026006 not found or error:', err)
    }
  },
  (app) => {
    // down migration
  },
)
