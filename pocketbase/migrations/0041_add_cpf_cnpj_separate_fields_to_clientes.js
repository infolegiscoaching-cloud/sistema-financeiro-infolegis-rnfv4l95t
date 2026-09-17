migrate(
  (app) => {
    const clientesCol = app.findCollectionByNameOrId('clientes')

    // 1. Adicionar campo 'cpf' se não existir
    if (!clientesCol.fields.getByName('cpf')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cpf',
          required: false,
        }),
      )
    }

    // 2. Adicionar campo 'cnpj' se não existir
    if (!clientesCol.fields.getByName('cnpj')) {
      clientesCol.fields.add(
        new TextField({
          name: 'cnpj',
          required: false,
        }),
      )
    }

    app.save(clientesCol)

    // 3. Migrar dados existentes de forma coerente:
    // Se o cliente tem cpf_cnpj preenchido, inspeciona os dígitos limpos:
    // - 14 dígitos (ou tipo == 'pj'): preenche 'cnpj', mantém 'cpf' vazio
    // - 11 dígitos (ou tipo == 'pf'): preenche 'cpf', mantém 'cnpj' vazio
    // Também atualiza o tipo coerentemente caso estivesse inconsistente
    try {
      const records = app.findRecordsByFilter('clientes', "cpf_cnpj != ''", '', 0, 0)
      for (let i = 0; i < records.length; i++) {
        const r = records[i]
        const raw = r.getString('cpf_cnpj') || ''
        const limpo = raw.replace(/\D/g, '')
        const tipoAtual = r.getString('tipo')

        if (limpo.length === 14) {
          r.set('cnpj', raw)
          r.set('cpf', '')
          r.set('tipo', 'pj')
          app.save(r)
        } else if (limpo.length === 11) {
          r.set('cpf', raw)
          r.set('cnpj', '')
          r.set('tipo', 'pf')
          app.save(r)
        } else if (tipoAtual === 'pj') {
          r.set('cnpj', raw)
          r.set('cpf', '')
          app.save(r)
        } else if (tipoAtual === 'pf') {
          r.set('cpf', raw)
          r.set('cnpj', '')
          app.save(r)
        }
      }
    } catch (err) {
      console.log('Aviso ao migrar campos de clientes:', err)
    }
  },
  (app) => {
    try {
      const clientesCol = app.findCollectionByNameOrId('clientes')
      if (clientesCol.fields.getByName('cpf')) {
        clientesCol.fields.removeByName('cpf')
      }
      if (clientesCol.fields.getByName('cnpj')) {
        clientesCol.fields.removeByName('cnpj')
      }
      app.save(clientesCol)
    } catch (_) {}
  },
)
