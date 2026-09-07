migrate(
  (app) => {
    // 1. Criar coleção recibos
    const recibosCol = new Collection({
      name: 'recibos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'numero', type: 'number', required: true, onlyInt: true },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['Vinculado', 'Avulso'],
          maxSelect: 1,
        },
        {
          name: 'origem',
          type: 'select',
          required: true,
          values: ['Contas a Receber', 'Comissão', 'PLR', 'Contas a Pagar', 'Avulso'],
          maxSelect: 1,
        },
        {
          name: 'natureza',
          type: 'select',
          required: true,
          values: ['Entrada', 'Saída'],
          maxSelect: 1,
        },
        { name: 'referencia_id', type: 'text', required: false },
        { name: 'nome_pessoa', type: 'text', required: true },
        { name: 'documento', type: 'text', required: false },
        { name: 'valor', type: 'number', required: true },
        { name: 'data', type: 'date', required: true },
        { name: 'descricao', type: 'text', required: true },
        { name: 'forma_pagamento', type: 'text', required: false },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_recibos_numero ON recibos (numero)',
        'CREATE INDEX idx_recibos_origem ON recibos (origem)',
        'CREATE INDEX idx_recibos_tipo ON recibos (tipo)',
        'CREATE INDEX idx_recibos_referencia ON recibos (referencia_id)',
        'CREATE INDEX idx_recibos_data ON recibos (data)',
      ],
    })
    app.save(recibosCol)

    // 2. Seeds de Recibos de Exemplo (idempotentes)
    const seeds = [
      {
        numero: 1001,
        tipo: 'Avulso',
        origem: 'Avulso',
        natureza: 'Entrada',
        referencia_id: '',
        nome_pessoa: 'Mariana Azevedo Duarte',
        documento: '482.910.378-22',
        valor: 1250.0,
        data: '2026-09-02 12:00:00.000Z',
        descricao: 'Prestação de assessoria para constituição de empresa individual e alvará.',
        forma_pagamento: 'PIX',
        observacao: 'Recibo avulso emitido diretamente no balcão de atendimento.',
      },
      {
        numero: 1002,
        tipo: 'Avulso',
        origem: 'Avulso',
        natureza: 'Saída',
        referencia_id: '',
        nome_pessoa: 'Carlos Eduardo Nogueira (Serviços de TI)',
        documento: '28.391.029/0001-44',
        valor: 850.0,
        data: '2026-09-06 12:00:00.000Z',
        descricao: 'Manutenção preventiva da rede corporativa e servidores Infolegis.',
        forma_pagamento: 'Transferência Bancária',
        observacao: 'Pagamento efetuado contra recibo de profissional credenciado.',
      },
      {
        numero: 1003,
        tipo: 'Vinculado',
        origem: 'Comissão',
        natureza: 'Saída',
        referencia_id: 'seed_comissao_lucas',
        nome_pessoa: 'Lucas Gabriel Pinheiro',
        documento: '',
        valor: 240.0,
        data: '2026-09-05 12:00:00.000Z',
        descricao: 'Pagamento de comissão referente à Venda de Curso - Matrícula Curso de Inglês.',
        forma_pagamento: 'PIX',
        observacao: 'Recibo automático gerado pelo módulo de Comissões.',
      },
      {
        numero: 1004,
        tipo: 'Vinculado',
        origem: 'PLR',
        natureza: 'Saída',
        referencia_id: 'seed_plr_camila',
        nome_pessoa: 'Camila Fernandes Rocha',
        documento: '',
        valor: 4500.0,
        data: '2026-09-15 12:00:00.000Z',
        descricao: 'Participação nos Lucros e Resultados (PLR) - 3º Trimestre 2026 (Quota: 30%).',
        forma_pagamento: 'Transferência Bancária',
        observacao: 'Recibo de distribuição de lucros conforme apuração contábil.',
      },
    ]

    for (let i = 0; i < seeds.length; i++) {
      const s = seeds[i]
      try {
        const filter = 'numero = ' + s.numero
        const found = app.findRecordsByFilter('recibos', filter, '', 1, 0)
        if (found && found.length > 0) continue
      } catch (_) {}

      try {
        const rec = new Record(recibosCol)
        rec.set('numero', s.numero)
        rec.set('tipo', s.tipo)
        rec.set('origem', s.origem)
        rec.set('natureza', s.natureza)
        rec.set('referencia_id', s.referencia_id)
        rec.set('nome_pessoa', s.nome_pessoa)
        rec.set('documento', s.documento)
        rec.set('valor', s.valor)
        rec.set('data', s.data)
        rec.set('descricao', s.descricao)
        rec.set('forma_pagamento', s.forma_pagamento)
        rec.set('observacao', s.observacao)
        app.save(rec)
      } catch (_) {}
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('recibos')
      app.delete(col)
    } catch (_) {}
  },
)
