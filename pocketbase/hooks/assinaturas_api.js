// Endpoints de Assinatura Digital e Aprovação Pública de Documentos Infolegis
// 1. GET  /backend/v1/assinaturas/info?token=... — Consulta pública de documento ou pacote por token
// 2. POST /backend/v1/assinaturas/assinar — Contratante assina e aprova digitalmente
// 3. POST /backend/v1/assinaturas/recusar — Contratante recusa com justificativa

// 1. GET /backend/v1/assinaturas/info
// Suporta:
// a) Token de documento individual (token_unico = token)
// b) Token de pacote único (pacote_token = token)
routerAdd('GET', '/backend/v1/assinaturas/info', (e) => {
  try {
    const query = e.requestInfo().query || {}
    const token = (query.token || '').trim()

    if (!token) {
      return e.badRequestError('Token do documento ou pacote não informado.')
    }

    // Primeiro tenta buscar se o token corresponde a um pacote
    let registrosPacote = []
    try {
      registrosPacote = $app.findRecordsByFilter(
        'assinaturas_documentos',
        `pacote_token = "${token}"`,
        'pacote_ordem,created',
        50,
        0,
      )
    } catch (_) {
      registrosPacote = []
    }

    if (registrosPacote && registrosPacote.length > 0) {
      // É um pacote!
      const documentos = []
      let todosAssinados = true
      let algumRecusado = false

      for (let i = 0; i < registrosPacote.length; i++) {
        const rec = registrosPacote[i]
        const currentStatus = rec.getString('status') || 'pendente'

        if (currentStatus === 'enviado') {
          try {
            rec.set('status', 'pendente')
            $app.save(rec)
          } catch (_) {}
        }

        if (rec.getString('status') !== 'assinado_aprovado') {
          todosAssinados = false
        }
        if (rec.getString('status') === 'recusado') {
          algumRecusado = true
        }

        documentos.push({
          id: rec.id,
          matricula_id: rec.getString('matricula_id'),
          tipo_documento: rec.getString('tipo_documento'),
          titulo_documento: rec.getString('titulo_documento'),
          token_unico: rec.getString('token_unico'),
          pacote_token: rec.getString('pacote_token'),
          pacote_ordem: rec.getInt('pacote_ordem'),
          status: rec.getString('status'),
          contratante_nome: rec.getString('contratante_nome'),
          contratante_cpf: rec.getString('contratante_cpf'),
          contratante_telefone: rec.getString('contratante_telefone'),
          contratante_email: rec.getString('contratante_email'),
          html_documento: rec.getString('html_documento'),
          assinatura_imagem: rec.getString('assinatura_imagem'),
          assinatura_nome: rec.getString('assinatura_nome'),
          assinatura_modo: rec.getString('assinatura_modo'),
          assinado_em: rec.getString('assinado_em'),
          recusado_motivo: rec.getString('recusado_motivo'),
          recusado_em: rec.getString('recusado_em'),
          enviado_em: rec.getString('enviado_em'),
          created: rec.getString('created'),
          updated: rec.getString('updated'),
        })
      }

      const primeiro = documentos[0]
      return e.json(200, {
        is_pacote: true,
        pacote_token: token,
        total_documentos: documentos.length,
        todos_assinados: todosAssinados,
        algum_recusado: algumRecusado,
        contratante_nome: primeiro ? primeiro.contratante_nome : '',
        contratante_cpf: primeiro ? primeiro.contratante_cpf : '',
        contratante_telefone: primeiro ? primeiro.contratante_telefone : '',
        contratante_email: primeiro ? primeiro.contratante_email : '',
        documentos: documentos,
        // Mantém compatibilidade com os campos no topo para componentes que lêem direto
        id: primeiro ? primeiro.id : '',
        matricula_id: primeiro ? primeiro.matricula_id : '',
        tipo_documento: 'todos',
        titulo_documento: `Pacote de Documentos (${documentos.length} itens)`,
        token_unico: token,
        status: todosAssinados ? 'assinado_aprovado' : algumRecusado ? 'recusado' : 'pendente',
      })
    }

    // Se não encontrou por pacote_token, busca por token_unico individual
    let rec
    try {
      rec = $app.findFirstRecordByData('assinaturas_documentos', 'token_unico', token)
    } catch (_) {
      return e.notFoundError('Documento ou pacote de assinatura não encontrado ou link inválido.')
    }

    const currentStatus = rec.getString('status') || 'pendente'
    // Se estava como "enviado", ao ser aberto pela primeira vez marca como pendente
    if (currentStatus === 'enviado') {
      try {
        rec.set('status', 'pendente')
        $app.save(rec)
      } catch (_) {}
    }

    return e.json(200, {
      is_pacote: false,
      id: rec.id,
      matricula_id: rec.getString('matricula_id'),
      tipo_documento: rec.getString('tipo_documento'),
      titulo_documento: rec.getString('titulo_documento'),
      token_unico: rec.getString('token_unico'),
      pacote_token: rec.getString('pacote_token'),
      pacote_ordem: rec.getInt('pacote_ordem'),
      status: rec.getString('status'),
      contratante_nome: rec.getString('contratante_nome'),
      contratante_cpf: rec.getString('contratante_cpf'),
      contratante_telefone: rec.getString('contratante_telefone'),
      contratante_email: rec.getString('contratante_email'),
      html_documento: rec.getString('html_documento'),
      assinatura_imagem: rec.getString('assinatura_imagem'),
      assinatura_nome: rec.getString('assinatura_nome'),
      assinatura_modo: rec.getString('assinatura_modo'),
      assinado_em: rec.getString('assinado_em'),
      recusado_motivo: rec.getString('recusado_motivo'),
      recusado_em: rec.getString('recusado_em'),
      enviado_em: rec.getString('enviado_em'),
      created: rec.getString('created'),
      updated: rec.getString('updated'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao consultar documento para assinatura' })
  }
})

// 2. POST /backend/v1/assinaturas/assinar
// Suporta token individual ou submissão individual por token_unico (ou por lote passando token_unico de cada um)
routerAdd('POST', '/backend/v1/assinaturas/assinar', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const assinaturaNome = (body.assinatura_nome || body.nome || '').trim()
    const assinaturaImagem = body.assinatura_imagem || body.imagem || ''
    const assinaturaModo = (body.assinatura_modo || 'desenhar').trim()

    if (!token) {
      return e.badRequestError('Token do documento é obrigatório.')
    }
    if (!assinaturaNome) {
      return e.badRequestError('O nome completo para assinatura é obrigatório.')
    }
    if (!assinaturaImagem) {
      return e.badRequestError('A imagem ou traço da assinatura é obrigatório.')
    }

    let rec
    try {
      rec = $app.findFirstRecordByData('assinaturas_documentos', 'token_unico', token)
    } catch (_) {
      return e.badRequestError('Documento não encontrado para o link fornecido.')
    }

    const currentStatus = rec.getString('status')
    if (currentStatus === 'assinado_aprovado') {
      return e.badRequestError('Este documento já foi assinado e aprovado anteriormente.')
    }

    const reqHeaders = e.requestInfo().headers || {}
    const userAgent = reqHeaders['user-agent'] || ''
    const ip = e.realIP() || ''
    const nowIso = new Date().toISOString().replace('T', ' ')

    rec.set('status', 'assinado_aprovado')
    rec.set('assinatura_nome', assinaturaNome)
    rec.set('assinatura_imagem', assinaturaImagem)
    rec.set('assinatura_modo', assinaturaModo)
    rec.set('assinatura_ip', ip)
    rec.set('assinatura_user_agent', userAgent)
    rec.set('assinado_em', nowIso)

    $app.save(rec)

    return e.json(200, {
      success: true,
      message: 'Documento assinado e aprovado com sucesso!',
      id: rec.id,
      token_unico: rec.getString('token_unico'),
      pacote_token: rec.getString('pacote_token'),
      status: 'assinado_aprovado',
      assinatura_nome: assinaturaNome,
      assinado_em: nowIso,
      contratante_nome: rec.getString('contratante_nome'),
      contratante_telefone: rec.getString('contratante_telefone'),
      contratante_email: rec.getString('contratante_email'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao registrar assinatura digital' })
  }
})

// 3. POST /backend/v1/assinaturas/recusar
routerAdd('POST', '/backend/v1/assinaturas/recusar', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const motivo = (body.motivo || '').trim()

    if (!token) {
      return e.badRequestError('Token do documento é obrigatório.')
    }
    if (!motivo) {
      return e.badRequestError('Informe a justificativa ou motivo da recusa.')
    }

    let rec
    try {
      rec = $app.findFirstRecordByData('assinaturas_documentos', 'token_unico', token)
    } catch (_) {
      return e.badRequestError('Documento não encontrado para o link fornecido.')
    }

    const currentStatus = rec.getString('status')
    if (currentStatus === 'assinado_aprovado') {
      return e.badRequestError('Este documento já foi aprovado e assinado, não pode ser recusado.')
    }

    const nowIso = new Date().toISOString().replace('T', ' ')
    rec.set('status', 'recusado')
    rec.set('recusado_motivo', motivo)
    rec.set('recusado_em', nowIso)

    $app.save(rec)

    return e.json(200, {
      success: true,
      message: 'Recusa de documento registrada com sucesso.',
      id: rec.id,
      token_unico: rec.getString('token_unico'),
      pacote_token: rec.getString('pacote_token'),
      status: 'recusado',
      recusado_motivo: motivo,
      recusado_em: nowIso,
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao recusar documento' })
  }
})
