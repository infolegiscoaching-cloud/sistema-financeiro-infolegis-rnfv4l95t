import React, { useId } from 'react'

export interface SparklineSvgProps {
  data?: number[]
  color?: string
  width?: number
  height?: number
  className?: string
  filled?: boolean
}

/**
 * Mini-gráfico de linha (sparkline) SVG inline ultraleve, no estilo da referência NexaFin.
 * Desenha uma linha suave (curva cúbica ou segmentos suaves) com gradiente translúcido
 * na área inferior, sem dependência de bibliotecas pesadas de gráficos.
 */
export function SparklineSvg({
  data = [12, 19, 14, 25, 22, 38, 30, 45, 52],
  color = '#10B981',
  width = 96,
  height = 36,
  className = '',
  filled = true,
}: SparklineSvgProps) {
  const gradientId = useId()

  const safeData = data && data.length >= 2 ? data : [10, 20, 15, 30, 25, 35]

  const min = Math.min(...safeData)
  const max = Math.max(...safeData)
  const range = max - min === 0 ? 1 : max - min

  // Padding vertical e horizontal para evitar cortes nos extremos da linha
  const padX = 3
  const padY = 4
  const usableWidth = width - padX * 2
  const usableHeight = height - padY * 2

  const points = safeData.map((val, idx) => {
    const x = padX + (idx / (safeData.length - 1)) * usableWidth
    // Invertido: maior valor fica em cima (y menor)
    const y = padY + (1 - (val - min) / range) * usableHeight
    return { x, y }
  })

  // Constrói curva Bezier suave ou linha suave
  let linePath = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`

  for (let i = 0; i < points.length - 1; i++) {
    const curr = points[i]
    const next = points[i + 1]
    const cp1x = curr.x + (next.x - curr.x) / 2
    const cp1y = curr.y
    const cp2x = curr.x + (next.x - curr.x) / 2
    const cp2y = next.y
    linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${next.x.toFixed(1)} ${next.y.toFixed(1)}`
  }

  // Área preenchida fechando na parte inferior
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={`overflow-visible shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0.0" />
        </linearGradient>
      </defs>

      {filled && <path d={areaPath} fill={`url(#${gradientId})`} />}

      <path
        d={linePath}
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
