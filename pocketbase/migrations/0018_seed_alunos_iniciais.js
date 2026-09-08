migrate(
  (app) => {
    // Obter turmas existentes para vinculação dos alunos iniciais
    let turmaIngles, turmaInfo, turmaLideranca
    try {
      turmaIngles = app.findFirstRecordByData('turmas', 'nome', 'Turma Inglês Noturno 2026.2')
    } catch (_) {}
    try {
      turmaInfo = app.findFirstRecordByData(
        'turmas',
        'nome',
        'Turma Informática Prática — Matutino',
      )
    } catch (_) {}
    try {
      turmaLideranca = app.findFirstRecordByData(
        'turmas',
        'nome',
        'Treinamento Liderança e Negócios',
      )
    } catch (_) {}

    const alunosCol = app.findCollectionByNameOrId('alunos')

    const alunosIniciais = [
      {
        nome: 'Juliana Beatriz Mendes',
        cpf: '345.678.901-22',
        email: 'juliana.mendes@email.com',
        telefone: '(61) 98123-4567',
        endereco: 'Asa Sul, SQS 308, Bloco F, Brasília - DF',
        turma: turmaIngles ? turmaIngles.id : '',
        forma_pagamento: 'a_vista',
        meio_pagamento: 'pix',
        valor: 1800,
        numero_parcelas: 1,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        data_primeira_parcela: null,
        status: 'pendente',
      },
      {
        nome: 'Rodrigo Santoro de Oliveira',
        cpf: '456.789.012-33',
        email: 'rodrigo.santoro@email.com',
        telefone: '(61) 99234-5678',
        endereco: 'Sudoeste, QMSW 5, Lote 12, Brasília - DF',
        turma: turmaInfo ? turmaInfo.id : '',
        forma_pagamento: 'parcelado',
        meio_pagamento: 'boleto',
        valor: 2400,
        numero_parcelas: 4,
        data_vencimento: null,
        data_primeira_parcela: '2026-09-10 12:00:00.000Z',
        status: 'pendente',
      },
      {
        nome: 'Camila Vasconcelos Ramos',
        cpf: '567.890.123-44',
        email: 'camila.ramos@email.com',
        telefone: '(61) 98345-6789',
        endereco: 'Lago Norte, SHIN QL 8, Conjunto 2, Brasília - DF',
        turma: turmaLideranca ? turmaLideranca.id : '',
        forma_pagamento: 'parcelado',
        meio_pagamento: 'cartao',
        valor: 3000,
        numero_parcelas: 3,
        data_vencimento: null,
        data_primeira_parcela: '2026-09-20 12:00:00.000Z',
        status: 'pendente',
      },
    ]

    for (let i = 0; i < alunosIniciais.length; i++) {
      const a = alunosIniciais[i]
      if (!a.turma) continue
      try {
        app.findFirstRecordByData('alunos', 'nome', a.nome)
      } catch (_) {
        const rec = new Record(alunosCol)
        rec.set('nome', a.nome)
        rec.set('cpf', a.cpf)
        rec.set('email', a.email)
        rec.set('telefone', a.telefone)
        rec.set('endereco', a.endereco)
        rec.set('turma', a.turma)
        rec.set('forma_pagamento', a.forma_pagamento)
        rec.set('meio_pagamento', a.meio_pagamento)
        rec.set('valor', a.valor)
        rec.set('numero_parcelas', a.numero_parcelas)
        rec.set('data_vencimento', a.data_vencimento)
        rec.set('data_primeira_parcela', a.data_primeira_parcela)
        rec.set('status', a.status)
        app.save(rec)
      }
    }
  },
  (app) => {
    const nomes = [
      'Juliana Beatriz Mendes',
      'Rodrigo Santoro de Oliveira',
      'Camila Vasconcelos Ramos',
    ]
    for (let i = 0; i < nomes.length; i++) {
      try {
        const rec = app.findFirstRecordByData('alunos', 'nome', nomes[i])
        app.delete(rec)
      } catch (_) {}
    }
  },
)
