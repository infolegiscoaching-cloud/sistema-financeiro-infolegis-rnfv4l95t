// Endpoint seguro para criação e gestão de usuários por administradores
// Rotas disponíveis:
// POST /backend/v1/users/create — cadastra usuário com nome, e-mail, senha inicial, role, status e permissoes
// POST /backend/v1/users/reset-password — redefine a senha de um usuário
// POST /backend/v1/users/approve — libera acesso de um usuário pendente de aprovação (compatibilidade)
// POST /backend/v1/users/reject — rejeita/exclui uma solicitação pendente de aprovação (compatibilidade)
// POST /backend/v1/invites/create — gera convite com e-mail, security_code, token único, validade e permissões JSON e envia e-mail
// POST /backend/v1/invites/resend-email — reenvia e-mail de convite pendente com link e código
// GET /backend/v1/invites/info — consulta status de convite por token (retorna perfil, email mascarado/completo, validade)
// POST /backend/v1/invites/accept — aceita convite validando código de segurança + e-mail + nome + senha, criando o acesso diretamente

// 1. POST /backend/v1/users/create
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

// 2. POST /backend/v1/users/reset-password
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

// 3. POST /backend/v1/users/approve (mantido para compatibilidade se houver resquício)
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
          ' (' +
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

// 4. POST /backend/v1/users/reject (mantido para compatibilidade)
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

// 5. POST /backend/v1/invites/create — Cria convite vinculado a e-mail, gera security_code, envia e-mail
routerAdd('POST', '/backend/v1/invites/create', (e) => {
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
        if (authHeader.toLowerCase().startsWith('bearer ')) {
          rawToken = authHeader.substring(7).trim()
        } else {
          rawToken = authHeader.trim()
        }
      }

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
    const rawEmail = (body.email || '').trim().toLowerCase()
    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      return e.badRequestError('O e-mail do destinatário é obrigatório e deve ser válido.')
    }

    // Verificar se já existe usuário cadastrado com este e-mail
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', rawEmail)
      return e.badRequestError('Já existe um usuário cadastrado com o e-mail ' + rawEmail)
    } catch (_) {}

    const role = body.role === 'Administrador' ? 'Administrador' : 'Operador'
    const diasValidade =
      body.diasValidade && Number(body.diasValidade) > 0 ? Number(body.diasValidade) : 7
    const permissoes = role === 'Administrador' ? null : body.permissoes || null
    const token = body.token || $security.randomString(32)

    // Gerar código de segurança de 6 dígitos numéricos legíveis (ex.: 481920)
    // Usando caracteres claros
    const chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'
    let securityCode = ''
    const randStr = $security.randomString(16).toUpperCase()
    for (let i = 0; i < randStr.length && securityCode.length < 6; i++) {
      const c = randStr.charAt(i)
      if (chars.indexOf(c) !== -1) {
        securityCode += c
      }
    }
    if (securityCode.length < 6) {
      securityCode = (securityCode + '7K9M3P').substring(0, 6)
    }

    const expDate = new Date(Date.now() + diasValidade * 24 * 60 * 60 * 1000)
    const expiresAtIso = expDate.toISOString()

    const invitesCol = $app.findCollectionByNameOrId('user_invites')
    const rec = new Record(invitesCol)
    rec.set('token', token)
    rec.set('email', rawEmail)
    rec.set('security_code', securityCode)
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

    // Base URL do app para o link de convite
    const appOrigin = (body.appOrigin || '').trim() || $os.getenv('SITE_URL') || ''
    const inviteUrl = appOrigin
      ? appOrigin.replace(/\/$/, '') + '/convite/' + token
      : '/convite/' + token

    // Disparar envio de e-mail transacional
    let emailEnviado = false
    let emailErro = ''

    try {
      const senderAddress = $app.settings().meta.senderAddress || 'suporte@infolegis.com.br'
      const senderName = $app.settings().meta.senderName || 'Sistema Financeiro Infolegis'

      const htmlBody = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Convite de Acesso - Infolegis</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f5f7fb; margin: 0; padding: 24px; color: #1e293b;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="background-color: #0F4C81; padding: 28px 32px; text-align: left;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">Sistema Financeiro Infolegis</h1>
        <p style="color: #93c5fd; margin: 6px 0 0 0; font-size: 13px;">Sidrolândia - MS</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0F4C81; font-size: 18px; margin-top: 0; margin-bottom: 12px;">Você foi convidado para acessar o sistema!</h2>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 16px;">
          Olá! Foi gerado um convite oficial para você criar seu acesso com o perfil <strong>${role}</strong> no Sistema Financeiro Infolegis.
        </p>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 24px;">
          Para ativar sua conta, abra o link de convite e informe o código de segurança abaixo junto com seu nome completo e a senha de sua escolha.
        </p>

        <!-- Caixa de Destaque com Código -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0fdf4; border: 2px dashed #16a34a; border-radius: 8px; margin-bottom: 24px;">
          <tr>
            <td style="padding: 20px; text-align: center;">
              <span style="font-size: 12px; font-weight: 600; color: #166534; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 6px;">Seu Código de Segurança</span>
              <span style="font-family: monospace; font-size: 28px; font-weight: 700; color: #0F4C81; letter-spacing: 4px; display: inline-block;">${securityCode}</span>
            </td>
          </tr>
        </table>

        <!-- Botão de Ação -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
          <tr>
            <td align="center">
              <a href="${inviteUrl}" style="background-color: #0F4C81; color: #ffffff; text-decoration: none; padding: 14px 28px; font-size: 15px; font-weight: 600; border-radius: 6px; display: inline-block;">
                Acessar Link e Criar Minha Conta &rarr;
              </a>
            </td>
          </tr>
        </table>

        <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-bottom: 16px;">
          Caso o botão acima não abra, copie e cole este link em seu navegador:<br>
          <a href="${inviteUrl}" style="color: #0F4C81; word-break: break-all;">${inviteUrl}</a>
        </p>

        <div style="background-color: #f8fafc; border-left: 4px solid #0F4C81; padding: 12px; margin-top: 24px; font-size: 12px; color: #475569;">
          <strong>Atenção:</strong> Este convite é pessoal, de uso único e expira em <strong>${diasValidade} dias</strong>. O código deve ser inserido exatamente como mostrado acima para o e-mail <strong>${rawEmail}</strong>.
        </div>
      </td>
    </tr>
    <tr>
      <td style="background-color: #f1f5f9; padding: 16px 32px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #e2e8f0;">
        Infolegis Cursos &bull; Sidrolândia - MS &bull; Mensagem automática do Sistema Financeiro
      </td>
    </tr>
  </table>
</body>
</html>
      `

      const message = new MailerMessage({
        from: {
          address: senderAddress,
          name: senderName,
        },
        to: [{ address: rawEmail }],
        subject: 'Convite de Acesso — Sistema Financeiro Infolegis (Código: ' + securityCode + ')',
        html: htmlBody,
      })

      $app.newMailClient().send(message)
      emailEnviado = true
    } catch (mailErr) {
      emailEnviado = false
      emailErro = mailErr.message || 'Falha no envio de e-mail'
      console.log('Falha ao enviar e-mail de convite: ' + emailErro)
    }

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
        'Convite gerado para ' +
          rawEmail +
          ' (código ' +
          securityCode +
          ') com perfil ' +
          role +
          '. Validade: ' +
          diasValidade +
          ' dias. ' +
          (emailEnviado
            ? 'E-mail enviado com sucesso.'
            : 'Aviso: envio de e-mail falhou (' + emailErro + ').'),
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      id: rec.id,
      token: rec.getString('token'),
      email: rec.getString('email'),
      security_code: rec.getString('security_code'),
      role: rec.getString('role'),
      status: rec.getString('status'),
      expires_at: rec.getString('expires_at'),
      criado_por: rec.getString('criado_por'),
      criado_por_nome: rec.getString('criado_por_nome'),
      criado_por_email: rec.getString('criado_por_email'),
      permissoes: rec.get('permissoes'),
      created: rec.getString('created'),
      updated: rec.getString('updated'),
      email_enviado: emailEnviado,
      email_erro: emailErro || null,
      invite_url: inviteUrl,
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao gerar link de convite' })
  }
})

// 6. POST /backend/v1/invites/resend-email — Reenvia e-mail do convite pendente
routerAdd('POST', '/backend/v1/invites/resend-email', (e) => {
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

    if (!authUser) {
      return e.unauthorizedError('The request requires valid record authorization token.')
    }

    const requestorRole = authUser.getString('role')
    if (requestorRole !== 'Administrador') {
      return e.forbiddenError('Apenas administradores podem reenviar convites')
    }

    const body = e.requestInfo().body || {}
    const inviteId = (body.id || body.inviteId || '').trim()
    const token = (body.token || '').trim()

    let invite
    if (inviteId) {
      invite = $app.findRecordById('user_invites', inviteId)
    } else if (token) {
      invite = $app.findFirstRecordByData('user_invites', 'token', token)
    } else {
      return e.badRequestError('ID ou token do convite é obrigatório')
    }

    const status = invite.getString('status')
    if (status !== 'pendente') {
      return e.badRequestError('Apenas convites com status pendente podem ter o e-mail reenviado')
    }

    const expiresAtStr = invite.getString('expires_at')
    if (expiresAtStr) {
      const expDate = new Date(expiresAtStr.replace(' ', 'T') + 'Z')
      if (expDate.getTime() < Date.now()) {
        return e.badRequestError('Este convite expirou. Gere um novo convite.')
      }
    }

    const email = invite.getString('email')
    if (!email) {
      return e.badRequestError('Este convite não possui e-mail registrado para reenvio')
    }

    let securityCode = invite.getString('security_code')
    if (!securityCode) {
      // Gerar código caso seja convite legado
      securityCode = $security.randomString(6).toUpperCase()
      invite.set('security_code', securityCode)
      $app.save(invite)
    }

    const role = invite.getString('role') || 'Operador'
    const appOrigin = (body.appOrigin || '').trim() || $os.getenv('SITE_URL') || ''
    const inviteUrl = appOrigin
      ? appOrigin.replace(/\/$/, '') + '/convite/' + invite.getString('token')
      : '/convite/' + invite.getString('token')

    const senderAddress = $app.settings().meta.senderAddress || 'suporte@infolegis.com.br'
    const senderName = $app.settings().meta.senderName || 'Sistema Financeiro Infolegis'

    const htmlBody = `
<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Reenvio de Convite - Infolegis</title>
</head>
<body style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f5f7fb; margin: 0; padding: 24px; color: #1e293b;">
  <table width="100%" border="0" cellspacing="0" cellpadding="0" style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 12px; overflow: hidden; border: 1px solid #e2e8f0; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05);">
    <tr>
      <td style="background-color: #0F4C81; padding: 28px 32px; text-align: left;">
        <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 700; letter-spacing: -0.5px;">Sistema Financeiro Infolegis</h1>
        <p style="color: #93c5fd; margin: 6px 0 0 0; font-size: 13px;">Sidrolândia - MS</p>
      </td>
    </tr>
    <tr>
      <td style="padding: 32px;">
        <h2 style="color: #0F4C81; font-size: 18px; margin-top: 0; margin-bottom: 12px;">Reenvio de Convite de Acesso</h2>
        <p style="font-size: 14px; line-height: 1.6; color: #334155; margin-bottom: 16px;">
          Lembrete: você possui um convite pendente para ativar seu acesso ao Sistema Financeiro Infolegis com o perfil <strong>${role}</strong>.
        </p>

        <!-- Caixa de Destaque com Código -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="background-color: #f0fdf4; border: 2px dashed #16a34a; border-radius: 8px; margin-bottom: 24px;">
          <tr>
            <td style="padding: 20px; text-align: center;">
              <span style="font-size: 12px; font-weight: 600; color: #166534; text-transform: uppercase; letter-spacing: 1px; display: block; margin-bottom: 6px;">Seu Código de Segurança</span>
              <span style="font-family: monospace; font-size: 28px; font-weight: 700; color: #0F4C81; letter-spacing: 4px; display: inline-block;">${securityCode}</span>
            </td>
          </tr>
        </table>

        <!-- Botão de Ação -->
        <table width="100%" border="0" cellspacing="0" cellpadding="0" style="margin-bottom: 24px;">
          <tr>
            <td align="center">
              <a href="${inviteUrl}" style="background-color: #0F4C81; color: #ffffff; text-decoration: none; padding: 14px 28px; font-size: 15px; font-weight: 600; border-radius: 6px; display: inline-block;">
                Acessar Link e Criar Minha Conta &rarr;
              </a>
            </td>
          </tr>
        </table>

        <p style="font-size: 12px; color: #64748b; line-height: 1.5; margin-bottom: 16px;">
          Link direto: <a href="${inviteUrl}" style="color: #0F4C81; word-break: break-all;">${inviteUrl}</a>
        </p>
      </td>
    </tr>
  </table>
</body>
</html>
    `

    const message = new MailerMessage({
      from: {
        address: senderAddress,
        name: senderName,
      },
      to: [{ address: email }],
      subject: 'Reenvio de Convite de Acesso — Infolegis (Código: ' + securityCode + ')',
      html: htmlBody,
    })

    $app.newMailClient().send(message)

    try {
      const auditCol = $app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario', authUser.id)
      auditRec.set('usuario_email', authUser.getString('email'))
      auditRec.set('usuario_nome', authUser.getString('name'))
      auditRec.set('acao', 'Reenvio de E-mail de Convite')
      auditRec.set('area', 'Gestão de Usuários')
      auditRec.set(
        'detalhe',
        'E-mail de convite reenviado com sucesso para ' + email + ' (código ' + securityCode + ').',
      )
      $app.save(auditRec)
    } catch (_) {}

    return e.json(200, {
      success: true,
      message: 'E-mail de convite reenviado com sucesso para ' + email,
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao reenviar e-mail de convite' })
  }
})

// 7. GET /backend/v1/invites/info — Consulta pública das informações do convite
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

// 8. POST /backend/v1/invites/accept — Valida código + e-mail + nome + senha e CRIA O USUÁRIO ATIVO DIRETAMENTE
routerAdd('POST', '/backend/v1/invites/accept', (e) => {
  try {
    const body = e.requestInfo().body || {}
    const token = (body.token || '').trim()
    const securityCodeInput = (body.security_code || body.securityCode || '').trim().toUpperCase()
    const rawEmail = (body.email || '').trim().toLowerCase()
    const name = (body.name || '').trim()
    const password = body.password || ''

    if (!token) {
      return e.badRequestError('Token do convite é obrigatório')
    }
    if (!securityCodeInput) {
      return e.badRequestError('Código de segurança é obrigatório')
    }
    if (!rawEmail || !rawEmail.includes('@') || !rawEmail.includes('.')) {
      return e.badRequestError('E-mail válido é obrigatório')
    }
    if (!name) {
      return e.badRequestError('Nome completo é obrigatório')
    }
    if (!password || password.length < 6) {
      return e.badRequestError('A senha deve ter no mínimo 6 caracteres')
    }

    // Buscar o convite
    let invite
    try {
      invite = $app.findFirstRecordByData('user_invites', 'token', token)
    } catch (_) {
      return e.badRequestError('Convite não encontrado ou inválido.')
    }

    const currentStatus = invite.getString('status')
    if (currentStatus === 'aceito') {
      return e.badRequestError('Convite já utilizado')
    }
    if (currentStatus === 'revogado') {
      return e.badRequestError('Este convite foi revogado pela administração.')
    }

    // Checar expiração
    const expiresAtStr = invite.getString('expires_at')
    if (expiresAtStr) {
      const expDate = new Date(expiresAtStr.replace(' ', 'T') + 'Z')
      if (expDate.getTime() < Date.now()) {
        return e.badRequestError('Convite expirado')
      }
    }

    // 1. Validar e-mail do convite
    const inviteEmail = (invite.getString('email') || '').trim().toLowerCase()
    if (inviteEmail && inviteEmail !== rawEmail) {
      return e.badRequestError('Este e-mail não corresponde ao convite')
    }

    // 2. Validar código de segurança (se o convite tiver gravado)
    const storedCode = (invite.getString('security_code') || '').trim().toUpperCase()
    if (storedCode && storedCode !== securityCodeInput) {
      return e.badRequestError('Código de segurança inválido')
    }

    // 3. Validar se o e-mail já não está em uso por outro usuário
    try {
      $app.findAuthRecordByEmail('_pb_users_auth_', rawEmail)
      return e.badRequestError('Já existe um usuário cadastrado com o e-mail ' + rawEmail)
    } catch (_) {
      // E-mail livre, prosseguir
    }

    const role = invite.getString('role') || 'Operador'
    const permissoes = invite.get('permissoes') || null
    const conviteCreated = invite.getString('created') || ''
    const nowIso = new Date().toISOString()

    let createdUser
    $app.runInTransaction((txApp) => {
      // Criar usuário ATIVO imediatamente (sem necessidade de liberação manual, pois o e-mail e código já foram conferidos)
      const usersCol = txApp.findCollectionByNameOrId('_pb_users_auth_')
      const newRec = new Record(usersCol)
      newRec.setEmail(rawEmail)
      newRec.setPassword(password)
      newRec.setVerified(true)
      newRec.set('name', name)
      newRec.set('role', role)
      newRec.set('ativo', true)
      newRec.set('aprovacao_pendente', false)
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

      // Atualizar convite para 'aceito' com used_at e used_by
      invite.set('status', 'aceito')
      invite.set('used_at', nowIso)
      invite.set('used_by', newRec.id)
      if (!invite.getString('email')) {
        invite.set('email', rawEmail)
      }
      txApp.save(invite)

      // Registrar auditoria
      try {
        const auditCol = txApp.findCollectionByNameOrId('audit_log')
        const auditRec = new Record(auditCol)
        auditRec.set('usuario', newRec.id)
        auditRec.set('usuario_email', rawEmail)
        auditRec.set('usuario_nome', name)
        auditRec.set('acao', 'Aceite de Convite por Código')
        auditRec.set('area', 'Gestão de Usuários')
        auditRec.set(
          'detalhe',
          'Usuário ' +
            name +
            ' (' +
            rawEmail +
            ') ativou o acesso via código de segurança do convite com perfil ' +
            role +
            '. Conta criada e ativa.',
        )
        txApp.save(auditRec)
      } catch (_) {}
    })

    return e.json(200, {
      success: true,
      message: 'Acesso criado com sucesso! Você já pode entrar no sistema.',
      userId: createdUser.id,
      name: createdUser.getString('name'),
      email: createdUser.getString('email'),
      role: createdUser.getString('role'),
      aprovacao_pendente: false,
      ativo: true,
    })
  } catch (err) {
    return e.json(400, { error: err.message || 'Erro ao processar criação de conta via convite' })
  }
})
