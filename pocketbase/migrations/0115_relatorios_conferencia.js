/// <reference lib="dom" />
/**
 * 0115 — Relatório de Conferência Cadastral e Contratual.
 *
 * Coleção aditiva `relatorios_conferencia` para registrar cada execução do relatório
 * (filtros aplicados, totalizadores e inconsistências encontradas), permitindo auditoria
 * e histórico sem tocar em nenhuma coleção existente. Matrículas e alunos permanecem intactos.
 */
migrate(
  (app) => {
    let col
    try {
      col = app.findCollectionByNameOrId('relatorios_conferencia')
    } catch {
      col = null
    }

    if (!col) {
      const colNova = new Collection({
        name: 'relatorios_conferencia',
        type: 'base',
        listRule: '@request.auth.id != ""',
        viewRule: '@request.auth.id != ""',
        createRule: '@request.auth.id != ""',
        updateRule: '@request.auth.id != ""',
        deleteRule: null,
        fields: [
          new TextField({ name: 'periodo_inicio', required: false }),
          new TextField({ name: 'periodo_fim', required: false }),
          new TextField({ name: 'turma_id' }),
          new TextField({ name: 'turma_nome' }),
          new TextField({ name: 'filtro_situacao' }),
          new TextField({ name: 'filtro_condicao' }),
          new NumberField({ name: 'total_matriculas' }),
          new NumberField({ name: 'total_inconsistencias' }),
          new NumberField({ name: 'total_sem_documentos' }),
          new JSONField({ name: 'inconsistencias', maxSize: 2000000 }),
          new TextField({ name: 'usuario' }),
          new TextField({ name: 'usuario_email' }),
          new TextField({ name: 'observacao' }),
        ],
      })
      app.save(colNova)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('relatorios_conferencia')
      if (col) app.delete(col)
    } catch {
      // noop
    }
  },
)
