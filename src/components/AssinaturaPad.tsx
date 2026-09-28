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

  // Iniciar desenho com mouse ou touch
  const iniciarDesenho = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    setDesenhando(true)
    const rect = canvas.getBoundingClientRect()
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY

    ctx.strokeStyle = '#0F4C81'
    ctx.lineWidth = 2.5
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(clientX - rect.left, clientY - rect.top)
  }

  // Traçar linha com mouse ou touch
  const desenharTraço = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!desenhando) return
    e.preventDefault()
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const rect = canvas.getBoundingClientRect()
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY

    ctx.lineTo(clientX - rect.left, clientY - rect.top)
    ctx.stroke()
    setTemDesenho(true)
  }

  // Finalizar traço e emitir imagem base64
  const finalizarDesenho = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!desenhando) return
    e.preventDefault()
    setDesenhando(false)
    if (canvasRef.current && temDesenho) {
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
    onChange({
      nome: nomeInicial.trim(),
      imagemBase64: '',
      modo: 'desenhar',
    })
  }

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

      <div className="relative border-2 border-dashed border-slate-300 hover:border-[#0F4C81]/60 transition-colors bg-white rounded-lg overflow-hidden touch-none shadow-xs">
        <canvas
          ref={canvasRef}
          width={600}
          height={180}
          className="w-full h-40 cursor-crosshair block bg-white"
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
