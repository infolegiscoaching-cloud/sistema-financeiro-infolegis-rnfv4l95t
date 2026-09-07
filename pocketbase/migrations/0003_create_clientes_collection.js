migrate(
  (app) => {
    // 1. Criar coleção clientes
    const clientes = new Collection({
      name: 'clientes',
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
          values: ['pf', 'pj'],
          maxSelect: 1,
        },
        { name: 'cpf_cnpj', type: 'text', required: false },
        { name: 'telefone', type: 'text', required: false },
        { name: 'email', type: 'text', required: false },
        { name: 'endereco', type: 'text', required: false },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_clientes_nome ON clientes (nome)',
        'CREATE INDEX idx_clientes_tipo ON clientes (tipo)',
      ],
    })
    app.save(clientes)

    // 2. Adicionar campo cliente na coleção contas_receber (opcional, relação com clientes)
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const clientesId = clientes.id

    if (!crCol.fields.getByName('cliente')) {
      crCol.fields.add(
        new RelationField({
          name: 'cliente',
          collectionId: clientesId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
      app.save(crCol)
    }

    // 3. Cadastrar clientes iniciais para demonstração (idempotente)
    const clientesIniciais = [
      {
        nome: 'Alfa Consultoria e Treinamentos Ltda',
        tipo: 'pj',
        cpf_cnpj: '12.345.678/0001-90',
        telefone: '(61) 3321-4001',
        email: 'contato@alfaconsultoria.com.br',
        endereco: 'Setor Comercial Sul, Quadra 4, Bloco A, Sala 301, Brasília - DF',
        observacao:
          'Cliente corporativo com contrato anual de honorários contábeis e marketing digital.',
      },
      {
        nome: 'Beta Engenharia & Soluções Integradas',
        tipo: 'pj',
        cpf_cnpj: '98.765.432/0001-10',
        telefone: '(61) 3456-7890',
        email: 'financeiro@betaengenharia.com.br',
        endereco: 'Setor de Autarquias Sul, Quadra 1, Lote 2, Brasília - DF',
        observacao: 'Cliente com demandas de consultoria tributária mensal.',
      },
      {
        nome: 'Carlos Eduardo Oliveira dos Santos',
        tipo: 'pf',
        cpf_cnpj: '123.456.789-00',
        telefone: '(61) 98765-4321',
        email: 'carlos.eduardo@gmail.com',
        endereco: 'Asa Norte, CLN 205, Bloco C, Apt 102, Brasília - DF',
        observacao: 'Aluno inscrito na Turma 12 do Curso de Inglês Executivo.',
      },
      {
        nome: 'Mariana Duarte Silva',
        tipo: 'pf',
        cpf_cnpj: '234.567.890-11',
        telefone: '(61) 99123-8877',
        email: 'mariana.silva@outlook.com',
        endereco: 'Águas Claras, Rua 25 Sul, Lote 4, Brasília - DF',
        observacao: 'Emissão e renovação de Certificado Digital e-CPF.',
      },
    ]

    for (let i = 0; i < clientesIniciais.length; i++) {
      const c = clientesIniciais[i]
      try {
        app.findFirstRecordByData('clientes', 'nome', c.nome)
      } catch (_) {
        const rec = new Record(clientes)
        rec.set('nome', c.nome)
        rec.set('tipo', c.tipo)
        rec.set('cpf_cnpj', c.cpf_cnpj)
        rec.set('telefone', c.telefone)
        rec.set('email', c.email)
        rec.set('endereco', c.endereco)
        rec.set('observacao', c.observacao)
        app.save(rec)
      }
    }
  },
  (app) => {
    // Reverter campo cliente em contas_receber
    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      const clienteField = crCol.fields.getByName('cliente')
      if (clienteField) {
        crCol.fields.removeByName('cliente')
        app.save(crCol)
      }
    } catch (_) {}

    // Reverter coleção clientes
    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      app.delete(clientesCol)
    } catch (_) {}
  },
)
