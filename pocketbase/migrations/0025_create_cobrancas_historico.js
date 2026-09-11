/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // 1. Cria a coleção cobrancas_historico
    const cobrancasHistorico = new Collection({
      name: 'cobrancas_historico',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'devedor',
          type: 'relation',
          required: false,
          collectionId: app.findCollectionByNameOrId('devedores').id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'nome_contato', type: 'text', required: true },
        {
          name: 'canal',
          type: 'select',
          required: true,
          values: ['WhatsApp', 'E-mail', 'Ligação'],
          maxSelect: 1,
        },
        { name: 'data_hora', type: 'date', required: true },
        {
          name: 'tom',
          type: 'select',
          required: true,
          values: ['Leve e Amigável', 'Formal e Direto', 'Firme', 'Notificação Extrajudicial'],
          maxSelect: 1,
        },
        { name: 'teor_mensagem', type: 'text', required: false },
        { name: 'resposta_devedor', type: 'text', required: false },
        {
          name: 'resultado',
          type: 'select',
          required: false,
          values: [
            'prometeu_pagar',
            'pediu_prazo',
            'negou',
            'sem_resposta',
            'pagou',
            'em_negociacao',
            'contato_agendado',
          ],
          maxSelect: 1,
        },
        { name: 'proximos_passos', type: 'text', required: false },
        { name: 'data_proximo_contato', type: 'date', required: false },
        { name: 'valor_cobrado', type: 'number', required: false },
        { name: 'sucesso', type: 'bool', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_cobrancas_devedor ON cobrancas_historico (devedor)',
        'CREATE INDEX idx_cobrancas_canal ON cobrancas_historico (canal)',
        'CREATE INDEX idx_cobrancas_data_hora ON cobrancas_historico (data_hora)',
        'CREATE INDEX idx_cobrancas_resultado ON cobrancas_historico (resultado)',
      ],
    })
    app.save(cobrancasHistorico)

    // 2. Concede ferramentas de devedores e cobrancas_historico ao agente nativo assistente-infolegis
    try {
      $ai.agents.putTools(app, 'assistente-infolegis', [
        {
          collection: 'devedores',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'cobrancas_historico',
          perms: { list: true, read: true, create: true, update: true },
        },
      ])
    } catch (e) {
      console.log('Nota: Agente assistente-infolegis não encontrado ou ferramentas mantidas:', e)
    }

    // 3. Semente inicial ilustrativa de histórico para enriquecer o motor inteligente
    try {
      const devedor1 = app.findFirstRecordByData('devedores', 'nome', 'Juliana Beatriz Mendes')
      if (devedor1) {
        const h1 = new Record(cobrancasHistorico)
        h1.set('devedor', devedor1.id)
        h1.set('nome_contato', devedor1.getString('nome'))
        h1.set('canal', 'WhatsApp')
        h1.set('data_hora', '2026-09-16 14:30:00.000Z')
        h1.set('tom', 'Leve e Amigável')
        h1.set(
          'teor_mensagem',
          'Olá, Juliana Beatriz Mendes! Lembrete cordial sobre a mensalidade do Curso de Inglês no valor de R$ 1.800,00 com vencimento em 15/09/2026.',
        )
        h1.set(
          'resposta_devedor',
          'Disse que teve um imprevisto bancário e prometeu transferir até sexta-feira.',
        )
        h1.set('resultado', 'prometeu_pagar')
        h1.set('proximos_passos', 'Acompanhar recebimento na sexta-feira ou enviar chave PIX.')
        h1.set('data_proximo_contato', '2026-09-19 10:00:00.000Z')
        h1.set('valor_cobrado', 1800)
        h1.set('sucesso', true)
        app.save(h1)
      }

      const devedor2 = app.findFirstRecordByData('devedores', 'nome', 'Rodrigo Santoro de Oliveira')
      if (devedor2) {
        const h2 = new Record(cobrancasHistorico)
        h2.set('devedor', devedor2.id)
        h2.set('nome_contato', devedor2.getString('nome'))
        h2.set('canal', 'WhatsApp')
        h2.set('data_hora', '2026-09-11 10:15:00.000Z')
        h2.set('tom', 'Leve e Amigável')
        h2.set(
          'teor_mensagem',
          'Lembrete amigável sobre as parcelas do curso de Informática Prática no valor de R$ 1.200,00.',
        )
        h2.set('resposta_devedor', 'Mensagem entregue, mas sem retorno por mais de 48h.')
        h2.set('resultado', 'sem_resposta')
        h2.set('proximos_passos', 'Subir tom para Formal e Direto via WhatsApp/E-mail.')
        h2.set('data_proximo_contato', '2026-09-14 09:00:00.000Z')
        h2.set('valor_cobrado', 1200)
        h2.set('sucesso', false)
        app.save(h2)

        const h3 = new Record(cobrancasHistorico)
        h3.set('devedor', devedor2.id)
        h3.set('nome_contato', devedor2.getString('nome'))
        h3.set('canal', 'Ligação')
        h3.set('data_hora', '2026-09-14 11:20:00.000Z')
        h3.set('tom', 'Formal e Direto')
        h3.set(
          'teor_mensagem',
          'Contato telefônico sobre parcelas em aberto há mais de 4 dias. Solicitada confirmação do comprovante.',
        )
        h3.set(
          'resposta_devedor',
          'Atendeu a ligação, confirmou que fará o pagamento via PIX na segunda-feira.',
        )
        h3.set('resultado', 'prometeu_pagar')
        h3.set('proximos_passos', 'Confirmar recebimento do PIX.')
        h3.set('data_proximo_contato', '2026-09-15 14:00:00.000Z')
        h3.set('valor_cobrado', 1200)
        h3.set('sucesso', true)
        app.save(h3)
      }
    } catch (_) {}
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('cobrancas_historico')
      app.delete(col)
    } catch (_) {}
  },
)
