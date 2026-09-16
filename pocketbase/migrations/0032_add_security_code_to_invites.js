migrate(
  (app) => {
    const invitesCol = app.findCollectionByNameOrId('user_invites')

    // 1. Garantir campo security_code (text, opcional no banco para compatibilidade e não falhar, mas obrigatório no fluxo)
    const securityCodeField = invitesCol.fields.getByName('security_code')
    if (securityCodeField) {
      securityCodeField.required = false
    } else {
      invitesCol.fields.add(
        new TextField({
          name: 'security_code',
          required: false,
        }),
      )
    }

    // 2. Garantir campo email (text, opcional no banco para nunca reproduzir erro "Failed to create record")
    const emailField = invitesCol.fields.getByName('email')
    if (emailField) {
      emailField.required = false
    } else {
      invitesCol.fields.add(
        new TextField({
          name: 'email',
          required: false,
        }),
      )
    }

    // 3. Índice em security_code
    invitesCol.addIndex('idx_user_invites_security_code', false, 'security_code', '')

    app.save(invitesCol)
  },
  (app) => {
    try {
      const invitesCol = app.findCollectionByNameOrId('user_invites')
      invitesCol.removeIndex('idx_user_invites_security_code')
      if (invitesCol.fields.getByName('security_code')) {
        invitesCol.fields.removeByName('security_code')
      }
      app.save(invitesCol)
    } catch (_) {}
  },
)
