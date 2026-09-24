import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { ConfirmarDescarteDialog } from './ConfirmarDescarteDialog'

describe('ConfirmarDescarteDialog', () => {
  beforeEach(() => {
    document.body.style.pointerEvents = ''
  })

  afterEach(() => {
    document.body.style.pointerEvents = ''
    vi.clearAllMocks()
  })

  it('não renderiza nada quando open=false', () => {
    const { container } = render(
      <ConfirmarDescarteDialog open={false} onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('renderiza título, descrição e botões quando open=true', () => {
    render(
      <ConfirmarDescarteDialog
        open={true}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        titulo="Descartar alterações?"
        descricao="Deseja sair sem salvar?"
      />,
    )

    expect(screen.getByText('Descartar alterações?')).toBeTruthy()
    expect(screen.getByText('Deseja sair sem salvar?')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Continuar editando' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Sair sem salvar' })).toBeTruthy()
  })

  it('chama onCancel e restaura pointerEvents ao clicar em Continuar editando', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()
    document.body.style.pointerEvents = 'none'

    render(<ConfirmarDescarteDialog open={true} onConfirm={onConfirm} onCancel={onCancel} />)

    const botaoCancelar = screen.getByRole('button', { name: 'Continuar editando' })
    fireEvent.click(botaoCancelar)

    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('chama onConfirm ao clicar em Sair sem salvar', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(<ConfirmarDescarteDialog open={true} onConfirm={onConfirm} onCancel={onCancel} />)

    const botaoConfirmar = screen.getByRole('button', { name: 'Sair sem salvar' })
    fireEvent.click(botaoConfirmar)

    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('chama onCancel ao clicar no overlay de fundo (backdrop)', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(<ConfirmarDescarteDialog open={true} onConfirm={onConfirm} onCancel={onCancel} />)

    const overlay = screen.getByRole('alertdialog')
    fireEvent.click(overlay)

    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('não fecha se clicar no card de conteúdo interno (stopPropagation)', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(<ConfirmarDescarteDialog open={true} onConfirm={onConfirm} onCancel={onCancel} />)

    const titulo = screen.getByText('Descartar alterações?')
    fireEvent.click(titulo)

    expect(onCancel).not.toHaveBeenCalled()
  })

  it('chama onCancel ao pressionar tecla Escape', () => {
    const onCancel = vi.fn()
    const onConfirm = vi.fn()

    render(<ConfirmarDescarteDialog open={true} onConfirm={onConfirm} onCancel={onCancel} />)

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onCancel).toHaveBeenCalledTimes(1)
  })
})
