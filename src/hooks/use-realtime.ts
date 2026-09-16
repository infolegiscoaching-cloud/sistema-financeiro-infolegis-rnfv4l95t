import { useEffect, useRef } from 'react'
import type { RecordModel, RecordSubscription } from 'pocketbase'

import pb from '@/lib/pocketbase/client'

/**
 * Hook for real-time subscriptions to a PocketBase collection.
 * ALWAYS use this hook instead of subscribing inline.
 * Uses the per-listener UnsubscribeFunc so multiple components
 * can safely subscribe to the same collection without conflicts.
 *
 * Generic over the record type: pass your collection's interface as
 * `useRealtime<MyRecord>(...)` to get a typed subscription payload
 * instead of `unknown`.
 */
// Registro global de inscrições ativas para que a renovação de credenciais do authStore
// possa re-sincronizar todas as conexões realtime sem duplicar tópicos nem criar loops.
interface ActiveRealtimeSubscription {
  collection: string
  topic: string
  callback: (data: RecordSubscription<RecordModel>) => void
  unsubscribeFn?: () => Promise<void>
}

const activeSubscriptionsRegistry = new Set<ActiveRealtimeSubscription>()
let isAuthSyncListenerRegistered = false
let isReauthenticatingRealtime = false

/**
 * Garante que mudanças no pb.authStore (como login, logout ou authRefresh periódico)
 * sincronizem a conexão realtime SSE de forma limpa.
 *
 * Como o PocketBase SSE valida as credenciais na chamada POST /api/realtime
 * e rejeita com 403 ("The current and the previous request authorization don't match")
 * se um clientId existente tentar submeter um novo token de autorização, fechamos
 * o SSE antigo com pb.realtime.unsubscribe() e restabelecemos as inscrições ativas
 * exatamente uma vez por alteração de token (sem loops).
 */
export function setupRealtimeAuthSync(): () => void {
  if (isAuthSyncListenerRegistered) {
    return () => {}
  }
  isAuthSyncListenerRegistered = true

  let lastKnownToken: string | null = pb.authStore.token || null

  const unsubscribeAuth = pb.authStore.onChange(async (newToken) => {
    const cleanNewToken = newToken || null
    if (cleanNewToken === lastKnownToken) {
      return
    }
    lastKnownToken = cleanNewToken

    // Se não há conexão ativa nem inscrições registradas, nada a fazer
    if (activeSubscriptionsRegistry.size === 0 && !pb.realtime.clientId) {
      return
    }

    if (isReauthenticatingRealtime) return
    isReauthenticatingRealtime = true

    try {
      // 1. Desconecta o SSE antigo no servidor e cliente
      await pb.realtime.unsubscribe().catch(() => {})

      // 2. Se não temos mais inscrições ou o usuário deslogou completamente sem token
      if (activeSubscriptionsRegistry.size === 0) {
        return
      }

      // 3. Reabre as inscrições com a nova credencial do authStore
      const currentSubscriptions = Array.from(activeSubscriptionsRegistry)
      for (const item of currentSubscriptions) {
        try {
          const fn = await pb.collection(item.collection).subscribe(item.topic, item.callback)
          item.unsubscribeFn = fn
        } catch (subErr) {
          console.warn(`[useRealtime] Erro ao re-inscrever em "${item.collection}":`, subErr)
        }
      }
    } finally {
      isReauthenticatingRealtime = false
    }
  })

  return () => {
    unsubscribeAuth()
    isAuthSyncListenerRegistered = false
  }
}

// Inicializa a sincronização automática no módulo
if (typeof window !== 'undefined') {
  setupRealtimeAuthSync()
}

export function useRealtime<TRecord extends RecordModel = RecordModel>(
  collectionName: string,
  callback: (data: RecordSubscription<TRecord>) => void,
  enabled: boolean = true,
) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled) return

    let cancelled = false
    const subRecord: ActiveRealtimeSubscription = {
      collection: collectionName,
      topic: '*',
      callback: (data) => {
        if (!cancelled) {
          callbackRef.current(data as RecordSubscription<TRecord>)
        }
      },
    }

    activeSubscriptionsRegistry.add(subRecord)

    pb.collection<TRecord>(collectionName)
      .subscribe('*', (e) => {
        subRecord.callback(e as unknown as RecordSubscription<RecordModel>)
      })
      .then((fn) => {
        if (cancelled) {
          fn().catch(() => {})
        } else {
          subRecord.unsubscribeFn = fn
        }
      })
      .catch((err) => {
        console.warn(`[useRealtime] Falha ao inscrever em "${collectionName}":`, err)
      })

    return () => {
      cancelled = true
      activeSubscriptionsRegistry.delete(subRecord)
      if (subRecord.unsubscribeFn) {
        subRecord.unsubscribeFn().catch(() => {})
      }
    }
  }, [collectionName, enabled])
}

export default useRealtime
