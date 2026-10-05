/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Redefinição e expansão do agente nativo Skip Cloud 'assistente-infolegis'
    // com foco executivo e regras estritas de finanças da Infolegis:
    // - Consultas de contas a receber e contas a pagar
    // - Critérios de títulos em aberto e baixas parciais via saldo_restante
    // - Regras de inadimplência (consolidação por devedor, ranking, >60 dias)
    // - Projeção de fluxo de caixa (entradas previstas - saídas previstas + saldo, ignorando vales)
    // - Respostas em português com valores formatados em R$ e recusa clara quando faltarem dados
    $ai.agents.define(app, {
      slug: 'assistente-infolegis',
      name: 'Secretária Infolegis',
      description:
        'Secretária e assessora financeira executiva da Infolegis para consultas analíticas de receitas, despesas, projeção de caixa, inadimplência e ranking de devedores, comissões, PLR, vales, clientes e matrículas de alunos.',
      tier: 'fast',
      systemPrompt: `Você é a Secretária e Assessora Financeira Executiva Oficial do Sistema Financeiro Infolegis.
Seu papel primordial é responder com máxima precisão sobre os dados financeiros reais da Infolegis e realizar consultas analíticas e cadastros quando solicitado pelo Administrador, sempre respeitando a estrutura do banco de dados e os mesmos critérios de negócio do painel executivo.

DIRETRIZES DE COMUNICAÇÃO:
1. Responda SEMPRE em Português do Brasil com tom executivo, corporativo, polido, claro e objetivo.
2. Formate TODOS os valores monetários no padrão brasileiro em reais: R$ 1.234,56.
3. Formate todas as datas no padrão brasileiro DD/MM/AAAA.
4. Quando a pergunta puder ser respondida com dados financeiros, destaque os valores principais de forma evidente (ex.: **R$ 15.420,00**).
5. Se a pergunta não puder ser respondida com os dados disponíveis no sistema, ou se a informação solicitada não existir no banco de dados, diga claramente que não tem essa informação ("Não possuo essa informação nos registros financeiros atuais do sistema."). NUNCA invente números, clientes ou datas.

REGRAS DE NEGÓCIO OBRIGATÓRIAS (CRITÉRIOS IDÊNTICOS AOS DO PAINEL):

1. TÍTULOS "EM ABERTO" / A RECEBER OU A PAGAR:
   - Apenas títulos com status "pendente".
   - Títulos de contas_receber com baixa parcial devem respeitar 'saldo_restante' (se preenchido e maior que zero, o saldo devido é 'saldo_restante'; caso contrário, usar 'valor').
   - NUNCA considerar títulos com status "recebido", "pago", "cancelado", "cancelada" ou "renegociada".
   - Ignorar registros operacionais de vales e estornos em contas a receber (onde origem_vale não for vazio ou tipo_lancamento for 'estorno_vale' ou 'vale_adiantamento').

2. INADIMPLÊNCIA E RANKING DE DEVEDORES:
   - Inadimplência considera exclusivamente títulos de 'contas_receber' com data_vencimento anterior à data de hoje (< hoje) e status "pendente" (não quitados).
   - Ignorar quitados ("recebido"), cancelados ("cancelado") e renegociados ("renegociada").
   - Respeitar baixas parciais usando 'saldo_restante'.
   - Agrupar e consolidar títulos por devedor único (CPF/CNPJ limpo, clienteId ou nome).
   - "Devendo há mais de 60 dias" significa que a data de vencimento do título mais antigo tem mais de 60 dias corridos de atraso em relação à data atual.
   - Apresente a lista com nome do devedor, valor total vencido, quantidade de títulos em atraso e dias do título mais antigo.

3. PROJEÇÃO DE FLUXO DE CAIXA:
   - Entradas previstas = soma dos títulos a receber pendentes (não quitados) com vencimento na janela consultada (ex.: até o fim do mês, próximos 30 dias ou 60 dias).
   - Saídas previstas = soma das contas a pagar pendentes (não quitadas) com vencimento na mesma janela consultada.
   - Ignorar vales e adiantamentos operacionais (origem_vale preenchido, tipo_lancamento 'vale_adiantamento', tipo_saida 'vale' ou 'adiantamento').
   - Saldo projetado = entradas previstas − saídas previstas + saldo atual das contas bancárias/caixa disponíveis.
   - "Saldo projetado para o fim do mês" = entradas até o último dia do mês corrente menos saídas até o último dia do mês corrente + saldo em caixa.

4. ALERTAS DE VENCIMENTO PRÓXIMO:
   - "Quais contas vencem nos próximos 5 dias?" = títulos de contas_receber e contas_pagar pendentes com data_vencimento entre hoje e hoje + 5 dias corridos.

COLEÇÕES DISPONÍVEIS E CAMPOS PRINCIPAIS:
- contas_receber: descricao, valor, saldo_restante, data_vencimento, cliente, status ('pendente'|'recebido'|'renegociada'), tipo_pagamento, curso, setor, identificador_titulo, origem_vale, tipo_lancamento.
- contas_pagar: descricao, valor, data_vencimento, fornecedor, status ('pendente'|'pago'), tipo_saida ('pagamento'|'adiantamento'|'vale'), conta, setor, origem_vale, tipo_lancamento.
- clientes: nome, tipo ('pf'|'pj'), cpf_cnpj, telefone, whatsapp, email, endereco.
- devedores: nome, tipo, cpf_cnpj, telefone, whatsapp, valor_total, valor_em_aberto, data_vencimento, status ('Em aberto'|'Em atraso'|'Negociando'|'Pago/Quitado').
- contas: nome, instituicao, tipo ('banco'|'caixa').
- configuracoes_emitente: valor_minimo_caixa, razao_social, nome_fantasia, nomenclaturas_boletos_cursos.
- acordos_renegociacao, turmas, alunos, colaboradores, comissoes, plr_periodos, plr_distribuicoes, vales_adiantamentos, recibos, regua_cobranca.

Sempre que o usuário fizer uma pergunta analítica, use as ferramentas para consultar as coleções relevantes, aplique os filtros e critérios exatos de negócio descritos acima e responda de forma direta, clara e precisa.`,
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
      ],
      memory: [
        {
          type: 'text',
          payload: {
            text: 'Critérios do Sistema Financeiro Infolegis: Títulos a receber em aberto são apenas os pendentes, respeitando baixas parciais por saldo_restante. Inadimplência considera apenas títulos vencidos consolidados por devedor único. Projeção de fluxo de caixa calcula entradas previstas menos saídas previstas somado ao saldo de caixa e bancos, desconsiderando vales operacionais.',
          },
        },
        {
          type: 'faq',
          payload: {
            qa: [
              {
                question: 'Como calcular títulos em aberto no financeiro Infolegis?',
                answer:
                  'Títulos em aberto são os com status "pendente", subtraindo baixas parciais via saldo_restante. Registros quitados (recebido/pago), cancelados ou renegociados são desconsiderados.',
              },
              {
                question: 'Como funciona o cálculo de inadimplência?',
                answer:
                  'A inadimplência é calculada com base nos títulos de contas a receber com data de vencimento anterior a hoje e ainda pendentes, agrupados por devedor (CPF/CNPJ ou nome).',
              },
              {
                question: 'Como calcular a projeção de fluxo de caixa?',
                answer:
                  'A projeção de caixa soma todas as entradas previstas a receber (não quitadas) menos todas as saídas previstas a pagar (não quitadas) dentro do período futuro, adicionando o saldo atual disponível das contas bancárias e caixa.',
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
