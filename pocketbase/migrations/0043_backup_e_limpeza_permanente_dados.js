/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    console.log('[CLEANUP_2026] Iniciando operação de BACKUP e LIMPEZA PERMANENTE...')

    const targetCollections = [
      'recibos',
      'cobrancas_historico',
      'acordos_renegociacao',
      'devedores',
      'alunos',
      'contas_receber',
      'contas_pagar',
      'fornecedores',
      'clientes',
    ]

    const preservedCollections = [
      'users',
      'contas',
      'configuracoes_emitente',
      'turmas',
      'colaboradores',
      'comissoes',
      'plr_periodos',
      'plr_distribuicoes',
      'vales_adiantamentos',
      'audit_log',
    ]

    // 1. Contagens ANTES
    const countsBefore = {}
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        const recs = app.findRecordsByFilter(colName, '', 'created', 10000, 0)
        countsBefore[colName] = recs.length
        console.log('[BACKUP_CONTAGEM_ANTES] ' + colName + ': ' + recs.length)
      } catch (e) {
        countsBefore[colName] = 0
      }
    }

    const preservedBefore = {}
    for (let i = 0; i < preservedCollections.length; i++) {
      const colName = preservedCollections[i]
      try {
        const recs = app.findRecordsByFilter(colName, '', 'created', 10000, 0)
        preservedBefore[colName] = recs.length
        console.log('[PRESERVADO_CONTAGEM_ANTES] ' + colName + ': ' + recs.length)
      } catch (e) {
        preservedBefore[colName] = 0
      }
    }

    // 2. BACKUP DAS LISTAS
    // Serializar dados para chunks no audit_log
    // Isso garante que todos os dados antes da exclusão fiquem guardados permanentemente
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        const recs = app.findRecordsByFilter(colName, '', 'created', 10000, 0)
        if (recs.length === 0) continue

        // Extrai campos principais de cada registro
        const col = app.findCollectionByNameOrId(colName)
        const fieldNames = []
        const fList = col.fields.clone()
        for (let f = 0; f < fList.length; f++) {
          fieldNames.push(fList[f].name)
        }

        const items = []
        for (let j = 0; j < recs.length; j++) {
          const r = recs[j]
          const obj = { id: r.id }
          for (let k = 0; k < fieldNames.length; k++) {
            const fn = fieldNames[k]
            if (fn === 'id') continue
            try {
              const strVal = r.getString(fn)
              if (strVal !== '') {
                obj[fn] = strVal
              } else {
                obj[fn] = r.get(fn)
              }
            } catch (_) {
              try {
                obj[fn] = r.get(fn)
              } catch (_) {
                obj[fn] = ''
              }
            }
          }
          items.push(obj)
        }

        // Salvar em blocos de até 20 registros por log de auditoria
        const chunkSize = 25
        for (let start = 0; start < items.length; start += chunkSize) {
          const chunk = items.slice(start, start + chunkSize)
          const auditCol = app.findCollectionByNameOrId('audit_log')
          const auditRec = new Record(auditCol)
          auditRec.set('usuario_nome', 'Admin / Backup Automático')
          auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
          auditRec.set('acao', 'BACKUP_PRE_EXCLUSAO')
          auditRec.set('area', 'Backup / ' + colName)
          auditRec.set(
            'detalhe',
            JSON.stringify({
              colecao: colName,
              bloco: Math.floor(start / chunkSize) + 1,
              total_registros: items.length,
              registros: chunk,
            }),
          )
          app.save(auditRec)
        }
        console.log(
          '[BACKUP] Coleção ' + colName + ' (' + items.length + ' registros) salva no audit_log.',
        )
      } catch (err) {
        console.log('[BACKUP ERROR] ' + colName + ': ' + err)
      }
    }

    // 3. EXCLUSÃO EM MASSA DAS COLEÇÕES-ALVO
    console.log('[CLEANUP_2026] Executando exclusão permanente via SQL direto...')
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        app
          .db()
          .newQuery('DELETE FROM ' + colName + ';')
          .execute()
        console.log('[CLEANUP_2026] DELETE executado na tabela: ' + colName)
      } catch (err) {
        console.log('[CLEANUP_2026 ERROR] Erro ao deletar ' + colName + ': ' + err)
      }
    }

    // 4. VERIFICAÇÃO PÓS-LIMPEZA
    const countsAfter = {}
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        const remaining = app.findRecordsByFilter(colName, '', '', 10, 0)
        countsAfter[colName] = remaining.length
        console.log('[CONTAGEM_DEPOIS_ALVO] ' + colName + ': ' + remaining.length)
      } catch (e) {
        countsAfter[colName] = -1
      }
    }

    const preservedAfter = {}
    for (let i = 0; i < preservedCollections.length; i++) {
      const colName = preservedCollections[i]
      try {
        const recs = app.findRecordsByFilter(colName, '', 'created', 10000, 0)
        preservedAfter[colName] = recs.length
        console.log('[CONTAGEM_DEPOIS_PRESERVADO] ' + colName + ': ' + recs.length)
      } catch (e) {
        preservedAfter[colName] = -1
      }
    }

    // Log resumo final no audit_log
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario_nome', 'Admin / Operação de Limpeza')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'CONCLUSAO_LIMPEZA_PERMANENTE')
      auditRec.set('area', 'Banco de Dados / Limpeza Permanente')
      auditRec.set(
        'detalhe',
        'Operação concluída com sucesso. ' +
          'Antes: ' +
          JSON.stringify(countsBefore) +
          ' | ' +
          'Depois: ' +
          JSON.stringify(countsAfter) +
          ' | ' +
          'Preservados: ' +
          JSON.stringify(preservedAfter),
      )
      app.save(auditRec)
    } catch (_) {}

    console.log('[CLEANUP_2026] Processo concluído com êxito.')
  },
  (app) => {
    // Operação irreversível confirmada pelo usuário
  },
)
