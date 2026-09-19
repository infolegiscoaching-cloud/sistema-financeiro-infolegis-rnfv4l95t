migrate(
  (app) => {
    const cpCol = app.findCollectionByNameOrId('contas_pagar')

    if (!cpCol.fields.getByName('origem')) {
      cpCol.fields.add(
        new TextField({
          name: 'origem',
          required: false,
        }),
      )
    }

    if (!cpCol.fields.getByName('curso')) {
      cpCol.fields.add(
        new SelectField({
          name: 'curso',
          required: false,
          values: [
            'Curso de Inglês',
            'Curso de Informática',
            'Empreendedorismo e Negócios',
            'Assistente Administrativo',
            'Treinamentos',
            'Palestras',
          ],
          maxSelect: 1,
        }),
      )
    }

    app.save(cpCol)
  },
  (app) => {
    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('origem')) {
        cpCol.fields.removeByName('origem')
      }
      if (cpCol.fields.getByName('curso')) {
        cpCol.fields.removeByName('curso')
      }
      app.save(cpCol)
    } catch (_) {}
  },
)
