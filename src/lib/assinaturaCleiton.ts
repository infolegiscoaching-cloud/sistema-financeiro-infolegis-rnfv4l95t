import assinaturaNovaImg from '@/assets/assinatura-cleiton-a7264.png'

// Assinatura oficial do Sr. Cleiton da Silva Frutuoso
// Traço azul-tinta sobre fundo branco (caligrafia cursiva estilizada)
export const ASSINATURA_CLEITON_URL: string = assinaturaNovaImg

let processedDataUrlCache: string | null = null

/**
 * Retorna a imagem da assinatura pronta para impressão e renderização nos PDFs.
 * A nova assinatura enviada pelo usuário possui traço azul-tinta sobre fundo branco já limpo,
 * podendo ser utilizada diretamente ou como dataURL/asset nos documentos.
 */
export async function getAssinaturaProcessadaDataUrl(): Promise<string> {
  if (processedDataUrlCache) {
    return processedDataUrlCache
  }

  // Se já for data URL ou se puder ser usada diretamente
  if (ASSINATURA_CLEITON_URL.startsWith('data:')) {
    processedDataUrlCache = ASSINATURA_CLEITON_URL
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
        // Se o fundo for muito escuro/preto (caso receba imagem invertida),
        // converte para traço azul sobre transparente. Se for fundo branco/claro, preserva.
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const data = imgData.data

        // Checar cantos para saber se fundo é escuro ou branco/claro
        const cornerR = data[0]
        const cornerG = data[1]
        const cornerB = data[2]
        const cornerBrightness = (cornerR * 299 + cornerG * 587 + cornerB * 114) / 1000

        if (cornerBrightness < 50) {
          // Fundo escuro -> converter pixels escuros em transparentes e traço em azul caneta
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i]
            const g = data[i + 1]
            const b = data[i + 2]
            const brightness = (r * 299 + g * 587 + b * 114) / 1000

            if (brightness < 45) {
              data[i + 3] = 0
            } else {
              const alphaFactor = Math.min(1, (brightness - 40) / 120)
              data[i] = 30 // R
              data[i + 1] = 58 // G
              data[i + 2] = 138 // B (#1e3a8a)
              data[i + 3] = Math.round(alphaFactor * 255)
            }
          }
          ctx.putImageData(imgData, 0, 0)
        }

        processedDataUrlCache = canvas.toDataURL('image/png')
        resolve(processedDataUrlCache)
      } catch (err) {
        console.warn('Fallback para URL direta da assinatura:', err)
        resolve(ASSINATURA_CLEITON_URL)
      }
    }

    img.onerror = () => {
      console.warn('Erro ao carregar imagem de assinatura do Cleiton, usando asset direto')
      resolve(ASSINATURA_CLEITON_URL)
    }

    img.src = ASSINATURA_CLEITON_URL
  })
}
