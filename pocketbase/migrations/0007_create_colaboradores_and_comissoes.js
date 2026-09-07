migrate(
  (app) => {
    // 1. Coleção colaboradores
    const colaboradores = new Collection({
      name: 'colaboradores',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'cargo', type: 'text', required: true },
        {
          name: 'setor',
          type: 'select',
          required: true,
          values: ['Contábil', 'Marketing', 'Cursos e Treinamentos', 'Certificado Digital'],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_colaboradores_nome ON colaboradores (nome)',
        'CREATE INDEX idx_colaboradores_setor ON colaboradores (setor)',
      ],
    })
    app.save(colaboradores)

    const colaboradoresId = colaboradores.id

    // 2. Coleção comissoes
    const comissoes = new Collection({
      name: 'comissoes',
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
          values: [
            'Venda de Curso',
            'Venda de Treinamento',
            'Indicação de Cliente',
            'Venda de Serviço Contábil',
          ],
          maxSelect: 1,
        },
        { name: 'valor_venda', type: 'number', required: true },
        { name: 'percentual', type: 'number', required: false },
        { name: 'valor_comissao', type: 'number', required: true },
        { name: 'data', type: 'date', required: true },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_comissoes_colaborador ON comissoes (colaborador)',
        'CREATE INDEX idx_comissoes_data ON comissoes (data)',
        'CREATE INDEX idx_comissoes_tipo ON comissoes (tipo)',
      ],
    })
    app.save(comissoes)

    // 3. Seed de Colaboradores de Exemplo (idempotente)
    const colaboradoresIniciais = [
      {
        nome: 'Lucas Gabriel Pinheiro',
        cargo: 'Consultor Comercial de Cursos',
        setor: 'Cursos e Treinamentos',
        observacao: 'Especialista em matrículas e captação de turmas de inglês e informática.',
      },
      {
        nome: 'Camila Fernandes Rocha',
        cargo: 'Analista de Contabilidade Pleno',
        setor: 'Contábil',
        observacao: 'Responsável pela carteira de novos clientes societários e fiscais.',
      },
      {
        nome: 'Thiago Martins Silveira',
        cargo: 'Especialista em Mídia & Tráfego',
        setor: 'Marketing',
        observacao:
          'Atua na captação de clientes para campanhas digitais e marketing de performance.',
      },
      {
        nome: 'Patrícia Souza Brandão',
        cargo: 'Agente de Registro de Certificação',
        setor: 'Certificado Digital',
        observacao: 'Emissão e renovação de certificados e-CNPJ e e-CPF para empresas parceiras.',
      },
      {
        nome: 'Rafael Albuquerque Lima',
        cargo: 'Instrutor e Palestrante Corporativo',
        setor: 'Cursos e Treinamentos',
        observacao: 'Instrutor de liderança e oratória empresarial para turmas in-company.',
      },
    ]

    const colaboradorRecordMap = {}
    for (let i = 0; i < colaboradoresIniciais.length; i++) {
      const c = colaboradoresIniciais[i]
      try {
        const existing = app.findFirstRecordByData('colaboradores', 'nome', c.nome)
        colaboradorRecordMap[c.nome] = existing.id
      } catch (_) {
        const rec = new Record(colaboradores)
        rec.set('nome', c.nome)
        rec.set('cargo', c.cargo)
        rec.set('setor', c.setor)
        rec.set('observacao', c.observacao)
        app.save(rec)
        colaboradorRecordMap[c.nome] = rec.id
      }
    }

    // 4. Seed de Comissões de Exemplo (idempotente)
    const comissoesIniciais = [
      {
        colaboradorNome: 'Lucas Gabriel Pinheiro',
        tipo: 'Venda de Curso',
        valor_venda: 2400.0,
        percentual: 10,
        valor_comissao: 240.0,
        data: '2026-09-05 12:00:00.000Z',
        observacao: 'Matrícula de aluno no Curso de Inglês Executivo - Turma de Sábado.',
      },
      {
        colaboradorNome: 'Lucas Gabriel Pinheiro',
        tipo: 'Venda de Treinamento',
        valor_venda: 3500.0,
        percentual: 8,
        valor_comissao: 280.0,
        data: '2026-09-12 12:00:00.000Z',
        observacao: 'Treinamento in-company de Gestão e Negócios para empresa parceira.',
      },
      {
        colaboradorNome: 'Camila Fernandes Rocha',
        tipo: 'Venda de Serviço Contábil',
        valor_venda: 4800.0,
        percentual: 15,
        valor_comissao: 720.0,
        data: '2026-09-08 12:00:00.000Z',
        observacao: 'Fechamento de contrato anual de assessoria fiscal com Beta Engenharia.',
      },
      {
        colaboradorNome: 'Camila Fernandes Rocha',
        tipo: 'Indicação de Cliente',
        valor_venda: 1800.0,
        percentual: null,
        valor_comissao: 250.0,
        data: '2026-09-18 12:00:00.000Z',
        observacao: 'Bônus fixo por indicação de cliente para abertura de filial em Brasília.',
      },
      {
        colaboradorNome: 'Thiago Martins Silveira',
        tipo: 'Indicação de Cliente',
        valor_venda: 3000.0,
        percentual: 10,
        valor_comissao: 300.0,
        data: '2026-09-15 12:00:00.000Z',
        observacao: 'Indicação de nova conta de consultoria e gestão de tráfego para curso.',
      },
      {
        colaboradorNome: 'Patrícia Souza Brandão',
        tipo: 'Indicação de Cliente',
        valor_venda: 1500.0,
        percentual: 10,
        valor_comissao: 150.0,
        data: '2026-09-10 12:00:00.000Z',
        observacao: 'Lote de 5 certificados digitais e-CNPJ emitidos para parceiros contábeis.',
      },
      {
        colaboradorNome: 'Rafael Albuquerque Lima',
        tipo: 'Venda de Treinamento',
        valor_venda: 5000.0,
        percentual: 12,
        valor_comissao: 600.0,
        data: '2026-09-20 12:00:00.000Z',
        observacao: 'Palestra sobre Empreendedorismo e Liderança Corporativa.',
      },
    ]

    for (let i = 0; i < comissoesIniciais.length; i++) {
      const com = comissoesIniciais[i]
      const colabId = colaboradorRecordMap[com.colaboradorNome]
      if (!colabId) continue

      // Verificar se já existe comissão com mesmo colaborador, data e valor_venda
      try {
        const existFilter =
          "colaborador = '" +
          colabId +
          "' && data = '" +
          com.data +
          "' && valor_venda = " +
          com.valor_venda
        const existing = app.findRecordsByFilter('comissoes', existFilter, '', 1, 0)
        if (existing && existing.length > 0) {
          continue
        }
      } catch (_) {}

      const rec = new Record(comissoes)
      rec.set('colaborador', colabId)
      rec.set('tipo', com.tipo)
      rec.set('valor_venda', com.valor_venda)
      if (com.percentual !== null && com.percentual !== undefined) {
        rec.set('percentual', com.percentual)
      }
      rec.set('valor_comissao', com.valor_comissao)
      rec.set('data', com.data)
      rec.set('observacao', com.observacao)
      app.save(rec)
    }
  },
  (app) => {
    try {
      const comissoes = app.findCollectionByNameOrId('comissoes')
      app.delete(comissoes)
    } catch (_) {}

    try {
      const colaboradores = app.findCollectionByNameOrId('colaboradores')
      app.delete(colaboradores)
    } catch (_) {}
  },
)
