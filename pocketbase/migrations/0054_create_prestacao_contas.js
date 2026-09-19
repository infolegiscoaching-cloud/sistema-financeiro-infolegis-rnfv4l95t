migrate(
  (app) => {
    // 1. Coleção prestacao_contas_parceiros
    const parceirosCol = new Collection({
      name: 'prestacao_contas_parceiros',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'percentual', type: 'number', required: true, min: 0, max: 100 },
        {
          name: 'base_calculo',
          type: 'select',
          required: true,
          values: ['lucro', 'receita'],
          maxSelect: 1,
        },
        { name: 'setores', type: 'json' },
        { name: 'subsetores', type: 'json' },
        { name: 'ativo', type: 'bool' },
        { name: 'observacao', type: 'text' },
        { name: 'chave_identificador', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_pc_parceiros_nome ON prestacao_contas_parceiros (nome)',
        'CREATE INDEX idx_pc_parceiros_base ON prestacao_contas_parceiros (base_calculo)',
      ],
    })
    app.save(parceirosCol)

    // 2. Coleção prestacao_contas_fechamentos
    const fechamentosCol = new Collection({
      name: 'prestacao_contas_fechamentos',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'mes_referencia', type: 'text', required: true }, // ex: "2026-09"
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['confirmado', 'estornado'],
          maxSelect: 1,
        },
        { name: 'data_fechamento', type: 'date', required: true },
        { name: 'data_vencimento_padrao', type: 'date' },
        { name: 'itens_detalhamento', type: 'json' },
        { name: 'total_repasse', type: 'number' },
        { name: 'total_receitas_apuradas', type: 'number' },
        { name: 'total_despesas_apuradas', type: 'number' },
        { name: 'total_lucro_apurado', type: 'number' },
        { name: 'observacao', type: 'text' },
        { name: 'contas_pagar_geradas_ids', type: 'json' },
        {
          name: 'fechado_por',
          type: 'relation',
          collectionId: '_pb_users_auth_',
          maxSelect: 1,
        },
        { name: 'fechado_por_nome', type: 'text' },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_pc_fechamentos_mes ON prestacao_contas_fechamentos (mes_referencia)',
        'CREATE INDEX idx_pc_fechamentos_status ON prestacao_contas_fechamentos (status)',
      ],
    })
    app.save(fechamentosCol)

    // 3. Seed dos 2 parceiros iniciais
    // - Adão: 50% do LUCRO dos setores Serviços Contábeis + Certificado Digital
    // - Jael: 30% da RECEITA do setor Cursos e Treinamentos, restrito à origem/subsetor Curso de Inglês
    try {
      const p1 = new Record(parceirosCol)
      p1.set('nome', 'Adão')
      p1.set('percentual', 50)
      p1.set('base_calculo', 'lucro')
      p1.set('setores', ['contabil', 'certificado_digital'])
      p1.set('subsetores', []) // todos os subsetores dos setores contabil e certificado_digital
      p1.set('ativo', true)
      p1.set('chave_identificador', 'adao')
      p1.set(
        'observacao',
        'Repasse de 50% do lucro apurado nos setores Contábil e Certificado Digital.',
      )
      app.save(p1)
    } catch (e1) {
      console.log('Erro ao criar parceiro Adão:', e1)
    }

    try {
      const p2 = new Record(parceirosCol)
      p2.set('nome', 'Jael')
      p2.set('percentual', 30)
      p2.set('base_calculo', 'receita')
      p2.set('setores', ['cursos_treinamentos'])
      p2.set('subsetores', ['Curso de Inglês']) // restrito à origem/subsetor Curso de Inglês
      p2.set('ativo', true)
      p2.set('chave_identificador', 'jael')
      p2.set(
        'observacao',
        'Repasse de 30% da receita total do Curso de Inglês (matrículas e mensalidades, sem dedução de despesas).',
      )
      app.save(p2)
    } catch (e2) {
      console.log('Erro ao criar parceira Jael:', e2)
    }
  },
  (app) => {
    try {
      const f = app.findCollectionByNameOrId('prestacao_contas_fechamentos')
      app.delete(f)
    } catch (_) {}

    try {
      const p = app.findCollectionByNameOrId('prestacao_contas_parceiros')
      app.delete(p)
    } catch (_) {}
  },
)
