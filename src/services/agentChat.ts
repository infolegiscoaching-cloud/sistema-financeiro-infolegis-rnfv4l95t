import pb from '@/lib/pocketbase/client'
import {
  streamAgentChat,
  displayableMessages,
  type AgentMessage,
  type DisplayMessage,
  type StreamAgentChatHandlers,
  type StreamAgentChatResult,
  type AgentChatResult,
} from '@/lib/skipAi'

const BASE_URL = import.meta.env.VITE_POCKETBASE_URL || ''

export interface AgentConversationItem {
  id: string
  title?: string
  created: string
  updated: string
}

export interface ProposedAction {
  action:
    | 'marcar_pago'
    | 'registrar_despesa'
    | 'cancelar_acordo'
    | 'cadastrar_cliente'
    | 'emitir_recibo'
    | 'lancar_receita'
    | 'disparar_cobranca'
    | 'renegociar_divida'
    | 'matricular_aluno'
    | 'cadastrar_fornecedor'
    | 'cadastrar_parceiro'
    | string
  title: string
  summary: string
  data: Record<string, any>
}

export interface ExecuteActionResult {
  ok: boolean
  mensagem: string
  registro_id?: string
  recibo?: any
  layout?: 'a4' | 'carne'
  abrir_impressao?: boolean
  codigo?: string
  telefone?: string
  teor_mensagem?: string
  disparo_api?: boolean
}

export const agentChatService = {
  /**
   * Executa uma ação confirmada pelo usuário
   */
  async executeAction(
    action: string,
    data: Record<string, any>,
    conversationId?: string | null,
  ): Promise<ExecuteActionResult> {
    const token = pb.authStore.token
    const res = await fetch(`${BASE_URL}/backend/v1/agent/execute-action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify({
        action,
        data,
        conversation_id: conversationId,
      }),
    })

    if (!res.ok) {
      let errMessage = `Erro ${res.status}`
      try {
        const body = await res.json()
        if (body.error) errMessage = body.error
      } catch {
        /* intentionally ignored */
      }
      throw new Error(errMessage)
    }

    return (await res.json()) as ExecuteActionResult
  },
  /**
   * Envia mensagem via streaming com SSE
   */
  async sendMessageStream(
    message: string,
    conversationId: string | null,
    handlers: StreamAgentChatHandlers,
    options?: { adminOnly?: boolean },
  ): Promise<StreamAgentChatResult> {
    const token = pb.authStore.token
    const res = await fetch(`${BASE_URL}/backend/v1/agent/chat-stream`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        adminOnly: options?.adminOnly,
      }),
      signal: handlers.signal,
    })

    return streamAgentChat(res, handlers)
  },

  /**
   * Fallback de envio síncrono caso streaming falhe ou não seja suportado
   */
  async sendMessageSync(
    message: string,
    conversationId: string | null,
    options?: { adminOnly?: boolean },
  ): Promise<AgentChatResult> {
    const token = pb.authStore.token
    const res = await fetch(`${BASE_URL}/backend/v1/agent/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token ? `Bearer ${token}` : '',
      },
      body: JSON.stringify({
        message,
        conversation_id: conversationId,
        adminOnly: options?.adminOnly,
      }),
    })

    if (!res.ok) {
      let errMessage = `Erro ${res.status}`
      try {
        const data = await res.json()
        if (data.error) errMessage = data.error
      } catch {
        /* intentionally ignored */
      }
      throw new Error(errMessage)
    }

    return (await res.json()) as AgentChatResult
  },

  /**
   * Lista conversas do usuário
   */
  async listConversations(limit = 20): Promise<AgentConversationItem[]> {
    const token = pb.authStore.token
    const res = await fetch(`${BASE_URL}/backend/v1/agent/conversations?limit=${limit}`, {
      headers: {
        Authorization: token ? `Bearer ${token}` : '',
      },
    })
    if (!res.ok) return []
    const data = await res.json()
    return Array.isArray(data) ? data : data.items || []
  },

  /**
   * Carrega histórico de mensagens de uma conversa existente
   */
  async loadConversationMessages(conversationId: string): Promise<DisplayMessage[]> {
    const token = pb.authStore.token
    const res = await fetch(
      `${BASE_URL}/backend/v1/agent/conversations/${conversationId}/messages`,
      {
        headers: {
          Authorization: token ? `Bearer ${token}` : '',
        },
      },
    )
    if (!res.ok) throw new Error('Não foi possível carregar as mensagens anteriores')
    const payload = (await res.json()) as { messages?: AgentMessage[] } | AgentMessage[]
    const rawMessages: AgentMessage[] = Array.isArray(payload) ? payload : payload.messages || []
    return displayableMessages(rawMessages)
  },
}
