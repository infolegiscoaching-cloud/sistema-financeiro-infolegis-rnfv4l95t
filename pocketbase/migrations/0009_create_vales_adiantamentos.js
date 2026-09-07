migrate(
  (app) => {
    // 1. Obter id da coleção colaboradores
    const colaboradores = app.findCollectionByNameOrId('colaboradores')
    const colaboradoresId = colaboradores.id

    // 2. Criar coleção vales_adiantamentos
    const valesCol = new Collection({
      name: 'vales_adiantamentos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: colaboradoresId,
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['Vale', 'Adiantamento'],
          maxSelect: 1,
        },
        { name: 'valor', type: 'number', required: true },
        { name: 'data', type: 'date', required: true },
        { name: 'observacao', type: 'text', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['Pendente', 'Descontado'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_vales_colaborador ON vales_adiantamentos (colaborador)',
        'CREATE INDEX idx_vales_tipo ON vales_adiantamentos (tipo)',
        'CREATE INDEX idx_vales_status ON vales_adiantamentos (status)',
        'CREATE INDEX idx_vales_data ON vales_adiantamentos (data)',
      ],
    })
    app.save(valesCol)

    // 3. Seed inicial idempotente de Vales e Adiantamentos
    const seeds = [
      {
        colaboradorNome: 'Lucas Gabriel Pinheiro',
        tipo: 'Adiantamento',
        valor: 500.0,
        data: '2026-09-10 12:00:00.000Z',
        observacao: 'Adiantamento quinzenal solicitado para despesas médicas.',
        status: 'Pendente',
      },
      {
        colaboradorNome: 'Camila Fernandes Rocha',
        tipo: 'Vale',
        valor: 200.0,
        data: '2026-09-04 12:00:00.000Z',
        observacao: 'Vale alimentação/transporte extra para visita externa a clientes.',
        status: 'Descontado',
      },
      {
        colaboradorNome: 'Thiago Martins Silveira',
        tipo: 'Adiantamento',
        valor: 350.0,
        data: '2026-09-15 12:00:00.000Z',
        observacao: 'Adiantamento parcial de despesas de viagem para evento de marketing.',
        status: 'Pendente',
      },
      {
        colaboradorNome: 'Patrícia Souza Brandão',
        tipo: 'Vale',
        valor: 150.0,
        data: '2026-09-12 12:00:00.000Z',
        observacao: 'Vale combustível para deslocamento de atendimento de certificados.',
        status: 'Pendente',
      },
      {
        colaboradorNome: 'Rafael Albuquerque Lima',
        tipo: 'Adiantamento',
        valor: 400.0,
        data: '2026-09-01 12:00:00.000Z',
        observacao: 'Adiantamento de honorários de instrução.',
        status: 'Descontado',
      },
    ]

    for (let i = 0; i < seeds.length; i++) {
      const item = seeds[i]
      try {
        const colab = app.findFirstRecordByData('colaboradores', 'nome', item.colaboradorNome)
        if (!colab) continue

        const filter =
          "colaborador = '" +
          colab.id +
          "' && data = '" +
          item.data +
          "' && tipo = '" +
          item.tipo +
          "' && valor = " +
          item.valor
        try {
          const found = app.findRecordsByFilter('vales_adiantamentos', filter, '', 1, 0)
          if (found && found.length > 0) continue
        } catch (_) {}

        const rec = new Record(valesCol)
        rec.set('colaborador', colab.id)
        rec.set('tipo', item.tipo)
        rec.set('valor', item.valor)
        rec.set('data', item.data)
        rec.set('observacao', item.observacao)
        rec.set('status', item.status)
        app.save(rec)
      } catch (_) {}
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('vales_adiantamentos')
      app.delete(col)
    } catch (_) {}
  },
)
