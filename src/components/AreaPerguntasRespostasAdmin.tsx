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

  // Helper para renderizar células e tokens com contraste escuro
  const renderTokens = (textContent: string) => {
    const tokens = textContent.split(/(\*\*.*?\*\*|R\$\s*[\d.,]+)/g)
    return (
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
                    ? 'text-[#38BDF8] bg-sky-950/60 px-1.5 py-0.5 rounded text-xs sm:text-sm border border-sky-500/30 inline-block font-mono my-0.5'
                    : 'text-slate-100',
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
                className="font-bold font-mono text-[#38BDF8] bg-sky-950/60 px-1.5 py-0.5 rounded text-xs sm:text-sm border border-sky-500/30 inline-block mx-0.5"
              >
                {token}
              </span>
            )
          }
          return token
        })}
      </span>
    )
  }

  // Verifica se a linha é parte de uma tabela markdown
  const isTableRow = (line: string) => line.trim().startsWith('|') && line.trim().endsWith('|')
  const isTableSeparator = (line: string) => /^\|[\s\-:|]+\|$/.test(line.trim())

  return (
    <div className="space-y-2 text-xs sm:text-sm leading-relaxed text-slate-200 break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />
        }

        // Títulos markdown
        if (trimmed.startsWith('### ')) {
          return (
            <h5 key={idx} className="font-bold text-sky-400 text-xs sm:text-sm mt-2 mb-1">
              {trimmed.replace(/^###\s+/, '')}
            </h5>
          )
        }
        if (trimmed.startsWith('## ') || trimmed.startsWith('# ')) {
          return (
            <h4 key={idx} className="font-extrabold text-sky-300 text-sm sm:text-base mt-2 mb-1">
              {trimmed.replace(/^#{1,2}\s+/, '')}
            </h4>
          )
        }

        // Tabela markdown renderizada de forma limpa e legível no escuro
        if (isTableRow(trimmed)) {
          if (isTableSeparator(trimmed)) {
            return null // Linha divisória |---|---|
          }

          const cells = trimmed
            .split('|')
            .slice(1, -1)
            .map((c) => c.trim())

          // Se a próxima linha for separadora, esta é um cabeçalho
          const nextLine = lines[idx + 1]?.trim() || ''
          const isHeader = isTableSeparator(nextLine)

          return (
            <div
              key={idx}
              className={cn(
                'grid gap-2 py-1.5 px-2 rounded-md border text-xs overflow-x-auto',
                isHeader
                  ? 'bg-[#1A1F2C] border-[#2E364A] font-bold text-slate-200'
                  : 'bg-[#11141C]/80 border-[#222736] text-slate-300',
              )}
              style={{
                gridTemplateColumns: `repeat(${Math.max(cells.length, 1)}, minmax(0, 1fr))`,
              }}
            >
              {cells.map((cell, cIdx) => (
                <div key={cIdx} className="truncate">
                  {renderTokens(cell)}
                </div>
              ))}
            </div>
          )
        }

        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ')
        const textContent = isBullet ? trimmed.substring(2) : line
        const renderedLine = renderTokens(textContent)

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-2">
              <span className="text-[#38BDF8] font-bold text-sm leading-none mt-1">•</span>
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
    <section className="bg-[#151821] rounded-xl border border-[#222736] shadow-sm overflow-hidden">
      {/* CABEÇALHO DA SEÇÃO DE PERGUNTAS & RESPOSTAS */}
      <div className="bg-[#151821] border-b border-[#222736] p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="h-10 w-10 rounded-xl bg-[#0284C7]/20 text-[#38BDF8] flex items-center justify-center shrink-0 border border-[#0284C7]/40 shadow-inner">
              <Sparkles className="h-5 w-5 text-[#38BDF8]" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base sm:text-lg font-bold text-slate-100 tracking-tight">
                  Perguntas & Respostas em Linguagem Natural
                </h3>
                <Badge className="bg-[#151821] text-[#D4AF37] border-[#D4AF37]/50 font-bold text-[10px] px-2 py-0.5">
                  <ShieldCheck className="w-3 h-3 mr-1 text-[#D4AF37]" />
                  Administrador Exclusivo
                </Badge>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Faça perguntas em português e receba respostas imediatas com base em todas as
                coleções do sistema: receitas, despesas, turmas, alunos, devedores, acordos, saldos
                PJ/PF, prestação de contas e comissões.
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
                className="h-8 text-xs text-slate-400 hover:text-rose-400 hover:bg-rose-500/10"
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
                className="h-8 text-xs text-slate-300 border-[#222736] bg-[#0B0C11] hover:bg-[#1B1F2B] hover:text-white"
                title="Recarregar dados do painel"
              >
                <RefreshCw className="h-3.5 w-3.5 mr-1 text-[#D4AF37]" />
                Atualizar Painel
              </Button>
            )}
          </div>
        </div>

        {/* SUGESTÕES RÁPIDAS CLICÁVEIS */}
        <div className="mt-4 pt-3 border-t border-[#222736]">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300 mb-2">
            <HelpCircle className="h-3.5 w-3.5 text-[#38BDF8]" />
            <span>Exemplos rápidos de perguntas:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {SUGESTOES_ADMIN_FINANCEIRO.map((sugestao, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSendMessage(sugestao)}
                disabled={isLoading}
                className="inline-flex items-center text-xs bg-[#0B0C11] text-slate-200 hover:text-white hover:bg-[#1B2234] border border-[#222736] hover:border-[#38BDF8]/50 rounded-full px-3 py-1.5 font-medium transition-all shadow-xs disabled:opacity-50 disabled:cursor-not-allowed group text-left"
              >
                <span>{sugestao}</span>
                <ArrowRight className="h-3 w-3 ml-1.5 text-slate-500 group-hover:text-[#38BDF8] transition-colors" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* HISTÓRICO DA CONVERSA NA SESSÃO */}
      <div className="p-4 sm:p-5 bg-[#0B0C11]/50">
        {messages.length === 0 ? (
          <div className="py-10 px-4 text-center rounded-xl bg-[#0B0C11] border border-dashed border-[#222736]">
            <div className="h-12 w-12 rounded-full bg-[#0284C7]/15 text-[#38BDF8] flex items-center justify-center mx-auto mb-3 border border-[#0284C7]/30">
              <Bot className="h-6 w-6 text-[#38BDF8]" />
            </div>
            <h4 className="text-sm font-bold text-slate-100">
              Pronto para responder às suas dúvidas sobre o financeiro
            </h4>
            <p className="text-xs text-slate-400 max-w-lg mx-auto mt-1 leading-relaxed">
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
                    <div className="h-8 w-8 rounded-lg bg-[#0284C7]/20 border border-[#0284C7]/40 text-[#38BDF8] flex items-center justify-center shrink-0 shadow-sm mt-1">
                      <Bot className="h-4 w-4" />
                    </div>
                  )}

                  <div
                    className={cn(
                      'max-w-[85%] sm:max-w-[78%] rounded-2xl p-4 shadow-sm transition-all',
                      isAssistant
                        ? msg.error
                          ? 'bg-rose-950/40 border border-rose-500/40 text-rose-200'
                          : 'bg-[#151821] border border-[#222736] text-slate-200'
                        : 'bg-[#0284C7] text-white rounded-tr-xs shadow-md',
                    )}
                  >
                    {!isAssistant ? (
                      <p className="whitespace-pre-wrap leading-relaxed text-xs sm:text-sm font-medium text-white">
                        {msg.content}
                      </p>
                    ) : msg.isStreaming && !msg.content ? (
                      <div className="flex items-center gap-2 text-xs text-slate-400 py-1">
                        <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#38BDF8]" />
                        <span>Analisando os dados financeiros...</span>
                      </div>
                    ) : (
                      <div>
                        <FormattedAnswerContent content={msg.content} />

                        {msg.isStreaming && (
                          <span className="inline-block w-1.5 h-3.5 bg-[#38BDF8] animate-pulse ml-1 align-middle" />
                        )}

                        {/* Citações / Origem dos dados quando houver */}
                        {msg.citations && msg.citations.length > 0 && (
                          <div className="mt-3 pt-2.5 border-t border-[#222736] text-[11px] text-slate-400">
                            <span className="font-semibold text-slate-300 block mb-1">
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
                                    className="text-[10px] bg-[#0B0C11] border-[#222736] text-slate-300 font-normal"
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
                    <div className="h-8 w-8 rounded-lg bg-[#151821] border border-[#222736] text-slate-300 flex items-center justify-center shrink-0 shadow-sm mt-1">
                      <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              )
            })}

            {/* Tratamento de erro amigável com botão de tentar novamente */}
            {errorMessage && (
              <div className="p-3 bg-rose-950/40 border border-rose-500/40 rounded-xl text-xs text-rose-200 flex items-start justify-between gap-3 animate-fade-in">
                <div className="flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <strong className="block font-semibold text-rose-200">
                      Não foi possível completar a consulta
                    </strong>
                    <span className="text-rose-300">{errorMessage}</span>
                  </div>
                </div>
                {lastQuestionAttempt && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleRetry}
                    disabled={isLoading}
                    className="h-7 px-2 text-xs bg-[#151821] text-rose-300 border-rose-500/40 hover:bg-rose-950/60 shrink-0 font-semibold"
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
        <div className="mt-4 pt-3 border-t border-[#222736]">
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
                className="resize-none pr-10 text-xs sm:text-sm bg-[#0B0C11] border-[#222736] text-slate-100 placeholder:text-slate-500 focus-visible:ring-[#0284C7] focus-visible:border-[#0284C7] rounded-xl"
              />
              <div className="absolute bottom-2 right-2.5 text-[10px] text-slate-500 pointer-events-none hidden sm:block">
                Enter para enviar
              </div>
            </div>

            <Button
              type="submit"
              disabled={isLoading || !inputMessage.trim()}
              className="w-full sm:w-auto h-10 px-4 bg-[#0284C7] hover:bg-[#0369A1] text-white font-bold text-xs sm:text-sm rounded-xl shrink-0 shadow-sm transition-all"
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

          <div className="flex items-center justify-between text-[11px] text-slate-500 mt-2 px-1">
            <span className="flex items-center gap-1">
              <Bot className="h-3 w-3 text-[#38BDF8]" />
              Agente Nativo Skip Cloud com ferramentas sobre Contas, Clientes e Devedores
            </span>
            <span>Critérios reais do painel e do caixa</span>
          </div>
        </div>
      </div>
    </section>
  )
}
