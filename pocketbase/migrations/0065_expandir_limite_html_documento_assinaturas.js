migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('assinaturas_documentos')

    // 1. html_documento: remover o limite padrão de 5000 caracteres de TextField
    // Configurando max: 10000000 (10MB / 10 milhões de caracteres)
    const htmlField = col.fields.getByName('html_documento')
    if (htmlField) {
      htmlField.max = 10000000
    } else {
      col.fields.add(
        new TextField({
          name: 'html_documento',
          required: false,
          max: 10000000,
        }),
      )
    }

    // 2. assinatura_imagem: assinatura gráfica desenhada em base64 (data:image/png;base64,...)
    // Pode facilmente ter dezenas a centenas de KB, superando 5000 caracteres.
    // Configurando max: 5000000 (5MB / 5 milhões de caracteres)
    const imgField = col.fields.getByName('assinatura_imagem')
    if (imgField) {
      imgField.max = 5000000
    } else {
      col.fields.add(
        new TextField({
          name: 'assinatura_imagem',
          required: false,
          max: 5000000,
        }),
      )
    }

    // 3. assinatura_user_agent e recusado_motivo: garantir limites seguros e amplos
    const uaField = col.fields.getByName('assinatura_user_agent')
    if (uaField) {
      uaField.max = 10000
    }

    const motivoField = col.fields.getByName('recusado_motivo')
    if (motivoField) {
      motivoField.max = 20000
    }

    // 4. documentos_lista na coleção alunos: verificar se também precisa de margem
    try {
      const alunosCol = app.findCollectionByNameOrId('alunos')
      const docListaField = alunosCol.fields.getByName('documentos_lista')
      if (docListaField) {
        docListaField.max = 50000
        app.save(alunosCol)
      }
    } catch (_) {}

    app.save(col)
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('assinaturas_documentos')
      const htmlField = col.fields.getByName('html_documento')
      if (htmlField) {
        htmlField.max = 5000
      }
      const imgField = col.fields.getByName('assinatura_imagem')
      if (imgField) {
        imgField.max = 5000
      }
      app.save(col)
    } catch (_) {}
  },
)
