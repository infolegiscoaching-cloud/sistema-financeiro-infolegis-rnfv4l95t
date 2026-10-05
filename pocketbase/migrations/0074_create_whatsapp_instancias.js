migrate(
  (app) => {
    // Coleção de instâncias WhatsApp (Evolution API) cadastráveis pela tela
    const col = new Collection({
      name: 'whatsapp_instancias',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true, min: 2, max: 60 },
        { name: 'numero', type: 'text', required: false, max: 20 },
        { name: 'setor', type: 'text', required: false, max: 60 },
        {
          name: 'finalidade',
          type: 'select',
          required: true,
          values: ['cobranca', 'atendimento', 'vendas', 'outro'],
          maxSelect: 1,
        },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['desconectada', 'connecting', 'conectada', 'erro'],
          maxSelect: 1,
        },
        { name: 'padrao_cobranca', type: 'bool', required: false },
        { name: 'observacao', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_wa_inst_nome ON whatsapp_instancias (nome)',
        'CREATE INDEX idx_wa_inst_status ON whatsapp_instancias (status)',
      ],
    })
    app.save(col)

    // Seed: registra a instância já existente (infolegis) como padrão de cobrança
    let existe = null
    try {
      existe = app.findFirstRecordByFilter('whatsapp_instancias', "nome = 'infolegis'")
    } catch (_) {}
    if (!existe) {
      const rec = new Record(col)
      rec.set('nome', 'infolegis')
      rec.set('numero', '5567999915464')
      rec.set('setor', 'Financeiro')
      rec.set('finalidade', 'cobranca')
      rec.set('status', 'conectada')
      rec.set('padrao_cobranca', true)
      rec.set('observacao', 'Instância principal criada na VPS (api.infolegis.net).')
      app.save(rec)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('whatsapp_instancias')
      app.delete(col)
    } catch (_) {}
  },
)
