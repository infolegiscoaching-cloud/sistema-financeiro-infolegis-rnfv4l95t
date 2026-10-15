// Limpeza dos registros de teste de auditoria
migrate(
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('audit_log')
      const tests = app.findRecordsByFilter('audit_log', "area = 'Inflow Test'", '', 100, 0)
      for (let i = 0; i < tests.length; i++) {
        app.delete(tests[i])
      }
    } catch (_) {}
  },
  (app) => {},
)
