migrate(
  (app) => {
    // 1. Criar coleção 'turmas'
    const turmas = new Collection({
      name: 'turmas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['curso', 'treinamento'],
          maxSelect: 1,
        },
        { name: 'curso', type: 'text', required: true },
        { name: 'ativa', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_turmas_nome ON turmas (nome)',
        'CREATE INDEX idx_turmas_tipo ON turmas (tipo)',
      ],
    })
    app.save(turmas)

    const turmasId = turmas.id

    // 2. Criar coleção 'alunos'
    const alunos = new Collection({
      name: 'alunos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'cpf', type: 'text', required: false },
        { name: 'email', type: 'text', required: false },
        { name: 'telefone', type: 'text', required: false },
        { name: 'endereco', type: 'text', required: false },
        {
          name: 'turma',
          type: 'relation',
          required: true,
          collectionId: turmasId,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'forma_pagamento',
          type: 'select',
          required: true,
          values: ['a_vista', 'parcelado'],
          maxSelect: 1,
        },
        {
          name: 'meio_pagamento',
          type: 'select',
          required: true,
          values: ['debito', 'pix', 'dinheiro', 'cartao', 'boleto'],
          maxSelect: 1,
        },
        { name: 'valor', type: 'number', required: true, min: 0 },
        { name: 'numero_parcelas', type: 'number', required: false, min: 1 },
        { name: 'data_vencimento', type: 'date', required: false },
        { name: 'data_primeira_parcela', type: 'date', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['pendente', 'matriculado'],
          maxSelect: 1,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_alunos_nome ON alunos (nome)',
        'CREATE INDEX idx_alunos_turma ON alunos (turma)',
        'CREATE INDEX idx_alunos_status ON alunos (status)',
      ],
    })
    app.save(alunos)

    // 3. Cadastrar turmas de demonstração
    const turmasIniciais = [
      {
        nome: 'Turma Inglês Noturno 2026.2',
        tipo: 'curso',
        curso: 'Curso de Inglês',
        ativa: true,
      },
      {
        nome: 'Turma Informática Prática — Matutino',
        tipo: 'curso',
        curso: 'Curso de Informática',
        ativa: true,
      },
      {
        nome: 'Treinamento Liderança e Negócios',
        tipo: 'treinamento',
        curso: 'Empreendedorismo e Negócios',
        ativa: true,
      },
      {
        nome: 'Capacitação Assistente Administrativo 2026',
        tipo: 'curso',
        curso: 'Assistente Administrativo',
        ativa: true,
      },
    ]

    for (let i = 0; i < turmasIniciais.length; i++) {
      const t = turmasIniciais[i]
      try {
        app.findFirstRecordByData('turmas', 'nome', t.nome)
      } catch (_) {
        const rec = new Record(turmas)
        rec.set('nome', t.nome)
        rec.set('tipo', t.tipo)
        rec.set('curso', t.curso)
        rec.set('ativa', t.ativa)
        app.save(rec)
      }
    }
  },
  (app) => {
    // Reverter coleção alunos primeiro
    try {
      const alunosCol = app.findCollectionByNameOrId('alunos')
      app.delete(alunosCol)
    } catch (_) {}

    // Reverter coleção turmas
    try {
      const turmasCol = app.findCollectionByNameOrId('turmas')
      app.delete(turmasCol)
    } catch (_) {}
  },
)
