// Migração 0082: histórico de conversas dos agentes (cérebro Groq/VPS)
migrate(
  (app) => {
    const users = app.findCollectionByNameOrId('users')
    const col = new Collection({
      name: 'agent_messages',
      type: 'base',
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: null,
      updateRule: null,
      deleteRule: null,
      fields: [
        { name: 'user', type: 'relation', collectionId: users.id, required: true, maxSelect: 1 },
        { name: 'conversation_id', type: 'text', required: true, max: 100 },
        {
          name: 'role',
          type: 'select',
          required: true,
          values: ['system', 'user', 'assistant'],
          maxSelect: 1,
        },
        { name: 'content', type: 'text', required: true, maxSize: 100000 },
        { name: 'engine', type: 'text', required: false, max: 20 },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
      ],
      indexes: [
        'CREATE INDEX idx_am_conv ON agent_messages (conversation_id)',
        'CREATE INDEX idx_am_user ON agent_messages (user)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      app.delete(app.findCollectionByNameOrId('agent_messages'))
    } catch (_) {}
  },
)
