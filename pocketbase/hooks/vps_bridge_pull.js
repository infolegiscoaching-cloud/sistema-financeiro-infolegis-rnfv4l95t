// ============================================================
// PONTE VPS (PULL) — a VPS puxa comandos daqui e devolve resultado
// GET  /backend/v1/vps/next?worker=...  → devolve próximo comando pendente
// POST /backend/v1/vps/result           → devolve resultado { id, ok, stdout, stderr }
// POST /backend/v1/vps/queue            → enfileira comando (uso interno do Maestro)
// Autenticação: header X-Bridge-Token = env BRIDGE_TOKEN (mesmo valor na VPS)
// ============================================================

routerAdd(
  'POST /backend/v1/vps/queue',
  (e) => {
    const info = e.requestInfo()
    const BRIDGE_TOKEN = $os.getenv('BRIDGE_TOKEN') || ''
    const h = info.headers || {}
    const tk = h['X-Bridge-Token'] || h['x-bridge-token'] || ''
    if (!BRIDGE_TOKEN || tk !== BRIDGE_TOKEN) {
      return e.json(403, { ok: false, erro: 'token inválido' })
    }
    const comando = (info.body && info.body.comando) || ''
    if (!comando || comando.length > 4000) {
      return e.json(400, { ok: false, erro: 'comando vazio ou muito longo' })
    }
    const perigosos = ['rm -rf /', 'mkfs', 'dd if=', ':(){', 'shutdown', 'reboot']
    for (let i = 0; i < perigosos.length; i++) {
      if (comando.indexOf(perigosos[i]) !== -1) {
        return e.json(400, { ok: false, erro: 'bloqueado: ' + perigosos[i] })
      }
    }
    const col = $app.findCollectionByNameOrId('vps_commands')
    const rec = new Record(col)
    rec.set('comando', comando)
    rec.set('status', 'pendente')
    rec.set('tentativas', 0)
    $app.save(rec)
    return e.json(200, { ok: true, id: rec.id })
  },
  $apis.requireAuth(),
)

routerAdd(
  'GET /backend/v1/vps/next',
  (e) => {
    const info = e.requestInfo()
    const BRIDGE_TOKEN = $os.getenv('BRIDGE_TOKEN') || ''
    const h = info.headers || {}
    const tk = h['X-Bridge-Token'] || h['x-bridge-token'] || ''
    if (!BRIDGE_TOKEN || tk !== BRIDGE_TOKEN) {
      return e.json(403, { ok: false, erro: 'token inválido' })
    }
    // pega o pendente mais antigo
    let rec = null
    try {
      rec = $app.findFirstRecordByFilter('vps_commands', "status = 'pendente'", {
        sort: '-created',
      })
    } catch (err) {
      rec = null
    }
    if (!rec) return e.json(200, { ok: true, vazio: true })
    rec.set('status', 'em_execucao')
    rec.set('tentativas', (rec.getInt('tentativas') || 0) + 1)
    $app.save(rec)
    return e.json(200, { ok: true, id: rec.id, comando: rec.getString('comando') })
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST /backend/v1/vps/result',
  (e) => {
    const info = e.requestInfo()
    const BRIDGE_TOKEN = $os.getenv('BRIDGE_TOKEN') || ''
    const h = info.headers || {}
    const tk = h['X-Bridge-Token'] || h['x-bridge-token'] || ''
    if (!BRIDGE_TOKEN || tk !== BRIDGE_TOKEN) {
      return e.json(403, { ok: false, erro: 'token inválido' })
    }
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
  },
  $apis.requireAuth(),
)
