migrate(
  (app) => {
    // 1. contas_receber: mudar campo 'setor' para text
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const crSetorField = crCol.fields.getByName('setor')
    if (crSetorField && crSetorField.type === 'select') {
      crCol.fields.removeByName('setor')
      crCol.fields.add(
        new TextField({
          name: 'setor',
          required: true,
        }),
      )
      app.save(crCol)
    }

    // 2. contas_pagar: mudar campo 'setor' para text
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    const cpSetorField = cpCol.fields.getByName('setor')
    if (cpSetorField && cpSetorField.type === 'select') {
      cpCol.fields.removeByName('setor')
      cpCol.fields.add(
        new TextField({
          name: 'setor',
          required: true,
        }),
      )
      app.save(cpCol)
    }

    // 3. classificacoes_aprendidas: mudar campo 'setor' para text
    try {
      const caCol = app.findCollectionByNameOrId('classificacoes_aprendidas')
      const caSetorField = caCol.fields.getByName('setor')
      if (caSetorField && caSetorField.type === 'select') {
        caCol.fields.removeByName('setor')
        caCol.fields.add(
          new TextField({
            name: 'setor',
            required: true,
          }),
        )
        app.save(caCol)
      }
    } catch (_) {}

    // 4. devedores: mudar campo 'setor' para text
    try {
      const devCol = app.findCollectionByNameOrId('devedores')
      const devSetorField = devCol.fields.getByName('setor')
      if (devSetorField && devSetorField.type === 'select') {
        devCol.fields.removeByName('setor')
        devCol.fields.add(
          new TextField({
            name: 'setor',
            required: true,
          }),
        )
        app.save(devCol)
      }
    } catch (_) {}
  },
  (app) => {
    // Reverter de volta para SelectField com valores padrão
    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      crCol.fields.removeByName('setor')
      crCol.fields.add(
        new SelectField({
          name: 'setor',
          required: true,
          values: ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'],
          maxSelect: 1,
        }),
      )
      app.save(crCol)
    } catch (_) {}

    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      cpCol.fields.removeByName('setor')
      cpCol.fields.add(
        new SelectField({
          name: 'setor',
          required: true,
          values: ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'],
          maxSelect: 1,
        }),
      )
      app.save(cpCol)
    } catch (_) {}
  },
)
