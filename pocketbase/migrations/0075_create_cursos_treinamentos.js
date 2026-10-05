migrate(
  (app) => {
    // 1. Criar coleção 'cursos_treinamentos'
    // Regras de acesso: somente autenticados para leitura; escrita restrita a administrador
    const collection = new Collection({
      name: 'cursos_treinamentos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != '' && @request.auth.role = 'Administrador'",
      updateRule: "@request.auth.id != '' && @request.auth.role = 'Administrador'",
      deleteRule: "@request.auth.id != '' && @request.auth.role = 'Administrador'",
      fields: [
        {
          name: 'nome',
          type: 'text',
          required: true,
        },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['Curso', 'Treinamento'],
          maxSelect: 1,
        },
        {
          name: 'valor_padrao',
          type: 'number',
          min: 0,
        },
        {
          name: 'ativo',
          type: 'bool',
          required: false,
        },
        {
          name: 'descricao',
          type: 'text',
          required: false,
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_cursos_treinamentos_nome ON cursos_treinamentos (nome)',
        'CREATE INDEX idx_cursos_treinamentos_tipo ON cursos_treinamentos (tipo)',
        'CREATE INDEX idx_cursos_treinamentos_ativo ON cursos_treinamentos (ativo)',
      ],
    })
    app.save(collection)

    // 2. Pré-cadastrar os 4 itens solicitados:
    // - "Curso de Assistente Administrativo 2026 | 2ª turma"
    // - "Curso de Inglês"
    // - "Curso de Informática"
    // - "Treinamento Código da Influência"
    const itensIniciais = [
      {
        nome: 'Curso de Assistente Administrativo 2026 | 2ª turma',
        tipo: 'Curso',
        valor_padrao: 2598,
        ativo: true,
        descricao: 'Formação profissional em rotinas administrativas e gestão empresarial.',
      },
      {
        nome: 'Curso de Inglês',
        tipo: 'Curso',
        valor_padrao: 1200,
        ativo: true,
        descricao: 'Curso regular de inglês com foco em conversação e prática.',
      },
      {
        nome: 'Curso de Informática',
        tipo: 'Curso',
        valor_padrao: 1000,
        ativo: true,
        descricao: 'Formação prática em informática, ferramentas de escritório e internet.',
      },
      {
        nome: 'Treinamento Código da Influência',
        tipo: 'Treinamento',
        valor_padrao: 1500,
        ativo: true,
        descricao: 'Treinamento executivo em persuasão, liderança, comunicação e influência.',
      },
    ]

    for (let i = 0; i < itensIniciais.length; i++) {
      const item = itensIniciais[i]
      try {
        app.findFirstRecordByData('cursos_treinamentos', 'nome', item.nome)
      } catch (_) {
        const record = new Record(collection)
        record.set('nome', item.nome)
        record.set('tipo', item.tipo)
        record.set('valor_padrao', item.valor_padrao)
        record.set('ativo', item.ativo)
        record.set('descricao', item.descricao)
        app.save(record)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('cursos_treinamentos')
      app.delete(col)
    } catch (_) {}
  },
)
