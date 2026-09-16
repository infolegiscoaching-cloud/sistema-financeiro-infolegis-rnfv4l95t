// Endpoint seguro para criação e gestão de usuários por administradores
// Rotas disponíveis:
// POST /backend/v1/users/create — cadastra usuário com nome, e-mail, senha inicial, role, status e permissoes
// POST /backend/v1/users/reset-password — redefine a senha de um usuário
// GET /backend/v1/users/list — lista todos os usuários com dados completos

routerAdd(
  'POST',
  '/backend/v1/users/create',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) return e.unauthorizedError('Autenticação necessária')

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
        permissoes: newRec.get('permissoes'),
      })
    } catch (err) {
      return e.json(400, { error: err.message || 'Erro ao cadastrar usuário' })
    }
  },
  $apis.requireAuth(),
)

routerAdd(
  'POST',
  '/backend/v1/users/reset-password',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) return e.unauthorizedError('Autenticação necessária')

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
  },
  $apis.requireAuth(),
)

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
      expires_at: expiresAtStr,
      permissoes: invite.get('permissoes'),
      is_valid: computedStatus === 'pendente',
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao consultar convite' })
  }
})

// Endpoint público para aceitar convite e criar o usuário de forma atômica
routerAdd('POST', '/backend/v1/invites/accept', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const name = (body.name || '').trim()
    const email = (body.email || '').trim().toLowerCase()
    const password = body.password || ''

    if (!token) {
      return e.badRequestError('Token do convite é obrigatório')
    }
    if (!name) {
      return e.badRequestError('Nome completo é obrigatório')
    }
    if (!email || !email.includes('@')) {
      return e.badRequestError('E-mail corporativo válido é obrigatório')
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

    // Se o convite tinha e-mail pré-definido, validar se bate (opcional ou restritivo)
    const inviteEmail = (invite.getString('email') || '').trim().toLowerCase()
    if (inviteEmail && inviteEmail !== email) {
      return e.badRequestError(
        'Este convite foi gerado exclusivamente para o e-mail ' + inviteEmail,
      )
    }

    // Checar se já existe usuário cadastrado com esse e-mail
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', email)
      return e.badRequestError('Já existe um usuário cadastrado com este e-mail no sistema.')
    } catch (_) {
      // Ok, não existe
    }

    const role = invite.getString('role') || 'Operador'
    const permissoes = invite.get('permissoes') || null

    let createdUser
    $app.runInTransaction((txApp) => {
      // 1. Criar novo usuário
      const usersCol = txApp.findCollectionByNameOrId('_pb_users_auth_')
      const newRec = new Record(usersCol)
      newRec.setEmail(email)
      newRec.setPassword(password)
      newRec.setVerified(true)
      newRec.set('name', name)
      newRec.set('role', role)
      newRec.set('ativo', true)
      if (permissoes) {
        newRec.set('permissoes', permissoes)
      }
      txApp.save(newRec)
      createdUser = newRec

      // 2. Atualizar convite para aceito
      invite.set('status', 'aceito')
      const nowIso = new Date().toISOString()
      invite.set('used_at', nowIso)
      invite.set('used_by', newRec.id)
      txApp.save(invite)

      // 3. Registrar auditoria
      try {
        const auditCol = txApp.findCollectionByNameOrId('audit_log')
        const auditRec = new Record(auditCol)
        auditRec.set('usuario', newRec.id)
        auditRec.set('usuario_email', email)
        auditRec.set('usuario_nome', name)
        auditRec.set('acao', 'Aceite de Convite')
        auditRec.set('area', 'Gestão de Usuários')
        auditRec.set(
          'detalhe',
          'Usuário ' +
            email +
            ' (' +
            name +
            ') criou sua conta via convite (' +
            token.substring(0, 8) +
            '...) com perfil ' +
            role,
        )
        txApp.save(auditRec)
      } catch (_) {}
    })

    return e.json(200, {
      success: true,
      message: 'Conta criada com sucesso!',
      userId: createdUser.id,
      email: createdUser.getString('email'),
      name: createdUser.getString('name'),
      role: createdUser.getString('role'),
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao processar criação de conta via convite' })
  }
})
