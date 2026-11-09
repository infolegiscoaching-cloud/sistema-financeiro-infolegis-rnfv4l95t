/// <reference lib="dom" />
/**
 * 0113 — Geração de documentos em lote por turma e histórico de execuções.
 *
 * 1. Campo JSON `doc_detalhes_gerados` na coleção `alunos` para rastrear detalhadamente
 *    o status de cada documento oficial (ficha, contrato, termo) e a data da última geração.
 * 2. Coleção aditiva `geracoes_documentos_lote` para auditoria e histórico de lotes gerados.
 */
migrate(
  (app) => {
    // 1. Campo adicional na coleção alunos
    const alunosCol = app.findCollectionByNameOrId('alunos')
    if (alunosCol && !alunosCol.fields.getByName('doc_detalhes_gerados')) {
      alunosCol.fields.add(new JSONField({ name: 'doc_detalhes_gerados', maxSize: 2000000 }))
      app.save(alunosCol)
    }

    // 2. Nova coleção para registro de gerações em lote
    let loteCol
    try {
      loteCol = app.findCollectionByNameOrId('geracoes_documentos_lote')
    } catch {
      loteCol = null
    }

    if (!loteCol) {
      const turmasCol = app.findCollectionByNameOrId('turmas')
      const col = new Collection({
        name: 'geracoes_documentos_lote',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != ""',
        updateRule: '@request.auth.id != ""',
        deleteRule: '@request.auth.id != ""',
        fields: [
          new TextField({ name: 'turma_id' }),
          new TextField({ name: 'turma_nome' }),
          new RelationField({
            name: 'turma',
            collectionId: turmasCol ? turmasCol.id : '',
            cascadeDelete: false,
            maxSelect: 1,
          }),
          new NumberField({ name: 'total_alunos' }),
          new NumberField({ name: 'total_documentos' }),
          new NumberField({ name: 'total_sucesso' }),
          new NumberField({ name: 'total_erros' }),
          new JSONField({ name: 'tipos_documentos', maxSize: 500000 }),
          new JSONField({ name: 'detalhes', maxSize: 2000000 }),
          new TextField({ name: 'usuario' }),
          new TextField({ name: 'status' }),
        ],
      })
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('geracoes_documentos_lote')
      if (col) app.delete(col)
    } catch {
      // noop
    }
    try {
      const alunosCol = app.findCollectionByNameOrId('alunos')
      const f = alunosCol?.fields.getByName('doc_detalhes_gerados')
      if (f) {
        alunosCol.fields.remove(f)
        app.save(alunosCol)
      }
    } catch {
      // noop
    }
  },
)
