/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('prestacao_contas_parceiros')
    const results = []

    // Teste 1: Buscar parceiros existentes
    const todos = app.findRecordsByFilter('prestacao_contas_parceiros', '1=1', 'created', 10, 0)
    results.push({
      total_existentes: todos.length,
      nomes: todos.map((t) => ({
        id: t.id,
        nome: t.getString('nome'),
        chave: t.getString('chave_identificador'),
      })),
    })

    // Teste 2: Tentar criar Adão com os mesmos campos que o front envia
    // Nome = "Adão", percentual = 50, base_calculo = "lucro", setores = ["contabil", "certificado_digital"], ativo = true
    try {
      const r2 = new Record(col)
      r2.set('nome', 'Adão')
      r2.set('percentual', 50)
      r2.set('base_calculo', 'lucro')
      r2.set('setores', ['contabil', 'certificado_digital'])
      r2.set('subsetores', [])
      r2.set('ativo', true)
      r2.set('observacao', '')
      r2.set('chave_identificador', 'adao')
      app.save(r2)
      results.push({ teste: 'adao_duplicado_save', ok: true, id: r2.id })
      app.delete(r2)
    } catch (err2) {
      results.push({
        teste: 'adao_duplicado_save',
        ok: false,
        err: String(err2),
        data: err2 && err2.data,
        msg: err2 && err2.message,
      })
    }

    // Teste 3: Tentar chamar a validação de create do PocketBase simulando request HTTP interno ou Record.validate()
    try {
      const r3 = new Record(col)
      // O que acontece se base_calculo for diferente ou percentual for string?
      // Ex: percentual: "50"
      r3.set('nome', 'Adão 2')
      r3.set('percentual', '50')
      r3.set('base_calculo', 'lucro')
      r3.set('setores', '["contabil"]') // e se setores vier como string json em vez de array?
      app.save(r3)
      results.push({ teste: 'setores_string', ok: true, id: r3.id })
      app.delete(r3)
    } catch (err3) {
      results.push({
        teste: 'setores_string',
        ok: false,
        err: String(err3),
        data: err3 && err3.data,
      })
    }

    // Grava auditoria
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const audit = new Record(auditCol)
      audit.set('usuario_nome', 'Probe 2')
      audit.set('usuario_email', 'probe2@teste.local')
      audit.set('acao', 'Probe 2 Analise')
      audit.set('area', 'Prestação de Contas')
      audit.set('detalhe', JSON.stringify(results))
      app.save(audit)
    } catch (_) {}
  },
  (app) => {},
)
