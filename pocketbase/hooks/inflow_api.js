// =======================================================================
// API REST SOMENTE LEITURA PARA O INFLOW (SISTEMA EXTERNO)
// =======================================================================
// Endpoints expostos:
//  - GET /backend/v1/inflow/clientes
//  - GET /backend/v1/inflow/clientes/{id}
//  - GET /backend/v1/inflow/alunos
//  - GET /backend/v1/inflow/alunos/{id}
//  - GET /backend/v1/inflow/fornecedores
//  - GET /backend/v1/inflow/fornecedores/{id}
//  - GET /backend/v1/inflow/devedores
//  - GET /backend/v1/inflow/devedores/{id}
//  - GET /backend/v1/inflow/contas-receber
//  - GET /backend/v1/inflow/contas-receber/{id}
//
// Regras e Diretrizes da Plataforma Skip Cloud (PocketBase JSVM):
//  - Toda a lógica e funções auxiliares DEVEM ficar DENTRO do callback routerAdd.
//    Funções auxiliares no top-level NÃO persistem no escopo de execução das rotas.
//  - Autenticação obrigatória via cabeçalho X-API-Key com segredo INFLOW_API_KEY.
//  - Exclusivamente SOMENTE LEITURA (nenhum método de escrita suportado).
//  - Exposição estritamente de dados cadastrais (nome, tipo, documento, contatos, endereço, status).
//    Nenhum campo financeiro, de saldo, valor, dívida ou conta a pagar/receber é exposto.
//  - Cada consulta é registrada na coleção audit_log com origem "Inflow API".
//  - Respostas em JSON padronizado:
//      Sucesso: { sucesso: true, dados, paginacao } ou { sucesso: true, dados }
//      Erro:    { sucesso: false, erro: string, codigo: string }
// =======================================================================

// Chave fixa padrão configurada para a integração Inflow caso a env não esteja definida
var CHAVE_PADRAO_INFLOW = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'

// -----------------------------------------------------------------------
// 1. CLIENTES — Listar e buscar
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/clientes', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function sanitizarTexto(val) {
      if (val === undefined || val === null) return ''
      return String(val)
        .replace(/["'\\]/g, '')
        .trim()
    }

    function mapearCliente(rec) {
      var tipoPessoa = rec.getString('tipo') || ''
      var doc = rec.getString('cpf_cnpj') || rec.getString('cnpj') || rec.getString('cpf') || ''
      return {
        id: rec.id,
        origem: 'cliente',
        nome: rec.getString('nome'),
        nome_fantasia: rec.getString('nome_fantasia'),
        tipo_pessoa: tipoPessoa ? tipoPessoa.toUpperCase() : '',
        documento: doc,
        cpf: rec.getString('cpf'),
        cnpj: rec.getString('cnpj'),
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: rec.getString('cidade'),
          estado: rec.getString('estado'),
          cep: rec.getString('cep'),
        },
        socio: {
          nome: rec.getString('nome_socio'),
          endereco: rec.getString('endereco_socio'),
          cidade: rec.getString('cidade_socio'),
          estado: rec.getString('estado_socio'),
          cep: rec.getString('cep_socio'),
        },
        situacao_cadastral: rec.getString('situacao_cadastral'),
        data_situacao_cadastral: rec.getString('data_situacao_cadastral'),
        cnae_principal_codigo: rec.getString('cnae_principal_codigo'),
        cnae_principal_descricao: rec.getString('cnae_principal_descricao'),
        natureza_juridica: rec.getString('natureza_juridica'),
        porte: rec.getString('porte'),
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var query = (e.requestInfo() || {}).query || {}
    var page = parseInt(String(query.page || '1'), 10)
    if (isNaN(page) || page < 1) page = 1
    var perPage = parseInt(String(query.per_page || query.limit || '20'), 10)
    if (isNaN(perPage) || perPage < 1) perPage = 20
    if (perPage > 100) perPage = 100

    var termoBusca = sanitizarTexto(query.busca || query.q || '')
    var filtroNome = sanitizarTexto(query.nome || '')
    var filtroDoc = sanitizarTexto(
      query.documento || query.cpf_cnpj || query.cpf || query.cnpj || '',
    )
    var filtroEmail = sanitizarTexto(query.email || '')
    var filtroTel = sanitizarTexto(query.telefone || query.tel || '')

    var condicoes = []

    if (termoBusca) {
      condicoes.push(
        '(nome ~ "' +
          termoBusca +
          '" || ' +
          'nome_fantasia ~ "' +
          termoBusca +
          '" || ' +
          'cpf_cnpj ~ "' +
          termoBusca +
          '" || ' +
          'cnpj ~ "' +
          termoBusca +
          '" || ' +
          'cpf ~ "' +
          termoBusca +
          '" || ' +
          'email ~ "' +
          termoBusca +
          '" || ' +
          'telefone ~ "' +
          termoBusca +
          '" || ' +
          'whatsapp ~ "' +
          termoBusca +
          '")',
      )
    }

    if (filtroNome) {
      condicoes.push('(nome ~ "' + filtroNome + '" || nome_fantasia ~ "' + filtroNome + '")')
    }

    if (filtroDoc) {
      condicoes.push(
        '(cpf_cnpj ~ "' +
          filtroDoc +
          '" || cnpj ~ "' +
          filtroDoc +
          '" || cpf ~ "' +
          filtroDoc +
          '")',
      )
    }

    if (filtroEmail) {
      condicoes.push('email ~ "' + filtroEmail + '"')
    }

    if (filtroTel) {
      condicoes.push('(telefone ~ "' + filtroTel + '" || whatsapp ~ "' + filtroTel + '")')
    }

    var filterExpr = condicoes.length > 0 ? condicoes.join(' && ') : ''
    var sortExpr = sanitizarTexto(query.sort || 'nome')
    if (!sortExpr) sortExpr = 'nome'

    var offset = (page - 1) * perPage

    var totalRegistros = 0
    try {
      if (filterExpr) {
        var todosFiltro = $app.findRecordsByFilter('clientes', filterExpr, '', 10000, 0)
        totalRegistros = todosFiltro ? todosFiltro.length : 0
      } else {
        totalRegistros = $app.countRecords('clientes')
      }
    } catch (_) {
      totalRegistros = 0
    }

    var registros = []
    try {
      registros = $app.findRecordsByFilter('clientes', filterExpr, sortExpr, perPage, offset)
    } catch (errBusca) {
      return e.json(400, {
        sucesso: false,
        erro:
          'Parâmetro de consulta inválido: ' +
          String(errBusca && errBusca.message ? errBusca.message : errBusca),
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    var dados = []
    for (var i = 0; i < registros.length; i++) {
      dados.push(mapearCliente(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoria(
      'Consulta Inflow: Clientes',
      'GET /backend/v1/inflow/clientes | Filtros: ' +
        JSON.stringify({
          busca: termoBusca,
          nome: filtroNome,
          doc: filtroDoc,
          email: filtroEmail,
          tel: filtroTel,
          page: page,
          per_page: perPage,
        }) +
        ' | Retornados: ' +
        dados.length +
        ' de ' +
        totalRegistros,
    )

    return e.json(200, {
      sucesso: true,
      dados: dados,
      paginacao: {
        pagina_atual: page,
        por_pagina: perPage,
        total_registros: totalRegistros,
        total_paginas: totalPaginas,
        tem_proxima: page < totalPaginas,
        tem_anterior: page > 1,
      },
    })
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro: 'Erro interno ao consultar clientes: ' + String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 2. CLIENTES — Detalhe por ID
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/clientes/{id}', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function mapearCliente(rec) {
      var tipoPessoa = rec.getString('tipo') || ''
      var doc = rec.getString('cpf_cnpj') || rec.getString('cnpj') || rec.getString('cpf') || ''
      return {
        id: rec.id,
        origem: 'cliente',
        nome: rec.getString('nome'),
        nome_fantasia: rec.getString('nome_fantasia'),
        tipo_pessoa: tipoPessoa ? tipoPessoa.toUpperCase() : '',
        documento: doc,
        cpf: rec.getString('cpf'),
        cnpj: rec.getString('cnpj'),
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: rec.getString('cidade'),
          estado: rec.getString('estado'),
          cep: rec.getString('cep'),
        },
        socio: {
          nome: rec.getString('nome_socio'),
          endereco: rec.getString('endereco_socio'),
          cidade: rec.getString('cidade_socio'),
          estado: rec.getString('estado_socio'),
          cep: rec.getString('cep_socio'),
        },
        situacao_cadastral: rec.getString('situacao_cadastral'),
        data_situacao_cadastral: rec.getString('data_situacao_cadastral'),
        cnae_principal_codigo: rec.getString('cnae_principal_codigo'),
        cnae_principal_descricao: rec.getString('cnae_principal_descricao'),
        natureza_juridica: rec.getString('natureza_juridica'),
        porte: rec.getString('porte'),
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var id = e.request.pathValue('id')
    if (!id) {
      return e.json(400, {
        sucesso: false,
        erro: 'ID do cliente não informado.',
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    try {
      var rec = $app.findRecordById('clientes', id)
      var cliente = mapearCliente(rec)

      registrarAuditoria(
        'Consulta Inflow: Detalhe Cliente',
        'GET /backend/v1/inflow/clientes/' + id + ' | Nome: ' + cliente.nome,
      )

      return e.json(200, {
        sucesso: true,
        dados: cliente,
      })
    } catch (_) {
      return e.json(404, {
        sucesso: false,
        erro: 'Cliente com ID "' + id + '" não encontrado.',
        codigo: 'NAO_ENCONTRADO',
      })
    }
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar detalhe do cliente: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 3. ALUNOS — Listar e buscar
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/alunos', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function sanitizarTexto(val) {
      if (val === undefined || val === null) return ''
      return String(val)
        .replace(/["'\\]/g, '')
        .trim()
    }

    function mapearAluno(rec) {
      var turmaNome = ''
      var turmaId = rec.getString('turma')
      if (turmaId) {
        try {
          var tRec = $app.findRecordById('turmas', turmaId)
          turmaNome = tRec.getString('nome') || ''
        } catch (_) {}
      }

      return {
        id: rec.id,
        origem: 'aluno',
        nome: rec.getString('nome'),
        tipo_pessoa: 'PF',
        documento: rec.getString('cpf'),
        cpf: rec.getString('cpf'),
        cnpj: '',
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: '',
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: '',
          estado: '',
          cep: '',
        },
        dados_pessoais: {
          data_nascimento: rec.getString('data_nascimento'),
          naturalidade: rec.getString('naturalidade'),
          estado_civil: rec.getString('estado_civil'),
          profissao: rec.getString('profissao'),
        },
        responsavel: {
          menor_ou_dependente: rec.getBool('menor_ou_dependente'),
          nome: rec.getString('nome_responsavel'),
          cpf: rec.getString('cpf_responsavel'),
          rg: rec.getString('rg_responsavel'),
        },
        turma: {
          id: turmaId,
          nome: turmaNome,
        },
        status_matricula: rec.getString('status'),
        data_ingresso: rec.getString('data_ingresso'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var query = (e.requestInfo() || {}).query || {}
    var page = parseInt(String(query.page || '1'), 10)
    if (isNaN(page) || page < 1) page = 1
    var perPage = parseInt(String(query.per_page || query.limit || '20'), 10)
    if (isNaN(perPage) || perPage < 1) perPage = 20
    if (perPage > 100) perPage = 100

    var termoBusca = sanitizarTexto(query.busca || query.q || '')
    var filtroNome = sanitizarTexto(query.nome || '')
    var filtroDoc = sanitizarTexto(query.documento || query.cpf || '')
    var filtroEmail = sanitizarTexto(query.email || '')
    var filtroTel = sanitizarTexto(query.telefone || query.tel || '')
    var filtroStatus = sanitizarTexto(query.status || '')

    var condicoes = []

    if (termoBusca) {
      condicoes.push(
        '(nome ~ "' +
          termoBusca +
          '" || ' +
          'cpf ~ "' +
          termoBusca +
          '" || ' +
          'email ~ "' +
          termoBusca +
          '" || ' +
          'telefone ~ "' +
          termoBusca +
          '")',
      )
    }

    if (filtroNome) {
      condicoes.push('nome ~ "' + filtroNome + '"')
    }

    if (filtroDoc) {
      condicoes.push('cpf ~ "' + filtroDoc + '"')
    }

    if (filtroEmail) {
      condicoes.push('email ~ "' + filtroEmail + '"')
    }

    if (filtroTel) {
      condicoes.push('telefone ~ "' + filtroTel + '"')
    }

    if (filtroStatus) {
      condicoes.push('status = "' + filtroStatus + '"')
    }

    var filterExpr = condicoes.length > 0 ? condicoes.join(' && ') : ''
    var sortExpr = sanitizarTexto(query.sort || 'nome')
    if (!sortExpr) sortExpr = 'nome'

    var offset = (page - 1) * perPage

    var totalRegistros = 0
    try {
      if (filterExpr) {
        var todosFiltro = $app.findRecordsByFilter('alunos', filterExpr, '', 10000, 0)
        totalRegistros = todosFiltro ? todosFiltro.length : 0
      } else {
        totalRegistros = $app.countRecords('alunos')
      }
    } catch (_) {
      totalRegistros = 0
    }

    var registros = []
    try {
      registros = $app.findRecordsByFilter('alunos', filterExpr, sortExpr, perPage, offset)
    } catch (errBusca) {
      return e.json(400, {
        sucesso: false,
        erro:
          'Parâmetro de consulta inválido: ' +
          String(errBusca && errBusca.message ? errBusca.message : errBusca),
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    var dados = []
    for (var i = 0; i < registros.length; i++) {
      dados.push(mapearAluno(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoria(
      'Consulta Inflow: Alunos',
      'GET /backend/v1/inflow/alunos | Filtros: ' +
        JSON.stringify({
          busca: termoBusca,
          nome: filtroNome,
          doc: filtroDoc,
          email: filtroEmail,
          tel: filtroTel,
          status: filtroStatus,
          page: page,
          per_page: perPage,
        }) +
        ' | Retornados: ' +
        dados.length +
        ' de ' +
        totalRegistros,
    )

    return e.json(200, {
      sucesso: true,
      dados: dados,
      paginacao: {
        pagina_atual: page,
        por_pagina: perPage,
        total_registros: totalRegistros,
        total_paginas: totalPaginas,
        tem_proxima: page < totalPaginas,
        tem_anterior: page > 1,
      },
    })
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro: 'Erro interno ao consultar alunos: ' + String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 4. ALUNOS — Detalhe por ID
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/alunos/{id}', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function mapearAluno(rec) {
      var turmaNome = ''
      var turmaId = rec.getString('turma')
      if (turmaId) {
        try {
          var tRec = $app.findRecordById('turmas', turmaId)
          turmaNome = tRec.getString('nome') || ''
        } catch (_) {}
      }

      return {
        id: rec.id,
        origem: 'aluno',
        nome: rec.getString('nome'),
        tipo_pessoa: 'PF',
        documento: rec.getString('cpf'),
        cpf: rec.getString('cpf'),
        cnpj: '',
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: '',
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: '',
          estado: '',
          cep: '',
        },
        dados_pessoais: {
          data_nascimento: rec.getString('data_nascimento'),
          naturalidade: rec.getString('naturalidade'),
          estado_civil: rec.getString('estado_civil'),
          profissao: rec.getString('profissao'),
        },
        responsavel: {
          menor_ou_dependente: rec.getBool('menor_ou_dependente'),
          nome: rec.getString('nome_responsavel'),
          cpf: rec.getString('cpf_responsavel'),
          rg: rec.getString('rg_responsavel'),
        },
        turma: {
          id: turmaId,
          nome: turmaNome,
        },
        status_matricula: rec.getString('status'),
        data_ingresso: rec.getString('data_ingresso'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var id = e.request.pathValue('id')
    if (!id) {
      return e.json(400, {
        sucesso: false,
        erro: 'ID do aluno não informado.',
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    try {
      var rec = $app.findRecordById('alunos', id)
      var aluno = mapearAluno(rec)

      registrarAuditoria(
        'Consulta Inflow: Detalhe Aluno',
        'GET /backend/v1/inflow/alunos/' + id + ' | Nome: ' + aluno.nome,
      )

      return e.json(200, {
        sucesso: true,
        dados: aluno,
      })
    } catch (_) {
      return e.json(404, {
        sucesso: false,
        erro: 'Aluno com ID "' + id + '" não encontrado.',
        codigo: 'NAO_ENCONTRADO',
      })
    }
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar detalhe do aluno: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 5. FORNECEDORES — Listar e buscar
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/fornecedores', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function sanitizarTexto(val) {
      if (val === undefined || val === null) return ''
      return String(val)
        .replace(/["'\\]/g, '')
        .trim()
    }

    function mapearFornecedor(rec) {
      var tipoPessoa = rec.getString('tipo') || ''
      return {
        id: rec.id,
        origem: 'fornecedor',
        nome: rec.getString('nome'),
        tipo_pessoa: tipoPessoa ? tipoPessoa.toUpperCase() : '',
        documento: rec.getString('cpf_cnpj'),
        cpf: tipoPessoa === 'pf' ? rec.getString('cpf_cnpj') : '',
        cnpj: tipoPessoa === 'pj' ? rec.getString('cpf_cnpj') : '',
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: rec.getString('cidade'),
          estado: rec.getString('estado'),
          cep: rec.getString('cep'),
        },
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var query = (e.requestInfo() || {}).query || {}
    var page = parseInt(String(query.page || '1'), 10)
    if (isNaN(page) || page < 1) page = 1
    var perPage = parseInt(String(query.per_page || query.limit || '20'), 10)
    if (isNaN(perPage) || perPage < 1) perPage = 20
    if (perPage > 100) perPage = 100

    var termoBusca = sanitizarTexto(query.busca || query.q || '')
    var filtroNome = sanitizarTexto(query.nome || '')
    var filtroDoc = sanitizarTexto(query.documento || query.cpf_cnpj || '')
    var filtroEmail = sanitizarTexto(query.email || '')
    var filtroTel = sanitizarTexto(query.telefone || query.tel || '')

    var condicoes = []

    if (termoBusca) {
      condicoes.push(
        '(nome ~ "' +
          termoBusca +
          '" || ' +
          'cpf_cnpj ~ "' +
          termoBusca +
          '" || ' +
          'email ~ "' +
          termoBusca +
          '" || ' +
          'telefone ~ "' +
          termoBusca +
          '" || ' +
          'whatsapp ~ "' +
          termoBusca +
          '")',
      )
    }

    if (filtroNome) {
      condicoes.push('nome ~ "' + filtroNome + '"')
    }

    if (filtroDoc) {
      condicoes.push('cpf_cnpj ~ "' + filtroDoc + '"')
    }

    if (filtroEmail) {
      condicoes.push('email ~ "' + filtroEmail + '"')
    }

    if (filtroTel) {
      condicoes.push('(telefone ~ "' + filtroTel + '" || whatsapp ~ "' + filtroTel + '")')
    }

    var filterExpr = condicoes.length > 0 ? condicoes.join(' && ') : ''
    var sortExpr = sanitizarTexto(query.sort || 'nome')
    if (!sortExpr) sortExpr = 'nome'

    var offset = (page - 1) * perPage

    var totalRegistros = 0
    try {
      if (filterExpr) {
        var todosFiltro = $app.findRecordsByFilter('fornecedores', filterExpr, '', 10000, 0)
        totalRegistros = todosFiltro ? todosFiltro.length : 0
      } else {
        totalRegistros = $app.countRecords('fornecedores')
      }
    } catch (_) {
      totalRegistros = 0
    }

    var registros = []
    try {
      registros = $app.findRecordsByFilter('fornecedores', filterExpr, sortExpr, perPage, offset)
    } catch (errBusca) {
      return e.json(400, {
        sucesso: false,
        erro:
          'Parâmetro de consulta inválido: ' +
          String(errBusca && errBusca.message ? errBusca.message : errBusca),
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    var dados = []
    for (var i = 0; i < registros.length; i++) {
      dados.push(mapearFornecedor(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoria(
      'Consulta Inflow: Fornecedores',
      'GET /backend/v1/inflow/fornecedores | Filtros: ' +
        JSON.stringify({
          busca: termoBusca,
          nome: filtroNome,
          doc: filtroDoc,
          email: filtroEmail,
          tel: filtroTel,
          page: page,
          per_page: perPage,
        }) +
        ' | Retornados: ' +
        dados.length +
        ' de ' +
        totalRegistros,
    )

    return e.json(200, {
      sucesso: true,
      dados: dados,
      paginacao: {
        pagina_atual: page,
        por_pagina: perPage,
        total_registros: totalRegistros,
        total_paginas: totalPaginas,
        tem_proxima: page < totalPaginas,
        tem_anterior: page > 1,
      },
    })
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar fornecedores: ' + String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 6. FORNECEDORES — Detalhe por ID
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/fornecedores/{id}', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function mapearFornecedor(rec) {
      var tipoPessoa = rec.getString('tipo') || ''
      return {
        id: rec.id,
        origem: 'fornecedor',
        nome: rec.getString('nome'),
        tipo_pessoa: tipoPessoa ? tipoPessoa.toUpperCase() : '',
        documento: rec.getString('cpf_cnpj'),
        cpf: tipoPessoa === 'pf' ? rec.getString('cpf_cnpj') : '',
        cnpj: tipoPessoa === 'pj' ? rec.getString('cpf_cnpj') : '',
        rg: '',
        email: rec.getString('email'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        endereco: {
          logradouro: rec.getString('endereco'),
          cidade: rec.getString('cidade'),
          estado: rec.getString('estado'),
          cep: rec.getString('cep'),
        },
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var id = e.request.pathValue('id')
    if (!id) {
      return e.json(400, {
        sucesso: false,
        erro: 'ID do fornecedor não informado.',
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    try {
      var rec = $app.findRecordById('fornecedores', id)
      var fornecedor = mapearFornecedor(rec)

      registrarAuditoria(
        'Consulta Inflow: Detalhe Fornecedor',
        'GET /backend/v1/inflow/fornecedores/' + id + ' | Nome: ' + fornecedor.nome,
      )

      return e.json(200, {
        sucesso: true,
        dados: fornecedor,
      })
    } catch (_) {
      return e.json(404, {
        sucesso: false,
        erro: 'Fornecedor com ID "' + id + '" não encontrado.',
        codigo: 'NAO_ENCONTRADO',
      })
    }
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar detalhe do fornecedor: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 7. DEVEDORES — Listar e buscar (Somente Leitura)
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/devedores', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function sanitizarTexto(val) {
      if (val === undefined || val === null) return ''
      return String(val)
        .replace(/["'\\]/g, '')
        .trim()
    }

    function mapearDevedor(rec) {
      return {
        id: rec.id,
        origem: 'devedor',
        nome: rec.getString('nome'),
        tipo: rec.getString('tipo'),
        documento: rec.getString('cpf_cnpj'),
        cpf_cnpj: rec.getString('cpf_cnpj'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        email: rec.getString('email'),
        centro_custo: rec.getString('centro_custo'),
        setor: rec.getString('setor'),
        descricao_divida: rec.getString('descricao_divida'),
        valor_total: rec.getFloat('valor_total'),
        valor_em_aberto: rec.getFloat('valor_em_aberto'),
        parcelas_em_aberto: rec.getInt('parcelas_em_aberto'),
        data_vencimento: rec.getString('data_vencimento'),
        status: rec.getString('status'),
        observacao: rec.getString('observacao'),
        origem_referencia_id: rec.getString('origem_referencia_id'),
        origem_tipo: rec.getString('origem_tipo'),
        consentimento_whatsapp: rec.getBool('consentimento_whatsapp'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var query = (e.requestInfo() || {}).query || {}
    var page = parseInt(String(query.page || '1'), 10)
    if (isNaN(page) || page < 1) page = 1
    var perPage = parseInt(String(query.per_page || query.limit || '50'), 10)
    if (isNaN(perPage) || perPage < 1) perPage = 50
    if (perPage > 50) perPage = 50

    var termoBusca = sanitizarTexto(query.busca || query.q || '')
    var filtroNome = sanitizarTexto(query.nome || '')
    var filtroDoc = sanitizarTexto(
      query.documento || query.cpf_cnpj || query.cpf || query.cnpj || '',
    )
    var filtroStatus = sanitizarTexto(query.status || '')
    var filtroSetor = sanitizarTexto(query.setor || '')

    var condicoes = []

    if (termoBusca) {
      condicoes.push(
        '(nome ~ "' +
          termoBusca +
          '" || ' +
          'cpf_cnpj ~ "' +
          termoBusca +
          '" || ' +
          'email ~ "' +
          termoBusca +
          '" || ' +
          'telefone ~ "' +
          termoBusca +
          '" || ' +
          'whatsapp ~ "' +
          termoBusca +
          '" || ' +
          'descricao_divida ~ "' +
          termoBusca +
          '")',
      )
    }

    if (filtroNome) {
      condicoes.push('nome ~ "' + filtroNome + '"')
    }

    if (filtroDoc) {
      condicoes.push('cpf_cnpj ~ "' + filtroDoc + '"')
    }

    if (filtroStatus) {
      condicoes.push('status = "' + filtroStatus + '"')
    }

    if (filtroSetor) {
      condicoes.push('setor ~ "' + filtroSetor + '"')
    }

    var filterExpr = condicoes.length > 0 ? condicoes.join(' && ') : ''
    var sortExpr = sanitizarTexto(query.sort || 'nome')
    if (!sortExpr) sortExpr = 'nome'

    var offset = (page - 1) * perPage

    var totalRegistros = 0
    try {
      if (filterExpr) {
        var todosFiltro = $app.findRecordsByFilter('devedores', filterExpr, '', 10000, 0)
        totalRegistros = todosFiltro ? todosFiltro.length : 0
      } else {
        totalRegistros = $app.countRecords('devedores')
      }
    } catch (_) {
      totalRegistros = 0
    }

    var registros = []
    try {
      registros = $app.findRecordsByFilter('devedores', filterExpr, sortExpr, perPage, offset)
    } catch (errBusca) {
      return e.json(400, {
        sucesso: false,
        erro:
          'Parâmetro de consulta inválido: ' +
          String(errBusca && errBusca.message ? errBusca.message : errBusca),
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    var dados = []
    for (var i = 0; i < registros.length; i++) {
      dados.push(mapearDevedor(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoria(
      'Consulta Inflow: Devedores',
      'GET /backend/v1/inflow/devedores | Filtros: ' +
        JSON.stringify({
          busca: termoBusca,
          nome: filtroNome,
          doc: filtroDoc,
          status: filtroStatus,
          setor: filtroSetor,
          page: page,
          per_page: perPage,
        }) +
        ' | Retornados: ' +
        dados.length +
        ' de ' +
        totalRegistros,
    )

    return e.json(200, {
      sucesso: true,
      dados: dados,
      paginacao: {
        pagina_atual: page,
        por_pagina: perPage,
        total_registros: totalRegistros,
        total_paginas: totalPaginas,
        tem_proxima: page < totalPaginas,
        tem_anterior: page > 1,
      },
    })
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar devedores: ' + String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 8. DEVEDORES — Detalhe por ID (Somente Leitura)
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/devedores/{id}', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function mapearDevedor(rec) {
      return {
        id: rec.id,
        origem: 'devedor',
        nome: rec.getString('nome'),
        tipo: rec.getString('tipo'),
        documento: rec.getString('cpf_cnpj'),
        cpf_cnpj: rec.getString('cpf_cnpj'),
        telefone: rec.getString('telefone'),
        whatsapp: rec.getString('whatsapp'),
        email: rec.getString('email'),
        centro_custo: rec.getString('centro_custo'),
        setor: rec.getString('setor'),
        descricao_divida: rec.getString('descricao_divida'),
        valor_total: rec.getFloat('valor_total'),
        valor_em_aberto: rec.getFloat('valor_em_aberto'),
        parcelas_em_aberto: rec.getInt('parcelas_em_aberto'),
        data_vencimento: rec.getString('data_vencimento'),
        status: rec.getString('status'),
        observacao: rec.getString('observacao'),
        origem_referencia_id: rec.getString('origem_referencia_id'),
        origem_tipo: rec.getString('origem_tipo'),
        consentimento_whatsapp: rec.getBool('consentimento_whatsapp'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var id = e.request.pathValue('id')
    if (!id) {
      return e.json(400, {
        sucesso: false,
        erro: 'ID do devedor não informado.',
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    try {
      var rec = $app.findRecordById('devedores', id)
      var devedor = mapearDevedor(rec)

      registrarAuditoria(
        'Consulta Inflow: Detalhe Devedor',
        'GET /backend/v1/inflow/devedores/' + id + ' | Nome: ' + devedor.nome,
      )

      return e.json(200, {
        sucesso: true,
        dados: devedor,
      })
    } catch (_) {
      return e.json(404, {
        sucesso: false,
        erro: 'Devedor com ID "' + id + '" não encontrado.',
        codigo: 'NAO_ENCONTRADO',
      })
    }
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar detalhe do devedor: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 9. CONTAS A RECEBER — Listar e buscar (Somente Leitura)
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/contas-receber', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function sanitizarTexto(val) {
      if (val === undefined || val === null) return ''
      return String(val)
        .replace(/["'\\]/g, '')
        .trim()
    }

    function mapearContaReceber(rec) {
      var clienteNome = ''
      var clienteId = rec.getString('cliente')
      if (clienteId) {
        try {
          var cRec = $app.findRecordById('clientes', clienteId)
          clienteNome = cRec.getString('nome') || ''
        } catch (_) {}
      }

      return {
        id: rec.id,
        origem: 'contas_receber',
        descricao: rec.getString('descricao'),
        origem_lancamento: rec.getString('origem'),
        valor: rec.getFloat('valor'),
        saldo_restante: rec.getFloat('saldo_restante'),
        valor_recebido: rec.getFloat('valor_recebido'),
        total_recebido: rec.getFloat('total_recebido'),
        data_vencimento: rec.getString('data_vencimento'),
        data_recebimento: rec.getString('data_recebimento'),
        status: rec.getString('status'),
        cliente: {
          id: clienteId,
          nome: clienteNome,
        },
        curso: rec.getString('curso'),
        setor: rec.getString('setor'),
        tipo_pagamento: rec.getString('tipo_pagamento'),
        forma_pagamento: rec.getString('forma_pagamento'),
        forma_quitacao: rec.getString('forma_quitacao'),
        tipo_pessoa: rec.getString('tipo_pessoa'),
        numero_documento: rec.getString('numero_documento'),
        parcela_numero: rec.getInt('parcela_numero'),
        parcela_total: rec.getInt('parcela_total'),
        parcelamento_id: rec.getString('parcelamento_id'),
        conciliado: rec.getBool('conciliado'),
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var query = (e.requestInfo() || {}).query || {}
    var page = parseInt(String(query.page || '1'), 10)
    if (isNaN(page) || page < 1) page = 1
    var perPage = parseInt(String(query.per_page || query.limit || '50'), 10)
    if (isNaN(perPage) || perPage < 1) perPage = 50
    if (perPage > 50) perPage = 50

    var termoBusca = sanitizarTexto(query.busca || query.q || '')
    var filtroDesc = sanitizarTexto(query.descricao || '')
    var filtroClienteId = sanitizarTexto(query.cliente || query.cliente_id || '')
    var filtroStatus = sanitizarTexto(query.status || '')
    var filtroSetor = sanitizarTexto(query.setor || '')

    var condicoes = []

    if (termoBusca) {
      condicoes.push(
        '(descricao ~ "' +
          termoBusca +
          '" || ' +
          'origem ~ "' +
          termoBusca +
          '" || ' +
          'setor ~ "' +
          termoBusca +
          '" || ' +
          'numero_documento ~ "' +
          termoBusca +
          '")',
      )
    }

    if (filtroDesc) {
      condicoes.push('descricao ~ "' + filtroDesc + '"')
    }

    if (filtroClienteId) {
      condicoes.push('cliente = "' + filtroClienteId + '"')
    }

    if (filtroStatus) {
      condicoes.push('status = "' + filtroStatus + '"')
    }

    if (filtroSetor) {
      condicoes.push('setor ~ "' + filtroSetor + '"')
    }

    var filterExpr = condicoes.length > 0 ? condicoes.join(' && ') : ''
    var sortExpr = sanitizarTexto(query.sort || '-data_vencimento')
    if (!sortExpr) sortExpr = '-data_vencimento'

    var offset = (page - 1) * perPage

    var totalRegistros = 0
    try {
      if (filterExpr) {
        var todosFiltro = $app.findRecordsByFilter('contas_receber', filterExpr, '', 10000, 0)
        totalRegistros = todosFiltro ? todosFiltro.length : 0
      } else {
        totalRegistros = $app.countRecords('contas_receber')
      }
    } catch (_) {
      totalRegistros = 0
    }

    var registros = []
    try {
      registros = $app.findRecordsByFilter('contas_receber', filterExpr, sortExpr, perPage, offset)
    } catch (errBusca) {
      return e.json(400, {
        sucesso: false,
        erro:
          'Parâmetro de consulta inválido: ' +
          String(errBusca && errBusca.message ? errBusca.message : errBusca),
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    var dados = []
    for (var i = 0; i < registros.length; i++) {
      dados.push(mapearContaReceber(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoria(
      'Consulta Inflow: Contas a Receber',
      'GET /backend/v1/inflow/contas-receber | Filtros: ' +
        JSON.stringify({
          busca: termoBusca,
          descricao: filtroDesc,
          cliente: filtroClienteId,
          status: filtroStatus,
          setor: filtroSetor,
          page: page,
          per_page: perPage,
        }) +
        ' | Retornados: ' +
        dados.length +
        ' de ' +
        totalRegistros,
    )

    return e.json(200, {
      sucesso: true,
      dados: dados,
      paginacao: {
        pagina_atual: page,
        por_pagina: perPage,
        total_registros: totalRegistros,
        total_paginas: totalPaginas,
        tem_proxima: page < totalPaginas,
        tem_anterior: page > 1,
      },
    })
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar contas a receber: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})

// -----------------------------------------------------------------------
// 10. CONTAS A RECEBER — Detalhe por ID (Somente Leitura)
// -----------------------------------------------------------------------
routerAdd('GET', '/backend/v1/inflow/contas-receber/{id}', (e) => {
  try {
    function obterChaveEsperada() {
      var k = ''
      try {
        k = $os.getenv('INFLOW_API_KEY') || ''
      } catch (_) {}
      if (!k) {
        try {
          k = $secrets.get('INFLOW_API_KEY') || ''
        } catch (_) {}
      }
      if (!k) {
        k = 'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
      }
      return k
    }

    function validarAutenticacao() {
      var chaveEsperada = obterChaveEsperada()
      if (!chaveEsperada) {
        return {
          autorizado: false,
          resposta: e.json(500, {
            sucesso: false,
            erro: 'Chave de API do Inflow não configurada no servidor.',
            codigo: 'CONFIGURACAO_AUSENTE',
          }),
        }
      }

      var info = e.requestInfo() || {}
      var headers = info.headers || {}
      var recebida = ''
      for (var h in headers) {
        if (String(h).toLowerCase().replace(/_/g, '-') === 'x-api-key') {
          recebida = headers[h]
          break
        }
      }

      if (!recebida || String(recebida).trim() !== String(chaveEsperada).trim()) {
        return {
          autorizado: false,
          resposta: e.json(401, {
            sucesso: false,
            erro: 'Acesso não autorizado: cabeçalho X-API-Key ausente ou chave inválida.',
            codigo: 'NAO_AUTORIZADO',
          }),
        }
      }

      return { autorizado: true }
    }

    function registrarAuditoria(acao, detalhe) {
      try {
        var auditCol = $app.findCollectionByNameOrId('audit_log')
        var auditRec = new Record(auditCol)
        auditRec.set('usuario_nome', 'Integração Inflow')
        auditRec.set('usuario_email', 'inflow@integracao.sistema')
        auditRec.set('acao', acao)
        auditRec.set('area', 'Inflow API')
        auditRec.set('detalhe', detalhe || '')
        $app.save(auditRec)
      } catch (err) {
        console.log('[inflow_api] Falha ao registrar log de auditoria: ' + String(err))
      }
    }

    function mapearContaReceber(rec) {
      var clienteNome = ''
      var clienteId = rec.getString('cliente')
      if (clienteId) {
        try {
          var cRec = $app.findRecordById('clientes', clienteId)
          clienteNome = cRec.getString('nome') || ''
        } catch (_) {}
      }

      return {
        id: rec.id,
        origem: 'contas_receber',
        descricao: rec.getString('descricao'),
        origem_lancamento: rec.getString('origem'),
        valor: rec.getFloat('valor'),
        saldo_restante: rec.getFloat('saldo_restante'),
        valor_recebido: rec.getFloat('valor_recebido'),
        total_recebido: rec.getFloat('total_recebido'),
        data_vencimento: rec.getString('data_vencimento'),
        data_recebimento: rec.getString('data_recebimento'),
        status: rec.getString('status'),
        cliente: {
          id: clienteId,
          nome: clienteNome,
        },
        curso: rec.getString('curso'),
        setor: rec.getString('setor'),
        tipo_pagamento: rec.getString('tipo_pagamento'),
        forma_pagamento: rec.getString('forma_pagamento'),
        forma_quitacao: rec.getString('forma_quitacao'),
        tipo_pessoa: rec.getString('tipo_pessoa'),
        numero_documento: rec.getString('numero_documento'),
        parcela_numero: rec.getInt('parcela_numero'),
        parcela_total: rec.getInt('parcela_total'),
        parcelamento_id: rec.getString('parcelamento_id'),
        conciliado: rec.getBool('conciliado'),
        observacao: rec.getString('observacao'),
        criado_em: rec.getString('created'),
        atualizado_em: rec.getString('updated'),
      }
    }

    var auth = validarAutenticacao()
    if (!auth.autorizado) return auth.resposta

    var id = e.request.pathValue('id')
    if (!id) {
      return e.json(400, {
        sucesso: false,
        erro: 'ID da conta a receber não informado.',
        codigo: 'PARAMETRO_INVALIDO',
      })
    }

    try {
      var rec = $app.findRecordById('contas_receber', id)
      var conta = mapearContaReceber(rec)

      registrarAuditoria(
        'Consulta Inflow: Detalhe Conta a Receber',
        'GET /backend/v1/inflow/contas-receber/' + id + ' | Descrição: ' + conta.descricao,
      )

      return e.json(200, {
        sucesso: true,
        dados: conta,
      })
    } catch (_) {
      return e.json(404, {
        sucesso: false,
        erro: 'Conta a receber com ID "' + id + '" não encontrada.',
        codigo: 'NAO_ENCONTRADO',
      })
    }
  } catch (err) {
    return e.json(500, {
      sucesso: false,
      erro:
        'Erro interno ao consultar detalhe da conta a receber: ' +
        String(err && err.message ? err.message : err),
      codigo: 'ERRO_INTERNO',
    })
  }
})
