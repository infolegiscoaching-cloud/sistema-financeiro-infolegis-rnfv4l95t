/// <reference lib="dom" />
/**
 * 0112 — Histórico de mudanças de condição aluno/responsável (contratante).
 *
 * Campo JSON `historico_condicao` na coleção `alunos` (matrículas), seguindo o
 * padrão de `historico_recebimentos` em `contas_receber` (JSON serializado).
 * Cada entrada:
 *   { data, de, para, contratante_anterior_nome, contratante_anterior_cpf,
 *     contratante_novo_nome, contratante_novo_cpf, usuario }
 * Aditiva e idempotente: não toca nos registros existentes.
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('alunos')
    if (!col.fields.getByName('historico_condicao')) {
      col.fields.add(new JSONField({ name: 'historico_condicao', maxSize: 2000000 }))
      app.save(col)
    }
  },
  (app) => {
    const col = app.findCollectionByNameOrId('alunos')
    const f = col.fields.getByName('historico_condicao')
    if (f) {
      col.fields.remove(f)
      app.save(col)
    }
  },
)
