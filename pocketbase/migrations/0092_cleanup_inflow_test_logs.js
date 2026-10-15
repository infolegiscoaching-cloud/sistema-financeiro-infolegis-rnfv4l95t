// =======================================================================
// MIGRATION 0092: Limpeza dos registros temporários de teste da API Inflow
// =======================================================================
migrate(
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('audit_log')
      // Remove registros que foram gerados por testes e inspeções temporárias
      const testRecords = app.findRecordsByFilter(
        'audit_log',
        "area = 'Inflow Test' || area = 'Inflow Test Real' || acao ~ 'Teste '",
        '',
        500,
        0,
      )
      for (let i = 0; i < testRecords.length; i++) {
        try {
          app.delete(testRecords[i])
        } catch (_) {}
      }
    } catch (_) {}
  },
  (app) => {
    // down: no-op
  },
)
