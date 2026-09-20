migrate(
  (app) => {
    // 1. Coleção setores_subdivisoes
    const collection = new Collection({
      name: 'setores_subdivisoes',
      type: 'base',
      listRule: "@request.auth.id != ''",
      viewRule: "@request.auth.id != ''",
      createRule: "@request.auth.id != ''",
      updateRule: "@request.auth.id != ''",
      deleteRule: "@request.auth.id != ''",
      fields: [
        {
          name: 'setor',
          type: 'text',
          required: true,
        },
        {
          name: 'nome',
          type: 'text',
          required: true,
        },
        {
          name: 'subdivisoes',
          type: 'json',
          required: true,
        },
        {
          name: 'ordem',
          type: 'number',
        },
        {
          name: 'cor',
          type: 'text',
        },
        {
          name: 'cor_bg',
          type: 'text',
        },
        {
          name: 'cor_badge',
          type: 'text',
        },
        { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
        { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_setores_subdivisoes_setor ON setores_subdivisoes (setor)',
        'CREATE INDEX idx_setores_subdivisoes_ordem ON setores_subdivisoes (ordem)',
      ],
    })
    app.save(collection)

    // 2. Seed inicial dos 4 setores canônicos com base no src/types/financeiro.ts
    const setoresIniciais = [
      {
        setor: 'contabil',
        nome: 'Contábil',
        ordem: 1,
        cor: '#0F4C81',
        cor_bg: 'bg-[#0F4C81]/10',
        cor_badge: 'bg-[#0F4C81] text-white',
        subdivisoes: ['Honorários', 'Consultoria', 'Serviços Contábeis'],
      },
      {
        setor: 'marketing',
        nome: 'Marketing',
        ordem: 2,
        cor: '#7C3AED',
        cor_bg: 'bg-[#7C3AED]/10',
        cor_badge: 'bg-[#7C3AED] text-white',
        subdivisoes: ['Serviços de Marketing'],
      },
      {
        setor: 'cursos_treinamentos',
        nome: 'Cursos e Treinamentos',
        ordem: 3,
        cor: '#EA580C',
        cor_bg: 'bg-[#EA580C]/10',
        cor_badge: 'bg-[#EA580C] text-white',
        subdivisoes: [
          'Curso de Inglês',
          'Curso de Informática',
          'Empreendedorismo e Negócios',
          'Assistente Administrativo',
          'Treinamentos',
          'Palestras',
        ],
      },
      {
        setor: 'certificado_digital',
        nome: 'Certificado Digital',
        ordem: 4,
        cor: '#059669',
        cor_bg: 'bg-[#059669]/10',
        cor_badge: 'bg-[#059669] text-white',
        subdivisoes: ['Certificado Digital'],
      },
    ]

    for (const item of setoresIniciais) {
      try {
        app.findFirstRecordByData('setores_subdivisoes', 'setor', item.setor)
      } catch (_) {
        const record = new Record(collection)
        record.set('setor', item.setor)
        record.set('nome', item.nome)
        record.set('ordem', item.ordem)
        record.set('cor', item.cor)
        record.set('cor_bg', item.cor_bg)
        record.set('cor_badge', item.cor_badge)
        record.set('subdivisoes', item.subdivisoes)
        app.save(record)
      }
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('setores_subdivisoes')
      app.delete(col)
    } catch (_) {}
  },
)
