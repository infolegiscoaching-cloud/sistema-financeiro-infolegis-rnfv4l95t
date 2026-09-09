// URL direta e fallback da assinatura do Cleiton da Silva Frutuoso
export const ASSINATURA_CLEITON_URL =
  'https://dagtlwojkqyivnjgveda.supabase.co/storage/v1/object/public/message-attachments/abb44a9d-57e0-49f8-bd63-25835ec8c02b/assinatura-cleiton.png'

let processedDataUrlCache: string | null = null

/**
 * Processa a imagem da assinatura removendo o fundo preto/escuro
 * através de um canvas HTML5, transformando pixels pretos/escuros em transparentes
 * ou gerando uma versão com traço escuro/azul sobre fundo transparente/branco.
 */
export async function getAssinaturaProcessadaDataUrl(): Promise<string> {
  if (processedDataUrlCache) {
    return processedDataUrlCache
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = img.naturalWidth || img.width
        canvas.height = img.naturalHeight || img.height
        const ctx = canvas.getContext('2d')

        if (!ctx) {
          resolve(ASSINATURA_CLEITON_URL)
          return
        }

        ctx.drawImage(img, 0, 0)
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const data = imgData.data

        // A imagem original possui fundo preto/escuro e o traço da caneta em azul/branco/cinza
        // Ou o traço é claro e o fundo escuro.
        // Vamos percorrer os pixels: se o brilho for muito baixo (fundo preto), tornamos alfa = 0.
        // Se for o traço (brilho perceptível), tornamos a cor um tom azul caneta escuro (#1F3864 ou #172554)
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const brightness = (r * 299 + g * 587 + b * 114) / 1000

          if (brightness < 45) {
            // Fundo escuro -> transparente
            data[i + 3] = 0
          } else {
            // Traço da assinatura: ajustar alfa proporcional e converter cor para caneta azul escuro (#1e3a8a)
            const alphaFactor = Math.min(1, (brightness - 40) / 120)
            data[i] = 20 // R
            data[i + 1] = 40 // G
            data[i + 2] = 90 // B
            data[i + 3] = Math.round(alphaFactor * 255)
          }
        }

        ctx.putImageData(imgData, 0, 0)
        processedDataUrlCache = canvas.toDataURL('image/png')
        resolve(processedDataUrlCache)
      } catch (err) {
        console.warn('Não foi possível processar a assinatura via canvas:', err)
        resolve(ASSINATURA_CLEITON_URL)
      }
    }

    img.onerror = () => {
      console.warn('Erro ao carregar imagem de assinatura do Cleiton')
      resolve('')
    }

    img.src = ASSINATURA_CLEITON_URL
  })
}
