/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    console.log(
      '[CLEANUP_CLIENTES_0046] Iniciando backup e limpeza permanente da coleção clientes...',
    )

    // 1. Obter usuário admin se existir para atribuir relação na auditoria
    let adminUserId = ''
    try {
      const adminUser = app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
      if (adminUser) {
        adminUserId = adminUser.id
      }
    } catch (_) {}

    // 2. Contagem ANTES
    let countBefore = 0
    try {
      countBefore = app.countRecords('clientes')
      console.log(
        '[CLEANUP_CLIENTES_0046] Total de registros em clientes antes da exclusão: ' + countBefore,
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_0046] Erro ao contar clientes: ' + e)
    }

    // 3. BACKUP COMPLETO DOS CLIENTES NO audit_log
    // Extrai os campos e salva em blocos no audit_log garantindo que JSON.stringify não passe de 4500 chars (limite da coluna é 5000)
    try {
      const col = app.findCollectionByNameOrId('clientes')
      const fieldNames = []
      const fList = col.fields.clone()
      for (let f = 0; f < fList.length; f++) {
        fieldNames.push(fList[f].name)
      }

      // Buscar todos os registros de clientes
      const allClientes = []
      let offset = 0
      const batchSize = 500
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
                const genericVal = r.get(fn)
                if (genericVal !== null && genericVal !== undefined) {
                  obj[fn] = genericVal
                }
              }
            } catch (_) {}
          }
          allClientes.push(obj)
        }
        offset += batch.length
        if (batch.length < batchSize) break
      }

      console.log('[CLEANUP_CLIENTES_0046] Total coletado para backup: ' + allClientes.length)

      // Salvar no audit_log agrupando dinamicamente por tamanho de JSON para nunca exceder 4500 caracteres
      const auditCol = app.findCollectionByNameOrId('audit_log')
      let currentChunk = []
      const chunks = []

      for (let i = 0; i < allClientes.length; i++) {
        currentChunk.push(allClientes[i])
        const jsonTest = JSON.stringify({
          colecao: 'clientes',
          total_registros: allClientes.length,
          registros: currentChunk,
        })
        if (jsonTest.length > 3500) {
          // Remove o último item que estourou e fecha o bloco
          currentChunk.pop()
          if (currentChunk.length > 0) {
            chunks.push(currentChunk)
          }
          currentChunk = [allClientes[i]]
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
        auditRec.set('area', 'Backup / clientes')
        auditRec.set(
          'detalhe',
          JSON.stringify({
            colecao: 'clientes',
            motivo: 'Limpeza solicitada pelo usuário para reimportar do zero após erro 429',
            bloco: b + 1,
            total_blocos: totalBlocks,
            total_registros: allClientes.length,
            registros: chunks[b],
          }),
        )
        app.save(auditRec)
      }

      console.log(
        '[CLEANUP_CLIENTES_0046] Backup de ' +
          allClientes.length +
          ' clientes salvo com sucesso no audit_log em ' +
          totalBlocks +
          ' blocos.',
      )
    } catch (err) {
      console.log('[CLEANUP_CLIENTES_0046 ERROR] Falha ao gerar backup: ' + err)
      throw err
    }

    // 4. EXCLUSÃO PERMANENTE DA COLEÇÃO clientes VIA SQL DIRETO
    console.log('[CLEANUP_CLIENTES_0046] Executando DELETE FROM clientes...')
    try {
      app.db().newQuery('DELETE FROM clientes;').execute()
      console.log('[CLEANUP_CLIENTES_0046] DELETE executado com sucesso na tabela clientes.')
    } catch (err) {
      console.log('[CLEANUP_CLIENTES_0046 ERROR] Erro ao deletar registros de clientes: ' + err)
      throw err
    }

    // 5. VERIFICAÇÃO PÓS-LIMPEZA
    let countAfter = -1
    try {
      countAfter = app.countRecords('clientes')
      console.log(
        '[CLEANUP_CLIENTES_0046] Total de registros em clientes após exclusão: ' + countAfter,
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_0046] Erro ao verificar pós-limpeza: ' + e)
    }

    if (countAfter !== 0) {
      throw new Error(
        'Falha na limpeza da coleção clientes: esperava 0 registros, restaram ' + countAfter,
      )
    }

    // 6. REGISTRAR EVENTO RESUMO NO audit_log
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      if (adminUserId) {
        auditRec.set('usuario', adminUserId)
      }
      auditRec.set('usuario_nome', 'Admin / Operação de Limpeza')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'LIMPEZA_CLIENTES_IMPORTADOS')
      auditRec.set('area', 'Clientes / Limpeza de Importação')
      auditRec.set(
        'detalhe',
        'Operação de limpeza permanente da coleção clientes concluída com sucesso para permitir reimportação do zero. ' +
          'Contagem antes: ' +
          countBefore +
          ' | ' +
          'Contagem depois: ' +
          countAfter +
          '. ' +
          'Backup completo preservado no audit_log (BACKUP_PRE_EXCLUSAO, Backup / clientes).',
      )
      app.save(auditRec)
      console.log(
        '[CLEANUP_CLIENTES_0046] Registro de auditoria LIMPEZA_CLIENTES_IMPORTADOS salvo.',
      )
    } catch (e) {
      console.log('[CLEANUP_CLIENTES_0046] Erro ao gravar log de auditoria: ' + e)
    }

    console.log('[CLEANUP_CLIENTES_0046] Processo finalizado com êxito. Clientes zerados.')
  },
  (app) => {
    // Operação irreversível confirmada pelo usuário para reimportar do zero
  },
)
