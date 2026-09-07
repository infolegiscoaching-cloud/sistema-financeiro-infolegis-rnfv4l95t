migrate(
  (app) => {
    // 1. Seed Usuário
    const users = app.findCollectionByNameOrId('_pb_users_auth_')
    try {
      app.findAuthRecordByEmail('_pb_users_auth_', 'infolegis.coaching@gmail.com')
    } catch (_) {
      const adminUser = new Record(users)
      adminUser.setEmail('infolegis.coaching@gmail.com')
      adminUser.setPassword('Skip@Pass')
      adminUser.setVerified(true)
      adminUser.set('name', 'Infolegis Administrador')
      app.save(adminUser)
    }

    // Obter ano e mês correntes em formato ISO (YYYY-MM-DD)
    const now = new Date()
    const year = now.getFullYear()
    const month = String(now.getMonth() + 1).padStart(2, '0')

    const buildDate = (day) => `${year}-${month}-${String(day).padStart(2, '0')} 12:00:00.000Z`

    // 2. Seed Contas a Receber
    const crCol = app.findCollectionByNameOrId('contas_receber')

    const seedReceber = [
      {
        descricao: 'Honorários mensais — Cliente ALFA',
        setor: 'contabil',
        origem: 'Honorários',
        valor: 12500,
        data_vencimento: buildDate(5),
      },
      {
        descricao: 'Consultoria tributária — Cliente BETA',
        setor: 'contabil',
        origem: 'Consultoria',
        valor: 7800,
        data_vencimento: buildDate(10),
      },
      {
        descricao: 'Serviços contábeis — Cliente GAMA',
        setor: 'contabil',
        origem: 'Serviços Contábeis',
        valor: 9300,
        data_vencimento: buildDate(15),
      },
      {
        descricao: 'Gestão de redes sociais — Cliente DELTA',
        setor: 'marketing',
        origem: 'Serviços de Marketing',
        valor: 5200,
        data_vencimento: buildDate(8),
      },
      {
        descricao: 'Curso de Inglês — turma 12',
        setor: 'cursos_treinamentos',
        origem: 'Curso de Inglês',
        valor: 3400,
        data_vencimento: buildDate(12),
      },
      {
        descricao: 'Curso de Informática — turma 5',
        setor: 'cursos_treinamentos',
        origem: 'Curso de Informática',
        valor: 2900,
        data_vencimento: buildDate(14),
      },
      {
        descricao: 'Empreendedorismo e Negócios — turma 3',
        setor: 'cursos_treinamentos',
        origem: 'Empreendedorismo e Negócios',
        valor: 4100,
        data_vencimento: buildDate(18),
      },
      {
        descricao: 'Assistente Administrativo — turma 8',
        setor: 'cursos_treinamentos',
        origem: 'Assistente Administrativo',
        valor: 3200,
        data_vencimento: buildDate(20),
      },
      {
        descricao: 'Treinamento — equipe EPSON',
        setor: 'cursos_treinamentos',
        origem: 'Treinamentos',
        valor: 2500,
        data_vencimento: buildDate(22),
      },
      {
        descricao: 'Palestra — Semana do Empreendedor',
        setor: 'cursos_treinamentos',
        origem: 'Palestras',
        valor: 1800,
        data_vencimento: buildDate(25),
      },
      {
        descricao: 'Emissão de Certificado Digital — ACME',
        setor: 'certificado_digital',
        origem: 'Certificado Digital',
        valor: 2200,
        data_vencimento: buildDate(28),
      },
    ]

    for (let i = 0; i < seedReceber.length; i++) {
      const item = seedReceber[i]
      try {
        app.findFirstRecordByData('contas_receber', 'descricao', item.descricao)
      } catch (_) {
        const rec = new Record(crCol)
        rec.set('descricao', item.descricao)
        rec.set('setor', item.setor)
        rec.set('origem', item.origem)
        rec.set('valor', item.valor)
        rec.set('data_vencimento', item.data_vencimento)
        app.save(rec)
      }
    }

    // 3. Seed Contas a Pagar
    const cpCol = app.findCollectionByNameOrId('contas_pagar')

    const seedPagar = [
      {
        descricao: 'Aluguel do escritório',
        setor: 'contabil',
        valor: 4500,
        data_vencimento: buildDate(5),
        status: 'pago',
      },
      {
        descricao: 'Folha de pagamento',
        setor: 'contabil',
        valor: 18000,
        data_vencimento: buildDate(10),
        status: 'pago',
      },
      {
        descricao: 'Conta de energia',
        setor: 'contabil',
        valor: 850,
        data_vencimento: buildDate(15),
        status: 'pendente',
      },
      {
        descricao: 'Internet e telefonia',
        setor: 'contabil',
        valor: 420,
        data_vencimento: buildDate(12),
        status: 'pago',
      },
      {
        descricao: 'Assinatura de plataforma de marketing',
        setor: 'marketing',
        valor: 680,
        data_vencimento: buildDate(8),
        status: 'pago',
      },
      {
        descricao: 'Anúncios patrocinados',
        setor: 'marketing',
        valor: 1200,
        data_vencimento: buildDate(7),
        status: 'pago',
      },
      {
        descricao: 'Marketing digital — impulsionamento',
        setor: 'marketing',
        valor: 700,
        data_vencimento: buildDate(18),
        status: 'pendente',
      },
      {
        descricao: 'Material didático — Cursos',
        setor: 'cursos_treinamentos',
        valor: 950,
        data_vencimento: buildDate(20),
        status: 'pendente',
      },
      {
        descricao: 'Licença de software de certificação',
        setor: 'certificado_digital',
        valor: 1500,
        data_vencimento: buildDate(22),
        status: 'pendente',
      },
    ]

    for (let j = 0; j < seedPagar.length; j++) {
      const item = seedPagar[j]
      try {
        app.findFirstRecordByData('contas_pagar', 'descricao', item.descricao)
      } catch (_) {
        const rec = new Record(cpCol)
        rec.set('descricao', item.descricao)
        rec.set('setor', item.setor)
        rec.set('valor', item.valor)
        rec.set('data_vencimento', item.data_vencimento)
        rec.set('status', item.status)
        app.save(rec)
      }
    }
  },
  (app) => {
    // Opcional down migration
  },
)
