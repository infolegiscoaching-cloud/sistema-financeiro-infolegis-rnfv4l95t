// Hook e Endpoint de Conciliação Bancária e de Caixa em Lote
// Executa no servidor em uma única requisição HTTP / transação, evitando rajadas e estouro de rate-limit (HTTP 429).

routerAdd(
  'POST',
  '/backend/v1/conciliacao/conciliar-batch',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) {
        return e.unauthorizedError('A requisição requer token de autenticação válido.')
      }

      const body = e.requestInfo().body || {}
      const itensReceber = Array.isArray(body.receber) ? body.receber : []
      const itensPagar = Array.isArray(body.pagar) ? body.pagar : []
      const defaultContaId = body.defaultContaId || null
      const nowIso = new Date().toISOString()

      if (itensReceber.length === 0 && itensPagar.length === 0) {
        return e.badRequestError('Nenhum lançamento fornecido para conciliação.')
      }

      let totalConciliadosReceber = 0
      let totalConciliadosPagar = 0
      const erros = []

      // 1. Processar Contas a Receber em lote
      for (let i = 0; i < itensReceber.length; i++) {
        const itemInfo = itensReceber[i]
        const id = typeof itemInfo === 'string' ? itemInfo : itemInfo.id
        const contaId =
          typeof itemInfo === 'object' && itemInfo.conta ? itemInfo.conta : defaultContaId

        if (!id) continue

        try {
          const rec = $app.findRecordById('contas_receber', id)
          rec.set('conciliado', true)
          rec.set('data_conciliacao', nowIso)
          if (contaId && !rec.getString('conta')) {
            rec.set('conta', contaId)
          }
          $app.save(rec)
          totalConciliadosReceber++
        } catch (errRec) {
          erros.push('Erro ao conciliar conta a receber ' + id + ': ' + String(errRec))
        }
      }

      // 2. Processar Contas a Pagar em lote
      for (let i = 0; i < itensPagar.length; i++) {
        const itemInfo = itensPagar[i]
        const id = typeof itemInfo === 'string' ? itemInfo : itemInfo.id
        const contaId =
          typeof itemInfo === 'object' && itemInfo.conta ? itemInfo.conta : defaultContaId

        if (!id) continue

        try {
          const rec = $app.findRecordById('contas_pagar', id)
          rec.set('conciliado', true)
          rec.set('data_conciliacao', nowIso)
          if (contaId && !rec.getString('conta')) {
            rec.set('conta', contaId)
          }
          $app.save(rec)
          totalConciliadosPagar++
        } catch (errRec) {
          erros.push('Erro ao conciliar conta a pagar ' + id + ': ' + String(errRec))
        }
      }

      // Registrar auditoria da operação em lote
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const auditRec = new Record(auditCol)
        auditRec.set('usuario', authUser.id)
        auditRec.set('usuario_email', authUser.getString('email'))
        auditRec.set('usuario_nome', authUser.getString('name'))
        auditRec.set('acao', 'Conciliação em Lote')
        auditRec.set('area', 'Conciliação')
        auditRec.set(
          'detalhe',
          'Conciliação em lote executada via servidor: ' +
            totalConciliadosReceber +
            ' receitas e ' +
            totalConciliadosPagar +
            ' despesas conciliadas.',
        )
        $app.save(auditRec)
      } catch (_) {}

      return e.json(200, {
        success: true,
        receberConciliados: totalConciliadosReceber,
        pagarConciliados: totalConciliadosPagar,
        totalConciliados: totalConciliadosReceber + totalConciliadosPagar,
        erros: erros.length > 0 ? erros : null,
      })
    } catch (err) {
      console.log('Erro na rota /backend/v1/conciliacao/conciliar-batch:', err)
      return e.json(500, {
        success: false,
        error: String(err),
      })
    }
  },
  $apis.requireAuth(),
)
