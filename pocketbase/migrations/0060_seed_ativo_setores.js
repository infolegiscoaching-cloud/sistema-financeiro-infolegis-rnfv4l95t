migrate(
  (app) => {
    // PocketBase armazena booleans como 1/true no SQLite ou atualiza via updateRecord
    const records = app.findRecordsByFilter('setores_subdivisoes', '', '', 100, 0)
    for (const r of records) {
      r.set('ativo', true)
      app.save(r)
    }
  },
  (app) => {},
)
