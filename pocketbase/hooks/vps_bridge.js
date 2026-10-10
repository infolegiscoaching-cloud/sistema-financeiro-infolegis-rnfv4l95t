// ============================================================
// PONTE VPS — executa comandos na VPS Infolegis sob demanda
// Endpoint: POST /backend/v1/vps/exec  { comando: "..." }
// Header obrigatório: X-Bridge-Token (env BRIDGE_TOKEN no Skip,
// mesma variável no agente da VPS). Só usuários autenticados.
// ============================================================
routerAdd(
  'POST /backend/v1/vps/exec',
  (e) => {
    const info = e.requestInfo()
    const auth = e.auth
    if (!auth) {
      return e.json(401, { ok: false, erro: 'autenticação obrigatória' })
    }

    const BRIDGE_TOKEN = $os.getenv('BRIDGE_TOKEN') || ''
    const infoHeaders = info.headers || {}
    const header = infoHeaders['X-Bridge-Token'] || infoHeaders['x-bridge-token'] || ''
    if (!BRIDGE_TOKEN || header !== BRIDGE_TOKEN) {
      return e.json(403, { ok: false, erro: 'token de ponte inválido' })
    }

    const comando = (info.body && info.body.comando) || ''
    if (!comando || comando.length > 4000) {
      return e.json(400, { ok: false, erro: 'comando vazio ou muito longo' })
    }
    const perigosos = [
      'rm -rf /',
      'mkfs',
      'dd if=',
      ':(){',
      'shutdown',
      'reboot',
      'ufw ',
      'iptables',
    ]
    for (let i = 0; i < perigosos.length; i++) {
      if (comando.indexOf(perigosos[i]) !== -1) {
        return e.json(400, { ok: false, erro: 'comando bloqueado: ' + perigosos[i] })
      }
    }

    let res
    try {
      res = $http.send({
        url: 'https://maestro-vps-bridge.infolegis.net/exec',
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Bridge-Token': BRIDGE_TOKEN },
        body: JSON.stringify({ comando: comando }),
        timeoutSec: 110,
      })
    } catch (err) {
      return e.json(502, { ok: false, erro: 'ponte inacessível: ' + String(err) })
    }

    let data = null
    try {
      data = JSON.parse(res.body)
    } catch (err) {
      data = { raw: res.body }
    }
    return e.json(res.statusCode === 200 ? 200 : 502, { ok: res.statusCode === 200, vps: data })
  },
  $apis.requireAuth(),
)
