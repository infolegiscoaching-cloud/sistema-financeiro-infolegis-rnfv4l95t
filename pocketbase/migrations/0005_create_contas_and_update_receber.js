migrate(
  (app) => {
    // 1. Criar coleção contas (contas bancárias e caixa)
    const contas = new Collection({
      name: 'contas',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        { name: 'instituicao', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          required: false,
          values: ['banco', 'caixa'],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_contas_nome ON contas (nome)',
        'CREATE INDEX idx_contas_instituicao ON contas (instituicao)',
      ],
    })
    app.save(contas)

    // 2. Criar seed de contas realistas
    const contasIniciais = [
      {
        nome: 'Caixa da Empresa (Dinheiro Físico)',
        instituicao: 'Caixa Interno',
        tipo: 'caixa',
        observacao:
          'Controle de numerário em espécie para despesas e recebimentos imediatos no balcão.',
      },
      {
        nome: 'Banco do Brasil — Conta Corrente',
        instituicao: 'Banco do Brasil',
        tipo: 'banco',
        observacao: 'Agência 1234-5, CC 98765-4. Conta principal para emissão de boletos e folha.',
      },
      {
        nome: 'Nubank PJ',
        instituicao: 'Nubank',
        tipo: 'banco',
        observacao:
          'Conta digital para recebimentos via PIX e pagamentos de fornecedores de tecnologia.',
      },
      {
        nome: 'Itaú Empresas',
        instituicao: 'Itaú Unibanco',
        tipo: 'banco',
        observacao:
          'Agência 4321, CC 54321-0. Conta para recebimento de cartões e operações corporativas.',
      },
    ]

    const contaRecordMap = {}
    for (let i = 0; i < contasIniciais.length; i++) {
      const c = contasIniciais[i]
      try {
        const existing = app.findFirstRecordByData('contas', 'nome', c.nome)
        contaRecordMap[c.nome] = existing.id
      } catch (_) {
        const rec = new Record(contas)
        rec.set('nome', c.nome)
        rec.set('instituicao', c.instituicao)
        rec.set('tipo', c.tipo)
        rec.set('observacao', c.observacao)
        app.save(rec)
        contaRecordMap[c.nome] = rec.id
      }
    }

    // 3. Atualizar contas_receber com novos campos:
    // - curso (select condicional para setor cursos_treinamentos)
    // - tipo_pagamento (select: pix, cartao, dinheiro, boleto, transferencia)
    // - conta (relation com contas)
    // - status (select: pendente, recebido)
    // - data_recebimento (date)
    const crCol = app.findCollectionByNameOrId('contas_receber')
    const contasId = contas.id

    if (!crCol.fields.getByName('curso')) {
      crCol.fields.add(
        new SelectField({
          name: 'curso',
          values: [
            'Curso de Inglês',
            'Curso de Informática',
            'Empreendedorismo e Negócios',
            'Assistente Administrativo',
            'Treinamentos',
            'Palestras',
          ],
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!crCol.fields.getByName('tipo_pagamento')) {
      crCol.fields.add(
        new SelectField({
          name: 'tipo_pagamento',
          values: ['pix', 'cartao', 'dinheiro', 'boleto', 'transferencia'],
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!crCol.fields.getByName('conta')) {
      crCol.fields.add(
        new RelationField({
          name: 'conta',
          collectionId: contasId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!crCol.fields.getByName('status')) {
      crCol.fields.add(
        new SelectField({
          name: 'status',
          values: ['pendente', 'recebido'],
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!crCol.fields.getByName('data_recebimento')) {
      crCol.fields.add(
        new DateField({
          name: 'data_recebimento',
          required: false,
        }),
      )
    }

    app.save(crCol)

    // Adicionar índice para status e conta
    try {
      crCol.addIndex('idx_contas_receber_status', false, 'status', '')
      crCol.addIndex('idx_contas_receber_conta', false, 'conta', '')
      app.save(crCol)
    } catch (_) {}

    // 4. Migrar registros existentes em contas_receber com valores sensíveis
    try {
      const defaultBancoId =
        contaRecordMap['Nubank PJ'] || contaRecordMap['Banco do Brasil — Conta Corrente']
      const defaultItauId = contaRecordMap['Itaú Empresas'] || defaultBancoId
      const defaultCaixaId = contaRecordMap['Caixa da Empresa (Dinheiro Físico)'] || defaultBancoId

      const recordsReceber = app.findRecordsByFilter('contas_receber', '', 'created', 100, 0)
      for (let i = 0; i < recordsReceber.length; i++) {
        const r = recordsReceber[i]
        let changed = false

        // Status padrão
        if (!r.getString('status')) {
          // Marcar os 6 primeiros como recebido, demais pendentes
          const novoStatus = i < 6 ? 'recebido' : 'pendente'
          r.set('status', novoStatus)
          if (novoStatus === 'recebido' && !r.getString('data_recebimento')) {
            r.set('data_recebimento', r.getString('data_vencimento') || '2026-09-10 12:00:00.000Z')
          }
          changed = true
        }

        // Tipo pagamento padrão
        if (!r.getString('tipo_pagamento')) {
          const tipos = ['pix', 'boleto', 'cartao', 'transferencia', 'dinheiro']
          r.set('tipo_pagamento', tipos[i % tipos.length])
          changed = true
        }

        // Conta padrão
        if (!r.getString('conta')) {
          const tipoPag = r.getString('tipo_pagamento')
          if (tipoPag === 'dinheiro') {
            r.set('conta', defaultCaixaId)
          } else if (tipoPag === 'cartao') {
            r.set('conta', defaultItauId)
          } else {
            r.set('conta', defaultBancoId)
          }
          changed = true
        }

        // Curso quando setor for cursos_treinamentos
        if (r.getString('setor') === 'cursos_treinamentos' && !r.getString('curso')) {
          const origem = r.getString('origem')
          const cursosValidos = [
            'Curso de Inglês',
            'Curso de Informática',
            'Empreendedorismo e Negócios',
            'Assistente Administrativo',
            'Treinamentos',
            'Palestras',
          ]
          if (cursosValidos.indexOf(origem) !== -1) {
            r.set('curso', origem)
          } else {
            r.set('curso', 'Treinamentos')
          }
          changed = true
        }

        if (changed) {
          app.save(r)
        }
      }
    } catch (err) {
      console.log('Aviso ao migrar campos de contas_receber: ' + err)
    }
  },
  (app) => {
    // Reverter campos de contas_receber
    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('curso')) crCol.fields.removeByName('curso')
      if (crCol.fields.getByName('tipo_pagamento')) crCol.fields.removeByName('tipo_pagamento')
      if (crCol.fields.getByName('conta')) crCol.fields.removeByName('conta')
      if (crCol.fields.getByName('status')) crCol.fields.removeByName('status')
      if (crCol.fields.getByName('data_recebimento')) crCol.fields.removeByName('data_recebimento')
      app.save(crCol)
    } catch (_) {}

    // Reverter coleção contas
    try {
      const contasCol = app.findCollectionByNameOrId('contas')
      app.delete(contasCol)
    } catch (_) {}
  },
)
