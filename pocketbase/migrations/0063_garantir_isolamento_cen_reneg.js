migrate(
  (app) => {
    // 1. Garantir que todas as linhas de configuracoes_emitente tenham:
    // "Empreendedorismo e Negócios": ["CEN"] (ou "CEN")
    // "Negociação": ["RENEG"] (ou "RENEG")
    // e remover qualquer confusão onde uma tenha a sigla da outra.
    try {
      const cfgs = app.findRecordsByFilter('configuracoes_emitente', '', '-created', 50, 0)
      for (const record of cfgs) {
        const raw = record.get('nomenclaturas_boletos_cursos') || ''
        let json = {}
        try {
          json = typeof raw === 'string' && raw.trim() ? JSON.parse(raw) : {}
        } catch (_) {
          json = {}
        }

        let alterado = false

        // Normalização estrita para Empreendedorismo e Negócios
        if (Array.isArray(json['Empreendedorismo e Negócios'])) {
          const filtradas = json['Empreendedorismo e Negócios'].filter((s) => s !== 'RENEG')
          if (!filtradas.includes('CEN')) filtradas.unshift('CEN')
          json['Empreendedorismo e Negócios'] = filtradas
          alterado = true
        } else {
          json['Empreendedorismo e Negócios'] = ['CEN']
          alterado = true
        }

        // Normalização estrita para Negociação
        if (Array.isArray(json['Negociação'])) {
          const filtradas = json['Negociação'].filter((s) => s !== 'CEN')
          if (!filtradas.includes('RENEG')) filtradas.unshift('RENEG')
          json['Negociação'] = filtradas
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
      console.warn('Erro ao atualizar configuracoes_emitente na migração 0063:', err)
    }

    // 2. Corrigir quaisquer registros em contas_receber de Empreendedorismo e Negócios
    // que porventura ainda estejam gravados com RENEG
    try {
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
      console.warn('Erro ao atualizar contas_receber na migração 0063:', err)
    }
  },
  (app) => {
    // Reversão não necessária / defensiva
  },
)
