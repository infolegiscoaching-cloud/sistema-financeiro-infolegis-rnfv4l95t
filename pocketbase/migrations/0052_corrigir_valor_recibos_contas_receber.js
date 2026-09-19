migrate(
  (app) => {
    // Corrigir valor dos recibos vinculados a 'Contas a Receber' já emitidos com valor nominal divergente de valor_recebido
    let corrigidos = 0
    let totalAvaliados = 0

    try {
      // Buscar todos os recibos de origem 'Contas a Receber' com referencia_id preenchido
      const recibos = app.findRecordsByFilter(
        'recibos',
        "origem = 'Contas a Receber' && referencia_id != ''",
        '',
        5000,
        0,
      )

      totalAvaliados = recibos.length

      for (let i = 0; i < recibos.length; i++) {
        const recibo = recibos[i]
        const refId = recibo.getString('referencia_id')
        if (!refId) continue

        try {
          const conta = app.findFirstRecordByData('contas_receber', 'id', refId)
          if (!conta) continue

          const valorRecebido = conta.getFloat('valor_recebido')
          const valorReciboAtual = recibo.getFloat('valor')

          // Se a conta tem valor_recebido > 0 e o recibo está com valor diferente
          if (valorRecebido > 0 && Math.abs(valorRecebido - valorReciboAtual) > 0.001) {
            recibo.set('valor', valorRecebido)
            app.save(recibo)
            corrigidos++
            console.log(
              `[MIGRATION 0052] Recibo ${recibo.getString('numero')} (ID: ${recibo.id}) atualizado de R$ ${valorReciboAtual} para R$ ${valorRecebido} (Conta ID: ${refId}).`,
            )
          }
        } catch (itemErr) {
          console.log(`[MIGRATION 0052] Erro ao verificar conta ${refId}:`, itemErr)
        }
      }

      console.log(
        `[MIGRATION 0052] Concluída. Recibos avaliados: ${totalAvaliados}, Recibos corrigidos: ${corrigidos}.`,
      )
    } catch (err) {
      console.log('[MIGRATION 0052] Erro na migração de correção de recibos:', err)
    }
  },
  (app) => {
    // down migration
  },
)
