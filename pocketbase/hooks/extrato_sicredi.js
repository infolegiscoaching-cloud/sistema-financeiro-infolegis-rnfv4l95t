// Hook para extração e leitura de extratos/relatórios em PDF (ex.: Relatório bancário Sicredi)
// Utiliza $documents.toMarkdown conforme diretrizes do Skip Cloud para extração fiel e estruturada server-side.

routerAdd(
  'POST',
  '/backend/v1/extrato/extrair-pdf',
  (e) => {
    try {
      const authUser = e.auth
      if (!authUser) {
        return e.unauthorizedError('A requisição requer token de autenticação válido.')
      }

      const files = e.findUploadedFiles('arquivo')
      if (!files || files.length === 0) {
        return e.badRequestError('Nenhum arquivo PDF foi enviado no campo "arquivo".')
      }

      const uploadedFile = files[0]
      let markdown = ''
      let truncated = false

      try {
        const result = $documents.toMarkdown({ file: uploadedFile })
        markdown = result.markdown || ''
        truncated = !!result.truncated
      } catch (errDoc) {
        if (errDoc && (errDoc.status === 422 || String(errDoc).includes('OCR is required'))) {
          return e.json(422, {
            error:
              'O documento enviado parece ser uma imagem digitalizada ou não possui camada de texto pesquisável. Por favor, envie o PDF original emitido diretamente pelo Sicredi / Internet Banking.',
            ocrRequired: true,
          })
        }
        if (errDoc && errDoc.status === 413) {
          return e.json(413, {
            error: 'O arquivo PDF excede o limite máximo permitido de 10 MB.',
          })
        }
        return e.json(500, {
          error: 'Falha ao processar a camada de texto do documento: ' + String(errDoc),
        })
      }

      return e.json(200, {
        success: true,
        fileName: uploadedFile.name,
        markdown: markdown,
        truncated: truncated,
      })
    } catch (err) {
      console.log('Erro na rota /backend/v1/extrato/extrair-pdf:', err)
      return e.json(500, {
        success: false,
        error: String(err),
      })
    }
  },
  $apis.requireAuth(),
)
