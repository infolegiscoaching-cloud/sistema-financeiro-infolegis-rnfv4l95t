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
//
// Regras e Diretrizes:
//  1. Autenticação obrigatória via cabeçalho X-API-Key com segredo INFLOW_API_KEY.
//  2. Exclusivamente SOMENTE LEITURA (nenhum método de escrita suportado).
//  3. Exposição estritamente de dados cadastrais (nome, tipo, documento, contatos, endereço, status).
//     Nenhum campo financeiro, de saldo, valor, dívida ou conta a pagar/receber é exposto.
//  4. Cada consulta é registrada na coleção audit_log com origem "inflow".
//  5. Respostas em JSON padronizado { sucesso, dados, paginacao } ou { sucesso: false, erro, codigo }.
// =======================================================================

// -----------------------------------------------------------------------
// Funções auxiliares
// -----------------------------------------------------------------------

function validarAutenticacaoInflow(e) {
  var chaveEsperada = $os.getenv('INFLOW_API_KEY') || ''
  if (!chaveEsperada) {
    try {
      chaveEsperada = $secrets.get('INFLOW_API_KEY') || ''
    } catch (_) {}
  }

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
  // Header pode vir em qualquer combinação de maiúsculas/minúsculas
  var recebida =
    headers['x-api-key'] ||
    headers['X-API-KEY'] ||
    headers['X-Api-Key'] ||
    headers['x_api_key'] ||
    ''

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

function registrarAuditoriaInflow(acao, detalhe) {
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

// -----------------------------------------------------------------------
// Mapeadores de campos estritamente cadastrais
// -----------------------------------------------------------------------

function mapearClienteCadastral(rec) {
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

function mapearAlunoCadastral(rec) {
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

function mapearFornecedorCadastral(rec) {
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

// -----------------------------------------------------------------------
// 1. CLIENTES
// -----------------------------------------------------------------------

// GET /backend/v1/inflow/clientes — Listar e buscar clientes
routerAdd('GET', '/backend/v1/inflow/clientes', (e) => {
  var auth = validarAutenticacaoInflow(e)
  if (!auth.autorizado) return auth.resposta

  try {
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

    // Buscar total de registros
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
      dados.push(mapearClienteCadastral(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoriaInflow(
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

// GET /backend/v1/inflow/clientes/{id} — Detalhe cadastral de um cliente
routerAdd('GET', '/backend/v1/inflow/clientes/{id}', (e) => {
  var auth = validarAutenticacaoInflow(e)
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
    var cliente = mapearClienteCadastral(rec)

    registrarAuditoriaInflow(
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
})

// -----------------------------------------------------------------------
// 2. ALUNOS
// -----------------------------------------------------------------------

// GET /backend/v1/inflow/alunos — Listar e buscar alunos
routerAdd('GET', '/backend/v1/inflow/alunos', (e) => {
  var auth = validarAutenticacaoInflow(e)
  if (!auth.autorizado) return auth.resposta

  try {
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
      dados.push(mapearAlunoCadastral(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoriaInflow(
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

// GET /backend/v1/inflow/alunos/{id} — Detalhe cadastral de um aluno
routerAdd('GET', '/backend/v1/inflow/alunos/{id}', (e) => {
  var auth = validarAutenticacaoInflow(e)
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
    var aluno = mapearAlunoCadastral(rec)

    registrarAuditoriaInflow(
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
})

// -----------------------------------------------------------------------
// 3. FORNECEDORES
// -----------------------------------------------------------------------

// GET /backend/v1/inflow/fornecedores — Listar e buscar fornecedores
routerAdd('GET', '/backend/v1/inflow/fornecedores', (e) => {
  var auth = validarAutenticacaoInflow(e)
  if (!auth.autorizado) return auth.resposta

  try {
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
      dados.push(mapearFornecedorCadastral(registros[i]))
    }

    var totalPaginas = Math.ceil(totalRegistros / perPage) || 1

    registrarAuditoriaInflow(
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

// GET /backend/v1/inflow/fornecedores/{id} — Detalhe cadastral de um fornecedor
routerAdd('GET', '/backend/v1/inflow/fornecedores/{id}', (e) => {
  var auth = validarAutenticacaoInflow(e)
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
    var fornecedor = mapearFornecedorCadastral(rec)

    registrarAuditoriaInflow(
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
})
