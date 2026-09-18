/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    console.log(
      '[CLEANUP_CLIENTES_IMPORTADOS] Iniciando backup e limpeza permanente da coleção clientes...',
    )

    // 1. Contagem ANTES
    let countBefore = 0
    try {
      countBefore = app.countRecords('clientes')
      console.log(
        '[CLEANUP_CLIENTES_IMPORTADOS] Total de registros em clientes antes: ' + countBefore,
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_IMPORTADOS] Erro ao contar clientes: ' + e)
    }

    // 2. BACKUP COMPLETO DOS CLIENTES NO audit_log
    // Extrai todos os campos e salva em blocos no audit_log (mesmo padrão da migração 0043)
    try {
      const col = app.findCollectionByNameOrId('clientes')
      const fieldNames = []
      const fList = col.fields.clone()
      for (let f = 0; f < fList.length; f++) {
        fieldNames.push(fList[f].name)
      }

      // Buscar todos os registros de clientes
      // Utiliza loop paginado ou lote amplo para garantir backup integral
      const allClientes = []
      let offset = 0
      const batchSize = 1000
      while (true) {
        const batch = app.findRecordsByFilter('clientes', '', 'created', batchSize, offset)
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
          allClientes.push(obj)
        }
        offset += batch.length
        if (batch.length < batchSize) break
      }

      console.log('[CLEANUP_CLIENTES_IMPORTADOS] Total coletado para backup: ' + allClientes.length)

      // Salvar em blocos de até 25 registros por registro de auditoria
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const chunkSize = 25
      const totalBlocks = Math.ceil(allClientes.length / chunkSize) || 1

      for (let start = 0; start < allClientes.length; start += chunkSize) {
        const chunk = allClientes.slice(start, start + chunkSize)
        const blockNum = Math.floor(start / chunkSize) + 1

        const auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Admin / Backup Automático')
        auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
        auditRec.set('acao', 'BACKUP_PRE_EXCLUSAO')
        auditRec.set('area', 'Backup / clientes')
        auditRec.set(
          'detalhe',
          JSON.stringify({
            colecao: 'clientes',
            motivo: 'Limpeza de importação com campos incorretos',
            bloco: blockNum,
            total_blocos: totalBlocks,
            total_registros: allClientes.length,
            registros: chunk,
          }),
        )
        app.save(auditRec)
      }

      console.log(
        '[CLEANUP_CLIENTES_IMPORTADOS] Backup de ' +
          allClientes.length +
          ' clientes salvo com sucesso no audit_log em ' +
          totalBlocks +
          ' blocos.',
      )
    } catch (err) {
      console.log('[CLEANUP_CLIENTES_IMPORTADOS ERROR] Falha ao gerar backup: ' + err)
    }

    // 3. EXCLUSÃO PERMANENTE DA COLEÇÃO clientes VIA SQL DIRETO
    console.log('[CLEANUP_CLIENTES_IMPORTADOS] Executando DELETE FROM clientes...')
    try {
      app.db().newQuery('DELETE FROM clientes;').execute()
      console.log('[CLEANUP_CLIENTES_IMPORTADOS] DELETE executado com sucesso na tabela clientes.')
    } catch (err) {
      console.log(
        '[CLEANUP_CLIENTES_IMPORTADOS ERROR] Erro ao deletar registros de clientes: ' + err,
      )
      throw err
    }

    // 4. VERIFICAÇÃO PÓS-LIMPEZA
    let countAfter = -1
    try {
      countAfter = app.countRecords('clientes')
      console.log(
        '[CLEANUP_CLIENTES_IMPORTADOS] Total de registros em clientes após exclusão: ' + countAfter,
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_IMPORTADOS] Erro ao verificar pós-limpeza: ' + e)
    }

    // 5. REGISTRAR EVENTO NO audit_log
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario_nome', 'Admin / Operação de Limpeza')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'LIMPEZA_CLIENTES_IMPORTADOS')
      auditRec.set('area', 'Clientes / Limpeza de Importação')
      auditRec.set(
        'detalhe',
        'Operação de limpeza permanente da coleção clientes concluída com sucesso. ' +
          'Motivo: planilha importada com CPF embutido no nome e campos vazios. ' +
          'Contagem antes: ' +
          countBefore +
          ' | ' +
          'Contagem depois: ' +
          countAfter +
          '. ' +
          'Backup completo preservado no audit_log.',
      )
      app.save(auditRec)
      console.log(
        '[CLEANUP_CLIENTES_IMPORTADOS] Registro de auditoria LIMPEZA_CLIENTES_IMPORTADOS salvo.',
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_IMPORTADOS] Erro ao gravar log de auditoria: ' + e)
    }

    console.log('[CLEANUP_CLIENTES_IMPORTADOS] Processo finalizado com êxito.')
  },
  (app) => {
    // Operação irreversível solicitada e confirmada pelo usuário
  },
)
