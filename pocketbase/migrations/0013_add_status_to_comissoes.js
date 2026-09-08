migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('comissoes')

    // 1. Adicionar campo status: 'Pendente' | 'Pago'
    if (!col.fields.getByName('status')) {
      col.fields.add(
        new SelectField({
          name: 'status',
          required: false,
          values: ['Pendente', 'Pago'],
          maxSelect: 1,
        }),
      )
    }

    // 2. Adicionar campo data_pagamento (opcional, para registrar quando foi pago)
    if (!col.fields.getByName('data_pagamento')) {
      col.fields.add(
        new DateField({
          name: 'data_pagamento',
          required: false,
        }),
      )
    }

    app.save(col)

    // 3. Atualizar comissões existentes sem status para 'Pendente'
    app
      .db()
      .newQuery("UPDATE comissoes SET status = 'Pendente' WHERE status IS NULL OR status = ''")
      .execute()

    // 4. Adicionar índice no status para consultas rápidas
    try {
      col.addIndex('idx_comissoes_status', false, 'status', '')
      app.save(col)
    } catch (_) {}
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('comissoes')
      try {
        col.removeIndex('idx_comissoes_status')
      } catch (_) {}
      col.fields.removeByName('status')
      col.fields.removeByName('data_pagamento')
      app.save(col)
    } catch (_) {}
  },
)
