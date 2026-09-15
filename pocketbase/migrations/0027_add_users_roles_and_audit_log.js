migrate(
  (app) => {
    // 1. Atualizar a coleção users com perfil (role), ativo (status) e permissoes (JSON)
    const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')

    if (!usersCol.fields.getByName('role')) {
      usersCol.fields.add(
        new SelectField({
          name: 'role',
          required: false,
          values: ['Administrador', 'Operador'],
          maxSelect: 1,
        }),
      )
    }

    if (!usersCol.fields.getByName('ativo')) {
      // BoolField não deve ser required para permitir false
      usersCol.fields.add(
        new BoolField({
          name: 'ativo',
          required: false,
        }),
      )
    }

    if (!usersCol.fields.getByName('permissoes')) {
      usersCol.fields.add(
        new JSONField({
          name: 'permissoes',
          required: false,
        }),
      )
    }

    // Regras de acesso da coleção users:
    // Qualquer usuário autenticado pode listar e visualizar os usuários
    // Criação/edição/deleção permitida para autenticados (com validação estrita nos hooks para admins)
    usersCol.listRule = "@request.auth.id != ''"
    usersCol.viewRule = "@request.auth.id != ''"
    usersCol.createRule = "@request.auth.id != ''"
    usersCol.updateRule = "@request.auth.id != ''"
    usersCol.deleteRule = "@request.auth.id != ''"

    app.save(usersCol)

    // Garantir que a conta infolegis.coaching@gmail.com seja Administrador e ativa
    try {
      const adminRecord = app.findAuthRecordByEmail(
        '_pb_users_auth_',
        'infolegis.coaching@gmail.com',
      )
      adminRecord.set('role', 'Administrador')
      adminRecord.set('ativo', true)
      app.save(adminRecord)
    } catch (_) {}

    // 2. Criar coleção audit_log para registro persistente de auditoria
    try {
      app.findCollectionByNameOrId('audit_log')
    } catch (_) {
      const auditLogCol = new Collection({
        name: 'audit_log',
        type: 'base',
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: null, // Proibido excluir registros de auditoria diretamente via REST
        fields: [
          {
            name: 'usuario',
            type: 'relation',
            required: false,
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
          },
          { name: 'usuario_email', type: 'text', required: false },
          { name: 'usuario_nome', type: 'text', required: false },
          { name: 'acao', type: 'text', required: true },
          { name: 'area', type: 'text', required: true },
          { name: 'detalhe', type: 'text', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE INDEX idx_audit_log_created ON audit_log (created DESC)',
          'CREATE INDEX idx_audit_log_usuario ON audit_log (usuario)',
          'CREATE INDEX idx_audit_log_area ON audit_log (area)',
        ],
      })
      app.save(auditLogCol)
    }
  },
  (app) => {
    try {
      const auditLog = app.findCollectionByNameOrId('audit_log')
      app.delete(auditLog)
    } catch (_) {}

    try {
      const usersCol = app.findCollectionByNameOrId('_pb_users_auth_')
      if (usersCol.fields.getByName('role')) usersCol.fields.removeByName('role')
      if (usersCol.fields.getByName('ativo')) usersCol.fields.removeByName('ativo')
      if (usersCol.fields.getByName('permissoes')) usersCol.fields.removeByName('permissoes')
      app.save(usersCol)
    } catch (_) {}
  },
)
