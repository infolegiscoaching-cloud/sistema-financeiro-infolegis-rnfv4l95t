/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    console.log(
      '[CLEANUP_RECEBER_0047] Iniciando backup e limpeza permanente das coleções de contas a receber...',
    )

    // Obter usuário admin se existir para atribuir relação na auditoria
    let adminUserId = ''
    try {
      const adminUser = app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
      if (adminUser) {
        adminUserId = adminUser.id
      }
    } catch (_) {}

    // Escopo das coleções a serem limpas:
    // 1. contas_receber (alvo principal)
    // 2. pontas soltas / vínculos órfãos: cobrancas_historico, acordos_renegociacao, devedores, recibos
    // (Atenção à ordem de deleção por integridade referencial: cobrancas_historico referencia devedores; acordos referencia devedores e contas_receber)
    const targetCollections = [
      'recibos',
      'cobrancas_historico',
      'acordos_renegociacao',
      'contas_receber',
      'devedores',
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
      'fornecedores',
      'clientes',
      'alunos',
      'contas_pagar',
      'audit_log',
    ]

    // 1. Contagens ANTES
    const countsBefore = {}
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        countsBefore[colName] = app.countRecords(colName)
        console.log(
          '[CLEANUP_RECEBER_0047] Contagem antes de ' + colName + ': ' + countsBefore[colName],
        )
      } catch (e) {
        countsBefore[colName] = -1
        console.log('[CLEANUP_RECEBER_0047] Erro ao contar ' + colName + ': ' + e)
      }
    }

    const preservedBefore = {}
    for (let i = 0; i < preservedCollections.length; i++) {
      const colName = preservedCollections[i]
      try {
        preservedBefore[colName] = app.countRecords(colName)
        console.log(
          '[PRESERVADO_RECEBER_0047] Contagem antes de ' +
            colName +
            ': ' +
            preservedBefore[colName],
        )
      } catch (e) {
        preservedBefore[colName] = -1
      }
    }

    // 2. BACKUP COMPLETO DAS COLEÇÕES-ALVO NO audit_log
    const auditCol = app.findCollectionByNameOrId('audit_log')

    for (let c = 0; c < targetCollections.length; c++) {
      const colName = targetCollections[c]
      const totalCol = countsBefore[colName] || 0
      if (totalCol <= 0) {
        console.log('[CLEANUP_RECEBER_0047] ' + colName + ' vazia, pulando extração de backup.')
        continue
      }

      console.log(
        '[CLEANUP_RECEBER_0047] Coletando registros para backup de ' +
          colName +
          ' (' +
          totalCol +
          ')...',
      )
      try {
        const col = app.findCollectionByNameOrId(colName)
        const fieldNames = []
        const fList = col.fields.clone()
        for (let f = 0; f < fList.length; f++) {
          fieldNames.push(fList[f].name)
        }

        // Buscar todos os registros paginando de 500 em 500
        const allItems = []
        let offset = 0
        const batchSize = 500
        while (true) {
          const batch = app.findRecordsByFilter(colName, '', 'created', batchSize, offset)
          if (!batch || batch.length === 0) break
          for (let j = 0; j < batch.length; j++) {
            const r = batch[j]
            const obj = { id: r.id }
            for (let k = 0; k < fieldNames.length; k++) {
              const fn = fieldNames[k]
              if (fn === 'id') continue
              try {
                const strVal = r.getString(fn)
                if (strVal !== '') {
                  obj[fn] = strVal
                } else {
                  const genVal = r.get(fn)
                  if (genVal !== null && genVal !== undefined) {
                    obj[fn] = genVal
                  }
                }
              } catch (_) {}
            }
            allItems.push(obj)
          }
          offset += batch.length
          if (batch.length < batchSize) break
        }

        console.log(
          '[CLEANUP_RECEBER_0047] Total coletado para backup de ' +
            colName +
            ': ' +
            allItems.length,
        )

        // Agrupar em blocos dinâmicos por tamanho para nunca estourar o limite da coluna 'detalhe' (máx 5000 chars)
        let currentChunk = []
        const chunks = []

        for (let i = 0; i < allItems.length; i++) {
          currentChunk.push(allItems[i])
          const jsonTest = JSON.stringify({
            colecao: colName,
            total_registros: allItems.length,
            registros: currentChunk,
          })
          if (jsonTest.length > 3500) {
            currentChunk.pop()
            if (currentChunk.length > 0) {
              chunks.push(currentChunk)
            }
            currentChunk = [allItems[i]]
          }
        }
        if (currentChunk.length > 0) {
          chunks.push(currentChunk)
        }

        const totalBlocks = chunks.length || 1
        for (let b = 0; b < chunks.length; b++) {
          const auditRec = new Record(auditCol)
          if (adminUserId) {
            auditRec.set('usuario', adminUserId)
          }
          auditRec.set('usuario_nome', 'Admin / Backup Automático')
          auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
          auditRec.set('acao', 'BACKUP_PRE_EXCLUSAO')
          auditRec.set('area', 'Backup / ' + colName)
          auditRec.set(
            'detalhe',
            JSON.stringify({
              colecao: colName,
              motivo:
                'Limpeza solicitada pelo usuário para interromper e reimportar contas a receber do zero',
              bloco: b + 1,
              total_blocos: totalBlocks,
              total_registros: allItems.length,
              registros: chunks[b],
            }),
          )
          app.save(auditRec)
        }

        console.log(
          '[CLEANUP_RECEBER_0047] Backup de ' +
            allItems.length +
            ' registros de ' +
            colName +
            ' salvo com sucesso no audit_log em ' +
            totalBlocks +
            ' blocos.',
        )
      } catch (errCol) {
        console.log(
          '[CLEANUP_RECEBER_0047 ERROR] Falha ao gerar backup de ' + colName + ': ' + errCol,
        )
        throw errCol
      }
    }

    // 3. EXCLUSÃO PERMANENTE VIA SQL DIRETO
    // Ordem estrita respeitando dependências:
    // cobrancas_historico -> acordos_renegociacao -> recibos -> contas_receber -> devedores
    const deletionOrder = [
      'cobrancas_historico',
      'acordos_renegociacao',
      'recibos',
      'contas_receber',
      'devedores',
    ]

    console.log('[CLEANUP_RECEBER_0047] Executando exclusão permanente via SQL direto...')
    for (let i = 0; i < deletionOrder.length; i++) {
      const colName = deletionOrder[i]
      try {
        app
          .db()
          .newQuery('DELETE FROM ' + colName + ';')
          .execute()
        console.log('[CLEANUP_RECEBER_0047] DELETE executado com sucesso na tabela: ' + colName)
      } catch (errDel) {
        console.log('[CLEANUP_RECEBER_0047 ERROR] Erro ao deletar ' + colName + ': ' + errDel)
        throw errDel
      }
    }

    // 4. VERIFICAÇÃO PÓS-LIMPEZA (deve ser estritamente 0 para cada coleção-alvo)
    const countsAfter = {}
    for (let i = 0; i < targetCollections.length; i++) {
      const colName = targetCollections[i]
      try {
        const count = app.countRecords(colName)
        countsAfter[colName] = count
        console.log('[CLEANUP_RECEBER_0047] Contagem pós-exclusão de ' + colName + ': ' + count)
        if (count !== 0) {
          throw new Error(
            'Falha na limpeza da coleção ' + colName + ': esperava 0 registros, restaram ' + count,
          )
        }
      } catch (e) {
        console.log('[CLEANUP_RECEBER_0047] Erro na verificação de ' + colName + ': ' + e)
        throw e
      }
    }

    // Verificação de que as coleções preservadas continuam intactas
    const preservedAfter = {}
    for (let i = 0; i < preservedCollections.length; i++) {
      const colName = preservedCollections[i]
      if (colName === 'audit_log') continue // audit_log cresce com os backups
      try {
        preservedAfter[colName] = app.countRecords(colName)
        if (
          preservedBefore[colName] !== -1 &&
          preservedAfter[colName] !== preservedBefore[colName]
        ) {
          console.log(
            '[AVISO PRESERVADO] Coleção ' +
              colName +
              ' mudou contagem de ' +
              preservedBefore[colName] +
              ' para ' +
              preservedAfter[colName],
          )
        }
      } catch (_) {}
    }

    // 5. REGISTRAR EVENTO RESUMO NO audit_log
    try {
      const auditRec = new Record(auditCol)
      if (adminUserId) {
        auditRec.set('usuario', adminUserId)
      }
      auditRec.set('usuario_nome', 'Admin / Operação de Limpeza')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'LIMPEZA_CONTAS_RECEBER')
      auditRec.set('area', 'Contas a Receber / Limpeza e Reimportação')
      auditRec.set(
        'detalhe',
        'Operação de limpeza permanente de contas a receber e vínculos órfãos concluída com sucesso para reimportação do zero. ' +
          'Antes: ' +
          JSON.stringify(countsBefore) +
          ' | ' +
          'Depois: ' +
          JSON.stringify(countsAfter) +
          '. ' +
          'Coleções preservadas: clientes, fornecedores, colaboradores, contas, turmas, alunos, contas_pagar, comissoes, plr, vales. ' +
          'Backup completo estruturado salvo no audit_log (BACKUP_PRE_EXCLUSAO).',
      )
      app.save(auditRec)
      console.log(
        '[CLEANUP_RECEBER_0047] Registro de auditoria LIMPEZA_CONTAS_RECEBER salvo com sucesso.',
      )
    } catch (e) {
      console.log('[CLEANUP_RECEBER_0047] Erro ao gravar log de auditoria: ' + e)
    }

    console.log(
      '[CLEANUP_RECEBER_0047] Processo finalizado com êxito. Contas a receber e vínculos zerados.',
    )
  },
  (app) => {
    // Operação irreversível solicitada e confirmada pelo usuário para reimportar do zero
  },
)
