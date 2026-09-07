migrate(
  (app) => {
    // 1. Criar coleção fornecedores
    const fornecedores = new Collection({
      name: 'fornecedores',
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
        'CREATE INDEX idx_fornecedores_nome ON fornecedores (nome)',
        'CREATE INDEX idx_fornecedores_tipo ON fornecedores (tipo)',
      ],
    })
    app.save(fornecedores)

    // 2. Atualizar contas_pagar com campos: fornecedor (relation), tipo_saida (select), data_pagamento (date)
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    const fornecedoresId = fornecedores.id

    if (!cpCol.fields.getByName('fornecedor')) {
      cpCol.fields.add(
        new RelationField({
          name: 'fornecedor',
          collectionId: fornecedoresId,
          cascadeDelete: false,
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!cpCol.fields.getByName('tipo_saida')) {
      cpCol.fields.add(
        new SelectField({
          name: 'tipo_saida',
          values: ['pagamento', 'adiantamento', 'vale'],
          maxSelect: 1,
          required: false,
        }),
      )
    }

    if (!cpCol.fields.getByName('data_pagamento')) {
      cpCol.fields.add(
        new DateField({
          name: 'data_pagamento',
          required: false,
        }),
      )
    }

    app.save(cpCol)

    // 3. Seed de Fornecedores Iniciais realistas
    const fornecedoresIniciais = [
      {
        nome: 'TechHost Cloud & Infraestrutura Ltda',
        tipo: 'pj',
        cpf_cnpj: '33.456.789/0001-44',
        telefone: '(61) 3201-9988',
        email: 'financeiro@techhost.com.br',
        endereco: 'SIG Quadra 1, Lote 505, Brasília - DF',
        observacao: 'Provedor de hospedagem de servidores e infraestrutura em nuvem.',
      },
      {
        nome: 'Papelaria & Suprimentos Planalto',
        tipo: 'pj',
        cpf_cnpj: '11.222.333/0001-55',
        telefone: '(61) 3344-5566',
        email: 'vendas@papelariaplanalto.com.br',
        endereco: 'SCS Quadra 6, Bloco B, Loja 12, Brasília - DF',
        observacao: 'Fornecedor de material didático, papéis e suprimentos para cursos.',
      },
      {
        nome: 'Agência Criativa Marketing Digital',
        tipo: 'pj',
        cpf_cnpj: '44.555.666/0001-77',
        telefone: '(61) 3789-1122',
        email: 'atendimento@agenciacriativa.com.br',
        endereco: 'Asa Sul, SBS Quadra 2, Edifício Metrópole, Brasília - DF',
        observacao: 'Gestão de tráfego pago, mídia de performance e anúncios patrocinados.',
      },
      {
        nome: 'CertiTrust Autoridade Certificadora',
        tipo: 'pj',
        cpf_cnpj: '55.666.777/0001-88',
        telefone: '(61) 3555-4321',
        email: 'parcerias@certitrust.com.br',
        endereco: 'SRTVN Quadra 701, Conjunto C, Brasília - DF',
        observacao: 'Fornecedor de licenças de software e emissão de certificados digitais.',
      },
      {
        nome: 'Dr. Roberto Mendes Advocacia',
        tipo: 'pf',
        cpf_cnpj: '456.789.123-00',
        telefone: '(61) 98123-4567',
        email: 'roberto.mendes@advogados.com.br',
        endereco: 'Asa Norte, SHCGN 708, Bloco F, Brasília - DF',
        observacao: 'Consultor jurídico especialista em direito tributário e societário.',
      },
    ]

    const fornecedorRecordMap = {}
    for (let i = 0; i < fornecedoresIniciais.length; i++) {
      const f = fornecedoresIniciais[i]
      try {
        const existing = app.findFirstRecordByData('fornecedores', 'nome', f.nome)
        fornecedorRecordMap[f.nome] = existing.id
      } catch (_) {
        const rec = new Record(fornecedores)
        rec.set('nome', f.nome)
        rec.set('tipo', f.tipo)
        rec.set('cpf_cnpj', f.cpf_cnpj)
        rec.set('telefone', f.telefone)
        rec.set('email', f.email)
        rec.set('endereco', f.endereco)
        rec.set('observacao', f.observacao)
        app.save(rec)
        fornecedorRecordMap[f.nome] = rec.id
      }
    }

    // 4. Associar fornecedores e campos de pagamento em contas_pagar existentes
    try {
      const contasExistentes = app.findRecordsByFilter('contas_pagar', '', 'created', 50, 0)
      for (let i = 0; i < contasExistentes.length; i++) {
        const c = contasExistentes[i]
        const desc = c.getString('descricao').toLowerCase()
        let fornecedorId = null

        if (
          desc.includes('marketing') ||
          desc.includes('anúncios') ||
          desc.includes('plataforma')
        ) {
          fornecedorId = fornecedorRecordMap['Agência Criativa Marketing Digital']
        } else if (desc.includes('material') || desc.includes('didático')) {
          fornecedorId = fornecedorRecordMap['Papelaria & Suprimentos Planalto']
        } else if (desc.includes('certificação') || desc.includes('certificado')) {
          fornecedorId = fornecedorRecordMap['CertiTrust Autoridade Certificadora']
        } else if (
          desc.includes('energia') ||
          desc.includes('internet') ||
          desc.includes('aluguel')
        ) {
          fornecedorId = fornecedorRecordMap['TechHost Cloud & Infraestrutura Ltda']
        } else {
          fornecedorId = fornecedorRecordMap['Dr. Roberto Mendes Advocacia']
        }

        if (fornecedorId && !c.getString('fornecedor')) {
          c.set('fornecedor', fornecedorId)
        }

        // Se estiver pago, definir tipo_saida como 'pagamento' e data_pagamento com a data_vencimento
        if (c.getString('status') === 'pago') {
          if (!c.getString('tipo_saida')) {
            c.set('tipo_saida', 'pagamento')
          }
          if (!c.getString('data_pagamento')) {
            const venc = c.getString('data_vencimento')
            c.set('data_pagamento', venc || '2026-09-08 12:00:00.000Z')
          }
        }

        app.save(c)
      }
    } catch (err) {
      console.log('Aviso ao associar fornecedores existentes: ' + err)
    }
  },
  (app) => {
    // Reverter campos em contas_pagar
    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('fornecedor')) {
        cpCol.fields.removeByName('fornecedor')
      }
      if (cpCol.fields.getByName('tipo_saida')) {
        cpCol.fields.removeByName('tipo_saida')
      }
      if (cpCol.fields.getByName('data_pagamento')) {
        cpCol.fields.removeByName('data_pagamento')
      }
      app.save(cpCol)
    } catch (_) {}

    // Reverter coleção fornecedores
    try {
      const fornecedoresCol = app.findCollectionByNameOrId('fornecedores')
      app.delete(fornecedoresCol)
    } catch (_) {}
  },
)
