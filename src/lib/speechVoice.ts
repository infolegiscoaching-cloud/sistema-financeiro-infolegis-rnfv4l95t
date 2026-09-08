/**
 * Utilitários para suporte à voz no navegador:
 * 1. Web Speech API (SpeechRecognition / webkitSpeechRecognition) para transcrição pt-BR
 * 2. SpeechSynthesis API para leitura das respostas da Secretária Infolegis em voz alta
 */

// Declaração de tipagem para Web Speech Recognition
export interface SpeechRecognitionEvent extends Event {
  resultIndex: number
  results: SpeechRecognitionResultList
}

export interface SpeechRecognitionResultList {
  length: number
  item(index: number): SpeechRecognitionResult
  [index: number]: SpeechRecognitionResult
}

export interface SpeechRecognitionResult {
  isFinal: boolean
  length: number
  item(index: number): SpeechRecognitionAlternative
  [index: number]: SpeechRecognitionAlternative
}

export interface SpeechRecognitionAlternative {
  transcript: string
  confidence: number
}

export interface SpeechRecognitionErrorEvent extends Event {
  error: string
  message?: string
}

export interface ISpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  maxAlternatives: number
  onaudiostart: ((this: ISpeechRecognition, ev: Event) => void) | null
  onaudioend: ((this: ISpeechRecognition, ev: Event) => void) | null
  onend: ((this: ISpeechRecognition, ev: Event) => void) | null
  onerror: ((this: ISpeechRecognition, ev: SpeechRecognitionErrorEvent) => void) | null
  onnomatch: ((this: ISpeechRecognition, ev: Event) => void) | null
  onresult: ((this: ISpeechRecognition, ev: SpeechRecognitionEvent) => void) | null
  onsoundstart: ((this: ISpeechRecognition, ev: Event) => void) | null
  onsoundend: ((this: ISpeechRecognition, ev: Event) => void) | null
  onspeechstart: ((this: ISpeechRecognition, ev: Event) => void) | null
  onspeechend: ((this: ISpeechRecognition, ev: Event) => void) | null
  onstart: ((this: ISpeechRecognition, ev: Event) => void) | null
  abort(): void
  start(): void
  stop(): void
}

interface SpeechRecognitionConstructor {
  new (): ISpeechRecognition
}

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
}

/**
 * Retorna o construtor do SpeechRecognition nativo, se houver suporte.
 */
export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

/**
 * Verifica se o navegador atual suporta reconhecimento de fala nativo.
 */
export function isSpeechRecognitionSupported(): boolean {
  return !!getSpeechRecognitionConstructor()
}

/**
 * Verifica se a síntese de voz (leitura em voz alta) é suportada.
 */
export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    'SpeechSynthesisUtterance' in window
  )
}

/**
 * Converte erros da Web Speech API em mensagens amigáveis em português.
 */
export function getSpeechErrorMessage(errorType: string): string {
  switch (errorType) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Permissão de microfone negada. Clique no ícone de cadeado na barra de endereço do navegador para permitir o microfone.'
    case 'no-speech':
      return 'Nenhuma fala foi detectada. Tente falar mais perto do microfone.'
    case 'audio-capture':
      return 'Nenhum microfone foi encontrado ou o dispositivo de áudio está indisponível.'
    case 'network':
      return 'Erro de rede no serviço de reconhecimento de voz. Verifique sua conexão à internet.'
    case 'aborted':
      return 'Comando de voz cancelado.'
    default:
      return 'Não foi possível reconhecer o comando de voz. Tente novamente ou digite sua mensagem.'
  }
}

/**
 * Limpa marcações markdown e formatações para que o leitor de voz leia naturalmente
 */
export function sanitizeTextForSpeech(text: string): string {
  if (!text) return ''
  return (
    text
      // Remove cabeçalhos markdown (#, ##, ###)
      .replace(/^#{1,6}\s+/gm, '')
      // Remove negrito e itálico (**texto**, *texto*)
      .replace(/\*\*(.*?)\*\*/g, '$1')
      .replace(/\*(.*?)\*/g, '$1')
      // Remove marcadores de lista (* ou -)
      .replace(/^[*-]\s+/gm, '')
      // Substitui links [texto](url) por texto
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      // Remove códigos inline `codigo`
      .replace(/`([^`]+)`/g, '$1')
      // Remove blocos de código
      .replace(/```[\s\S]*?```/g, '')
      // Substitui quebras múltiplas de linha por vírgula ou ponto para pausas agradáveis
      .replace(/\n+/g, '. ')
      .trim()
  )
}

/**
 * Lê o texto fornecido em voz alta usando a API SpeechSynthesis (pt-BR)
 */
export function speakText(
  text: string,
  onEnd?: () => void,
  onError?: (err: unknown) => void,
): SpeechSynthesisUtterance | null {
  if (!isSpeechSynthesisSupported()) return null

  try {
    // Interrompe fala anterior
    window.speechSynthesis.cancel()

    const clean = sanitizeTextForSpeech(text)
    if (!clean) {
      if (onEnd) onEnd()
      return null
    }

    const utterance = new SpeechSynthesisUtterance(clean)
    utterance.lang = 'pt-BR'
    utterance.rate = 1.05 // Velocidade um pouco mais dinâmica e natural
    utterance.pitch = 1.0

    // Tenta encontrar uma voz feminina ou pt-BR natural
    const voices = window.speechSynthesis.getVoices()
    const ptVoices = voices.filter((v) => v.lang.startsWith('pt'))
    if (ptVoices.length > 0) {
      // Prioriza vozes em pt-BR com nomes naturais (Luciana, Google português, etc.)
      const preferred = ptVoices.find((v) =>
        /luciana|maria|francisca|google português|brazil|brasil/i.test(v.name),
      )
      utterance.voice = preferred || ptVoices[0]
    }

    if (onEnd) {
      utterance.onend = () => onEnd()
    }
    if (onError) {
      utterance.onerror = (e) => {
        // Se foi cancelado manualmente por cancel(), ignorar
        if (e.error !== 'canceled' && e.error !== 'interrupted') {
          onError(e)
        }
      }
    }

    window.speechSynthesis.speak(utterance)
    return utterance
  } catch (err) {
    if (onError) onError(err)
    return null
  }
}

/**
 * Para qualquer fala em andamento no navegador
 */
export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }
}
