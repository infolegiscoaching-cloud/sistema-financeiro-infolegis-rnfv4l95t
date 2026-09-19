/// <reference path="../pb_data/types.d.ts" />

/**
 * PocketBase Hook: Atualização Semanal Automática de CNPJs (Domingo 03:00)
 *
 * Realiza a sincronização periódica de cadastros com a Receita Federal:
 * - Consulta em lote clientes PJ com CNPJ válido via BrasilAPI (com fallback seguro ReceitaWS)
 * - Atualiza razão social, situação cadastral, logradouro/endereço, CNAE e capital social
 * - PRESERVA estritamente sócio/CPF e endereço de pessoa física
 * - Aplica throttle entre chamadas para respeitar o limite de 3 consultas/min da BrasilAPI
 * - Registra logs detalhados e grava registro na coleção audit_log
 *
 * NOTA DE ESCOPO: Todas as funções auxiliares e variáveis são definidas DENTRO do corpo do callback
 * para evitar ReferenceError no pool de JSVM do PocketBase.
 */

cronAdd('atualizacao_semanal_cnpjs', '0 3 * * 0', function () {
  console.log('[CRON] Iniciando rotina semanal de atualização de CNPJs dos clientes...')

  function limparCnpjDigits(val) {
    if (!val) return ''
    return String(val).replace(/\D/g, '')
  }

  function validarCnpjDigits(cnpj) {
    if (!cnpj || cnpj.length !== 14) return false
    if (/^(\d)\1{13}$/.test(cnpj)) return false

    var tamanho = 12
    var numeros = cnpj.substring(0, tamanho)
    var digitos = cnpj.substring(tamanho)
    var soma = 0
    var pos = tamanho - 7

    for (var i = tamanho; i >= 1; i--) {
      soma += parseInt(numeros.charAt(tamanho - i), 10) * pos--
      if (pos < 2) pos = 9
    }

    var resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
    if (resultado !== parseInt(digitos.charAt(0), 10)) return false

    tamanho = 13
    numeros = cnpj.substring(0, tamanho)
    soma = 0
    pos = tamanho - 7
    for (var j = tamanho; j >= 1; j--) {
      soma += parseInt(numeros.charAt(tamanho - j), 10) * pos--
      if (pos < 2) pos = 9
    }

    resultado = soma % 11 < 2 ? 0 : 11 - (soma % 11)
    return resultado === parseInt(digitos.charAt(1), 10)
  }

  function montarLogradouroComercial(raw) {
    var tipoVia = (raw.descricao_tipo_de_logradouro || '').trim()
    var nomeVia = (raw.logradouro || '').trim()
    var logCombinado = nomeVia
    if (tipoVia && nomeVia && !nomeVia.toLowerCase().startsWith(tipoVia.toLowerCase())) {
      logCombinado = tipoVia + ' ' + nomeVia
    } else if (!nomeVia && tipoVia) {
      logCombinado = tipoVia
    } else if (!nomeVia && raw.bairro) {
      logCombinado = (raw.bairro || '').trim()
    }

    var num = (raw.numero || '').trim()
    var numUpper = num.toUpperCase()
    var temNum =
      num !== '' &&
      numUpper !== 'S/N' &&
      numUpper !== 'SN' &&
      numUpper !== 'SEM NUMERO' &&
      numUpper !== 'SEM NÚMERO' &&
      numUpper !== '0'

    if (temNum) {
      logCombinado = logCombinado ? logCombinado + ', nº ' + num : 'Nº ' + num
    } else if (numUpper === 'S/N' || numUpper === 'SN') {
      logCombinado = logCombinado ? logCombinado + ', S/N' : 'S/N'
    }

    if (raw.complemento && raw.complemento.trim()) {
      logCombinado = logCombinado
        ? logCombinado + ' - ' + raw.complemento.trim()
        : raw.complemento.trim()
    }

    var partes = []
    if (logCombinado) partes.push(logCombinado)
    if (raw.bairro && raw.bairro.trim()) {
      var b = raw.bairro.trim()
      if (
        !logCombinado ||
        (logCombinado !== b && !logCombinado.toLowerCase().startsWith(b.toLowerCase()))
      ) {
        partes.push(b)
      }
    }

    return partes.join(', ')
  }

  var clientesCol
  try {
    clientesCol = $app.findCollectionByNameOrId('clientes')
  } catch (e) {
    console.error('[CRON] Coleção clientes não encontrada:', e)
    return
  }

  var records = []
  try {
    records = $app.findRecordsByFilter(
      'clientes',
      'tipo = "pj" || cnpj != "" || cpf_cnpj != ""',
      '-created',
      500,
      0,
    )
  } catch (err) {
    console.error('[CRON] Erro ao buscar clientes no PocketBase:', err)
    return
  }

  var clientesElegiveis = []
  for (var i = 0; i < records.length; i++) {
    var rec = records[i]
    var rawCnpj = rec.getString('cnpj') || rec.getString('cpf_cnpj')
    var digits = limparCnpjDigits(rawCnpj)
    if (digits.length === 14 && validarCnpjDigits(digits)) {
      clientesElegiveis.push({
        record: rec,
        cnpj: digits,
        id: rec.id,
        nome: rec.getString('nome'),
      })
    }
  }

  var total = clientesElegiveis.length
  console.log('[CRON] Clientes elegíveis com CNPJ válido encontrados:', total)

  if (total === 0) {
    console.log('[CRON] Nenhum cliente elegível com CNPJ para atualizar.')
    return
  }

  var atualizados = 0
  var semMudanca = 0
  var erros = 0

  // Throttle: 20.500 ms (~3 consultas por minuto)
  var THROTTLE_MS = 20500

  for (var idx = 0; idx < total; idx++) {
    var item = clientesElegiveis[idx]
    var clienteRec = item.record
    var cnpjDigits = item.cnpj
    var nomeCliente = item.nome

    console.log(
      '[CRON] [' +
        (idx + 1) +
        '/' +
        total +
        '] Consultando CNPJ ' +
        cnpjDigits +
        ' (' +
        nomeCliente +
        ')...',
    )

    try {
      var res = $http.send({
        url: 'https://brasilapi.com.br/api/cnpj/v1/' + cnpjDigits,
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Infolegis-Financial-System/1.0',
        },
        timeout: 25,
      })

      var dadosReceita = null

      if (res.statusCode === 200 && res.raw) {
        dadosReceita = JSON.parse(res.raw)
      }

      // Se a BrasilAPI não respondeu com sucesso, OU se respondeu mas logradouro ou número vieram vazios,
      // consulta a ReceitaWS para completar as lacunas
      var logradouroVazio =
        !dadosReceita || !dadosReceita.logradouro || !dadosReceita.logradouro.trim()
      var numeroVazio =
        !dadosReceita ||
        !dadosReceita.numero ||
        dadosReceita.numero.trim() === '' ||
        dadosReceita.numero.trim().toUpperCase() === 'S/N' ||
        dadosReceita.numero.trim().toUpperCase() === 'SN' ||
        dadosReceita.numero.trim().toUpperCase() === 'SEM NUMERO' ||
        dadosReceita.numero.trim().toUpperCase() === 'SEM NÚMERO' ||
        dadosReceita.numero.trim() === '0'

      if (!dadosReceita || logradouroVazio || numeroVazio) {
        console.log(
          '[CRON] BrasilAPI incompleta ou indisponível para ' +
            cnpjDigits +
            ', consultando ReceitaWS...',
        )
        var resFallback = $http.send({
          url: 'https://www.receitaws.com.br/v1/cnpj/' + cnpjDigits,
          method: 'GET',
          headers: {
            Accept: 'application/json',
          },
          timeout: 25,
        })
        if (resFallback.statusCode === 200 && resFallback.raw) {
          var fb = JSON.parse(resFallback.raw)
          if (fb.status !== 'ERROR') {
            var fbMapeado = {
              razao_social: fb.nome,
              nome_fantasia: fb.fantasia,
              descricao_situacao_cadastral: fb.situacao,
              data_situacao_cadastral: fb.data_situacao,
              cnae_fiscal:
                fb.atividade_principal && fb.atividade_principal[0]
                  ? fb.atividade_principal[0].code
                  : '',
              cnae_fiscal_descricao:
                fb.atividade_principal && fb.atividade_principal[0]
                  ? fb.atividade_principal[0].text
                  : '',
              natureza_juridica: fb.natureza_juridica,
              porte: fb.porte,
              data_inicio_atividade: fb.abertura,
              capital_social: fb.capital_social
                ? parseFloat(String(fb.capital_social).replace(',', '.'))
                : undefined,
              logradouro: fb.logradouro,
              numero: fb.numero,
              complemento: fb.complemento,
              bairro: fb.bairro,
              municipio: fb.municipio,
              uf: fb.uf,
              cep: fb.cep,
            }

            if (!dadosReceita) {
              dadosReceita = fbMapeado
            } else {
              // Mescla preenchendo lacunas vazias da BrasilAPI com ReceitaWS
              if (logradouroVazio && fbMapeado.logradouro) {
                dadosReceita.logradouro = fbMapeado.logradouro
              }
              if (numeroVazio && fbMapeado.numero) {
                dadosReceita.numero = fbMapeado.numero
              }
              if (!dadosReceita.bairro && fbMapeado.bairro) {
                dadosReceita.bairro = fbMapeado.bairro
              }
              if (!dadosReceita.complemento && fbMapeado.complemento) {
                dadosReceita.complemento = fbMapeado.complemento
              }
              if (!dadosReceita.cidade && fbMapeado.municipio) {
                dadosReceita.municipio = fbMapeado.municipio
              }
              if (!dadosReceita.uf && fbMapeado.uf) {
                dadosReceita.uf = fbMapeado.uf
              }
              if (!dadosReceita.cep && fbMapeado.cep) {
                dadosReceita.cep = fbMapeado.cep
              }
            }
          }
        }
      }

      if (!dadosReceita) {
        erros++
        console.warn('[CRON] Falha na consulta de CNPJ para ' + nomeCliente)
      } else {
        var mudou = false
        var campos = []

        // Razão Social
        var novaRazao = (dadosReceita.razao_social || '').trim()
        if (
          novaRazao &&
          clienteRec.getString('nome').trim().toUpperCase() !== novaRazao.toUpperCase()
        ) {
          clienteRec.set('nome', novaRazao)
          mudou = true
          campos.push('razão social')
        }

        // Situação Cadastral
        var novaSituacao = (
          dadosReceita.descricao_situacao_cadastral ||
          dadosReceita.situacao ||
          ''
        )
          .trim()
          .toUpperCase()
        if (
          novaSituacao &&
          clienteRec.getString('situacao_cadastral').trim().toUpperCase() !== novaSituacao
        ) {
          clienteRec.set('situacao_cadastral', novaSituacao)
          mudou = true
          campos.push('situação cadastral')
        }
        if (dadosReceita.data_situacao_cadastral) {
          clienteRec.set('data_situacao_cadastral', dadosReceita.data_situacao_cadastral)
        }

        // Nome Fantasia
        var novoFantasia = (dadosReceita.nome_fantasia || '').trim()
        if (
          novoFantasia &&
          clienteRec.getString('nome_fantasia').trim().toUpperCase() !== novoFantasia.toUpperCase()
        ) {
          clienteRec.set('nome_fantasia', novoFantasia)
          mudou = true
          campos.push('nome fantasia')
        }

        // Endereço / Logradouro Comercial
        var enderecoConsolidado = montarLogradouroComercial(dadosReceita)
        if (
          enderecoConsolidado &&
          clienteRec.getString('endereco').trim().toUpperCase() !==
            enderecoConsolidado.toUpperCase()
        ) {
          clienteRec.set('endereco', enderecoConsolidado)
          mudou = true
          campos.push('logradouro comercial')
        }

        // Cidade
        var novaCidade = (dadosReceita.municipio || '').trim()
        if (
          novaCidade &&
          clienteRec.getString('cidade').trim().toUpperCase() !== novaCidade.toUpperCase()
        ) {
          clienteRec.set('cidade', novaCidade)
          mudou = true
          campos.push('cidade')
        }

        // UF
        var novaUf = (dadosReceita.uf || '').trim().toUpperCase()
        if (novaUf && clienteRec.getString('estado').trim().toUpperCase() !== novaUf) {
          clienteRec.set('estado', novaUf)
          mudou = true
          campos.push('UF')
        }

        // CEP
        var novoCep = (dadosReceita.cep || '').replace(/\D/g, '')
        var cepAtual = (clienteRec.getString('cep') || '').replace(/\D/g, '')
        if (novoCep && novoCep !== cepAtual) {
          clienteRec.set('cep', dadosReceita.cep)
          mudou = true
          campos.push('CEP')
        }

        // CNAE
        var cnaeCod = dadosReceita.cnae_fiscal || dadosReceita.cnae_principal_codigo
        if (cnaeCod) {
          var cnaeStr = String(cnaeCod).replace(/\D/g, '')
          if (cnaeStr && clienteRec.getString('cnae_principal_codigo') !== cnaeStr) {
            clienteRec.set('cnae_principal_codigo', cnaeStr)
            mudou = true
            campos.push('código CNAE')
          }
        }
        if (dadosReceita.cnae_fiscal_descricao) {
          clienteRec.set('cnae_principal_descricao', dadosReceita.cnae_fiscal_descricao)
        }

        // Capital Social
        if (dadosReceita.capital_social !== undefined && dadosReceita.capital_social !== null) {
          var capNum = parseFloat(String(dadosReceita.capital_social).replace(',', '.'))
          if (!isNaN(capNum)) {
            var capAtual = clienteRec.getFloat('capital_social')
            if (Math.abs(capAtual - capNum) > 0.01) {
              clienteRec.set('capital_social', capNum)
              mudou = true
              campos.push('capital social')
            }
          }
        }

        // Natureza e Porte
        if (dadosReceita.natureza_juridica) {
          clienteRec.set('natureza_juridica', dadosReceita.natureza_juridica)
        }
        if (dadosReceita.porte) {
          clienteRec.set('porte', dadosReceita.porte)
        }

        // PRESERVAÇÃO DE SÓCIO/CPF:
        // Nenhum campo de pessoa física/sócio é alterado aqui!
        // nome_socio, cpf, endereco_socio, cidade_socio, estado_socio, cep_socio permanecem intactos.

        if (mudou) {
          $app.save(clienteRec)
          atualizados++
          console.log('[CRON] Cliente atualizado: ' + item.nome + ' (' + campos.join(', ') + ')')
        } else {
          semMudanca++
          console.log('[CRON] Sem mudanças para: ' + item.nome)
        }
      }
    } catch (errLoop) {
      erros++
      console.error('[CRON] Erro ao processar cliente ' + item.nome + ':', errLoop)
    }

    if (idx < total - 1) {
      sleep(THROTTLE_MS)
    }
  }

  console.log(
    '[CRON] Rotina semanal de CNPJs finalizada. Total: ' +
      total +
      ' | Atualizados: ' +
      atualizados +
      ' | Sem mudança: ' +
      semMudanca +
      ' | Erros: ' +
      erros,
  )

  // Gravar registro na tabela audit_log
  try {
    var auditCol = $app.findCollectionByNameOrId('audit_log')
    var auditRec = new Record(auditCol)
    auditRec.set('acao', 'Atualização Automática Semanal de CNPJs')
    auditRec.set('area', 'Clientes')
    auditRec.set(
      'detalhe',
      'Job automático de madrugada concluído: ' +
        total +
        ' CNPJs verificados. ' +
        atualizados +
        ' atualizados, ' +
        semMudanca +
        ' sem mudança, ' +
        erros +
        ' erros/inaptos.',
    )
    $app.save(auditRec)
    console.log('[CRON] Registro de auditoria gravado com sucesso.')
  } catch (errAudit) {
    console.warn('[CRON] Erro ao gravar registro na audit_log:', errAudit)
  }
})
