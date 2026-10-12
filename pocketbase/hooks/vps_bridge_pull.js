// ============================================================
// PONTE VPS (PULL) — a VPS puxa comandos daqui e devolve resultado
// GET  /backend/v1/vps/next   → próximo comando pendente
// POST /backend/v1/vps/result → resultado { id, ok, stdout, stderr }
// POST /backend/v1/vps/queue  → enfileira comando (uso do Maestro)
// GET  /backend/v1/vps/last   → último resultado (leitura pelo Maestro)
// Auth: header X-Bridge-Token (normalização defensiva) ou ?token=.
// Sem requireAuth — a VPS não tem login no Skip; token é a credencial, tráfego é TLS.
// ============================================================

routerAdd('POST', '/backend/v1/vps/queue', (e) => {
  const info = e.requestInfo()
  const BRIDGE_TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
  const hs = info.headers || {}
  let tk = ''
  for (const k in hs) {
    if (String(k).toLowerCase().replace(/_/g, '-') === 'x-bridge-token') {
      tk = hs[k]
      break
    }
  }
  if (!tk) tk = (info.query && info.query.token) || (info.body && info.body.token) || ''
  if (!BRIDGE_TOKEN) return e.json(503, { ok: false, erro: 'secret BRIDGE_TOKEN vazio no runtime' })
  if (tk !== BRIDGE_TOKEN)
    return e.json(403, { ok: false, erro: tk ? 'token mismatch' : 'token ausente' })
  const comando = (info.body && info.body.comando) || ''
  if (!comando || comando.length > 4000) {
    return e.json(400, { ok: false, erro: 'comando vazio ou muito longo' })
  }
  // bloqueia destruição do SISTEMA (raiz /), não paths legítimos como /opt/...
  const destrutivos = [
    /rm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r)[a-zA-Z]*\s+\/(\s|$)/,
    /mkfs/,
    /dd\s+if=/,
    /:\(\)\{/,
    /shutdown/,
    /reboot/,
  ]
  for (let i = 0; i < destrutivos.length; i++) {
    if (destrutivos[i].test(comando)) {
      return e.json(400, { ok: false, erro: 'comando destrutivo bloqueado' })
    }
  }
  const col = $app.findCollectionByNameOrId('vps_commands')
  const rec = new Record(col)
  rec.set('comando', comando)
  rec.set('status', 'pendente')
  rec.set('tentativas', 0)
  $app.save(rec)
  return e.json(200, { ok: true, id: rec.id })
})

routerAdd('GET', '/backend/v1/vps/next', (e) => {
  const info = e.requestInfo()
  const BRIDGE_TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
  const hs = info.headers || {}
  let tk = ''
  for (const k in hs) {
    if (String(k).toLowerCase().replace(/_/g, '-') === 'x-bridge-token') {
      tk = hs[k]
      break
    }
  }
  if (!tk) tk = (info.query && info.query.token) || ''
  if (!BRIDGE_TOKEN) return e.json(503, { ok: false, erro: 'secret BRIDGE_TOKEN vazio no runtime' })
  if (tk !== BRIDGE_TOKEN)
    return e.json(403, { ok: false, erro: tk ? 'token mismatch' : 'token ausente' })
  let recs = []
  try {
    recs = $app.findRecordsByFilter('vps_commands', "status = 'pendente'", '-created', 1, 0)
  } catch (err) {
    recs = []
  }
  const rec = recs.length ? recs[0] : null
  if (!rec) return e.json(200, { ok: true, vazio: true })
  rec.set('status', 'em_execucao')
  rec.set('tentativas', (rec.getInt('tentativas') || 0) + 1)
  $app.save(rec)
  return e.json(200, { ok: true, id: rec.id, comando: rec.getString('comando') })
})

routerAdd('POST', '/backend/v1/vps/result', (e) => {
  const info = e.requestInfo()
  const BRIDGE_TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
  const hs = info.headers || {}
  let tk = ''
  for (const k in hs) {
    if (String(k).toLowerCase().replace(/_/g, '-') === 'x-bridge-token') {
      tk = hs[k]
      break
    }
  }
  if (!tk) tk = (info.query && info.query.token) || (info.body && info.body.token) || ''
  if (!BRIDGE_TOKEN) return e.json(503, { ok: false, erro: 'secret BRIDGE_TOKEN vazio no runtime' })
  if (tk !== BRIDGE_TOKEN)
    return e.json(403, { ok: false, erro: tk ? 'token mismatch' : 'token ausente' })
  const b = info.body || {}
  if (!b.id) return e.json(400, { ok: false, erro: 'id obrigatório' })
  let rec = null
  try {
    rec = $app.findRecordById('vps_commands', b.id)
  } catch (err) {
    return e.json(404, { ok: false, erro: 'comando não encontrado' })
  }
  const out = String(b.stdout || '').slice(0, 100000)
  const errOut = String(b.stderr || '').slice(0, 20000)
  rec.set('status', b.ok ? 'concluido' : 'erro')
  rec.set('resultado', out)
  rec.set('erro', errOut)
  $app.save(rec)
  return e.json(200, { ok: true })
})

routerAdd('GET', '/backend/v1/vps/last', (e) => {
  const info = e.requestInfo()
  const BRIDGE_TOKEN = $secrets.get('BRIDGE_TOKEN') || ''
  const hs = info.headers || {}
  let tk = ''
  for (const k in hs) {
    if (String(k).toLowerCase().replace(/_/g, '-') === 'x-bridge-token') {
      tk = hs[k]
      break
    }
  }
  if (!tk) tk = (info.query && info.query.token) || ''
  if (!BRIDGE_TOKEN) return e.json(503, { ok: false, erro: 'secret BRIDGE_TOKEN vazio no runtime' })
  if (tk !== BRIDGE_TOKEN)
    return e.json(403, { ok: false, erro: tk ? 'token mismatch' : 'token ausente' })
  let recs = []
  try {
    recs = $app.findRecordsByFilter(
      'vps_commands',
      "status = 'concluido' || status = 'erro'",
      '-updated',
      1,
      0,
    )
  } catch (err) {
    recs = []
  }
  if (!recs.length) return e.json(200, { ok: true, vazio: true })
  const r = recs[0]
  return e.json(200, {
    ok: true,
    id: r.id,
    status: r.getString('status'),
    comando: r.getString('comando'),
    resultado: r.getString('resultado'),
    erro: r.getString('erro'),
    updated: r.getString('updated'),
  })
})
