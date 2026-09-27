import { useRef, useState, useEffect } from 'react'
import type { FC } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Type, PenTool, Upload, RotateCcw, Check, AlertCircle, FileCheck } from 'lucide-react'

export interface AssinaturaPadProps {
  nomeInicial?: string
  onChange: (resultado: {
    nome: string
    imagemBase64: string
    modo: 'digitar' | 'desenhar' | 'upload'
  }) => void
}

export const AssinaturaPad: FC<AssinaturaPadProps> = ({ nomeInicial = '', onChange }) => {
  const [modo, setModo] = useState<'digitar' | 'desenhar' | 'upload'>('digitar')
  const [nomeDigitado, setNomeDigitado] = useState(nomeInicial)
  const [estiloFonte, setEstiloFonte] = useState<'cursiva' | 'formal' | 'elegante'>('cursiva')
  const [imagemUpload, setImagemUpload] = useState<string | null>(null)

  // Canvas para desenho
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const [desenhando, setDesenhando] = useState(false)
  const [temDesenho, setTemDesenho] = useState(false)

  // Quando nomeInicial mudar
  useEffect(() => {
    if (nomeInicial && !nomeDigitado) {
      setNomeDigitado(nomeInicial)
    }
  }, [nomeInicial, nomeDigitado])

  // Gerador de imagem a partir do nome digitado
  const gerarImagemNomeDigitado = (texto: string, estilo: string): string => {
    const canvas = document.createElement('canvas')
    canvas.width = 600
    canvas.height = 160
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    ctx.clearRect(0, 0, canvas.width, canvas.height)

    // Fundo transparente
    ctx.fillStyle = '#0F4C81'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    if (estilo === 'formal') {
      ctx.font = 'italic bold 34px "Times New Roman", Times, Georgia, serif'
    } else if (estilo === 'elegante') {
      ctx.font = 'italic 36px "Palatino", "Georgia", serif'
    } else {
      // Cursiva elegante
      ctx.font =
        'italic 38px "Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive, sans-serif'
    }

    const t = texto.trim() || 'Assinatura Digital'
    ctx.fillText(t, canvas.width / 2, canvas.height / 2)

    // Linha de assinatura sutil embaixo
    ctx.strokeStyle = '#0F4C81'
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.moveTo(80, canvas.height - 25)
    ctx.lineTo(canvas.width - 80, canvas.height - 25)
    ctx.stroke()

    return canvas.toDataURL('image/png')
  }

  // Efeito para notificar componente pai
  useEffect(() => {
    if (modo === 'digitar') {
      if (nomeDigitado.trim()) {
        const dataUrl = gerarImagemNomeDigitado(nomeDigitado, estiloFonte)
        onChange({
          nome: nomeDigitado.trim(),
          imagemBase64: dataUrl,
          modo: 'digitar',
        })
      }
    } else if (modo === 'desenhar') {
      if (temDesenho && canvasRef.current) {
        const dataUrl = canvasRef.current.toDataURL('image/png')
        onChange({
          nome: nomeDigitado.trim() || nomeInicial || 'Assinatura Desenhada',
          imagemBase64: dataUrl,
          modo: 'desenhar',
        })
      }
    } else if (modo === 'upload') {
      if (imagemUpload) {
        onChange({
          nome: nomeDigitado.trim() || nomeInicial || 'Assinatura por Imagem',
          imagemBase64: imagemUpload,
          modo: 'upload',
        })
      }
    }
  }, [modo, nomeDigitado, estiloFonte, temDesenho, imagemUpload, nomeInicial, onChange])

  // Canvas: Handlers de mouse e touch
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

  const finalizarDesenho = (
    e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>,
  ) => {
    if (!desenhando) return
    e.preventDefault()
    setDesenhando(false)
    if (canvasRef.current && temDesenho) {
      const dataUrl = canvasRef.current.toDataURL('image/png')
      onChange({
        nome: nomeDigitado.trim() || nomeInicial || 'Assinatura Desenhada',
        imagemBase64: dataUrl,
        modo: 'desenhar',
      })
    }
  }

  const limparCanvas = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    setTemDesenho(false)
    onChange({
      nome: nomeDigitado.trim() || nomeInicial,
      imagemBase64: '',
      modo: 'desenhar',
    })
  }

  // Upload de arquivo de imagem
  const handleUploadArquivo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    const reader = new FileReader()
    reader.onload = (event) => {
      const base64 = event.target?.result as string
      setImagemUpload(base64)
      onChange({
        nome: nomeDigitado.trim() || nomeInicial || 'Assinatura por Imagem',
        imagemBase64: base64,
        modo: 'upload',
      })
    }
    reader.readAsDataURL(file)
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="nome-completo-ass" className="text-xs font-semibold text-slate-700">
          Nome Completo do Assinante *
        </Label>
        <Input
          id="nome-completo-ass"
          type="text"
          placeholder="Digite seu nome completo como no documento"
          value={nomeDigitado}
          onChange={(e) => setNomeDigitado(e.target.value)}
          className="h-10 text-sm border-slate-300 focus:border-[#0F4C81] focus:ring-[#0F4C81]"
        />
        <p className="text-[11px] text-slate-500">
          Este nome será vinculado ao registro da assinatura com validade jurídica digital.
        </p>
      </div>

      <div className="space-y-2">
        <Label className="text-xs font-semibold text-slate-700">
          Escolha como prefere assinar:
        </Label>

        <Tabs
          value={modo}
          onValueChange={(val) => setModo(val as 'digitar' | 'desenhar' | 'upload')}
          className="w-full"
        >
          <TabsList className="grid grid-cols-3 bg-slate-100 p-1 rounded-lg">
            <TabsTrigger
              value="digitar"
              className="text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] gap-1.5"
            >
              <Type className="h-3.5 w-3.5" />
              1. Digitar
            </TabsTrigger>
            <TabsTrigger
              value="desenhar"
              className="text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] gap-1.5"
            >
              <PenTool className="h-3.5 w-3.5" />
              2. Desenhar
            </TabsTrigger>
            <TabsTrigger
              value="upload"
              className="text-xs font-medium data-[state=active]:bg-white data-[state=active]:text-[#0F4C81] gap-1.5"
            >
              <Upload className="h-3.5 w-3.5" />
              3. Imagem
            </TabsTrigger>
          </TabsList>

          {/* MODO 1: DIGITAR */}
          <TabsContent value="digitar" className="space-y-3 pt-2">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-center">
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider block mb-2">
                Pré-visualização da Assinatura Gerada
              </span>
              <div className="min-h-[70px] flex items-center justify-center p-2 bg-white rounded border border-dashed border-slate-300">
                <span
                  className={`text-xl sm:text-2xl text-[#0F4C81] select-none ${
                    estiloFonte === 'formal'
                      ? 'font-serif italic font-semibold'
                      : estiloFonte === 'elegante'
                        ? 'font-serif italic tracking-wide'
                        : 'italic font-serif'
                  }`}
                  style={{
                    fontFamily:
                      estiloFonte === 'formal'
                        ? 'Times New Roman, serif'
                        : estiloFonte === 'elegante'
                          ? 'Georgia, serif'
                          : 'Brush Script MT, cursive, sans-serif',
                  }}
                >
                  {nomeDigitado.trim() || 'Digite seu nome acima'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-600 font-medium">Estilo:</span>
              <button
                type="button"
                onClick={() => setEstiloFonte('cursiva')}
                className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                  estiloFonte === 'cursiva'
                    ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Cursiva Padrão
              </button>
              <button
                type="button"
                onClick={() => setEstiloFonte('formal')}
                className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                  estiloFonte === 'formal'
                    ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Formal Clássica
              </button>
              <button
                type="button"
                onClick={() => setEstiloFonte('elegante')}
                className={`text-xs px-2.5 py-1 rounded border transition-colors ${
                  estiloFonte === 'elegante'
                    ? 'bg-[#0F4C81] text-white border-[#0F4C81]'
                    : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                }`}
              >
                Elegante
              </button>
            </div>
          </TabsContent>

          {/* MODO 2: DESENHAR */}
          <TabsContent value="desenhar" className="space-y-2 pt-2">
            <div className="relative border-2 border-dashed border-slate-300 bg-white rounded-lg overflow-hidden touch-none">
              <canvas
                ref={canvasRef}
                width={500}
                height={160}
                className="w-full h-36 cursor-crosshair block"
                onMouseDown={iniciarDesenho}
                onMouseMove={desenharTraço}
                onMouseUp={finalizarDesenho}
                onMouseLeave={finalizarDesenho}
                onTouchStart={iniciarDesenho}
                onTouchMove={desenharTraço}
                onTouchEnd={finalizarDesenho}
              />
              {!temDesenho && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none text-slate-400 text-xs">
                  Desenhe sua assinatura aqui com o dedo ou mouse
                </div>
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>{temDesenho ? '✓ Assinatura capturada' : 'Aguardando traço...'}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={limparCanvas}
                className="h-7 text-xs text-slate-600 hover:text-rose-600"
              >
                <RotateCcw className="h-3 w-3 mr-1" />
                Limpar traço
              </Button>
            </div>
          </TabsContent>

          {/* MODO 3: UPLOAD */}
          <TabsContent value="upload" className="space-y-3 pt-2">
            <div className="border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors rounded-lg p-5 text-center">
              <input
                type="file"
                id="upload-assinatura-img"
                accept="image/png, image/jpeg, image/jpg, image/webp"
                className="hidden"
                onChange={handleUploadArquivo}
              />
              <label
                htmlFor="upload-assinatura-img"
                className="cursor-pointer flex flex-col items-center justify-center gap-2"
              >
                <Upload className="h-6 w-6 text-[#0F4C81]" />
                <span className="text-xs font-semibold text-slate-700">
                  {imagemUpload
                    ? 'Trocar imagem de assinatura'
                    : 'Clique para enviar foto/imagem da assinatura'}
                </span>
                <span className="text-[11px] text-slate-500">
                  Formatos aceitos: PNG, JPG ou JPEG (máx. 5MB)
                </span>
              </label>
            </div>

            {imagemUpload && (
              <div className="p-3 bg-white border border-slate-200 rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <img
                    src={imagemUpload}
                    alt="Prévia da assinatura"
                    className="h-10 max-w-[160px] object-contain border border-slate-200 rounded p-1 bg-white"
                  />
                  <span className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                    <Check className="h-3.5 w-3.5" />
                    Imagem carregada com sucesso
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setImagemUpload(null)}
                  className="h-7 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50"
                >
                  Remover
                </Button>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
