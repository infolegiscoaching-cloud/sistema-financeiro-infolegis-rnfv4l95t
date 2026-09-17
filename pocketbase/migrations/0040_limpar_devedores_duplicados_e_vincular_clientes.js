migrate(
  (app) => {
    // 1. Limpar devedores que foram criados com texto de título/parcela no campo 'nome'
    // (ex: "Parcela 1/10 — MARCOS...", "Parcela 1/12 — VICTOR...")
    // ou devedores duplicados criados no estouro do rate limit anterior
    try {
      app
        .db()
        .newQuery(`
        DELETE FROM devedores 
        WHERE nome LIKE 'Parcela %' 
           OR nome LIKE 'Taxa de Matrícula %' 
           OR nome LIKE 'Mensalidade %'
      `)
        .execute()
    } catch (e) {
      console.log('Erro ao limpar devedores de parcelas:', e)
    }

    // 2. Vincular cliente nas contas_receber de alunos onde o campo 'cliente' estiver vazio
    // Busca alunos e tenta encontrar o cliente correspondente por CPF ou nome
    try {
      const alunos = app.findRecordsByFilter('alunos', 'status = "matriculado"', '', 500, 0)
      for (let i = 0; i < alunos.length; i++) {
        const al = alunos[i]
        const cpf = (al.getString('cpf') || '').trim()
        const nome = (al.getString('nome') || '').trim()
        if (!nome) continue

        let clienteId = ''
        if (cpf) {
          const cliCpf = app.findRecordsByFilter('clientes', `cpf_cnpj = "${cpf}"`, '', 1, 0)
          if (cliCpf && cliCpf.length > 0) {
            clienteId = cliCpf[0].id
          }
        }
        if (!clienteId && nome) {
          const cliNome = app.findRecordsByFilter('clientes', `nome = "${nome}"`, '', 1, 0)
          if (cliNome && cliNome.length > 0) {
            clienteId = cliNome[0].id
          }
        }

        if (clienteId) {
          // Atualiza contas_receber que mencionam o nome do aluno e não possuem cliente
          app
            .db()
            .newQuery(`
            UPDATE contas_receber 
            SET cliente = {:clienteId}
            WHERE (cliente IS NULL OR cliente = '') 
              AND descricao LIKE {:nomePattern}
          `)
            .bind({
              clienteId: clienteId,
              nomePattern: `%${nome}%`,
            })
            .execute()
        }
      }
    } catch (e) {
      console.log('Erro ao vincular clientes a contas_receber:', e)
    }
  },
  (app) => {},
)
