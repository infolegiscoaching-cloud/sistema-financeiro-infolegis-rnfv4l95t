migrate(
  (app) => {
    const configCol = app.findCollectionByNameOrId('configuracoes_emitente')

    if (!configCol.fields.getByName('telefone_atendimento')) {
      configCol.fields.add(
        new TextField({
          name: 'telefone_atendimento',
          required: false,
        }),
      )
    }

    if (!configCol.fields.getByName('telefone_financeiro')) {
      configCol.fields.add(
        new TextField({
          name: 'telefone_financeiro',
          required: false,
        }),
      )
    }

    app.save(configCol)

    // Atualizar todos os registros existentes com os telefones padrão definidos pelo usuário:
    // Atendimento e vendas: 6798554802
    // Financeiro: 67999329516
    const records = app.findRecordsByFilter('configuracoes_emitente', '', '', 100, 0)
    for (let i = 0; i < records.length; i++) {
      const rec = records[i]
      if (!rec.getString('telefone_atendimento')) {
        rec.set('telefone_atendimento', '6798554802')
      }
      if (!rec.getString('telefone_financeiro')) {
        rec.set('telefone_financeiro', '67999329516')
      }
      app.save(rec)
    }

    // Se nenhum registro existir ainda, cria o primeiro registro com os padrões
    if (records.length === 0) {
      const novo = new Record(configCol)
      novo.set('nome_fantasia', 'INFOLEGIS')
      novo.set('razao_social', 'Cleiton da Silva Frutuoso')
      novo.set('cnpj', '22.587.394/0001-69')
      novo.set(
        'endereco',
        'Rua Mato Grosso, 199, Loteamento Porto Seguro, Sidrolândia - MS, CEP 79.170-000',
      )
      novo.set('cidade_uf', 'Sidrolândia - MS')
      novo.set('cep', '79.170-000')
      novo.set('email', 'infolegis.contabil@gmail.com')
      novo.set('telefone_atendimento', '6798554802')
      novo.set('telefone_financeiro', '67999329516')
      novo.set('telefone', '67999329516')
      novo.set('telefone2', '6798554802')
      app.save(novo)
    }
  },
  (app) => {
    try {
      const configCol = app.findCollectionByNameOrId('configuracoes_emitente')
      if (configCol.fields.getByName('telefone_atendimento')) {
        configCol.fields.removeByName('telefone_atendimento')
      }
      if (configCol.fields.getByName('telefone_financeiro')) {
        configCol.fields.removeByName('telefone_financeiro')
      }
      app.save(configCol)
    } catch (_) {}
  },
)
