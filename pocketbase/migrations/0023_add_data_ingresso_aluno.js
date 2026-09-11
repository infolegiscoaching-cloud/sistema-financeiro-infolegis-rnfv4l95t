/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const alunosCol = app.findCollectionByNameOrId('alunos')

    if (!alunosCol.fields.getByName('data_ingresso')) {
      alunosCol.fields.add(
        new DateField({
          name: 'data_ingresso',
          required: false,
        }),
      )
      app.save(alunosCol)
    }
  },
  (app) => {
    try {
      const alunosCol = app.findCollectionByNameOrId('alunos')
      if (alunosCol.fields.getByName('data_ingresso')) {
        alunosCol.fields.removeByName('data_ingresso')
        app.save(alunosCol)
      }
    } catch (_) {}
  },
)
