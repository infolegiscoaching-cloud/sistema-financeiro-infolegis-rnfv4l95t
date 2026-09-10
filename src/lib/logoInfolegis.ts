import logoHorizontalUploadedImg from '@/assets/logo-infolegis2-fe620.jpeg'

// Imagem oficial enviada pelo usuário (LOGO_INFOLEGIS.jpeg / logo-infolegis2-fe620.jpeg)
export const LOGO_INFOLEGIS_URL: string = logoHorizontalUploadedImg

let processedLogoDataUrlCache: string | null = null

/**
 * Remove o fundo branco/quase branco da imagem JPEG utilizando um elemento canvas em memória,
 * tornando os pixels de fundo completamente transparentes e preservando o símbolo dourado
 * e a tipografia azul-marinho "INFOLEGIS" com suavização de bordas (antialiasing).
 *
 * Retorna uma dataURL (PNG com canal alpha) que pode ser inserida diretamente no HTML dos
 * documentos sem causar o efeito de "quadrado opaco" sobre o papel branco.
 */
export async function getLogoInfolegisProcessadaDataUrl(): Promise<string> {
  if (processedLogoDataUrlCache) {
    return processedLogoDataUrlCache
  }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return LOGO_INFOLEGIS_URL
  }

  return new Promise((resolve) => {
    const img = new Image()
    img.crossOrigin = 'anonymous'

    img.onload = () => {
      try {
        const width = img.naturalWidth || img.width
        const height = img.naturalHeight || img.height

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d', { willReadFrequently: true })

        if (!ctx) {
          processedLogoDataUrlCache = LOGO_INFOLEGIS_URL
          resolve(processedLogoDataUrlCache)
          return
        }

        ctx.drawImage(img, 0, 0)
        const imgData = ctx.getImageData(0, 0, width, height)
        const data = imgData.data

        // Amostrar a cor de fundo nos 4 cantos para estimar o tom de branco/cinza do fundo
        const samplePoints = [
          0, // top-left
          (width - 1) * 4, // top-right
          (height - 1) * width * 4, // bottom-left
          ((height - 1) * width + (width - 1)) * 4, // bottom-right
        ]

        let bgRSum = 0
        let bgGSum = 0
        let bgBSum = 0
        for (const idx of samplePoints) {
          bgRSum += data[idx]
          bgGSum += data[idx + 1]
          bgBSum += data[idx + 2]
        }
        const avgBgR = bgRSum / samplePoints.length
        const avgBgG = bgGSum / samplePoints.length
        const avgBgB = bgBSum / samplePoints.length

        // Limiar de tolerância: pixels muito próximos ao fundo são tornados transparentes.
        // Tolerância de gradiente para não recortar bruscamente as bordas das letras
        const thresholdHigh = 242 // Acima disso, 100% transparente
        const thresholdLow = 215 // Entre thresholdLow e thresholdHigh, alpha proporcional

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]

          // Distância de cor euclidiana relativa ao fundo médio
          const diffR = Math.abs(r - avgBgR)
          const diffG = Math.abs(g - avgBgG)
          const diffB = Math.abs(b - avgBgB)
          const maxDiff = Math.max(diffR, diffG, diffB)

          // Brilho perceptivo padrão (ITU-R BT.601)
          const brightness = (r * 299 + g * 587 + b * 114) / 1000

          // Se for branco ou quase branco e tiver pouca saturação (cinza/branco de fundo de scanner/jpeg)
          const isNeutralLight = brightness > thresholdLow && maxDiff < 30

          if (brightness >= thresholdHigh || (isNeutralLight && brightness > 230)) {
            // Totalmente transparente
            data[i + 3] = 0
          } else if (brightness > thresholdLow && isNeutralLight) {
            // Borda suave / transição anti-aliasing
            const factor = (thresholdHigh - brightness) / (thresholdHigh - thresholdLow)
            data[i + 3] = Math.round(Math.min(255, Math.max(0, factor * 255)))
          }
        }

        ctx.putImageData(imgData, 0, 0)

        // Localizar a bounding box dos pixels visíveis (não transparentes)
        // para cortar margens vazias/brancas do JPEG e permitir que a logo
        // ocupe 100% da sua escala pretendida
        let minX = width
        let minY = height
        let maxX = -1
        let maxY = -1

        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const alpha = data[(y * width + x) * 4 + 3]
            if (alpha > 15) {
              if (x < minX) minX = x
              if (x > maxX) maxX = x
              if (y < minY) minY = y
              if (y > maxY) maxY = y
            }
          }
        }

        // Se encontrou conteúdo útil com margens vazias recortáveis
        if (maxX >= minX && maxY >= minY) {
          const cropPadding = 6
          const cropX = Math.max(0, minX - cropPadding)
          const cropY = Math.max(0, minY - cropPadding)
          const cropW = Math.min(width - cropX, maxX - minX + cropPadding * 2)
          const cropH = Math.min(height - cropY, maxY - minY + cropPadding * 2)

          const croppedCanvas = document.createElement('canvas')
          croppedCanvas.width = cropW
          croppedCanvas.height = cropH
          const croppedCtx = croppedCanvas.getContext('2d')

          if (croppedCtx) {
            croppedCtx.drawImage(canvas, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH)
            processedLogoDataUrlCache = croppedCanvas.toDataURL('image/png')
            resolve(processedLogoDataUrlCache)
            return
          }
        }

        processedLogoDataUrlCache = canvas.toDataURL('image/png')
        resolve(processedLogoDataUrlCache)
      } catch (err) {
        console.warn('Erro ao processar fundo da logo Infolegis, usando fallback:', err)
        processedLogoDataUrlCache = LOGO_INFOLEGIS_URL
        resolve(processedLogoDataUrlCache)
      }
    }

    img.onerror = () => {
      console.warn('Falha no carregamento da logo Infolegis:', LOGO_INFOLEGIS_URL)
      resolve(LOGO_INFOLEGIS_URL)
    }

    img.src = LOGO_INFOLEGIS_URL
  })
}
