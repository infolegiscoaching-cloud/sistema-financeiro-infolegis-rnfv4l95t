migrate(
  (app) => {
    // Coleção prestacao_contas_despesas para despesas específicas da prestação de contas (Adão)
    // Ex: guias, taxas, certificado digital, outros
    const parceirosCol = app.findCollectionByNameOrId('prestacao_contas_parceiros')

    const despesasCol = new Collection({
      name: 'prestacao_contas_despesas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'parceiro',
          type: 'relation',
          required: true,
          collectionId: parceirosCol.id,
          maxSelect: 1,
        },
        { name: 'parceiro_identificador', type: 'text' }, // ex: "adao"
        { name: 'mes_referencia', type: 'text', required: true }, // ex: "2026-09"
        { name: 'descricao', type: 'text', required: true },
        { name: 'valor', type: 'number', required: true, min: 0 },
        { name: 'data', type: 'date', required: true },
        {
          name: 'categoria',
          type: 'select',
          required: true,
          values: ['guia', 'taxa', 'certificado_digital', 'outros'],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_pc_despesas_mes ON prestacao_contas_despesas (mes_referencia)',
        'CREATE INDEX idx_pc_despesas_parceiro ON prestacao_contas_despesas (parceiro)',
        'CREATE INDEX idx_pc_despesas_categoria ON prestacao_contas_despesas (categoria)',
      ],
    })
    app.save(despesasCol)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('prestacao_contas_despesas')
      app.delete(col)
    } catch (_) {}
  },
)
