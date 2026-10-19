// ============================================================
// AGENT CHAT (Financeiro Infolegis) — cérebro Groq (grátis)
// + fallback Ollama VPS. Modelo mantido: openai/gpt-oss-120b
// Suporte a TODAS as coleções do sistema com contexto analítico
// e capacidade de propor AÇÕES com confirmação prévia antes de gravar.
//
// Endpoints:
//  POST /backend/v1/agent/chat-stream (SSE)
//  POST /backend/v1/agent/chat (JSON)
//  POST /backend/v1/agent/execute-action (Execução com confirmação)
//  GET  /backend/v1/agent/conversations
//  GET  /backend/v1/agent/conversations/{id}/messages
// ============================================================

routerAdd('POST', '/backend/v1/agent/chat-stream', (e) => {
  try {
    const utils = require(`${__hooks}/agent_utils.pb.js`)

    const body = e.requestInfo().body || {}
    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    if (!body.message || !String(body.message).trim()) {
      return e.badRequestError('A mensagem é obrigatória')
    }

    const userRole = authUser.getString('role') || 'Operador'
    const userName = authUser.getString('name') || 'Usuário'

    if (body.adminOnly && userRole !== 'Administrador') {
      return e.forbiddenError('Acesso restrito ao perfil de Administrador')
    }

    const msgCol = $app.findCollectionByNameOrId('agent_messages')
    let conversationId = String(body.conversation_id || '')
    if (!conversationId) {
      const conv = new Record(msgCol)
      conv.set('user', userId)
      conv.set('role', 'system')
      conv.set(
        'conversation_id',
        'conv_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
      )
      conv.set('content', 'Nova conversa: ' + String(body.message).substring(0, 60))
      $app.save(conv)
      conversationId = conv.getString('conversation_id')
    }

    const history = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + conversationId + '" && role != "system"',
      'created',
      30,
      0,
    )

    const contextoBanco = utils.buscarContextoBanco(body.message, userRole)
    const FIN_SYSTEM_PROMPT = utils.montarSystemPrompt(userRole, userName, contextoBanco)

    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT }]
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: String(body.message) })

    // LLM call — Gemini → Groq 120b → Nemotron 550B → Cloudflare → Ollama
    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const NVIDIA_KEY = $secrets.get('NVIDIA_API_KEY') || $os.getenv('NVIDIA_API_KEY') || ''
    const CF_ACCOUNT = $secrets.get('CF_ACCOUNT_ID') || $os.getenv('CF_ACCOUNT_ID') || ''
    const CF_TOKEN = $secrets.get('CF_API_TOKEN') || $os.getenv('CF_API_TOKEN') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GEMINI_KEY) {
      try {
        const gemContents = []
        for (let gi = 0; gi < messages.length; gi++) {
          gemContents.push({
            role: messages[gi].role === 'assistant' ? 'model' : 'user',
            parts: [{ text: messages[gi].content }],
          })
        }
        const gemRes = $http.send({
          url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({
            contents: gemContents,
            generationConfig: { maxOutputTokens: 1400, temperature: 0.3 },
          }),
          timeout: 60,
        })
        const gemJson = gemRes.json || {}
        const gemParts =
          (gemJson.candidates &&
            gemJson.candidates[0] &&
            gemJson.candidates[0].content &&
            gemJson.candidates[0].content.parts) ||
          []
        let gemText = ''
        for (let gpi = 0; gpi < gemParts.length; gpi++) {
          if (gemParts[gpi].text) gemText += gemParts[gpi].text
        }
        content = gemText.trim()
        if (content) engine = 'gemini'
      } catch (gemErr) {
        console.log('[agent_chat] Gemini falhou, tentando Groq:', gemErr && gemErr.message)
      }
    }

    if (!content && GROQ_KEY) {
      try {
        const res = $http.send({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            messages: messages,
            max_tokens: 1400,
            reasoning_effort: 'low',
            temperature: 0.3,
          }),
          timeout: 60,
        })
        const rj = res.json || {}
        content = String(
          (rj.choices && rj.choices[0] && rj.choices[0].message && rj.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'groq-120b'
      } catch (gErr) {
        console.log('[agent_chat] Groq falhou:', gErr && gErr.message)
      }
    }

    if (!content && NVIDIA_KEY) {
      try {
        const nvRes = $http.send({
          url: 'https://integrate.api.nvidia.com/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + NVIDIA_KEY },
          body: JSON.stringify({
            model: 'nvidia/nemotron-3-ultra-550b-a55b',
            messages: messages,
            max_tokens: 2000,
            temperature: 0.3,
          }),
          timeout: 120,
        })
        const nvj = nvRes.json || {}
        const nvMsg = (nvj.choices && nvj.choices[0] && nvj.choices[0].message) || {}
        let nvText = String(nvMsg.content || '').trim()
        if (!nvText && nvMsg.reasoning_content) {
          nvText = String(nvMsg.reasoning_content).trim()
        }
        content = nvText
        if (content) engine = 'nemotron-550b'
      } catch (nvErr) {
        console.log('[agent_chat] Nemotron falhou:', nvErr && nvErr.message)
      }
    }

    if (!content && CF_ACCOUNT && CF_TOKEN) {
      try {
        const cfRes = $http.send({
          url:
            'https://api.cloudflare.com/client/v4/accounts/' +
            CF_ACCOUNT +
            '/ai/run/@cf/meta/llama-3.1-8b-instruct',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CF_TOKEN },
          body: JSON.stringify({ messages: messages, max_tokens: 1400 }),
          timeout: 60,
        })
        const cfj = cfRes.json || {}
        content = String(
          (cfj.result &&
            cfj.result.choices &&
            cfj.result.choices[0] &&
            cfj.result.choices[0].message &&
            cfj.result.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'cloudflare'
      } catch (cfErr) {
        console.log('[agent_chat] Cloudflare falhou:', cfErr && cfErr.message)
      }
    }

    if (!content && OLLAMA_URL) {
      try {
        const res2 = $http.send({
          url: OLLAMA_URL + '/api/chat',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'qwen2.5:14b', messages: messages, stream: false }),
          timeout: 120,
        })
        const rj2 = res2.json || {}
        content = String((rj2.message && rj2.message.content) || '').trim()
        if (content) engine = 'ollama'
      } catch (oErr) {
        console.log('[agent_chat] Ollama falhou:', oErr && oErr.message)
      }
    }

    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível (Groq e Ollama).' })
    }

    // Persistir mensagens
    const um = new Record(msgCol)
    um.set('user', userId)
    um.set('conversation_id', conversationId)
    um.set('role', 'user')
    um.set('content', String(body.message))
    $app.save(um)

    const am = new Record(msgCol)
    am.set('user', userId)
    am.set('conversation_id', conversationId)
    am.set('role', 'assistant')
    am.set('content', content)
    am.set('engine', engine)
    $app.save(am)

    // SSE
    const streamBlocks = []
    streamBlocks.push('event: chunk\ndata: ' + JSON.stringify({ content: content }) + '\n\n')
    streamBlocks.push(
      'event: done\ndata: ' +
        JSON.stringify({
          conversation_id: conversationId,
          message_id: 'groq_' + new Date().getTime(),
        }) +
        '\n\n',
    )
    let blockIdx = 0
    const customIter = {
      next: () => {
        if (blockIdx < streamBlocks.length) {
          const val = streamBlocks[blockIdx++]
          return { value: val, done: false }
        }
        return { done: true }
      },
    }
    e.response.header().set('Content-Type', 'text/event-stream')
    e.response.header().set('Cache-Control', 'no-cache')
    e.response.header().set('X-Conversation-Id', conversationId)
    $response.stream(e, customIter)
  } catch (err) {
    return e.json(500, {
      error: (err && err.message) || 'Erro interno no processamento do agente',
    })
  }
})

routerAdd('POST', '/backend/v1/agent/chat', (e) => {
  try {
    const utils = require(`${__hooks}/agent_utils.pb.js`)

    const body = e.requestInfo().body || {}
    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    if (!body.message || !String(body.message).trim()) {
      return e.badRequestError('A mensagem é obrigatória')
    }

    const userRole = authUser.getString('role') || 'Operador'
    const userName = authUser.getString('name') || 'Usuário'

    if (body.adminOnly && userRole !== 'Administrador') {
      return e.forbiddenError('Acesso restrito ao perfil de Administrador')
    }

    const col = $app.findCollectionByNameOrId('agent_messages')
    let conversationId = String(body.conversation_id || '')
    if (!conversationId) {
      const conv = new Record(col)
      conv.set('user', userId)
      conv.set('role', 'system')
      conv.set(
        'conversation_id',
        'conv_' + new Date().getTime() + '_' + Math.floor(Math.random() * 100000),
      )
      conv.set('content', 'Nova conversa: ' + String(body.message).substring(0, 60))
      $app.save(conv)
      conversationId = conv.getString('conversation_id')
    }

    const history = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + conversationId + '" && role != "system"',
      'created',
      30,
      0,
    )

    const contextoBanco = utils.buscarContextoBanco(body.message, userRole)
    const FIN_SYSTEM_PROMPT = utils.montarSystemPrompt(userRole, userName, contextoBanco)

    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT }]
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: String(body.message) })

    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const NVIDIA_KEY = $secrets.get('NVIDIA_API_KEY') || $os.getenv('NVIDIA_API_KEY') || ''
    const CF_ACCOUNT = $secrets.get('CF_ACCOUNT_ID') || $os.getenv('CF_ACCOUNT_ID') || ''
    const CF_TOKEN = $secrets.get('CF_API_TOKEN') || $os.getenv('CF_API_TOKEN') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GEMINI_KEY) {
      try {
        const gemContents = []
        for (let gi = 0; gi < messages.length; gi++) {
          gemContents.push({
            role: messages[gi].role === 'assistant' ? 'model' : 'user',
            parts: [{ text: messages[gi].content }],
          })
        }
        const gemRes = $http.send({
          url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
          body: JSON.stringify({
            contents: gemContents,
            generationConfig: { maxOutputTokens: 1400, temperature: 0.3 },
          }),
          timeout: 60,
        })
        const gemJson = gemRes.json || {}
        const gemParts =
          (gemJson.candidates &&
            gemJson.candidates[0] &&
            gemJson.candidates[0].content &&
            gemJson.candidates[0].content.parts) ||
          []
        let gemText = ''
        for (let gpi = 0; gpi < gemParts.length; gpi++) {
          if (gemParts[gpi].text) gemText += gemParts[gpi].text
        }
        content = gemText.trim()
        if (content) engine = 'gemini'
      } catch (gemErr) {
        console.log('[agent_chat] Gemini falhou, tentando Groq:', gemErr && gemErr.message)
      }
    }

    if (!content && GROQ_KEY) {
      try {
        const res = $http.send({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            messages: messages,
            max_tokens: 1400,
            reasoning_effort: 'low',
            temperature: 0.3,
          }),
          timeout: 60,
        })
        const rj = res.json || {}
        content = String(
          (rj.choices && rj.choices[0] && rj.choices[0].message && rj.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'groq-120b'
      } catch (gErr) {
        console.log('[agent_chat] Groq falhou:', gErr && gErr.message)
      }
    }

    if (!content && NVIDIA_KEY) {
      try {
        const nvRes = $http.send({
          url: 'https://integrate.api.nvidia.com/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + NVIDIA_KEY },
          body: JSON.stringify({
            model: 'nvidia/nemotron-3-ultra-550b-a55b',
            messages: messages,
            max_tokens: 2000,
            temperature: 0.3,
          }),
          timeout: 120,
        })
        const nvj = nvRes.json || {}
        const nvMsg = (nvj.choices && nvj.choices[0] && nvj.choices[0].message) || {}
        let nvText = String(nvMsg.content || '').trim()
        if (!nvText && nvMsg.reasoning_content) {
          nvText = String(nvMsg.reasoning_content).trim()
        }
        content = nvText
        if (content) engine = 'nemotron-550b'
      } catch (nvErr) {
        console.log('[agent_chat] Nemotron falhou:', nvErr && nvErr.message)
      }
    }

    if (!content && CF_ACCOUNT && CF_TOKEN) {
      try {
        const cfRes = $http.send({
          url:
            'https://api.cloudflare.com/client/v4/accounts/' +
            CF_ACCOUNT +
            '/ai/run/@cf/meta/llama-3.1-8b-instruct',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + CF_TOKEN },
          body: JSON.stringify({ messages: messages, max_tokens: 1400 }),
          timeout: 60,
        })
        const cfj = cfRes.json || {}
        content = String(
          (cfj.result &&
            cfj.result.choices &&
            cfj.result.choices[0] &&
            cfj.result.choices[0].message &&
            cfj.result.choices[0].message.content) ||
            '',
        ).trim()
        if (content) engine = 'cloudflare'
      } catch (cfErr) {
        console.log('[agent_chat] Cloudflare falhou:', cfErr && cfErr.message)
      }
    }

    if (!content && OLLAMA_URL) {
      try {
        const res2 = $http.send({
          url: OLLAMA_URL + '/api/chat',
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: 'qwen2.5:14b', messages: messages, stream: false }),
          timeout: 120,
        })
        const rj2 = res2.json || {}
        content = String((rj2.message && rj2.message.content) || '').trim()
        if (content) engine = 'ollama'
      } catch (oErr) {
        console.log('[agent_chat] Ollama falhou:', oErr && oErr.message)
      }
    }

    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível.' })
    }

    const um = new Record(col)
    um.set('user', userId)
    um.set('conversation_id', conversationId)
    um.set('role', 'user')
    um.set('content', String(body.message))
    $app.save(um)
    const am = new Record(col)
    am.set('user', userId)
    am.set('conversation_id', conversationId)
    am.set('role', 'assistant')
    am.set('content', content)
    am.set('engine', engine)
    $app.save(am)

    return e.json(200, {
      conversation_id: conversationId,
      content: content,
      citations: [],
      message_id: 'groq_' + new Date().getTime(),
      iterations: 1,
    })
  } catch (err) {
    return e.json(500, {
      error: (err && err.message) || 'Erro interno no processamento do agente',
    })
  }
})

// Endpoint para executar ação confirmada pelo usuário
routerAdd('POST', '/backend/v1/agent/execute-action', (e) => {
  try {
    const utils = require(`${__hooks}/agent_utils.pb.js`)

    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const userRole = authUser.getString('role') || 'Operador'
    const userName = authUser.getString('name') || 'Usuário'

    const body = e.requestInfo().body || {}
    const action = String(body.action || '').trim()
    const data = body.data || {}
    const conversationId = String(body.conversation_id || '').trim()

    if (!action) {
      return e.badRequestError('Ação não informada')
    }

    // Regra de Permissão: Administrador pode qualquer ação. Demais perfis podem tudo operacional,
    // exceto ações exclusivas de administrador (gestão de usuários, permissões, etc.)
    const ACOES_EXCLUSIVAS_ADMIN = [
      'gerenciar_usuarios',
      'criar_usuario',
      'excluir_usuario',
      'alterar_permissao',
      'editar_usuario',
    ]

    if (userRole !== 'Administrador' && ACOES_EXCLUSIVAS_ADMIN.includes(action)) {
      return e.forbiddenError(
        'Ação exclusiva para usuários com perfil de Administrador. Seu perfil atual (' +
          userRole +
          ') não possui permissão para esta operação.',
      )
    }

    function registrarAuditoria(acao, area, detalhe) {
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const aud = new Record(auditCol)
        aud.set('usuario', userId)
        aud.set('usuario_nome', userName)
        aud.set('usuario_email', authUser.getString('email'))
        aud.set('acao', acao)
        aud.set('area', area)
        aud.set('detalhe', detalhe)
        $app.save(aud)
      } catch (_) {}
    }

    let resultado = { ok: false, mensagem: '' }

    if (action === 'marcar_pago') {
      let contaRec = null
      if (data.conta_id) {
        try {
          contaRec = $app.findRecordById('contas_pagar', data.conta_id)
        } catch (_) {}
      }
      if (!contaRec && data.descricao) {
        const achadas = $app.findRecordsByFilter(
          'contas_pagar',
          'status = "pendente" && descricao ~ "' + data.descricao.replace(/"/g, '') + '"',
          '-created',
          1,
          0,
        )
        if (achadas.length > 0) contaRec = achadas[0]
      }

      if (!contaRec) {
        return e.badRequestError('Conta a pagar não localizada no sistema.')
      }

      const valPago = Number(data.valor_pago || contaRec.getFloat('valor') || 0)
      const dataPag = data.data_pagamento || new Date().toISOString().slice(0, 10)
      const dataPagIso = dataPag + ' 12:00:00.000Z'

      contaRec.set('status', 'pago')
      contaRec.set('valor_pago', valPago)
      contaRec.set('data_pagamento', dataPagIso)
      if (data.tipo_saida) contaRec.set('tipo_saida', data.tipo_saida)
      if (data.forma_pagamento) contaRec.set('forma_pagamento', data.forma_pagamento)
      $app.save(contaRec)

      registrarAuditoria(
        'Secretária IA: Marcar Conta como Paga',
        'Contas a Pagar',
        'Conta "' + contaRec.getString('descricao') + '" marcada como paga via chat.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Conta "' +
          contaRec.getString('descricao') +
          '" foi marcada como paga com sucesso (R$ ' +
          valPago.toFixed(2).replace('.', ',') +
          ').',
        registro_id: contaRec.id,
      }
    } else if (action === 'registrar_despesa') {
      const desc = String(data.descricao || '').trim()
      const val = Number(data.valor || 0)
      if (!desc || val <= 0) {
        return e.badRequestError('Descrição e valor válido maior que zero são obrigatórios.')
      }
      const venc = data.data_vencimento || new Date().toISOString().slice(0, 10)
      const col = $app.findCollectionByNameOrId('contas_pagar')
      const rec = new Record(col)
      rec.set('descricao', desc)
      rec.set('valor', val)
      rec.set('data_vencimento', venc)
      rec.set('status', 'pendente')
      rec.set('tipo_saida', data.tipo_saida || 'pagamento')
      rec.set('setor', data.setor || 'Operacional')
      rec.set('tipo_pessoa', data.tipo_pessoa || 'pj')
      if (data.observacao) rec.set('observacao', data.observacao)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Registrar Despesa',
        'Contas a Pagar',
        'Despesa "' + desc + '" no valor de R$ ' + val + ' cadastrada via chat.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Despesa "' +
          desc +
          '" no valor de R$ ' +
          val.toFixed(2).replace('.', ',') +
          ' registrada com sucesso com vencimento em ' +
          venc +
          '.',
        registro_id: rec.id,
      }
    } else if (action === 'cancelar_acordo') {
      let acordoRec = null
      if (data.acordo_id) {
        try {
          acordoRec = $app.findRecordById('acordos_renegociacao', data.acordo_id)
        } catch (_) {}
      }
      if (!acordoRec && data.codigo) {
        const achados = $app.findRecordsByFilter(
          'acordos_renegociacao',
          'codigo = "' + data.codigo.replace(/"/g, '') + '"',
          '-created',
          1,
          0,
        )
        if (achados.length > 0) acordoRec = achados[0]
      }
      if (!acordoRec) {
        return e.badRequestError('Acordo de renegociação não localizado.')
      }

      acordoRec.set('status', 'Cancelado')
      const motivo = data.motivo || 'Cancelamento solicitado via Secretária IA.'
      const obsAtual = acordoRec.getString('observacao')
      acordoRec.set('observacao', (obsAtual ? obsAtual + '\n' : '') + '[Cancelado]: ' + motivo)
      $app.save(acordoRec)

      registrarAuditoria(
        'Secretária IA: Cancelamento de Acordo',
        'Acordos de Renegociação',
        'Acordo ' + acordoRec.getString('codigo') + ' cancelado via chat.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Acordo de renegociação ' +
          acordoRec.getString('codigo') +
          ' foi cancelado com sucesso no sistema.',
        registro_id: acordoRec.id,
      }
    } else if (action === 'cadastrar_cliente') {
      const nome = String(data.nome || '').trim()
      if (!nome) {
        return e.badRequestError('Nome do cliente é obrigatório.')
      }
      const tipo = data.tipo === 'pj' ? 'pj' : 'pf'
      const col = $app.findCollectionByNameOrId('clientes')
      const rec = new Record(col)
      rec.set('nome', nome)
      rec.set('tipo', tipo)
      if (data.cpf_cnpj) rec.set('cpf_cnpj', data.cpf_cnpj)
      if (data.telefone) rec.set('telefone', data.telefone)
      if (data.whatsapp) rec.set('whatsapp', data.whatsapp || data.telefone)
      if (data.email) rec.set('email', data.email)
      if (data.endereco) rec.set('endereco', data.endereco)
      if (data.cidade) rec.set('cidade', data.cidade)
      if (data.estado) rec.set('estado', data.estado)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Cadastrar Cliente',
        'Clientes',
        'Cliente "' + nome + '" cadastrado via chat.',
      )

      resultado = {
        ok: true,
        mensagem: 'Cliente "' + nome + '" cadastrado com sucesso com ID ' + rec.id + '.',
        registro_id: rec.id,
      }
    } else if (action === 'emitir_recibo') {
      let nomePessoa = String(data.nome_pessoa || data.pagador || '').trim()
      let documento = String(data.documento || data.cpf_cnpj || '').trim()
      let endereco = String(data.endereco || '').trim()

      if (!nomePessoa) {
        return e.badRequestError(
          'Nome do pagador/beneficiário é obrigatório para emissão de recibo.',
        )
      }

      if (!documento || !endereco) {
        const pagadorAuto = utils.buscarPagadorAutocomplete(nomePessoa)
        if (pagadorAuto) {
          if (!documento && pagadorAuto.documento) documento = pagadorAuto.documento
          if (!endereco && pagadorAuto.endereco) endereco = pagadorAuto.endereco
          if (pagadorAuto.nome && !nomePessoa) nomePessoa = pagadorAuto.nome
        }
      }

      const valor = Number(data.valor || 0)
      if (valor <= 0) {
        return e.badRequestError('Valor do recibo deve ser maior que zero.')
      }

      const numRecibo = utils.proximoNumeroRecibo()
      const dataEmissao = data.data || new Date().toISOString().slice(0, 10)
      const natureza = String(data.natureza || 'Entrada') === 'Saida' ? 'Saida' : 'Entrada'
      const descricao = String(
        data.descricao || 'Referente a serviços prestados / pagamentos.',
      ).trim()
      const layout = data.layout === 'carne' ? 'carne' : 'a4'

      const colRecibos = $app.findCollectionByNameOrId('recibos')
      const rec = new Record(colRecibos)
      rec.set('numero', numRecibo)
      rec.set('tipo', data.tipo || 'avulso')
      rec.set('origem', data.origem || 'avulso')
      rec.set('natureza', natureza)
      rec.set('nome_pessoa', nomePessoa)
      if (documento) rec.set('documento', documento)
      if (endereco) rec.set('endereco', endereco)
      rec.set('valor', valor)
      rec.set('data', dataEmissao)
      rec.set('descricao', descricao)
      if (data.forma_pagamento) rec.set('forma_pagamento', data.forma_pagamento)
      if (data.observacao) rec.set('observacao', data.observacao)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Emitir Recibo',
        'Recibos',
        'Recibo Nº ' +
          numRecibo +
          ' emitido para "' +
          nomePessoa +
          '" no valor de R$ ' +
          valor.toFixed(2),
      )

      resultado = {
        ok: true,
        mensagem:
          'Recibo Nº ' +
          numRecibo +
          ' emitido com sucesso para "' +
          nomePessoa +
          '" no valor de R$ ' +
          valor.toFixed(2).replace('.', ',') +
          '. Pré-visualização pronta para impressão.',
        registro_id: rec.id,
        recibo: {
          id: rec.id,
          numero: numRecibo,
          tipo: data.tipo || 'avulso',
          origem: data.origem || 'avulso',
          natureza: natureza,
          nome_pessoa: nomePessoa,
          documento: documento,
          endereco: endereco,
          valor: valor,
          data: dataEmissao,
          descricao: descricao,
          forma_pagamento: data.forma_pagamento || '',
          observacao: data.observacao || '',
        },
        layout: layout,
        abrir_impressao: true,
      }
    } else if (action === 'lancar_receita' || action === 'registrar_receita') {
      const clienteNome = String(
        data.cliente_nome || data.cliente || data.aluno_nome || data.aluno || '',
      ).trim()
      const desc = String(data.descricao || 'Receita - ' + clienteNome).trim()
      const val = Number(data.valor || 0)
      if (val <= 0) {
        return e.badRequestError('Valor da receita deve ser maior que zero.')
      }
      const venc = data.data_vencimento || data.vencimento || new Date().toISOString().slice(0, 10)
      const setor = data.setor || 'Operacional'
      const origem = data.origem || 'Secretária IA'

      const col = $app.findCollectionByNameOrId('contas_receber')
      const rec = new Record(col)
      rec.set('descricao', desc)
      rec.set('valor', val)
      rec.set('saldo_restante', val)
      rec.set('data_vencimento', venc)
      rec.set('status', 'pendente')
      rec.set('setor', setor)
      rec.set('origem', origem)
      if (data.cliente_id) rec.set('cliente', data.cliente_id)
      if (data.observacao) rec.set('observacao', data.observacao)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Lançar Receita',
        'Contas a Receber',
        'Receita "' + desc + '" no valor de R$ ' + val + ' lançada com vencimento em ' + venc,
      )

      resultado = {
        ok: true,
        mensagem:
          'Receita "' +
          desc +
          '" de R$ ' +
          val.toFixed(2).replace('.', ',') +
          ' com vencimento em ' +
          venc +
          ' lançada com sucesso em Contas a Receber.',
        registro_id: rec.id,
      }
    } else if (action === 'disparar_cobranca') {
      const devedorNome = String(data.devedor_nome || data.nome_contato || 'Devedor').trim()
      const canal = String(data.canal || 'whatsapp').toLowerCase()
      const tom = String(data.tom || 'lembrete').toLowerCase()
      const teor = String(
        data.teor_mensagem ||
          data.mensagem ||
          'Lembrete de cobrança emitido via Secretária Infolegis.',
      ).trim()
      const valCobrado = Number(data.valor_cobrado || data.valor || 0)

      let devedorId = data.devedor_id || ''
      let telefoneDevedor = String(data.telefone || data.whatsapp || '').replace(/\D/g, '')
      if (devedorNome) {
        try {
          const devs = $app.findRecordsByFilter(
            'devedores',
            'nome ~ "' + devedorNome.replace(/"/g, '') + '"',
            '-created',
            1,
            0,
          )
          if (devs.length > 0) {
            devedorId = devs[0].id
            if (!telefoneDevedor) {
              telefoneDevedor = (
                devs[0].getString('whatsapp') ||
                devs[0].getString('telefone') ||
                ''
              ).replace(/\D/g, '')
            }
          }
        } catch (_) {}
      }

      let disparoApiSucesso = false
      let instanciaUsada = ''
      let erroDisparo = ''

      if (canal === 'whatsapp' && telefoneDevedor) {
        try {
          var nomeInstancia = ''
          try {
            var padrao = $app.findFirstRecordByFilter(
              'whatsapp_instancias',
              'padrao_cobranca = true && status = "conectada"',
            )
            if (padrao) nomeInstancia = padrao.getString('nome')
          } catch (_) {}

          if (!nomeInstancia) {
            try {
              var qualquer = $app.findFirstRecordByFilter(
                'whatsapp_instancias',
                'status = "conectada"',
              )
              if (qualquer) nomeInstancia = qualquer.getString('nome')
            } catch (_) {}
          }
          if (!nomeInstancia) {
            nomeInstancia = $os.getenv('EVOLUTION_INSTANCE_NAME') || ''
          }

          if (nomeInstancia) {
            var baseWa = (
              $os.getenv('EVOLUTION_API_URL') ||
              $os.getenv('EVOLUTION_SERVER_URL') ||
              ''
            ).replace(/\/$/, '')
            var keyWa = $os.getenv('EVOLUTION_APIKEY') || $os.getenv('EVOLUTION_API_KEY') || ''
            if (baseWa && keyWa) {
              var numWa = telefoneDevedor
              if (numWa.length === 10 || numWa.length === 11) numWa = '55' + numWa
              var resWa = $http.send({
                url: baseWa + '/message/sendText/' + encodeURIComponent(nomeInstancia),
                method: 'POST',
                headers: { 'Content-Type': 'application/json', apikey: keyWa },
                body: JSON.stringify({ number: numWa, text: teor, delay: 500, linkPreview: false }),
                timeout: 25,
              })
              if (resWa.statusCode >= 200 && resWa.statusCode < 300) {
                disparoApiSucesso = true
                instanciaUsada = nomeInstancia
              } else {
                erroDisparo = 'Instância respondeu HTTP ' + resWa.statusCode
              }
            }
          }
        } catch (waErr) {
          erroDisparo = (waErr && waErr.message) || String(waErr)
        }
      }

      const colCob = $app.findCollectionByNameOrId('cobrancas_historico')
      const hist = new Record(colCob)
      if (devedorId) hist.set('devedor', devedorId)
      hist.set('nome_contato', devedorNome)
      hist.set('canal', canal)
      hist.set('tom', tom)
      hist.set('data_hora', new Date().toISOString())
      hist.set('teor_mensagem', teor)
      hist.set('resultado', disparoApiSucesso ? 'prometeu_pagar' : 'sem_resposta')
      hist.set('sucesso', true)
      if (valCobrado > 0) hist.set('valor_cobrado', valCobrado)
      $app.save(hist)

      registrarAuditoria(
        'Secretária IA: Disparo de Cobrança',
        'Cobrança',
        'Disparo para "' +
          devedorNome +
          '" via ' +
          canal +
          (disparoApiSucesso
            ? ' (API entregue via ' + instanciaUsada + ')'
            : ' (registrado no histórico)') +
          '.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Cobrança para "' +
          devedorNome +
          '" registrada com sucesso' +
          (disparoApiSucesso
            ? ' e enviada via API WhatsApp (' + instanciaUsada + ').'
            : '. (Disponível também para envio via WhatsApp Web manual).'),
        registro_id: hist.id,
        telefone: telefoneDevedor,
        teor_mensagem: teor,
        disparo_api: disparoApiSucesso,
      }
    } else if (action === 'renegociar_divida') {
      const devedorNome = String(data.devedor_nome || data.cliente || 'Devedor').trim()
      const valOriginal = Number(data.valor_original || data.valor_total || 0)
      const valAcordo = Number(data.valor_acordo || valOriginal)
      const parcelas = Math.max(1, parseInt(String(data.parcelas || '1'), 10))
      const valParcela = Number(data.valor_parcela || valAcordo / parcelas)
      const primeiroVenc = data.data_primeiro_vencimento || new Date().toISOString().slice(0, 10)
      const codigoAcordo = 'AC-' + Math.floor(1000 + Math.random() * 9000)

      let devedorId = data.devedor_id || ''
      if (!devedorId && devedorNome) {
        try {
          const devs = $app.findRecordsByFilter(
            'devedores',
            'nome ~ "' + devedorNome.replace(/"/g, '') + '"',
            '-created',
            1,
            0,
          )
          if (devs.length > 0) devedorId = devs[0].id
        } catch (_) {}
      }

      const colAcordos = $app.findCollectionByNameOrId('acordos_renegociacao')
      const acordo = new Record(colAcordos)
      acordo.set('codigo', codigoAcordo)
      if (devedorId) acordo.set('devedor', devedorId)
      acordo.set('valor_original', valOriginal)
      acordo.set('valor_acordo', valAcordo)
      acordo.set('desconto_concedido', Math.max(0, valOriginal - valAcordo))
      acordo.set('parcelas', parcelas)
      acordo.set('valor_parcela', valParcela)
      acordo.set('data_primeiro_vencimento', primeiroVenc)
      acordo.set('status', 'Em Aberto')
      acordo.set(
        'observacao',
        (data.observacao ? data.observacao + '\n' : '') +
          'Acordo firmado para ' +
          devedorNome +
          ' via Secretária IA.',
      )
      $app.save(acordo)

      registrarAuditoria(
        'Secretária IA: Novo Acordo de Renegociação',
        'Acordos de Renegociação',
        'Acordo ' +
          codigoAcordo +
          ' criado para ' +
          devedorNome +
          ' em ' +
          parcelas +
          'x de R$ ' +
          valParcela.toFixed(2),
      )

      resultado = {
        ok: true,
        mensagem:
          'Acordo ' +
          codigoAcordo +
          ' gerado com sucesso para "' +
          devedorNome +
          '" no valor de R$ ' +
          valAcordo.toFixed(2).replace('.', ',') +
          ' em ' +
          parcelas +
          'x de R$ ' +
          valParcela.toFixed(2).replace('.', ',') +
          '.',
        registro_id: acordo.id,
        codigo: codigoAcordo,
      }
    } else if (action === 'matricular_aluno') {
      const nomeAluno = String(data.nome_aluno || data.aluno || data.nome || '').trim()
      const nomeTurma = String(data.nome_turma || data.turma || '').trim()

      if (!nomeAluno) {
        return e.badRequestError('Nome do aluno é obrigatório para matrícula.')
      }

      let turmaId = data.turma_id || ''
      let turmaRec = null
      if (turmaId) {
        try {
          turmaRec = $app.findRecordById('turmas', turmaId)
        } catch (_) {}
      }
      if (!turmaRec && nomeTurma) {
        try {
          const turmas = $app.findRecordsByFilter(
            'turmas',
            'nome ~ "' + nomeTurma.replace(/"/g, '') + '"',
            '-created',
            1,
            0,
          )
          if (turmas.length > 0) {
            turmaRec = turmas[0]
            turmaId = turmaRec.id
          }
        } catch (_) {}
      }

      let alunoRec = null
      if (data.aluno_id) {
        try {
          alunoRec = $app.findRecordById('alunos', data.aluno_id)
        } catch (_) {}
      }
      if (!alunoRec) {
        const cpf = String(data.cpf || '').trim()
        let filtroAluno = 'nome ~ "' + nomeAluno.replace(/"/g, '') + '"'
        if (cpf) filtroAluno += ' || cpf = "' + cpf.replace(/"/g, '') + '"'
        try {
          const alunos = $app.findRecordsByFilter('alunos', filtroAluno, '-created', 1, 0)
          if (alunos.length > 0) alunoRec = alunos[0]
        } catch (_) {}
      }

      const colAlunos = $app.findCollectionByNameOrId('alunos')
      if (!alunoRec) {
        alunoRec = new Record(colAlunos)
        alunoRec.set('nome', nomeAluno)
        if (data.cpf) alunoRec.set('cpf', data.cpf)
        if (data.telefone) alunoRec.set('telefone', data.telefone)
        if (data.email) alunoRec.set('email', data.email)
        alunoRec.set('status', 'ativo')
      }
      if (turmaId) {
        alunoRec.set('turma', turmaId)
      }
      $app.save(alunoRec)

      if (turmaRec) {
        try {
          const count = turmaRec.getInt('total_alunos') || 0
          turmaRec.set('total_alunos', count + 1)
          $app.save(turmaRec)
        } catch (_) {}
      }

      registrarAuditoria(
        'Secretária IA: Matrícula de Aluno',
        'Alunos',
        'Aluno "' +
          nomeAluno +
          '" matriculado' +
          (turmaRec ? ' na turma "' + turmaRec.getString('nome') + '"' : '') +
          '.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Aluno "' +
          nomeAluno +
          '" matriculado com sucesso' +
          (turmaRec ? ' na turma "' + turmaRec.getString('nome') + '"' : '') +
          '.',
        registro_id: alunoRec.id,
      }
    } else if (action === 'cadastrar_fornecedor') {
      const nome = String(data.nome || '').trim()
      if (!nome) {
        return e.badRequestError('Nome do fornecedor é obrigatório.')
      }

      const tipo = data.tipo === 'pf' ? 'pf' : 'pj'
      const col = $app.findCollectionByNameOrId('fornecedores')
      const rec = new Record(col)
      rec.set('nome', nome)
      rec.set('tipo', tipo)
      if (data.cpf_cnpj) rec.set('cpf_cnpj', data.cpf_cnpj)
      if (data.telefone) rec.set('telefone', data.telefone)
      if (data.whatsapp) rec.set('whatsapp', data.whatsapp || data.telefone)
      if (data.email) rec.set('email', data.email)
      if (data.endereco) rec.set('endereco', data.endereco)
      if (data.cidade) rec.set('cidade', data.cidade)
      if (data.estado) rec.set('estado', data.estado)
      if (data.cep) rec.set('cep', data.cep)
      if (data.observacao) rec.set('observacao', data.observacao)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Cadastrar Fornecedor',
        'Fornecedores',
        'Fornecedor "' + nome + '" (' + tipo.toUpperCase() + ') cadastrado via chat.',
      )

      resultado = {
        ok: true,
        mensagem: 'Fornecedor "' + nome + '" cadastrado com sucesso com ID ' + rec.id + '.',
        registro_id: rec.id,
      }
    } else if (action === 'cadastrar_parceiro') {
      const nome = String(data.nome || '').trim()
      if (!nome) {
        return e.badRequestError('Nome do parceiro é obrigatório.')
      }

      const nomeNorm = utils.normalizarTexto(nome)

      try {
        const parceirosExistentes = $app.findRecordsByFilter(
          'prestacao_contas_parceiros',
          '',
          'nome',
          200,
          0,
        )
        for (let pi = 0; pi < parceirosExistentes.length; pi++) {
          const p = parceirosExistentes[pi]
          if (utils.normalizarTexto(p.getString('nome')) === nomeNorm) {
            return e.badRequestError(
              'Já existe um parceiro cadastrado com o nome "' +
                p.getString('nome') +
                '". Verifique na tela de Prestação de Contas.',
            )
          }
        }
      } catch (_) {}

      const chaveDerivada = data.chave_identificador || nomeNorm.replace(/[^a-z0-9]/g, '')
      const percentual = Number(data.percentual || 0)
      const baseCalculo = data.base_calculo === 'receita' ? 'receita' : 'lucro'

      const col = $app.findCollectionByNameOrId('prestacao_contas_parceiros')
      const rec = new Record(col)
      rec.set('nome', nome)
      rec.set('chave_identificador', chaveDerivada)
      rec.set('percentual', percentual)
      rec.set('base_calculo', baseCalculo)
      rec.set('ativo', data.ativo !== false)
      if (data.setores) rec.set('setores', data.setores)
      if (data.observacao) rec.set('observacao', data.observacao)
      $app.save(rec)

      registrarAuditoria(
        'Secretária IA: Cadastrar Parceiro',
        'Prestação de Contas',
        'Parceiro "' +
          nome +
          '" (' +
          percentual +
          '% sobre ' +
          baseCalculo +
          ') cadastrado via chat.',
      )

      resultado = {
        ok: true,
        mensagem:
          'Parceiro de prestação de contas "' +
          nome +
          '" (' +
          percentual +
          '% sobre ' +
          baseCalculo +
          ') cadastrado com sucesso.',
        registro_id: rec.id,
      }
    } else {
      return e.badRequestError('Ação não suportada: ' + action)
    }

    if (conversationId) {
      try {
        const msgCol = $app.findCollectionByNameOrId('agent_messages')
        const am = new Record(msgCol)
        am.set('user', userId)
        am.set('conversation_id', conversationId)
        am.set('role', 'assistant')
        am.set('content', '✅ **Ação executada com sucesso!**\n' + resultado.mensagem)
        am.set('engine', 'action-executor')
        $app.save(am)
      } catch (_) {}
    }

    return e.json(200, resultado)
  } catch (err) {
    return e.json(500, {
      error: (err && err.message) || 'Erro ao executar a ação solicitada.',
    })
  }
})

routerAdd('GET', '/backend/v1/agent/conversations', (e) => {
  try {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    const limit = parseInt(String((e.requestInfo().query || {}).limit || '20'), 10) || 20
    const sys = $app.findRecordsByFilter(
      'agent_messages',
      'user = "' + userId + '" && role = "system"',
      '-created',
      limit,
      0,
    )
    const items = []
    for (let i = 0; i < sys.length; i++) {
      items.push({
        id: sys[i].getString('conversation_id'),
        title: sys[i].getString('content').replace('Nova conversa: ', ''),
        created: sys[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao buscar conversas' })
  }
})

routerAdd('GET', '/backend/v1/agent/conversations/{convId}/messages', (e) => {
  try {
    const userId = e.auth && e.auth.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    const convId = e.request.pathValue('convId')
    const recs = $app.findRecordsByFilter(
      'agent_messages',
      'conversation_id = "' + convId + '" && role != "system"',
      'created',
      200,
      0,
    )
    const items = []
    for (let i = 0; i < recs.length; i++) {
      items.push({
        role: recs[i].getString('role'),
        content: recs[i].getString('content'),
        created: recs[i].getString('created'),
      })
    }
    return e.json(200, items)
  } catch (err) {
    return e.json(500, { error: (err && err.message) || 'Erro ao buscar mensagens' })
  }
})
