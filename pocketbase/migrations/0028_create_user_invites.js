migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('user_invites')
    } catch (_) {
      const invitesCol = new Collection({
        name: 'user_invites',
        type: 'base',
        // Acesso restrito a usuários autenticados para list/view/create/update/delete no painel admin
        // O aceite público usa o endpoint seguro /backend/v1/invites/accept
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          { name: 'token', type: 'text', required: true },
          { name: 'email', type: 'text', required: false },
          {
            name: 'role',
            type: 'select',
            required: true,
            values: ['Administrador', 'Operador'],
            maxSelect: 1,
          },
          { name: 'permissoes', type: 'json', required: false },
          {
            name: 'status',
            type: 'select',
            required: true,
            values: ['pendente', 'aceito', 'revogado'],
            maxSelect: 1,
          },
          {
            name: 'criado_por',
            type: 'relation',
            required: false,
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
          },
          { name: 'criado_por_nome', type: 'text', required: false },
          { name: 'criado_por_email', type: 'text', required: false },
          { name: 'expires_at', type: 'date', required: true },
          { name: 'used_at', type: 'date', required: false },
          {
            name: 'used_by',
            type: 'relation',
            required: false,
            collectionId: '_pb_users_auth_',
            cascadeDelete: false,
            maxSelect: 1,
          },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_user_invites_token ON user_invites (token)',
          'CREATE INDEX idx_user_invites_status ON user_invites (status)',
          'CREATE INDEX idx_user_invites_created ON user_invites (created DESC)',
          'CREATE INDEX idx_user_invites_expires ON user_invites (expires_at)',
        ],
      })
      app.save(invitesCol)
    }
  },
  (app) => {
    try {
      const invitesCol = app.findCollectionByNameOrId('user_invites')
      app.delete(invitesCol)
    } catch (_) {}
  },
)
