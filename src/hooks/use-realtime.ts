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
// Gerenciador centralizado de subscrições SSE para PocketBase.
// Evita subscrições duplicadas por coleção, evita condições de corrida
// durante montagem/desmontagem rápida (ex: React 18 StrictMode),
// gerencia backoff exponencial para falhas de conexão ("Invalid realtime client")
// e desinscreve limpamente do servidor apenas quando nenhum ouvinte ativo restar.

export type RealtimeEvent<TRecord extends RecordModel = RecordModel> = RecordSubscription<TRecord>

type AnyListener = (e: RecordSubscription<any>) => void

interface CollectionHub {
  listeners: Set<AnyListener>
  unsubscribeFn: (() => Promise<void>) | null
  subscribing: boolean
  lastErrorTime: number
  errorCount: number
}

const hubs = new Map<string, CollectionHub>()

function getOrCreateHub(collection: string): CollectionHub {
  let hub = hubs.get(collection)
  if (!hub) {
    hub = {
      listeners: new Set(),
      unsubscribeFn: null,
      subscribing: false,
      lastErrorTime: 0,
      errorCount: 0,
    }
    hubs.set(collection, hub)
  }
  return hub
}

async function ensureSubscribed(collection: string) {
  const hub = getOrCreateHub(collection)
  if (hub.listeners.size === 0) return
  if (hub.unsubscribeFn || hub.subscribing) return

  // Proteção contra loop de reconexão imediata se houver erro recente (backoff exponencial com teto de 30s)
  const now = Date.now()
  if (hub.errorCount > 0) {
    const minDelay = Math.min(1000 * Math.pow(2, Math.min(hub.errorCount - 1, 5)), 30000)
    const elapsed = now - hub.lastErrorTime
    if (elapsed < minDelay) {
      setTimeout(() => {
        if (hub.listeners.size > 0 && !hub.unsubscribeFn) {
          ensureSubscribed(collection)
        }
      }, minDelay - elapsed)
      return
    }
  }

  hub.subscribing = true

  try {
    const unsub = await pb.collection(collection).subscribe('*', (e) => {
      hub.listeners.forEach((listener) => {
        try {
          listener(e)
        } catch (err) {
          console.error(`[useRealtime] Erro no ouvinte de ${collection}:`, err)
        }
      })
    })

    hub.unsubscribeFn = unsub
    hub.errorCount = 0
  } catch (err: any) {
    hub.lastErrorTime = Date.now()
    hub.errorCount++
    const errMsg = String(err?.message || err)
    console.warn(
      `[useRealtime] Falha ao assinar ${collection} (tentativa ${hub.errorCount}):`,
      errMsg,
    )
  } finally {
    hub.subscribing = false
    // Se todos os ouvintes foram removidos enquanto a subscrição resolvia
    if (hub.listeners.size === 0 && hub.unsubscribeFn) {
      const fn = hub.unsubscribeFn
      hub.unsubscribeFn = null
      fn().catch(() => {})
    }
  }
}

export function useRealtime<TRecord extends RecordModel = RecordModel>(
  collectionName: string,
  callback: (event: RealtimeEvent<TRecord>) => void,
  enabled: boolean = true,
) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled || !collectionName) return

    const hub = getOrCreateHub(collectionName)
    const listener: AnyListener = (e) => {
      callbackRef.current(e)
    }

    hub.listeners.add(listener)
    ensureSubscribed(collectionName)

    return () => {
      hub.listeners.delete(listener)
      // Se não há mais ninguém ouvindo essa coleção, encerra no PocketBase após pequeno debounce
      // para evitar cancelamento seguido de recriação imediata na navegação entre abas
      if (hub.listeners.size === 0) {
        setTimeout(() => {
          if (hub.listeners.size === 0 && hub.unsubscribeFn) {
            const fn = hub.unsubscribeFn
            hub.unsubscribeFn = null
            fn().catch(() => {})
          }
        }, 300)
      }
    }
  }, [collectionName, enabled])
}
export default useRealtime
