import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { AssinaturaPad } from '@/components/AssinaturaPad'

// Polyfill básico para getContext de canvas em ambiente jsdom
if (!HTMLCanvasElement.prototype.getContext) {
  // @ts-expect-error mock simples de canvas 2d
  HTMLCanvasElement.prototype.getContext = () => ({
    clearRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(),
    arc: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
  })
}

if (!HTMLCanvasElement.prototype.toDataURL) {
  HTMLCanvasElement.prototype.toDataURL = () => 'data:image/png;base64,fake-drawing-signature'
}

describe('AssinaturaPad (modo exclusivo de desenho)', () => {
  it('não deve exibir os botões de modo (digitar, imagem) nem estilos de fonte', () => {
    const handleChange = vi.fn()
    render(<AssinaturaPad nomeInicial="Carlos Silva" onChange={handleChange} />)

    // Modos antigos removidos
    expect(screen.queryByText(/1\. Digitar/i)).toBeNull()
    expect(screen.queryByText(/3\. Imagem/i)).toBeNull()
    expect(screen.queryByText(/Cursiva Padrão/i)).toBeNull()
    expect(screen.queryByText(/Formal Clássica/i)).toBeNull()
    expect(screen.queryByText(/Elegante/i)).toBeNull()
    expect(screen.queryByText(/Nome Completo do Assinante/i)).toBeNull()

    // Campo de desenho e instruções presentes
    expect(screen.getByText(/Desenhe sua assinatura no campo abaixo/i)).toBeTruthy()
    expect(screen.getByText(/Utilize o dedo \(celular\) ou o mouse \(computador\)/i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Limpar e refazer/i })).toBeTruthy()
  })

  it('notifica onChange com modo "desenhar" vazio inicialmente', () => {
    const handleChange = vi.fn()
    render(<AssinaturaPad nomeInicial="Maria Santos" onChange={handleChange} />)

    expect(handleChange).toHaveBeenCalledWith(
      expect.objectContaining({
        nome: 'Maria Santos',
        imagemBase64: '',
        modo: 'desenhar',
      }),
    )
  })

  it('permite desenhar e emite a imagem desenhada com modo "desenhar"', () => {
    const handleChange = vi.fn()
    const { container } = render(<AssinaturaPad nomeInicial="João Silva" onChange={handleChange} />)

    const canvas = container.querySelector('canvas')
    expect(canvas).toBeTruthy()
    if (!canvas) return

    // Mock getBoundingClientRect para o canvas no jsdom
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      right: 600,
      bottom: 160,
      width: 600,
      height: 160,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    })

    // Simula traço no canvas
    fireEvent.pointerDown(canvas, { clientX: 10, clientY: 10 })
    fireEvent.pointerMove(canvas, { clientX: 50, clientY: 50 })
    fireEvent.pointerUp(canvas)

    expect(handleChange).toHaveBeenLastCalledWith({
      nome: 'João Silva',
      imagemBase64: 'data:image/png;base64,fake-drawing-signature',
      modo: 'desenhar',
    })

    // Status deve indicar captura
    expect(screen.getByText(/Assinatura capturada com sucesso/i)).toBeTruthy()

    // Botão de limpar deve estar habilitado e reiniciar o traço
    const botaoLimpar = screen.getByRole('button', {
      name: /Limpar e refazer/i,
    }) as HTMLButtonElement
    expect(botaoLimpar.disabled).toBe(false)
    fireEvent.click(botaoLimpar)

    expect(handleChange).toHaveBeenLastCalledWith({
      nome: 'João Silva',
      imagemBase64: '',
      modo: 'desenhar',
    })
  })

  it('possui classes e estilos inline de touch-action e overscroll para evitar rolagem e tremor no mobile', () => {
    const handleChange = vi.fn()
    const { container } = render(
      <AssinaturaPad nomeInicial="Carlos Silva" onChange={handleChange} />,
    )
    const canvas = container.querySelector('canvas')
    expect(canvas).toBeTruthy()
    expect(canvas?.style.touchAction).toBe('none')
    expect(canvas?.className).toContain('touch-none')
    expect(canvas?.className).toContain('select-none')
    expect(canvas?.className).toContain('overscroll-none')

    const wrapper = container.querySelector('.relative.border-2.border-dashed') as HTMLElement
    expect(wrapper).toBeTruthy()
    expect(wrapper.style.height).toBe('160px')
    expect(wrapper.style.touchAction).toBe('none')
  })
})
