migrate(
  (app) => {
    // 1. Atualizar registros da tabela configuracoes_emitente:
    // Negociação -> RENEG
    // Empreendedorismo e Negócios -> CEN
    try {
      const cfgs = app.findRecordsByFilter('configuracoes_emitente', '', '-created', 10, 0)
      for (const record of cfgs) {
        const raw = record.get('nomenclaturas_boletos_cursos') || ''
        let json = {}
        try {
          json = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : {}
        } catch (_) {
          json = {}
        }

        let alterado = false

        // Trata formato array ou formato string legado
        if (Array.isArray(json['Empreendedorismo e Negócios'])) {
          json['Empreendedorismo e Negócios'] = ['CEN']
          alterado = true
        } else if (typeof json['Empreendedorismo e Negócios'] === 'string') {
          json['Empreendedorismo e Negócios'] = 'CEN'
          alterado = true
        } else {
          json['Empreendedorismo e Negócios'] = ['CEN']
          alterado = true
        }

        if (Array.isArray(json['Negociação'])) {
          json['Negociação'] = ['RENEG']
          alterado = true
        } else if (typeof json['Negociação'] === 'string') {
          json['Negociação'] = 'RENEG'
          alterado = true
        } else {
          json['Negociação'] = ['RENEG']
          alterado = true
        }

        if (alterado) {
          record.set('nomenclaturas_boletos_cursos', JSON.stringify(json))
          app.save(record)
        }
      }
    } catch (err) {
      console.warn('Erro ao atualizar configuracoes_emitente:', err)
    }

    // 2. Atualizar contas_receber que sejam de 'Empreendedorismo e Negócios'
    // e que possuam numero_documento ou identificador_titulo iniciado por 'RENEG'
    try {
      // Substitui 'RENEG ' por 'CEN ' nas contas de Empreendedorismo e Negócios
      app
        .db()
        .newQuery(`
      UPDATE contas_receber
      SET numero_documento = 'CEN ' || SUBSTR(numero_documento, 7)
      WHERE (curso = 'Empreendedorismo e Negócios' OR origem = 'Empreendedorismo e Negócios')
        AND numero_documento LIKE 'RENEG %'
    `)
        .execute()

      app
        .db()
        .newQuery(`
      UPDATE contas_receber
      SET identificador_titulo = 'CEN ' || SUBSTR(identificador_titulo, 7)
      WHERE (curso = 'Empreendedorismo e Negócios' OR origem = 'Empreendedorismo e Negócios')
        AND identificador_titulo LIKE 'RENEG %'
    `)
        .execute()

      // Caso haja registros com 'RENEG-'
      app
        .db()
        .newQuery(`
      UPDATE contas_receber
      SET numero_documento = 'CEN-' || SUBSTR(numero_documento, 7)
      WHERE (curso = 'Empreendedorismo e Negócios' OR origem = 'Empreendedorismo e Negócios')
        AND numero_documento LIKE 'RENEG-%'
    `)
        .execute()

      app
        .db()
        .newQuery(`
      UPDATE contas_receber
      SET identificador_titulo = 'CEN-' || SUBSTR(identificador_titulo, 7)
      WHERE (curso = 'Empreendedorismo e Negócios' OR origem = 'Empreendedorismo e Negócios')
        AND identificador_titulo LIKE 'RENEG-%'
    `)
        .execute()
    } catch (err) {
      console.warn('Erro ao atualizar contas_receber de Empreendedorismo e Negócios:', err)
    }
  },
  (app) => {
    // Rollback opcional
    try {
      app
        .db()
        .newQuery(`
      UPDATE contas_receber
      SET numero_documento = 'RENEG ' || SUBSTR(numero_documento, 5)
      WHERE (curso = 'Empreendedorismo e Negócios' OR origem = 'Empreendedorismo e Negócios')
        AND numero_documento LIKE 'CEN %'
    `)
        .execute()
    } catch (_) {}
  },
)
