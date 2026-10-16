/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('prestacao_contas_parceiros')
    const results = []

    // Criar um payload idêntico ao que o front enviou nas 3 tentativas
    const payloads = [
      {
        nome: 'Adão',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil'],
        subsetores: [],
        ativo: true,
        observacao: '',
        chave_identificador: 'adao',
      },
      {
        nome: 'Adão',
        percentual: 50,
        base_calculo: 'lucro',
        setores: ['contabil', 'certificado_digital'],
        subsetores: ['Consultoria'],
        ativo: true,
        observacao: '',
        chave_identificador: 'adao',
      },
    ]

    for (let i = 0; i < payloads.length; i++) {
      const p = payloads[i]
      try {
        const rec = new Record(col)
        rec.load(p)
        // PocketBase save valida automaticamente
        app.save(rec)
        results.push({ i, ok: true, id: rec.id })
        app.delete(rec)
      } catch (e) {
        results.push({ i, ok: false, err: String(e), data: e && e.data, msg: e && e.message })
      }
    }

    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const audit = new Record(auditCol)
      audit.set('usuario_nome', 'Probe 3')
      audit.set('usuario_email', 'probe3@teste.local')
      audit.set('acao', 'Probe 3 Record Load')
      audit.set('area', 'Prestação de Contas')
      audit.set('detalhe', JSON.stringify(results))
      app.save(audit)
    } catch (_) {}
  },
  (app) => {},
)
