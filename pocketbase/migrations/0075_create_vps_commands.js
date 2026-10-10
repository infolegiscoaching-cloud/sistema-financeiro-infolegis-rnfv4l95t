// Coleção de comandos da ponte VPS (pull): o agente na VPS puxa
// comandos pendentes e devolve resultados. Acessada só pelos hooks
// (que usam $app, sem regras de API) — regras fechadas por segurança.
migrate(
  (app) => {
    const col = new Collection({
      name: 'vps_commands',
      type: 'base',
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'comando', type: 'text', required: true, max: 4000 },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'em_execucao', 'concluido', 'erro'],
          maxSelect: 1,
        },
        { name: 'resultado', type: 'text', required: false, max: 100000 },
        { name: 'erro', type: 'text', required: false, max: 20000 },
        { name: 'tentativas', type: 'number', required: false, onlyInt: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: ['CREATE INDEX idx_vps_cmd_status ON vps_commands (status)'],
    })
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('vps_commands')
      app.delete(col)
    } catch (_) {}
  },
)
