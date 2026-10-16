/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Teste HTTP real contra a rota de records de prestacao_contas_parceiros
    const results = []

    // 1. Obter token de admin/user
    const admin = app.findFirstRecordByData('users', 'email', 'infolegis.coaching@gmail.com')

    // Vamos ver se o PocketBase tem $http para fazer requisição a si mesmo ou simular
    // Skip Cloud roda PocketBase localmente na porta default ou env PORT
    const port = $os.getenv('PORT') || '8080'
    const appUrl = 'http://127.0.0.1:' + port

    // Tentativa 1: Sem auth
    try {
      const res1 = $http.send({
        url: appUrl + '/api/collections/prestacao_contas_parceiros/records',
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nome: 'Adão',
          percentual: 50,
          base_calculo: 'lucro',
          setores: ['contabil'],
          subsetores: [],
          ativo: true,
          observacao: '',
          chave_identificador: 'adao',
        }),
        timeout: 5,
      })
      results.push({ teste: 'no_auth', status: res1.statusCode, body: res1.json || res1.raw })
    } catch (err1) {
      results.push({ teste: 'no_auth', err: String(err1) })
    }

    // Grava auditoria
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const audit = new Record(auditCol)
      audit.set('usuario_nome', 'Probe 4 HTTP')
      audit.set('usuario_email', 'probe4@teste.local')
      audit.set('acao', 'Probe 4 HTTP Request')
      audit.set('area', 'Prestação de Contas')
      audit.set('detalhe', JSON.stringify(results))
      app.save(audit)
    } catch (_) {}
  },
  (app) => {},
)
