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
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const data = imgData.data

        // Processamento para tornar a assinatura do Sr. Cleiton visível, forte e nítida (preto/negrito):
        // Para todo pixel com alfa > 15 e luminosidade < 240, força r=g=b=0 e eleva o alfa (a = min(255, a * 2.5)).
        // Se o fundo for branco/claro (luminosidade >= 240), torna transparente para não sobrepor linhas do contrato.
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const a = data[i + 3]
          const brightness = (r * 299 + g * 587 + b * 114) / 1000

          if (a > 15 && brightness < 240) {
            // Traço da assinatura: força preto puro e amplifica opacidade
            data[i] = 0
            data[i + 1] = 0
            data[i + 2] = 0
            data[i + 3] = Math.min(255, Math.round(a * 2.5))
          } else {
            // Fundo claro ou pixel muito transparente: transparente
            data[i + 3] = 0
          }
        }
        ctx.putImageData(imgData, 0, 0)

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
