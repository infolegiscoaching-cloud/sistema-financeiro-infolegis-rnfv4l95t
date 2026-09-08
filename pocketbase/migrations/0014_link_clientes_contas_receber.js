migrate(
  (app) => {
    // 1. Obter clientes existentes
    let alfaId = ''
    let betaId = ''
    let gamaId = ''
    let deltaId = ''
    let carlosId = ''
    let marianaId = ''

    try {
      const alfa = app.findFirstRecordByData(
        'clientes',
        'nome',
        'Alfa Consultoria e Treinamentos Ltda',
      )
      alfaId = alfa.id
    } catch (_) {}

    try {
      const beta = app.findFirstRecordByData(
        'clientes',
        'nome',
        'Beta Engenharia & Soluções Integradas',
      )
      betaId = beta.id
    } catch (_) {}

    try {
      const carlos = app.findFirstRecordByData(
        'clientes',
        'nome',
        'Carlos Eduardo Oliveira dos Santos',
      )
      carlosId = carlos.id
    } catch (_) {}

    try {
      const mariana = app.findFirstRecordByData('clientes', 'nome', 'Mariana Duarte Silva')
      marianaId = mariana.id
    } catch (_) {}

    // Criar Cliente Gama e Cliente Delta se não existirem
    const clientesCol = app.findCollectionByNameOrId('clientes')

    try {
      const gama = app.findFirstRecordByData('clientes', 'nome', 'Gama Comércio e Serviços Ltda')
      gamaId = gama.id
    } catch (_) {
      const recGama = new Record(clientesCol)
      recGama.set('nome', 'Gama Comércio e Serviços Ltda')
      recGama.set('tipo', 'pj')
      recGama.set('cpf_cnpj', '45.678.901/0001-23')
      recGama.set('telefone', '(61) 3234-5678')
      recGama.set('email', 'contato@gamacomercio.com.br')
      recGama.set('endereco', 'SIA Trecho 3, Lote 620, Brasília - DF')
      recGama.set('observacao', 'Cliente atendido no setor contábil.')
      app.save(recGama)
      gamaId = recGama.id
    }

    try {
      const delta = app.findFirstRecordByData('clientes', 'nome', 'Delta Tecnologia e Comunicação')
      deltaId = delta.id
    } catch (_) {
      const recDelta = new Record(clientesCol)
      recDelta.set('nome', 'Delta Tecnologia e Comunicação')
      recDelta.set('tipo', 'pj')
      recDelta.set('cpf_cnpj', '67.890.123/0001-45')
      recDelta.set('telefone', '(61) 3345-6789')
      recDelta.set('email', 'financeiro@deltatec.com.br')
      recDelta.set('endereco', 'SIG Quadra 1, Ed. Barão do Rio Branco, Brasília - DF')
      recDelta.set('observacao', 'Cliente de gestão de redes sociais e marketing.')
      app.save(recDelta)
      deltaId = recDelta.id
    }

    // 2. Vincular clientes aos lançamentos de contas_receber que possuem menção ou afinidade
    const vinculos = [
      { prefixo: 'Honorários mensais — Cliente ALFA', clienteId: alfaId },
      { prefixo: 'Consultoria tributária — Cliente BETA', clienteId: betaId },
      { prefixo: 'Serviços contábeis — Cliente GAMA', clienteId: gamaId },
      { prefixo: 'Gestão de redes sociais — Cliente DELTA', clienteId: deltaId },
      { prefixo: 'Curso de Inglês — turma 12', clienteId: carlosId },
      { prefixo: 'Emissão de Certificado Digital — ACME', clienteId: marianaId },
    ]

    for (let i = 0; i < vinculos.length; i++) {
      const item = vinculos[i]
      if (!item.clienteId) continue

      try {
        const lancamento = app.findFirstRecordByData('contas_receber', 'descricao', item.prefixo)
        if (!lancamento.getString('cliente')) {
          lancamento.set('cliente', item.clienteId)
          app.save(lancamento)
        }
      } catch (_) {}
    }
  },
  (app) => {
    // down migration
  },
)
