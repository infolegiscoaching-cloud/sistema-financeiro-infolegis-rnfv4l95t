migrate(
  (app) => {
    // 1. Coleção plr_periodos
    const plrPeriodos = new Collection({
      name: 'plr_periodos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: false },
        { name: 'data_inicio', type: 'date', required: true },
        { name: 'data_fim', type: 'date', required: true },
        { name: 'lucro_distribuivel', type: 'number', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_plr_periodos_inicio ON plr_periodos (data_inicio)',
        'CREATE INDEX idx_plr_periodos_fim ON plr_periodos (data_fim)',
      ],
    })
    app.save(plrPeriodos)

    const plrPeriodosId = plrPeriodos.id
    const colaboradoresCol = app.findCollectionByNameOrId('colaboradores')
    const colaboradoresId = colaboradoresCol.id

    // 2. Coleção plr_distribuicoes
    const plrDistribuicoes = new Collection({
      name: 'plr_distribuicoes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'periodo',
          type: 'relation',
          collectionId: plrPeriodosId,
          cascadeDelete: true,
          maxSelect: 1,
          required: true,
        },
        {
          name: 'colaborador',
          type: 'relation',
          collectionId: colaboradoresId,
          cascadeDelete: false,
          maxSelect: 1,
          required: true,
        },
        { name: 'percentual', type: 'number', required: false },
        { name: 'valor', type: 'number', required: true },
        { name: 'observacao', type: 'text', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['Pendente', 'Pago'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_plr_dist_periodo_colab ON plr_distribuicoes (periodo, colaborador)',
        'CREATE INDEX idx_plr_dist_periodo ON plr_distribuicoes (periodo)',
        'CREATE INDEX idx_plr_dist_colaborador ON plr_distribuicoes (colaborador)',
        'CREATE INDEX idx_plr_dist_status ON plr_distribuicoes (status)',
      ],
    })
    app.save(plrDistribuicoes)

    // 3. Seed idempotente de período de exemplo
    // Período: 3º Trimestre 2026 (01/07/2026 a 30/09/2026) com lançamentos do mês de setembro/2026
    let periodoId = null
    try {
      const existingPeriodo = app.findFirstRecordByData('plr_periodos', 'nome', '3º Trimestre 2026')
      periodoId = existingPeriodo.id
    } catch (_) {
      const rec = new Record(plrPeriodos)
      rec.set('nome', '3º Trimestre 2026')
      rec.set('data_inicio', '2026-07-01 00:00:00.000Z')
      rec.set('data_fim', '2026-09-30 23:59:59.000Z')
      rec.set('lucro_distribuivel', 15000.0) // R$ 15.000 de lucro estipulado para distribuir
      app.save(rec)
      periodoId = rec.id
    }

    // 4. Seed idempotente de distribuições vinculadas aos colaboradores existentes
    if (periodoId) {
      const seedDistribuicoes = [
        {
          colaboradorNome: 'Camila Fernandes Rocha',
          percentual: 30,
          valor: 4500.0,
          observacao: 'Meta do setor contábil superada no fechamento do trimestre.',
          status: 'Pago',
        },
        {
          colaboradorNome: 'Lucas Gabriel Pinheiro',
          percentual: 25,
          valor: 3750.0,
          observacao: 'Recorde de matrículas em turmas de treinamentos.',
          status: 'Pago',
        },
        {
          colaboradorNome: 'Thiago Martins Silveira',
          percentual: 20,
          valor: 3000.0,
          observacao: 'Campanhas de captação digital com ROI positivo.',
          status: 'Pendente',
        },
      ]

      for (let i = 0; i < seedDistribuicoes.length; i++) {
        const item = seedDistribuicoes[i]
        try {
          const colab = app.findFirstRecordByData('colaboradores', 'nome', item.colaboradorNome)
          if (!colab) continue

          // Checar se já existe a distribuição no período
          const existFilter = "periodo = '" + periodoId + "' && colaborador = '" + colab.id + "'"
          try {
            const found = app.findRecordsByFilter('plr_distribuicoes', existFilter, '', 1, 0)
            if (found && found.length > 0) continue
          } catch (_) {}

          const recDist = new Record(plrDistribuicoes)
          recDist.set('periodo', periodoId)
          recDist.set('colaborador', colab.id)
          recDist.set('percentual', item.percentual)
          recDist.set('valor', item.valor)
          recDist.set('observacao', item.observacao)
          recDist.set('status', item.status)
          app.save(recDist)
        } catch (_) {}
      }
    }
  },
  (app) => {
    try {
      const plrDistribuicoes = app.findCollectionByNameOrId('plr_distribuicoes')
      app.delete(plrDistribuicoes)
    } catch (_) {}

    try {
      const plrPeriodos = app.findCollectionByNameOrId('plr_periodos')
      app.delete(plrPeriodos)
    } catch (_) {}
  },
)
