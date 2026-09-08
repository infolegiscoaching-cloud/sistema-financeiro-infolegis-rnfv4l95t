migrate(
  (app) => {
    const col = new Collection({
      name: 'classificacoes_aprendidas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'user',
          type: 'relation',
          required: false,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'descricao',
          type: 'text',
          required: true,
        },
        {
          name: 'termo_chave',
          type: 'text',
          required: false,
        },
        {
          name: 'setor',
          type: 'select',
          required: true,
          values: ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'],
          maxSelect: 1,
        },
        {
          name: 'curso',
          type: 'text',
          required: false,
        },
        {
          name: 'origem_lancamento',
          type: 'select',
          required: false,
          values: ['pagar', 'receber'],
          maxSelect: 1,
        },
        {
          name: 'vezes_usado',
          type: 'number',
          required: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_classificacoes_termo ON classificacoes_aprendidas (termo_chave)',
        'CREATE INDEX idx_classificacoes_setor ON classificacoes_aprendidas (setor)',
      ],
    })
    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('classificacoes_aprendidas')
      app.delete(col)
    } catch (_) {}
  },
)
