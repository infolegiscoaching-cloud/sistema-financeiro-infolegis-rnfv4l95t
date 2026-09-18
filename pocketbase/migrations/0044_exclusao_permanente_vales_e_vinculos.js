/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    console.log('[CLEANUP_VALES] Iniciando operação de exclusão permanente de vales e vínculos...')

    // 1. Contagem antes
    let countBefore = 0
    try {
      const existing = app.findRecordsByFilter('vales_adiantamentos', '', 'created', 10000, 0)
      countBefore = existing.length
      console.log('[CLEANUP_VALES] Registros em vales_adiantamentos antes: ' + countBefore)
    } catch (e) {
      console.log('[CLEANUP_VALES] Erro ao contar vales_adiantamentos: ' + e)
    }

    // 2. Limpeza de eventuais vínculos financeiros residuais em contas_pagar e contas_receber
    try {
      app
        .db()
        .newQuery(
          "DELETE FROM contas_pagar WHERE tipo_saida = 'vale' OR tipo_saida = 'adiantamento' OR tipo_lancamento = 'vale_adiantamento' OR (origem_vale IS NOT NULL AND origem_vale != '');",
        )
        .execute()
      console.log('[CLEANUP_VALES] Limpeza concluída em contas_pagar (vínculos de vales)')
    } catch (err) {
      console.log('[CLEANUP_VALES] Aviso em contas_pagar: ' + err)
    }

    try {
      app
        .db()
        .newQuery(
          "DELETE FROM contas_receber WHERE tipo_lancamento = 'estorno_vale' OR (origem_vale IS NOT NULL AND origem_vale != '');",
        )
        .execute()
      console.log('[CLEANUP_VALES] Limpeza concluída em contas_receber (vínculos de vales)')
    } catch (err) {
      console.log('[CLEANUP_VALES] Aviso em contas_receber: ' + err)
    }

    // 3. Exclusão permanente de todos os registros de vales_adiantamentos
    try {
      app.db().newQuery('DELETE FROM vales_adiantamentos;').execute()
      console.log('[CLEANUP_VALES] Registros excluídos permanentemente de vales_adiantamentos.')
    } catch (err) {
      console.log('[CLEANUP_VALES ERROR] Falha ao deletar vales_adiantamentos: ' + err)
      throw err
    }

    // 4. Verificação pós-exclusão
    let countAfter = -1
    try {
      const remaining = app.findRecordsByFilter('vales_adiantamentos', '', '', 10, 0)
      countAfter = remaining.length
      console.log('[CLEANUP_VALES] Registros restantes em vales_adiantamentos: ' + countAfter)
    } catch (e) {
      console.log('[CLEANUP_VALES] Erro na verificação: ' + e)
    }

    // 5. Registrar log de auditoria
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario_nome', 'Admin / Limpeza de Vales')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'EXCLUSAO_PERMANENTE_VALES')
      auditRec.set('area', 'Vales e Adiantamentos / Limpeza')
      auditRec.set(
        'detalhe',
        'Operação de exclusão de vales e vínculos financeiros executada com sucesso. ' +
          'Registros de vales apagados: ' +
          countBefore +
          '. Restantes: ' +
          countAfter +
          '.',
      )
      app.save(auditRec)
    } catch (e) {
      console.log('[CLEANUP_VALES] Erro ao gravar audit_log: ' + e)
    }

    console.log('[CLEANUP_VALES] Concluído com sucesso.')
  },
  (app) => {
    // Exclusão irreversível autorizada pelo usuário
  },
)
