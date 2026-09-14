migrate(
  (app) => {
    // 1. Atualizar coleção clientes com campos opcionais: whatsapp, cidade, estado, cep
    const clientesCol = app.findCollectionByNameOrId('clientes')
    if (!clientesCol.fields.getByName('whatsapp')) {
      clientesCol.fields.add(
        new TextField({
          name: 'whatsapp',
          required: false,
        }),
      )
    }
    if (!clientesCol.fields.getByName('cidade')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cidade',
          required: false,
        }),
      )
    }
    if (!clientesCol.fields.getByName('estado')) {
      clientesCol.fields.add(
        new TextField({
          name: 'estado',
          required: false,
        }),
      )
    }
    if (!clientesCol.fields.getByName('cep')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cep',
          required: false,
        }),
      )
    }
    app.save(clientesCol)

    // 2. Atualizar coleção fornecedores com campos opcionais: whatsapp, cidade, estado, cep
    const fornecedoresCol = app.findCollectionByNameOrId('fornecedores')
    if (!fornecedoresCol.fields.getByName('whatsapp')) {
      fornecedoresCol.fields.add(
        new TextField({
          name: 'whatsapp',
          required: false,
        }),
      )
    }
    if (!fornecedoresCol.fields.getByName('cidade')) {
      fornecedoresCol.fields.add(
        new TextField({
          name: 'cidade',
          required: false,
        }),
      )
    }
    if (!fornecedoresCol.fields.getByName('estado')) {
      fornecedoresCol.fields.add(
        new TextField({
          name: 'estado',
          required: false,
        }),
      )
    }
    if (!fornecedoresCol.fields.getByName('cep')) {
      fornecedoresCol.fields.add(
        new TextField({
          name: 'cep',
          required: false,
        }),
      )
    }
    app.save(fornecedoresCol)

    // 3. Adicionar campo opcional centro_custo e forma_pagamento em contas_pagar e contas_receber se não existirem
    const cpCol = app.findCollectionByNameOrId('contas_pagar')
    if (!cpCol.fields.getByName('centro_custo')) {
      cpCol.fields.add(
        new TextField({
          name: 'centro_custo',
          required: false,
        }),
      )
    }
    if (!cpCol.fields.getByName('forma_pagamento')) {
      cpCol.fields.add(
        new TextField({
          name: 'forma_pagamento',
          required: false,
        }),
      )
    }
    if (!cpCol.fields.getByName('observacao')) {
      cpCol.fields.add(
        new TextField({
          name: 'observacao',
          required: false,
        }),
      )
    }
    app.save(cpCol)

    const crCol = app.findCollectionByNameOrId('contas_receber')
    if (!crCol.fields.getByName('centro_custo')) {
      crCol.fields.add(
        new TextField({
          name: 'centro_custo',
          required: false,
        }),
      )
    }
    if (!crCol.fields.getByName('forma_pagamento')) {
      crCol.fields.add(
        new TextField({
          name: 'forma_pagamento',
          required: false,
        }),
      )
    }
    if (!crCol.fields.getByName('observacao')) {
      crCol.fields.add(
        new TextField({
          name: 'observacao',
          required: false,
        }),
      )
    }
    app.save(crCol)
  },
  (app) => {
    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      if (clientesCol.fields.getByName('whatsapp')) clientesCol.fields.removeByName('whatsapp')
      if (clientesCol.fields.getByName('cidade')) clientesCol.fields.removeByName('cidade')
      if (clientesCol.fields.getByName('estado')) clientesCol.fields.removeByName('estado')
      if (clientesCol.fields.getByName('cep')) clientesCol.fields.removeByName('cep')
      app.save(clientesCol)
    } catch (_) {}

    try {
      const fornecedoresCol = app.findCollectionByNameOrId('fornecedores')
      if (fornecedoresCol.fields.getByName('whatsapp'))
        fornecedoresCol.fields.removeByName('whatsapp')
      if (fornecedoresCol.fields.getByName('cidade')) fornecedoresCol.fields.removeByName('cidade')
      if (fornecedoresCol.fields.getByName('estado')) fornecedoresCol.fields.removeByName('estado')
      if (fornecedoresCol.fields.getByName('cep')) fornecedoresCol.fields.removeByName('cep')
      app.save(fornecedoresCol)
    } catch (_) {}

    try {
      const cpCol = app.findCollectionByNameOrId('contas_pagar')
      if (cpCol.fields.getByName('centro_custo')) cpCol.fields.removeByName('centro_custo')
      if (cpCol.fields.getByName('forma_pagamento')) cpCol.fields.removeByName('forma_pagamento')
      if (cpCol.fields.getByName('observacao')) cpCol.fields.removeByName('observacao')
      app.save(cpCol)
    } catch (_) {}

    try {
      const crCol = app.findCollectionByNameOrId('contas_receber')
      if (crCol.fields.getByName('centro_custo')) crCol.fields.removeByName('centro_custo')
      if (crCol.fields.getByName('forma_pagamento')) crCol.fields.removeByName('forma_pagamento')
      if (crCol.fields.getByName('observacao')) crCol.fields.removeByName('observacao')
      app.save(crCol)
    } catch (_) {}
  },
)
