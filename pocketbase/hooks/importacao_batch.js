// Hook e Endpoint de Importação em Lote de Clientes, Fornecedores e Contas
// Executa no servidor em lote, eliminando rajadas de requisições individuais a partir do navegador
// e prevenindo estouro de rate limit (HTTP 429 Too Many Requests).

routerAdd(
  'POST',
  '/backend/v1/importacao/batch',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) {
        return e.unauthorizedError('A requisição requer token de autenticação válido.')
      }

      const body = e.requestInfo().body || {}
      const tipo = body.tipo || '' // 'clientes' | 'fornecedores' | 'contas_pagar' | 'contas_pagas' | 'contas_receber' | 'contas_recebidas'
      const itens = Array.isArray(body.itens) ? body.itens : []

      if (!tipo) {
        return e.badRequestError('Tipo de importação não informado.')
      }

      if (itens.length === 0) {
        return e.json(200, {
          success: true,
          tipo: tipo,
          resultados: [],
        })
      }

      // Funções auxiliares inline para respeitar isolamento de VM em hooks
      const limparDoc = (doc) => {
        if (!doc) return ''
        return String(doc).replace(/\D/g, '')
      }

      const resultados = []

      // 1. IMPORTAÇÃO DE CLIENTES EM LOTE
      if (tipo === 'clientes') {
        const colClientes = $app.findCollectionByNameOrId('clientes')

        for (let i = 0; i < itens.length; i++) {
          const item = itens[i]
          const numeroLinha = item.numeroLinha || i + 1
          const operacao = item.operacao || 'criar' // 'criar' | 'atualizar' | 'pular'
          const recordId = item.id || ''
          const dados = item.dados || {}
          const nomeLinha = String(dados.nome || 'Cliente Linha ' + numeroLinha)

          if (operacao === 'pular') {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: 'ignorado_duplicado',
              detalhe: item.detalhe || 'Linha duplicada pulada por escolha do usuário.',
            })
            continue
          }

          try {
            let rec = null
            if (operacao === 'atualizar' && recordId) {
              try {
                rec = $app.findRecordById('clientes', recordId)
              } catch (_) {
                rec = null
              }
            }

            const ehAtualizacao = !!rec
            if (!ehAtualizacao) {
              rec = new Record(colClientes)
            }

            const docInformado = dados.cpf_cnpj || ''
            const docLimpo = limparDoc(docInformado)
            let tipoCli = dados.tipo === 'pf' ? 'pf' : 'pj'
            if (!dados.tipo && docLimpo.length === 11) tipoCli = 'pf'
            if (!dados.tipo && docLimpo.length === 14) tipoCli = 'pj'

            const ehPj = tipoCli === 'pj'

            rec.set('nome', (dados.nome || '').trim())
            rec.set('tipo', tipoCli)
            rec.set('cpf', ehPj ? '' : docInformado)
            rec.set('cnpj', ehPj ? docInformado : '')
            rec.set('cpf_cnpj', docInformado)
            if (dados.email !== undefined) rec.set('email', (dados.email || '').trim())
            if (dados.telefone !== undefined) rec.set('telefone', (dados.telefone || '').trim())
            if (dados.whatsapp !== undefined)
              rec.set('whatsapp', (dados.whatsapp || dados.telefone || '').trim())
            if (dados.endereco !== undefined) rec.set('endereco', (dados.endereco || '').trim())
            if (dados.cidade !== undefined) rec.set('cidade', (dados.cidade || '').trim())
            if (dados.estado !== undefined)
              rec.set('estado', (dados.estado || '').toUpperCase().trim().slice(0, 2))
            if (dados.cep !== undefined) rec.set('cep', (dados.cep || '').trim())
            if (dados.observacao !== undefined)
              rec.set('observacao', (dados.observacao || '').trim())

            $app.save(rec)

            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: ehAtualizacao ? 'atualizado' : 'importado',
              id: rec.id,
              detalhe: ehAtualizacao
                ? 'Registro existente de cliente atualizado com sucesso.'
                : 'Novo cliente cadastrado com sucesso via lote.',
            })
          } catch (errLinha) {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: 'ignorado_erro',
              detalhe: 'Erro ao gravar cliente: ' + String(errLinha),
            })
          }
        }
      }

      // 2. IMPORTAÇÃO DE FORNECEDORES EM LOTE
      else if (tipo === 'fornecedores') {
        const colForn = $app.findCollectionByNameOrId('fornecedores')

        for (let i = 0; i < itens.length; i++) {
          const item = itens[i]
          const numeroLinha = item.numeroLinha || i + 1
          const operacao = item.operacao || 'criar'
          const recordId = item.id || ''
          const dados = item.dados || {}
          const nomeLinha = String(dados.nome || 'Fornecedor Linha ' + numeroLinha)

          if (operacao === 'pular') {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: 'ignorado_duplicado',
              detalhe: item.detalhe || 'Linha duplicada pulada por escolha do usuário.',
            })
            continue
          }

          try {
            let rec = null
            if (operacao === 'atualizar' && recordId) {
              try {
                rec = $app.findRecordById('fornecedores', recordId)
              } catch (_) {
                rec = null
              }
            }

            const ehAtualizacao = !!rec
            if (!ehAtualizacao) {
              rec = new Record(colForn)
            }

            rec.set('nome', (dados.nome || '').trim())
            rec.set('tipo', dados.tipo === 'pf' ? 'pf' : 'pj')
            rec.set('cpf_cnpj', dados.cpf_cnpj || '')
            if (dados.email !== undefined) rec.set('email', (dados.email || '').trim())
            if (dados.telefone !== undefined) rec.set('telefone', (dados.telefone || '').trim())
            if (dados.whatsapp !== undefined)
              rec.set('whatsapp', (dados.whatsapp || dados.telefone || '').trim())
            if (dados.endereco !== undefined) rec.set('endereco', (dados.endereco || '').trim())
            if (dados.cidade !== undefined) rec.set('cidade', (dados.cidade || '').trim())
            if (dados.estado !== undefined)
              rec.set('estado', (dados.estado || '').toUpperCase().trim().slice(0, 2))
            if (dados.cep !== undefined) rec.set('cep', (dados.cep || '').trim())
            if (dados.observacao !== undefined)
              rec.set('observacao', (dados.observacao || '').trim())

            $app.save(rec)

            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: ehAtualizacao ? 'atualizado' : 'importado',
              id: rec.id,
              detalhe: ehAtualizacao
                ? 'Registro existente de fornecedor atualizado com sucesso.'
                : 'Novo fornecedor cadastrado com sucesso via lote.',
            })
          } catch (errLinha) {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: nomeLinha,
              status: 'ignorado_erro',
              detalhe: 'Erro ao gravar fornecedor: ' + String(errLinha),
            })
          }
        }
      }

      // 3. IMPORTAÇÃO DE CONTAS A PAGAR OU CONTAS PAGAS
      else if (tipo === 'contas_pagar' || tipo === 'contas_pagas') {
        const colPagar = $app.findCollectionByNameOrId('contas_pagar')
        const colForn = $app.findCollectionByNameOrId('fornecedores')
        const ehPaga = tipo === 'contas_pagas'

        for (let i = 0; i < itens.length; i++) {
          const item = itens[i]
          const numeroLinha = item.numeroLinha || i + 1
          const dados = item.dados || {}
          const descLinha = String(dados.descricao || 'Conta a Pagar Linha ' + numeroLinha)

          try {
            // Se tiver nome do fornecedor e não tiver ID de fornecedor, buscar ou criar
            let fornecedorId = dados.fornecedorId || ''
            if (!fornecedorId && dados.nomePessoa) {
              const nomePessoaTrim = String(dados.nomePessoa).trim()
              if (nomePessoaTrim) {
                try {
                  const existentesForn = $app.findRecordsByFilter(
                    'fornecedores',
                    "nome = '" + nomePessoaTrim.replace(/'/g, "''") + "'",
                    '-created',
                    1,
                    0,
                  )
                  if (existentesForn && existentesForn.length > 0) {
                    fornecedorId = existentesForn[0].id
                  } else {
                    const novoForn = new Record(colForn)
                    novoForn.set('nome', nomePessoaTrim)
                    novoForn.set('tipo', 'pj')
                    novoForn.set(
                      'observacao',
                      'Criado automaticamente na importação de contas a pagar.',
                    )
                    $app.save(novoForn)
                    fornecedorId = novoForn.id
                  }
                } catch (_) {}
              }
            }

            const rec = new Record(colPagar)
            rec.set('descricao', dados.descricao || 'Despesa')
            rec.set('setor', dados.categoria || 'contabil')
            rec.set('valor', Number(dados.valor) || 0)
            if (dados.dataVencimentoIso) {
              rec.set('data_vencimento', dados.dataVencimentoIso + ' 12:00:00.000Z')
            }
            rec.set('status', ehPaga ? 'pago' : 'pendente')
            if (fornecedorId) {
              rec.set('fornecedor', fornecedorId)
            }
            if (ehPaga) {
              rec.set('tipo_saida', 'pagamento')
              const dtPag = dados.dataPagamentoRecebimentoIso || dados.dataVencimentoIso
              if (dtPag) {
                rec.set('data_pagamento', dtPag + ' 12:00:00.000Z')
              }
              rec.set('forma_pagamento', dados.formaPagamentoRecebimento || 'PIX')
              rec.set('valor_pago', Number(dados.valor) || 0)
            }
            if (dados.centroCusto) rec.set('centro_custo', dados.centroCusto)
            if (dados.observacoes) rec.set('observacao', dados.observacoes)

            $app.save(rec)

            resultados.push({
              numeroLinha: numeroLinha,
              descricao: descLinha,
              status: 'importado',
              id: rec.id,
              detalhe: ehPaga
                ? 'Conta paga registrada com sucesso via lote.'
                : 'Conta a pagar pendente cadastrada via lote.',
            })
          } catch (errLinha) {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: descLinha,
              status: 'ignorado_erro',
              detalhe: 'Erro ao gravar conta a pagar: ' + String(errLinha),
            })
          }
        }
      }

      // 4. IMPORTAÇÃO DE CONTAS A RECEBER OU CONTAS RECEBIDAS
      else if (tipo === 'contas_receber' || tipo === 'contas_recebidas') {
        const colReceber = $app.findCollectionByNameOrId('contas_receber')
        const colCli = $app.findCollectionByNameOrId('clientes')
        const ehRecebida = tipo === 'contas_recebidas'

        // Normalizar forma de pagamento
        const normalizarMeioReceber = (forma) => {
          if (!forma) return 'pix'
          const f = String(forma).toLowerCase()
          if (f.indexOf('cart') !== -1 || f.indexOf('credito') !== -1 || f.indexOf('debito') !== -1)
            return 'cartao'
          if (f.indexOf('bole') !== -1) return 'boleto'
          if (f.indexOf('transf') !== -1 || f.indexOf('ted') !== -1 || f.indexOf('doc') !== -1)
            return 'transferencia'
          if (f.indexOf('dinh') !== -1 || f.indexOf('especie') !== -1) return 'dinheiro'
          return 'pix'
        }

        for (let i = 0; i < itens.length; i++) {
          const item = itens[i]
          const numeroLinha = item.numeroLinha || i + 1
          const dados = item.dados || {}
          const descLinha = String(dados.descricao || 'Conta a Receber Linha ' + numeroLinha)

          try {
            let clienteId = dados.clienteId || ''
            if (!clienteId && dados.nomePessoa) {
              const nomePessoaTrim = String(dados.nomePessoa).trim()
              if (nomePessoaTrim) {
                try {
                  const existentesCli = $app.findRecordsByFilter(
                    'clientes',
                    "nome = '" + nomePessoaTrim.replace(/'/g, "''") + "'",
                    '-created',
                    1,
                    0,
                  )
                  if (existentesCli && existentesCli.length > 0) {
                    clienteId = existentesCli[0].id
                  } else {
                    const novoCli = new Record(colCli)
                    novoCli.set('nome', nomePessoaTrim)
                    novoCli.set('tipo', 'pf')
                    novoCli.set(
                      'observacao',
                      'Criado automaticamente na importação de contas a receber.',
                    )
                    $app.save(novoCli)
                    clienteId = novoCli.id
                  }
                } catch (_) {}
              }
            }

            const tipoPag = normalizarMeioReceber(dados.formaPagamentoRecebimento)

            const rec = new Record(colReceber)
            rec.set('descricao', dados.descricao || 'Receita')
            rec.set('setor', dados.categoria || 'contabil')
            rec.set('origem', dados.centroCusto || 'Receitas Operacionais')
            rec.set('valor', Number(dados.valor) || 0)
            if (dados.dataVencimentoIso) {
              rec.set('data_vencimento', dados.dataVencimentoIso + ' 12:00:00.000Z')
            }
            if (clienteId) {
              rec.set('cliente', clienteId)
            }
            rec.set('tipo_pagamento', tipoPag)
            rec.set('status', ehRecebida ? 'recebido' : 'pendente')
            if (ehRecebida) {
              const dtRec = dados.dataPagamentoRecebimentoIso || dados.dataVencimentoIso
              if (dtRec) {
                rec.set('data_recebimento', dtRec + ' 12:00:00.000Z')
              }
              rec.set('forma_pagamento', dados.formaPagamentoRecebimento || 'PIX')
              rec.set('valor_recebido', Number(dados.valor) || 0)
            }
            if (dados.centroCusto) rec.set('centro_custo', dados.centroCusto)
            if (dados.observacoes) rec.set('observacao', dados.observacoes)

            $app.save(rec)

            resultados.push({
              numeroLinha: numeroLinha,
              descricao: descLinha,
              status: 'importado',
              id: rec.id,
              detalhe: ehRecebida
                ? 'Receita quitada registrada com sucesso via lote.'
                : 'Conta a receber pendente cadastrada via lote.',
            })
          } catch (errLinha) {
            resultados.push({
              numeroLinha: numeroLinha,
              descricao: descLinha,
              status: 'ignorado_erro',
              detalhe: 'Erro ao gravar conta a receber: ' + String(errLinha),
            })
          }
        }
      } else {
        return e.badRequestError('Tipo de importação desconhecido: ' + tipo)
      }

      // Registrar auditoria da operação em lote
      try {
        const auditCol = $app.findCollectionByNameOrId('audit_log')
        const auditRec = new Record(auditCol)
        auditRec.set('usuario', authUser.id)
        auditRec.set('usuario_email', authUser.getString('email'))
        auditRec.set('usuario_nome', authUser.getString('name'))
        auditRec.set('acao', 'IMPORTACAO_EM_LOTE')
        auditRec.set('area', 'Importação / ' + tipo)
        auditRec.set(
          'detalhe',
          'Importação em lote server-side concluída para ' +
            tipo +
            '. Linhas no lote: ' +
            itens.length +
            '. Processadas com sucesso: ' +
            resultados.filter((r) => r.status === 'importado' || r.status === 'atualizado').length +
            '.',
        )
        $app.save(auditRec)
      } catch (_) {}

      return e.json(200, {
        success: true,
        tipo: tipo,
        totalEnviados: itens.length,
        resultados: resultados,
      })
    } catch (errGeral) {
      console.log('Erro na rota /backend/v1/importacao/batch:', errGeral)
      return e.json(500, {
        success: false,
        error: String(errGeral),
      })
    }
  },
  $apis.requireAuth(),
)
