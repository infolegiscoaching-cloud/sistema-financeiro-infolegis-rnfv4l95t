migrate(
  (app) => {
    const invitesCol = app.findCollectionByNameOrId('user_invites')

    // 1. Garantir campo email (text, OPCIONAL, required: false)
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

    // 2. Garantir campo token (text, required: true)
    const tokenField = invitesCol.fields.getByName('token')
    if (tokenField) {
      tokenField.required = true
    } else {
      invitesCol.fields.add(
        new TextField({
          name: 'token',
          required: true,
        }),
      )
    }

    // 3. Garantir campo role (select, required: true, ['Administrador', 'Operador'])
    const roleField = invitesCol.fields.getByName('role')
    if (roleField) {
      roleField.required = true
      roleField.values = ['Administrador', 'Operador']
      roleField.maxSelect = 1
    } else {
      invitesCol.fields.add(
        new SelectField({
          name: 'role',
          required: true,
          values: ['Administrador', 'Operador'],
          maxSelect: 1,
        }),
      )
    }

    // 4. Garantir campo status (select, required: true, ['pendente', 'aceito', 'revogado'])
    const statusField = invitesCol.fields.getByName('status')
    if (statusField) {
      statusField.required = true
      statusField.values = ['pendente', 'aceito', 'revogado']
      statusField.maxSelect = 1
    } else {
      invitesCol.fields.add(
        new SelectField({
          name: 'status',
          required: true,
          values: ['pendente', 'aceito', 'revogado'],
          maxSelect: 1,
        }),
      )
    }

    // 5. Garantir campo permissoes (JSONField, required: false)
    const permissoesField = invitesCol.fields.getByName('permissoes')
    if (permissoesField) {
      if (permissoesField.type !== 'json') {
        invitesCol.fields.removeByName('permissoes')
        invitesCol.fields.add(
          new JSONField({
            name: 'permissoes',
            required: false,
          }),
        )
      } else {
        permissoesField.required = false
      }
    } else {
      invitesCol.fields.add(
        new JSONField({
          name: 'permissoes',
          required: false,
        }),
      )
    }

    // 6. Garantir criado_por (relation, required: false)
    const criadoPorField = invitesCol.fields.getByName('criado_por')
    if (criadoPorField) {
      criadoPorField.required = false
    } else {
      invitesCol.fields.add(
        new RelationField({
          name: 'criado_por',
          required: false,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
    }

    // 7. Garantir criado_por_nome e criado_por_email (text, required: false)
    const criadoPorNomeField = invitesCol.fields.getByName('criado_por_nome')
    if (criadoPorNomeField) {
      criadoPorNomeField.required = false
    } else {
      invitesCol.fields.add(
        new TextField({
          name: 'criado_por_nome',
          required: false,
        }),
      )
    }

    const criadoPorEmailField = invitesCol.fields.getByName('criado_por_email')
    if (criadoPorEmailField) {
      criadoPorEmailField.required = false
    } else {
      invitesCol.fields.add(
        new TextField({
          name: 'criado_por_email',
          required: false,
        }),
      )
    }

    // 8. Garantir expires_at (date, required: true)
    const expiresAtField = invitesCol.fields.getByName('expires_at')
    if (expiresAtField) {
      expiresAtField.required = true
    } else {
      invitesCol.fields.add(
        new DateField({
          name: 'expires_at',
          required: true,
        }),
      )
    }

    // 9. Garantir used_at e used_by (opcionais)
    const usedAtField = invitesCol.fields.getByName('used_at')
    if (usedAtField) {
      usedAtField.required = false
    } else {
      invitesCol.fields.add(
        new DateField({
          name: 'used_at',
          required: false,
        }),
      )
    }

    const usedByField = invitesCol.fields.getByName('used_by')
    if (usedByField) {
      usedByField.required = false
    } else {
      invitesCol.fields.add(
        new RelationField({
          name: 'used_by',
          required: false,
          collectionId: '_pb_users_auth_',
          cascadeDelete: false,
          maxSelect: 1,
        }),
      )
    }

    // 10. Garantir regras de API para autenticados
    invitesCol.listRule = "@request.auth.id != ''"
    invitesCol.viewRule = "@request.auth.id != ''"
    invitesCol.createRule = "@request.auth.id != ''"
    invitesCol.updateRule = "@request.auth.id != ''"
    invitesCol.deleteRule = "@request.auth.id != ''"

    // 11. Garantir índices
    invitesCol.addIndex('idx_user_invites_token', true, 'token', '')
    invitesCol.addIndex('idx_user_invites_status', false, 'status', '')
    invitesCol.addIndex('idx_user_invites_created', false, 'created', '')
    invitesCol.addIndex('idx_user_invites_expires', false, 'expires_at', '')

    app.save(invitesCol)

    // 12. Validação direta criando um registro de teste para garantir que o banco aceita
    // convite sem e-mail, com permissões JSON e autoriza inserção.
    try {
      const testToken = 'test_' + $security.randomString(16)
      const testRec = new Record(invitesCol)
      testRec.set('token', testToken)
      testRec.set('role', 'Operador')
      testRec.set('status', 'pendente')
      testRec.set('expires_at', new Date(Date.now() + 86400000).toISOString())
      testRec.set('permissoes', { dashboard: { consultar: true } })
      app.save(testRec)

      // Remover o registro de teste após validar com sucesso
      app.delete(testRec)
    } catch (testErr) {
      console.log('Aviso ao validar criação de teste user_invites: ' + testErr)
    }
  },
  (app) => {
    try {
      const invitesCol = app.findCollectionByNameOrId('user_invites')
      app.save(invitesCol)
    } catch (_) {}
  },
)
