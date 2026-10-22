migrate(
  (app) => {
    // 0110_drop_tarefas_collection.js
    // Remover do banco a coleção vazia 'tarefas' (módulo desativado na v0.0.259)
    // Migração idempotente que apaga a coleção, seus índices e regras de acesso.
    try {
      const col = app.findCollectionByNameOrId('tarefas')
      if (col) {
        app.delete(col)
      }
    } catch (_) {
      // Coleção já não existe ou já foi excluída — operação idempotente
    }
  },
  (app) => {
    // Reverter: recria a coleção tarefas caso a migração seja revertida
    try {
      if (!app.hasTable('tarefas')) {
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
      }
    } catch (_) {}
  },
)
