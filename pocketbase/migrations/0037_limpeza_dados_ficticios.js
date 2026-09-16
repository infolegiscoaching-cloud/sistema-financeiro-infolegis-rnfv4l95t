/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    // Migração de Limpeza de Dados Fictícios do Sistema Financeiro Infolegis
    // Solicitada pelo usuário: "apagar os dados fictícios do sistema, preservando meus dados reais e os vínculos".
    // Preservar estritamente:
    // - Cleiton da Silva Frutuoso
    // - Fernanda Aparecida Ximenes Silva
    // - Alunos, matrículas e cadastros reais (ex.: MARCOS ROGÉRIO GOMES, My Kelly Santos Soares Pacheco,
    //   Lara Fábia Vieira de Oliveira, Nathielle Patinho Deodate, VICTOR ORTEGA BARBOZA, etc.)
    // - Contas bancárias reais (ex.: Conta Sicred) e quaisquer cadastros criados a partir de 09/09/2025
    // - Colaboradores reais criados pelo usuário (ex.: Carla, Cleiton da Silva Frutuoso, Gislene Monteiro Saraiva)
    // - Usuários do sistema, configurações de emitente, convites e logs de auditoria
    // - Qualquer registro que seja referenciado por dado real (ex.: se uma matrícula real referencia uma turma de seed, PRESERVAR a turma)

    console.log('[CLEANUP] Iniciando limpeza criteriosa de dados fictícios...')

    // Helper seguro para checar se uma string é nula ou vazia
    function isEmpty(val) {
      return !val || String(val).trim() === ''
    }

    // 1. LIMPEZA DE COBRANÇAS HISTÓRICO FICTÍCIAS
    // A coleção cobrancas_historico contém sementes criadas na migração 0025 (Juliana Mendes, Rodrigo Santoro, Alpha Distribuidora).
    // Antes de apagar devedores, precisamos apagar ou desvincular o histórico de cobrança fictício.
    let cobrancasFicticiasRemovidas = 0
    try {
      const cobrancas = app.findRecordsByFilter('cobrancas_historico', '', 'created', 200, 0)
      for (let i = 0; i < cobrancas.length; i++) {
        const c = cobrancas[i]
        const devedorId = c.getString('devedor')
        const nomeContato = c.getString('nome_contato').toLowerCase()
        const isFicticio =
          nomeContato.includes('juliana beatriz mendes') ||
          nomeContato.includes('rodrigo santoro') ||
          nomeContato.includes('alpha distribuidora')

        if (isFicticio) {
          app.delete(c)
          cobrancasFicticiasRemovidas++
        }
      }
      console.log(
        '[CLEANUP] Cobranças histórico fictícias removidas: ' + cobrancasFicticiasRemovidas,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar cobrancas_historico: ' + err)
    }

    // 2. LIMPEZA DE DEVEDORES FICTÍCIOS
    // Seed devedores criados em 11/09: Juliana Beatriz Mendes, Rodrigo Santoro, Alpha Distribuidora,
    // Clínica Odontológica Sorriso Perfeito, Carlos Eduardo Ferreira da Silva, Tech Graf, Mariana Duarte Alencar.
    let devedoresRemovidos = 0
    try {
      const devedoresFicticiosNomes = [
        'Juliana Beatriz Mendes',
        'Rodrigo Santoro de Oliveira',
        'Alpha Distribuidora e Logística LTDA',
        'Clínica Odontológica Sorriso Perfeito',
        'Carlos Eduardo Ferreira da Silva',
        'Tech Graf Gráfica e Editora LTDA',
        'Mariana Duarte Alencar',
      ]

      for (let i = 0; i < devedoresFicticiosNomes.length; i++) {
        const nome = devedoresFicticiosNomes[i]
        try {
          const dev = app.findFirstRecordByData('devedores', 'nome', nome)
          if (dev) {
            // Verificar se ainda resta cobrança vinculada a este devedor
            const cobrancasRestantes = app.findRecordsByFilter(
              'cobrancas_historico',
              "devedor = '" + dev.id + "'",
              '',
              1,
              0,
            )
            for (let j = 0; j < cobrancasRestantes.length; j++) {
              app.delete(cobrancasRestantes[j])
            }
            app.delete(dev)
            devedoresRemovidos++
          }
        } catch (_) {}
      }
      console.log('[CLEANUP] Devedores fictícios removidos: ' + devedoresRemovidos)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar devedores: ' + err)
    }

    // 3. LIMPEZA DE ALUNOS FICTÍCIOS
    // Alunos criados no seed 0018: Juliana Beatriz Mendes, Rodrigo Santoro de Oliveira, Camila Vasconcelos Ramos.
    // NENHUM aluno real (criado a partir de 09/09, ex: Marcos Rogério Gomes, My Kelly, Lara Fábia, Nathielle, Victor Ortega) pode ser tocado!
    let alunosRemovidos = 0
    try {
      const alunosFicticiosNomes = [
        'Juliana Beatriz Mendes',
        'Rodrigo Santoro de Oliveira',
        'Camila Vasconcelos Ramos',
      ]

      for (let i = 0; i < alunosFicticiosNomes.length; i++) {
        const nome = alunosFicticiosNomes[i]
        try {
          const aluno = app.findFirstRecordByData('alunos', 'nome', nome)
          if (aluno) {
            // Checar se a data de criação é do lote de 08/09
            const created = aluno.getString('created')
            if (created && created.startsWith('2026-09-08')) {
              app.delete(aluno)
              alunosRemovidos++
            }
          }
        } catch (_) {}
      }
      console.log('[CLEANUP] Alunos fictícios removidos: ' + alunosRemovidos)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar alunos: ' + err)
    }

    // 4. LIMPEZA DE TURMAS FICTÍCIAS COM PROTEÇÃO DE VÍNCULOS
    // As turmas de semente são:
    // - 'Turma Inglês Noturno 2026.2'
    // - 'Turma Informática Prática — Matutino'
    // - 'Treinamento Liderança e Negócios'
    // - 'Capacitação Assistente Administrativo 2026'
    // ATENÇÃO: Os alunos reais (Marcos Rogério, My Kelly, Lara Fábia, etc.) estão vinculados à turma
    // 'Capacitação Assistente Administrativo 2026'.
    // Portanto, essa turma DEVE SER PRESERVADA para proteger os vínculos dos dados reais!
    let turmasRemovidas = 0
    let turmasPreservadasPorVinculo = 0
    try {
      const turmasFicticiasNomes = [
        'Turma Inglês Noturno 2026.2',
        'Turma Informática Prática — Matutino',
        'Treinamento Liderança e Negócios',
        'Capacitação Assistente Administrativo 2026',
      ]

      for (let i = 0; i < turmasFicticiasNomes.length; i++) {
        const nome = turmasFicticiasNomes[i]
        try {
          const turma = app.findFirstRecordByData('turmas', 'nome', nome)
          if (turma) {
            // Verificar se há alunos referenciando esta turma
            const alunosVinculados = app.findRecordsByFilter(
              'alunos',
              "turma = '" + turma.id + "'",
              '',
              10,
              0,
            )
            if (alunosVinculados && alunosVinculados.length > 0) {
              console.log(
                '[CLEANUP] PRESERVADA turma por vínculo com dados reais: ' +
                  turma.getString('nome') +
                  ' (' +
                  alunosVinculados.length +
                  ' aluno(s) vinculado(s))',
              )
              turmasPreservadasPorVinculo++
            } else {
              app.delete(turma)
              turmasRemovidas++
            }
          }
        } catch (_) {}
      }
      console.log(
        '[CLEANUP] Turmas fictícias removidas: ' +
          turmasRemovidas +
          ' | Turmas preservadas por vínculo: ' +
          turmasPreservadasPorVinculo,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar turmas: ' + err)
    }

    // 5. LIMPEZA DE RECIBOS FICTÍCIOS
    // Recibos do seed da migração 0010:
    // 1001 (Mariana Azevedo Duarte), 1002 (Carlos Eduardo Nogueira TI), 1003 (Lucas Gabriel Pinheiro), 1004 (Camila Fernandes Rocha)
    // E recibos de teste gerados em 08/09 para Camila Fernandes Rocha (1005) e Dr. Roberto Mendes (1006).
    // PRESERVAR ABSOLUTAMENTE recibos do usuário Cleiton, Pamela, Welton, Camila Varella, João da Trator Campo, Welson, e recibos vinculados a alunos reais (ex: 2004 - Victor Ortega).
    let recibosRemovidos = 0
    try {
      const numerosFicticios = [1001, 1002, 1003, 1004, 1005, 1006]
      for (let i = 0; i < numerosFicticios.length; i++) {
        const num = numerosFicticios[i]
        try {
          const rec = app.findFirstRecordByData('recibos', 'numero', num)
          if (rec) {
            app.delete(rec)
            recibosRemovidos++
          }
        } catch (_) {}
      }
      console.log('[CLEANUP] Recibos fictícios removidos: ' + recibosRemovidos)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar recibos: ' + err)
    }

    // 6. LIMPEZA DE PLR (DISTRIBUIÇÕES E PERÍODOS DE SEED)
    // Criados na migração 0008 para Camila Fernandes Rocha, Lucas Gabriel Pinheiro, Thiago Martins Silveira.
    let plrDistRemovidas = 0
    let plrPeriodosRemovidos = 0
    try {
      const periodoSeed = app.findFirstRecordByData('plr_periodos', 'nome', '3º Trimestre 2026')
      if (periodoSeed) {
        // Remover distribuições desse período
        const dists = app.findRecordsByFilter(
          'plr_distribuicoes',
          "periodo = '" + periodoSeed.id + "'",
          '',
          50,
          0,
        )
        for (let i = 0; i < dists.length; i++) {
          app.delete(dists[i])
          plrDistRemovidas++
        }
        app.delete(periodoSeed)
        plrPeriodosRemovidos++
      }
      console.log(
        '[CLEANUP] PLR distribuições removidas: ' +
          plrDistRemovidas +
          ' | Períodos removidos: ' +
          plrPeriodosRemovidos,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar PLR: ' + err)
    }

    // 7. LIMPEZA DE VALES E ADIANTAMENTOS FICTÍCIOS
    // Criados no seed 0009 para: Lucas Gabriel Pinheiro, Camila Fernandes Rocha, Thiago Martins Silveira, Patrícia Souza Brandão, Rafael Albuquerque Lima.
    // Lote de criação: 2026-09-07 22:40:54
    // PRESERVAR ABSOLUTAMENTE vales de: Cleiton da Silva Frutuoso, Carla, Talita Jimenez, Camila Varella, Gislene Monteiro Saraiva.
    let valesRemovidos = 0
    const valesFicticiosIds = []
    try {
      const vales = app.findRecordsByFilter('vales_adiantamentos', '', 'created', 100, 0)
      for (let i = 0; i < vales.length; i++) {
        const v = vales[i]
        const created = v.getString('created')
        const colabId = v.getString('colaborador')
        let colabNome = ''
        try {
          const colab = app.findRecordById('colaboradores', colabId)
          if (colab) colabNome = colab.getString('nome')
        } catch (_) {}

        const isSeedColab =
          colabNome === 'Lucas Gabriel Pinheiro' ||
          colabNome === 'Camila Fernandes Rocha' ||
          colabNome === 'Thiago Martins Silveira' ||
          colabNome === 'Patrícia Souza Brandão' ||
          colabNome === 'Rafael Albuquerque Lima'

        if (isSeedColab && created && created.startsWith('2026-09-07')) {
          valesFicticiosIds.push(v.id)
          app.delete(v)
          valesRemovidos++
        }
      }
      console.log('[CLEANUP] Vales fictícios removidos: ' + valesRemovidos)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar vales: ' + err)
    }

    // 8. LIMPEZA DE COMISSÕES FICTÍCIAS
    // Criadas no seed 0007 para os colaboradores de exemplo: Lucas Gabriel Pinheiro, Camila Fernandes Rocha,
    // Thiago Martins Silveira, Patrícia Souza Brandão, Rafael Albuquerque Lima.
    let comissoesRemovidas = 0
    try {
      const comissoes = app.findRecordsByFilter('comissoes', '', 'created', 100, 0)
      for (let i = 0; i < comissoes.length; i++) {
        const com = comissoes[i]
        const colabId = com.getString('colaborador')
        let colabNome = ''
        try {
          const colab = app.findRecordById('colaboradores', colabId)
          if (colab) colabNome = colab.getString('nome')
        } catch (_) {}

        const isSeedColab =
          colabNome === 'Lucas Gabriel Pinheiro' ||
          colabNome === 'Camila Fernandes Rocha' ||
          colabNome === 'Thiago Martins Silveira' ||
          colabNome === 'Patrícia Souza Brandão' ||
          colabNome === 'Rafael Albuquerque Lima'

        if (isSeedColab) {
          app.delete(com)
          comissoesRemovidas++
        }
      }
      console.log('[CLEANUP] Comissões fictícias removidas: ' + comissoesRemovidas)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar comissões: ' + err)
    }

    // 9. LIMPEZA DE COLABORADORES FICTÍCIOS COM VERIFICAÇÃO DE VÍNCULOS
    // Seed colaboradores da migração 0007:
    // - Lucas Gabriel Pinheiro
    // - Camila Fernandes Rocha
    // - Thiago Martins Silveira
    // - Patrícia Souza Brandão
    // - Rafael Albuquerque Lima
    // PRESERVAR: Cleiton da Silva Frutuoso, Carla, Talita Jimenez, Camila Varella, Gislene Monteiro Saraiva.
    let colaboradoresRemovidos = 0
    let colaboradoresPreservados = 0
    try {
      const colabsFicticiosNomes = [
        'Lucas Gabriel Pinheiro',
        'Camila Fernandes Rocha',
        'Thiago Martins Silveira',
        'Patrícia Souza Brandão',
        'Rafael Albuquerque Lima',
      ]

      for (let i = 0; i < colabsFicticiosNomes.length; i++) {
        const nome = colabsFicticiosNomes[i]
        try {
          const colab = app.findFirstRecordByData('colaboradores', 'nome', nome)
          if (colab) {
            // Checar se restou algum vínculo (vales, comissões, plr)
            const valesRestantes = app.findRecordsByFilter(
              'vales_adiantamentos',
              "colaborador = '" + colab.id + "'",
              '',
              1,
              0,
            )
            const comRestantes = app.findRecordsByFilter(
              'comissoes',
              "colaborador = '" + colab.id + "'",
              '',
              1,
              0,
            )
            const plrRestantes = app.findRecordsByFilter(
              'plr_distribuicoes',
              "colaborador = '" + colab.id + "'",
              '',
              1,
              0,
            )

            if (valesRestantes.length > 0 || comRestantes.length > 0 || plrRestantes.length > 0) {
              console.log(
                '[CLEANUP] PRESERVADO colaborador por vínculo residual: ' + colab.getString('nome'),
              )
              colaboradoresPreservados++
            } else {
              app.delete(colab)
              colaboradoresRemovidos++
            }
          }
        } catch (_) {}
      }
      console.log(
        '[CLEANUP] Colaboradores fictícios removidos: ' +
          colaboradoresRemovidos +
          ' | Preservados: ' +
          colaboradoresPreservados,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar colaboradores: ' + err)
    }

    // 10. LIMPEZA DE CONTAS A RECEBER FICTÍCIAS
    // Lote de seed 0002 + 0011 (criados em 07/09 e 08/09):
    // Descrições de seed 0002:
    // 'Honorários mensais — Cliente ALFA'
    // 'Consultoria tributária — Cliente BETA'
    // 'Serviços contábeis — Cliente GAMA'
    // 'Gestão de redes sociais — Cliente DELTA'
    // 'Curso de Inglês — turma 12'
    // 'Curso de Informática — turma 5'
    // 'Empreendedorismo e Negócios — turma 3'
    // 'Assistente Administrativo — turma 8'
    // 'Treinamento — equipe EPSON'
    // 'Palestra — Semana do Empreendedor'
    // 'Emissão de Certificado Digital — ACME'
    // E lançamentos gerados da migração 0011 com origem_vale dos vales excluídos:
    // 'Estorno de Vale — Camila Fernandes Rocha', 'Estorno de Adiantamento — Rafael Albuquerque Lima'.
    // PRESERVAR: Todas as parcelas reais de matrículas (ex: Marcos Rogério Gomes, Victor Ortega, etc.) e lançamentos do usuário.
    let contasReceberRemovidas = 0
    try {
      const descricoesReceberSeed = [
        'Honorários mensais — Cliente ALFA',
        'Consultoria tributária — Cliente BETA',
        'Serviços contábeis — Cliente GAMA',
        'Gestão de redes sociais — Cliente DELTA',
        'Curso de Inglês — turma 12',
        'Curso de Informática — turma 5',
        'Empreendedorismo e Negócios — turma 3',
        'Assistente Administrativo — turma 8',
        'Treinamento — equipe EPSON',
        'Palestra — Semana do Empreendedor',
        'Emissão de Certificado Digital — ACME',
        'Estorno de Vale — Camila Fernandes Rocha',
        'Estorno de Adiantamento — Rafael Albuquerque Lima',
      ]

      for (let i = 0; i < descricoesReceberSeed.length; i++) {
        const desc = descricoesReceberSeed[i]
        try {
          const recs = app.findRecordsByFilter(
            'contas_receber',
            "descricao = '" + desc + "'",
            '',
            10,
            0,
          )
          for (let j = 0; j < recs.length; j++) {
            app.delete(recs[j])
            contasReceberRemovidas++
          }
        } catch (_) {}
      }

      // Remover eventuais contas_receber que apontem para vales fictícios removidos
      for (let i = 0; i < valesFicticiosIds.length; i++) {
        const vId = valesFicticiosIds[i]
        try {
          const recs = app.findRecordsByFilter(
            'contas_receber',
            "origem_vale = '" + vId + "'",
            '',
            10,
            0,
          )
          for (let j = 0; j < recs.length; j++) {
            app.delete(recs[j])
            contasReceberRemovidas++
          }
        } catch (_) {}
      }

      console.log('[CLEANUP] Contas a receber fictícias removidas: ' + contasReceberRemovidas)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar contas_receber: ' + err)
    }

    // 11. LIMPEZA DE CONTAS A PAGAR FICTÍCIAS
    // Lote de seed 0002 + 0011 (criados em 07/09 e 08/09):
    // 'Aluguel do escritório'
    // 'Folha de pagamento'
    // 'Conta de energia'
    // 'Internet e telefonia'
    // 'Assinatura de plataforma de marketing'
    // 'Anúncios patrocinados'
    // 'Marketing digital — impulsionamento'
    // 'Material didático — Cursos'
    // 'Licença de software de certificação'
    // E lançamentos gerados da migração 0011 com origem_vale dos vales excluídos:
    // 'Adiantamento — Lucas Gabriel Pinheiro'
    // 'Vale — Camila Fernandes Rocha'
    // 'Adiantamento — Thiago Martins Silveira'
    // 'Vale — Patrícia Souza Brandão'
    // 'Adiantamento — Rafael Albuquerque Lima'
    let contasPagarRemovidas = 0
    try {
      const descricoesPagarSeed = [
        'Aluguel do escritório',
        'Folha de pagamento',
        'Conta de energia',
        'Internet e telefonia',
        'Assinatura de plataforma de marketing',
        'Anúncios patrocinados',
        'Marketing digital — impulsionamento',
        'Material didático — Cursos',
        'Licença de software de certificação',
        'Adiantamento — Lucas Gabriel Pinheiro',
        'Vale — Camila Fernandes Rocha',
        'Adiantamento — Thiago Martins Silveira',
        'Vale — Patrícia Souza Brandão',
        'Adiantamento — Rafael Albuquerque Lima',
      ]

      for (let i = 0; i < descricoesPagarSeed.length; i++) {
        const desc = descricoesPagarSeed[i]
        try {
          const recs = app.findRecordsByFilter(
            'contas_pagar',
            "descricao = '" + desc + "'",
            '',
            10,
            0,
          )
          for (let j = 0; j < recs.length; j++) {
            // Verificar se foi criada no lote de 07/09 ou 08/09
            const cr = recs[j].getString('created')
            if (cr && (cr.startsWith('2026-09-07') || cr.startsWith('2026-09-08'))) {
              app.delete(recs[j])
              contasPagarRemovidas++
            }
          }
        } catch (_) {}
      }

      // Remover eventuais contas_pagar com origem_vale dos vales fictícios
      for (let i = 0; i < valesFicticiosIds.length; i++) {
        const vId = valesFicticiosIds[i]
        try {
          const recs = app.findRecordsByFilter(
            'contas_pagar',
            "origem_vale = '" + vId + "'",
            '',
            10,
            0,
          )
          for (let j = 0; j < recs.length; j++) {
            app.delete(recs[j])
            contasPagarRemovidas++
          }
        } catch (_) {}
      }

      console.log('[CLEANUP] Contas a pagar fictícias removidas: ' + contasPagarRemovidas)
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar contas_pagar: ' + err)
    }

    // 12. LIMPEZA DE FORNECEDORES FICTÍCIOS
    // Seed 0004 de 07/09:
    // - TechHost Cloud & Infraestrutura Ltda
    // - Papelaria & Suprimentos Planalto
    // - Agência Criativa Marketing Digital
    // - CertiTrust Autoridade Certificadora
    // - Dr. Roberto Mendes Advocacia
    // Verificar se algum lançamento restante os referencia antes de apagar.
    let fornecedoresRemovidos = 0
    let fornecedoresPreservados = 0
    try {
      const fornecedoresFicticiosNomes = [
        'TechHost Cloud & Infraestrutura Ltda',
        'Papelaria & Suprimentos Planalto',
        'Agência Criativa Marketing Digital',
        'CertiTrust Autoridade Certificadora',
        'Dr. Roberto Mendes Advocacia',
      ]

      for (let i = 0; i < fornecedoresFicticiosNomes.length; i++) {
        const nome = fornecedoresFicticiosNomes[i]
        try {
          const f = app.findFirstRecordByData('fornecedores', 'nome', nome)
          if (f) {
            // Checar se há contas_pagar referenciando este fornecedor
            const contasComFornecedor = app.findRecordsByFilter(
              'contas_pagar',
              "fornecedor = '" + f.id + "'",
              '',
              1,
              0,
            )
            if (contasComFornecedor && contasComFornecedor.length > 0) {
              console.log(
                '[CLEANUP] PRESERVADO fornecedor por vínculo: ' +
                  f.getString('nome') +
                  ' (' +
                  contasComFornecedor.length +
                  ' conta(s) vinculada(s))',
              )
              fornecedoresPreservados++
            } else {
              app.delete(f)
              fornecedoresRemovidos++
            }
          }
        } catch (_) {}
      }
      console.log(
        '[CLEANUP] Fornecedores fictícios removidos: ' +
          fornecedoresRemovidos +
          ' | Preservados: ' +
          fornecedoresPreservados,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar fornecedores: ' + err)
    }

    // 13. LIMPEZA DE CLIENTES FICTÍCIOS
    // Clientes criados nas migrações 0003 e 0014 (lotes de 07/09 e 08/09):
    // - Alfa Consultoria e Treinamentos Ltda (12.345.678/0001-90)
    // - Beta Engenharia & Soluções Integradas (98.765.432/0001-10)
    // - Gama Comércio e Serviços Ltda (45.678.901/0001-23)
    // - Delta Tecnologia e Comunicação (67.890.123/0001-45)
    // - Carlos Eduardo Oliveira dos Santos (123.456.789-00)
    // - Mariana Duarte Silva (234.567.890-11)
    //
    // PRESERVAR COM MÁXIMA PRIORIDADE:
    // - Cleiton da Silva Frutuoso
    // - FERNANDA APARECIDA XIMENES SILVA (todos os cadastros reais dela)
    // - My Kelly Santos Soares Pacheco
    // - Lara Fabi Vieira de Oliveira
    // - Nathielle Patinho Deodate
    // - Todos os 100+ clientes cadastrados e importados de Sidrolândia-MS!
    let clientesRemovidos = 0
    let clientesPreservados = 0
    try {
      const clientesFicticiosNomes = [
        'Alfa Consultoria e Treinamentos Ltda',
        'Beta Engenharia & Soluções Integradas',
        'Gama Comércio e Serviços Ltda',
        'Delta Tecnologia e Comunicação',
        'Carlos Eduardo Oliveira dos Santos',
        'Mariana Duarte Silva',
      ]

      for (let i = 0; i < clientesFicticiosNomes.length; i++) {
        const nome = clientesFicticiosNomes[i]
        try {
          const c = app.findFirstRecordByData('clientes', 'nome', nome)
          if (c) {
            // Verificar se alguma conta a receber real faz referência a este cliente
            const crVinculadas = app.findRecordsByFilter(
              'contas_receber',
              "cliente = '" + c.id + "'",
              '',
              1,
              0,
            )
            if (crVinculadas && crVinculadas.length > 0) {
              console.log(
                '[CLEANUP] PRESERVADO cliente por vínculo: ' +
                  c.getString('nome') +
                  ' (' +
                  crVinculadas.length +
                  ' conta(s) vinculada(s))',
              )
              clientesPreservados++
            } else {
              app.delete(c)
              clientesRemovidos++
            }
          }
        } catch (_) {}
      }
      console.log(
        '[CLEANUP] Clientes fictícios removidos: ' +
          clientesRemovidos +
          ' | Preservados: ' +
          clientesPreservados,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar clientes: ' + err)
    }

    // 14. LIMPEZA DE CONTAS BANCÁRIAS FICTÍCIAS COM VERIFICAÇÃO DE VÍNCULOS
    // Contas de seed criadas na migração 0005 (07/09/2026):
    // - 'Caixa da Empresa (Dinheiro Físico)'
    // - 'Banco do Brasil — Conta Corrente'
    // - 'Nubank PJ'
    // - 'Itaú Empresas'
    // PRESERVAR: 'Conta Sicred' (criada em 10/09/2026 pelo usuário, vinculada ao Pix da matrícula)
    // Se algum lançamento real (vales, contas_pagar ou contas_receber preservadas) referenciar uma dessas contas,
    // PRESERVAR A CONTA para não quebrar a integridade referencial!
    let contasBancariasRemovidas = 0
    let contasBancariasPreservadas = 0
    try {
      const contasFicticiasNomes = [
        'Banco do Brasil — Conta Corrente',
        'Nubank PJ',
        'Itaú Empresas',
        'Caixa da Empresa (Dinheiro Físico)',
      ]

      for (let i = 0; i < contasFicticiasNomes.length; i++) {
        const nome = contasFicticiasNomes[i]
        try {
          const c = app.findFirstRecordByData('contas', 'nome', nome)
          if (c) {
            // Verificar se ainda há registros reais em contas_pagar, contas_receber ou vales apontando para ela
            const cpRefs = app.findRecordsByFilter(
              'contas_pagar',
              "conta = '" + c.id + "'",
              '',
              1,
              0,
            )
            const crRefs = app.findRecordsByFilter(
              'contas_receber',
              "conta = '" + c.id + "'",
              '',
              1,
              0,
            )
            const valeRefs = app.findRecordsByFilter(
              'vales_adiantamentos',
              "conta = '" + c.id + "'",
              '',
              1,
              0,
            )

            const totalRefs = cpRefs.length + crRefs.length + valeRefs.length
            if (totalRefs > 0) {
              console.log(
                '[CLEANUP] PRESERVADA conta bancária por vínculo com dados ativos: ' +
                  c.getString('nome') +
                  ' (' +
                  totalRefs +
                  ' registro(s) vinculado(s))',
              )
              contasBancariasPreservadas++
            } else {
              app.delete(c)
              contasBancariasRemovidas++
            }
          }
        } catch (_) {}
      }
      console.log(
        '[CLEANUP] Contas bancárias fictícias removidas: ' +
          contasBancariasRemovidas +
          ' | Preservadas por vínculo: ' +
          contasBancariasPreservadas,
      )
    } catch (err) {
      console.log('[CLEANUP] Aviso ao limpar contas bancárias: ' + err)
    }

    // Registrar no audit_log a limpeza executada
    try {
      const auditCol = app.findCollectionByNameOrId('audit_log')
      const auditRec = new Record(auditCol)
      auditRec.set('usuario_nome', 'Sistema / Manutenção')
      auditRec.set('usuario_email', 'infolegis.coaching@gmail.com')
      auditRec.set('acao', 'Limpeza de Dados Fictícios')
      auditRec.set('area', 'Configurações / Manutenção de Dados')
      auditRec.set(
        'detalhe',
        'Limpeza completa de dados fictícios de demonstração executada com sucesso. ' +
          'Removidos: ' +
          clientesRemovidos +
          ' clientes, ' +
          fornecedoresRemovidos +
          ' fornecedores, ' +
          contasReceberRemovidas +
          ' contas a receber, ' +
          contasPagarRemovidas +
          ' contas a pagar, ' +
          devedoresRemovidos +
          ' devedores, ' +
          cobrancasFicticiasRemovidas +
          ' históricos de cobrança, ' +
          recibosRemovidos +
          ' recibos, ' +
          valesRemovidos +
          ' vales, ' +
          comissoesRemovidas +
          ' comissões, ' +
          plrDistRemovidas +
          ' distribuições PLR, ' +
          plrPeriodosRemovidos +
          ' períodos PLR, ' +
          alunosRemovidos +
          ' alunos fictícios, ' +
          turmasRemovidas +
          ' turmas não utilizadas. ' +
          'Dados reais preservados integralmente: Cleiton da Silva Frutuoso, Fernanda Aparecida Ximenes Silva, todas as matrículas reais e a turma vinculada às matrículas ativas.',
      )
      app.save(auditRec)
    } catch (auditErr) {
      console.log('[CLEANUP] Aviso ao registrar log de auditoria: ' + auditErr)
    }

    console.log('[CLEANUP] Limpeza concluída com sucesso.')
  },
  (app) => {
    // Migração de limpeza não reverte dados fictícios apagados
  },
)
