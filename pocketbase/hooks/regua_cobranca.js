// Régua de Cobrança Automática — Sistema Financeiro Infolegis
// Executa diariamente (cron) e sob demanda (endpoint manual).
// Etapas: pre_vencimento -> vencimento -> pos_vencimento -> proposta_acordo -> concluida
// Envia WhatsApp (Evolution API ou Meta Cloud API), registra em cobrancas_historico
// e atualiza o estado da régua. Respeita consentimento LGPD e para quando paga.
//
// REGRA DA PLATAFORMA: toda a lógica fica DENTRO do callback (cronAdd/routerAdd).
// Funções auxiliares declaradas no topo NÃO são visíveis no runtime (JSVM).

cronAdd('regua_cobranca_diaria', '0 6 * * *', function () {
  console.log('[REGUA] Iniciando execução diária da régua de cobrança...')

  var agora = new Date()
  var hojeIso = agora.toISOString().slice(0, 10)
  var agoraIso = agora.toISOString()

  function formatarMoeda(valor) {
    return (
      'R$ ' +
      Number(valor || 0).toLocaleString('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    )
  }

  function formatarData(dataStr) {
    if (!dataStr) return ''
    var s = String(dataStr).slice(0, 10)
    var partes = s.split('-')
    if (partes.length !== 3) return s
    return partes[2] + '/' + partes[1] + '/' + partes[0]
  }

  function diasEntre(dataInicial, dataFinal) {
    var d1 = new Date(String(dataInicial).slice(0, 10) + 'T12:00:00Z').getTime()
    var d2 = new Date(String(dataFinal).slice(0, 10) + 'T12:00:00Z').getTime()
    return Math.round((d2 - d1) / 86400000)
  }

  function limparTelefone(tel) {
    if (!tel) return ''
    var limpo = String(tel).replace(/\D/g, '')
    if (limpo.length === 10 || limpo.length === 11) limpo = '55' + limpo
    return limpo
  }

  function obterEmitente() {
    try {
      var recs = $app.findRecordsByFilter('configuracoes_emitente', '', '', 1, 0)
      if (recs && recs.length > 0) {
        return {
          nome: recs[0].getString('nome_fantasia') || 'INFOLEGIS',
          telefone: recs[0].getString('telefone') || '',
          telefone2: recs[0].getString('telefone2') || '',
          email: recs[0].getString('email') || '',
        }
      }
    } catch (_) {}
    return { nome: 'INFOLEGIS', telefone: '', telefone2: '', email: '' }
  }

  function gerarMensagem(etapa, devedor, emitente) {
    var nome = devedor.getString('nome') || 'Cliente'
    var valor = formatarMoeda(devedor.getFloat('valor_em_aberto'))
    var venc = formatarData(devedor.getString('data_vencimento'))
    var descricao = devedor.getString('descricao_divida') || ''
    var descTxt = descricao ? ' referente a ' + descricao : ''
    var parc = devedor.getInt('parcelas_em_aberto') || 1
    var parcTxt = parc > 1 ? ' (' + parc + ' parcelas)' : ''
    var rodape =
      '\n\nEm caso de dúvidas ou envio do comprovante:\n' +
      (emitente.telefone ? 'Tel/WhatsApp: ' + emitente.telefone + '\n' : '') +
      (emitente.email ? 'E-mail: ' + emitente.email + '\n' : '') +
      '\nAtenciosamente,\n*Setor Financeiro — ' +
      emitente.nome +
      '*'

    if (etapa === 'pre_vencimento') {
      return (
        'Olá, ' +
        nome +
        '! Tudo bem?\n\n' +
        'Passamos por aqui para um lembrete gentil sobre a pendência' +
        descTxt +
        ' junto à ' +
        emitente.nome +
        '.\n\n' +
        '• *Valor em aberto:* ' +
        valor +
        parcTxt +
        '\n' +
        '• *Data de vencimento:* ' +
        venc +
        '\n\n' +
        'Caso já tenha realizado o pagamento, desconsidere esta mensagem. ' +
        'Se precisar da 2ª via do boleto ou da chave PIX, basta responder por aqui!' +
        rodape
      )
    }
    if (etapa === 'vencimento') {
      return (
        'Olá, ' +
        nome +
        '!\n\n' +
        'O vencimento da sua pendência' +
        descTxt +
        ' é hoje.\n\n' +
        '• *Valor:* ' +
        valor +
        parcTxt +
        '\n' +
        '• *Vencimento:* ' +
        venc +
        '\n\n' +
        'Para facilitar, enviamos abaixo as opções de pagamento:\n' +
        '💠 *PIX* (copia e cola): responda "PIX" que enviamos a chave.\n' +
        '📄 *Boleto*: responda "BOLETO" para receber a 2ª via.\n\n' +
        'Assim que confirmarmos o pagamento, baixamos o título na hora.' +
        rodape
      )
    }
    if (etapa === 'pos_vencimento') {
      return (
        'Prezado(a) ' +
        nome +
        ',\n\n' +
        'Verificamos que a pendência' +
        descTxt +
        ' segue em aberto.\n\n' +
        '• *Valor em aberto:* ' +
        valor +
        parcTxt +
        '\n' +
        '• *Vencimento original:* ' +
        venc +
        '\n\n' +
        'Solicitamos a gentileza de nos encaminhar o comprovante de quitação ou ' +
        'informar a previsão de liquidação para atualização do seu cadastro.\n\n' +
        '💠 *PIX*: responda "PIX" para receber a chave.\n' +
        '📄 *Boleto*: responda "BOLETO" para a 2ª via.' +
        rodape
      )
    }
    return (
      'A/C: ' +
      nome +
      '\n\n' +
      '*PROPOSTA DE ACORDO — REGULARIZAÇÃO DE DÉBITO*\n\n' +
      'Constatamos que o débito' +
      descTxt +
      ' no valor de *' +
      valor +
      '*' +
      parcTxt +
      ', com vencimento em *' +
      venc +
      '*, permanece em aberto.\n\n' +
      'Para facilitar a regularização, preparamos condições especiais de acordo ' +
      'com parcelamento e possíveis descontos.\n\n' +
      'Responda *"QUERO ACORDAR"* para receber a proposta personalizada ou ' +
      'fale com nosso financeiro pelo telefone ' +
      (emitente.telefone || emitente.telefone2 || '') +
      '.\n\n' +
      'Aguardamos seu retorno para evitar o envio do processo para cobrança extrajudicial.' +
      rodape
    )
  }

  function obterEtapaPorAtraso(vencIso, hojeIso) {
    if (!vencIso) return 'pos_vencimento'
    if (vencIso < hojeIso) {
      var atraso = diasEntre(vencIso, hojeIso)
      if (atraso >= 5) return 'proposta_acordo'
      if (atraso >= 1) return 'pos_vencimento'
      return 'vencimento'
    }
    return 'pre_vencimento'
  }

  function registrarHistorico(devedorId, nome, canal, tom, teor, resultado, proximoContato, valor) {
    try {
      var col = $app.findCollectionByNameOrId('cobrancas_historico')
      var rec = new Record(col)
      if (devedorId) rec.set('devedor', devedorId)
      rec.set('nome_contato', nome)
      rec.set('canal', canal)
      rec.set('data_hora', new Date().toISOString())
      rec.set('tom', tom)
      if (teor) rec.set('teor_mensagem', teor)
      if (resultado) rec.set('resultado', resultado)
      if (proximoContato) rec.set('data_proximo_contato', proximoContato)
      if (valor !== undefined && valor !== null) rec.set('valor_cobrado', valor)
      rec.set('sucesso', resultado === 'pagou')
      $app.save(rec)
    } catch (err) {
      console.log('[REGUA] Erro ao registrar histórico:', err)
    }
  }

  function registrarAuditoria(detalhe) {
    try {
      var col = $app.findCollectionByNameOrId('audit_log')
      var rec = new Record(col)
      rec.set('acao', 'Régua de Cobrança Automática')
      rec.set('area', 'Cobrança')
      rec.set('detalhe', detalhe)
      $app.save(rec)
    } catch (_) {}
  }

  function enviarWhatsApp(telefone, texto) {
    var evolutionServerUrl =
      $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    var evolutionApiKey = $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
    var evolutionInstance = $os.getenv('EVOLUTION_INSTANCE_NAME') || ''
    // Instância padrão cadastrada na tela de Instâncias WhatsApp tem prioridade sobre a env
    if (!evolutionInstance) {
      try {
        var padrao = $app.findFirstRecordByFilter(
          'whatsapp_instancias',
          'padrao_cobranca = true && status = "conectada"',
        )
        if (padrao) evolutionInstance = padrao.getString('nome')
      } catch (_) {}
    }
    var phoneNumberId = $os.getenv('META_PHONE_NUMBER_ID') || ''
    var accessToken = $os.getenv('META_ACCESS_TOKEN') || ''

    var hasEvolution = Boolean(evolutionServerUrl && evolutionApiKey && evolutionInstance)
    var hasMeta = Boolean(phoneNumberId && accessToken)

    if (!hasEvolution && !hasMeta) {
      return {
        ok: false,
        motivo: 'sem_credenciais',
        erro: 'Credenciais de WhatsApp não configuradas.',
      }
    }

    var telefoneLimpo = limparTelefone(telefone)
    if (!telefoneLimpo) {
      return { ok: false, motivo: 'sem_telefone', erro: 'Devedor sem telefone.' }
    }

    if (hasEvolution) {
      try {
        var base = evolutionServerUrl
        if (base.endsWith('/')) base = base.slice(0, -1)
        var res = $http.send({
          url: base + '/message/sendText/' + encodeURIComponent(evolutionInstance),
          method: 'POST',
          headers: { 'Content-Type': 'application/json', apikey: evolutionApiKey },
          body: JSON.stringify({
            number: telefoneLimpo,
            text: texto,
            delay: 800,
            linkPreview: false,
          }),
          timeout: 20,
        })
        if (res.statusCode >= 200 && res.statusCode < 300) {
          var body = res.json || {}
          var wamId =
            (body.key && body.key.id) ||
            (body.messages &&
              body.messages[0] &&
              body.messages[0].key &&
              body.messages[0].key.id) ||
            'evo_' + Date.now()
          return { ok: true, wamId: wamId, canal: 'Evolution' }
        }
      } catch (errEvo) {
        console.log('[REGUA] Falha Evolution:', errEvo.message)
      }
    }

    if (hasMeta) {
      try {
        var res2 = $http.send({
          url: 'https://graph.facebook.com/v20.0/' + phoneNumberId + '/messages',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + accessToken },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: telefoneLimpo,
            type: 'text',
            text: { preview_url: false, body: texto },
          }),
          timeout: 20,
        })
        if (res2.statusCode >= 200 && res2.statusCode < 300) {
          var body2 = res2.json || {}
          var wamId2 =
            (body2.messages && body2.messages[0] && body2.messages[0].id) || 'meta_' + Date.now()
          return { ok: true, wamId: wamId2, canal: 'Meta' }
        }
      } catch (errMeta) {
        console.log('[REGUA] Falha Meta:', errMeta.message)
      }
    }

    return { ok: false, motivo: 'falha_envio', erro: 'Falha no envio via WhatsApp.' }
  }

  // ============================================================
  // Execução principal
  // ============================================================
  var relatorio = {
    totalDevedores: 0,
    enviados: 0,
    ignoradosSemContato: 0,
    semConsentimento: 0,
    pausados: 0,
    concluidos: 0,
    erros: 0,
  }

  var registros = []
  try {
    registros = $app.findRecordsByFilter('regua_cobranca', 'ativo = true', 'proxima_data', 5000, 0)
  } catch (err) {
    console.log('[REGUA] Erro ao buscar régua:', err)
    return
  }

  var emitente = obterEmitente()

  for (var i = 0; i < registros.length; i++) {
    var reg = registros[i]
    relatorio.totalDevedores++

    if (!reg.getBool('ativo')) {
      relatorio.pausados++
      continue
    }

    var devedorId = reg.getString('devedor')
    var devedor = null
    try {
      devedor = $app.findRecordById('devedores', devedorId)
    } catch (_) {}

    if (!devedor) {
      reg.set('ativo', false)
      reg.set('observacao', 'Devedor não encontrado; régua desativada.')
      $app.save(reg)
      relatorio.erros++
      continue
    }

    var valorAberto = devedor.getFloat('valor_em_aberto') || 0
    var statusDev = devedor.getString('status')
    if (valorAberto <= 0 || statusDev === 'Pago/Quitado') {
      reg.set('etapa', 'concluida')
      reg.set('ativo', false)
      reg.set('observacao', 'Débito quitado; régua concluída automaticamente.')
      $app.save(reg)
      relatorio.concluidos++
      continue
    }

    var vencStr = devedor.getString('data_vencimento')
    var vencIso = vencStr ? vencStr.slice(0, 10) : ''
    var etapaAtual = reg.getString('etapa') || 'pre_vencimento'
    var etapaDesejada = obterEtapaPorAtraso(vencIso, hojeIso)

    var ordem = {
      pre_vencimento: 0,
      vencimento: 1,
      pos_vencimento: 2,
      proposta_acordo: 3,
      concluida: 4,
      pausada: 5,
    }
    if ((ordem[etapaDesejada] || 0) < (ordem[etapaAtual] || 0)) {
      etapaDesejada = etapaAtual
    }

    var proximaStr = reg.getString('proxima_data')
    var deveEnviarHoje = false
    if (etapaDesejada === 'pre_vencimento' && etapaAtual === 'pre_vencimento') {
      var diasAteVenc = vencIso ? diasEntre(hojeIso, vencIso) : 99
      if (diasAteVenc <= 3 && diasAteVenc >= 0) deveEnviarHoje = true
    } else if (etapaDesejada !== etapaAtual) {
      deveEnviarHoje = true
    } else if (proximaStr && proximaStr.slice(0, 10) <= hojeIso) {
      deveEnviarHoje = true
    }

    if (!deveEnviarHoje) {
      if (!proximaStr) {
        var prox = new Date(agora.getTime() + 1 * 86400000)
        reg.set('proxima_data', prox.toISOString())
        $app.save(reg)
      }
      continue
    }

    var canal = reg.getString('canal') || 'WhatsApp'
    var telefone = devedor.getString('whatsapp') || devedor.getString('telefone')
    var email = devedor.getString('email')
    var consentimento = devedor.getBool('consentimento_whatsapp')

    var resultadoEnvio = { ok: false, motivo: 'sem_canal' }
    var tom = 'Leve e Amigável'
    if (etapaDesejada === 'pos_vencimento') tom = 'Formal e Direto'
    if (etapaDesejada === 'proposta_acordo') tom = 'Firme'

    var texto = gerarMensagem(etapaDesejada, devedor, emitente)

    if (canal === 'WhatsApp') {
      if (!consentimento) {
        reg.set(
          'observacao',
          'Sem consentimento LGPD para WhatsApp. Aguardando confirmação manual.',
        )
        reg.set('ativo', false)
        $app.save(reg)
        relatorio.semConsentimento++
        continue
      }
      if (!telefone) {
        if (email) {
          canal = 'E-mail'
        } else {
          reg.set('observacao', 'Devedor sem WhatsApp nem e-mail; aguardando cadastro de contato.')
          reg.set('ativo', false)
          $app.save(reg)
          relatorio.ignoradosSemContato++
          continue
        }
      } else {
        resultadoEnvio = enviarWhatsApp(telefone, texto)
      }
    }

    if (canal === 'E-mail') {
      resultadoEnvio = { ok: true, motivo: 'email_registrado', canal: 'E-mail' }
    }

    if (resultadoEnvio.ok) {
      var contatos = reg.getInt('contatos_enviados') || 0
      reg.set('contatos_enviados', contatos + 1)
      reg.set('etapa', etapaDesejada)
      reg.set('ultima_execucao', agoraIso)

      var proximoContato = null
      if (etapaDesejada === 'pre_vencimento' && vencIso) {
        proximoContato = new Date(vencIso + 'T12:00:00Z').toISOString()
      } else if (etapaDesejada === 'vencimento') {
        proximoContato = new Date(agora.getTime() + 1 * 86400000).toISOString()
      } else if (etapaDesejada === 'pos_vencimento') {
        proximoContato = new Date(agora.getTime() + 4 * 86400000).toISOString()
      } else if (etapaDesejada === 'proposta_acordo') {
        proximoContato = new Date(agora.getTime() + 5 * 86400000).toISOString()
      }

      reg.set('proxima_data', proximoContato || agoraIso)
      reg.set(
        'observacao',
        'Etapa ' + etapaDesejada + ' executada em ' + formatarData(hojeIso) + '.',
      )
      $app.save(reg)

      registrarHistorico(
        devedorId,
        devedor.getString('nome'),
        canal,
        tom,
        texto,
        'sem_resposta',
        proximoContato,
        valorAberto,
      )

      relatorio.enviados++
    } else {
      relatorio.erros++
      reg.set('observacao', 'Falha no envio: ' + (resultadoEnvio.erro || resultadoEnvio.motivo))
      reg.set('ultima_execucao', agoraIso)
      var dRetry2 = new Date(agora.getTime() + 1 * 86400000)
      reg.set('proxima_data', dRetry2.toISOString())
      $app.save(reg)
    }
  }

  registrarAuditoria(
    'Régua executada: ' +
      relatorio.totalDevedores +
      ' devedores analisados, ' +
      relatorio.enviados +
      ' contatos enviados, ' +
      relatorio.semConsentimento +
      ' sem consentimento, ' +
      relatorio.erros +
      ' erros.',
  )

  console.log(
    '[REGUA] Finalizada. Enviados: ' +
      relatorio.enviados +
      ' | Sem consentimento: ' +
      relatorio.semConsentimento +
      ' | Erros: ' +
      relatorio.erros,
  )
})

// ============================================================
// Endpoint manual (disparar agora) — mesma rotina, dentro do callback
// ============================================================
routerAdd(
  'POST',
  '/backend/v1/regua-cobranca/executar',
  (e) => {
    try {
      var agora = new Date()
      var hojeIso = agora.toISOString().slice(0, 10)
      var agoraIso = agora.toISOString()

      function formatarMoeda(valor) {
        return (
          'R$ ' +
          Number(valor || 0).toLocaleString('pt-BR', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          })
        )
      }

      function formatarData(dataStr) {
        if (!dataStr) return ''
        var s = String(dataStr).slice(0, 10)
        var partes = s.split('-')
        if (partes.length !== 3) return s
        return partes[2] + '/' + partes[1] + '/' + partes[0]
      }

      function diasEntre(dataInicial, dataFinal) {
        var d1 = new Date(String(dataInicial).slice(0, 10) + 'T12:00:00Z').getTime()
        var d2 = new Date(String(dataFinal).slice(0, 10) + 'T12:00:00Z').getTime()
        return Math.round((d2 - d1) / 86400000)
      }

      function limparTelefone(tel) {
        if (!tel) return ''
        var limpo = String(tel).replace(/\D/g, '')
        if (limpo.length === 10 || limpo.length === 11) limpo = '55' + limpo
        return limpo
      }

      function obterEmitente() {
        try {
          var recs = $app.findRecordsByFilter('configuracoes_emitente', '', '', 1, 0)
          if (recs && recs.length > 0) {
            return {
              nome: recs[0].getString('nome_fantasia') || 'INFOLEGIS',
              telefone: recs[0].getString('telefone') || '',
              telefone2: recs[0].getString('telefone2') || '',
              email: recs[0].getString('email') || '',
            }
          }
        } catch (_) {}
        return { nome: 'INFOLEGIS', telefone: '', telefone2: '', email: '' }
      }

      function gerarMensagem(etapa, devedor, emitente) {
        var nome = devedor.getString('nome') || 'Cliente'
        var valor = formatarMoeda(devedor.getFloat('valor_em_aberto'))
        var venc = formatarData(devedor.getString('data_vencimento'))
        var descricao = devedor.getString('descricao_divida') || ''
        var descTxt = descricao ? ' referente a ' + descricao : ''
        var parc = devedor.getInt('parcelas_em_aberto') || 1
        var parcTxt = parc > 1 ? ' (' + parc + ' parcelas)' : ''
        var rodape =
          '\n\nEm caso de dúvidas ou envio do comprovante:\n' +
          (emitente.telefone ? 'Tel/WhatsApp: ' + emitente.telefone + '\n' : '') +
          (emitente.email ? 'E-mail: ' + emitente.email + '\n' : '') +
          '\nAtenciosamente,\n*Setor Financeiro — ' +
          emitente.nome +
          '*'

        if (etapa === 'pre_vencimento') {
          return (
            'Olá, ' +
            nome +
            '! Tudo bem?\n\n' +
            'Passamos por aqui para um lembrete gentil sobre a pendência' +
            descTxt +
            ' junto à ' +
            emitente.nome +
            '.\n\n' +
            '• *Valor em aberto:* ' +
            valor +
            parcTxt +
            '\n' +
            '• *Data de vencimento:* ' +
            venc +
            '\n\n' +
            'Caso já tenha realizado o pagamento, desconsidere esta mensagem. ' +
            'Se precisar da 2ª via do boleto ou da chave PIX, basta responder por aqui!' +
            rodape
          )
        }
        if (etapa === 'vencimento') {
          return (
            'Olá, ' +
            nome +
            '!\n\n' +
            'O vencimento da sua pendência' +
            descTxt +
            ' é hoje.\n\n' +
            '• *Valor:* ' +
            valor +
            parcTxt +
            '\n' +
            '• *Vencimento:* ' +
            venc +
            '\n\n' +
            'Para facilitar, enviamos abaixo as opções de pagamento:\n' +
            '💠 *PIX* (copia e cola): responda "PIX" que enviamos a chave.\n' +
            '📄 *Boleto*: responda "BOLETO" para receber a 2ª via.\n\n' +
            'Assim que confirmarmos o pagamento, baixamos o título na hora.' +
            rodape
          )
        }
        if (etapa === 'pos_vencimento') {
          return (
            'Prezado(a) ' +
            nome +
            ',\n\n' +
            'Verificamos que a pendência' +
            descTxt +
            ' segue em aberto.\n\n' +
            '• *Valor em aberto:* ' +
            valor +
            parcTxt +
            '\n' +
            '• *Vencimento original:* ' +
            venc +
            '\n\n' +
            'Solicitamos a gentileza de nos encaminhar o comprovante de quitação ou ' +
            'informar a previsão de liquidação para atualização do seu cadastro.\n\n' +
            '💠 *PIX*: responda "PIX" para receber a chave.\n' +
            '📄 *Boleto*: responda "BOLETO" para a 2ª via.' +
            rodape
          )
        }
        return (
          'A/C: ' +
          nome +
          '\n\n' +
          '*PROPOSTA DE ACORDO — REGULARIZAÇÃO DE DÉBITO*\n\n' +
          'Constatamos que o débito' +
          descTxt +
          ' no valor de *' +
          valor +
          '*' +
          parcTxt +
          ', com vencimento em *' +
          venc +
          '*, permanece em aberto.\n\n' +
          'Para facilitar a regularização, preparamos condições especiais de acordo ' +
          'com parcelamento e possíveis descontos.\n\n' +
          'Responda *"QUERO ACORDAR"* para receber a proposta personalizada ou ' +
          'fale com nosso financeiro pelo telefone ' +
          (emitente.telefone || emitente.telefone2 || '') +
          '.\n\n' +
          'Aguardamos seu retorno para evitar o envio do processo para cobrança extrajudicial.' +
          rodape
        )
      }

      function obterEtapaPorAtraso(vencIso, hojeIso) {
        if (!vencIso) return 'pos_vencimento'
        if (vencIso < hojeIso) {
          var atraso = diasEntre(vencIso, hojeIso)
          if (atraso >= 5) return 'proposta_acordo'
          if (atraso >= 1) return 'pos_vencimento'
          return 'vencimento'
        }
        return 'pre_vencimento'
      }

      function registrarHistorico(
        devedorId,
        nome,
        canal,
        tom,
        teor,
        resultado,
        proximoContato,
        valor,
      ) {
        try {
          var col = $app.findCollectionByNameOrId('cobrancas_historico')
          var rec = new Record(col)
          if (devedorId) rec.set('devedor', devedorId)
          rec.set('nome_contato', nome)
          rec.set('canal', canal)
          rec.set('data_hora', new Date().toISOString())
          rec.set('tom', tom)
          if (teor) rec.set('teor_mensagem', teor)
          if (resultado) rec.set('resultado', resultado)
          if (proximoContato) rec.set('data_proximo_contato', proximoContato)
          if (valor !== undefined && valor !== null) rec.set('valor_cobrado', valor)
          rec.set('sucesso', resultado === 'pagou')
          $app.save(rec)
        } catch (err) {
          console.log('[REGUA] Erro ao registrar histórico:', err)
        }
      }

      function registrarAuditoria(detalhe) {
        try {
          var col = $app.findCollectionByNameOrId('audit_log')
          var rec = new Record(col)
          rec.set('acao', 'Régua de Cobrança Automática')
          rec.set('area', 'Cobrança')
          rec.set('detalhe', detalhe)
          $app.save(rec)
        } catch (_) {}
      }

      function enviarWhatsApp(telefone, texto) {
        var evolutionServerUrl =
          $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
        var evolutionApiKey =
          $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
        var evolutionInstance = $os.getenv('EVOLUTION_INSTANCE_NAME') || ''
        // Instância padrão cadastrada na tela de Instâncias WhatsApp tem prioridade sobre a env
        if (!evolutionInstance) {
          try {
            var padrao = $app.findFirstRecordByFilter(
              'whatsapp_instancias',
              'padrao_cobranca = true && status = "conectada"',
            )
            if (padrao) evolutionInstance = padrao.getString('nome')
          } catch (_) {}
        }
        var phoneNumberId = $os.getenv('META_PHONE_NUMBER_ID') || ''
        var accessToken = $os.getenv('META_ACCESS_TOKEN') || ''

        var hasEvolution = Boolean(evolutionServerUrl && evolutionApiKey && evolutionInstance)
        var hasMeta = Boolean(phoneNumberId && accessToken)

        if (!hasEvolution && !hasMeta) {
          return {
            ok: false,
            motivo: 'sem_credenciais',
            erro: 'Credenciais de WhatsApp não configuradas.',
          }
        }

        var telefoneLimpo = limparTelefone(telefone)
        if (!telefoneLimpo) {
          return { ok: false, motivo: 'sem_telefone', erro: 'Devedor sem telefone.' }
        }

        if (hasEvolution) {
          try {
            var base = evolutionServerUrl
            if (base.endsWith('/')) base = base.slice(0, -1)
            var res = $http.send({
              url: base + '/message/sendText/' + encodeURIComponent(evolutionInstance),
              method: 'POST',
              headers: { 'Content-Type': 'application/json', apikey: evolutionApiKey },
              body: JSON.stringify({
                number: telefoneLimpo,
                text: texto,
                delay: 800,
                linkPreview: false,
              }),
              timeout: 20,
            })
            if (res.statusCode >= 200 && res.statusCode < 300) {
              var body = res.json || {}
              var wamId =
                (body.key && body.key.id) ||
                (body.messages &&
                  body.messages[0] &&
                  body.messages[0].key &&
                  body.messages[0].key.id) ||
                'evo_' + Date.now()
              return { ok: true, wamId: wamId, canal: 'Evolution' }
            }
          } catch (errEvo) {
            console.log('[REGUA] Falha Evolution:', errEvo.message)
          }
        }

        if (hasMeta) {
          try {
            var res2 = $http.send({
              url: 'https://graph.facebook.com/v20.0/' + phoneNumberId + '/messages',
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: 'Bearer ' + accessToken,
              },
              body: JSON.stringify({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: telefoneLimpo,
                type: 'text',
                text: { preview_url: false, body: texto },
              }),
              timeout: 20,
            })
            if (res2.statusCode >= 200 && res2.statusCode < 300) {
              var body2 = res2.json || {}
              var wamId2 =
                (body2.messages && body2.messages[0] && body2.messages[0].id) ||
                'meta_' + Date.now()
              return { ok: true, wamId: wamId2, canal: 'Meta' }
            }
          } catch (errMeta) {
            console.log('[REGUA] Falha Meta:', errMeta.message)
          }
        }

        return { ok: false, motivo: 'falha_envio', erro: 'Falha no envio via WhatsApp.' }
      }

      // ============ Execução principal ============
      var relatorio = {
        success: true,
        executadoEm: agoraIso,
        totalDevedores: 0,
        enviados: 0,
        ignoradosSemContato: 0,
        semConsentimento: 0,
        pausados: 0,
        concluidos: 0,
        erros: 0,
        detalhes: [],
      }

      var registros = []
      try {
        registros = $app.findRecordsByFilter(
          'regua_cobranca',
          'ativo = true',
          'proxima_data',
          5000,
          0,
        )
      } catch (err) {
        return e.json(500, { success: false, error: String(err) })
      }

      var emitente = obterEmitente()

      for (var i = 0; i < registros.length; i++) {
        var reg = registros[i]
        relatorio.totalDevedores++

        if (!reg.getBool('ativo')) {
          relatorio.pausados++
          continue
        }

        var devedorId = reg.getString('devedor')
        var devedor = null
        try {
          devedor = $app.findRecordById('devedores', devedorId)
        } catch (_) {}

        if (!devedor) {
          reg.set('ativo', false)
          reg.set('observacao', 'Devedor não encontrado; régua desativada.')
          $app.save(reg)
          relatorio.erros++
          relatorio.detalhes.push({
            devedor: devedorId,
            etapa: reg.getString('etapa'),
            canal: '',
            ok: false,
            erro: 'devedor_nao_encontrado',
          })
          continue
        }

        var valorAberto = devedor.getFloat('valor_em_aberto') || 0
        var statusDev = devedor.getString('status')
        if (valorAberto <= 0 || statusDev === 'Pago/Quitado') {
          reg.set('etapa', 'concluida')
          reg.set('ativo', false)
          reg.set('observacao', 'Débito quitado; régua concluída automaticamente.')
          $app.save(reg)
          relatorio.concluidos++
          continue
        }

        var vencStr = devedor.getString('data_vencimento')
        var vencIso = vencStr ? vencStr.slice(0, 10) : ''
        var etapaAtual = reg.getString('etapa') || 'pre_vencimento'
        var etapaDesejada = obterEtapaPorAtraso(vencIso, hojeIso)

        var ordem = {
          pre_vencimento: 0,
          vencimento: 1,
          pos_vencimento: 2,
          proposta_acordo: 3,
          concluida: 4,
          pausada: 5,
        }
        if ((ordem[etapaDesejada] || 0) < (ordem[etapaAtual] || 0)) {
          etapaDesejada = etapaAtual
        }

        var proximaStr = reg.getString('proxima_data')
        var deveEnviarHoje = false
        if (etapaDesejada === 'pre_vencimento' && etapaAtual === 'pre_vencimento') {
          var diasAteVenc = vencIso ? diasEntre(hojeIso, vencIso) : 99
          if (diasAteVenc <= 3 && diasAteVenc >= 0) deveEnviarHoje = true
        } else if (etapaDesejada !== etapaAtual) {
          deveEnviarHoje = true
        } else if (proximaStr && proximaStr.slice(0, 10) <= hojeIso) {
          deveEnviarHoje = true
        }

        if (!deveEnviarHoje) {
          if (!proximaStr) {
            var prox = new Date(agora.getTime() + 1 * 86400000)
            reg.set('proxima_data', prox.toISOString())
            $app.save(reg)
          }
          continue
        }

        var canal = reg.getString('canal') || 'WhatsApp'
        var telefone = devedor.getString('whatsapp') || devedor.getString('telefone')
        var email = devedor.getString('email')
        var consentimento = devedor.getBool('consentimento_whatsapp')

        var resultadoEnvio = { ok: false, motivo: 'sem_canal' }
        var tom = 'Leve e Amigável'
        if (etapaDesejada === 'pos_vencimento') tom = 'Formal e Direto'
        if (etapaDesejada === 'proposta_acordo') tom = 'Firme'

        var texto = gerarMensagem(etapaDesejada, devedor, emitente)

        if (canal === 'WhatsApp') {
          if (!consentimento) {
            reg.set(
              'observacao',
              'Sem consentimento LGPD para WhatsApp. Aguardando confirmação manual.',
            )
            reg.set('ativo', false)
            $app.save(reg)
            relatorio.semConsentimento++
            relatorio.detalhes.push({
              devedor: devedor.getString('nome'),
              etapa: etapaDesejada,
              canal: 'WhatsApp',
              ok: false,
              erro: 'sem_consentimento_lgpd',
            })
            continue
          }
          if (!telefone) {
            if (email) {
              canal = 'E-mail'
            } else {
              reg.set(
                'observacao',
                'Devedor sem WhatsApp nem e-mail; aguardando cadastro de contato.',
              )
              reg.set('ativo', false)
              $app.save(reg)
              relatorio.ignoradosSemContato++
              relatorio.detalhes.push({
                devedor: devedor.getString('nome'),
                etapa: etapaDesejada,
                canal: 'Nenhum',
                ok: false,
                erro: 'sem_contato',
              })
              continue
            }
          } else {
            resultadoEnvio = enviarWhatsApp(telefone, texto)
          }
        }

        if (canal === 'E-mail') {
          resultadoEnvio = { ok: true, motivo: 'email_registrado', canal: 'E-mail' }
        }

        if (resultadoEnvio.ok) {
          var contatos = reg.getInt('contatos_enviados') || 0
          reg.set('contatos_enviados', contatos + 1)
          reg.set('etapa', etapaDesejada)
          reg.set('ultima_execucao', agoraIso)

          var proximoContato = null
          if (etapaDesejada === 'pre_vencimento' && vencIso) {
            proximoContato = new Date(vencIso + 'T12:00:00Z').toISOString()
          } else if (etapaDesejada === 'vencimento') {
            proximoContato = new Date(agora.getTime() + 1 * 86400000).toISOString()
          } else if (etapaDesejada === 'pos_vencimento') {
            proximoContato = new Date(agora.getTime() + 4 * 86400000).toISOString()
          } else if (etapaDesejada === 'proposta_acordo') {
            proximoContato = new Date(agora.getTime() + 5 * 86400000).toISOString()
          }

          reg.set('proxima_data', proximoContato || agoraIso)
          reg.set(
            'observacao',
            'Etapa ' + etapaDesejada + ' executada em ' + formatarData(hojeIso) + '.',
          )
          $app.save(reg)

          registrarHistorico(
            devedorId,
            devedor.getString('nome'),
            canal,
            tom,
            texto,
            'sem_resposta',
            proximoContato,
            valorAberto,
          )

          relatorio.enviados++
          relatorio.detalhes.push({
            devedor: devedor.getString('nome'),
            etapa: etapaDesejada,
            canal: canal,
            ok: true,
          })
        } else {
          relatorio.erros++
          relatorio.detalhes.push({
            devedor: devedor.getString('nome'),
            etapa: etapaDesejada,
            canal: canal,
            ok: false,
            erro: resultadoEnvio.erro || resultadoEnvio.motivo,
          })
          reg.set('observacao', 'Falha no envio: ' + (resultadoEnvio.erro || resultadoEnvio.motivo))
          reg.set('ultima_execucao', agoraIso)
          var dRetry2 = new Date(agora.getTime() + 1 * 86400000)
          reg.set('proxima_data', dRetry2.toISOString())
          $app.save(reg)
        }
      }

      registrarAuditoria(
        'Régua executada via endpoint: ' +
          relatorio.totalDevedores +
          ' devedores analisados, ' +
          relatorio.enviados +
          ' contatos enviados, ' +
          relatorio.semConsentimento +
          ' sem consentimento, ' +
          relatorio.erros +
          ' erros.',
      )

      return e.json(200, relatorio)
    } catch (err) {
      console.log('[REGUA] Erro no endpoint manual:', err)
      return e.json(500, { success: false, error: String(err) })
    }
  },
  $apis.requireAuth(),
)
