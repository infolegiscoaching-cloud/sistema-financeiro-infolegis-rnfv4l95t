migrate(
  (app) => {
    // 1. Atualizar select de 'status' em contas_receber para incluir 'renegociada'
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const statusField = crCol.fields.getByName('status')
    if (statusField) {
      statusField.values = ['pendente', 'recebido', 'renegociada']
      app.save(crCol)
    }

    // Adicionar campo 'acordo_renegociacao' (relation opcional para o acordo) em contas_receber se não existir
    // Faremos isso após criar acordos_renegociacao para ter o ID da coleção.

    // 2. Criar coleção 'acordos_renegociacao'
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
    const devedoresCol = app.findCollectionByNameOrId('devedores')

    const acordos = new Collection({
      name: 'acordos_renegociacao',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'codigo', type: 'text', required: true },
        {
          name: 'devedor',
          type: 'relation',
          required: false,
          collectionId: devedoresCol.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'devedor_nome', type: 'text', required: true },
        { name: 'devedor_cpf_cnpj', type: 'text', required: false },
        { name: 'devedor_telefone', type: 'text', required: false },
        { name: 'devedor_email', type: 'text', required: false },
        { name: 'contas_originais_ids', type: 'json', required: false },
        { name: 'contas_originais_detalhes', type: 'json', required: false },
        { name: 'valor_total_original', type: 'number', required: true },
        { name: 'valor_entrada', type: 'number', required: false },
        { name: 'valor_renegociado', type: 'number', required: true },
        { name: 'numero_parcelas', type: 'number', required: true },
        { name: 'parcelas_geradas', type: 'json', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['Ativo', 'Em atraso', 'Concluído', 'Cancelado'],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', required: false },
        {
          name: 'criado_por',
          type: 'relation',
          required: false,
          collectionId: usersCol.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'criado_por_nome', type: 'text', required: false },
        { name: 'data_acordo', type: 'date', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_acordos_codigo ON acordos_renegociacao (codigo)',
        'CREATE INDEX idx_acordos_devedor ON acordos_renegociacao (devedor)',
        'CREATE INDEX idx_acordos_status ON acordos_renegociacao (status)',
        'CREATE INDEX idx_acordos_created ON acordos_renegociacao (created DESC)',
      ],
    })
    app.save(acordos)

    // 3. Adicionar campo 'acordo_renegociacao' em contas_receber como relation opcional
    if (!crCol.fields.getByName('acordo_renegociacao')) {
      crCol.fields.add(
        new RelationField({
          name: 'acordo_renegociacao',
          collectionId: acordos.id,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(crCol)
    }
  },
  (app) => {
    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('acordo_renegociacao')) {
        crCol.fields.removeByName('acordo_renegociacao')
      }
      const statusField = crCol.fields.getByName('status')
      if (statusField) {
        statusField.values = ['pendente', 'recebido']
      }
      app.save(crCol)
    } catch (_) {}

    try {
      const acordosCol = app.findCollectionByNameOrId('acordos_renegociacao')
      app.delete(acordosCol)
    } catch (_) {}
  },
)
