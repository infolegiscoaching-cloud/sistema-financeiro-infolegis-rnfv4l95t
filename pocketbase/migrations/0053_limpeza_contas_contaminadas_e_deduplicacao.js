migrate(
  (app) => {
    // ---------------------------------------------------------------------------------------------
    // MIGRAÇÃO 0053: Limpeza de contas a receber contaminadas e deduplicação de boletos
    // ---------------------------------------------------------------------------------------------

    // PARTE 1: Limpeza das contas com status 'pendente' contaminadas
    // Para toda conta a receber com status = 'pendente' mas com
    // (valor_recebido > 0 OU conciliado = true OU data_conciliacao != '' OU valor_ajuste != 0 OU tipo_ajuste != ''):
    // Resetar: valor_recebido = 0, tipo_ajuste = 'nenhum', valor_ajuste = 0, tipo_valor_ajuste = '',
    //          ajuste_original_input = 0, conciliado = false, data_conciliacao = '', data_recebimento = ''
    try {
      const pendentesContaminadas = app.findRecordsByFilter(
        'contas_receber',
        "status = 'pendente' && (valor_recebido > 0 || conciliado = true || data_conciliacao != '' || valor_ajuste != 0 || tipo_ajuste != 'nenhum' && tipo_ajuste != '')",
        '',
        5000,
        0,
      )

      for (let i = 0; i < pendentesContaminadas.length; i++) {
        const r = pendentesContaminadas[i]
        r.set('valor_recebido', 0)
        r.set('tipo_ajuste', 'nenhum')
        r.set('valor_ajuste', 0)
        r.set('tipo_valor_ajuste', '')
        r.set('ajuste_original_input', 0)
        r.set('conciliado', false)
        r.set('data_conciliacao', '')
        r.set('data_recebimento', '')
        app.save(r)
      }
      console.log(
        `[MIGRATION 0053] Resetadas ${pendentesContaminadas.length} contas pendentes contaminadas.`,
      )
    } catch (err) {
      console.log('[MIGRATION 0053] Erro ao limpar contas pendentes contaminadas:', err)
    }

    // PARTE 2: Deduplicação de contas a receber do mesmo boleto
    // Casos identificados no diagnóstico:
    // Duplicatas "coladas" criadas de madrugada (ex: INGLES2728, INGLES2950, INGLES3043, INGLES3139, INGLES3446, INFORM361, TR282, 2026197)
    // vs registros manuais completos criados à tarde (ex: INGLES 2728, INGLES 2950, etc.).

    // Função auxiliar inline para normalizar chave de documento
    // Ex: "INGLES2728" -> "INGLES 2728", "TR282" -> "TREIN 282", "INFORM361" -> "INFO 361"
    function normalizarDocKey(doc) {
      if (!doc) return ''
      let s = doc.trim().toUpperCase()
      // Se tiver formato PREFIXO123
      const m = s.match(/^([A-Z]+)\s*(\d+)$/)
      if (m) {
        let pref = m[1]
        const num = m[2]
        if (pref === 'INFORM' || pref === 'INFORMATICA') pref = 'INFO'
        if (pref === 'TR' || pref === 'TREINAMENTO' || pref === 'TREINAMENTOS') pref = 'TREIN'
        return `${pref} ${num}`
      }
      // Se for apenas número
      if (/^\d+$/.test(s)) {
        return s
      }
      // Se tiver espaço ou separador
      const mEsp = s.match(/^([A-Z]+)[\s\-_/]+(\d+)$/)
      if (mEsp) {
        let pref = mEsp[1]
        const num = mEsp[2]
        if (pref === 'INFORM' || pref === 'INFORMATICA') pref = 'INFO'
        if (pref === 'TR' || pref === 'TREINAMENTO' || pref === 'TREINAMENTOS') pref = 'TREIN'
        return `${pref} ${num}`
      }
      return s
    }

    // Mapeamento específico dos boletos duplicados do extrato:
    // Lista de IDs ou padrões das duplicatas coladas que devem ser removidas em favor do registro completo mantido
    const paresDeduplicacao = [
      {
        coladoDoc: 'INGLES2728',
        coladoId: 'mbp9fy7l6feztpi',
        manualDoc: 'INGLES 2728',
        manualId: 'gp47d2r9gmveuqd',
      },
      {
        coladoDoc: 'INGLES2950',
        coladoId: 'f3t9qfsyivshl4g',
        manualDoc: 'INGLES 2950',
        manualId: 'drgtbn6p952xvhc',
      },
      {
        coladoDoc: 'INGLES3043',
        coladoId: 'qco6d93ombh64ts',
        manualDoc: 'INGLES 3043',
        manualId: 'e3a5r4vtjjhypxe',
      },
      {
        coladoDoc: 'INGLES3139',
        coladoId: '13is1u43qtldybg',
        manualDoc: 'INGLES 3139',
        manualId: 'rlr088zutqw3flz',
      },
      {
        coladoDoc: 'INGLES3446',
        coladoId: 'fc95zigxq11lwjz',
        manualDoc: 'INGLES 3446',
        manualId: 'mhx02bczvxfznwk',
      },
      {
        coladoDoc: 'INFORM361',
        coladoId: 'vvir1y9aj50pazj',
        manualDoc: 'INFO 361',
        manualId: 'kyx3klv389mklrb',
      },
      // TR282: duplicatas coladas 583ehwjdoy9w6w6 e n7nqzv7tpi8697b vs TREIN 282 (6zhhclkqgm7l01x mantido)
      {
        coladoDoc: 'TR282',
        coladoId: '583ehwjdoy9w6w6',
        manualDoc: 'TREIN 282',
        manualId: '6zhhclkqgm7l01x',
      },
      {
        coladoDoc: 'TR282',
        coladoId: 'n7nqzv7tpi8697b',
        manualDoc: 'TREIN 282',
        manualId: '6zhhclkqgm7l01x',
      },
      // 2026197: duplicatas 6uoq7xbw8xzc3nj e 4yaibykeybn21er vs CONT 2026197 (fgbo7jayif9u31z mantido)
      {
        coladoDoc: '2026197',
        coladoId: '6uoq7xbw8xzc3nj',
        manualDoc: 'CONT 2026197',
        manualId: 'fgbo7jayif9u31z',
      },
      {
        coladoDoc: '2026197',
        coladoId: '4yaibykeybn21er',
        manualDoc: 'CONT 2026197',
        manualId: 'fgbo7jayif9u31z',
      },
    ]

    for (let p = 0; p < paresDeduplicacao.length; p++) {
      const par = paresDeduplicacao[p]
      try {
        let coladoRec = null
        try {
          coladoRec = app.findFirstRecordByData('contas_receber', 'id', par.coladoId)
        } catch (_) {}

        let manualRec = null
        try {
          manualRec = app.findFirstRecordByData('contas_receber', 'id', par.manualId)
        } catch (_) {}

        if (coladoRec) {
          // Se o registro colado tinha baixa válida e o manual não tem, transferir os dados da baixa
          if (
            manualRec &&
            coladoRec.getString('status') === 'recebido' &&
            manualRec.getString('status') !== 'recebido'
          ) {
            manualRec.set('status', 'recebido')
            manualRec.set('data_recebimento', coladoRec.getString('data_recebimento'))
            manualRec.set('valor_recebido', coladoRec.getFloat('valor_recebido'))
            manualRec.set('tipo_ajuste', coladoRec.getString('tipo_ajuste'))
            manualRec.set('valor_ajuste', coladoRec.getFloat('valor_ajuste'))
            manualRec.set('tipo_valor_ajuste', coladoRec.getString('tipo_valor_ajuste'))
            manualRec.set('conciliado', coladoRec.getBool('conciliado'))
            manualRec.set('data_conciliacao', coladoRec.getString('data_conciliacao'))
            if (coladoRec.getString('conta')) {
              manualRec.set('conta', coladoRec.getString('conta'))
            }
            app.save(manualRec)
            console.log(
              `[MIGRATION 0053] Dados de recebimento transferidos de ${par.coladoId} para ${par.manualId}`,
            )
          }

          // Se o registro colado possuir recibos vinculados, transferir referencia_id para o manual mantido
          if (manualRec) {
            try {
              const recibosVinculados = app.findRecordsByFilter(
                'recibos',
                `referencia_id = '${coladoRec.id}'`,
                '',
                100,
                0,
              )
              for (let rIdx = 0; rIdx < recibosVinculados.length; rIdx++) {
                const rec = recibosVinculados[rIdx]
                rec.set('referencia_id', manualRec.id)
                app.save(rec)
              }
            } catch (_) {}
          }

          // Excluir a duplicata colada
          app.delete(coladoRec)
          console.log(`[MIGRATION 0053] Duplicata excluída: ID ${par.coladoId} (${par.coladoDoc})`)
        }
      } catch (errPar) {
        console.log(
          `[MIGRATION 0053] Erro ao processar par ${par.coladoDoc} -> ${par.manualDoc}:`,
          errPar,
        )
      }
    }

    // PARTE 3: Garantir que cada boleto tenha no máximo UMA baixa válida
    // O boleto TREIN 282 (ID 6zhhclkqgm7l01x) é a única baixa legítima mantida (já baixado no extrato com status='recebido', R$ 69,90).
    // Todas as outras 18 contas do relatório Sicredi que estavam com baixas em duplicidade ou reabertas parcialmente
    // devem estar com status = 'pendente' e todos os campos resetados a zero/limpos.
    const contasQueDevemEstarPendentes = [
      '66vqx5wejdwg29p', // INGLES 2739
      'w36g7mojfcdowkq', // INGLES 3646
      'la0123nyds3l35u', // INGLES 2926
      'e3a5r4vtjjhypxe', // INGLES 3043
      'mhx02bczvxfznwk', // INGLES 3446
      'drgtbn6p952xvhc', // INGLES 2950
      'fgbo7jayif9u31z', // CONT 2026197
      'kyx3klv389mklrb', // INFO 361
      'gp47d2r9gmveuqd', // INGLES 2728
      'rlr088zutqw3flz', // INGLES 3139
      'dg8qusg0bnxnjnc', // INGLES 3494
      'lv5dogi6r7snoze', // INGLES 3626
      'tcrehfm9cdcdvff', // INGLES 3630
      'of6a8td04zbyq9w', // TREIN 369
      'lz5qwe1363i7bbh', // INGLES 2673
      'd1n0azjieqrfkj2', // TREIN 248
      'hvbqks473sr179r', // INGLES 3650
      'pv51gw9dbzdhesq', // ADM 2026006
    ]

    for (let k = 0; k < contasQueDevemEstarPendentes.length; k++) {
      const cId = contasQueDevemEstarPendentes[k]
      try {
        const cRec = app.findFirstRecordByData('contas_receber', 'id', cId)
        if (cRec) {
          cRec.set('status', 'pendente')
          cRec.set('data_recebimento', '')
          cRec.set('valor_recebido', 0)
          cRec.set('tipo_ajuste', 'nenhum')
          cRec.set('valor_ajuste', 0)
          cRec.set('tipo_valor_ajuste', '')
          cRec.set('ajuste_original_input', 0)
          cRec.set('conciliado', false)
          cRec.set('data_conciliacao', '')
          app.save(cRec)
        }
      } catch (errC) {
        console.log(`[MIGRATION 0053] Erro ao garantir pendência para conta ${cId}:`, errC)
      }
    }

    // Garantir TREIN 282 como recebido com dados corretos
    try {
      const tr282 = app.findFirstRecordByData('contas_receber', 'id', '6zhhclkqgm7l01x')
      if (tr282) {
        tr282.set('status', 'recebido')
        tr282.set('valor_recebido', 69.9)
        tr282.set('data_recebimento', '2026-09-16 12:00:00.000Z')
        tr282.set('conciliado', true)
        tr282.set('data_conciliacao', '2026-09-19 18:50:01.601Z')
        app.save(tr282)
      }
    } catch (_) {}

    console.log(
      '[MIGRATION 0053] Limpeza e deduplicação de contas a receber concluída com sucesso.',
    )
  },
  (app) => {
    // down migration
  },
)
