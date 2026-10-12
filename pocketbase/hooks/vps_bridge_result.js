// ============================================================
// PONTE VPS — resultado individual: GET /backend/v1/vps/result/{id}
// (mesmo auth por token; usado pelo worker de transcrições do INFLOW)
// ============================================================

routerAdd('GET', '/backend/v1/vps/result/{id}', (e) => {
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
  const id = e.request.pathValue('id')
  let rec = null
  try {
    rec = $app.findRecordById('vps_commands', id)
  } catch (err) {
    return e.json(404, { ok: false, erro: 'comando não encontrado' })
  }
  return e.json(200, {
    ok: true,
    id: rec.id,
    status: rec.getString('status'),
    comando: rec.getString('comando'),
    resultado: rec.getString('resultado'),
    erro: rec.getString('erro'),
    updated: rec.getString('updated'),
  })
})
