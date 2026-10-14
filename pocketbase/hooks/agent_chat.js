// ============================================================
// AGENT CHAT (Financeiro Infolegis) — cérebro Groq (grátis)
// + fallback Ollama VPS. Substitui o agente pago do Skip.
// Mantém os MESMOS endpoints/contrato do frontend:
//  POST /backend/v1/agent/chat-stream (SSE)
//  POST /backend/v1/agent/chat (JSON)
//  GET  /backend/v1/agent/conversations
//  GET  /backend/v1/agent/conversations/{id}/messages
// Persona: Secretária Financeira Executiva (regras do 0073).
// ============================================================

routerAdd('POST', '/backend/v1/agent/chat-stream', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    if (!body.message || !String(body.message).trim()) {
      return e.badRequestError('A mensagem é obrigatória')
    }
    if (body.adminOnly) {
      const userRole = authUser.getString('role')
      if (userRole !== 'Administrador') {
        return e.forbiddenError('Acesso restrito ao perfil de Administrador')
      }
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

    const FIN_SYSTEM_PROMPT =
      'Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis. ' +
      'Responde com máxima precisão sobre os dados financeiros reais da Infolegis (receitas, despesas, fluxo de caixa, inadimplência, comissões, PLR, vales, clientes, matrículas). ' +
      'COMUNICAÇÃO: português do Brasil, tom executivo, polido e objetivo. Valores em R$ 1.234,56. Datas DD/MM/AAAA. Sem asteriscos. ' +
      'HONESTIDADE: se a informação não estiver no contexto fornecido, diga claramente "Não possuo essa informação nos registros financeiros atuais do sistema." — NUNCA invente números, clientes ou datas. ' +
      'CRITÉRIOS DE NEGÓCIO (iguais ao painel): títulos em aberto = status pendente, respeitando baixas parciais via saldo_restante; ' +
      'inadimplência = contas_receber vencidos e pendentes, consolidados por devedor único; ' +
      'projeção de caixa = entradas previstas menos saídas previstas mais saldo atual, ignorando vales operacionais. ' +
      'O contexto da conversa e os dados do sistema serão fornecidos na mensagem quando disponíveis.'
    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT }]
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: String(body.message) })

    // ---------- cérebro ----------
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''

    if (GROQ_KEY) {
      try {
        const res = $http.send({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            messages: messages,
            max_tokens: 1200,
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
        console.log('[agent_chat] Groq falhou:', gErr.message)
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
        console.log('[agent_chat] Ollama falhou:', oErr.message)
      }
    }

    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível (Groq e Ollama).' })
    }

    // ---------- persistir ----------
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

    // ---------- SSE ----------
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
    return e.json(500, { error: (err && err.message) || 'Erro interno no processamento do agente' })
  }
})

routerAdd('POST', '/backend/v1/agent/chat', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')
    if (!body.message || !String(body.message).trim()) {
      return e.badRequestError('A mensagem é obrigatória')
    }
    if (body.adminOnly) {
      const userRole = authUser.getString('role')
      if (userRole !== 'Administrador') {
        return e.forbiddenError('Acesso restrito ao perfil de Administrador')
      }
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
    const FIN_SYSTEM_PROMPT2 =
      'Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis. ' +
      'Responde com máxima precisão sobre os dados financeiros reais da Infolegis (receitas, despesas, fluxo de caixa, inadimplência, comissões, PLR, vales, clientes, matrículas). ' +
      'COMUNICAÇÃO: português do Brasil, tom executivo, polido e objetivo. Valores em R$ 1.234,56. Datas DD/MM/AAAA. Sem asteriscos. ' +
      'HONESTIDADE: se a informação não estiver no contexto fornecido, diga claramente "Não possuo essa informação nos registros financeiros atuais do sistema." — NUNCA invente números, clientes ou datas. ' +
      'CRITÉRIOS DE NEGÓCIO (iguais ao painel): títulos em aberto = status pendente, respeitando baixas parciais via saldo_restante; ' +
      'inadimplência = contas_receber vencidos e pendentes, consolidados por devedor único; ' +
      'projeção de caixa = entradas previstas menos saídas previstas mais saldo atual, ignorando vales operacionais. ' +
      'O contexto da conversa e os dados do sistema serão fornecidos na mensagem quando disponíveis.'
    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT2 }]
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: String(body.message) })

    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
    const OLLAMA_URL = ($os.getenv('OLLAMA_API_URL') || '').replace(/\/$/, '')
    let content = ''
    let engine = ''
    if (GROQ_KEY) {
      try {
        const res = $http.send({
          url: 'https://api.groq.com/openai/v1/chat/completions',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
          body: JSON.stringify({
            model: 'openai/gpt-oss-120b',
            messages: messages,
            max_tokens: 1200,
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
        console.log('[agent_chat] Groq falhou:', gErr.message)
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
        console.log('[agent_chat] Ollama falhou:', oErr.message)
      }
    }
    if (!content) {
      return e.json(503, { error: 'Serviço de IA temporariamente indisponível (Groq e Ollama).' })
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
    return e.json(500, { error: (err && err.message) || 'Erro interno no processamento do agente' })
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
