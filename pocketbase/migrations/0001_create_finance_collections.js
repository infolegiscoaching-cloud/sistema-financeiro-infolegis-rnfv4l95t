migrate(
  (app) => {
    // Coleção contas_pagar
    const contasPagar = new Collection({
      name: 'contas_pagar',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'descricao', type: 'text', required: true },
        {
          name: 'setor',
          type: 'select',
          required: true,
          values: ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'],
          maxSelect: 1,
        },
        { name: 'valor', type: 'number', required: true },
        { name: 'data_vencimento', type: 'date', required: true },
        {
          name: 'status',
          type: 'select',
          required: false,
          values: ['pendente', 'pago'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_contas_pagar_status ON contas_pagar (status)',
        'CREATE INDEX idx_contas_pagar_setor ON contas_pagar (setor)',
        'CREATE INDEX idx_contas_pagar_vencimento ON contas_pagar (data_vencimento)',
      ],
    })
    app.save(contasPagar)

    // Coleção contas_receber
    const contasReceber = new Collection({
      name: 'contas_receber',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'descricao', type: 'text', required: true },
        {
          name: 'setor',
          type: 'select',
          required: true,
          values: ['contabil', 'marketing', 'cursos_treinamentos', 'certificado_digital'],
          maxSelect: 1,
        },
        { name: 'origem', type: 'text', required: true },
        { name: 'valor', type: 'number', required: true },
        { name: 'data_vencimento', type: 'date', required: true },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_contas_receber_setor ON contas_receber (setor)',
        'CREATE INDEX idx_contas_receber_vencimento ON contas_receber (data_vencimento)',
      ],
    })
    app.save(contasReceber)
  },
  (app) => {
    try {
      const cp = app.findCollectionByNameOrId('contas_pagar')
      app.delete(cp)
    } catch (_) {}

    try {
      const cr = app.findCollectionByNameOrId('contas_receber')
      app.delete(cr)
    } catch (_) {}
  },
)
