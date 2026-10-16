// =======================================================================
// MIGRATION 0099: Limpeza dos logs de probe de prestação de contas
// =======================================================================
migrate(
  (app) => {
    try {
      // Remove registros que foram gerados pelos probes 1 a 4
      const probeLogs = app.findRecordsByFilter(
        'audit_log',
        "usuario_email ~ 'probe' || area = 'Prestação de Contas' && (acao ~ 'Probe' || acao ~ 'probe')",
        '',
        500,
        0,
      )
      for (let i = 0; i < probeLogs.length; i++) {
        try {
          app.delete(probeLogs[i])
        } catch (_) {}
      }
    } catch (_) {}
  },
  (app) => {
    // down: no-op
  },
)
