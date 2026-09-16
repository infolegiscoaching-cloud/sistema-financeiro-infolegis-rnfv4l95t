migrate(
  (app) => {
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    // 1. Campo booleano de aprovação pendente (para novos usuários criados via link de convite)
    // BoolField nunca deve ser required no PocketBase para permitir false
    if (!usersCol.fields.getByName('aprovacao_pendente')) {
      usersCol.fields.add(
        new BoolField({
          name: 'aprovacao_pendente',
          required: false,
        }),
      )
    }

    // 2. Token ou identificador do convite de origem usado
    if (!usersCol.fields.getByName('convite_origem_token')) {
      usersCol.fields.add(
        new TextField({
          name: 'convite_origem_token',
          required: false,
        }),
      )
    }

    // 3. Data de criação do convite de origem para referência no alerta
    if (!usersCol.fields.getByName('convite_origem_data')) {
      usersCol.fields.add(
        new DateField({
          name: 'convite_origem_data',
          required: false,
        }),
      )
    }

    // 4. Data da solicitação de acesso
    if (!usersCol.fields.getByName('data_solicitacao')) {
      usersCol.fields.add(
        new DateField({
          name: 'data_solicitacao',
          required: false,
        }),
      )
    }

    // 5. Garantir que os campos de indexação existam se necessário
    usersCol.addIndex('idx_users_aprovacao_pendente', false, 'aprovacao_pendente', '')

    app.save(usersCol)

    // Garantir que os usuários existentes NÃO fiquem com aprovacao_pendente = true
    try {
      app
        .db()
        .newQuery('UPDATE users SET aprovacao_pendente = 0 WHERE aprovacao_pendente IS NULL')
        .execute()
    } catch (_) {}

    // Garantir que a coleção user_invites tenha email opcional (já era required: false no 0028, mas garantir)
    try {
      const invitesCol = app.findCollectionByNameOrId('user_invites')
      const emailField = invitesCol.fields.getByName('email')
      if (emailField) {
        emailField.required = false
      }
      app.save(invitesCol)
    } catch (_) {}
  },
  (app) => {
    try {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      if (usersCol.fields.getByName('aprovacao_pendente')) {
        usersCol.fields.removeByName('aprovacao_pendente')
      }
      if (usersCol.fields.getByName('convite_origem_token')) {
        usersCol.fields.removeByName('convite_origem_token')
      }
      if (usersCol.fields.getByName('convite_origem_data')) {
        usersCol.fields.removeByName('convite_origem_data')
      }
      if (usersCol.fields.getByName('data_solicitacao')) {
        usersCol.fields.removeByName('data_solicitacao')
      }
      try {
        usersCol.removeIndex('idx_users_aprovacao_pendente')
      } catch (_) {}
      app.save(usersCol)
    } catch (_) {}
  },
)
