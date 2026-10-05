import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import React from 'react'
import {
  AreaPerguntasRespostasAdmin,
  FormattedAnswerContent,
} from '@/components/AreaPerguntasRespostasAdmin'
import { agentChatService } from '@/services/agentChat'

// Mock do AuthContext
const mockUseAuth = vi.fn()
vi.mock('@/contexts/AuthContext', () => ({
  useAuth: () => mockUseAuth(),
}))

// Mock do agentChatService
vi.mock('@/services/agentChat', () => ({
  agentChatService: {
    loadConversationMessages: vi.fn().mockResolvedValue([]),
    sendMessageStream: vi.fn(),
    sendMessageSync: vi.fn(),
  },
}))

describe('AreaPerguntasRespostasAdmin', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    localStorage.clear()
  })

  it('não renderiza nada se o usuário não for Administrador', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'u1', name: 'Operador Teste', role: 'Operador' },
      isAdmin: false,
    })

    const { container } = render(<AreaPerguntasRespostasAdmin />)
    expect(container.firstChild).toBeNull()
  })

  it('renderiza o cabeçalho, selo de administrador e sugestões rápidas quando for Administrador', () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'admin1', name: 'Admin Cleiton', role: 'Administrador' },
      isAdmin: true,
    })

    render(<AreaPerguntasRespostasAdmin />)

    expect(screen.getByText('Perguntas & Respostas em Linguagem Natural')).toBeTruthy()
    expect(screen.getByText(/Administrador Exclusivo/i)).toBeTruthy()

    // Verifica se os chips de sugestões solicitadas pelo usuário estão presentes
    expect(screen.getByText('Quanto tenho a receber este mês?')).toBeTruthy()
    expect(screen.getByText('Quem está devendo há mais de 60 dias?')).toBeTruthy()
    expect(screen.getByText('Qual o saldo projetado para o fim do mês?')).toBeTruthy()
    expect(screen.getByText('Quais contas vencem nos próximos 5 dias?')).toBeTruthy()
  })

  it('dispara envio da pergunta ao clicar em uma sugestão rápida', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'admin1', name: 'Admin Cleiton', role: 'Administrador' },
      isAdmin: true,
    })

    const mockStreamResult = {
      content:
        'Você possui **R$ 48.500,00** a receber este mês, distribuídos em 12 títulos pendentes.',
      conversation_id: 'conv_123',
    }

    vi.mocked(agentChatService.sendMessageStream).mockImplementation(
      async (_msg, _convId, handlers, _opts) => {
        handlers.onChunk?.(mockStreamResult.content, mockStreamResult.content)
        return mockStreamResult as any
      },
    )

    render(<AreaPerguntasRespostasAdmin />)

    const botaoSugestao = screen.getByText('Quanto tenho a receber este mês?')
    fireEvent.click(botaoSugestao)

    await waitFor(() => {
      expect(agentChatService.sendMessageStream).toHaveBeenCalledWith(
        'Quanto tenho a receber este mês?',
        null,
        expect.any(Object),
        { adminOnly: true },
      )
    })

    await waitFor(() => {
      expect(screen.getByText(/Você possui/i)).toBeTruthy()
      expect(screen.getByText('R$ 48.500,00')).toBeTruthy()
    })
  })

  it('exibe tratamento de erro amigável em português quando o envio falhar e permite tentar novamente', async () => {
    mockUseAuth.mockReturnValue({
      user: { id: 'admin1', name: 'Admin Cleiton', role: 'Administrador' },
      isAdmin: true,
    })

    vi.mocked(agentChatService.sendMessageStream).mockRejectedValue(
      new Error('Falha na conexão com o servidor de IA'),
    )
    vi.mocked(agentChatService.sendMessageSync).mockRejectedValue(
      new Error('Falha na conexão com o servidor de IA'),
    )

    render(<AreaPerguntasRespostasAdmin />)

    const textarea = screen.getByPlaceholderText(/Digite sua pergunta em português/i)
    const botaoEnviar = screen.getByText('Enviar Pergunta')

    fireEvent.change(textarea, {
      target: { value: 'Qual o saldo projetado?' },
    })
    fireEvent.click(botaoEnviar)

    await waitFor(() => {
      expect(screen.getByText(/Não foi possível completar a consulta/i)).toBeTruthy()
      expect(screen.getByText('Tentar Novamente')).toBeTruthy()
    })
  })
})

describe('FormattedAnswerContent', () => {
  it('destaca valores monetários em negrito com classe de destaque', () => {
    const { container } = render(
      <FormattedAnswerContent content="O total em aberto é **R$ 15.350,00** e vence dia 20." />,
    )

    const destaque = container.querySelector('strong')
    expect(destaque).toBeTruthy()
    expect(destaque?.textContent).toBe('R$ 15.350,00')
    expect(destaque?.className).toContain('text-[#0F4C81]')
  })

  it('destaca valores avulsos R$ mesmo sem markdown', () => {
    render(<FormattedAnswerContent content="Saldo atual de R$ 9.800,50." />)
    expect(screen.getByText('R$ 9.800,50')).toBeTruthy()
  })

  it('formata listas e quebras de linha com marcadores da paleta', () => {
    const { container } = render(
      <FormattedAnswerContent content="- Item 1: R$ 500,00&#10;- Item 2: R$ 800,00" />,
    )

    const bullets = container.querySelectorAll('span')
    expect(bullets.length).toBeGreaterThan(0)
  })
})
