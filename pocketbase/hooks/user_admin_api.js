// Endpoint seguro para criação e gestão de usuários por administradores
// Rotas disponíveis:
// POST /backend/v1/users/create — cadastra usuário com nome, e-mail, senha inicial, role, status e permissoes
// POST /backend/v1/users/reset-password — redefine a senha de um usuário
// GET /backend/v1/users/list — lista todos os usuários com dados completos
// POST /backend/v1/users/approve — libera acesso de um usuário pendente de aprovação
// POST /backend/v1/users/reject — rejeita/exclui uma solicitação pendente de aprovação
// POST /backend/v1/invites/create — gera link de convite com token único, validade e permissões JSON
// GET /backend/v1/invites/info — consulta status de convite por token
// POST /backend/v1/invites/accept — aceita convite com nome + senha (sem exigir e-mail)

// Helper inline para cada rota obter usuário autenticado via e.auth ou Authorization / Cookie
routerAdd('POST', '/backend/v1/users/create', (e) => {
  try {
    let authUser = e.auth
    if (!authUser) {
      let rawToken = ''
      const reqInfo = e.requestInfo() || {}
      const headers = reqInfo.headers || {}
      const authHeader =
        headers['authorization'] ||
        headers['Authorization'] ||
        (e.request && e.request.header ? e.request.header.get('Authorization') : '') ||
        ''

      if (authHeader) {
        rawToken = authHeader.toLowerCase().startsWith('bearer ')
          ? authHeader.substring(7).trim()
          : authHeader.trim()
      }

      if (!rawToken && headers['cookie']) {
        const match = (headers['cookie'] || '').match(/pb_auth=([^;]+)/)
        if (match && match[1]) {
          try {
            const parsed = JSON.parse(decodeURIComponent(match[1]))
            if (parsed && parsed.token) rawToken = parsed.token
          } catch (_) {
            rawToken = match[1]
          }
        }
      }

      if (rawToken) {
        try {
          authUser = $app.findAuthRecordByToken(rawToken, 'auth')
        } catch (_) {
          try {
            authUser = $app.findAuthRecordByToken(rawToken)
          } catch (_) {}
        }
      }
    }

    if (!authUser)
      return e.unauthorizedError('The request requires valid record authorization token.')

    // Verificar se o usuário solicitante é Administrador
    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem cadastrar novos usuários')
    }

    const body = e.requestInfo().body || {}
    const email = (body.email || '').trim().toLowerCase()
    const name = (body.name || '').trim()
    const password = body.password || ''
    const role = body.role === 'Operador' ? 'Operador' : 'Administrador'
    const ativo = body.ativo !== undefined ? Boolean(body.ativo) : true
    const permissoes = body.permissoes || null

    if (!email || !email.includes('@')) {
      return e.badRequestError('E-mail corporativo válido é obrigatório')
    }
    if (!name) {
      return e.badRequestError('Nome completo é obrigatório')
    }
    if (!password || password.length < 6) {
      return e.badRequestError('A senha inicial deve ter no mínimo 6 caracteres')
    }

    // Checar se e-mail já existe
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', email)
      return e.badRequestError('Já existe um usuário cadastrado com este e-mail')
    } catch (_) {
      // Usuário não existe, prosseguir
    }

    const usersCol = $app.findCollectionByNameOrId('_pb_users_auth_')
    const newRec = new Record(usersCol)
    newRec.setEmail(email)
    newRec.setPassword(password)
    newRec.setVerified(true)
    newRec.set('name', name)
    newRec.set('role', role)
    newRec.set('ativo', ativo)
    newRec.set('aprovacao_pendente', false)
    if (permissoes) {
      newRec.set('permissoes', permissoes)
    }

    $app.save(newRec)

    // Registrar auditoria
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'Cadastro de Usuário')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Criado usuário ' +
          email +
          ' (' +
          name +
          ') com perfil ' +
          role +
          (ativo ? ' (Ativo)' : ' (Inativo)'),
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      id: newRec.id,
      email: newRec.getString('email'),
      name: newRec.getString('name'),
      role: newRec.getString('role'),
      ativo: newRec.getBool('ativo'),
      aprovacao_pendente: newRec.getBool('aprovacao_pendente'),
      permissoes: newRec.get('permissoes'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao cadastrar usuário' })
  }
})

routerAdd('POST', '/backend/v1/users/reset-password', (e) => {
  try {
    let authUser = e.auth
    if (!authUser) {
      let rawToken = ''
      const reqInfo = e.requestInfo() || {}
      const headers = reqInfo.headers || {}
      const authHeader =
        headers['authorization'] ||
        headers['Authorization'] ||
        (e.request && e.request.header ? e.request.header.get('Authorization') : '') ||
        ''

      if (authHeader) {
        rawToken = authHeader.toLowerCase().startsWith('bearer ')
          ? authHeader.substring(7).trim()
          : authHeader.trim()
      }

      if (!rawToken && headers['cookie']) {
        const match = (headers['cookie'] || '').match(/pb_auth=([^;]+)/)
        if (match && match[1]) {
          try {
            const parsed = JSON.parse(decodeURIComponent(match[1]))
            if (parsed && parsed.token) rawToken = parsed.token
          } catch (_) {
            rawToken = match[1]
          }
        }
      }

      if (rawToken) {
        try {
          authUser = $app.findAuthRecordByToken(rawToken, 'auth')
        } catch (_) {
          try {
            authUser = $app.findAuthRecordByToken(rawToken)
          } catch (_) {}
        }
      }
    }

    if (!authUser)
      return e.unauthorizedError('The request requires valid record authorization token.')

    // Verificar se o usuário solicitante é Administrador
    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem redefinir senhas de usuários')
    }

    const body = e.requestInfo().body || {}
    const targetUserId = body.userId || ''
    const newPassword = body.newPassword || ''

    if (!targetUserId) {
      return e.badRequestError('ID do usuário é obrigatório')
    }
    if (!newPassword || newPassword.length < 6) {
      return e.badRequestError('A nova senha deve ter no mínimo 6 caracteres')
    }

    const targetRec = $app.findRecordById('users', targetUserId)
    targetRec.setPassword(newPassword)
    $app.save(targetRec)

    // Registrar auditoria (SEM registrar a senha)
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'Redefinição de Senha')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Senha do usuário ' +
          targetRec.getString('email') +
          ' (' +
          targetRec.getString('name') +
          ') foi redefinida.',
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, { success: true, message: 'Senha redefinida com sucesso' })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao redefinir senha' })
  }
})

// Endpoint para aprovar (liberar) acesso de usuário criado via convite
routerAdd('POST', '/backend/v1/users/approve', (e) => {
  try {
    let authUser = e.auth
    if (!authUser) {
      let rawToken = ''
      const reqInfo = e.requestInfo() || {}
      const headers = reqInfo.headers || {}
      const authHeader =
        headers['authorization'] ||
        headers['Authorization'] ||
        (e.request && e.request.header ? e.request.header.get('Authorization') : '') ||
        ''

      if (authHeader) {
        rawToken = authHeader.toLowerCase().startsWith('bearer ')
          ? authHeader.substring(7).trim()
          : authHeader.trim()
      }

      if (!rawToken && headers['cookie']) {
        const match = (headers['cookie'] || '').match(/pb_auth=([^;]+)/)
        if (match && match[1]) {
          try {
            const parsed = JSON.parse(decodeURIComponent(match[1]))
            if (parsed && parsed.token) rawToken = parsed.token
          } catch (_) {
            rawToken = match[1]
          }
        }
      }

      if (rawToken) {
        try {
          authUser = $app.findAuthRecordByToken(rawToken, 'auth')
        } catch (_) {
          try {
            authUser = $app.findAuthRecordByToken(rawToken)
          } catch (_) {}
        }
      }
    }

    if (!authUser)
      return e.unauthorizedError('The request requires valid record authorization token.')

    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem liberar acesso de usuários')
    }

    const body = e.requestInfo().body || {}
    const targetUserId = (body.userId || '').trim()

    if (!targetUserId) {
      return e.badRequestError('ID do usuário é obrigatório')
    }

    const targetRec = $app.findRecordById('users', targetUserId)
    targetRec.set('ativo', true)
    targetRec.set('aprovacao_pendente', false)
    $app.save(targetRec)

    // Registrar auditoria
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'liberar_acesso')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Acesso liberado para ' +
          targetRec.getString('name') +
          ' (login: ' +
          (targetRec.getString('email') || targetRec.getString('username')) +
          ') com perfil ' +
          targetRec.getString('role'),
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      success: true,
      message: 'Acesso liberado com sucesso!',
      id: targetRec.id,
      name: targetRec.getString('name'),
      email: targetRec.getString('email'),
      role: targetRec.getString('role'),
      ativo: targetRec.getBool('ativo'),
      aprovacao_pendente: targetRec.getBool('aprovacao_pendente'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao liberar acesso' })
  }
})

// Endpoint para rejeitar/excluir solicitação de acesso pendente
routerAdd('POST', '/backend/v1/users/reject', (e) => {
  try {
    let authUser = e.auth
    if (!authUser) {
      let rawToken = ''
      const reqInfo = e.requestInfo() || {}
      const headers = reqInfo.headers || {}
      const authHeader =
        headers['authorization'] ||
        headers['Authorization'] ||
        (e.request && e.request.header ? e.request.header.get('Authorization') : '') ||
        ''

      if (authHeader) {
        rawToken = authHeader.toLowerCase().startsWith('bearer ')
          ? authHeader.substring(7).trim()
          : authHeader.trim()
      }

      if (!rawToken && headers['cookie']) {
        const match = (headers['cookie'] || '').match(/pb_auth=([^;]+)/)
        if (match && match[1]) {
          try {
            const parsed = JSON.parse(decodeURIComponent(match[1]))
            if (parsed && parsed.token) rawToken = parsed.token
          } catch (_) {
            rawToken = match[1]
          }
        }
      }

      if (rawToken) {
        try {
          authUser = $app.findAuthRecordByToken(rawToken, 'auth')
        } catch (_) {
          try {
            authUser = $app.findAuthRecordByToken(rawToken)
          } catch (_) {}
        }
      }
    }

    if (!authUser)
      return e.unauthorizedError('The request requires valid record authorization token.')

    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem recusar solicitações de acesso')
    }

    const body = e.requestInfo().body || {}
    const targetUserId = (body.userId || '').trim()

    if (!targetUserId) {
      return e.badRequestError('ID do usuário é obrigatório')
    }

    const targetRec = $app.findRecordById('users', targetUserId)
    const targetName = targetRec.getString('name')
    const targetEmail = targetRec.getString('email') || targetRec.getString('username')

    $app.delete(targetRec)

    // Registrar auditoria
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'recusar_acesso')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Solicitação de acesso recusada e excluída para ' + targetName + ' (' + targetEmail + ')',
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      success: true,
      message: 'Solicitação de acesso recusada e removida.',
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao recusar solicitação' })
  }
})

// Endpoint seguro para geração de link de convite por Administrador
routerAdd('POST', '/backend/v1/invites/create', (e) => {
  try {
    // Obter ou validar o usuário autenticado via e.auth ou via token no header Authorization / Cookie
    let authUser = e.auth
    if (!authUser) {
      let rawToken = ''
      const reqInfo = e.requestInfo() || {}
      const headers = reqInfo.headers || {}
      const authHeader =
        headers['authorization'] ||
        headers['Authorization'] ||
        (e.request && e.request.header ? e.request.header.get('Authorization') : '') ||
        ''

      if (authHeader) {
        if (authHeader.toLowerCase().startsWith('bearer ')) {
          rawToken = authHeader.substring(7).trim()
        } else {
          rawToken = authHeader.trim()
        }
      }

      // Se ainda não tiver token, verificar cookie pb_auth
      if (!rawToken && headers['cookie']) {
        const cookieStr = headers['cookie'] || ''
        const match = cookieStr.match(/pb_auth=([^;]+)/)
        if (match && match[1]) {
          try {
            const parsed = JSON.parse(decodeURIComponent(match[1]))
            if (parsed && parsed.token) rawToken = parsed.token
          } catch (_) {
            rawToken = match[1]
          }
        }
      }

      if (rawToken) {
        try {
          authUser = $app.findAuthRecordByToken(rawToken, 'auth')
        } catch (_) {
          try {
            authUser = $app.findAuthRecordByToken(rawToken)
          } catch (_) {}
        }
      }
    }

    if (!authUser) {
      return e.unauthorizedError('The request requires valid record authorization token.')
    }

    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem gerar links de convite')
    }

    const body = e.requestInfo().body || {}
    const role = body.role === 'Administrador' ? 'Administrador' : 'Operador'
    const diasValidade =
      body.diasValidade && Number(body.diasValidade) > 0 ? Number(body.diasValidade) : 7
    const permissoes = role === 'Administrador' ? null : body.permissoes || null
    const token = body.token || $security.randomString(32)

    const expDate = new Date(Date.now() + diasValidade * 24 * 60 * 60 * 1000)
    const expiresAtIso = expDate.toISOString()

    const invitesCol = $app.findCollectionByNameOrId('user_invites')
    const rec = new Record(invitesCol)
    rec.set('token', token)
    rec.set('role', role)
    rec.set('status', 'pendente')
    rec.set('expires_at', expiresAtIso)
    rec.set('criado_por', authUser.id)
    rec.set('criado_por_nome', authUser.getString('name') || 'Administrador')
    rec.set('criado_por_email', authUser.getString('email') || '')
    if (permissoes) {
      rec.set('permissoes', permissoes)
    }

    $app.save(rec)

    // Registrar auditoria
    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'Geração de Link de Convite')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'Convite gerado (' +
          token.substring(0, 8) +
          '...) para perfil ' +
          role +
          '. Validade: ' +
          diasValidade +
          ' dias.',
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      id: rec.id,
      token: rec.getString('token'),
      role: rec.getString('role'),
      status: rec.getString('status'),
      expires_at: rec.getString('expires_at'),
      criado_por: rec.getString('criado_por'),
      criado_por_nome: rec.getString('criado_por_nome'),
      criado_por_email: rec.getString('criado_por_email'),
      permissoes: rec.get('permissoes'),
      created: rec.getString('created'),
      updated: rec.getString('updated'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao gerar link de convite' })
  }
})
// Endpoint público para consultar o status de um convite
routerAdd('GET', '/backend/v1/invites/info', (e) => {
  try {
    const query = e.requestInfo().query || {}
    const token = (query.token || '').trim()

    if (!token) {
      return e.json(400, { error: 'Token não fornecido' })
    }

    let invite
    try {
      invite = $app.findFirstRecordByData('user_invites', 'token', token)
    } catch (_) {
      return e.json(404, { error: 'Convite não encontrado ou inválido' })
    }

    const status = invite.getString('status')
    const expiresAtStr = invite.getString('expires_at')
    let isExpired = false
    if (expiresAtStr) {
      const expDate = new Date(expiresAtStr.replace(' ', 'T') + 'Z')
      if (expDate.getTime() < Date.now()) {
        isExpired = true
      }
    }

    let computedStatus = status
    if (status === 'pendente' && isExpired) {
      computedStatus = 'vencido'
    }

    return e.json(200, {
      id: invite.id,
      role: invite.getString('role'),
      status: computedStatus,
      email: invite.getString('email'),
      criado_por_nome: invite.getString('criado_por_nome'),
      created: invite.getString('created'),
      expires_at: expiresAtStr,
      permissoes: invite.get('permissoes'),
      is_valid: computedStatus === 'pendente',
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao consultar convite' })
  }
})

// Endpoint público para aceitar convite e criar o usuário de forma atômica
// Cadastro pela pessoa: quem abre o link informa nome completo, e-mail e senha.
// O acesso nasce com ativo = false e aprovacao_pendente = true.
routerAdd('POST', '/backend/v1/invites/accept', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const name = (body.name || '').trim()
    const rawEmail = (body.email || '').trim().toLowerCase()
    const password = body.password || ''

    if (!token) {
      return e.badRequestError('Token do convite é obrigatório')
    }
    if (!name) {
      return e.badRequestError('Nome completo é obrigatório')
    }
    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      return e.badRequestError('E-mail corporativo ou pessoal válido é obrigatório')
    }
    if (!password || password.length < 6) {
      return e.badRequestError('A senha deve ter no mínimo 6 caracteres')
    }

    // Buscar o convite
    let invite
    try {
      invite = $app.findFirstRecordByData('user_invites', 'token', token)
    } catch (_) {
      return e.badRequestError('Convite não encontrado ou inválido')
    }

    const currentStatus = invite.getString('status')
    if (currentStatus === 'aceito') {
      return e.badRequestError('Este convite já foi utilizado para criar uma conta.')
    }
    if (currentStatus === 'revogado') {
      return e.badRequestError('Este convite foi revogado pela administração.')
    }

    // Checar expiração
    const expiresAtStr = invite.getString('expires_at')
    if (expiresAtStr) {
      const expDate = new Date(expiresAtStr.replace(' ', 'T') + 'Z')
      if (expDate.getTime() < Date.now()) {
        return e.badRequestError('Este convite expirou o prazo limite de validade.')
      }
    }

    // Utiliza o e-mail informado pela pessoa no aceite como e-mail real da conta
    const finalEmail = rawEmail

    // Validar unicidade do e-mail no sistema
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', finalEmail)
      return e.badRequestError('Já existe um usuário cadastrado com o e-mail ' + finalEmail)
    } catch (_) {
      // E-mail livre, prosseguir
    }

    const role = invite.getString('role') || 'Operador'
    const permissoes = invite.get('permissoes') || null
    const conviteCreated = invite.getString('created') || ''
    const nowIso = new Date().toISOString()

    let createdUser
    $app.runInTransaction((txApp) => {
      // 1. Criar novo usuário no estado: ativo = false, aprovacao_pendente = true
      const usersCol = txApp.findCollectionByNameOrId('_pb_users_auth_')
      const newRec = new Record(usersCol)
      newRec.setEmail(finalEmail)
      newRec.setPassword(password)
      newRec.setVerified(true)
      newRec.set('name', name)
      newRec.set('role', role)
      newRec.set('ativo', false)
      newRec.set('aprovacao_pendente', true)
      newRec.set('convite_origem_token', token)
      if (conviteCreated) {
        newRec.set('convite_origem_data', conviteCreated)
      }
      newRec.set('data_solicitacao', nowIso)
      if (permissoes) {
        newRec.set('permissoes', permissoes)
      }
      txApp.save(newRec)
      createdUser = newRec

      // 2. Atualizar convite para aceito
      invite.set('status', 'aceito')
      invite.set('used_at', nowIso)
      invite.set('used_by', newRec.id)
      txApp.save(invite)

      // 3. Registrar auditoria
      try {
        const auditCol = txApp.findCollectionByNameOrId('audit_log')
        const auditRec = new Record(auditCol)
        auditRec.set('usuario', newRec.id)
        auditRec.set('usuario_email', finalEmail)
        auditRec.set('usuario_nome', name)
        auditRec.set('acao', 'Solicitação de Acesso (Convite)')
        auditRec.set('area', 'Gestão de Usuários')
        auditRec.set(
          'detalhe',
          'Usuário ' +
            name +
            ' concluiu cadastro via convite (' +
            token.substring(0, 8) +
            '...) com perfil ' +
            role +
            '. Aguardando liberação do administrador.',
        )
        txApp.save(auditRec)
      } catch (_) {}
    })

    return e.json(200, {
      success: true,
      message: 'Cadastro concluído! Seu acesso está aguardando aprovação do administrador.',
      userId: createdUser.id,
      name: createdUser.getString('name'),
      email: createdUser.getString('email'),
      role: createdUser.getString('role'),
      aprovacao_pendente: true,
      ativo: false,
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao processar criação de conta via convite' })
  }
})
