migrate(
  (app) => {
    // 1. Atualizar contas_receber onde setor é vazio ou nulo
    // Derivar de curso, origem e descricao, com fallback para 'contabil'
    app
      .db()
      .newQuery(`
      UPDATE contas_receber
      SET setor = CASE
        -- Cursos e Treinamentos
        WHEN (curso IS NOT NULL AND TRIM(curso) != '') OR
             LOWER(origem) LIKE '%curso%' OR LOWER(origem) LIKE '%treina%' OR LOWER(origem) LIKE '%palestra%' OR LOWER(origem) LIKE '%ingles%' OR LOWER(origem) LIKE '%informa%' OR LOWER(origem) LIKE '%negocio%' OR LOWER(origem) LIKE '%administra%' OR
             LOWER(descricao) LIKE '%ingles%' OR LOWER(descricao) LIKE '%english%' OR LOWER(descricao) LIKE '%informa%' OR LOWER(descricao) LIKE '%treina%' OR LOWER(descricao) LIKE '%curso%' OR LOWER(descricao) LIKE '%palestra%'
          THEN 'cursos_treinamentos'

        -- Marketing
        WHEN LOWER(origem) LIKE '%market%' OR LOWER(origem) LIKE '%mkt%' OR LOWER(origem) LIKE '%propagan%' OR
             LOWER(descricao) LIKE '%market%' OR LOWER(descricao) LIKE '%mkt%' OR LOWER(descricao) LIKE '%propagan%'
          THEN 'marketing'

        -- Certificado Digital
        WHEN LOWER(origem) LIKE '%certif%' OR LOWER(origem) LIKE '%token%' OR LOWER(origem) LIKE '%ecpf%' OR LOWER(origem) LIKE '%ecnpj%' OR
             LOWER(descricao) LIKE '%certif%' OR LOWER(descricao) LIKE '%token%' OR LOWER(descricao) LIKE '%ecpf%' OR LOWER(descricao) LIKE '%ecnpj%'
          THEN 'certificado_digital'

        -- TI / Informática de Produtos / ERP
        WHEN LOWER(origem) LIKE '%sistema%' OR LOWER(origem) LIKE '%aplicativo%' OR LOWER(origem) LIKE '%tecnologia%' OR
             LOWER(descricao) LIKE '%zucchetti%' OR LOWER(descricao) LIKE '%sistema%' OR LOWER(descricao) LIKE '%software%' OR LOWER(descricao) LIKE '%aplicativo%'
          THEN 'contabil'

        -- Contábil (Honorários, Consultoria, Serviços Contábeis, Abertura, etc.)
        WHEN LOWER(origem) LIKE '%honor%' OR LOWER(origem) LIKE '%contab%' OR LOWER(origem) LIKE '%fiscal%' OR LOWER(origem) LIKE '%societ%' OR LOWER(origem) LIKE '%abertura%' OR LOWER(origem) LIKE '%alteracao%' OR LOWER(origem) LIKE '%regularizacao%' OR LOWER(origem) LIKE '%coaching%' OR LOWER(origem) LIKE '%receitas operacionais%' OR
             LOWER(descricao) LIKE '%honor%' OR LOWER(descricao) LIKE '%contab%' OR LOWER(descricao) LIKE '%fiscal%' OR LOWER(descricao) LIKE '%simples nacional%' OR LOWER(descricao) LIKE '%coaching%'
          THEN 'contabil'

        -- Padrão caso não haja correspondência clara
        ELSE 'contabil'
      END
      WHERE setor IS NULL OR TRIM(setor) = '';
    `)
      .execute()

    // 2. Atualizar contas_pagar onde setor é vazio ou nulo
    app
      .db()
      .newQuery(`
      UPDATE contas_pagar
      SET setor = CASE
        -- Cursos e Treinamentos
        WHEN (curso IS NOT NULL AND TRIM(curso) != '') OR
             LOWER(origem) LIKE '%curso%' OR LOWER(origem) LIKE '%treina%' OR LOWER(origem) LIKE '%palestra%' OR LOWER(origem) LIKE '%ingles%' OR LOWER(origem) LIKE '%informa%' OR LOWER(origem) LIKE '%negocio%' OR LOWER(origem) LIKE '%administra%' OR
             LOWER(descricao) LIKE '%ingles%' OR LOWER(descricao) LIKE '%english%' OR LOWER(descricao) LIKE '%informa%' OR LOWER(descricao) LIKE '%treina%' OR LOWER(descricao) LIKE '%curso%' OR LOWER(descricao) LIKE '%palestra%' OR LOWER(descricao) LIKE '%material%'
          THEN 'cursos_treinamentos'

        -- Marketing
        WHEN LOWER(origem) LIKE '%market%' OR LOWER(origem) LIKE '%mkt%' OR LOWER(origem) LIKE '%propagan%' OR
             LOWER(descricao) LIKE '%market%' OR LOWER(descricao) LIKE '%mkt%' OR LOWER(descricao) LIKE '%propagan%'
          THEN 'marketing'

        -- Certificado Digital
        WHEN LOWER(origem) LIKE '%certif%' OR LOWER(origem) LIKE '%token%' OR LOWER(origem) LIKE '%ecpf%' OR LOWER(origem) LIKE '%ecnpj%' OR
             LOWER(descricao) LIKE '%certif%' OR LOWER(descricao) LIKE '%token%' OR LOWER(descricao) LIKE '%ecpf%' OR LOWER(descricao) LIKE '%ecnpj%'
          THEN 'certificado_digital'

        -- TI / Informática de Produtos / ERP
        WHEN LOWER(origem) LIKE '%sistema%' OR LOWER(origem) LIKE '%aplicativo%' OR LOWER(origem) LIKE '%tecnologia%' OR
             LOWER(descricao) LIKE '%zucchetti%' OR LOWER(descricao) LIKE '%sistema%' OR LOWER(descricao) LIKE '%software%' OR LOWER(descricao) LIKE '%aplicativo%'
          THEN 'contabil'

        -- Contábil (Honorários, Consultoria, Serviços Contábeis, etc.)
        WHEN LOWER(origem) LIKE '%honor%' OR LOWER(origem) LIKE '%contab%' OR LOWER(origem) LIKE '%fiscal%' OR LOWER(origem) LIKE '%societ%' OR LOWER(origem) LIKE '%simples%' OR LOWER(origem) LIKE '%fgts%' OR
             LOWER(descricao) LIKE '%honor%' OR LOWER(descricao) LIKE '%contab%' OR LOWER(descricao) LIKE '%fiscal%' OR LOWER(descricao) LIKE '%simples nacional%' OR LOWER(descricao) LIKE '%fgts%' OR LOWER(descricao) LIKE '%darf%' OR LOWER(descricao) LIKE '%inss%' OR LOWER(descricao) LIKE '%gps%'
          THEN 'contabil'

        -- Padrão caso não haja correspondência clara
        ELSE 'contabil'
      END
      WHERE setor IS NULL OR TRIM(setor) = '';
    `)
      .execute()
  },
  (app) => {
    // Reversão não necessária para backfill de campo obrigatório
  },
)
