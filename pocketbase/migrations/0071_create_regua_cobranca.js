migrate(
  (app) => {
    // 1. Consentimento LGPD de cobrança por WhatsApp em devedores
    const devedoresCol = app.findCollectionByNameOrId('devedores')
    if (!devedoresCol.fields.getByName('consentimento_whatsapp')) {
      devedoresCol.fields.add(new BoolField({ name: 'consentimento_whatsapp', required: false }))
      app.save(devedoresCol)
    }

    // 2. Coleção da Régua de Cobrança (estado por devedor)
    const regua = new Collection({
      name: 'regua_cobranca',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'devedor',
          type: 'relation',
          required: false,
          collectionId: devedoresCol.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'etapa',
          type: 'select',
          required: true,
          values: [
            'pre_vencimento',
            'vencimento',
            'pos_vencimento',
            'proposta_acordo',
            'concluida',
            'pausada',
          ],
          maxSelect: 1,
        },
        {
          name: 'canal',
          type: 'select',
          required: true,
          values: ['WhatsApp', 'E-mail', 'Ligação', 'Nenhum'],
          maxSelect: 1,
        },
        { name: 'proxima_data', type: 'date', required: false },
        { name: 'ultima_execucao', type: 'date', required: false },
        { name: 'contatos_enviados', type: 'number', required: false },
        { name: 'ativo', type: 'bool', required: false },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_regua_devedor ON regua_cobranca (devedor)',
        'CREATE INDEX idx_regua_etapa ON regua_cobranca (etapa)',
        'CREATE INDEX idx_regua_ultima ON regua_cobranca (ultima_execucao)',
        'CREATE INDEX idx_regua_ativo ON regua_cobranca (ativo)',
      ],
    })
    app.save(regua)

    // 3. Seed: cria registro inicial para cada devedor com saldo em aberto
    const hojeIso = new Date().toISOString().slice(0, 10)
    let devedores = []
    try {
      devedores = app.findRecordsByFilter(
        'devedores',
        'status = "Em aberto" || status = "Em atraso" || status = "Negociando"',
        '-valor_em_aberto',
        5000,
        0,
      )
    } catch (_) {}

    for (let i = 0; i < devedores.length; i++) {
      const d = devedores[i]
      if ((d.getFloat('valor_em_aberto') || 0) <= 0) continue

      let existe = null
      try {
        existe = app.findFirstRecordByFilter('regua_cobranca', 'devedor = "' + d.id + '"')
      } catch (_) {}
      if (existe) continue

      const vencStr = d.getString('data_vencimento')
      const vencIso = vencStr ? vencStr.slice(0, 10) : hojeIso
      let etapa = 'pre_vencimento'
      if (vencIso < hojeIso) {
        const atraso = Math.round(
          (new Date(hojeIso + 'T12:00:00Z').getTime() -
            new Date(vencIso + 'T12:00:00Z').getTime()) /
            86400000,
        )
        if (atraso >= 5) etapa = 'proposta_acordo'
        else if (atraso >= 1) etapa = 'pos_vencimento'
        else etapa = 'vencimento'
      }

      const temWhats = Boolean(d.getString('whatsapp') || d.getString('telefone'))
      const temEmail = Boolean(d.getString('email'))
      const canal = temWhats ? 'WhatsApp' : temEmail ? 'E-mail' : 'Nenhum'

      const rec = new Record(regua)
      rec.set('devedor', d.id)
      rec.set('etapa', etapa)
      rec.set('canal', canal)
      rec.set('contatos_enviados', 0)
      rec.set('ativo', true)
      rec.set('observacao', 'Registro inicial criado pela migração da régua de cobrança.')
      app.save(rec)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('regua_cobranca')
      app.delete(col)
    } catch (_) {}
    try {
      const devedoresCol = app.findCollectionByNameOrId('devedores')
      if (devedoresCol.fields.getByName('consentimento_whatsapp')) {
        devedoresCol.fields.removeByName('consentimento_whatsapp')
        app.save(devedoresCol)
      }
    } catch (_) {}
  },
)
