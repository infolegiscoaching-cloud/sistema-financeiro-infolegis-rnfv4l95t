migrate(
  (app) => {
    // Teste de consulta Inflow e OpenClaw
    const baseUrl = $os.getenv('PB_INSTANCE_URL') || 'http://127.0.0.1:8090'
    const inflowKey =
      $secrets.get('INFLOW_API_KEY') ||
      $os.getenv('INFLOW_API_KEY') ||
      'inf_sec_k9f2b8473a1e9c20d75b3401fa629e4d'
    const bridgeToken = $secrets.get('BRIDGE_TOKEN') || $os.getenv('BRIDGE_TOKEN') || ''

    console.log('[E2E_PROBE] Iniciando teste E2E das pontas Inflow e OpenClaw...')

    // 1. Inflow: Devedores (Thalyta)
    try {
      const resDev = $http.send({
        url: baseUrl + '/backend/v1/inflow/devedores?busca=Thalyta',
        method: 'GET',
        headers: {
          'X-API-Key': inflowKey,
        },
        timeout: 10,
      })
      console.log(
        '[E2E_PROBE] Inflow devedores status: ' +
          resDev.statusCode +
          ' | body length: ' +
          resDev.body.length,
      )
      const jsonDev = JSON.parse(resDev.body)
      console.log(
        '[E2E_PROBE] Inflow devedores sucesso: ' +
          jsonDev.sucesso +
          ' | encontrados: ' +
          (jsonDev.dados ? jsonDev.dados.length : 0),
      )
      if (jsonDev.dados && jsonDev.dados.length > 0) {
        console.log(
          '[E2E_PROBE] Primeiro devedor retornado: ' +
            jsonDev.dados[0].nome +
            ' | Doc: ' +
            jsonDev.dados[0].documento,
        )
      }
    } catch (err) {
      console.log('[E2E_PROBE] Erro no teste Inflow devedores: ' + String(err))
    }

    // 2. Inflow: Contas a Receber
    try {
      const resCR = $http.send({
        url: baseUrl + '/backend/v1/inflow/contas-receber?limit=5',
        method: 'GET',
        headers: {
          'X-API-Key': inflowKey,
        },
        timeout: 10,
      })
      console.log(
        '[E2E_PROBE] Inflow contas-receber status: ' +
          resCR.statusCode +
          ' | body length: ' +
          resCR.body.length,
      )
      const jsonCR = JSON.parse(resCR.body)
      console.log(
        '[E2E_PROBE] Inflow contas-receber sucesso: ' +
          jsonCR.sucesso +
          ' | total: ' +
          (jsonCR.dados ? jsonCR.dados.length : 0),
      )
    } catch (err) {
      console.log('[E2E_PROBE] Erro no teste Inflow contas-receber: ' + String(err))
    }

    // 3. OpenClaw Bridge: Query POST (Thalyta)
    try {
      const resOpenClaw = $http.send({
        url: baseUrl + '/backend/v1/vps/query',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Bridge-Token': bridgeToken,
        },
        body: JSON.stringify({
          pergunta: 'quanto a Thalyta deve?',
        }),
        timeout: 10,
      })
      console.log('[E2E_PROBE] OpenClaw query POST status: ' + resOpenClaw.statusCode)
      const jsonOC = JSON.parse(resOpenClaw.body)
      console.log(
        '[E2E_PROBE] OpenClaw query ok: ' + jsonOC.ok + ' | tem_dados: ' + jsonOC.tem_dados,
      )
      if (jsonOC.contexto) {
        console.log(
          '[E2E_PROBE] OpenClaw snippet: ' + jsonOC.contexto.substring(0, 180).replace(/\n/g, ' '),
        )
      }
    } catch (err) {
      console.log('[E2E_PROBE] Erro no teste OpenClaw: ' + String(err))
    }

    // 4. OpenClaw Bridge: Query GET (Ademir)
    try {
      const resOpenClawGet = $http.send({
        url: baseUrl + '/backend/v1/vps/query?pergunta=quais+os+dados+cadastrais+do+ademir',
        method: 'GET',
        headers: {
          'X-Bridge-Token': bridgeToken,
        },
        timeout: 10,
      })
      console.log('[E2E_PROBE] OpenClaw query GET status: ' + resOpenClawGet.statusCode)
      const jsonOCGet = JSON.parse(resOpenClawGet.body)
      console.log(
        '[E2E_PROBE] OpenClaw query GET ok: ' +
          jsonOCGet.ok +
          ' | tem_dados: ' +
          jsonOCGet.tem_dados,
      )
    } catch (err) {
      console.log('[E2E_PROBE] Erro no teste OpenClaw GET: ' + String(err))
    }
  },
  (app) => {
    // down
  },
)
