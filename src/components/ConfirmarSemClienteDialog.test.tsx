import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { ConfirmarSemClienteDialog } from '@/components/ConfirmarSemClienteDialog'
import { formatarMensagemErroPt, getErrorMessage } from '@/lib/pocketbase/errors'
import { ClientResponseError } from 'pocketbase'

describe('ConfirmarSemClienteDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('não renderiza nada quando open é false', () => {
    const { container } = render(
      <ConfirmarSemClienteDialog open={false} onConfirm={vi.fn()} onCancel={vi.fn()} />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('exibe o pop-up com textos em português e opções exigidas quando open é true', () => {
    render(
      <ConfirmarSemClienteDialog
        open={true}
        descricaoConta="Mensalidade de TI"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByText('Salvar conta sem cliente vinculado?')).toBeTruthy()
    expect(screen.getByText(/Mensalidade de TI/)).toBeTruthy()
    expect(
      screen.getByText(/Contas avulsas \(como contas de TI ou receitas internas\)/),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: /Voltar e selecionar um cliente/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Continuar e salvar/i })).toBeTruthy()
  })

  it('chama onConfirm ao clicar em "Continuar e salvar"', () => {
    const onConfirmMock = vi.fn()
    const onCancelMock = vi.fn()

    render(
      <ConfirmarSemClienteDialog open={true} onConfirm={onConfirmMock} onCancel={onCancelMock} />,
    )

    const btnConfirmar = screen.getByRole('button', { name: /Continuar e salvar/i })
    fireEvent.click(btnConfirmar)

    expect(onConfirmMock).toHaveBeenCalledTimes(1)
    expect(onCancelMock).not.toHaveBeenCalled()
  })

  it('chama onCancel ao clicar em "Voltar e selecionar um cliente"', () => {
    const onConfirmMock = vi.fn()
    const onCancelMock = vi.fn()

    render(
      <ConfirmarSemClienteDialog open={true} onConfirm={onConfirmMock} onCancel={onCancelMock} />,
    )

    const btnCancelar = screen.getByRole('button', { name: /Voltar e selecionar um cliente/i })
    fireEvent.click(btnCancelar)

    expect(onCancelMock).toHaveBeenCalledTimes(1)
    expect(onConfirmMock).not.toHaveBeenCalled()
  })

  it('foca o campo de cliente especificado ao clicar em voltar', () => {
    vi.useFakeTimers()
    const inputCliente = document.createElement('input')
    inputCliente.id = 'cliente'
    document.body.appendChild(inputCliente)
    const spyFocus = vi.spyOn(inputCliente, 'focus')

    render(
      <ConfirmarSemClienteDialog
        open={true}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        campoClienteIdParaFoco="cliente"
      />,
    )

    const btnCancelar = screen.getByRole('button', { name: /Voltar e selecionar um cliente/i })
    fireEvent.click(btnCancelar)

    vi.advanceTimersByTime(100)
    expect(spyFocus).toHaveBeenCalled()

    document.body.removeChild(inputCliente)
    vi.useRealTimers()
  })

  it('chama onCancel ao pressionar a tecla Escape', () => {
    const onConfirmMock = vi.fn()
    const onCancelMock = vi.fn()

    render(
      <ConfirmarSemClienteDialog open={true} onConfirm={onConfirmMock} onCancel={onCancelMock} />,
    )

    fireEvent.keyDown(window, { key: 'Escape' })

    expect(onCancelMock).toHaveBeenCalledTimes(1)
    expect(onConfirmMock).not.toHaveBeenCalled()
  })
})

describe('Tratamento de mensagens de erro em português (errors.ts)', () => {
  it('traduz erros brutos em inglês do PocketBase como "Failed to update record."', () => {
    const pbError = new ClientResponseError({
      url: '/api/collections/contas_receber/records/123',
      status: 400,
      data: {},
      response: {
        code: 400,
        message: 'Failed to update record.',
        data: {},
      },
    })

    const msg = formatarMensagemErroPt(pbError, 'atualizar a receita')
    expect(msg).toContain('Não foi possível atualizar a receita')
    expect(msg).not.toContain('Failed to update record')
  })

  it('traduz erros de campos obrigatórios do PocketBase detalhando os nomes em português', () => {
    const pbError = new ClientResponseError({
      url: '/api/collections/contas_receber/records/123',
      status: 400,
      data: {},
      response: {
        code: 400,
        message: 'Failed to update record.',
        data: {
          descricao: { message: 'Cannot be blank.' },
          valor: { message: 'Value must be positive.' },
        },
      },
    })

    const msg = formatarMensagemErroPt(pbError, 'salvar a receita')
    expect(msg).toContain('Descrição')
    expect(msg).not.toContain('Failed to update record')
  })

  it('fornece fallback em português para erros genéricos', () => {
    const genericError = new Error('Falha de conexão com o servidor')
    const msg = formatarMensagemErroPt(genericError, 'cadastrar a receita')
    expect(msg).toBe('Falha de conexão com o servidor')

    const rawError = new Error('Failed to update record.')
    const msgRaw = formatarMensagemErroPt(rawError, 'atualizar')
    expect(msgRaw).toBe('Não foi possível atualizar o registro.')
  })

  it('getErrorMessage traduz "Failed to update record." para português', () => {
    const err = new Error('Failed to update record.')
    expect(getErrorMessage(err)).toBe('Não foi possível atualizar o registro.')
  })
})
