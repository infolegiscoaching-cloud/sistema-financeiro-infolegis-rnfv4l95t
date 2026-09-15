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
