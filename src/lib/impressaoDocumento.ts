/**
 * Utilitário de impressão dedicada e isolada para documentos e contratos (A4)
 *
 * Resolve problemas comuns com `window.print()` direto:
 * 1. No celular (iOS Safari, Android Chrome): `window.print()` direto na página cheia
 *    frequentemente falha ou é ignorado devido a estruturas com overflow, abas, barras de rolagem
 *    e regras `@media print` complexas. O iframe isolado garante execução nativa e, se o navegador
 *    bloquear, fornece fallback imediato abrindo nova aba/janela limpa e pré-formatada.
 * 2. No desktop: evita vazamento de margens da interface, cabeçalhos do sistema, scrolls
 *    e deslocamento lateral à direita, isolando todo o CSS em folha A4 (210mm × 297mm) centrada
 *    com margens zeradas no body e rodapés ancorados a 1,2 cm da borda inferior.
 */

export interface OpcoesImpressaoDocumento {
  /** Título exibido na barra/aba de impressão */
  titulo?: string
  /** Força fallback em nova janela/aba se solicitado ou detectado dispositivo móvel específico */
  preferirNovaJanelaMobile?: boolean
  /** Callback executado após o término ou fechamento do fluxo de impressão */
  aoConcluir?: () => void
  /** Callback executado em caso de erro */
  aoErro?: (erro: Error) => void
}

/**
 * Monta o HTML completo e autocontido para impressão de documento A4
 */
export function gerarHtmlDocumentoImpressaoCompleto(
  conteudoHtml: string,
  titulo: string = 'Documento — Infolegis',
): string {
  const htmlLimpo = conteudoHtml.trim()

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0" />
  <title>${titulo}</title>
  <style>
    /* Reset total e isolamento de estilos de página */
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    @page {
      size: A4 portrait;
      margin: 0;
    }

    html, body {
      margin: 0 !important;
      padding: 0 !important;
      background: #ffffff !important;
      color: #000000 !important;
      width: 100% !important;
      font-family: Arial, Helvetica, "Nimbus Sans L", sans-serif;
      -webkit-font-smoothing: antialiased;
      -moz-osx-font-smoothing: grayscale;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* Container de centralização na tela (caso aberto em aba avulsa) */
    .print-wrapper {
      width: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-start;
      margin: 0 auto;
      padding: 0;
      background: #ffffff;
    }

    /* Regras de folha A4 exata (210mm x 297mm) */
    .doc-page {
      position: relative !important;
      box-sizing: border-box !important;
      width: 210mm !important;
      max-width: 210mm !important;
      min-width: 210mm !important;
      min-height: 296.8mm !important;
      height: 296.8mm !important;
      max-height: 296.8mm !important;
      margin: 0 auto !important;
      padding-top: 1.5cm;
      padding-bottom: 2.8cm;
      padding-left: 3cm;
      padding-right: 2cm;
      background-color: #ffffff !important;
      color: #000000 !important;
      page-break-after: always !important;
      break-after: page !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      overflow: hidden !important;
      display: flex !important;
      flex-direction: column !important;
    }

    /* Ficha cadastral: 1 página com padding próprio */
    .doc-page-ficha {
      padding: 0.8cm 1cm 1.2cm 1cm !important;
      text-align: center !important;
    }

    /* Termo de entrega de boletos */
    .doc-page-termo {
      padding: 1.27cm 1.27cm 2.8cm 1.27cm !important;
      text-align: justify !important;
    }

    /* Última folha não força quebra de página */
    .doc-page:last-child,
    .doc-page:last-of-type,
    .doc-page-ultima {
      page-break-after: auto !important;
      break-after: auto !important;
    }

    /* Rodapé do contrato: ancoragem absoluta a 1,2 cm da borda inferior */
    .doc-rodape-contrato {
      position: absolute !important;
      bottom: 1.2cm !important;
      left: 3cm !important;
      right: 2cm !important;
      box-sizing: border-box !important;
      border-top: 0.8px solid #cbd5e1 !important;
      padding-top: 8px !important;
      display: flex !important;
      align-items: flex-end !important;
      justify-content: space-between !important;
      min-height: 40px !important;
    }

    /* Rubrica lateral de autenticidade no canto direito */
    .doc-rubrica-lateral {
      position: absolute !important;
      right: 0.6cm !important;
      top: 45% !important;
      transform: translateY(-50%) rotate(90deg) !important;
      transform-origin: center right !important;
      display: flex !important;
      flex-direction: column !important;
      align-items: center !important;
      justify-content: center !important;
      opacity: 0.88 !important;
      pointer-events: none !important;
      z-index: 10 !important;
    }

    /* Selo de autenticidade digital Infolegis (integrado na folha final) */
    .doc-selo-autenticidade-integrado {
      box-sizing: border-box !important;
      width: 100% !important;
      max-width: 100% !important;
      margin: 6px 0 0 0 !important;
      padding: 8px 14px !important;
      border: 1.5px solid #16a34a !important;
      background-color: #f0fdf4 !important;
      border-radius: 6px !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    .doc-selo-autenticidade-integrado * {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    /* Selo de auditoria/assinatura pós-documento (fallback) */
    .doc-page-assinatura-extra {
      box-sizing: border-box !important;
      width: 210mm !important;
      max-width: 210mm !important;
      margin: 0.8cm auto 0 auto !important;
      padding: 0 1.5cm !important;
      page-break-before: auto !important;
      break-before: auto !important;
      page-break-inside: avoid !important;
      break-inside: avoid !important;
    }

    /* Imagens sempre visíveis com nitidez */
    img {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      image-rendering: auto;
    }

    /* Assinatura do Cleiton com preto intenso e alto contraste em tela e impressão */
    .img-assinatura-cleiton {
      filter: brightness(0%) contrast(200%) !important;
      -webkit-filter: brightness(0%) contrast(200%) !important;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    @media screen {
      body {
        background: #f1f5f9 !important;
        padding: 20px 0 !important;
      }
      .print-wrapper {
        background: transparent !important;
        gap: 20px;
      }
      .doc-page {
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.12) !important;
      }
      /* Barra de aviso apenas quando visualizado na tela */
      .mobile-print-banner {
        width: 210mm;
        max-width: 95vw;
        background: #0F4C81;
        color: #ffffff;
        padding: 12px 16px;
        border-radius: 8px;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
        font-size: 13px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        margin-bottom: 12px;
        box-shadow: 0 2px 8px rgba(15, 76, 129, 0.25);
      }
      .mobile-print-banner button {
        background: #ffffff;
        color: #0F4C81;
        border: none;
        padding: 8px 14px;
        border-radius: 6px;
        font-weight: 700;
        font-size: 12px;
        cursor: pointer;
      }
    }

    @media print {
      body {
        background: #ffffff !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      .mobile-print-banner {
        display: none !important;
      }
      .print-wrapper {
        gap: 0 !important;
      }
      .doc-page {
        box-shadow: none !important;
        margin: 0 !important;
      }
      .img-assinatura-cleiton {
        filter: brightness(0%) contrast(200%) !important;
        -webkit-filter: brightness(0%) contrast(200%) !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-wrapper">
    <div class="mobile-print-banner">
      <span>📄 <strong>Visualização para Impressão / Salvar PDF</strong></span>
      <button onclick="window.print()">Imprimir Agora</button>
    </div>
    ${htmlLimpo}
  </div>
</body>
</html>`
}

/**
 * Detecta se o dispositivo atual é móvel (iOS Safari, Android Chrome, etc.)
 */
export function isDispositivoMovel(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return false
  }
  const ua =
    navigator.userAgent || navigator.vendor || (window as unknown as { opera?: string }).opera || ''
  return /android|iphone|ipad|ipod|blackberry|iemobile|opera mini|mobile/i.test(ua)
}

/**
 * Abre o documento em uma nova aba para visualização e impressão nativa (fallback confiável no celular)
 */
export function abrirImpressaoEmNovaJanela(
  conteudoHtml: string,
  titulo: string = 'Documento — Infolegis',
): Window | null {
  const htmlCompleto = gerarHtmlDocumentoImpressaoCompleto(conteudoHtml, titulo)

  // Em navegadores móveis, criar uma janela vazia e escrever nela ou via Blob/URL
  const novaJanela = window.open('', '_blank')
  if (novaJanela) {
    try {
      novaJanela.document.open()
      novaJanela.document.write(htmlCompleto)
      novaJanela.document.close()

      // Tenta disparar o print após renderização completa dos assets/imagens
      const dispararPrint = () => {
        try {
          novaJanela.focus()
          novaJanela.print()
        } catch (_) {
          /* Fallback silencioso mantendo o documento aberto para o usuário usar menu do navegador */
        }
      }

      if (novaJanela.document.readyState === 'complete') {
        setTimeout(dispararPrint, 250)
      } else {
        novaJanela.onload = () => setTimeout(dispararPrint, 250)
      }
      return novaJanela
    } catch (_) {
      // Se falhar o document.write por restrições de cross-origin ou sandbox, prossegue para Blob
    }
  }

  // Fallback seguro via Blob URL
  try {
    const blob = new Blob([htmlCompleto], { type: 'text/html;charset=utf-8' })
    const blobUrl = URL.createObjectURL(blob)
    const janelaBlob = window.open(blobUrl, '_blank')
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000)
    return janelaBlob
  } catch (err) {
    console.error('Falha ao abrir visualização em nova janela:', err)
    return null
  }
}

/**
 * Executa a impressão isolada do documento através de um iframe dedicado e oculto.
 *
 * Garante:
 * - CSS 100% isolado (regras A4 210mm x 297mm, sem herança da interface do app);
 * - Carregamento prévio de imagens (assinatura, logos, rubricas);
 * - Descarte automático do iframe após o término da impressão;
 * - Fallback inteligente para nova aba caso o iframe seja bloqueado ou falhe no mobile.
 */
export function imprimirDocumentoViaIframe(
  conteudoHtml: string,
  opcoes?: OpcoesImpressaoDocumento,
): void {
  const titulo = opcoes?.titulo || 'Documento Oficial — Infolegis'
  const htmlCompleto = gerarHtmlDocumentoImpressaoCompleto(conteudoHtml, titulo)

  // Se estiver no mobile ou explicitamente solicitado, tenta iframe com fallback garantido
  const ehMovel = isDispositivoMovel()

  // No mobile, alguns webviews ou iOS Safari não suportam contentWindow.print() em iframes ocultos.
  // Criamos o iframe mas se contentWindow.print não existir ou lançar erro, usamos fallback imediatamente.
  const iframe = document.createElement('iframe')
  iframe.setAttribute(
    'style',
    'position:fixed;top:-10000px;left:-10000px;width:210mm;height:297mm;border:0;opacity:0;pointer-events:none;z-index:-1;',
  )
  iframe.setAttribute('title', 'Área de Impressão Isolada')
  document.body.appendChild(iframe)

  let removido = false
  const limparIframe = () => {
    if (!removido) {
      removido = true
      try {
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe)
        }
      } catch (_) {
        /* ignora */
      }
      opcoes?.aoConcluir?.()
    }
  }

  const executarFallback = () => {
    limparIframe()
    abrirImpressaoEmNovaJanela(conteudoHtml, titulo)
  }

  try {
    const doc = iframe.contentWindow?.document || iframe.contentDocument
    if (!doc || !iframe.contentWindow) {
      executarFallback()
      return
    }

    doc.open()
    doc.write(htmlCompleto)
    doc.close()

    const janelaIframe = iframe.contentWindow

    const iniciarImpressao = () => {
      try {
        // Aguarda carregamento de todas as imagens internas para que a assinatura e logo saiam nítidas
        const imagens = Array.from(doc.images || [])
        const promessasImagens = imagens.map((img) => {
          if (img.complete) return Promise.resolve()
          return new Promise<void>((resolve) => {
            img.onload = () => resolve()
            img.onerror = () => resolve()
            setTimeout(resolve, 1500) // timeout de segurança por imagem
          })
        })

        Promise.all(promessasImagens).then(() => {
          try {
            janelaIframe.focus()

            // Registra listener para remover o iframe após a janela de impressão fechar
            if ('onafterprint' in janelaIframe) {
              janelaIframe.onafterprint = () => {
                limparIframe()
              }
            }

            // Timeout de contingência caso onafterprint não seja acionado
            setTimeout(
              () => {
                limparIframe()
              },
              ehMovel ? 60000 : 30000,
            )

            // Chamada de impressão
            if (typeof janelaIframe.print === 'function') {
              janelaIframe.print()
            } else {
              executarFallback()
            }
          } catch (errPrint) {
            console.warn('contentWindow.print() falhou no iframe, acionando fallback:', errPrint)
            executarFallback()
          }
        })
      } catch (errGeral) {
        console.warn('Erro ao preparar impressão no iframe:', errGeral)
        executarFallback()
      }
    }

    if (doc.readyState === 'complete') {
      setTimeout(iniciarImpressao, 150)
    } else {
      iframe.onload = () => setTimeout(iniciarImpressao, 150)
    }
  } catch (err) {
    console.warn('Falha ao instanciar impressão por iframe:', err)
    executarFallback()
  }
}
