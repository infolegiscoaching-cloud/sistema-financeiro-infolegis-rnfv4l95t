/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('prestacao_contas_parceiros')
    const users = app.findCollectionByNameOrId('users')
    const admin = app.findFirstRecordByData('users', 'email', 'infolegis.coaching@gmail.com')

    const results = []

    // Teste 1: Adão exatamente como o front manda
    try {
      const r1 = new Record(col)
      r1.set('nome', 'Adão')
      r1.set('percentual', 50)
      r1.set('base_calculo', 'lucro')
      r1.set('setores', ['contabil'])
      r1.set('subsetores', [])
      r1.set('ativo', true)
      r1.set('observacao', '')
      r1.set('chave_identificador', 'adão'.toLowerCase().replace(/[^a-z0-9]/g, ''))
      app.save(r1)
      results.push({ teste: 1, ok: true, id: r1.id })
      app.delete(r1)
    } catch (err1) {
      results.push({
        teste: 1,
        ok: false,
        err: String(err1),
        data: err1 && err1.data,
        msg: err1 && err1.message,
      })
    }

    // Grava resultado no audit_log
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const audit = new Record(auditCol)
      audit.set('usuario_nome', 'Probe Teste')
      audit.set('usuario_email', 'probe@teste.local')
      audit.set('acao', 'Probe Criacao Parceiro')
      audit.set('area', 'Prestação de Contas')
      audit.set('detalhe', JSON.stringify(results))
      app.save(audit)
    } catch (aErr) {
      //
    }
  },
  (app) => {},
)
