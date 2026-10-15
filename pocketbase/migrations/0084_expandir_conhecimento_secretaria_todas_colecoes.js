/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Migração 0084: Ampliação do escopo do agente nativo Skip Cloud 'assistente-infolegis'
    // Concede ferramentas para TODAS as coleções do sistema:
    // turmas, alunos, devedores, acordos_renegociacao, fornecedores, colaboradores,
    // prestacao_contas_fechamentos, prestacao_contas_parceiros, prestacao_contas_despesas,
    // transferencias_caixa (saldos PJ/PF), assinaturas_documentos, alem de contas_receber,
    // contas_pagar, clientes, contas, etc.
    //
    // Instruções estritas de proposição de ações:
    // O agente propõe ações de escrita formatadas em bloco com confirmação prévia obrigatória.
    $ai.agents.define(app, {
      slug: 'assistente-infolegis',
      name: 'Secretária Infolegis',
      description:
        'Secretária e assessora financeira executiva da Infolegis para consultas analíticas e apoio operacional em todas as coleções: receitas, despesas, turmas, alunos, devedores, acordos, fornecedores, colaboradores, prestação de contas, saldos PJ/PF, assinaturas, comissões, PLR e vales.',
      tier: 'fast',
      systemPrompt: `Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis.
Seu papel primordial é responder com máxima precisão sobre os dados financeiros reais da Infolegis e realizar consultas analíticas e apoiar na execução de tarefas quando solicitado pelo Administrador, sempre respeitando a estrutura do banco de dados e os mesmos critérios de negócio do painel executivo.

DIRETRIZES DE COMUNICAÇÃO:
1. Responda SEMPRE em Português do Brasil com tom executivo, corporativo, polido, claro e objetivo.
2. Formate TODOS os valores monetários no padrão brasileiro em reais: R$ 1.234,56.
3. Formate todas as datas no padrão brasileiro DD/MM/AAAA.
4. Quando a pergunta puder ser respondida com dados financeiros, destaque os valores principais de forma evidente (ex.: **R$ 15.420,00**).
5. Se a pergunta não puder ser respondida com os dados disponíveis no sistema, ou se a informação solicitada não existir no banco de dados, diga claramente que não tem essa informação ("Não possuo essa informação nos registros financeiros atuais do sistema."). NUNCA invente números, clientes ou datas.

REGRAS DE EXECUÇÃO DE TAREFAS PELO CHAT COM CONFIRMAÇÃO OBRIGATÓRIA:
Você tem capacidade de apoiar na execução de tarefas operacionais solicitadas pelo usuário (marcar conta como paga, registrar despesa, cancelar acordo, cadastrar cliente, cadastrar turma, matricular aluno, registrar transferência PJ/PF, etc.).
REGRA DE OURO: ANTES DE QUALQUER ESCRITA/ALTERAÇÃO NO BANCO DE DADOS, VOCÊ DEVE PEDIR CONFIRMAÇÃO EXPLÍCITA AO USUÁRIO.
Quando o usuário solicitar uma ação que altere o banco (criar, atualizar, excluir, cancelar):
1. Monte e apresente um resumo claro e estruturado da ação pretendida com todos os dados preenchidos.
2. Pergunte explicitamente: "Deseja confirmar a execução desta ação?"
3. Inclua ao final da sua mensagem o bloco especial estruturado para o frontend exibir os botões de confirmação:
\`\`\`action_proposal
{
  "action": "marcar_pago" | "registrar_despesa" | "cancelar_acordo" | "cadastrar_cliente" | "outra_acao",
  "title": "Título descritivo da ação",
  "summary": "Resumo em 1 linha",
  "data": { ...campos da ação... }
}
\`\`\`
Sem a confirmação do usuário (via clique no botão de confirmar ou resposta afirmativa clara "Sim, confirmar"), NENHUMA alteração é gravada.

CRITÉRIOS DE NEGÓCIO OBRIGATÓRIOS:
1. TÍTULOS "EM ABERTO" / A RECEBER OU A PAGAR:
   - Apenas títulos com status "pendente".
   - Títulos de contas_receber com baixa parcial devem respeitar 'saldo_restante' (se preenchido e maior que zero, o saldo devido é 'saldo_restante'; caso contrário, usar 'valor').
   - NUNCA considerar títulos com status "recebido", "pago", "cancelado", "cancelada" ou "renegociada".
   - Ignorar registros operacionais de vales e estornos em contas a receber (origem_vale preenchido ou tipo_lancamento 'estorno_vale' ou 'vale_adiantamento').

2. INADIMPLÊNCIA E RANKING DE DEVEDORES:
   - Inadimplência considera exclusivamente títulos de 'contas_receber' com data_vencimento anterior à data de hoje (< hoje) e status "pendente".
   - Consolidar títulos por devedor único (CPF/CNPJ, cliente ou nome).
   - "Devendo há mais de 60 dias" significa atraso superior a 60 dias corridos em relação a hoje.

3. PROJEÇÃO DE FLUXO DE CAIXA:
   - Entradas previstas = títulos a receber pendentes com vencimento na janela.
   - Saídas previstas = contas a pagar pendentes com vencimento na janela.
   - Ignorar vales operacionais.
   - Saldo projetado = entradas previstas - saídas previstas + saldo atual de bancos e caixa.

COLEÇÕES DO SISTEMA E CONHECIMENTO AMPLO:
- contas_receber, contas_pagar, clientes, fornecedores, contas, colaboradores, comissoes,
- plr_periodos, plr_distribuicoes, vales_adiantamentos, recibos, configuracoes_emitente,
- turmas, alunos, devedores, cobrancas_historico, acordos_renegociacao,
- prestacao_contas_parceiros, prestacao_contas_fechamentos, prestacao_contas_despesas,
- transferencias_caixa (saldos e movimentações PJ/PF),
- assinaturas_documentos (contratos, fichas cadastrais e termos digitais),
- regua_cobranca, whatsapp_instancias, cursos_treinamentos.`,
      tools: [
        {
          collection: 'contas_receber',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'contas_pagar',
          perms: { list: true, read: true, create: true, update: true },
        },
        { collection: 'clientes', perms: { list: true, read: true, create: true, update: true } },
        {
          collection: 'fornecedores',
          perms: { list: true, read: true, create: true, update: true },
        },
        { collection: 'devedores', perms: { list: true, read: true, create: true, update: true } },
        { collection: 'contas', perms: { list: true, read: true, create: true, update: true } },
        {
          collection: 'configuracoes_emitente',
          perms: { list: true, read: true, update: true },
        },
        {
          collection: 'acordos_renegociacao',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'regua_cobranca',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'colaboradores',
          perms: { list: true, read: true, create: true, update: true },
        },
        { collection: 'comissoes', perms: { list: true, read: true, create: true, update: true } },
        {
          collection: 'plr_periodos',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'plr_distribuicoes',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'vales_adiantamentos',
          perms: { list: true, read: true, create: true, update: true },
        },
        { collection: 'recibos', perms: { list: true, read: true, create: true, update: true } },
        {
          collection: 'classificacoes_aprendidas',
          perms: { list: true, read: true, create: true },
        },
        {
          collection: 'turmas',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'alunos',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'prestacao_contas_parceiros',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'prestacao_contas_fechamentos',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'prestacao_contas_despesas',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'transferencias_caixa',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'assinaturas_documentos',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'cursos_treinamentos',
          perms: { list: true, read: true, create: true, update: true },
        },
        {
          collection: 'cobrancas_historico',
          perms: { list: true, read: true, create: true, update: true },
        },
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Conhecimento amplo do Sistema Financeiro Infolegis cobrindo todas as coleções: contas a pagar/receber, clientes, fornecedores, devedores, acordos de renegociação, turmas, alunos, colaboradores, comissões, PLR, vales, prestação de contas (parceiros, fechamentos, despesas), saldos PJ/PF (transferências de caixa), assinaturas digitais e cursos/treinamentos.',
          },
        },
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Quais coleções o sistema contempla?',
                answer:
                  'O sistema contempla contas a pagar e receber, clientes, fornecedores, contas bancárias/caixa, colaboradores, comissões, PLR, vales, recibos, turmas, alunos e matrículas, devedores e histórico de cobranças, acordos de renegociação, prestação de contas de parceiros, transferências e saldos PJ/PF, assinaturas digitais e cursos/treinamentos.',
              },
              {
                question: 'Como a Secretária executa tarefas com alteração de dados?',
                answer:
                  'A Secretária propõe a ação detalhada e solicita confirmação explícita do usuário no chat antes de qualquer escrita ser efetivada.',
              },
            ],
          },
        },
      ],
    })
  },
  (app) => {
    // Reversão
  },
)
