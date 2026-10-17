migrate(
  (app) => {
    // Coleção tarefas para gestão de atividades com checklist, prazos, setores e duplicação
    const tarefasCol = new Collection({
      name: 'tarefas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'titulo', type: 'text', required: true, max: 250 },
        { name: 'descricao', type: 'text', required: false, max: 5000 },
        { name: 'setor', type: 'text', required: false, max: 100 },
        { name: 'responsavel', type: 'text', required: false, max: 150 },
        { name: 'data_inicio', type: 'date', required: false },
        { name: 'prazo', type: 'date', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'em_andamento', 'concluida', 'cancelada'],
          maxSelect: 1,
        },
        {
          name: 'itens_checklist',
          type: 'json',
          required: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_tarefas_status ON tarefas (status)',
        'CREATE INDEX idx_tarefas_setor ON tarefas (setor)',
        'CREATE INDEX idx_tarefas_prazo ON tarefas (prazo)',
      ],
    })
    app.save(tarefasCol)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('tarefas')
      app.delete(col)
    } catch (_) {}
  },
)
