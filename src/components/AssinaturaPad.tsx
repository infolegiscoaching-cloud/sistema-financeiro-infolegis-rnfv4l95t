import { useRef, useState, useEffect } from 'react'
import type { FC } from 'react'
import { Button } from '@/components/ui/button'
import { RotateCcw, PenTool } from 'lucide-react'

export interface AssinaturaPadProps {
  nomeInicial?: string
  onChange: (resultado: { nome: string; imagemBase64: string; modo: 'desenhar' }) => void
}

export const AssinaturaPad: FC<AssinaturaPadProps> = ({ nomeInicial = '', onChange }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [desenhando, setDesenhando] = useState(false)
  const [temDesenho, setTemDesenho] = useState(false)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const isDrawingRef = useRef(false)
  const isPointerDownRef = useRef(false)
  const dprRef = useRef(1)
  const ultimaLarguraRef = useRef<number>(0)

  // Função utilitária para extrair coordenadas (X, Y) exatas em relação ao espaço interno do canvas
  const obterCoordenadas = (
    e:
      | React.PointerEvent<HTMLCanvasElement>
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>,
  ): { x: number; y: number } | null => {
    const canvas = canvasRef.current
    if (!canvas) return null
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null

    let clientX = 0
    let clientY = 0

    if ('touches' in e && e.touches.length > 0) {
      clientX = e.touches[0].clientX
      clientY = e.touches[0].clientY
    } else if ('clientX' in e) {
      clientX = e.clientX
      clientY = e.clientY
    } else {
      return null
    }

    // Calcula escala física real entre o tamanho CSS na tela e a resolução interna do buffer do canvas
    const scaleX = canvas.width / rect.width
    const scaleY = canvas.height / rect.height

    return {
      x: (clientX - rect.left) * scaleX,
      y: (clientY - rect.top) * scaleY,
    }
  }

  // Ajusta o buffer do canvas de acordo com a largura real exibida no CSS e o devicePixelRatio
  const ajustarResolucaoCanvas = (preservarConteudo = false) => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rect = canvas.getBoundingClientRect()
    if (rect.width === 0) return

    // Ignora alterações puramente de altura (teclado virtual ou barra de endereços no mobile)
    // Só recalibra quando a largura realmente mudar em relação à última calibrada
    const larguraAtual = Math.round(rect.width)
    if (
      preservarConteudo &&
      ultimaLarguraRef.current > 0 &&
      Math.abs(larguraAtual - ultimaLarguraRef.current) < 2
    ) {
      return
    }
    ultimaLarguraRef.current = larguraAtual

    const dpr = Math.max(window.devicePixelRatio || 1, 1)
    dprRef.current = dpr

    // Resolução visual alvo
    const novoWidth = Math.round(rect.width * dpr)
    const novoHeight = Math.round((rect.height || 160) * dpr)

    // Se já estiver no tamanho exato, não reseta
    if (canvas.width === novoWidth && canvas.height === novoHeight) {
      return
    }

    let copiaCanvas: HTMLCanvasElement | null = null
    if (preservarConteudo && temDesenho && canvas.width > 0 && canvas.height > 0) {
      try {
        copiaCanvas = document.createElement('canvas')
        copiaCanvas.width = canvas.width
        copiaCanvas.height = canvas.height
        const copiaCtx = copiaCanvas.getContext('2d')
        copiaCtx?.drawImage(canvas, 0, 0)
      } catch {
        copiaCanvas = null
      }
    }

    canvas.width = novoWidth
    canvas.height = novoHeight

    const ctx = canvas.getContext('2d')
    if (ctx && copiaCanvas) {
      try {
        ctx.drawImage(copiaCanvas, 0, 0, novoWidth, novoHeight)
      } catch {
        /* ignora falhas de restore */
      }
    }
  }

  // Configura tamanho no mount, ResizeObserver e window resize com limpeza robusta
  useEffect(() => {
    ajustarResolucaoCanvas(false)

    const handleResize = () => {
      // NUNCA recalibra enquanto o usuário estiver no meio de um traço
      if (isDrawingRef.current) return
      ajustarResolucaoCanvas(true)
    }

    window.addEventListener('resize', handleResize)

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
      try {
        ro = new ResizeObserver((entries) => {
          if (isDrawingRef.current) return
          for (const entry of entries) {
            const novaLargura = Math.round(entry.contentRect.width)
            if (novaLargura > 0 && Math.abs(novaLargura - ultimaLarguraRef.current) >= 4) {
              ajustarResolucaoCanvas(true)
            }
          }
        })
        ro.observe(containerRef.current)
      } catch {
        ro = null
      }
    }

    return () => {
      window.removeEventListener('resize', handleResize)
      if (ro) {
        try {
          ro.disconnect()
        } catch {
          /* ignore */
        }
      }
    }
  }, [])

  // Iniciar desenho com Pointer Events (suporta caneta, dedo e mouse unificados)
  const iniciarDesenho = (
    e:
      | React.PointerEvent<HTMLCanvasElement>
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    // Evita scroll da tela em toque mobile
    if ('cancelable' in e && e.cancelable) {
      e.preventDefault()
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Captura o ponteiro no canvas se suportado para não perder o traço ao arrastar rápido
    if ('setPointerCapture' in e.target && 'pointerId' in e) {
      try {
        ;(e.target as HTMLElement).setPointerCapture(e.pointerId)
      } catch {
        /* intentionally ignored */
      }
    }

    isPointerDownRef.current = true
    isDrawingRef.current = true
    setDesenhando(true)

    const dpr = dprRef.current || 1
    ctx.strokeStyle = '#0F4C81'
    ctx.lineWidth = 2.8 * dpr
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'

    const coords = obterCoordenadas(e)
    if (coords) {
      ctx.beginPath()
      ctx.moveTo(coords.x, coords.y)
      // Faz um pontinho caso seja apenas um toque rápido (clique/tap)
      ctx.lineTo(coords.x + 0.1, coords.y + 0.1)
      ctx.stroke()
      setTemDesenho(true)
    }
  }

  // Traçar linha com coordenadas calibradas
  const desenharTraço = (
    e:
      | React.PointerEvent<HTMLCanvasElement>
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!isPointerDownRef.current) return

    if ('cancelable' in e && e.cancelable) {
      e.preventDefault()
    }

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const coords = obterCoordenadas(e)
    if (coords) {
      ctx.lineTo(coords.x, coords.y)
      ctx.stroke()
      if (!temDesenho) {
        setTemDesenho(true)
      }
    }
  }

  // Finalizar traço e emitir imagem base64
  const finalizarDesenho = (
    e:
      | React.PointerEvent<HTMLCanvasElement>
      | React.MouseEvent<HTMLCanvasElement>
      | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!isPointerDownRef.current) return

    if ('cancelable' in e && e.cancelable) {
      e.preventDefault()
    }

    isPointerDownRef.current = false
    isDrawingRef.current = false
    setDesenhando(false)

    if ('releasePointerCapture' in e.target && 'pointerId' in e) {
      try {
        ;(e.target as HTMLElement).releasePointerCapture(e.pointerId)
      } catch {
        /* intentionally ignored */
      }
    }

    if (canvasRef.current) {
      const dataUrl = canvasRef.current.toDataURL('image/png')
      onChange({
        nome: nomeInicial.trim() || 'Assinatura Desenhada',
        imagemBase64: dataUrl,
        modo: 'desenhar',
      })
    }
  }

  // Limpar a área de assinatura
  const limparCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setTemDesenho(false)
    isPointerDownRef.current = false
    onChange({
      nome: nomeInicial.trim(),
      imagemBase64: '',
      modo: 'desenhar',
    })
  }

  // Registro de touch listeners nativos no canvas com { passive: false }
  // Isso bloqueia 100% o scroll/tremor da tela durante o desenho no celular
  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return

    const preventScroll = (e: TouchEvent) => {
      if (e.cancelable) {
        e.preventDefault()
      }
    }

    canvas.addEventListener('touchstart', preventScroll, { passive: false })
    canvas.addEventListener('touchmove', preventScroll, { passive: false })
    canvas.addEventListener('touchend', preventScroll, { passive: false })
    canvas.addEventListener('touchcancel', preventScroll, { passive: false })
    container.addEventListener('touchmove', preventScroll, { passive: false })

    return () => {
      canvas.removeEventListener('touchstart', preventScroll)
      canvas.removeEventListener('touchmove', preventScroll)
      canvas.removeEventListener('touchend', preventScroll)
      canvas.removeEventListener('touchcancel', preventScroll)
      container.removeEventListener('touchmove', preventScroll)
    }
  }, [])

  // Emite estado inicial vazio caso necessário
  useEffect(() => {
    if (!temDesenho) {
      onChange({
        nome: nomeInicial.trim(),
        imagemBase64: '',
        modo: 'desenhar',
      })
    }
  }, [nomeInicial])

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
          <PenTool className="h-3.5 w-3.5 text-[#0F4C81]" />
          Desenhe sua assinatura no campo abaixo *
        </label>
        <span className="text-[11px] text-slate-400">
          Utilize o dedo (celular) ou o mouse (computador)
        </span>
      </div>

      <div
        ref={containerRef}
        className="relative border-2 border-dashed border-slate-300 hover:border-[#0F4C81]/60 transition-colors bg-white rounded-lg overflow-hidden touch-none select-none overscroll-none shadow-xs"
        style={{ touchAction: 'none', height: '160px', maxHeight: '160px', minHeight: '160px' }}
      >
        <canvas
          ref={canvasRef}
          width={600}
          height={160}
          className="w-full h-[160px] cursor-crosshair block bg-white touch-none select-none overscroll-none"
          style={{ touchAction: 'none', height: '160px', display: 'block' }}
          onPointerDown={iniciarDesenho}
          onPointerMove={desenharTraço}
          onPointerUp={finalizarDesenho}
          onPointerCancel={finalizarDesenho}
          onMouseDown={iniciarDesenho}
          onMouseMove={desenharTraço}
          onMouseUp={finalizarDesenho}
          onMouseLeave={finalizarDesenho}
          onTouchStart={iniciarDesenho}
          onTouchMove={desenharTraço}
          onTouchEnd={finalizarDesenho}
        />
        {!temDesenho && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-slate-400 gap-1.5 px-4 text-center">
            <PenTool className="h-5 w-5 text-slate-300" />
            <span className="text-xs font-medium text-slate-400">Faça sua assinatura aqui</span>
            <span className="text-[11px] text-slate-400">
              Deslize o dedo ou arraste o mouse para assinar
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-500">
        <div className="flex items-center gap-1.5">
          {temDesenho ? (
            <span className="text-emerald-700 font-medium flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              Assinatura capturada com sucesso
            </span>
          ) : (
            <span className="text-slate-400 flex items-center gap-1">
              <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
              Aguardando traço da assinatura
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={limparCanvas}
          disabled={!temDesenho}
          className="h-8 text-xs text-slate-600 hover:text-rose-600 hover:bg-rose-50"
        >
          <RotateCcw className="h-3 w-3 mr-1" />
          Limpar e refazer
        </Button>
      </div>
    </div>
  )
}
