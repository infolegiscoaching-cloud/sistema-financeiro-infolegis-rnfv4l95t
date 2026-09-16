migrate(
  (app) => {
    // Limpar usuário de teste
    try {
      const user = app.findFirstRecordByData('users', 'email', 'teste@gmail.com')
      app.delete(user)
    } catch (_) {}

    // Limpar logs de auditoria do teste
    try {
      app.db().newQuery("DELETE FROM audit_log WHERE usuario_email = 'teste@gmail.com'").execute()
    } catch (_) {}

    // Restaurar convite para status pendente
    try {
      const invite = app.findFirstRecordByData('user_invites', 'email', 'teste@gmail.com')
      invite.set('status', 'pendente')
      invite.set('used_at', '')
      invite.set('used_by', null)
      app.save(invite)
    } catch (_) {}
  },
  (app) => {},
)
