migrate(
  (app) => {
    const devedores = new Collection({
      name: 'devedores',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        { name: 'nome', type: 'text', required: true },
        {
          name: 'tipo',
          type: 'select',
          required: true,
          values: ['Aluno', 'Cliente PF', 'Cliente PJ', 'Fornecedor', 'Outro'],
          maxSelect: 1,
        },
        { name: 'cpf_cnpj', type: 'text', required: false },
        { name: 'telefone', type: 'text', required: false },
        { name: 'whatsapp', type: 'text', required: false },
        { name: 'email', type: 'text', required: false },
        {
          name: 'setor',
          type: 'select',
          required: true,
          values: ['Contábil', 'Marketing', 'Cursos e Treinamentos', 'Certificado Digital'],
          maxSelect: 1,
        },
        { name: 'centro_custo', type: 'text', required: false },
        { name: 'descricao_divida', type: 'text', required: false },
        { name: 'valor_total', type: 'number', required: false },
        { name: 'valor_em_aberto', type: 'number', required: false },
        { name: 'parcelas_em_aberto', type: 'number', required: false },
        { name: 'data_vencimento', type: 'date', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          values: ['Em aberto', 'Em atraso', 'Negociando', 'Pago/Quitado'],
          maxSelect: 1,
        },
        { name: 'observacao', type: 'text', required: false },
        { name: 'origem_referencia_id', type: 'text', required: false },
        { name: 'origem_tipo', type: 'text', required: false },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE INDEX idx_devedores_nome ON devedores (nome)',
        'CREATE INDEX idx_devedores_tipo ON devedores (tipo)',
        'CREATE INDEX idx_devedores_setor ON devedores (setor)',
        'CREATE INDEX idx_devedores_status ON devedores (status)',
        'CREATE INDEX idx_devedores_vencimento ON devedores (data_vencimento)',
      ],
    })
    app.save(devedores)

    // Semente inicial de devedores representativos cobrindo vários setores e tipos
    const seedDevedores = [
      {
        nome: 'Juliana Beatriz Mendes',
        tipo: 'Aluno',
        cpf_cnpj: '345.678.901-22',
        telefone: '(61) 98123-4567',
        whatsapp: '(61) 98123-4567',
        email: 'juliana.mendes@email.com',
        setor: 'Cursos e Treinamentos',
        centro_custo: 'Turma Inglês Noturno 2026.2',
        descricao_divida: 'Mensalidade Curso de Inglês Noturno',
        valor_total: 1800,
        valor_em_aberto: 1800,
        parcelas_em_aberto: 1,
        data_vencimento: '2026-09-15 12:00:00.000Z',
        status: 'Em atraso',
        observacao: 'Aluno inscrito com pendência na primeira parcela.',
      },
      {
        nome: 'Rodrigo Santoro de Oliveira',
        tipo: 'Aluno',
        cpf_cnpj: '456.789.012-33',
        telefone: '(61) 99234-5678',
        whatsapp: '(61) 99234-5678',
        email: 'rodrigo.santoro@email.com',
        setor: 'Cursos e Treinamentos',
        centro_custo: 'Turma Informática Prática — Matutino',
        descricao_divida: 'Parcelas 1 e 2 Curso de Informática Prática',
        valor_total: 2400,
        valor_em_aberto: 1200,
        parcelas_em_aberto: 2,
        data_vencimento: '2026-09-10 12:00:00.000Z',
        status: 'Em atraso',
        observacao: 'Aguardando comprovante de transferência bancária.',
      },
      {
        nome: 'Alpha Distribuidora e Logística LTDA',
        tipo: 'Cliente PJ',
        cpf_cnpj: '12.345.678/0001-90',
        telefone: '(61) 3344-5566',
        whatsapp: '(61) 99887-1122',
        email: 'financeiro@alphadistribuidora.com.br',
        setor: 'Contábil',
        centro_custo: 'Honorários Mensais',
        descricao_divida: 'Honorários contábeis e assessoria fiscal competência 08/2026',
        valor_total: 4500,
        valor_em_aberto: 4500,
        parcelas_em_aberto: 1,
        data_vencimento: '2026-09-05 12:00:00.000Z',
        status: 'Negociando',
        observacao: 'Cliente solicitou novo boleto com prorrogação para o dia 20.',
      },
      {
        nome: 'Clínica Odontológica Sorriso Perfeito',
        tipo: 'Cliente PJ',
        cpf_cnpj: '98.765.432/0001-10',
        telefone: '(61) 3223-9988',
        whatsapp: '(61) 99112-3344',
        email: 'contato@clinicasorriso.com.br',
        setor: 'Certificado Digital',
        centro_custo: 'Emissão e-CNPJ A3',
        descricao_divida: '2 Certificados Digitais e-CNPJ token 3 anos',
        valor_total: 780,
        valor_em_aberto: 780,
        parcelas_em_aberto: 1,
        data_vencimento: '2026-08-28 12:00:00.000Z',
        status: 'Em atraso',
        observacao: 'Certificado emitido e validado, pagamento ainda em aberto.',
      },
      {
        nome: 'Carlos Eduardo Ferreira da Silva',
        tipo: 'Cliente PF',
        cpf_cnpj: '213.546.879-00',
        telefone: '(61) 98765-4321',
        whatsapp: '(61) 98765-4321',
        email: 'carlos.ferreira@email.com',
        setor: 'Marketing',
        centro_custo: 'Gestão de Tráfego e Redes Sociais',
        descricao_divida: 'Campanha de lançamento de infoproduto',
        valor_total: 3200,
        valor_em_aberto: 1600,
        parcelas_em_aberto: 1,
        data_vencimento: '2026-09-02 12:00:00.000Z',
        status: 'Em atraso',
        observacao: 'Primeira parcela quitada, segunda em atraso há mais de 10 dias.',
      },
      {
        nome: 'Tech Graf Gráfica e Editora LTDA',
        tipo: 'Fornecedor',
        cpf_cnpj: '33.221.100/0001-55',
        telefone: '(61) 3456-7890',
        whatsapp: '(61) 99223-4455',
        email: 'contato@techgraf.com.br',
        setor: 'Cursos e Treinamentos',
        centro_custo: 'Apostilas e Materiais Didáticos',
        descricao_divida: 'Adiantamento de material impresso cancelado (restituição de saldo)',
        valor_total: 1500,
        valor_em_aberto: 1500,
        parcelas_em_aberto: 1,
        data_vencimento: '2026-08-15 12:00:00.000Z',
        status: 'Em atraso',
        observacao: 'Fornecedor se comprometeu a estornar o valor pago a maior.',
      },
      {
        nome: 'Mariana Duarte Alencar',
        tipo: 'Cliente PF',
        cpf_cnpj: '678.901.234-55',
        telefone: '(61) 98456-7890',
        whatsapp: '(61) 98456-7890',
        email: 'mariana.alencar@email.com',
        setor: 'Contábil',
        centro_custo: 'Imposto de Renda PF',
        descricao_divida: 'Elaboração e retificação IRPF 2026',
        valor_total: 450,
        valor_em_aberto: 0,
        parcelas_em_aberto: 0,
        data_vencimento: '2026-08-30 12:00:00.000Z',
        status: 'Pago/Quitado',
        observacao: 'Serviço concluído e honorário recebido via PIX.',
      },
    ]

    for (let i = 0; i < seedDevedores.length; i++) {
      const item = seedDevedores[i]
      try {
        app.findFirstRecordByData('devedores', 'nome', item.nome)
      } catch (_) {
        const rec = new Record(devedores)
        rec.set('nome', item.nome)
        rec.set('tipo', item.tipo)
        rec.set('cpf_cnpj', item.cpf_cnpj)
        rec.set('telefone', item.telefone)
        rec.set('whatsapp', item.whatsapp)
        rec.set('email', item.email)
        rec.set('setor', item.setor)
        rec.set('centro_custo', item.centro_custo)
        rec.set('descricao_divida', item.descricao_divida)
        rec.set('valor_total', item.valor_total)
        rec.set('valor_em_aberto', item.valor_em_aberto)
        rec.set('parcelas_em_aberto', item.parcelas_em_aberto)
        rec.set('data_vencimento', item.data_vencimento)
        rec.set('status', item.status)
        rec.set('observacao', item.observacao)
        app.save(rec)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('devedores')
      app.delete(col)
    } catch (_) {}
  },
)
