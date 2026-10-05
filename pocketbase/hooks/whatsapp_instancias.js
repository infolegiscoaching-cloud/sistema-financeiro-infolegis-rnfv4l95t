// ============================================================
// API de Instâncias WhatsApp (Evolution API) — Sistema Financeiro Infolegis
// Endpoints (autenticados):
//   GET    /backend/v1/whatsapp/instancias             — lista + status real
//   POST   /backend/v1/whatsapp/instancias             — cria registro + cria na Evolution
//   GET    /backend/v1/whatsapp/instancias/{id}/qr     — QR/pairing code
//   GET    /backend/v1/whatsapp/instancias/{id}/status — sincroniza status
//   POST   /backend/v1/whatsapp/instancias/{id}/conectar — novo QR (reinicia)
//   DELETE /backend/v1/whatsapp/instancias/{id}        — remove
//   POST   /backend/v1/whatsapp/instancias/{id}/teste  — mensagem de teste
//
// REGRA DA PLATAFORMA: toda a lógica fica DENTRO dos callbacks (routerAdd).
// ============================================================

routerAdd('GET', '/backend/v1/whatsapp/instancias', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var res = $http.send({
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      })
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function waEstadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectada'
    if (s === 'connecting') return 'connecting'
    if (s === 'close' || s === 'closed') return 'desconectada'
    return 'desconectada'
  }

  try {
    var registros = $app.findRecordsByFilter('whatsapp_instancias', '', 'created', 200, 0)
    var lista = []
    for (var i = 0; i < registros.length; i++) {
      var r = registros[i]
      var nome = r.getString('nome')
      var st = waChamada('GET', '/instance/connectionState/' + encodeURIComponent(nome))
      var statusReal = r.getString('status')
      if (st.ok && st.data && st.data.instance) {
        statusReal = waEstadoParaStatus(st.data.instance.state)
        if (statusReal !== r.getString('status')) {
          r.set('status', statusReal)
          try {
            $app.save(r)
          } catch (_) {}
        }
      }
      lista.push({
        id: r.id,
        nome: nome,
        numero: r.getString('numero'),
        setor: r.getString('setor'),
        finalidade: r.getString('finalidade'),
        status: statusReal,
        padrao_cobranca: r.getBool('padrao_cobranca'),
        observacao: r.getString('observacao'),
        created: r.getString('created'),
        updated: r.getString('updated'),
      })
    }
    return e.json(200, { success: true, instancias: lista })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('POST', '/backend/v1/whatsapp/instancias', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path, body) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      }
      if (body !== undefined && body !== null) opts.body = JSON.stringify(body)
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function registrarAuditoria(detalhe) {
    try {
      var col = $app.findCollectionByNameOrId('audit_log')
      var rec = new Record(col)
      rec.set('acao', 'Instâncias WhatsApp')
      rec.set('area', 'Configurações')
      rec.set('detalhe', detalhe)
      $app.save(rec)
    } catch (_) {}
  }

  try {
    var dados = e.requestInfo().body || {}
    var nome = String(dados.nome || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '')
    var numero = String(dados.numero || '').replace(/\D/g, '')
    var setor = String(dados.setor || '').trim()
    var finalidade = String(dados.finalidade || 'outro')
    var padrao = Boolean(dados.padrao_cobranca)

    if (!nome || nome.length < 2) {
      return e.json(400, { success: false, error: 'Informe um nome válido para a instância.' })
    }

    var existe = null
    try {
      existe = $app.findFirstRecordByFilter('whatsapp_instancias', "nome = '" + nome + "'")
    } catch (_) {}
    if (existe) {
      return e.json(400, { success: false, error: 'Já existe uma instância com esse nome.' })
    }

    var criacao = waChamada('POST', '/instance/create', {
      instanceName: nome,
      qrcode: true,
      integration: 'WHATSAPP-BAILEYS',
    })
    if (!criacao.ok) {
      var msgErro =
        (criacao.data && criacao.data.response && criacao.data.response.message) ||
        (criacao.data && criacao.data.message) ||
        'Falha ao criar instância na Evolution (HTTP ' + criacao.status + ')'
      return e.json(502, { success: false, error: msgErro })
    }

    if (padrao) {
      var outros = $app.findRecordsByFilter('whatsapp_instancias', '', '', 200, 0)
      for (var j = 0; j < outros.length; j++) {
        if (outros[j].getBool('padrao_cobranca')) {
          outros[j].set('padrao_cobranca', false)
          $app.save(outros[j])
        }
      }
    }

    var col = $app.findCollectionByNameOrId('whatsapp_instancias')
    var rec = new Record(col)
    rec.set('nome', nome)
    rec.set('numero', numero)
    rec.set('setor', setor)
    rec.set('finalidade', finalidade)
    rec.set('status', 'connecting')
    rec.set('padrao_cobranca', padrao)
    rec.set('observacao', String(dados.observacao || ''))
    $app.save(rec)

    registrarAuditoria('Instância WhatsApp criada: ' + nome + ' (' + numero + ')')

    return e.json(200, {
      success: true,
      id: rec.id,
      nome: nome,
      status: 'connecting',
      message: 'Instância criada. Gere o QR code para parear o chip.',
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('GET', '/backend/v1/whatsapp/instancias/{id}/qr', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var res = $http.send({
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      })
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function waEstadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectada'
    if (s === 'connecting') return 'connecting'
    if (s === 'close' || s === 'closed') return 'desconectada'
    return 'desconectada'
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_instancias', id)
    var nome = rec.getString('nome')
    var numero = rec.getString('numero').replace(/\D/g, '')

    var path = '/instance/connect/' + encodeURIComponent(nome)
    if (numero) path += '?number=' + numero
    var res = waChamada('GET', path)

    var qrBase64 = ''
    var pairingCode = ''
    if (res.ok && res.data) {
      qrBase64 = res.data.base64 || ''
      pairingCode = res.data.pairingCode || ''
    }

    var status = 'desconectada'
    var st = waChamada('GET', '/instance/connectionState/' + encodeURIComponent(nome))
    if (st.ok && st.data && st.data.instance) {
      status = waEstadoParaStatus(st.data.instance.state)
      if (status !== rec.getString('status')) {
        rec.set('status', status)
        try {
          $app.save(rec)
        } catch (_) {}
      }
    }

    return e.json(200, {
      success: true,
      nome: nome,
      status: status,
      qr: qrBase64,
      pairingCode: pairingCode,
      expiraEmSegundos: 60,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('GET', '/backend/v1/whatsapp/instancias/{id}/status', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var res = $http.send({
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      })
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function waEstadoParaStatus(estado) {
    var s = String(estado || '').toLowerCase()
    if (s === 'open') return 'conectada'
    if (s === 'connecting') return 'connecting'
    if (s === 'close' || s === 'closed') return 'desconectada'
    return 'desconectada'
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_instancias', id)
    var nome = rec.getString('nome')
    var st = waChamada('GET', '/instance/connectionState/' + encodeURIComponent(nome))
    var status = rec.getString('status')
    if (st.ok && st.data && st.data.instance) {
      status = waEstadoParaStatus(st.data.instance.state)
      if (status !== rec.getString('status')) {
        rec.set('status', status)
        $app.save(rec)
      }
      return e.json(200, { success: true, nome: nome, status: status })
    }
    return e.json(200, {
      success: true,
      nome: nome,
      status: status,
      aviso: st.erro || 'Sem resposta da Evolution',
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('POST', '/backend/v1/whatsapp/instancias/{id}/conectar', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path, body) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      }
      if (body !== undefined && body !== null) opts.body = JSON.stringify(body)
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_instancias', id)
    var nome = rec.getString('nome')
    var numero = rec.getString('numero').replace(/\D/g, '')

    waChamada('POST', '/instance/restart/' + encodeURIComponent(nome), {})
    var path = '/instance/connect/' + encodeURIComponent(nome)
    if (numero) path += '?number=' + numero
    var res = waChamada('GET', path)

    var qrBase64 = res.ok && res.data ? res.data.base64 || '' : ''
    var pairingCode = res.ok && res.data ? res.data.pairingCode || '' : ''

    return e.json(200, {
      success: true,
      qr: qrBase64,
      pairingCode: pairingCode,
      aviso: res.ok ? '' : res.erro || 'Falha ao pedir novo QR',
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('DELETE', '/backend/v1/whatsapp/instancias/{id}', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var res = $http.send({
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      })
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function registrarAuditoria(detalhe) {
    try {
      var col = $app.findCollectionByNameOrId('audit_log')
      var rec = new Record(col)
      rec.set('acao', 'Instâncias WhatsApp')
      rec.set('area', 'Configurações')
      rec.set('detalhe', detalhe)
      $app.save(rec)
    } catch (_) {}
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_instancias', id)
    var nome = rec.getString('nome')

    waChamada('DELETE', '/instance/delete/' + encodeURIComponent(nome))
    $app.delete(rec)

    registrarAuditoria('Instância WhatsApp removida: ' + nome)
    return e.json(200, { success: true, message: 'Instância ' + nome + ' removida.' })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

// ============================================================
// POST /backend/v1/whatsapp/enviar — envio direto por instância (usado pelos
// botões "Enviar via WhatsApp (API)" das modais de cobrança)
// Body: { instancia?: nome, numero: destino, texto: mensagem }
// Sem instancia informada, usa a padrão de cobrança conectada.
// ============================================================
routerAdd('POST', '/backend/v1/whatsapp/enviar', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path, body) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      }
      if (body !== undefined && body !== null) opts.body = JSON.stringify(body)
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function registrarAuditoria(detalhe) {
    try {
      var col = $app.findCollectionByNameOrId('audit_log')
      var rec = new Record(col)
      rec.set('acao', 'Envio WhatsApp direto')
      rec.set('area', 'Cobrança')
      rec.set('detalhe', detalhe)
      $app.save(rec)
    } catch (_) {}
  }

  try {
    var dados = e.requestInfo().body || {}
    var destino = String(dados.numero || '').replace(/\D/g, '')
    var texto = String(dados.texto || '')
    var nomeInstancia = String(dados.instancia || '')

    if (!destino) return e.json(400, { success: false, error: 'Informe o número de destino.' })
    if (!texto) return e.json(400, { success: false, error: 'Informe o texto da mensagem.' })
    if (destino.length === 10 || destino.length === 11) destino = '55' + destino

    // Resolve a instância: explícita > padrão de cobrança conectada > primeira conectada > env
    if (!nomeInstancia) {
      try {
        var padrao = $app.findFirstRecordByFilter(
          'whatsapp_instancias',
          'padrao_cobranca = true && status = "conectada"',
        )
        if (padrao) nomeInstancia = padrao.getString('nome')
      } catch (_) {}
    }
    if (!nomeInstancia) {
      try {
        var padraoCadastrada = $app.findFirstRecordByFilter(
          'whatsapp_instancias',
          'padrao_cobranca = true',
        )
        if (padraoCadastrada && padraoCadastrada.getString('status') !== 'conectada') {
          return e.json(409, {
            success: false,
            error:
              'Instância WhatsApp padrão de cobrança ("' +
              padraoCadastrada.getString('nome') +
              '") não conectada — conecte em Configurações → Instâncias WhatsApp.',
          })
        }
      } catch (_) {}
    }
    if (!nomeInstancia) {
      try {
        var qualquer = $app.findFirstRecordByFilter('whatsapp_instancias', 'status = "conectada"')
        if (qualquer) nomeInstancia = qualquer.getString('nome')
      } catch (_) {}
    }
    if (!nomeInstancia) {
      var envInst = $os.getenv('EVOLUTION_INSTANCE_NAME') || ''
      if (envInst) nomeInstancia = envInst
    }
    if (!nomeInstancia) {
      return e.json(400, {
        success: false,
        error: 'Instância WhatsApp não conectada — conecte em Configurações → Instâncias WhatsApp.',
      })
    }

    var res = waChamada('POST', '/message/sendText/' + encodeURIComponent(nomeInstancia), {
      number: destino,
      text: texto,
      delay: 500,
      linkPreview: false,
    })

    registrarAuditoria(
      'Envio direto via ' + nomeInstancia + ' para ' + destino + ': ' + (res.ok ? 'OK' : 'FALHA'),
    )
    if (res.ok) {
      return e.json(200, {
        success: true,
        instancia: nomeInstancia,
        message: 'Mensagem enviada para ' + destino + '.',
      })
    }
    return e.json(502, {
      success: false,
      error:
        (res.data && res.data.response && res.data.response.message) ||
        res.erro ||
        'Falha no envio pela instância ' + nomeInstancia,
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})

routerAdd('POST', '/backend/v1/whatsapp/instancias/{id}/teste', (e) => {
  function waBaseUrl() {
    var base = $os.getenv('EVOLUTION_API_URL') || $os.getenv('EVOLUTION_SERVER_URL') || ''
    if (base.endsWith('/')) base = base.slice(0, -1)
    return base
  }
  function waApiKey() {
    return $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
  }
  function waChamada(metodo, path, body) {
    var base = waBaseUrl()
    var key = waApiKey()
    if (!base || !key) return { ok: false, status: 0, erro: 'Evolution API não configurada.' }
    try {
      var opts = {
        url: base + path,
        method: metodo,
        headers: { 'Content-Type': 'application/json', apikey: key },
        timeout: 25,
      }
      if (body !== undefined && body !== null) opts.body = JSON.stringify(body)
      var res = $http.send(opts)
      var parsed = {}
      try {
        parsed = res.json || {}
      } catch (_) {}
      return {
        ok: res.statusCode >= 200 && res.statusCode < 300,
        status: res.statusCode,
        data: parsed,
      }
    } catch (err) {
      return { ok: false, status: 0, erro: String(err && err.message ? err.message : err) }
    }
  }
  function registrarAuditoria(detalhe) {
    try {
      var col = $app.findCollectionByNameOrId('audit_log')
      var rec = new Record(col)
      rec.set('acao', 'Instâncias WhatsApp')
      rec.set('area', 'Configurações')
      rec.set('detalhe', detalhe)
      $app.save(rec)
    } catch (_) {}
  }

  try {
    var id = e.request.pathValue('id')
    var rec = $app.findRecordById('whatsapp_instancias', id)
    var nome = rec.getString('nome')
    var dados = e.requestInfo().body || {}
    var destino = String(dados.numero || '').replace(/\D/g, '')
    if (rec.getString('status') !== 'conectada') {
      return e.json(409, {
        success: false,
        error:
          'Instância não conectada — gere o QR primeiro (botão Conectar na tela de Instâncias WhatsApp).',
      })
    }
    if (!destino) {
      return e.json(400, { success: false, error: 'Informe o número de destino do teste.' })
    }
    if (destino.length === 10 || destino.length === 11) destino = '55' + destino

    var res = waChamada('POST', '/message/sendText/' + encodeURIComponent(nome), {
      number: destino,
      text: String(
        dados.texto ||
          '✅ Teste de envio — Sistema Financeiro Infolegis. Se você recebeu esta mensagem, a régua de cobrança está pronta!',
      ),
      delay: 500,
      linkPreview: false,
    })

    registrarAuditoria(
      'Teste de envio WhatsApp via ' + nome + ' para ' + destino + ': ' + (res.ok ? 'OK' : 'FALHA'),
    )
    if (res.ok) {
      return e.json(200, { success: true, message: 'Mensagem enviada para ' + destino + '.' })
    }
    return e.json(502, {
      success: false,
      error:
        (res.data && res.data.response && res.data.response.message) ||
        res.erro ||
        'Falha no envio',
    })
  } catch (err) {
    return e.json(500, { success: false, error: String(err) })
  }
})
