routerAdd(
  'POST',
  '/backend/v1/agent/chat-stream',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const authUser = e.auth
      const userId = authUser?.id
      if (!userId) return e.unauthorizedError('Autenticação necessária')
      if (!body.message || !body.message.trim()) {
        return e.badRequestError('A mensagem é obrigatória')
      }

      // Se for uma requisição específica do administrador ou se o chamador pedir validação de perfil de admin
      if (body.adminOnly) {
        const userRole = authUser.getString('role')
        if (userRole !== 'Administrador') {
          return e.forbiddenError('Acesso restrito ao perfil de Administrador')
        }
      }

      const conv = $ai.agent('assistente-infolegis').getOrCreateConversation({
        user_id: userId,
        id: body.conversation_id || null,
        title: body.title || 'Consultas Financeiras - Administrador',
      })

      const iter = $ai.agent('assistente-infolegis').chat({
        user_id: userId,
        conversation_id: conv.id,
        message: body.message,
        stream: true,
      })

      e.response.header().set('Content-Type', 'text/event-stream')
      e.response.header().set('Cache-Control', 'no-cache')
      e.response.header().set('Connection', 'keep-alive')
      e.response.header().set('X-Conversation-Id', conv.id)

      return $response.stream(e, iter)
    } catch (err) {
      if (err instanceof SkipAiConfigError) {
        return e.json(503, { error: 'Serviço de IA indisponível temporariamente' })
      }
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, {
          error: status >= 500 ? 'Falha na solicitação ao agente' : err.message,
        })
      }
      if (err instanceof SkipAiError) {
        const status = err.status || 502
        return e.json(status, {
          error: status >= 500 ? 'Serviço de IA temporariamente indisponível' : err.message,
        })
      }
      return e.json(500, { error: 'Erro interno no processamento do agente' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/agent/chat',
  (e) => {
    try {
      const body = e.requestInfo().body || {}
      const authUser = e.auth
      const userId = authUser?.id
      if (!userId) return e.unauthorizedError('Autenticação necessária')
      if (!body.message || !body.message.trim()) {
        return e.badRequestError('A mensagem é obrigatória')
      }

      if (body.adminOnly) {
        const userRole = authUser.getString('role')
        if (userRole !== 'Administrador') {
          return e.forbiddenError('Acesso restrito ao perfil de Administrador')
        }
      }

      const result = $ai.agent('assistente-infolegis').chat({
        user_id: userId,
        conversation_id: body.conversation_id || null,
        message: body.message,
      })

      return e.json(200, {
        conversation_id: result.conversation_id,
        content: result.content,
        citations: result.citations,
        message_id: result.message_id,
        iterations: result.iterations,
      })
    } catch (err) {
      if (err instanceof SkipAiConfigError) {
        return e.json(503, { error: 'Serviço de IA indisponível temporariamente' })
      }
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, {
          error: status >= 500 ? 'Falha na solicitação ao agente' : err.message,
        })
      }
      if (err instanceof SkipAiError) {
        const status = err.status || 502
        return e.json(status, {
          error: status >= 500 ? 'Serviço de IA temporariamente indisponível' : err.message,
        })
      }
      return e.json(500, { error: 'Erro interno no processamento do agente' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/agent/conversations',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('Autenticação necessária')
      const limit = parseInt(e.requestInfo().query?.limit || '20', 10) || 20
      const list = $ai
        .agent('assistente-infolegis')
        .listConversations({ user_id: userId, limit: limit })
      return e.json(200, list)
    } catch (err) {
      return e.json(500, { error: 'Erro ao buscar conversas' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET',
  '/backend/v1/agent/conversations/{conversationId}/messages',
  (e) => {
    try {
      const userId = e.auth?.id
      if (!userId) return e.unauthorizedError('Autenticação necessária')
      const convId = e.request.pathValue('conversationId')
      const list = $ai.agent('assistente-infolegis').listMessages({
        conversation_id: convId,
        user_id: userId,
        limit: 100,
      })
      return e.json(200, list)
    } catch (err) {
      if (err instanceof SkipAiAgentsError) {
        const status = err.status || 500
        return e.json(status, { error: status >= 500 ? 'Erro ao carregar mensagens' : err.message })
      }
      return e.json(500, { error: 'Erro ao buscar mensagens' })
    }
  },
  $apis.requireAuth(),
)
