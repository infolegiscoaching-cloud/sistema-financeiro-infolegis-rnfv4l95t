import { useState, useEffect, type FC, type ImgHTMLAttributes } from 'react'

// Assets salvos em alta definição extraídos dos anexos
import logoHorizontalImg from '@/assets/logo-infolegis-0d2e0.jpeg'
import logoVerticalImg from '@/assets/logo-infolegis2-c7ea3.jpeg'
import logoSidebarImg from '@/assets/logo-infolegis2-02e74.jpeg'
import logoHorizontalUploadedImg from '@/assets/logo-infolegis2-fe620.jpeg'
import { getLogoInfolegisProcessadaDataUrl } from '@/lib/logoInfolegis'

export { logoHorizontalImg, logoVerticalImg, logoSidebarImg, logoHorizontalUploadedImg }

export interface InfolegisLogoProps extends ImgHTMLAttributes<HTMLImageElement> {
  variant?: 'horizontal' | 'vertical' | 'icon' | 'sidebar'
  transparent?: boolean
}

/**
 * Logotipo oficial da INFOLEGIS
 * Versão horizontal: símbolo π dourado + "INFOLEGIS" azul marinho (#1F3864 e #B5A419)
 * Versão vertical/símbolo: símbolo π dourado + INFOLEGIS empilhado
 * Versão icon: apenas o símbolo π estilizado em coluna clássica
 *
 * Utiliza por padrão integração perfeita sem fundo opaco/retângulo claro:
 * 1) Aplica mix-blend-multiply em fundos claros
 * 2) Carrega a versão tratada com fundo 100% transparente em memória via canvas
 */
export const InfolegisLogo: FC<InfolegisLogoProps> = ({
  variant = 'horizontal',
  className = '',
  alt = 'INFOLEGIS',
  transparent = true,
  style,
  ...props
}) => {
  const [transparentDataUrl, setTransparentDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let isMounted = true
    if (transparent) {
      getLogoInfolegisProcessadaDataUrl().then((dataUrl) => {
        if (isMounted && dataUrl) {
          setTransparentDataUrl(dataUrl)
        }
      })
    }
    return () => {
      isMounted = false
    }
  }, [transparent])

  // Fallback e imagens originais para cada variante
  let fallbackSrc = logoHorizontalImg
  if (variant === 'vertical') fallbackSrc = logoVerticalImg
  if (variant === 'sidebar') fallbackSrc = logoSidebarImg

  const finalSrc = transparentDataUrl || fallbackSrc

  return (
    <img
      src={finalSrc}
      alt={alt}
      className={`object-contain select-none mix-blend-multiply ${className}`}
      loading="eager"
      style={{
        backgroundColor: 'transparent',
        ...style,
      }}
      {...props}
    />
  )
}

/**
 * Símbolo vetorial SVG de alta definição do Pi Infolegis (Coluna clássica com ponto dourado e perna estilizada)
 * Para quando se necessita de renderização vetorial nítida em qualquer escala ou fundo escuro
 */
export const InfolegisSymbolSvg: FC<{
  className?: string
  color?: string
  dotColor?: string
}> = ({ className = 'h-8 w-8', color = '#B5A419', dotColor }) => {
  const finalDotColor = dotColor || color
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Símbolo Infolegis"
    >
      {/* Ponto / esfera superior */}
      <circle cx="44" cy="14" r="7" fill={finalDotColor} />

      {/* Barra superior arqueada e perna direita curva com terminação arredondada */}
      <path
        d="M23 42 C20 37 21 34 25 32 C30 30 39 30 60 30 C72 30 78 33 78 38 C78 41 75 43 70 43 C64 43 62 43 60 44 L60 62 C60 74 65 79 71 79 C74 79 76 77 78 74 C80 71 83 71 85 74 C86 76 86 80 82 85 C77 90 70 91 63 89 C53 86 49 78 49 66 L49 43 C44 43 38 43 33 43 C28 43 25 44 24 47 C23 49 21 49 20 47 C19 45 21 43 23 42 Z"
        fill={color}
      />

      {/* Coluna clássica (perna esquerda) */}
      <path d="M33 43 L45 43 L45 83 L33 83 Z" fill={color} />
      {/* Estrias e capitel da coluna */}
      <rect x="36" y="44" width="2" height="38" fill="#FFFFFF" opacity="0.85" />
      <rect x="40" y="44" width="2" height="38" fill="#FFFFFF" opacity="0.85" />
      {/* Base da coluna */}
      <path
        d="M30 83 C30 83 33 85 45 85 C57 85 60 83 60 83 L61 86 C61 86 55 87 45 87 C35 87 29 86 29 86 Z"
        fill={color}
      />
    </svg>
  )
}
