migrate(
  (app) => {
    // 1. Criar coleção configuracoes_emitente
    const col = new Collection({
      name: 'configuracoes_emitente',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome_fantasia', type: 'text', required: true },
        { name: 'razao_social', type: 'text', required: true },
        { name: 'cnpj', type: 'text', required: true },
        { name: 'endereco', type: 'text', required: false },
        { name: 'telefone', type: 'text', required: false },
        { name: 'telefone2', type: 'text', required: false },
        { name: 'email', type: 'text', required: false },
        { name: 'cidade_uf', type: 'text', required: false },
        { name: 'cep', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [],
    })
    app.save(col)

    // 2. Seed idempotente com os dados oficiais atuais do emitente
    try {
      const records = app.findRecordsByFilter('configuracoes_emitente', '', '', 1, 0)
      if (records && records.length > 0) {
        return
      }
    } catch (_) {}

    try {
      const record = new Record(col)
      record.set('nome_fantasia', 'INFOLEGIS')
      record.set('razao_social', 'Cleiton da Silva Frutuoso')
      record.set('cnpj', '22.587.394/0001-69')
      record.set(
        'endereco',
        'Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000',
      )
      record.set('telefone', '67 3272-5750')
      record.set('telefone2', '67 9951-8883')
      record.set('email', 'infolegis.contabil@gmail.com')
      record.set('cidade_uf', 'Sidrolândia - MS')
      record.set('cep', '79.170-000')
      app.save(record)
    } catch (err) {
      console.log('Aviso ao criar seed de configuracoes_emitente: ' + err)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('configuracoes_emitente')
      app.delete(col)
    } catch (_) {}
  },
)
