migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('acordos_renegociacao')

    if (!col.fields.getByName('contratante_nome')) {
      col.fields.add(
        new TextField({
          name: 'contratante_nome',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('contratante_cpf_cnpj')) {
      col.fields.add(
        new TextField({
          name: 'contratante_cpf_cnpj',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('contratante_telefone')) {
      col.fields.add(
        new TextField({
          name: 'contratante_telefone',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('contratante_email')) {
      col.fields.add(
        new TextField({
          name: 'contratante_email',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('aluno_beneficiario_id')) {
      col.fields.add(
        new TextField({
          name: 'aluno_beneficiario_id',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('aluno_beneficiario_nome')) {
      col.fields.add(
        new TextField({
          name: 'aluno_beneficiario_nome',
          required: false,
        }),
      )
    }
    if (!col.fields.getByName('tipo_contratante')) {
      col.fields.add(
        new TextField({
          name: 'tipo_contratante',
          required: false,
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('acordos_renegociacao')
    const fieldsToRemove = [
      'contratante_nome',
      'contratante_cpf_cnpj',
      'contratante_telefone',
      'contratante_email',
      'aluno_beneficiario_id',
      'aluno_beneficiario_nome',
      'tipo_contratante',
    ]
    for (let i = 0; i < fieldsToRemove.length; i++) {
      const f = col.fields.getByName(fieldsToRemove[i])
      if (f) col.fields.remove(f)
    }
    app.save(col)
  },
)
