migrate(
  (app) => {
    try {
      app.findCollectionByNameOrId('assinaturas_documentos')
    } catch (_) {
      const col = new Collection({
        name: 'assinaturas_documentos',
        type: 'base',
        // Usuários autenticados no sistema podem listar, ver, criar, atualizar e deletar.
        // O acesso público (sem login) é feito através do endpoint dedicado /backend/v1/assinaturas/*
        // que valida o token único seguro.
        listRule: "@request.auth.id != ''",
        viewRule: "@request.auth.id != ''",
        createRule: "@request.auth.id != ''",
        updateRule: "@request.auth.id != ''",
        deleteRule: "@request.auth.id != ''",
        fields: [
          {
            name: 'matricula_id',
            type: 'relation',
            required: false,
            collectionId: app.findCollectionByNameOrId('alunos').id,
            cascadeDelete: false,
            maxSelect: 1,
          },
          {
            name: 'tipo_documento',
            type: 'select',
            required: true,
            values: ['ficha', 'contrato', 'termo', 'todos'],
            maxSelect: 1,
          },
          { name: 'titulo_documento', type: 'text', required: false },
          { name: 'token_unico', type: 'text', required: true },
          {
            name: 'status',
            type: 'select',
            required: true,
            values: ['enviado', 'pendente', 'assinado_aprovado', 'recusado'],
            maxSelect: 1,
          },
          { name: 'contratante_nome', type: 'text', required: true },
          { name: 'contratante_cpf', type: 'text', required: false },
          { name: 'contratante_telefone', type: 'text', required: false },
          { name: 'contratante_email', type: 'text', required: false },
          { name: 'html_documento', type: 'text', required: false },
          { name: 'assinatura_imagem', type: 'text', required: false },
          { name: 'assinatura_nome', type: 'text', required: false },
          { name: 'assinatura_modo', type: 'text', required: false }, // 'digitar' | 'desenhar' | 'upload'
          { name: 'assinatura_ip', type: 'text', required: false },
          { name: 'assinatura_user_agent', type: 'text', required: false },
          { name: 'assinado_em', type: 'date', required: false },
          { name: 'recusado_motivo', type: 'text', required: false },
          { name: 'recusado_em', type: 'date', required: false },
          { name: 'enviado_em', type: 'date', required: false },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: [
          'CREATE UNIQUE INDEX idx_assinaturas_token ON assinaturas_documentos (token_unico)',
          'CREATE INDEX idx_assinaturas_matricula ON assinaturas_documentos (matricula_id)',
          'CREATE INDEX idx_assinaturas_status ON assinaturas_documentos (status)',
          'CREATE INDEX idx_assinaturas_created ON assinaturas_documentos (created DESC)',
        ],
      })
      app.save(col)
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('assinaturas_documentos')
      app.delete(col)
    } catch (_) {}
  },
)
