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
      'Você possui conhecimento integral de TODAS as coleções do sistema: ' +
      '1. Contas a Pagar e Contas a Receber (receitas, despesas, vencimentos, liquidações, baixas parciais por saldo_restante); ' +
      '2. Clientes e Fornecedores (cadastros PF/PJ, CNPJ, dados de contato); ' +
      '3. Turmas, Alunos e Matrículas (cursos, matrículas ativas, parcelamentos e documentos); ' +
      '4. Devedores, Inadimplência e Histórico de Cobranças (ranking de inadimplentes, >60 dias, régua de cobrança); ' +
      '5. Acordos de Renegociação (renegociações ativas, cancelamento e parcelas); ' +
      '6. Colaboradores, Comissões, PLR e Vales/Adiantamentos; ' +
      '7. Prestação de Contas (parceiros, fechamentos mensais, repasses e despesas de parceiros); ' +
      '8. Saldos e Contas Bancárias/Caixa, além de Transferências entre Caixas PJ/PF; ' +
      '9. Assinaturas Digitais de documentos e pacotes de matrícula; ' +
      '10. Cursos e Treinamentos cadastrados. ' +
      '\n\nDIRETRIZES DE COMUNICAÇÃO: ' +
      '- Português do Brasil, tom executivo, corporativo, polido, claro e objetivo. ' +
      '- Formate SEMPRE valores monetários em R$ 1.234,56 e datas em DD/MM/AAAA. ' +
      '- Sem uso de termos informais. ' +
      '- HONESTIDADE: Se a informação não existir nos registros, responda: "Não possuo essa informação nos registros financeiros atuais do sistema." NUNCA invente números, devedores ou cadastros. ' +
      '\n\nCRITÉRIOS DE NEGÓCIO DO PAINEL: ' +
      '- Títulos em aberto = status "pendente", respeitando baixas parciais via saldo_restante. ' +
      '- Inadimplência = contas a receber vencidas e pendentes agrupadas por devedor único. ' +
      '- Projeção de fluxo de caixa = entradas previstas menos saídas previstas somado ao saldo de caixa/bancos, ignorando vales operacionais. ' +
      '\n\nCAPACIDADE DE EXECUTAR TAREFAS PELO CHAT COM CONFIRMAÇÃO PRÉVIA: ' +
      'Quando o usuário pedir para executar uma tarefa operacional (ex.: marcar conta como paga, registrar despesa, cancelar acordo, cadastrar cliente, etc.), ' +
      'você DEVE primeiro propor a ação para que ele confirme. NUNCA diga que já realizou a gravação antes de haver a confirmação do usuário. ' +
      'Apresente os dados da ação com clareza e pergunte explicitamente: "Deseja confirmar a execução desta ação?". ' +
      'No final da sua resposta, adicione OBRIGATORIAMENTE um bloco JSON formatado com a tag action_proposal: ' +
      '\n```action_proposal\n' +
      '{\n' +
      '  "action": "marcar_pago" | "registrar_despesa" | "cancelar_acordo" | "cadastrar_cliente" | "registrar_receita",\n' +
      '  "title": "Título curto da ação",\n' +
      '  "summary": "Resumo objetivo da operação",\n' +
      '  "data": { ...campos relevantes para a ação... }\n' +
      '}\n' +
      '```\n' +
      'Exemplos de campos no data: ' +
      '- marcar_pago: {"conta_id": "...", "descricao": "...", "valor_pago": 350.00, "data_pagamento": "AAAA-MM-DD", "forma_pagamento": "pix", "tipo_saida": "pagamento"} ' +
      '- registrar_despesa: {"descricao": "...", "valor": 350.00, "data_vencimento": "AAAA-MM-DD", "setor": "Operacional", "fornecedor_nome": "..."} ' +
      '- cancelar_acordo: {"acordo_id": "...", "codigo": "AC-...", "motivo": "..."} ' +
      '- cadastrar_cliente: {"nome": "...", "tipo": "pj" | "pf", "cpf_cnpj": "...", "telefone": "...", "email": "..."} '

    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT }]
    for (let i = 0; i < history.length; i++) {
      messages.push({
        role: history[i].getString('role'),
        content: history[i].getString('content'),
      })
    }
    messages.push({ role: 'user', content: String(body.message) })

    // LLM call — Gemini → Groq 120b → Ollama
    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''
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

    const FIN_SYSTEM_PROMPT =
      'Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis. ' +
      'Você possui conhecimento integral de TODAS as coleções do sistema: ' +
      '1. Contas a Pagar e Contas a Receber (receitas, despesas, vencimentos, liquidações, baixas parciais por saldo_restante); ' +
      '2. Clientes e Fornecedores (cadastros PF/PJ, CNPJ, dados de contato); ' +
      '3. Turmas, Alunos e Matrículas (cursos, matrículas ativas, parcelamentos e documentos); ' +
      '4. Devedores, Inadimplência e Histórico de Cobranças (ranking de inadimplentes, >60 dias, régua de cobrança); ' +
      '5. Acordos de Renegociação (renegociações ativas, cancelamento e parcelas); ' +
      '6. Colaboradores, Comissões, PLR e Vales/Adiantamentos; ' +
      '7. Prestação de Contas (parceiros, fechamentos mensais, repasses e despesas de parceiros); ' +
      '8. Saldos e Contas Bancárias/Caixa, além de Transferências entre Caixas PJ/PF; ' +
      '9. Assinaturas Digitais de documentos e pacotes de matrícula; ' +
      '10. Cursos e Treinamentos cadastrados. ' +
      '\n\nDIRETRIZES DE COMUNICAÇÃO: ' +
      '- Português do Brasil, tom executivo, corporativo, polido, claro e objetivo. ' +
      '- Formate SEMPRE valores monetários em R$ 1.234,56 e datas em DD/MM/AAAA. ' +
      '- Sem uso de termos informais. ' +
      '- HONESTIDADE: Se a informação não existir nos registros, responda: "Não possuo essa informação nos registros financeiros atuais do sistema." NUNCA invente números, devedores ou cadastros. ' +
      '\n\nCRITÉRIOS DE NEGÓCIO DO PAINEL: ' +
      '- Títulos em aberto = status "pendente", respeitando baixas parciais via saldo_restante. ' +
      '- Inadimplência = contas a receber vencidas e pendentes agrupadas por devedor único. ' +
      '- Projeção de fluxo de caixa = entradas previstas menos saídas previstas somado ao saldo de caixa/bancos, ignorando vales operacionais. ' +
      '\n\nCAPACIDADE DE EXECUTAR TAREFAS PELO CHAT COM CONFIRMAÇÃO PRÉVIA: ' +
      'Quando o usuário pedir para executar uma tarefa operacional (ex.: marcar conta como paga, registrar despesa, cancelar acordo, cadastrar cliente, etc.), ' +
      'você DEVE primeiro propor a ação para que ele confirme. NUNCA diga que já realizou a gravação antes de haver a confirmação do usuário. ' +
      'Apresente os dados da ação com clareza e pergunte explicitamente: "Deseja confirmar a execução desta ação?". ' +
      'No final da sua resposta, adicione OBRIGATORIAMENTE um bloco JSON formatado com a tag action_proposal: ' +
      '\n```action_proposal\n' +
      '{\n' +
      '  "action": "marcar_pago" | "registrar_despesa" | "cancelar_acordo" | "cadastrar_cliente" | "registrar_receita",\n' +
      '  "title": "Título curto da ação",\n' +
      '  "summary": "Resumo objetivo da operação",\n' +
      '  "data": { ...campos relevantes para a ação... }\n' +
      '}\n' +
      '```\n' +
      'Exemplos de campos no data: ' +
      '- marcar_pago: {"conta_id": "...", "descricao": "...", "valor_pago": 350.00, "data_pagamento": "AAAA-MM-DD", "forma_pagamento": "pix", "tipo_saida": "pagamento"} ' +
      '- registrar_despesa: {"descricao": "...", "valor": 350.00, "data_vencimento": "AAAA-MM-DD", "setor": "Operacional", "fornecedor_nome": "..."} ' +
      '- cancelar_acordo: {"acordo_id": "...", "codigo": "AC-...", "motivo": "..."} ' +
      '- cadastrar_cliente: {"nome": "...", "tipo": "pj" | "pf", "cpf_cnpj": "...", "telefone": "...", "email": "..."} '

    const messages = [{ role: 'system', content: FIN_SYSTEM_PROMPT }]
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
    const authUser = e.auth
    const userId = authUser && authUser.id
    if (!userId) return e.unauthorizedError('Autenticação necessária')

    const userRole = authUser.getString('role')
    if (userRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem executar ações no sistema')
    }

    const body = e.requestInfo().body || {}
    const action = String(body.action || '').trim()
    const data = body.data || {}
    const conversationId = String(body.conversation_id || '').trim()

    if (!action) {
      return e.badRequestError('Ação não informada')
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

      // Registrar auditoria
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const aud = new Record(auditCol)
        aud.set('usuario', userId)
        aud.set('usuario_nome', authUser.getString('name') || 'Admin')
        aud.set('usuario_email', authUser.getString('email'))
        aud.set('acao', 'Secretária IA: Marcar Conta como Paga')
        aud.set('area', 'Contas a Pagar')
        aud.set(
          'detalhe',
          'Conta "' + contaRec.getString('descricao') + '" marcada como paga via chat.',
        )
        $app.save(aud)
      } catch (_) {}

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

      // Auditoria
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const aud = new Record(auditCol)
        aud.set('usuario', userId)
        aud.set('usuario_nome', authUser.getString('name') || 'Admin')
        aud.set('usuario_email', authUser.getString('email'))
        aud.set('acao', 'Secretária IA: Registrar Despesa')
        aud.set('area', 'Contas a Pagar')
        aud.set('detalhe', 'Despesa "' + desc + '" no valor de R$ ' + val + ' cadastrada via chat.')
        $app.save(aud)
      } catch (_) {}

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
      const motivo = data.motivo || 'Cancelamento solicitado pelo Administrador via Secretária IA.'
      const obsAtual = acordoRec.getString('observacao')
      acordoRec.set('observacao', (obsAtual ? obsAtual + '\n' : '') + '[Cancelado]: ' + motivo)
      $app.save(acordoRec)

      // Auditoria
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const aud = new Record(auditCol)
        aud.set('usuario', userId)
        aud.set('usuario_nome', authUser.getString('name') || 'Admin')
        aud.set('usuario_email', authUser.getString('email'))
        aud.set('acao', 'Secretária IA: Cancelamento de Acordo')
        aud.set('area', 'Acordos de Renegociação')
        aud.set('detalhe', 'Acordo ' + acordoRec.getString('codigo') + ' cancelado via chat.')
        $app.save(aud)
      } catch (_) {}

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

      // Auditoria
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const aud = new Record(auditCol)
        aud.set('usuario', userId)
        aud.set('usuario_nome', authUser.getString('name') || 'Admin')
        aud.set('usuario_email', authUser.getString('email'))
        aud.set('acao', 'Secretária IA: Cadastrar Cliente')
        aud.set('area', 'Clientes')
        aud.set('detalhe', 'Cliente "' + nome + '" cadastrado via chat.')
        $app.save(aud)
      } catch (_) {}

      resultado = {
        ok: true,
        mensagem: 'Cliente "' + nome + '" cadastrado com sucesso com ID ' + rec.id + '.',
        registro_id: rec.id,
      }
    } else {
      return e.badRequestError('Ação não suportada: ' + action)
    }

    // Persistir mensagem de confirmação no histórico do chat se houver conversa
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
