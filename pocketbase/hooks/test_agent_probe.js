onRecordAfterCreateSuccess((e) => {
  try {
    if (e.record.collection().name !== 'vps_commands') return e.next()
    const cmd = e.record.getString('comando')
    if (cmd.indexOf('PROBE_TEST_CHAT_LOCAL') === -1) return e.next()

    const utils = require(`${__hooks}/agent_utils.js`)
    const auditCol = $app.findCollectionByNameOrId('audit_log')
    const adminUser = $app.findFirstRecordByFilter('users', 'role = "Administrador"')

    // Pergunta 1: Ademir
    const p1 = 'quais os dados cadastrais do ademir'
    const ctx1 = utils.buscarContextoBanco(p1, 'Administrador')

    // Pergunta 2: Thalyta
    const p2 = 'quanto a Thalyta deve?'
    const ctx2 = utils.buscarContextoBanco(p2, 'Administrador')

    // Chamada real ao chat usando chave Groq/Gemini diretamente ou montando histórico
    const prompt1 = utils.montarSystemPrompt('Administrador', 'Infolegis Administrador', ctx1)
    const prompt2 = utils.montarSystemPrompt('Administrador', 'Infolegis Administrador', ctx2)

    const GEMINI_KEY = $secrets.get('GEMINI_API_KEY') || $os.getenv('GEMINI_API_KEY') || ''
    const GROQ_KEY = $secrets.get('GROQ_API_KEY') || $os.getenv('GROQ_API_KEY') || ''

    let ans1 = ''
    let ans2 = ''
    let err1 = ''
    let err2 = ''

    function chamarLLM(sysPrompt, userMsg) {
      const msgs = [
        { role: 'system', content: sysPrompt },
        { role: 'user', content: userMsg },
      ]
      if (GEMINI_KEY) {
        try {
          const contents = [{ role: 'user', parts: [{ text: sysPrompt + '\n\n' + userMsg }] }]
          const gr = $http.send({
            url: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-goog-api-key': GEMINI_KEY },
            body: JSON.stringify({ contents: contents }),
            timeout: 60,
          })
          const gj = gr.json || {}
          const txt =
            (gj.candidates &&
              gj.candidates[0] &&
              gj.candidates[0].content &&
              gj.candidates[0].content.parts &&
              gj.candidates[0].content.parts[0] &&
              gj.candidates[0].content.parts[0].text) ||
            ''
          if (txt) return txt.trim()
        } catch (_) {}
      }
      if (GROQ_KEY) {
        try {
          const res = $http.send({
            url: 'https://api.groq.com/openai/v1/chat/completions',
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + GROQ_KEY },
            body: JSON.stringify({
              model: 'openai/gpt-oss-120b',
              messages: msgs,
              max_tokens: 1400,
              temperature: 0.3,
            }),
            timeout: 60,
          })
          const rj = res.json || {}
          return String(
            (rj.choices &&
              rj.choices[0] &&
              rj.choices[0].message &&
              rj.choices[0].message.content) ||
              '',
          ).trim()
        } catch (ge) {
          return 'Groq err: ' + String(ge)
        }
      }
      return 'Sem API key'
    }

    try {
      ans1 = chamarLLM(prompt1, p1)
    } catch (e1) {
      err1 = String(e1)
    }

    try {
      ans2 = chamarLLM(prompt2, p2)
    } catch (e2) {
      err2 = String(e2)
    }

    const aud = new Record(auditCol)
    aud.set('usuario', adminUser.id)
    aud.set('usuario_nome', 'Probe Chat Runner')
    aud.set('usuario_email', 'probe_chat@infolegis.local')
    aud.set('acao', 'RESULTADO_PROBE_CHAT')
    aud.set('area', 'Diagnóstico')
    aud.set(
      'detalhe',
      JSON.stringify({
        hasCtx1: ctx1.indexOf('ADEMIR') !== -1,
        snippetCtx1: ctx1.substring(0, 250),
        respostaAdemir: ans1,
        erroAdemir: err1,
        hasCtx2: ctx2.indexOf('THALYTA') !== -1,
        snippetCtx2: ctx2.substring(0, 250),
        respostaThalyta: ans2,
        erroThalyta: err2,
      }),
    )
    $app.save(aud)

    // Também salvar nas mensagens do agente para testar o formato exato da conversa
    const msgCol = $app.findCollectionByNameOrId('agent_messages')
    const m1 = new Record(msgCol)
    m1.set('user', adminUser.id)
    m1.set('conversation_id', 'test_probe_chat')
    m1.set('role', 'user')
    m1.set('content', p1)
    $app.save(m1)

    const a1 = new Record(msgCol)
    a1.set('user', adminUser.id)
    a1.set('conversation_id', 'test_probe_chat')
    a1.set('role', 'assistant')
    a1.set('content', ans1)
    a1.set('engine', 'gemini-or-groq')
    $app.save(a1)

    const m2 = new Record(msgCol)
    m2.set('user', adminUser.id)
    m2.set('conversation_id', 'test_probe_chat')
    m2.set('role', 'user')
    m2.set('content', p2)
    $app.save(m2)

    const a2 = new Record(msgCol)
    a2.set('user', adminUser.id)
    a2.set('conversation_id', 'test_probe_chat')
    a2.set('role', 'assistant')
    a2.set('content', ans2)
    a2.set('engine', 'gemini-or-groq')
    $app.save(a2)
  } catch (err) {
    console.log('[PROBE_ERR]', err && err.message)
  } finally {
    e.next()
  }
}, 'vps_commands')
