/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    // 1. Atualizar a coleção 'alunos' com novos campos cadastrais e de matrícula
    const alunosCol = app.findCollectionByNameOrId('alunos')

    const novosCamposAluno = [
      { name: 'naturalidade', fn: () => new TextField({ name: 'naturalidade', required: false }) },
      { name: 'profissao', fn: () => new TextField({ name: 'profissao', required: false }) },
      {
        name: 'data_nascimento',
        fn: () => new DateField({ name: 'data_nascimento', required: false }),
      },
      { name: 'estado_civil', fn: () => new TextField({ name: 'estado_civil', required: false }) },
      {
        name: 'menor_ou_dependente',
        fn: () => new BoolField({ name: 'menor_ou_dependente', required: false }),
      },
      {
        name: 'nome_responsavel',
        fn: () => new TextField({ name: 'nome_responsavel', required: false }),
      },
      {
        name: 'cpf_responsavel',
        fn: () => new TextField({ name: 'cpf_responsavel', required: false }),
      },
      {
        name: 'rg_responsavel',
        fn: () => new TextField({ name: 'rg_responsavel', required: false }),
      },
      // Campos de taxa/pagamento separado da matrícula
      {
        name: 'valor_matricula',
        fn: () => new NumberField({ name: 'valor_matricula', required: false }),
      },
      {
        name: 'meio_pagamento_matricula',
        fn: () =>
          new SelectField({
            name: 'meio_pagamento_matricula',
            required: false,
            values: ['pix', 'dinheiro', 'debito', 'cartao', 'boleto'],
          }),
      },
      {
        name: 'data_pagamento_matricula',
        fn: () => new DateField({ name: 'data_pagamento_matricula', required: false }),
      },
      {
        name: 'matricula_paga',
        fn: () => new BoolField({ name: 'matricula_paga', required: false }),
      },
      // Configuração personalizada do boleto
      {
        name: 'numero_inicial_boleto',
        fn: () => new TextField({ name: 'numero_inicial_boleto', required: false }),
      },
    ]

    for (const item of novosCamposAluno) {
      if (!alunosCol.fields.getByName(item.name)) {
        alunosCol.fields.add(item.fn())
      }
    }
    app.save(alunosCol)

    // 2. Atualizar 'contas_receber' com identificador_titulo
    const crCol = app.findCollectionByNameOrId('contas_receber')
    if (!crCol.fields.getByName('identificador_titulo')) {
      crCol.fields.add(new TextField({ name: 'identificador_titulo', required: false }))
      app.save(crCol)
    }

    // 3. Atualizar 'configuracoes_emitente' com campo nomenclaturas_boletos_cursos (JSON texto)
    const cfgCol = app.findCollectionByNameOrId('configuracoes_emitente')
    if (!cfgCol.fields.getByName('nomenclaturas_boletos_cursos')) {
      cfgCol.fields.add(new TextField({ name: 'nomenclaturas_boletos_cursos', required: false }))
      app.save(cfgCol)
    }

    // Definir valores padrão de nomenclatura no registro existente
    try {
      const records = app.findRecordsByFilter('configuracoes_emitente', '', '', 1, 0)
      if (records && records.length > 0) {
        const rec = records[0]
        const atual = rec.get('nomenclaturas_boletos_cursos')
        if (!atual || atual === '') {
          const padrao = JSON.stringify({
            'Curso de Inglês': 'INGLES',
            'Curso de Informática': 'INFO',
            'Assistente Administrativo': 'ADM',
            'Serviços Contábeis': 'CONT',
            Marketing: 'MKT',
            Negociação: 'RENEG',
            'Empreendedorismo e Negócios': 'RENEG',
            Treinamentos: 'TREIN',
            Palestras: 'PALEST',
          })
          rec.set('nomenclaturas_boletos_cursos', padrao)
          app.save(rec)
        }
      }
    } catch (err) {
      console.log('Aviso ao atualizar seed de nomenclaturas: ' + err)
    }
  },
  (app) => {
    try {
      const alunosCol = app.findCollectionByNameOrId('alunos')
      const campos = [
        'naturalidade',
        'profissao',
        'data_nascimento',
        'estado_civil',
        'menor_ou_dependente',
        'nome_responsavel',
        'cpf_responsavel',
        'rg_responsavel',
        'valor_matricula',
        'meio_pagamento_matricula',
        'data_pagamento_matricula',
        'matricula_paga',
        'numero_inicial_boleto',
      ]
      for (const name of campos) {
        if (alunosCol.fields.getByName(name)) {
          alunosCol.fields.removeByName(name)
        }
      }
      app.save(alunosCol)
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('identificador_titulo')) {
        crCol.fields.removeByName('identificador_titulo')
        app.save(crCol)
      }
    } catch (_) {}

    try {
      const cfgCol = app.findCollectionByNameOrId('configuracoes_emitente')
      if (cfgCol.fields.getByName('nomenclaturas_boletos_cursos')) {
        cfgCol.fields.removeByName('nomenclaturas_boletos_cursos')
        app.save(cfgCol)
      }
    } catch (_) {}
  },
)
