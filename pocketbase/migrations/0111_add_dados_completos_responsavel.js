/// <reference lib="dom" />
/**
 * 0111 — Diferenciação aluno x responsável financeiro (contratante).
 *
 * A coleção `alunos` (matrículas) já possui `menor_ou_dependente`,
 * `nome_responsavel`, `cpf_responsavel` e `rg_responsavel`.
 * Esta migração adiciona idempotentemente os campos completos do responsável
 * financeiro/contratante (identidade, contato e endereço), sem tocar nos
 * registros existentes (todas as matrículas atuais continuam válidas:
 * sem responsável preenchido = o próprio aluno é o contratante).
 */
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('alunos')
    const campos = [
      { name: 'rg_responsavel', type: 'text' },
      { name: 'orgao_expedidor_responsavel', type: 'text' },
      { name: 'uf_orgao_responsavel', type: 'text' },
      { name: 'telefone_responsavel', type: 'text' },
      { name: 'whatsapp_responsavel', type: 'text' },
      { name: 'email_responsavel', type: 'text' },
      { name: 'endereco_responsavel', type: 'text' },
    ]
    for (const c of campos) {
      if (!col.fields.getByName(c.name)) {
        col.fields.add(new TextField({ name: c.name }))
      }
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('alunos')
    for (const name of [
      'rg_responsavel',
      'orgao_expedidor_responsavel',
      'uf_orgao_responsavel',
      'telefone_responsavel',
      'whatsapp_responsavel',
      'email_responsavel',
      'endereco_responsavel',
    ]) {
      const f = col.fields.getByName(name)
      if (f) {
        col.fields.remove(f)
      }
    }
    app.save(col)
  },
)
