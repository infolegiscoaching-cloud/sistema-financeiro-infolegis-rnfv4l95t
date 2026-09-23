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
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNavigate } from 'react-router-dom'
import { Textarea } from '@/components/ui/textarea'
import { agentChatService } from '@/services/agentChat'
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
}

const STORAGE_CONV_KEY = 'infolegis_agent_conv_id'
const STORAGE_TTS_ENABLED_KEY = 'infolegis_agent_tts_enabled'

const SUGESTOES_RAPIDAS = [
  'Matricular aluno com fluxo completo e documentos',
  'Quanto recebi de Cursos e Treinamentos neste mês?',
  'Quais clientes estão em atraso há mais de 15 dias?',
  'Qual o total de comissões pendentes do time?',
  'Cadastre uma conta a pagar de R$ 350 para o contador, vence dia 10',
]

/**
 * Formata texto com Markdown simples (negrito, listas, títulos e quebras de linha)
 */
function FormattedMessage({ content }: { content: string }) {
  const lines = content.split('\n')

  return (
    <div className="space-y-1.5 text-xs sm:text-sm leading-relaxed break-words">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />
        }

        // Títulos Markdown (#, ##, ###)
        if (trimmed.startsWith('### ')) {
          return (
            <h4 key={idx} className="font-bold text-[#1E3A8A] text-xs sm:text-sm mt-2 mb-1">
              {trimmed.replace(/^###\s+/, '')}
            </h4>
          )
        }
        if (trimmed.startsWith('## ')) {
          return (
            <h3 key={idx} className="font-bold text-[#1E3A8A] text-sm sm:text-base mt-2 mb-1">
              {trimmed.replace(/^##\s+/, '')}
            </h3>
          )
        }
        if (trimmed.startsWith('# ')) {
          return (
            <h2 key={idx} className="font-bold text-[#1E3A8A] text-base sm:text-lg mt-3 mb-1">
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
                  <strong key={pIdx} className="font-semibold text-slate-900">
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
              <span className="text-[#0F4C81] font-bold text-xs mt-0.5">•</span>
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
  const { user } = useAuth()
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
      // Para voz ao fechar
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
        // Se a conversa antiga não for encontrada ou expirou, reseta o id
        if (isMounted) {
          setConversationId(null)
          localStorage.removeItem(STORAGE_CONV_KEY)
        }
      })

    return () => {
      isMounted = false
    }
  }, [conversationId, user])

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
      setIsOpen(true)
    }
    window.addEventListener('abrir-secretaria-infolegis', handleAbrirSecretaria)
    return () => {
      window.removeEventListener('abrir-secretaria-infolegis', handleAbrirSecretaria)
    }
  }, [])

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
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId ? { ...msg, content: full, isStreaming: true } : msg,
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

      // Se a opção de leitura automática de voz estiver ligada, lê a resposta
      if (isTtsEnabled && result.content) {
        handleToggleSpeak(assistantMsgId, result.content)
      }

      // Se o painel estiver minimizado/fechado enquanto finalizou, dispara toast WhatsApp
      if (!isOpen && result.content) {
        window.dispatchEvent(
          new CustomEvent('notificacao-secretaria-infolegis', {
            detail: {
              titulo: 'Secretária Infolegis',
              previa: result.content.slice(0, 140),
              conversaId: result.conversation_id || conversationId || undefined,
            },
          }),
        )
      }
    } catch (err: unknown) {
      const errorStr = err instanceof Error ? err.message : String(err)
      // Se não foi cancelamento manual
      if (!errorStr.includes('abort') && !errorStr.includes('AbortError')) {
        // Tenta fallback síncrono caso o SSE tenha falhado antes do início
        try {
          const syncRes = await agentChatService.sendMessageSync(text, conversationId)
          if (syncRes.conversation_id && syncRes.conversation_id !== conversationId) {
            setConversationId(syncRes.conversation_id)
          }
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === assistantMsgId
                ? {
                    ...msg,
                    content: syncRes.content,
                    isStreaming: false,
                    citations: syncRes.citations,
                  }
                : msg,
            ),
          )

          if (isTtsEnabled && syncRes.content) {
            handleToggleSpeak(assistantMsgId, syncRes.content)
          }

          if (!isOpen && syncRes.content) {
            window.dispatchEvent(
              new CustomEvent('notificacao-secretaria-infolegis', {
                detail: {
                  titulo: 'Secretária Infolegis',
                  previa: syncRes.content.slice(0, 140),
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

  // Controle de gravação / reconhecimento de voz
  const handleToggleVoiceRecognition = () => {
    if (!speechSupported) {
      setErrorMessage(
        'Seu navegador não suporta reconhecimento de voz nativo (Web Speech API). Recomendamos o Google Chrome, Edge ou Safari.',
      )
      return
    }

    // Se já estiver ouvindo, encerra a escuta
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
      // Para qualquer áudio que a secretária esteja falando
      stopSpeaking()
      setIsSpeaking(false)
      setCurrentlySpeakingId(null)

      const recognition = new SpeechConstructor()
      recognitionRef.current = recognition
      recognition.lang = 'pt-BR'
      recognition.continuous = false // Para após terminar a frase para envio automático natural
      recognition.interimResults = true // Mostra feedback em tempo real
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
        // Ignora erro 'aborted' ou 'no-speech' não intencional
        if (event.error !== 'aborted') {
          const friendly = getSpeechErrorMessage(event.error)
          setErrorMessage(friendly)
        }
      }

      recognition.onend = () => {
        setIsListening(false)
        setSpeechInterimText('')
        // Envio automático natural se houve transcrição capturada
        const textToAutoSend = finalTranscript.trim()
        if (textToAutoSend) {
          handleSendMessage(textToAutoSend)
        }
      }

      recognition.start()
    } catch (err) {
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

  // Não renderizar se usuário não estiver autenticado
  if (!user) return null

  return (
    <>
      {/* Botão Flutuante "Secretária Infolegis" */}
      {!isOpen && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center flex-row-reverse group animate-in fade-in zoom-in-95 duration-200 pointer-events-auto">
          <Button
            onClick={() => setIsOpen(true)}
            className="h-14 w-14 rounded-full bg-gradient-to-tr from-[#0F4C81] via-[#1E3A8A] to-[#00A3A1] text-white shadow-xl shadow-[#0F4C81]/30 hover:scale-105 hover:shadow-2xl hover:shadow-[#00A3A1]/40 transition-all duration-300 p-0 flex items-center justify-center border-2 border-white/30 relative shrink-0"
            aria-label="Abrir Secretária Infolegis"
            title="Abrir Secretária Infolegis (Chat e Comando de Voz)"
          >
            <UserCheck className="h-7 w-7 text-white drop-shadow" />
            <span className="absolute -top-1 -right-1 flex h-3.5 w-3.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#00A3A1] opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-[#00A3A1] border-2 border-white"></span>
            </span>
          </Button>

          {/* Rótulo animado à esquerda do botão redondo, visível apenas no hover */}
          <div className="mr-2 pointer-events-none opacity-0 -translate-x-2 max-w-0 overflow-hidden whitespace-nowrap transition-all duration-300 ease-out group-hover:opacity-100 group-hover:translate-x-0 group-hover:max-w-xs flex items-center gap-1.5 bg-[#0F4C81] text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg shadow-[#0F4C81]/25 border border-white/20">
            <Sparkles className="w-3.5 h-3.5 text-[#00A3A1] animate-pulse shrink-0" />
            <span className="shrink-0">Secretária Infolegis</span>
          </div>
        </div>
      )}

      {/* Painel do Chat (Drawer Lateral ou Modal Expandido) */}
      {isOpen && (
        <div
          className={cn(
            'fixed z-50 bg-white shadow-2xl flex flex-col border border-[#E5E9F0] transition-all duration-300 antialiased',
            isExpanded
              ? 'inset-3 sm:inset-6 md:inset-10 rounded-2xl'
              : 'bottom-0 right-0 w-full sm:bottom-4 sm:right-4 sm:w-[480px] sm:max-w-[calc(100vw-2rem)] h-[96vh] sm:h-[650px] sm:max-h-[88vh] sm:rounded-2xl rounded-t-2xl shadow-slate-900/20',
          )}
        >
          {/* Cabeçalho do Chat */}
          <div className="px-4 py-3 border-b border-[#E5E9F0] bg-gradient-to-r from-[#0F4C81] via-[#1E3A8A] to-[#0F4C81] text-white flex items-center justify-between sm:rounded-t-2xl">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-xl bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center text-white shadow-inner relative">
                <UserCheck className="h-6 w-6 text-[#00A3A1]" />
                {isSpeaking && (
                  <span className="absolute -bottom-1 -right-1 flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
                  </span>
                )}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm sm:text-base leading-tight tracking-tight">
                    Secretária Infolegis
                  </h3>
                  <span className="text-[10px] font-semibold uppercase tracking-wider bg-[#00A3A1]/30 text-teal-200 border border-[#00A3A1]/40 px-1.5 py-0.5 rounded-full">
                    IA &bull; Voz &bull; Texto
                  </span>
                </div>
                <p className="text-[11px] text-slate-200/80 flex items-center gap-1 mt-0.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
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
                      ? 'text-teal-300 bg-white/20 hover:bg-white/30'
                      : 'text-white/70 hover:text-white hover:bg-white/15',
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
                  className="h-8 w-8 text-white/80 hover:text-white hover:bg-white/15 rounded-lg"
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
                className="hidden sm:inline-flex h-8 w-8 text-white/80 hover:text-white hover:bg-white/15 rounded-lg"
                aria-label={isExpanded ? 'Reduzir janela' : 'Maximizar'}
              >
                {isExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>

              <Button
                variant="ghost"
                size="icon"
                onClick={() => setIsOpen(false)}
                title="Fechar chat"
                className="h-8 w-8 text-white/80 hover:text-white hover:bg-white/15 rounded-lg"
                aria-label="Fechar Secretária Infolegis"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          {/* Subheader / Banner de Contexto */}
          <div className="px-4 py-2 bg-slate-50 border-b border-[#E5E9F0] text-[11px] text-slate-600 flex items-center justify-between">
            <span className="flex items-center gap-1.5 truncate">
              <Database className="h-3.5 w-3.5 text-[#0F4C81] shrink-0" />
              Contas a pagar/receber, clientes, comissões, PLR e vales
            </span>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              {isListening && (
                <span className="text-[10px] text-rose-600 font-semibold flex items-center gap-1 animate-pulse">
                  <span className="h-2 w-2 rounded-full bg-rose-600" />
                  Ouvindo voz...
                </span>
              )}
              {conversationId && (
                <span className="text-[10px] text-slate-400 flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  Sessão ativa
                </span>
              )}
            </div>
          </div>

          {/* Área de Mensagens */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-[#F8FAFC]">
            {messages.length === 0 ? (
              <div className="h-full flex flex-col justify-center items-center text-center px-4 py-6 max-w-sm mx-auto">
                <div className="h-14 w-14 rounded-2xl bg-gradient-to-tr from-[#0F4C81] to-[#00A3A1] text-white flex items-center justify-center mb-4 shadow-lg shadow-[#0F4C81]/20">
                  <UserCheck className="h-7 w-7 text-white" />
                </div>
                <h4 className="text-base font-bold text-slate-800 mb-1">
                  Olá! Sou a Secretária Infolegis.
                </h4>
                <p className="text-xs text-slate-500 mb-4 leading-relaxed">
                  Posso responder por <strong>voz ou texto</strong> sobre receitas, despesas,
                  clientes, comissões, PLR, vales ou cadastrar novos lançamentos financeiros para
                  você.
                </p>

                {speechSupported ? (
                  <div className="w-full mb-4 p-2.5 rounded-xl bg-teal-50/70 border border-teal-200/80 text-[11px] text-teal-800 flex items-center gap-2 text-left">
                    <Mic className="h-4 w-4 text-[#00A3A1] shrink-0 animate-pulse" />
                    <span>
                      Dica: você pode clicar no <strong>microfone</strong> abaixo e ditar seus
                      comandos diretamente em português!
                    </span>
                  </div>
                ) : (
                  <div className="w-full mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 text-left">
                    Comando de voz indisponível neste navegador. Para falar, utilize o Google
                    Chrome, Edge ou Safari.
                  </div>
                )}

                <div className="w-full space-y-2 text-left">
                  <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider pl-1">
                    Sugestões para começar:
                  </p>
                  {SUGESTOES_RAPIDAS.map((sugestao, idx) => (
                    <button
                      key={idx}
                      onClick={() => handleSendMessage(sugestao)}
                      className="w-full text-left p-2.5 rounded-xl bg-white border border-[#E5E9F0] hover:border-[#00A3A1] hover:bg-teal-50/50 text-slate-700 hover:text-[#0F4C81] text-xs font-medium transition-all shadow-xs flex items-center justify-between group"
                    >
                      <span className="truncate pr-2">{sugestao}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400 group-hover:text-[#00A3A1] shrink-0 transition-transform group-hover:translate-x-0.5" />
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
                    <div className="flex items-end gap-2 max-w-[90%]">
                      {!isUser && (
                        <div className="h-7 w-7 rounded-lg bg-[#0F4C81] text-white flex items-center justify-center shrink-0 mb-1 shadow-xs">
                          <UserCheck className="h-4 w-4 text-[#00A3A1]" />
                        </div>
                      )}

                      <div
                        className={cn(
                          'p-3.5 rounded-2xl shadow-xs transition-all relative group',
                          isUser
                            ? 'bg-[#0F4C81] text-white rounded-br-xs font-normal'
                            : 'bg-white text-slate-800 border border-[#E5E9F0] rounded-bl-xs',
                        )}
                      >
                        {isUser ? (
                          <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
                            {message.content}
                          </p>
                        ) : (
                          <>
                            {message.content ? (
                              <FormattedMessage content={message.content} />
                            ) : (
                              <div className="flex items-center gap-2 py-1 text-xs text-slate-400">
                                <span className="inline-block h-2 w-2 rounded-full bg-[#00A3A1] animate-ping" />
                                <span>Secretária consultando o banco de dados...</span>
                              </div>
                            )}

                            {/* Citações / Fontes se houver */}
                            {message.citations && message.citations.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap gap-1.5">
                                {message.citations.map((c, cIdx) => (
                                  <span
                                    key={cIdx}
                                    title={c.excerpt}
                                    className="text-[10px] bg-slate-100 hover:bg-slate-200 text-slate-600 px-2 py-0.5 rounded-md border border-slate-200 cursor-default"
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
                                <div className="mt-3 pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-2">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                      navigate('/alunos')
                                      setIsOpen(false)
                                    }}
                                    className="h-7 text-[11px] font-semibold text-[#0F4C81] border-[#0F4C81]/30 hover:bg-[#0F4C81]/5 shadow-2xs gap-1.5"
                                  >
                                    <FileText className="h-3.5 w-3.5 text-[#0F4C81]" />
                                    Ver Documentos na Tela Alunos
                                    <ExternalLink className="h-3 w-3 opacity-60" />
                                  </Button>
                                </div>
                              )}

                            {/* Botão de leitura em voz alta por mensagem */}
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
                                      ? 'bg-emerald-100 text-emerald-800 font-semibold'
                                      : 'text-slate-400 hover:text-[#0F4C81] hover:bg-slate-100',
                                  )}
                                >
                                  {isSpeakingThis ? (
                                    <>
                                      <Volume2 className="h-3 w-3 animate-pulse text-emerald-600" />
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
              <div className="flex items-center gap-2 text-xs text-slate-500 pl-9 animate-in fade-in">
                {activeTool ? (
                  <div className="flex items-center gap-1.5 bg-teal-50 border border-teal-200 text-teal-800 px-2.5 py-1 rounded-full">
                    <RefreshCw className="h-3 w-3 animate-spin text-[#00A3A1]" />
                    <span>
                      Secretária consultando coleção: <strong>{activeTool}</strong>...
                    </span>
                  </div>
                ) : (
                  <div className="flex items-center gap-1 bg-white border border-[#E5E9F0] px-3 py-1.5 rounded-full shadow-xs">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#0F4C81] animate-bounce" />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#0F4C81] animate-bounce"
                      style={{ animationDelay: '0.2s' }}
                    />
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-[#0F4C81] animate-bounce"
                      style={{ animationDelay: '0.4s' }}
                    />
                    <span className="text-[11px] text-slate-400 ml-1">Secretária digitando...</span>
                  </div>
                )}
              </div>
            )}

            {/* Banner de escuta ativa de voz */}
            {isListening && (
              <div className="p-3 rounded-xl bg-gradient-to-r from-rose-50 via-red-50 to-amber-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between shadow-xs animate-in fade-in">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex h-3 w-3">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-500 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-3 w-3 bg-rose-600"></span>
                  </span>
                  <div>
                    <p className="font-semibold text-rose-900">Ouvindo sua fala em tempo real...</p>
                    <p className="text-[11px] text-rose-700">
                      {speechInterimText
                        ? `"${speechInterimText}"`
                        : 'Fale sua pergunta ou comando agora'}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleToggleVoiceRecognition}
                  className="h-7 text-[11px] border-rose-300 text-rose-700 hover:bg-rose-100"
                >
                  Concluir
                </Button>
              </div>
            )}

            {/* Mensagem de Erro com opção de tentar novamente */}
            {errorMessage && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2 animate-in fade-in">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-500" />
                <div className="flex-1">
                  <p className="font-semibold">Aviso da Secretária</p>
                  <p className="text-[11px] text-rose-600 mt-0.5">{errorMessage}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-rose-400 hover:text-rose-600 p-0.5"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Rodapé com Campo de Entrada e Controles de Voz */}
          <div className="p-3 border-t border-[#E5E9F0] bg-white sm:rounded-b-2xl">
            <div
              className={cn(
                'relative flex items-end gap-2 bg-slate-50 border rounded-xl p-2 transition-all',
                isListening
                  ? 'border-rose-400 ring-2 ring-rose-200 bg-rose-50/40'
                  : 'border-[#E5E9F0] focus-within:border-[#0F4C81] focus-within:ring-1 focus-within:ring-[#0F4C81]',
              )}
            >
              <Textarea
                ref={textareaRef}
                value={inputMessage}
                onChange={(e) => setInputMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  isListening
                    ? 'Ouvindo... fale agora seu comando ou pergunta'
                    : 'Digite ou fale com a Secretária (receitas, despesas, comissões, cadastros)...'
                }
                rows={1}
                disabled={isLoading}
                className="resize-none min-h-[38px] max-h-32 border-0 bg-transparent focus-visible:ring-0 p-1 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 shadow-none"
              />

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Botão de Microfone (Web Speech API) */}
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
                        ? 'bg-rose-600 hover:bg-rose-700 text-white animate-pulse ring-2 ring-rose-400'
                        : 'bg-teal-50 hover:bg-teal-100 text-[#00A3A1] border border-teal-200',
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
                    className="h-8 w-8 rounded-lg shrink-0 opacity-40 bg-slate-100 text-slate-400 cursor-not-allowed"
                    aria-label="Comando de voz indisponível neste navegador"
                  >
                    <MicOff className="h-4 w-4" />
                  </Button>
                )}

                {/* Botão de Enviar */}
                <Button
                  size="icon"
                  onClick={() => handleSendMessage()}
                  disabled={!inputMessage.trim() || isLoading}
                  className="h-8 w-8 rounded-lg bg-[#0F4C81] hover:bg-[#1E3A8A] text-white shrink-0 shadow-xs transition-all disabled:opacity-40"
                  aria-label="Enviar mensagem"
                >
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </div>

            <div className="mt-2 flex items-center justify-between text-[10px] text-slate-400 px-1">
              <span className="flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                Enter para enviar &bull; Microfone para comando de voz
              </span>
              <span>Secretária Infolegis</span>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
