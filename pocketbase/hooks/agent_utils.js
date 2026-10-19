// routerAdd dummy para registrar como hook ativo
routerAdd('GET', '/backend/v1/agent/utils-loaded', (e) => {
  return e.json(200, { ok: true })
})

function normalizarTexto(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function sanitizarFiltro(val) {
  return String(val || '')
    .replace(/["'\\]/g, '')
    .trim()
}

function extrairTermosBusca(pergunta) {
  if (!pergunta) return []
  var texto = String(pergunta)
    .replace(/[?,.:;!(){}[\]"'`]/g, ' ')
    .trim()

  var stopwords = [
    'qual',
    'quais',
    'quem',
    'onde',
    'como',
    'quando',
    'quanto',
    'quantos',
    'quantas',
    'dados',
    'cadastrais',
    'cadastro',
    'informacoes',
    'informacao',
    'sobre',
    'esse',
    'essa',
    'esses',
    'essas',
    'aquele',
    'aquela',
    'aqueles',
    'aquelas',
    'este',
    'esta',
    'estes',
    'estas',
    'dele',
    'dela',
    'deles',
    'delas',
    'para',
    'com',
    'sem',
    'sob',
    'por',
    'pelo',
    'pela',
    'pelos',
    'pelas',
    'num',
    'numa',
    'nuns',
    'numas',
    'uma',
    'umas',
    'uns',
    'que',
    'dos',
    'das',
    'seu',
    'sua',
    'seus',
    'suas',
    'tem',
    'temos',
    'tinha',
    'tinham',
    'esta',
    'estao',
    'estava',
    'estavam',
    'pode',
    'podem',
    'poderia',
    'poderiam',
    'voce',
    'secretaria',
    'sistema',
    'favor',
    'por favor',
    'mostre',
    'mostra',
    'listar',
    'lista',
    'buscar',
    'busca',
    'pesquisar',
    'pesquisa',
    'consultar',
    'consulta',
    'saber',
    'dizer',
    'diga',
    'ver',
    'veja',
    'me',
    'nos',
    'algo',
    'tudo',
    'todas',
    'todos',
    'registro',
    'registros',
    'tabela',
    'colecao',
    'bom',
    'dia',
    'boa',
    'tarde',
    'noite',
    'ola',
    'oi',
    'alo',
    'cliente',
    'clientes',
    'aluno',
    'alunos',
    'fornecedor',
    'fornecedores',
    'devedor',
    'devedores',
    'conta',
    'contas',
    'pagar',
    'receber',
    'turma',
    'turmas',
    'matricula',
    'matriculas',
    'acordo',
    'acordos',
    'recibo',
    'recibos',
    'tarefa',
    'tarefas',
    'parceiro',
    'parceiros',
  ]

  var palavras = texto.split(/\s+/)
  var termos = []

  var docMatch = texto.match(/\d{2,3}[\.\-\/]?\d{3}[\.\-\/]?\d{3}[-\/]?\d{1,4}[-]??\d{1,2}/g)
  if (docMatch) {
    for (var d = 0; d < docMatch.length; d++) {
      var docLimpo = sanitizarFiltro(docMatch[d])
      if (docLimpo.length >= 6) termos.push(docLimpo)
    }
  }

  for (var i = 0; i < palavras.length; i++) {
    var p = palavras[i]
    var pNorm = normalizarTexto(p)
    if (pNorm.length >= 3 && stopwords.indexOf(pNorm) === -1) {
      var san = sanitizarFiltro(p)
      if (san && termos.indexOf(san) === -1) {
        termos.push(san)
      }
    }
  }

  if (palavras.length >= 2) {
    for (var b = 0; b < palavras.length - 1; b++) {
      var p1 = normalizarTexto(palavras[b])
      var p2 = normalizarTexto(palavras[b + 1])
      if (
        stopwords.indexOf(p1) === -1 &&
        stopwords.indexOf(p2) === -1 &&
        p1.length >= 3 &&
        p2.length >= 3
      ) {
        var bigrama = sanitizarFiltro(palavras[b] + ' ' + palavras[b + 1])
        if (bigrama && termos.indexOf(bigrama) === -1) {
          termos.unshift(bigrama)
        }
      }
    }
  }

  return termos.slice(0, 4)
}

function buscarContextoBanco(pergunta, userRole) {
  var termos = extrairTermosBusca(pergunta)
  if (!termos || termos.length === 0) return ''

  var blocos = []
  var LIMITE = 6

  for (var t = 0; t < termos.length; t++) {
    var termo = sanitizarFiltro(termos[t])
    if (!termo || termo.length < 3) continue

    // 1. Clientes
    try {
      var clientes = $app.findRecordsByFilter(
        'clientes',
        'nome ~ "' +
          termo +
          '" || nome_fantasia ~ "' +
          termo +
          '" || cpf_cnpj ~ "' +
          termo +
          '" || cpf ~ "' +
          termo +
          '" || cnpj ~ "' +
          termo +
          '" || telefone ~ "' +
          termo +
          '" || email ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (clientes && clientes.length > 0) {
        var linhasC = []
        for (var ic = 0; ic < clientes.length; ic++) {
          var c = clientes[ic]
          linhasC.push(
            '- Cliente [ID ' +
              c.id +
              ']: Nome: ' +
              c.getString('nome') +
              (c.getString('nome_fantasia')
                ? ' (Fantasia: ' + c.getString('nome_fantasia') + ')'
                : '') +
              ' | Tipo: ' +
              c.getString('tipo') +
              ' | Doc/CNPJ: ' +
              (c.getString('cpf_cnpj') || c.getString('cnpj') || c.getString('cpf') || 'N/A') +
              (c.getString('telefone') ? ' | Tel: ' + c.getString('telefone') : '') +
              (c.getString('email') ? ' | Email: ' + c.getString('email') : '') +
              (c.getString('endereco')
                ? ' | End: ' +
                  c.getString('endereco') +
                  ', ' +
                  c.getString('cidade') +
                  '/' +
                  c.getString('estado')
                : '') +
              (c.getString('situacao_cadastral')
                ? ' | Situação: ' + c.getString('situacao_cadastral')
                : '') +
              (c.getString('natureza_juridica')
                ? ' | Natureza: ' + c.getString('natureza_juridica')
                : '') +
              (c.getString('cnae_principal_descricao')
                ? ' | Atividade: ' + c.getString('cnae_principal_descricao')
                : ''),
          )
        }
        blocos.push('### Clientes encontrados (termo "' + termo + '"):\n' + linhasC.join('\n'))
      }
    } catch (_) {}

    // 2. Alunos
    try {
      var alunos = $app.findRecordsByFilter(
        'alunos',
        'nome ~ "' +
          termo +
          '" || cpf ~ "' +
          termo +
          '" || telefone ~ "' +
          termo +
          '" || email ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (alunos && alunos.length > 0) {
        var linhasA = []
        for (var ia = 0; ia < alunos.length; ia++) {
          var a = alunos[ia]
          linhasA.push(
            '- Aluno [ID ' +
              a.id +
              ']: Nome: ' +
              a.getString('nome') +
              ' | CPF: ' +
              (a.getString('cpf') || 'N/A') +
              ' | Status: ' +
              a.getString('status') +
              (a.getString('telefone') ? ' | Tel: ' + a.getString('telefone') : '') +
              (a.getString('email') ? ' | Email: ' + a.getString('email') : '') +
              (a.getString('endereco') ? ' | End: ' + a.getString('endereco') : '') +
              ' | Valor: R$ ' +
              a.getFloat('valor') +
              ' | Parcelas: ' +
              a.getInt('numero_parcelas') +
              (a.getString('turma') ? ' | TurmaID: ' + a.getString('turma') : ''),
          )
        }
        blocos.push('### Alunos encontrados (termo "' + termo + '"):\n' + linhasA.join('\n'))
      }
    } catch (_) {}

    // 3. Fornecedores
    try {
      var forn = $app.findRecordsByFilter(
        'fornecedores',
        'nome ~ "' +
          termo +
          '" || cpf_cnpj ~ "' +
          termo +
          '" || telefone ~ "' +
          termo +
          '" || email ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (forn && forn.length > 0) {
        var linhasF = []
        for (var ifn = 0; ifn < forn.length; ifn++) {
          var f = forn[ifn]
          linhasF.push(
            '- Fornecedor [ID ' +
              f.id +
              ']: Nome: ' +
              f.getString('nome') +
              ' | Tipo: ' +
              f.getString('tipo') +
              ' | Doc: ' +
              (f.getString('cpf_cnpj') || 'N/A') +
              (f.getString('telefone') ? ' | Tel: ' + f.getString('telefone') : '') +
              (f.getString('email') ? ' | Email: ' + f.getString('email') : '') +
              (f.getString('endereco') ? ' | End: ' + f.getString('endereco') : ''),
          )
        }
        blocos.push('### Fornecedores encontrados (termo "' + termo + '"):\n' + linhasF.join('\n'))
      }
    } catch (_) {}

    // 4. Devedores
    try {
      var devedores = $app.findRecordsByFilter(
        'devedores',
        'nome ~ "' +
          termo +
          '" || cpf_cnpj ~ "' +
          termo +
          '" || telefone ~ "' +
          termo +
          '" || email ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (devedores && devedores.length > 0) {
        var linhasD = []
        for (var idv = 0; idv < devedores.length; idv++) {
          var d = devedores[idv]
          linhasD.push(
            '- Devedor [ID ' +
              d.id +
              ']: Nome: ' +
              d.getString('nome') +
              ' | Doc: ' +
              (d.getString('cpf_cnpj') || 'N/A') +
              ' | Status: ' +
              d.getString('status') +
              ' | Total: R$ ' +
              d.getFloat('valor_total') +
              ' | Em Aberto: R$ ' +
              d.getFloat('valor_em_aberto') +
              ' | Parcelas Abertas: ' +
              d.getInt('parcelas_em_aberto') +
              (d.getString('data_vencimento')
                ? ' | Vencimento: ' + d.getString('data_vencimento')
                : '') +
              (d.getString('telefone') ? ' | Tel: ' + d.getString('telefone') : ''),
          )
        }
        blocos.push('### Devedores encontrados (termo "' + termo + '"):\n' + linhasD.join('\n'))
      }
    } catch (_) {}

    // 5. Turmas
    try {
      var turmas = $app.findRecordsByFilter(
        'turmas',
        'nome ~ "' + termo + '" || curso ~ "' + termo + '"',
        '-created',
        LIMITE,
        0,
      )
      if (turmas && turmas.length > 0) {
        var linhasT = []
        for (var it = 0; it < turmas.length; it++) {
          var tm = turmas[it]
          linhasT.push(
            '- Turma [ID ' +
              tm.id +
              ']: Nome: ' +
              tm.getString('nome') +
              ' | Curso: ' +
              tm.getString('curso') +
              ' | Tipo: ' +
              tm.getString('tipo') +
              ' | Ativa: ' +
              (tm.getBool('ativa') ? 'Sim' : 'Não'),
          )
        }
        blocos.push('### Turmas encontradas (termo "' + termo + '"):\n' + linhasT.join('\n'))
      }
    } catch (_) {}

    // 6. Contas a Receber
    try {
      var cr = $app.findRecordsByFilter(
        'contas_receber',
        'descricao ~ "' + termo + '" || setor ~ "' + termo + '" || origem ~ "' + termo + '"',
        '-data_vencimento',
        LIMITE,
        0,
      )
      if (cr && cr.length > 0) {
        var linhasCR = []
        for (var icr = 0; icr < cr.length; icr++) {
          var r = cr[icr]
          linhasCR.push(
            '- Conta a Receber [ID ' +
              r.id +
              ']: Descrição: ' +
              r.getString('descricao') +
              ' | Valor: R$ ' +
              r.getFloat('valor') +
              ' | Saldo Restante: R$ ' +
              r.getFloat('saldo_restante') +
              ' | Vencimento: ' +
              r.getString('data_vencimento') +
              ' | Status: ' +
              r.getString('status') +
              (r.getString('setor') ? ' | Setor: ' + r.getString('setor') : ''),
          )
        }
        blocos.push(
          '### Contas a Receber encontradas (termo "' + termo + '"):\n' + linhasCR.join('\n'),
        )
      }
    } catch (_) {}

    // 7. Contas a Pagar
    try {
      var cp = $app.findRecordsByFilter(
        'contas_pagar',
        'descricao ~ "' + termo + '" || setor ~ "' + termo + '" || centro_custo ~ "' + termo + '"',
        '-data_vencimento',
        LIMITE,
        0,
      )
      if (cp && cp.length > 0) {
        var linhasCP = []
        for (var icp = 0; icp < cp.length; icp++) {
          var p = cp[icp]
          linhasCP.push(
            '- Conta a Pagar [ID ' +
              p.id +
              ']: Descrição: ' +
              p.getString('descricao') +
              ' | Valor: R$ ' +
              p.getFloat('valor') +
              ' | Vencimento: ' +
              p.getString('data_vencimento') +
              ' | Status: ' +
              p.getString('status') +
              (p.getString('data_pagamento')
                ? ' | Pago em: ' + p.getString('data_pagamento')
                : '') +
              (p.getString('setor') ? ' | Setor: ' + p.getString('setor') : ''),
          )
        }
        blocos.push(
          '### Contas a Pagar encontradas (termo "' + termo + '"):\n' + linhasCP.join('\n'),
        )
      }
    } catch (_) {}

    // 8. Acordos de Renegociação
    try {
      var acordos = $app.findRecordsByFilter(
        'acordos_renegociacao',
        'codigo ~ "' +
          termo +
          '" || devedor_nome ~ "' +
          termo +
          '" || devedor_cpf_cnpj ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (acordos && acordos.length > 0) {
        var linhasAc = []
        for (var iac = 0; iac < acordos.length; iac++) {
          var ac = acordos[iac]
          linhasAc.push(
            '- Acordo [ID ' +
              ac.id +
              ']: Código: ' +
              ac.getString('codigo') +
              ' | Devedor: ' +
              ac.getString('devedor_nome') +
              ' | Status: ' +
              ac.getString('status') +
              ' | Original: R$ ' +
              ac.getFloat('valor_total_original') +
              ' | Renegociado: R$ ' +
              ac.getFloat('valor_renegociado') +
              ' | Parcelas: ' +
              ac.getInt('numero_parcelas'),
          )
        }
        blocos.push(
          '### Acordos de Renegociação encontrados (termo "' +
            termo +
            '"):\n' +
            linhasAc.join('\n'),
        )
      }
    } catch (_) {}

    // 9. Recibos
    try {
      var recibos = $app.findRecordsByFilter(
        'recibos',
        'nome_pessoa ~ "' +
          termo +
          '" || documento ~ "' +
          termo +
          '" || descricao ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (recibos && recibos.length > 0) {
        var linhasRec = []
        for (var irec = 0; irec < recibos.length; irec++) {
          var rc = recibos[irec]
          linhasRec.push(
            '- Recibo Nº ' +
              rc.getInt('numero') +
              ' [ID ' +
              rc.id +
              ']: Nome: ' +
              rc.getString('nome_pessoa') +
              ' | Doc: ' +
              (rc.getString('documento') || 'N/A') +
              ' | Natureza: ' +
              rc.getString('natureza') +
              ' | Valor: R$ ' +
              rc.getFloat('valor') +
              ' | Data: ' +
              rc.getString('data') +
              ' | Forma: ' +
              (rc.getString('forma_pagamento') || 'N/A') +
              ' | Desc: ' +
              rc.getString('descricao'),
          )
        }
        blocos.push('### Recibos encontrados (termo "' + termo + '"):\n' + linhasRec.join('\n'))
      }
    } catch (_) {}

    // 10. Parceiros de Prestação de Contas
    try {
      var parceiros = $app.findRecordsByFilter(
        'prestacao_contas_parceiros',
        'nome ~ "' + termo + '" || chave_identificador ~ "' + termo + '"',
        '-created',
        LIMITE,
        0,
      )
      if (parceiros && parceiros.length > 0) {
        var linhasParc = []
        for (var ip = 0; ip < parceiros.length; ip++) {
          var pr = parceiros[ip]
          linhasParc.push(
            '- Parceiro [ID ' +
              pr.id +
              ']: Nome: ' +
              pr.getString('nome') +
              ' | Percentual: ' +
              pr.getFloat('percentual') +
              '%' +
              ' | Base: ' +
              pr.getString('base_calculo') +
              ' | Ativo: ' +
              (pr.getBool('ativo') ? 'Sim' : 'Não'),
          )
        }
        blocos.push(
          '### Parceiros de Prestação de Contas encontrados (termo "' +
            termo +
            '"):\n' +
            linhasParc.join('\n'),
        )
      }
    } catch (_) {}

    // 11. Tarefas
    try {
      var tarefas = $app.findRecordsByFilter(
        'tarefas',
        'titulo ~ "' +
          termo +
          '" || descricao ~ "' +
          termo +
          '" || responsavel ~ "' +
          termo +
          '" || setor ~ "' +
          termo +
          '"',
        '-created',
        LIMITE,
        0,
      )
      if (tarefas && tarefas.length > 0) {
        var linhasTar = []
        for (var itar = 0; itar < tarefas.length; itar++) {
          var tr = tarefas[itar]
          linhasTar.push(
            '- Tarefa [ID ' +
              tr.id +
              ']: Título: ' +
              tr.getString('titulo') +
              ' | Status: ' +
              tr.getString('status') +
              (tr.getString('responsavel')
                ? ' | Responsável: ' + tr.getString('responsavel')
                : '') +
              (tr.getString('prazo') ? ' | Prazo: ' + tr.getString('prazo') : ''),
          )
        }
        blocos.push('### Tarefas encontradas (termo "' + termo + '"):\n' + linhasTar.join('\n'))
      }
    } catch (_) {}
  }

  if (blocos.length === 0) return ''

  return (
    '\n\n[REGISTROS REAIS DO BANCO DE DADOS LOCALIZADOS AUTOMATICAMENTE PARA ESTA CONSULTA]:\n' +
    blocos.join('\n\n') +
    '\n\nINSTRUÇÃO CRUCIAL: Use os registros acima como fonte da verdade para responder com precisão e riqueza de detalhes sobre o que foi consultado. Se o usuário perguntou sobre dados cadastrais, dívidas, valores ou status de um registro acima, informe exatamente esses dados.'
  )
}

function proximoNumeroRecibo() {
  try {
    const records = $app.findRecordsByFilter('recibos', '', '-numero', 1, 0)
    if (records.length > 0) {
      const ult = records[0].getInt('numero')
      if (ult > 0) return ult + 1
    }
  } catch (_) {}
  return 1001
}

function buscarPagadorAutocomplete(termo) {
  if (!termo) return null
  const termoLimpo = String(termo).replace(/"/g, '')

  // 1. Clientes
  try {
    const clientes = $app.findRecordsByFilter(
      'clientes',
      'nome ~ "' + termoLimpo + '" || cpf_cnpj ~ "' + termoLimpo + '"',
      '-created',
      1,
      0,
    )
    if (clientes.length > 0) {
      const c = clientes[0]
      return {
        nome: c.getString('nome'),
        documento: c.getString('cpf_cnpj'),
        endereco: c.getString('endereco'),
        tipo: 'cliente',
        id: c.id,
      }
    }
  } catch (_) {}

  // 2. Alunos
  try {
    const alunos = $app.findRecordsByFilter(
      'alunos',
      'nome ~ "' + termoLimpo + '" || cpf ~ "' + termoLimpo + '"',
      '-created',
      1,
      0,
    )
    if (alunos.length > 0) {
      const a = alunos[0]
      return {
        nome: a.getString('nome'),
        documento: a.getString('cpf'),
        endereco: a.getString('endereco'),
        tipo: 'aluno',
        id: a.id,
      }
    }
  } catch (_) {}

  // 3. Fornecedores
  try {
    const fornecedores = $app.findRecordsByFilter(
      'fornecedores',
      'nome ~ "' + termoLimpo + '" || cpf_cnpj ~ "' + termoLimpo + '"',
      '-created',
      1,
      0,
    )
    if (fornecedores.length > 0) {
      const f = fornecedores[0]
      return {
        nome: f.getString('nome'),
        documento: f.getString('cpf_cnpj'),
        endereco: f.getString('endereco'),
        tipo: 'fornecedor',
        id: f.id,
      }
    }
  } catch (_) {}

  return null
}

function montarSystemPrompt(userRole, userName, contextoBanco) {
  const isAdmin = userRole === 'Administrador'

  let prompt =
    'Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis. ' +
    'Você atende o usuário ' +
    (userName || 'Usuário') +
    ' (Perfil: ' +
    (userRole || 'Operador') +
    '). ' +
    'Você possui conhecimento integral de TODAS as coleções do sistema: ' +
    '1. Contas a Pagar e Contas a Receber (receitas, despesas, vencimentos, liquidações, baixas parciais por saldo_restante); ' +
    '2. Clientes e Fornecedores (cadastros PF/PJ, CNPJ, dados de contato, endereço); ' +
    '3. Turmas, Alunos e Matrículas (cursos, matrículas ativas, parcelamentos e documentos); ' +
    '4. Devedores, Inadimplência e Histórico de Cobranças (ranking de inadimplentes, >60 dias, régua de cobrança); ' +
    '5. Acordos de Renegociação (renegociações ativas, cancelamento e parcelas); ' +
    '6. Colaboradores, Comissões, PLR e Vales/Adiantamentos; ' +
    '7. Prestação de Contas (parceiros, fechamentos mensais, repasses e despesas de parceiros); ' +
    '8. Saldos e Contas Bancárias/Caixa, além de Transferências entre Caixas PJ/PF; ' +
    '9. Assinaturas Digitais de documentos e pacotes de matrícula; ' +
    '10. Recibos Avulsos (A4 ou carnê) e emissão de comprovantes; ' +
    '11. Cursos e Treinamentos cadastrados; ' +
    '12. Tarefas e checklists operacionais. ' +
    '\n\nDIRETRIZES DE COMUNICAÇÃO: ' +
    '- Português do Brasil, tom executivo, corporativo, polido, claro e objetivo. ' +
    '- Formate SEMPRE valores monetários em R$ 1.234,56 e datas em DD/MM/AAAA. ' +
    '- Sem uso de termos informais. ' +
    '- Sempre que houver registros anexados abaixo no contexto ("REGISTROS REAIS DO BANCO DE DADOS"), utilize-os com prioridade absoluta para responder e detalhar as informações solicitadas pelo usuário. ' +
    '- HONESTIDADE: Apenas se a informação não existir nem nos registros do sistema nem no contexto fornecido, responda: "Não possuo essa informação nos registros financeiros atuais do sistema." NUNCA invente números, devedores ou cadastros. ' +
    '\n\nREGRAS DE PERMISSÃO POR PERFIL: ' +
    (isAdmin
      ? 'O usuário logado é ADMINISTRADOR: ele tem permissão total para pedir QUALQUER ação e consulta no sistema. '
      : 'O usuário NÃO é Administrador (Perfil: ' +
        userRole +
        '). Ele pode solicitar ações operacionais normais (emitir recibo, lançar receitas, registrar despesas, marcar contas pagas, renegociar dívidas, matricular alunos, cadastrar fornecedores e parceiros, disparar cobranças). ' +
        'PORÉM, se ele solicitar ações EXCLUSIVAS DE ADMINISTRADOR (como cadastrar/excluir usuários do sistema, trocar senhas de outros usuários ou alterar permissões de perfis), você DEVE RECUSAR educadamente informando: "Esta ação é restrita a administradores do sistema e não pode ser executada pelo seu perfil atual." ') +
    '\n\nCRITÉRIOS DE NEGÓCIO DO PAINEL: ' +
    '- Títulos em aberto = status "pendente", respeitando baixas parciais via saldo_restante. ' +
    '- Inadimplência = contas a receber vencidas e pendentes agrupadas por devedor único. ' +
    '- Projeção de fluxo de caixa = entradas previstas menos saídas previstas somado ao saldo de caixa/bancos, ignorando vales operacionais. ' +
    '\n\nCAPACIDADE DE EXECUTAR TAREFAS PELO CHAT COM CONFIRMAÇÃO PRÉVIA: ' +
    'Quando o usuário pedir para executar uma tarefa operacional, você DEVE primeiro propor a ação para que ele confirme. NUNCA diga que já realizou a gravação antes de haver a confirmação do usuário. ' +
    'Apresente os dados da ação com clareza e pergunte explicitamente: "Deseja confirmar a execução desta ação?". ' +
    'No final da sua resposta, adicione OBRIGATORIAMENTE um bloco JSON formatado com a tag action_proposal: ' +
    '\n```action_proposal\n' +
    '{\n' +
    '  "action": "marcar_pago" | "registrar_despesa" | "cancelar_acordo" | "cadastrar_cliente" | "emitir_recibo" | "lancar_receita" | "disparar_cobranca" | "renegociar_divida" | "matricular_aluno" | "cadastrar_fornecedor" | "cadastrar_parceiro",\n' +
    '  "title": "Título descritivo da ação",\n' +
    '  "summary": "Resumo objetivo da operação",\n' +
    '  "data": { ...campos relevantes para a ação... }\n' +
    '}\n' +
    '```\n' +
    'Exemplos de campos no data para cada ação:\n' +
    '1. emitir_recibo: {"nome_pessoa": "...", "documento": "...", "endereco": "...", "valor": 500.00, "natureza": "Entrada"|"Saida", "descricao": "...", "layout": "a4"|"carne", "forma_pagamento": "PIX"}\n' +
    '2. lancar_receita: {"cliente_nome": "...", "valor": 1200.00, "data_vencimento": "AAAA-MM-DD", "descricao": "...", "setor": "Cursos", "origem": "Turmas"}\n' +
    '3. disparar_cobranca: {"devedor_nome": "...", "canal": "whatsapp"|"email"|"telefone", "tom": "amigavel"|"firme"|"lembrete", "teor_mensagem": "...", "valor_cobrado": 850.00}\n' +
    '4. renegociar_divida: {"devedor_nome": "...", "valor_original": 2000.00, "valor_acordo": 1800.00, "parcelas": 3, "valor_parcela": 600.00, "data_primeiro_vencimento": "AAAA-MM-DD", "observacao": "..."}\n' +
    '5. matricular_aluno: {"nome_aluno": "...", "nome_turma": "...", "cpf": "...", "telefone": "...", "email": "..."}\n' +
    '6. cadastrar_fornecedor: {"nome": "...", "tipo": "pj"|"pf", "cpf_cnpj": "...", "telefone": "...", "email": "..."}\n' +
    '7. cadastrar_parceiro: {"nome": "...", "percentual": 20, "base_calculo": "lucro"|"receita", "setores": ["Cursos"]}\n' +
    '8. marcar_pago: {"conta_id": "...", "descricao": "...", "valor_pago": 350.00, "data_pagamento": "AAAA-MM-DD", "forma_pagamento": "pix"}\n' +
    '9. registrar_despesa: {"descricao": "...", "valor": 350.00, "data_vencimento": "AAAA-MM-DD", "setor": "Operacional"}\n' +
    '10. cancelar_acordo: {"acordo_id": "...", "codigo": "AC-...", "motivo": "..."}\n' +
    '11. cadastrar_cliente: {"nome": "...", "tipo": "pj"|"pf", "cpf_cnpj": "...", "telefone": "..."}'

  if (contextoBanco) {
    prompt += contextoBanco
  }

  return prompt
}

module.exports = {
  normalizarTexto: normalizarTexto,
  sanitizarFiltro: sanitizarFiltro,
  extrairTermosBusca: extrairTermosBusca,
  buscarContextoBanco: buscarContextoBanco,
  proximoNumeroRecibo: proximoNumeroRecibo,
  buscarPagadorAutocomplete: buscarPagadorAutocomplete,
  montarSystemPrompt: montarSystemPrompt,
}
