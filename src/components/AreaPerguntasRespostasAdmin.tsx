import React, { useState, useEffect, useRef } from 'react'
import {
  Sparkles,
  Send,
  RefreshCw,
  AlertCircle,
  HelpCircle,
  Bot,
  User,
  Trash2,
  Clock,
  ArrowRight,
  TrendingUp,
  ShieldCheck,
  CheckCircle2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { agentChatService } from '@/services/agentChat'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import type { DisplayMessage, AgentCitation } from '@/lib/skipAi'

export interface MensagemAdminChat {
  id: string
  role: 'user' | 'assistant'
  content: string
  created?: string
  isStreaming?: boolean
  citations?: AgentCitation[]
  error?: boolean
}

export const SUGESTOES_ADMIN_FINANCEIRO = [
  'Quanto tenho a receber este mês?',
  'Quem está devendo há mais de 60 dias?',
  'Qual o saldo projetado para o fim do mês?',
  'Quais contas vencem nos próximos 5 dias?',
  'Qual o total a pagar pendente neste mês?',
]

const STORAGE_ADMIN_CONV_KEY = 'infolegis_admin_qa_conv_id'

/**
 * Destaca valores em reais (ex.: R$ 1.500,00 ou R$ 45.200,50) ou percentuais
 * com estilo tipográfico proeminente na paleta #0F4C81 e #00A3A1 da marca.
 */
export function FormattedAnswerContent({ content }: { content: string }) {
  const lines = content.split('\n')

  return (
    <div className="space-y-2 text-xs sm:text-sm leading-relaxed text-slate-800 break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />
        }

        // Títulos markdown
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={idx} className="font-bold text-[#0F4C81] text-xs sm:text-sm mt-2 mb-1">
              {trimmed.replace(/^###\s+/, '')}
            </h5>
          )
        }
        if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
          return (
            <h4 key={idx} className="font-extrabold text-[#0F4C81] text-sm sm:text-base mt-2 mb-1">
              {trimmed.replace(/^#{1,2}\s+/, '')}
            </h4>
          )
        }

        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ')
        const textContent = isBullet ? trimmed.substring(2) : line

        // Identifica e destaca valores em Reais (R$ ...) e formatação markdown **negrito**
        // Regex para capturar R$ 1.234,56 ou **R$ 1.234,56** ou **texto**
        const tokens = textContent.split(/(\*\*.*?\*\*|R\$\s*[\d.,]+)/g)

        const renderedLine = (
          <span>
            {tokens.map((token, tIdx) => {
              if (token.startsWith('**') && token.endsWith('**')) {
                const inner = token.slice(2, -2)
                const isMonetary = /^R\$\s*[\d.,]+/.test(inner)
                return (
                  <strong
                    key={tIdx}
                    className={cn(
                      'font-bold',
                      isMonetary
                        ? 'text-[#0F4C81] bg-blue-50/90 px-1.5 py-0.5 rounded text-sm sm:text-base border border-blue-200/60 inline-block font-mono my-0.5'
                        : 'text-slate-900',
                    )}
                  >
                    {inner}
                  </strong>
                )
              }

              if (/^R\$\s*[\d.,]+/.test(token)) {
                return (
                  <span
                    key={tIdx}
                    className="font-bold font-mono text-[#0F4C81] bg-blue-50/90 px-1.5 py-0.5 rounded text-xs sm:text-sm border border-blue-200/50 inline-block mx-0.5"
                  >
                    {token}
                  </span>
                )
              }
              return token
            })}
          </span>
        )

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-[#00A3A1] font-bold text-sm leading-none mt-1">•</span>
              <div className="flex-1">{renderedLine}</div>
            </div>
          )
        }

        return <p key={idx}>{renderedLine}</p>
      })}
    </div>
  )
}

interface AreaPerguntasRespostasAdminProps {
  onAtualizarDados?: () => void
}

export function AreaPerguntasRespostasAdmin({
  onAtualizarDados,
}: AreaPerguntasRespostasAdminProps) {
  const { user, isAdmin } = useAuth()
  const [conversationId, setConversationId] = useState<string | null>(() => {
    return localStorage.getItem(STORAGE_ADMIN_CONV_KEY)
  })
  const [messages, setMessages] = useState<MensagemAdminChat[]>([])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [lastQuestionAttempt, setLastQuestionAttempt] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  // Rolagem suave até a última mensagem
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  useEffect(() => {
    if (messages.length > 0 || isLoading) {
      scrollToBottom()
    }
  }, [messages, isLoading])

  // Salva no localStorage quando o conversationId muda
  useEffect(() => {
    if (conversationId) {
      localStorage.setItem(STORAGE_ADMIN_CONV_KEY, conversationId)
    } else {
      localStorage.removeItem(STORAGE_ADMIN_CONV_KEY)
    }
  }, [conversationId])

  // Carrega histórico existente de mensagens
  useEffect(() => {
    if (!conversationId || !user || !isAdmin) return

    let isMounted = true
    agentChatService
      .loadConversationMessages(conversationId)
      .then((history: DisplayMessage[]) => {
        if (!isMounted) return
        if (history.length > 0) {
          setMessages(
            history.map((m) => ({
              id: m.id,
              role: m.role,
              content: m.content,
              citations: m.citations,
              created: m.created,
            })),
          )
        }
      })
      .catch(() => {
        if (isMounted) {
          setConversationId(null)
          localStorage.removeItem(STORAGE_ADMIN_CONV_KEY)
        }
      })

    return () => {
      isMounted = false
    }
  }, [conversationId, user, isAdmin])

  // Limpa o chat
  const handleClearChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    setMessages([])
    setConversationId(null)
    localStorage.removeItem(STORAGE_ADMIN_CONV_KEY)
    setErrorMessage(null)
    setLastQuestionAttempt(null)
    setIsLoading(false)
  }

  // Envio de pergunta
  const handleSendMessage = async (textToSend?: string) => {
    const raw = textToSend !== undefined ? textToSend : inputMessage
    const text = raw.trim()
    if (!text || isLoading) return

    setInputMessage('')
    setErrorMessage(null)
    setLastQuestionAttempt(text)
    setIsLoading(true)

    const userMsgId = 'user_' + Date.now()
    const assistantMsgId = 'assistant_' + Date.now()

    const newMessages: MensagemAdminChat[] = [
      ...messages,
      { id: userMsgId, role: 'user', content: text, created: new Date().toISOString() },
      { id: assistantMsgId, role: 'assistant', content: '', isStreaming: true },
    ]
    setMessages(newMessages)

    const abortController = new AbortController()
    abortControllerRef.current = abortController

    try {
      const result = await agentChatService.sendMessageStream(
        text,
        conversationId,
        {
          signal: abortController.signal,
          onChunk: (_delta, full) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMsgId ? { ...msg, content: full, isStreaming: true } : msg,
              ),
            )
          },
          onCitations: (citations) => {
            setMessages((prev) =>
              prev.map((msg) => (msg.id === assistantMsgId ? { ...msg, citations } : msg)),
            )
          },
          onError: (err) => {
            setErrorMessage(err)
          },
        },
        { adminOnly: true },
      )

      if (result.conversation_id && result.conversation_id !== conversationId) {
        setConversationId(result.conversation_id)
      }

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? {
                ...msg,
                content: result.content,
                isStreaming: false,
                citations: result.citations,
              }
            : msg,
        ),
      )
    } catch (err: any) {
      if (abortController.signal.aborted) {
        setMessages((prev) => prev.filter((msg) => msg.id !== assistantMsgId))
        return
      }

      // Tenta fallback síncrono
      try {
        const syncResult = await agentChatService.sendMessageSync(text, conversationId, {
          adminOnly: true,
        })
        if (syncResult.conversation_id && syncResult.conversation_id !== conversationId) {
          setConversationId(syncResult.conversation_id)
        }
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content: syncResult.content,
                  isStreaming: false,
                  citations: syncResult.citations,
                }
              : msg,
          ),
        )
      } catch (fallbackErr: any) {
        const errorMsg =
          fallbackErr?.message ||
          err?.message ||
          'Não foi possível obter resposta no momento. Por favor, tente novamente.'
        setErrorMessage(errorMsg)
        setMessages((prev) =>
          prev.map((msg) =>
            msg.id === assistantMsgId
              ? {
                  ...msg,
                  content:
                    'Desculpe, ocorreu um erro ao consultar os dados financeiros. Verifique sua conexão e tente novamente.',
                  isStreaming: false,
                  error: true,
                }
              : msg,
          ),
        )
      }
    } finally {
      setIsLoading(false)
      abortControllerRef.current = null
    }
  }

  // Tenta novamente a última pergunta
  const handleRetry = () => {
    if (lastQuestionAttempt) {
      handleSendMessage(lastQuestionAttempt)
    }
  }

  // Se não for Administrador, não renderiza a área
  if (!isAdmin) {
    return null
  }

  return (
    <section className="bg-white rounded-xl border border-[#E5E9F0] shadow-xs overflow-hidden">
      {/* CABEÇALHO DA SEÇÃO DE PERGUNTAS & RESPOSTAS */}
      <div className="bg-gradient-to-r from-slate-50 via-blue-50/30 to-slate-50 border-b border-[#E5E9F0] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#0F4C81] to-[#00A3A1] text-white flex items-center justify-center shrink-0 shadow-sm ring-2 ring-blue-100">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Perguntas & Respostas em Linguagem Natural
                </h3>
                <Badge className="bg-[#0F4C81]/10 text-[#0F4C81] border-[#0F4C81]/20 font-bold text-[10px] px-2 py-0.5">
                  <ShieldCheck className="w-3 h-3 mr-1" />
                  Administrador Exclusivo
                </Badge>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Faça perguntas em português e receba respostas imediatas com base nos dados reais do
                financeiro da Infolegis (contas a receber, a pagar, inadimplência e projeções).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {messages.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearChat}
                disabled={isLoading}
                className="h-8 text-xs text-slate-500 hover:text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-3.5 w-3.5 mr-1" />
                Limpar Conversa
              </Button>
            )}
            {onAtualizarDados && (
              <Button
                variant="outline"
                size="sm"
                onClick={onAtualizarDados}
                className="h-8 text-xs text-slate-600 border-slate-200 hover:bg-slate-50"
                title="Recarregar dados do painel"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1" />
                Atualizar Painel
              </Button>
            )}
          </div>
        </div>

        {/* SUGESTÕES RÁPIDAS CLICÁVEIS */}
        <div className="mt-4 pt-3 border-t border-slate-200/60">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 mb-2">
            <HelpCircle className="h-3.5 w-3.5 text-[#00A3A1]" />
            <span>Exemplos rápidos de perguntas:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGESTOES_ADMIN_FINANCEIRO.map((sugestao, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(sugestao)}
                disabled={isLoading}
                className="inline-flex items-center text-xs bg-white text-slate-700 hover:text-[#0F4C81] hover:bg-blue-50/80 border border-slate-200 hover:border-[#0F4C81]/40 rounded-full px-3 py-1.5 font-medium transition-all shadow-2xs hover:shadow-xs disabled:opacity-50 disabled:cursor-not-allowed group text-left"
              >
                <span>{sugestao}</span>
                <ArrowRight className="h-3 w-3 ml-1.5 text-slate-400 group-hover:text-[#0F4C81] transition-colors" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* HISTÓRICO DA CONVERSA NA SESSÃO */}
      <div className="p-4 sm:p-5">
        {messages.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl bg-slate-50/60 border border-dashed border-slate-200">
            <div className="h-12 w-12 rounded-full bg-blue-50 text-[#0F4C81] flex items-center justify-center mx-auto mb-3">
              <Bot className="h-6 w-6 text-[#0F4C81]" />
            </div>
            <h4 className="text-sm font-bold text-slate-800">
              Pronto para responder às suas dúvidas sobre o financeiro
            </h4>
            <p className="text-xs text-slate-500 max-w-lg mx-auto mt-1 leading-relaxed">
              Digite qualquer pergunta no campo abaixo ou clique em um dos exemplos sugeridos. As
              respostas respeitam rigorosamente os títulos em aberto, baixas parciais por saldo
              restante e a projeção de liquidez da Infolegis.
            </p>
          </div>
        ) : (
          <div className="space-y-4 max-h-[500px] overflow-y-auto pr-1">
            {messages.map((msg) => {
              const isAssistant = msg.role === 'assistant'

              return (
                <div
                  key={msg.id}
                  className={cn(
                    'flex items-start gap-3 text-xs sm:text-sm',
                    isAssistant ? 'justify-start' : 'justify-end',
                  )}
                >
                  {isAssistant && (
                    <div className="h-8 w-8 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shrink-0 shadow-2xs mt-1">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'max-w-[85%] sm:max-w-[78%] rounded-2xl p-4 shadow-2xs transition-all',
                      isAssistant
                        ? msg.error
                          ? 'bg-rose-50 border border-rose-200 text-rose-900'
                          : 'bg-slate-50/90 border border-slate-200 text-slate-800'
                        : 'bg-gradient-to-r from-[#0F4C81] to-[#1F3864] text-white rounded-tr-xs',
                    )}
                  >
                    {!isAssistant ? (
                      <p className="whitespace-pre-wrap leading-relaxed text-xs sm:text-sm font-medium">
                        {msg.content}
                      </p>
                    ) : msg.isStreaming && !msg.content ? (
                      <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#0F4C81]" />
                        <span>Analisando os dados financeiros...</span>
                      </div>
                    ) : (
                      <div>
                        <FormattedAnswerContent content={msg.content} />

                        {msg.isStreaming && (
                          <span className="inline-block w-1.5 h-3.5 bg-[#0F4C81] animate-pulse ml-1 align-middle" />
                        )}

                        {/* Citações / Origem dos dados quando houver */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-slate-200 text-[11px] text-slate-500">
                            <span className="font-semibold text-slate-700 block mb-1">
                              Fontes consultadas:
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                              {msg.citations.map((c, cIdx) => {
                                const citationLabel =
                                  c.source_id || c.chunk_id || 'Registro do Sistema'
                                return (
                                  <Badge
                                    key={cIdx}
                                    variant="outline"
                                    className="text-[10px] bg-white border-slate-200 text-slate-600 font-normal"
                                  >
                                    {citationLabel}
                                  </Badge>
                                )
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {!isAssistant && (
                    <div className="h-8 w-8 rounded-lg bg-slate-200 text-slate-700 flex items-center justify-center shrink-0 shadow-2xs mt-1">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              )
            })}

            {/* Tratamento de erro amigável com botão de tentar novamente */}
            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start justify-between gap-3 animate-fade-in">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-semibold">
                      Não foi possível completar a consulta
                    </strong>
                    <span className="text-rose-700">{errorMessage}</span>
                  </div>
                </div>
                {lastQuestionAttempt && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetry}
                    disabled={isLoading}
                    className="h-7 px-2 text-xs bg-white text-rose-700 border-rose-200 hover:bg-rose-100/60 shrink-0 font-semibold"
                  >
                    <RefreshCw className="h-3 w-3 mr-1" />
                    Tentar Novamente
                  </Button>
                )}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        )}

        {/* CAIXA DE TEXTO (INPUT + BOTÃO ENVIAR) */}
        <div className="mt-4 pt-3 border-t border-slate-100">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSendMessage()
            }}
            className="flex flex-col sm:flex-row items-end gap-2"
          >
            <div className="relative flex-1 w-full">
              <Textarea
                ref={textareaRef}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault()
                    handleSendMessage()
                  }
                }}
                placeholder="Digite sua pergunta em português (ex.: quanto tenho a receber este mês?)..."
                rows={2}
                disabled={isLoading}
                className="resize-none pr-10 text-xs sm:text-sm border-slate-200 focus-visible:ring-[#0F4C81] focus-visible:border-[#0F4C81] rounded-xl"
              />
              <div className="absolute bottom-2 right-2.5 text-[10px] text-slate-400 pointer-events-none hidden sm:block">
                Enter para enviar
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading || !inputMessage.trim()}
              className="w-full sm:w-auto h-10 px-4 bg-[#0F4C81] hover:bg-[#0c3c66] text-white font-bold text-xs sm:text-sm rounded-xl shrink-0 shadow-sm transition-all"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                  Analisando...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4 mr-1.5" />
                  Enviar Pergunta
                </>
              )}
            </Button>
          </form>

          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-2 px-1">
            <span className="flex items-center gap-1">
              <Bot className="h-3 w-3 text-[#00A3A1]" />
              Agente Nativo Skip Cloud com ferramentas sobre Contas, Clientes e Devedores
            </span>
            <span>Critérios reais do painel e do caixa</span>
          </div>
        </div>
      </div>
    </section>
  )
}
