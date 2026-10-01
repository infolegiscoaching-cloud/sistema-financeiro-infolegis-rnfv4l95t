import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import React from 'react'
import { ConfirmarExclusaoLoteDialog } from '@/components/ConfirmarExclusaoLoteDialog'
import { ModalEdicaoLote } from '@/components/ModalEdicaoLote'
import { calcularValorContaParaSelecao } from '@/pages/ContasReceber'

describe('ConfirmarExclusaoLoteDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('não renderiza nada quando open é false', () => {
    const { container } = render(
      <ConfirmarExclusaoLoteDialog
        open={false}
        quantidadeContas={5}
        valorTotal={1500}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('exibe contagem correta, valor total formatado e textos em português quando open é true', () => {
    render(
      <ConfirmarExclusaoLoteDialog
        open={true}
        quantidadeContas={5}
        valorTotal={1500.5}
        tipo="receber"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByText(/Excluir 5 contas a receber em lote\?/i)).toBeTruthy()
    expect(screen.getByText(/Você está excluindo/i)).toBeTruthy()
    expect(screen.getByText(/5 contas/i)).toBeTruthy()
    expect(screen.getByText(/R\$\s*1\.500,50/i)).toBeTruthy()
    expect(screen.getByText(/Esta ação não pode ser desfeita\./i)).toBeTruthy()
    expect(screen.getByRole('button', { name: /Cancelar/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Confirmar exclusão/i })).toBeTruthy()
  })

  it('chama onCancel ao clicar em "Cancelar" e tecla Escape', () => {
    const onConfirmMock = vi.fn()
    const onCancelMock = vi.fn()

    render(
      <ConfirmarExclusaoLoteDialog
        open={true}
        quantidadeContas={3}
        valorTotal={900}
        tipo="pagar"
        onConfirm={onConfirmMock}
        onCancel={onCancelMock}
      />,
    )

    const btnCancelar = screen.getByRole('button', { name: /Cancelar/i })
    fireEvent.click(btnCancelar)
    expect(onCancelMock).toHaveBeenCalledTimes(1)
    expect(onConfirmMock).not.toHaveBeenCalled()

    // Testar tecla Escape
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onCancelMock).toHaveBeenCalledTimes(2)
  })

  it('chama onConfirm ao clicar em "Confirmar exclusão"', () => {
    const onConfirmMock = vi.fn()
    const onCancelMock = vi.fn()

    render(
      <ConfirmarExclusaoLoteDialog
        open={true}
        quantidadeContas={2}
        valorTotal={500}
        onConfirm={onConfirmMock}
        onCancel={onCancelMock}
      />,
    )

    const btnConfirmar = screen.getByRole('button', { name: /Confirmar exclusão/i })
    fireEvent.click(btnConfirmar)
    expect(onConfirmMock).toHaveBeenCalledTimes(1)
    expect(onCancelMock).not.toHaveBeenCalled()
  })
})

describe('ModalEdicaoLote', () => {
  const mockClientes = [
    {
      id: 'cli-1',
      collectionId: 'col-clientes',
      collectionName: 'clientes',
      nome: 'Prefeitura Municipal',
      tipo: 'pj' as const,
      created: '',
      updated: '',
    },
    {
      id: 'cli-2',
      collectionId: 'col-clientes',
      collectionName: 'clientes',
      nome: 'Maria da Silva',
      tipo: 'pf' as const,
      created: '',
      updated: '',
    },
  ]

  const mockContasBancarias = [
    {
      id: 'cta-1',
      collectionId: 'col-contas',
      collectionName: 'contas',
      nome: 'Sicredi Principal',
      instituicao: 'Sicredi',
      saldo_inicial: 0,
      saldo_atual: 1000,
      tipo: 'banco' as const,
      created: '',
      updated: '',
    },
  ]

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('não renderiza nada quando open é false', () => {
    const { container } = render(
      <ModalEdicaoLote
        open={false}
        quantidadeContas={4}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={vi.fn()}
      />,
    )
    expect(container.firstChild).toBeNull()
  })

  it('desabilita avanço se nenhum campo foi preenchido ou marcado', () => {
    render(
      <ModalEdicaoLote
        open={true}
        quantidadeContas={3}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={vi.fn()}
      />,
    )

    const btnRevisar = screen.getByRole('button', { name: /Revisar resumo \(0\)/i })
    expect((btnRevisar as HTMLButtonElement).disabled).toBe(true)
  })

  it('permite selecionar campos específicos, exibe resumo antes de aplicar e envia apenas os campos marcados', async () => {
    const onConfirmarMock = vi.fn().mockResolvedValue(undefined)

    render(
      <ModalEdicaoLote
        open={true}
        quantidadeContas={3}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={onConfirmarMock}
      />,
    )

    // Marca campo de vencimento
    const checkVencimento = screen.getByLabelText(/Alterar Data de Vencimento/i)
    fireEvent.click(checkVencimento)

    // Preenche a data
    const inputVencimento = screen.getByDisplayValue('')
    fireEvent.change(inputVencimento, { target: { value: '2026-04-15' } })

    // Marca campo de valor
    const checkValor = screen.getByLabelText(/Alterar Valor/i)
    fireEvent.click(checkValor)

    const inputValor = screen.getByPlaceholderText(/Ex\.: 350,00/i)
    fireEvent.change(inputValor, { target: { value: '550.00' } })

    // Agora o botão de revisão deve estar habilitado com (2) campos
    const btnRevisar = screen.getByRole('button', { name: /Revisar resumo \(2\)/i })
    expect((btnRevisar as HTMLButtonElement).disabled).toBe(false)

    // Avança para a etapa de Resumo
    fireEvent.click(btnRevisar)

    // Verifica que a tela de resumo exibe a confirmação
    expect(screen.getByText(/Confirmar alteração de 3 contas\?/i)).toBeTruthy()
    expect(screen.getByText(/Novo vencimento:/i)).toBeTruthy()
    expect(screen.getByText(/Novo valor:/i)).toBeTruthy()
    expect(screen.getByText(/R\$\s*550,00/i)).toBeTruthy()

    // Confirma a alteração final
    const btnConfirmar = screen.getByRole('button', { name: /Confirmar alteração/i })
    fireEvent.click(btnConfirmar)

    expect(onConfirmarMock).toHaveBeenCalledTimes(1)
    // Garante que APENAS os campos marcados foram passados no payload
    expect(onConfirmarMock).toHaveBeenCalledWith({
      dataVencimento: '2026-04-15',
      valor: 550,
    })
  })

  it('permite retornar do resumo para o formulário para fazer correções', () => {
    render(
      <ModalEdicaoLote
        open={true}
        quantidadeContas={2}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={vi.fn()}
      />,
    )

    // Marca descrição
    const checkDesc = screen.getByLabelText(/Alterar Descrição/i)
    fireEvent.click(checkDesc)

    const inputDesc = screen.getByPlaceholderText(/Ex\.: Mensalidade Curso - Lote Março/i)
    fireEvent.change(inputDesc, { target: { value: 'Consultoria Financeira' } })

    // Avança
    const btnRevisar = screen.getByRole('button', { name: /Revisar resumo \(1\)/i })
    fireEvent.click(btnRevisar)

    expect(screen.getByText(/"Consultoria Financeira"/i)).toBeTruthy()

    // Clica em voltar e editar campos
    const btnVoltar = screen.getByRole('button', { name: /Voltar e editar campos/i })
    fireEvent.click(btnVoltar)

    // Deve voltar ao formulário inicial mantendo os valores
    expect(screen.getByDisplayValue('Consultoria Financeira')).toBeTruthy()
  })

  it('permite alterar setor e origem sozinho em lote, exibindo prévia e enviando payload correto', async () => {
    const onConfirmarMock = vi.fn().mockResolvedValue(undefined)

    render(
      <ModalEdicaoLote
        open={true}
        quantidadeContas={4}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={onConfirmarMock}
      />,
    )

    // Marca campo Alterar Setor/Origem
    const checkSetor = screen.getByLabelText(/Alterar Setor\/Origem/i)
    fireEvent.click(checkSetor)

    // Botão de revisão ainda desabilitado porque nenhum setor foi selecionado
    const btnRevisar0 = screen.getByRole('button', { name: /Revisar resumo \(0\)/i })
    expect((btnRevisar0 as HTMLButtonElement).disabled).toBe(true)

    // Seleciona um setor no select
    const selectSetor = screen.getByLabelText(/Novo setor/i)
    fireEvent.change(selectSetor, { target: { value: 'contabil' } })

    // Botão habilitado com (1) alteração
    const btnRevisar1 = screen.getByRole('button', { name: /Revisar resumo \(1\)/i })
    expect((btnRevisar1 as HTMLButtonElement).disabled).toBe(false)

    // Avança para o resumo
    fireEvent.click(btnRevisar1)

    expect(screen.getByText(/Confirmar alteração de 4 contas\?/i)).toBeTruthy()
    expect(screen.getByText(/Setor \/ Origem:/i)).toBeTruthy()

    // Confirma
    const btnConfirmar = screen.getByRole('button', { name: /Confirmar alteração/i })
    fireEvent.click(btnConfirmar)

    expect(onConfirmarMock).toHaveBeenCalledTimes(1)
    expect(onConfirmarMock).toHaveBeenCalledWith(
      expect.objectContaining({
        setor: 'contabil',
      }),
    )
  })

  it('permite alterar setor com curso (cursos_treinamentos) e envia origem e curso', async () => {
    const onConfirmarMock = vi.fn().mockResolvedValue(undefined)

    render(
      <ModalEdicaoLote
        open={true}
        quantidadeContas={2}
        tipo="receber"
        clientes={mockClientes}
        contasBancarias={mockContasBancarias}
        onClose={vi.fn()}
        onConfirmar={onConfirmarMock}
      />,
    )

    // Marca campo Alterar Setor/Origem
    const checkSetor = screen.getByLabelText(/Alterar Setor\/Origem/i)
    fireEvent.click(checkSetor)

    // Seleciona cursos_treinamentos
    const selectSetor = screen.getByLabelText(/Novo setor/i)
    fireEvent.change(selectSetor, { target: { value: 'cursos_treinamentos' } })

    // Deve exibir o select de curso específico
    const selectCurso = screen.getByLabelText(/Curso específico \(Origem\)/i)
    fireEvent.change(selectCurso, { target: { value: 'Curso de Oratória' } })

    // Avança para o resumo
    const btnRevisar = screen.getByRole('button', { name: /Revisar resumo \(1\)/i })
    fireEvent.click(btnRevisar)

    // Confirma
    const btnConfirmar = screen.getByRole('button', { name: /Confirmar alteração/i })
    fireEvent.click(btnConfirmar)

    expect(onConfirmarMock).toHaveBeenCalledWith(
      expect.objectContaining({
        setor: 'cursos_treinamentos',
        origem: 'Curso de Oratória',
        curso: 'Curso de Oratória',
      }),
    )
  })

  it('integração com ConfirmarExclusaoLoteDialog reflete valor real com contas de saldo_restante 0', () => {
    const contas = [
      { id: '1', valor: 378, saldo_restante: 0, status: 'pendente' },
      { id: '2', valor: 115, saldo_restante: 0, status: 'pendente' },
    ]

    const totalReal = contas.reduce((acc, c) => acc + calcularValorContaParaSelecao(c), 0)
    expect(totalReal).toBe(493)

    render(
      <ConfirmarExclusaoLoteDialog
        open={true}
        quantidadeContas={contas.length}
        valorTotal={totalReal}
        tipo="receber"
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    )

    expect(screen.getByText(/Excluir 2 contas a receber em lote\?/i)).toBeTruthy()
    expect(screen.getByText(/R\$\s*493,00/i)).toBeTruthy()
  })
})
