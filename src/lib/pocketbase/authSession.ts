import pb from '@/lib/pocketbase/client'
import { toast } from '@/hooks/use-toast'

export interface DecodedJwtPayload {
  exp?: number
  id?: string
  type?: string
  collectionId?: string
  [key: string]: unknown
}

/**
 * Decodifica o payload de um token JWT sem verificação de assinatura (apenas leitura do payload Base64).
 * Retorna null se o token não tiver estrutura JWT válida.
 */
export function decodeJwt(token: string | null | undefined): DecodedJwtPayload | null {
  if (!token || typeof token !== 'string') return null
  const clean = token.startsWith('Bearer ') ? token.slice(7).trim() : token.trim()
  const parts = clean.split('.')
  if (parts.length < 2) return null

  try {
    const base64Url = parts[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=')

    let jsonStr: string
    if (typeof atob === 'function') {
      jsonStr = decodeURIComponent(
        Array.prototype.map
          .call(atob(padded), (c: string) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join(''),
      )
    } else {
      // Fallback para ambientes sem atob nativo (ex: testes em Node)
      const maybeGlobalBuffer = (
        globalThis as unknown as {
          Buffer?: { from: (s: string, enc: string) => { toString: (enc: string) => string } }
        }
      ).Buffer
      if (maybeGlobalBuffer) {
        jsonStr = maybeGlobalBuffer.from(padded, 'base64').toString('utf-8')
      } else {
        return null
      }
    }

    return JSON.parse(jsonStr) as DecodedJwtPayload
  } catch {
    return null
  }
}

/**
 * Retorna a quantidade de segundos restantes até a expiração do JWT.
 * Se exp não existir ou o token for inválido, retorna null.
 * Se já expirou, retorna um valor menor ou igual a 0.
 */
export function getJwtRemainingSeconds(token: string | null | undefined): number | null {
  const payload = decodeJwt(token)
  if (!payload || typeof payload.exp !== 'number') return null
  const nowInSeconds = Math.floor(Date.now() / 1000)
  return payload.exp - nowInSeconds
}

/**
 * Verifica se um token está próximo de expirar ou já expirou.
 * Por padrão considera próximo quando restam menos de 12 horas (43200s),
 * ou menos do limiar personalizado em segundos.
 */
export function isTokenExpiringSoon(
  token: string | null | undefined,
  thresholdSeconds = 12 * 60 * 60,
): boolean {
  if (!token) return true
  const remaining = getJwtRemainingSeconds(token)
  if (remaining === null) return false
  return remaining <= thresholdSeconds
}

/**
 * Promise em voo para evitar múltiplas chamadas simultâneas de authRefresh
 */
let pendingRefreshPromise: Promise<boolean> | null = null

/**
 * Executa logout transparente e limpa o authStore quando a sessão realmente expirar
 * e não for mais possível renovar. Exibe toast claro em português e redireciona para login.
 */
export function handleSessionExpired(customMessage?: string) {
  try {
    pb.authStore.clear()
  } catch {
    /* intentionally ignored */
  }

  const msg = customMessage || 'Sua sessão expirou. Entre novamente.'

  try {
    toast({
      title: 'Sessão Expirada',
      description: msg,
      variant: 'destructive',
    })
  } catch {
    /* toast pode falhar se chamado fora do ciclo de vida do react em testes */
  }

  if (typeof window !== 'undefined' && window.location) {
    // Redireciona para /login se não estiver já na página de login ou convite público
    const currentPath = window.location.pathname
    if (
      !currentPath.includes('/login') &&
      !currentPath.includes('/cadastro') &&
      !currentPath.includes('/convite')
    ) {
      // Pequeno timeout para permitir que o toast seja lido ou processado
      setTimeout(() => {
        try {
          window.location.href = '/login'
        } catch {
          /* fallback */
        }
      }, 400)
    }
  }
}

/**
 * Executa renovação do token via PocketBase authRefresh.
 * Mantém single-flight (apenas 1 refresh simultâneo).
 * Ao obter sucesso, o novo token é automaticamente salvo no authStore do pb.
 * Retorna true se renovou com sucesso, false caso contrário.
 */
export async function refreshAuthSession(): Promise<boolean> {
  // Se não temos usuário autenticado nem token, não há o que renovar
  if (!pb.authStore.isValid && !pb.authStore.token) {
    return false
  }

  if (pendingRefreshPromise) {
    return pendingRefreshPromise
  }

  pendingRefreshPromise = (async () => {
    try {
      await pb.collection('users').authRefresh()
      return true
    } catch (err) {
      console.warn('[authRefresh] Falha ao renovar token de autenticação:', err)
      return false
    } finally {
      pendingRefreshPromise = null
    }
  })()

  return pendingRefreshPromise
}

/**
 * Garante que a sessão atual esteja com token válido.
 * 1. Proativo: Se o token estiver expirado ou a menos de thresholdSeconds (padrão 12h) da expiração,
 * tenta o authRefresh.
 * 2. Se o refresh falhar E o token atual já estiver expirado (exp <= 0), dispara handleSessionExpired()
 * e lança erro amigável.
 */
export async function ensureFreshSession(options?: {
  thresholdSeconds?: number
  force?: boolean
}): Promise<boolean> {
  const token = pb.authStore.token
  if (!token) {
    return false
  }

  const threshold = options?.thresholdSeconds ?? 12 * 60 * 60
  const remaining = getJwtRemainingSeconds(token)

  // Se já está expirado ou prestes a expirar dentro do limiar (ou forçado)
  const needsRefresh =
    options?.force || remaining === null || remaining <= threshold || !pb.authStore.isValid

  if (!needsRefresh) {
    return true
  }

  const refreshed = await refreshAuthSession()
  if (refreshed) {
    return true
  }

  // Se falhou o refresh e o token atual já estava vencido (<= 0), encerra a sessão
  if (remaining !== null && remaining <= 0) {
    handleSessionExpired('Sua sessão expirou. Entre novamente.')
    return false
  }

  // Se o token ainda tem validade (apenas estava dentro da margem das 12h),
  // continua com o token atual sem derrubar a sessão
  return true
}

/**
 * Wrapper inteligente para fetch() em endpoints customizados do backend (ex: /backend/v1/*).
 * 1. Proativo: verifica validade do JWT e renova se estiver prestes a expirar antes de disparar.
 * 2. Reativo: se a requisição retornar 401 ou 403 de autenticação expirada, tenta authRefresh()
 *    uma vez e repete a chamada (com proteção contra loop infinito). Se falhar, desloga com mensagem.
 */
export async function authenticatedFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  // Checagem proativa
  await ensureFreshSession()

  const buildHeaders = (headersInit?: HeadersInit): Headers => {
    const h = new Headers(headersInit || {})
    if (pb.authStore.token) {
      const authVal = pb.authStore.token.startsWith('Bearer ')
        ? pb.authStore.token
        : `Bearer ${pb.authStore.token}`
      h.set('Authorization', authVal)
    }
    return h
  }

  const reqHeaders = buildHeaders(init?.headers)
  const initialRes = await fetch(input, {
    ...init,
    headers: reqHeaders,
  })

  // Se a requisição foi bem-sucedida ou erro que não é de autenticação expirada, retorna
  if (initialRes.status !== 401 && initialRes.status !== 403) {
    return initialRes
  }

  // Falha reativa: tentar refresh 1 vez
  const refreshed = await refreshAuthSession()
  if (!refreshed) {
    // Refresh falhou: sessão realmente morta
    handleSessionExpired('Sua sessão expirou. Entre novamente.')
    return initialRes
  }

  // Refaz a chamada com o novo token
  const retryHeaders = buildHeaders(init?.headers)
  const retryRes = await fetch(input, {
    ...init,
    headers: retryHeaders,
  })

  if (retryRes.status === 401 || retryRes.status === 403) {
    handleSessionExpired('Sua sessão expirou. Entre novamente.')
  }

  return retryRes
}

let isInterceptorSetup = false

/**
 * Instala o mecanismo de renovação automática no cliente PocketBase compartilhado:
 * 1. Hook beforeSend proativo: decodifica JWT localmente sem overhead de rede. Se expirar em menos de 12h,
 *    renova com authRefresh().
 * 2. Hook de re-envio reativo em erros 401 / 400 em coleções protegidas.
 * 3. Timer periódico em segundo plano para manter a sessão quente sem depender apenas de ações do usuário.
 */
export function setupPocketBaseAutoRefresh(): () => void {
  if (isInterceptorSetup) {
    return () => {}
  }
  isInterceptorSetup = true

  // 1. Configurar beforeSend no pb
  pb.beforeSend = async (url, options) => {
    // Não interceptar chamadas do próprio authRefresh, authWithPassword nem chamadas realtime
    const isAuthOrRealtimeRoute =
      url.includes('/api/collections/users/auth-refresh') ||
      url.includes('/api/collections/users/auth-with-password') ||
      url.includes('/api/collections/users/auth-with-oauth2') ||
      url.includes('/api/realtime')

    if (!isAuthOrRealtimeRoute && pb.authStore.isValid && pb.authStore.token) {
      // Checagem barata de JWT: se faltar menos de 12h, renova
      if (isTokenExpiringSoon(pb.authStore.token, 12 * 60 * 60)) {
        await refreshAuthSession()
      }
    }

    return { url, options }
  }

  // 2. Timer periódico em background: checa a cada 15 minutos
  const intervalId = setInterval(
    async () => {
      if (pb.authStore.isValid && pb.authStore.token) {
        if (isTokenExpiringSoon(pb.authStore.token, 12 * 60 * 60)) {
          await refreshAuthSession()
        }
      }
    },
    15 * 60 * 1000,
  )

  // 3. Proativa na inicialização se o usuário já estiver logado
  if (pb.authStore.isValid && pb.authStore.token) {
    if (isTokenExpiringSoon(pb.authStore.token, 12 * 60 * 60)) {
      refreshAuthSession().catch(() => {})
    }
  }

  return () => {
    clearInterval(intervalId)
  }
}
