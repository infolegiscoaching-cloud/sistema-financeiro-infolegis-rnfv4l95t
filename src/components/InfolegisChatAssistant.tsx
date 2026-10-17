import React, { useState, useEffect, useRef, useCallback } from 'react'
import {
  Send,
  X,
  Trash2,
  Sparkles,
  Maximize2,
  Minimize2,
  AlertCircle,
  Clock,
  ArrowRight,
  Database,
  CheckCircle2,
  RefreshCw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  UserCheck,
  FileText,
  ExternalLink,
  ShieldAlert,
  Check,
  Ban,
  Layers,
  Printer,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNavigate } from 'react-router-dom'
import { Textarea } from '@/components/ui/textarea'
import { agentChatService, type ProposedAction } from '@/services/agentChat'
import { ReciboModal } from '@/components/ReciboModal'
import type { Recibo } from '@/types/financeiro'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import type { DisplayMessage, AgentCitation } from '@/lib/skipAi'
import {
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  getSpeechRecognitionConstructor,
  getSpeechErrorMessage,
  speakText,
  stopSpeaking,
  type ISpeechRecognition,
} from '@/lib/speechVoice'

interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  citations?: AgentCitation[]
  created?: string
  isStreaming?: boolean
  proposedAction?: ProposedAction | null
  actionStatus?: 'pending' | 'confirmed' | 'rejected' | 'executing'
  actionResult?: string
}

const STORAGE_CONV_KEY = 'infolegis_agent_conv_id'
const STORAGE_TTS_ENABLED_KEY = 'infolegis_agent_tts_enabled'

const SUGESTOES_RAPIDAS = [
  'Quais clientes estão em atraso há mais de 15 dias?',
  'Marcar conta de energia de R$ 350 como paga hoje',
  'Registrar despesa de R$ 420 para manutenção com vencimento dia 10',
  'Cancelar o acordo AC-2025-001',
  'Cadastrar cliente PJ Alpha Treinamentos com CNPJ 12.345.678/0001-90',
  'Quanto temos a receber em Cursos e Turmas neste mês?',
]

/**
 * Extrai bloco de proposta de ação no formato ```action_proposal { ... } ```
 */
function extractActionProposal(content: string): {
  cleanContent: string
  proposal: ProposedAction | null
} {
  if (!content) return { cleanContent: '', proposal: null }

  const match = content.match(/```action_proposal\s*([\s\S]*?)\s*```/)
  if (!match) return { cleanContent: content, proposal: null }

  let proposal: ProposedAction | null = null
  try {
    proposal = JSON.parse(match[1]) as ProposedAction
  } catch {
    proposal = null
  }

  const cleanContent = content.replace(/```action_proposal[\s\S]*?```/, '').trim()
  return { cleanContent, proposal }
}

/**
 * Formata texto com Markdown simples (negrito, listas, títulos e quebras de linha)
 * Totalmente estilizado para o tema escuro grafite/dourado
 */
function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n')

  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed break-words text-slate-200">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />
        }

        // Títulos Markdown (#, ##, ###)
        if (trimmed.startsWith('### ')) {
          return (
            <h4
              key={idx}
              className="font-bold text-[#D4AF37] text-xs sm:text-sm mt-2 mb-1 tracking-wide"
            >
              {trimmed.replace(/^###\s+/, '')}
            </h4>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3
              key={idx}
              className="font-bold text-[#D4AF37] text-sm sm:text-base mt-2 mb-1 tracking-wide"
            >
              {trimmed.replace(/^##\s+/, '')}
            </h3>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2
              key={idx}
              className="font-bold text-[#D4AF37] text-base sm:text-lg mt-3 mb-1 tracking-wide"
            >
              {trimmed.replace(/^#\s+/, '')}
            </h2>
          )
        }

        // Listas com marcadores (* ou -)
        const isBullet = trimmed.startsWith('- ') || trimmed.startsWith('* ')
        const textContent = isBullet ? trimmed.substring(2) : line

        // Renderiza negrito (**texto**)
        const parts = textContent.split(/(\*\*.*?\*\*)/g)

        const renderedLine = (
          <span>
            {parts.map((part, pIdx) => {
              if (part.startsWith('**') && part.endsWith('**')) {
                return (
                  <strong key={pIdx} className="font-semibold text-amber-300">
                    {part.slice(2, -2)}
                  </strong>
                )
              }
              return part
            })}
          </span>
        )

        if (isBullet) {
          return (
            <div key={idx} className="flex items-start gap-1.5 pl-2">
              <span className="text-[#D4AF37] font-bold text-xs mt-0.5">•</span>
              <div className="flex-1">{renderedLine}</div>
            </div>
          )
        }

        return <p key={idx}>{renderedLine}</p>
      })}
    </div>
  )
}

export function InfolegisChatAssistant() {
  const { user, isAdmin } = useAuth()
  const navigate = useNavigate()
  const [isOpen, setIsOpen] = useState(false)
  const [isExpanded, setIsExpanded] = useState(false)
  const [conversationId, setConversationId] = useState<string | null>(() => {
    return localStorage.getItem(STORAGE_CONV_KEY)
  })
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [inputMessage, setInputMessage] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [activeTool, setActiveTool] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Suporte a voz (Web Speech API)
  const [speechSupported, setSpeechSupported] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [speechInterimText, setSpeechInterimText] = useState('')

  // Suporte a síntese de voz (TTS)
  const [ttsSupported, setTtsSupported] = useState(false)
  const [isTtsEnabled, setIsTtsEnabled] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_TTS_ENABLED_KEY) === 'true'
  })
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [currentlySpeakingId, setCurrentlySpeakingId] = useState<string | null>(null)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const abortControllerRef = useRef<AbortController | null>(null)
  const recognitionRef = useRef<ISpeechRecognition | null>(null)

  // Verifica suporte no carregamento inicial
  useEffect(() => {
    setSpeechSupported(isSpeechRecognitionSupported())
    setTtsSupported(isSpeechSynthesisSupported())
  }, [])

  // Persiste preferência de TTS
  useEffect(() => {
    localStorage.setItem(STORAGE_TTS_ENABLED_KEY, String(isTtsEnabled))
    if (!isTtsEnabled) {
      stopSpeaking()
      setIsSpeaking(false)
      setCurrentlySpeakingId(null)
    }
  }, [isTtsEnabled])

  // Scroll automático para a última mensagem
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    messagesEndRef.current?.scrollIntoView({ behavior })
  }, [])

  useEffect(() => {
    if (isOpen) {
      scrollToBottom('auto')
      textareaRef.current?.focus()
    } else {
      stopSpeaking()
      setIsSpeaking(false)
      setCurrentlySpeakingId(null)
      if (recognitionRef.current && isListening) {
        try {
          recognitionRef.current.abort()
        } catch {
          /* ignore */
        }
        setIsListening(false)
      }
    }
  }, [isOpen, isListening, scrollToBottom])

  useEffect(() => {
    scrollToBottom()
  }, [messages, isLoading, activeTool, speechInterimText, scrollToBottom])

  // Estado para visualização/impressão imediata de recibo emitido pelo chat
  const [reciboVisualizacao, setReciboVisualizacao] = useState<Recibo | null>(null)
  const [modalReciboAberto, setModalReciboAberto] = useState(false)

  // Carrega histórico se houver conversa salva
  useEffect(() => {
    if (!conversationId || !user) return

    let isMounted = true
    agentChatService
      .loadConversationMessages(conversationId)
      .then((history: DisplayMessage[]) => {
        if (!isMounted) return
        if (history.length > 0) {
          setMessages(
            history.map((m) => {
              const parsed = extractActionProposal(m.content)
              return {
                id: m.id,
                role: m.role,
                content: parsed.cleanContent,
                proposedAction: parsed.proposal,
                actionStatus: parsed.proposal ? 'pending' : undefined,
                citations: m.citations,
                created: m.created,
              }
            }),
          )
        }
      })
      .catch(() => {
        if (isMounted) {
          setConversationId(null)
          localStorage.removeItem(STORAGE_CONV_KEY)
        }
      })

    return () => {
      isMounted = false
    }
  }, [conversationId, user, isAdmin])

  // Salva no localStorage quando o ID muda
  useEffect(() => {
    if (conversationId) {
      localStorage.setItem(STORAGE_CONV_KEY, conversationId)
    } else {
      localStorage.removeItem(STORAGE_CONV_KEY)
    }
  }, [conversationId])

  // Ouvinte global para abrir o painel da Secretária ao clicar na notificação
  useEffect(() => {
    const handleAbrirSecretaria = () => {
      if (user) {
        setIsOpen(true)
      }
    }
    window.addEventListener('abrir-secretaria-infolegis', handleAbrirSecretaria)
    return () => {
      window.removeEventListener('abrir-secretaria-infolegis', handleAbrirSecretaria)
    }
  }, [user])

  // Para síntese de fala quando o componente desmontar
  useEffect(() => {
    return () => {
      stopSpeaking()
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort()
        } catch {
          /* ignore */
        }
      }
    }
  }, [])

  // Leitura em voz alta de uma mensagem da Secretária
  const handleToggleSpeak = useCallback(
    (msgId: string, text: string) => {
      if (!ttsSupported) return

      if (isSpeaking && currentlySpeakingId === msgId) {
        stopSpeaking()
        setIsSpeaking(false)
        setCurrentlySpeakingId(null)
        return
      }

      setIsSpeaking(true)
      setCurrentlySpeakingId(msgId)
      speakText(
        text,
        () => {
          setIsSpeaking(false)
          setCurrentlySpeakingId(null)
        },
        () => {
          setIsSpeaking(false)
          setCurrentlySpeakingId(null)
        },
      )
    },
    [currentlySpeakingId, isSpeaking, ttsSupported],
  )

  const handleClearChat = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    stopSpeaking()
    setIsSpeaking(false)
    setCurrentlySpeakingId(null)
    setMessages([])
    setConversationId(null)
    localStorage.removeItem(STORAGE_CONV_KEY)
    setErrorMessage(null)
    setActiveTool(null)
    setIsLoading(false)
  }

  // Executar ação após confirmação do usuário
  const handleConfirmAction = async (msgId: string, proposal: ProposedAction) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === msgId ? { ...m, actionStatus: 'executing' } : m)),
    )
    setErrorMessage(null)

    try {
      const res = await agentChatService.executeAction(
        proposal.action,
        proposal.data,
        conversationId,
      )

      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: 'confirmed',
                actionResult: res.mensagem || 'Ação executada com sucesso!',
              }
            : m,
        ),
      )

      // Se a ação gerou um recibo, abre a pré-visualização oficial pronta para imprimir
      if (res.recibo && (res.abrir_impressao || proposal.action === 'emitir_recibo')) {
        setReciboVisualizacao(res.recibo as Recibo)
        setModalReciboAberto(true)
      }

      if (isTtsEnabled && res.mensagem) {
        speakText(res.mensagem)
      }
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : 'Falha ao executar ação solicitada.'
      setErrorMessage(errMsg)
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msgId
            ? {
                ...m,
                actionStatus: 'pending', // permite tentar novamente
              }
            : m,
        ),
      )
    }
  }

  // Rejeitar ação proposta
  const handleRejectAction = (msgId: string) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId
          ? {
              ...m,
              actionStatus: 'rejected',
              actionResult: 'Ação cancelada pelo usuário. Nenhuma alteração foi realizada.',
            }
          : m,
      ),
    )
  }

  const handleSendMessage = async (textToSend?: string) => {
    const raw = textToSend !== undefined ? textToSend : inputMessage
    const text = raw.trim()
    if (!text || isLoading) return

    // Se estiver ouvindo pelo microfone, para
    if (recognitionRef.current && isListening) {
      try {
        recognitionRef.current.stop()
      } catch {
        /* ignore */
      }
      setIsListening(false)
      setSpeechInterimText('')
    }

    // Interrompe qualquer fala anterior ao enviar nova mensagem
    stopSpeaking()
    setIsSpeaking(false)
    setCurrentlySpeakingId(null)

    setInputMessage('')
    setSpeechInterimText('')
    setErrorMessage(null)
    setIsLoading(true)

    const userMsgId = 'user_' + Date.now()
    const assistantMsgId = 'assistant_' + Date.now()

    const newMessages: ChatMessage[] = [
      ...messages,
      { id: userMsgId, role: 'user', content: text, created: new Date().toISOString() },
      { id: assistantMsgId, role: 'assistant', content: '', isStreaming: true },
    ]
    setMessages(newMessages)

    const abortController = new AbortController()
    abortControllerRef.current = abortController

    try {
      const result = await agentChatService.sendMessageStream(text, conversationId, {
        signal: abortController.signal,
        onChunk: (_delta, full) => {
          const parsed = extractActionProposal(full)
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: parsed.cleanContent,
                    proposedAction: parsed.proposal,
                    actionStatus: parsed.proposal ? 'pending' : undefined,
                    isStreaming: true,
                  }
                : msg,
            ),
          )
        },
        onToolCallStart: (info) => {
          setActiveTool(info.name)
        },
        onToolCallDone: () => {
          setActiveTool(null)
        },
        onCitations: (citations) => {
          setMessages((prev) =>
            prev.map((msg) => (msg.id === assistantMsgId ? { ...msg, citations } : msg)),
          )
        },
        onError: (err) => {
          setErrorMessage(err)
        },
      })

      if (result.conversation_id && result.conversation_id !== conversationId) {
        setConversationId(result.conversation_id)
      }

      const finalParsed = extractActionProposal(result.content)

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMsgId
            ? {
                ...msg,
                content: finalParsed.cleanContent,
                proposedAction: finalParsed.proposal,
                actionStatus: finalParsed.proposal ? 'pending' : undefined,
                isStreaming: false,
                citations: result.citations,
              }
            : msg,
        ),
      )

      // Se a opção de leitura automática de voz estiver ligada, lê a resposta
      if (isTtsEnabled && finalParsed.cleanContent) {
        handleToggleSpeak(assistantMsgId, finalParsed.cleanContent)
      }

      // Se o painel estiver minimizado/fechado enquanto finalizou, dispara toast WhatsApp
      if (!isOpen && finalParsed.cleanContent) {
        window.dispatchEvent(
          new CustomEvent('notificacao-secretaria-infolegis', {
            detail: {
              titulo: 'Secretária Infolegis',
              previa: finalParsed.cleanContent.slice(0, 140),
              conversaId: result.conversation_id || conversationId || undefined,
            },
          }),
        )
      }
    } catch (err: unknown) {
      const errorStr = err instanceof Error ? err.message : String(err)
      if (!errorStr.includes('abort') && !errorStr.includes('AbortError')) {
        try {
          const syncRes = await agentChatService.sendMessageSync(text, conversationId)
          if (syncRes.conversation_id && syncRes.conversation_id !== conversationId) {
            setConversationId(syncRes.conversation_id)
          }

          const syncParsed = extractActionProposal(syncRes.content)

          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: syncParsed.cleanContent,
                    proposedAction: syncParsed.proposal,
                    actionStatus: syncParsed.proposal ? 'pending' : undefined,
                    isStreaming: false,
                    citations: syncRes.citations,
                  }
                : msg,
            ),
          )

          if (isTtsEnabled && syncParsed.cleanContent) {
            handleToggleSpeak(assistantMsgId, syncParsed.cleanContent)
          }

          if (!isOpen && syncParsed.cleanContent) {
            window.dispatchEvent(
              new CustomEvent('notificacao-secretaria-infolegis', {
                detail: {
                  titulo: 'Secretária Infolegis',
                  previa: syncParsed.cleanContent.slice(0, 140),
                  conversaId: syncRes.conversation_id || conversationId || undefined,
                },
              }),
            )
          }
        } catch (syncErr: unknown) {
          const finalErrMsg =
            syncErr instanceof Error ? syncErr.message : 'Falha na resposta da Secretária.'
          setErrorMessage(finalErrMsg)
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: `Desculpe, não consegui processar sua solicitação no momento: ${finalErrMsg}`,
                    isStreaming: false,
                  }
                : msg,
            ),
          )
        }
      }
    } finally {
      setIsLoading(false)
      setActiveTool(null)
      abortControllerRef.current = null
      setTimeout(() => textareaRef.current?.focus(), 50)
    }
  }

  // Controle de gravação / reconhecimento de voz (garantindo as MESMAS capacidades do texto)
  const handleToggleVoiceRecognition = () => {
    if (!speechSupported) {
      setErrorMessage(
        'Seu navegador não suporta reconhecimento de voz nativo (Web Speech API). Recomendamos o Google Chrome, Edge ou Safari.',
      )
      return
    }

    if (isListening && recognitionRef.current) {
      try {
        recognitionRef.current.stop()
      } catch {
        /* ignore */
      }
      setIsListening(false)
      setSpeechInterimText('')
      return
    }

    const SpeechConstructor = getSpeechRecognitionConstructor()
    if (!SpeechConstructor) return

    try {
      stopSpeaking()
      setIsSpeaking(false)
      setCurrentlySpeakingId(null)

      const recognition = new SpeechConstructor()
      recognitionRef.current = recognition
      recognition.lang = 'pt-BR'
      recognition.continuous = false
      recognition.interimResults = true
      recognition.maxAlternatives = 1

      let finalTranscript = ''

      recognition.onstart = () => {
        setIsListening(true)
        setErrorMessage(null)
        setSpeechInterimText('')
      }

      recognition.onresult = (event) => {
        let interim = ''
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          const item = event.results[i]
          if (item.isFinal) {
            finalTranscript += item[0].transcript
          } else {
            interim += item[0].transcript
          }
        }

        const currentText = (finalTranscript + ' ' + interim).trim()
        if (currentText) {
          setInputMessage(currentText)
          setSpeechInterimText(currentText)
        }
      }

      recognition.onerror = (event) => {
        setIsListening(false)
        setSpeechInterimText('')
        if (event.error !== 'aborted') {
          const friendly = getSpeechErrorMessage(event.error)
          setErrorMessage(friendly)
        }
      }

      recognition.onend = () => {
        setIsListening(false)
        setSpeechInterimText('')
        const textToAutoSend = finalTranscript.trim()
        if (textToAutoSend) {
          // Passa pelo mesmo handleSendMessage (mesma IA, mesmas ações, mesma confirmação)
          handleSendMessage(textToAutoSend)
        }
      }

      recognition.start()
    } catch {
      setIsListening(false)
      setSpeechInterimText('')
      setErrorMessage(
        'Não foi possível inicializar o microfone. Verifique se o navegador possui permissão para acessar o dispositivo.',
      )
    }
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSendMessage()
    }
  }

  // Secretária disponível para todos os perfis autenticados (com permissões aplicadas por perfil)
  if (!user) return null

  return (
    <>
      {/* Botão Flutuante "Secretária Infolegis" (Tema Escuro Grafite + Dourado) */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center flex-row-reverse group animate-in fade-in zoom-in-95 duration-200 pointer-events-auto">
          <Button
            onClick={() => setIsOpen(true)}
            className="h-14 w-14 rounded-full bg-[#151821] text-[#D4AF37] border-2 border-[#D4AF37]/60 shadow-xl shadow-black/60 hover:scale-105 hover:border-[#D4AF37] hover:shadow-[#D4AF37]/20 transition-all duration-300 p-0 flex items-center justify-center relative shrink-0"
            aria-label="Abrir Secretária Infolegis"
            title="Abrir Secretária Infolegis (Chat e Comando de Voz)"
          >
            <UserCheck className="h-7 w-7 text-[#D4AF37] drop-shadow" />
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4AF37] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#D4AF37] border-2 border-[#0B0C11]"></span>
            </span>
          </Button>

          {/* Rótulo animado à esquerda no hover */}
          <div className="mr-2 pointer-events-none opacity-0 -translate-x-2 max-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-out group-hover:opacity-100 group-hover:translate-x-0 group-hover:max-w-xs flex items-center gap-1.5 bg-[#151821] text-[#D4AF37] text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg shadow-black/50 border border-[#222736]">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37] animate-pulse shrink-0" />
            <span className="shrink-0 text-slate-100">Secretária Infolegis</span>
          </div>
        </div>
      )}

      {/* Painel do Chat (Tema Escuro Grafite #0B0C11, Cards #151821, Bordas #222736, Dourado #D4AF37) */}
      {isOpen && (
        <div
          className={cn(
            'fixed z-50 bg-[#0B0C11] shadow-2xl flex flex-col border border-[#222736] transition-all duration-300 antialiased',
            isExpanded
              ? 'inset-3 sm:inset-6 md:inset-10 rounded-2xl'
              : 'bottom-0 right-0 w-full sm:bottom-4 sm:right-4 sm:w-[490px] sm:max-w-[calc(100vw-2rem)] h-[96vh] sm:h-[660px] sm:max-h-[88vh] sm:rounded-2xl rounded-t-2xl shadow-black/80',
          )}
        >
          {/* Cabeçalho do Chat — Escuro com detalhes dourados */}
          <div className="px-4 py-3 border-b border-[#222736] bg-[#151821] text-slate-100 flex items-center justify-between sm:rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-[#0B0C11] border border-[#D4AF37]/40 flex items-center justify-center text-[#D4AF37] shadow-inner relative">
                <UserCheck className="h-5 w-5 text-[#D4AF37]" />
                {isSpeaking && (
                  <span className="absolute -bottom-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#D4AF37] opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-[#D4AF37]"></span>
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm sm:text-base leading-tight tracking-tight text-slate-100">
                    Secretária Infolegis
                  </h3>
                  {/* Chip Escuro com borda dourada — NADA DE TEAL */}
                  <span className="text-[10px] font-semibold uppercase tracking-wider bg-[#0B0C11] text-[#D4AF37] border border-[#D4AF37]/50 px-2 py-0.5 rounded-full shadow-xs">
                    {isAdmin ? 'ADMIN • VOZ • TEXTO' : 'IA • VOZ • TEXTO'}
                  </span>
                </div>{' '}
                <p className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-pulse" />
                  Conectada ao banco financeiro em tempo real
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {/* Toggle de Leitura em Voz Alta (TTS) */}
              {ttsSupported && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsTtsEnabled(!isTtsEnabled)}
                  title={
                    isTtsEnabled
                      ? 'Desativar leitura de respostas em voz alta'
                      : 'Ativar leitura de respostas em voz alta (pt-BR)'
                  }
                  className={cn(
                    'h-8 w-8 rounded-lg transition-colors',
                    isTtsEnabled
                      ? 'text-[#D4AF37] bg-[#D4AF37]/15 hover:bg-[#D4AF37]/25'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-[#222736]',
                  )}
                  aria-label="Toggle leitura em voz alta"
                >
                  {isTtsEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                </Button>
              )}

              {messages.length > 0 && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleClearChat}
                  title="Limpar conversa"
                  className="h-8 w-8 text-slate-400 hover:text-slate-100 hover:bg-[#222736] rounded-lg"
                  aria-label="Limpar conversa"
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              )}

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsExpanded(!isExpanded)}
                title={isExpanded ? 'Reduzir janela' : 'Maximizar'}
                className="hidden sm:inline-flex h-8 w-8 text-slate-400 hover:text-slate-100 hover:bg-[#222736] rounded-lg"
                aria-label={isExpanded ? 'Reduzir janela' : 'Maximizar'}
              >
                {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsOpen(false)}
                title="Fechar chat"
                className="h-8 w-8 text-slate-400 hover:text-slate-100 hover:bg-[#222736] rounded-lg"
                aria-label="Fechar Secretária Infolegis"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* Subheader / Banner de Contexto — Escuro e com escopo completo */}
          <div className="px-4 py-2 bg-[#0B0C11] border-b border-[#222736] text-[11px] text-slate-400 flex items-center justify-between">
            <span
              className="flex items-center gap-1.5 truncate text-slate-300"
              title="Todas as coleções: contas a pagar/receber, clientes, turmas, alunos, devedores, acordos, fornecedores, colaboradores, prestação de contas, saldos PJ/PF, assinaturas..."
            >
              <Database className="h-3.5 w-3.5 text-[#D4AF37] shrink-0" />
              <span className="truncate">
                Todas as coleções: receitas, despesas, turmas, alunos, devedores, acordos, saldos
                PJ/PF
              </span>
            </span>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              {isListening && (
                <span className="text-[10px] text-amber-400 font-semibold flex items-center gap-1 animate-pulse">
                  <span className="h-2 w-2 rounded-full bg-amber-400" />
                  Ouvindo voz...
                </span>
              )}
              {conversationId && (
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Clock className="h-3 w-3 text-slate-500" />
                  Sessão ativa
                </span>
              )}
            </div>
          </div>

          {/* Área de Mensagens (Grafite #0B0C11) */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#0B0C11]">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-center px-4 py-6 max-w-sm mx-auto">
                <div className="h-14 w-14 rounded-2xl bg-[#151821] border border-[#D4AF37]/50 text-[#D4AF37] flex items-center justify-center mb-4 shadow-lg shadow-black/60">
                  <UserCheck className="h-7 w-7 text-[#D4AF37]" />
                </div>
                <h4 className="text-base font-bold text-slate-100 mb-1">
                  Olá! Sou a Secretária Infolegis.
                </h4>
                <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                  Conheço <strong className="text-slate-200">todas as coleções do sistema</strong>{' '}
                  (receitas, despesas, turmas, alunos, devedores, acordos, fornecedores,
                  colaboradores, prestação de contas, saldos PJ/PF e assinaturas) e posso executar
                  tarefas com sua confirmação.
                </p>

                {speechSupported ? (
                  <div className="w-full mb-4 p-2.5 rounded-xl bg-[#151821] border border-[#222736] text-[11px] text-slate-300 flex items-center gap-2 text-left">
                    <Mic className="h-4 w-4 text-[#D4AF37] shrink-0 animate-pulse" />
                    <span>
                      Dica: você pode clicar no <strong>microfone</strong> abaixo e falar seus
                      comandos por voz!
                    </span>
                  </div>
                ) : (
                  <div className="w-full mb-4 p-2.5 rounded-xl bg-[#151821] border border-amber-900/40 text-[11px] text-amber-300 text-left">
                    Comando de voz indisponível neste navegador. Para falar, utilize o Chrome, Edge
                    ou Safari.
                  </div>
                )}

                <div className="w-full space-y-2 text-left">
                  <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider pl-1">
                    Sugestões rápidas:
                  </p>
                  {SUGESTOES_RAPIDAS.map((sugestao, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(sugestao)}
                      className="w-full text-left p-2.5 rounded-xl bg-[#151821] border border-[#222736] hover:border-[#D4AF37]/60 hover:bg-[#1a1e2a] text-slate-300 hover:text-[#D4AF37] text-xs font-medium transition-all shadow-xs flex items-center justify-between group"
                    >
                      <span className="truncate pr-2">{sugestao}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-500 group-hover:text-[#D4AF37] shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message) => {
                const isUser = message.role === 'user'
                const isSpeakingThis = isSpeaking && currentlySpeakingId === message.id

                return (
                  <div
                    key={message.id}
                    className={cn('flex flex-col', isUser ? 'items-end' : 'items-start')}
                  >
                    <div className="flex items-end gap-2 max-w-[92%] sm:max-w-[88%]">
                      {!isUser && (
                        <div className="h-7 w-7 rounded-lg bg-[#151821] border border-[#D4AF37]/40 text-[#D4AF37] flex items-center justify-center shrink-0 mb-1 shadow-xs">
                          <UserCheck className="h-4 w-4 text-[#D4AF37]" />
                        </div>
                      )}

                      <div
                        className={cn(
                          'p-3.5 rounded-2xl shadow-sm transition-all relative group',
                          isUser
                            ? 'bg-[#151821] border border-[#D4AF37]/40 text-slate-100 rounded-br-xs font-normal'
                            : 'bg-[#151821] text-slate-200 border border-[#222736] rounded-bl-xs',
                        )}
                      >
                        {isUser ? (
                          <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed text-slate-100">
                            {message.content}
                          </p>
                        ) : (
                          <>
                            {message.content ? (
                              <FormattedMessage content={message.content} />
                            ) : (
                              <div className="flex items-center gap-2 py-1 text-xs text-slate-400">
                                <span className="inline-block h-2 w-2 rounded-full bg-[#D4AF37] animate-ping" />
                                <span>Secretária consultando o banco de dados...</span>
                              </div>
                            )}

                            {/* CARD DE PROPOSTA DE AÇÃO COM CONFIRMAÇÃO OBRIGATÓRIA */}
                            {message.proposedAction && (
                              <div className="mt-3 p-3 rounded-xl bg-[#0B0C11] border border-[#D4AF37]/40 shadow-inner">
                                <div className="flex items-start gap-2 mb-2">
                                  <ShieldAlert className="h-4 w-4 text-[#D4AF37] shrink-0 mt-0.5" />
                                  <div className="flex-1">
                                    <h5 className="font-bold text-xs text-[#D4AF37] uppercase tracking-wide">
                                      {message.proposedAction.title ||
                                        'Ação Proposta — Confirmação Necessária'}
                                    </h5>
                                    <p className="text-[11px] text-slate-300 mt-0.5">
                                      {message.proposedAction.summary}
                                    </p>
                                  </div>
                                </div>

                                {/* Dados da Ação */}
                                {message.proposedAction.data &&
                                  Object.keys(message.proposedAction.data).length > 0 && (
                                    <div className="bg-[#151821] rounded-lg p-2.5 text-[11px] space-y-1.5 mb-3 border border-[#222736]">
                                      {message.proposedAction.action === 'emitir_recibo' && (
                                        <div className="mb-2 pb-1.5 border-b border-[#222736] flex items-center justify-between text-xs">
                                          <span className="text-slate-400">Layout do recibo:</span>
                                          <div className="flex gap-1.5">
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const pa = message.proposedAction
                                                if (pa) {
                                                  setMessages((prev) =>
                                                    prev.map((m) =>
                                                      m.id === message.id
                                                        ? {
                                                            ...m,
                                                            proposedAction: {
                                                              ...pa,
                                                              data: { ...pa.data, layout: 'a4' },
                                                            },
                                                          }
                                                        : m,
                                                    ),
                                                  )
                                                }
                                              }}
                                              className={cn(
                                                'px-2 py-0.5 rounded text-[10px] font-semibold transition-colors',
                                                (message.proposedAction.data.layout || 'a4') ===
                                                  'a4'
                                                  ? 'bg-[#D4AF37] text-slate-950'
                                                  : 'bg-[#0B0C11] text-slate-400 hover:text-slate-200 border border-[#222736]',
                                              )}
                                            >
                                              A4
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const pa = message.proposedAction
                                                if (pa) {
                                                  setMessages((prev) =>
                                                    prev.map((m) =>
                                                      m.id === message.id
                                                        ? {
                                                            ...m,
                                                            proposedAction: {
                                                              ...pa,
                                                              data: { ...pa.data, layout: 'carne' },
                                                            },
                                                          }
                                                        : m,
                                                    ),
                                                  )
                                                }
                                              }}
                                              className={cn(
                                                'px-2 py-0.5 rounded text-[10px] font-semibold transition-colors',
                                                message.proposedAction.data.layout === 'carne'
                                                  ? 'bg-[#D4AF37] text-slate-950'
                                                  : 'bg-[#0B0C11] text-slate-400 hover:text-slate-200 border border-[#222736]',
                                              )}
                                            >
                                              Carnê (9×20cm - 3 vias)
                                            </button>
                                          </div>
                                        </div>
                                      )}

                                      {Object.entries(message.proposedAction.data).map(([k, v]) => (
                                        <div
                                          key={k}
                                          className="flex justify-between items-center text-slate-400"
                                        >
                                          <span className="font-mono text-[10px] text-slate-400 uppercase">
                                            {k}:
                                          </span>
                                          <span className="font-semibold text-slate-200 truncate ml-2">
                                            {typeof v === 'number'
                                              ? `R$ ${v.toFixed(2).replace('.', ',')}`
                                              : Array.isArray(v)
                                                ? v.join(', ')
                                                : String(v)}
                                          </span>
                                        </div>
                                      ))}
                                    </div>
                                  )}

                                {/* Estado da Ação */}
                                {message.actionStatus === 'confirmed' ? (
                                  <div className="space-y-2">
                                    <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-950/40 border border-emerald-800/40 p-2 rounded-lg">
                                      <Check className="h-3.5 w-3.5 shrink-0" />
                                      <span className="flex-1">
                                        {message.actionResult ||
                                          'Ação confirmada e executada com sucesso!'}
                                      </span>
                                    </div>
                                    {message.proposedAction.action === 'disparar_cobranca' && (
                                      <div className="flex items-center gap-2 pt-1">
                                        <Button
                                          size="sm"
                                          variant="outline"
                                          onClick={() => {
                                            const tel = String(
                                              message.proposedAction?.data?.telefone ||
                                                message.proposedAction?.data?.whatsapp ||
                                                '',
                                            ).replace(/\D/g, '')
                                            const textoMsg = encodeURIComponent(
                                              String(
                                                message.proposedAction?.data?.teor_mensagem ||
                                                  message.proposedAction?.data?.mensagem ||
                                                  '',
                                              ),
                                            )
                                            const url = tel
                                              ? `https://wa.me/55${tel}?text=${textoMsg}`
                                              : `https://wa.me/?text=${textoMsg}`
                                            window.open(url, '_blank')
                                          }}
                                          className="h-7 text-[11px] border-[#222736] bg-[#151821] hover:bg-[#1f2533] text-slate-300 gap-1.5"
                                        >
                                          <ExternalLink className="h-3 w-3 text-emerald-400" />
                                          Abrir WhatsApp Web (Opção Manual)
                                        </Button>
                                      </div>
                                    )}
                                  </div>
                                ) : message.actionStatus === 'rejected' ? (
                                  <div className="flex items-center gap-1.5 text-xs text-rose-400 bg-rose-950/40 border border-rose-800/40 p-2 rounded-lg">
                                    <Ban className="h-3.5 w-3.5" />
                                    <span>
                                      {message.actionResult || 'Ação cancelada pelo usuário.'}
                                    </span>
                                  </div>
                                ) : message.actionStatus === 'executing' ? (
                                  <div className="flex items-center justify-center gap-2 text-xs text-[#D4AF37] p-2 bg-[#151821] rounded-lg">
                                    <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#D4AF37]" />
                                    <span>Executando e gravando no sistema...</span>
                                  </div>
                                ) : (
                                  <div className="flex items-center justify-end gap-2 pt-1">
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      onClick={() => handleRejectAction(message.id)}
                                      className="h-7 text-xs text-slate-400 hover:text-slate-100 hover:bg-[#222736]"
                                    >
                                      Cancelar
                                    </Button>
                                    <Button
                                      size="sm"
                                      onClick={() => {
                                        // Regra de Permissão no front: Se for ação exclusiva de admin e o usuário não for admin, recusa
                                        const ACOES_EXCLUSIVAS_ADMIN = [
                                          'gerenciar_usuarios',
                                          'criar_usuario',
                                          'excluir_usuario',
                                          'alterar_permissao',
                                          'editar_usuario',
                                        ]
                                        if (
                                          !isAdmin &&
                                          ACOES_EXCLUSIVAS_ADMIN.includes(
                                            message.proposedAction?.action || '',
                                          )
                                        ) {
                                          setErrorMessage(
                                            'Esta ação é restrita a administradores do sistema e não pode ser executada pelo seu perfil atual.',
                                          )
                                          return
                                        }

                                        if (message.proposedAction) {
                                          handleConfirmAction(message.id, message.proposedAction)
                                        }
                                      }}
                                      className="h-7 text-xs bg-[#D4AF37] hover:bg-[#c29d2b] text-[#0B0C11] font-bold shadow-xs gap-1"
                                    >
                                      <Check className="h-3.5 w-3.5" />
                                      Confirmar e Gravar
                                    </Button>
                                  </div>
                                )}
                              </div>
                            )}

                            {/* Citações / Fontes */}
                            {message.citations && message.citations.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-[#222736] flex flex-wrap gap-1.5">
                                {message.citations.map((c, cIdx) => (
                                  <span
                                    key={cIdx}
                                    title={c.excerpt}
                                    className="text-[10px] bg-[#0B0C11] text-slate-400 px-2 py-0.5 rounded-md border border-[#222736] cursor-default"
                                  >
                                    Fonte [{c.n}]
                                  </span>
                                ))}
                              </div>
                            )}

                            {/* Atalho inteligente caso mencione matrícula ou documentos de alunos */}
                            {!isUser &&
                              message.content &&
                              (message.content
                                .toLowerCase()
                                .includes('documentos estão disponíveis') ||
                                message.content
                                  .toLowerCase()
                                  .includes('tela alunos & matrículas') ||
                                message.content.toLowerCase().includes('ficha cadastral') ||
                                message.content.toLowerCase().includes('matrícula')) && (
                                <div className="mt-3 pt-2.5 border-t border-[#222736] flex flex-wrap items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      navigate('/alunos')
                                      setIsOpen(false)
                                    }}
                                    className="h-7 text-[11px] font-semibold text-[#D4AF37] border-[#D4AF37]/40 bg-[#0B0C11] hover:bg-[#151821] shadow-2xs gap-1.5"
                                  >
                                    <FileText className="h-3.5 w-3.5 text-[#D4AF37]" />
                                    Ver Documentos na Tela Alunos
                                    <ExternalLink className="h-3 w-3 opacity-60" />
                                  </Button>
                                </div>
                              )}

                            {/* Botão Ouvir (TTS) por mensagem */}
                            {ttsSupported && message.content && !message.isStreaming && (
                              <div className="mt-2 pt-1 flex items-center justify-end">
                                <button
                                  type="button"
                                  onClick={() => handleToggleSpeak(message.id, message.content)}
                                  title={
                                    isSpeakingThis ? 'Parar leitura' : 'Ouvir resposta em voz alta'
                                  }
                                  className={cn(
                                    'text-[10px] flex items-center gap-1 px-2 py-0.5 rounded-md transition-all',
                                    isSpeakingThis
                                      ? 'bg-[#D4AF37]/20 text-[#D4AF37] font-semibold'
                                      : 'text-slate-400 hover:text-[#D4AF37] hover:bg-[#0B0C11]',
                                  )}
                                >
                                  {isSpeakingThis ? (
                                    <>
                                      <Volume2 className="h-3 w-3 animate-pulse text-[#D4AF37]" />
                                      <span>Lendo...</span>
                                    </>
                                  ) : (
                                    <>
                                      <Volume2 className="h-3 w-3" />
                                      <span>Ouvir</span>
                                    </>
                                  )}
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })
            )}

            {/* Indicador de ferramenta em execução ou digitação */}
            {isLoading && (
              <div className="flex items-center gap-2 text-xs text-slate-400 pl-9 animate-in fade-in">
                {activeTool ? (
                  <div className="flex items-center gap-1.5 bg-[#151821] border border-[#D4AF37]/40 text-[#D4AF37] px-2.5 py-1 rounded-full">
                    <RefreshCw className="h-3 w-3 animate-spin text-[#D4AF37]" />
                    <span>
                      Secretária consultando coleção: <strong>{activeTool}</strong>...
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-[#151821] border border-[#222736] px-3 py-1.5 rounded-full shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce" />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce"
                      style={{ animationDelay: '0.2s' }}
                    />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#D4AF37] animate-bounce"
                      style={{ animationDelay: '0.4s' }}
                    />
                    <span className="text-[11px] text-slate-400 ml-1">Secretária digitando...</span>
                  </div>
                )}
              </div>
            )}

            {/* Banner de escuta ativa de voz */}
            {isListening && (
              <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300 text-xs flex items-center justify-between shadow-xs animate-in fade-in">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
                  </span>
                  <div>
                    <p className="font-semibold text-amber-200">
                      Ouvindo sua fala em tempo real...
                    </p>
                    <p className="text-[11px] text-amber-300">
                      {speechInterimText
                        ? `"${speechInterimText}"`
                        : 'Fale sua pergunta ou solicitação agora'}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleToggleVoiceRecognition}
                  className="h-7 text-[11px] border-amber-500/30 text-amber-300 hover:bg-amber-500/20 bg-transparent"
                >
                  Concluir
                </Button>
              </div>
            )}

            {/* Mensagem de Erro */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/40 text-rose-300 text-xs flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1">
                  <p className="font-semibold">Aviso da Secretária</p>
                  <p className="text-[11px] text-rose-300 mt-0.5">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-rose-400 hover:text-rose-200 p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Rodapé com Campo de Entrada e Controles (Grafite + Dourado) */}
          <div className="p-3 border-t border-[#222736] bg-[#151821] sm:rounded-b-2xl">
            <div
              className={cn(
                'relative flex items-end gap-2 bg-[#0B0C11] border rounded-xl p-2 transition-all',
                isListening
                  ? 'border-amber-400 ring-1 ring-amber-400 bg-amber-950/20'
                  : 'border-[#222736] focus-within:border-[#D4AF37] focus-within:ring-1 focus-within:ring-[#D4AF37]',
              )}
            >
              <Textarea
                ref={textareaRef}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? 'Ouvindo... fale seu comando ou pergunta'
                    : 'Digite ou fale com a Secretária (receitas, despesas, turmas, acordos)...'
                }
                rows={1}
                disabled={isLoading}
                className="resize-none min-h-[38px] max-h-32 border-0 bg-transparent focus-visible:ring-0 p-1 text-xs sm:text-sm text-slate-100 placeholder:text-slate-500 shadow-none"
              />

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Botão de Microfone */}
                {speechSupported ? (
                  <Button
                    type="button"
                    size="icon"
                    onClick={handleToggleVoiceRecognition}
                    disabled={isLoading}
                    title={
                      isListening
                        ? 'Parar gravação e enviar comando de voz'
                        : 'Falar comando de voz (pt-BR)'
                    }
                    className={cn(
                      'h-8 w-8 rounded-lg shrink-0 shadow-xs transition-all',
                      isListening
                        ? 'bg-amber-600 hover:bg-amber-700 text-white animate-pulse ring-2 ring-amber-400'
                        : 'bg-[#151821] hover:bg-[#222736] text-[#D4AF37] border border-[#222736]',
                    )}
                    aria-label={
                      isListening ? 'Parar comando de voz' : 'Iniciar comando de voz pt-BR'
                    }
                  >
                    {isListening ? (
                      <MicOff className="h-4 w-4 text-white" />
                    ) : (
                      <Mic className="h-4 w-4" />
                    )}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="icon"
                    disabled
                    title="Seu navegador não suporta comando de voz nativo (Web Speech API). Utilize o Google Chrome ou Edge."
                    className="h-8 w-8 rounded-lg shrink-0 opacity-40 bg-[#151821] text-slate-500 cursor-not-allowed border border-[#222736]"
                    aria-label="Comando de voz indisponível neste navegador"
                  >
                    <MicOff className="h-4 w-4" />
                  </Button>
                )}

                {/* Botão de Enviar — Dourado #D4AF37 */}
                <Button
                  size="icon"
                  onClick={() => handleSendMessage()}
                  disabled={!inputMessage.trim() || isLoading}
                  className="h-8 w-8 rounded-lg bg-[#D4AF37] hover:bg-[#c29d2b] text-[#0B0C11] font-bold shrink-0 shadow-xs transition-all disabled:opacity-40"
                  aria-label="Enviar mensagem"
                >
                  <Send className="h-4 w-4 text-[#0B0C11]" />
                </Button>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-500 px-1">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-[#D4AF37]" />
                Enter para enviar • Microfone para comando de voz
              </span>
              <span className="flex items-center gap-1">
                <Layers className="h-3 w-3 text-slate-500" />
                Todas as coleções
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Pré-visualização e Impressão de Recibo Oficial */}
      {reciboVisualizacao && (
        <ReciboModal
          recibo={reciboVisualizacao}
          open={modalReciboAberto}
          onOpenChange={(aberto) => {
            setModalReciboAberto(aberto)
            if (!aberto) {
              setReciboVisualizacao(null)
            }
          }}
        />
      )}
    </>
  )
}
