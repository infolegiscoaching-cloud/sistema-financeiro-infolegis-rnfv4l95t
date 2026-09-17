import { useEffect, useRef } from 'react'
import type { RecordModel, RecordSubscription } from 'pocketbase'

import pb from '@/lib/pocketbase/client'

type ListenerCallback<TRecord extends RecordModel = RecordModel> = (
  data: RecordSubscription<TRecord>,
) => void

interface CollectionState {
  listeners: Set<ListenerCallback<any>>
  unsubscribePromise: Promise<() => Promise<void>> | null
  unsubscribeFn: (() => Promise<void>) | null
  isSubscribed: boolean
  isSubscribing: boolean
  retryCount: number
  retryTimer: ReturnType<typeof setTimeout> | null
  debounceTimer: ReturnType<typeof setTimeout> | null
}

/**
 * CollectionHub: Gerenciador centralizado de subscrições em tempo real do PocketBase.
 * Mantém no MÁXIMO UMA conexão/subscrição ativa por coleção ('*'), mesmo que múltiplos
 * componentes ou hooks estejam escutando a mesma coleção simultaneamente.
 *
 * Características:
 * - Evita estouro de rate-limit (HTTP 429) por rajadas de subscrições concorrentes.
 * - Suporta backoff exponencial em caso de falha de conexão.
 * - Despacha eventos para os ouvintes registrados de forma isolada e segura.
 * - Desconecta a subscrição do servidor apenas quando não restar nenhum ouvinte.
 */
class CollectionHubManager {
  private collections = new Map<string, CollectionState>()

  private getState(collectionName: string): CollectionState {
    let state = this.collections.get(collectionName)
    if (!state) {
      state = {
        listeners: new Set(),
        unsubscribePromise: null,
        unsubscribeFn: null,
        isSubscribed: false,
        isSubscribing: false,
        retryCount: 0,
        retryTimer: null,
        debounceTimer: null,
      }
      this.collections.set(collectionName, state)
    }
    return state
  }

  private dispatchToListeners(collectionName: string, event: RecordSubscription<any>) {
    const state = this.collections.get(collectionName)
    if (!state) return

    state.listeners.forEach((listener) => {
      try {
        listener(event)
      } catch (err) {
        console.error(
          `[CollectionHub] Erro ao executar ouvinte da coleção "${collectionName}":`,
          err,
        )
      }
    })
  }

  private startSubscription(collectionName: string) {
    const state = this.getState(collectionName)
    if (state.isSubscribed || state.isSubscribing || state.listeners.size === 0) {
      return
    }

    state.isSubscribing = true

    const subPromise = pb
      .collection(collectionName)
      .subscribe('*', (event) => {
        this.dispatchToListeners(collectionName, event)
      })
      .then((fn) => {
        state.isSubscribing = false
        state.isSubscribed = true
        state.unsubscribeFn = fn
        state.retryCount = 0
        return fn
      })
      .catch((err) => {
        state.isSubscribing = false
        state.isSubscribed = false
        state.unsubscribeFn = null
        state.unsubscribePromise = null

        // Backoff exponencial para reconexão (500ms, 1s, 2s, max 8s)
        const backoffMs = Math.min(8000, 500 * Math.pow(2, state.retryCount))
        state.retryCount++

        if (state.listeners.size > 0 && !state.retryTimer) {
          state.retryTimer = setTimeout(() => {
            state.retryTimer = null
            this.startSubscription(collectionName)
          }, backoffMs)
        }
      })

    state.unsubscribePromise = subPromise as Promise<() => Promise<void>>
  }

  private teardownSubscription(collectionName: string) {
    const state = this.collections.get(collectionName)
    if (!state) return

    if (state.retryTimer) {
      clearTimeout(state.retryTimer)
      state.retryTimer = null
    }

    if (state.unsubscribeFn) {
      const fn = state.unsubscribeFn
      state.unsubscribeFn = null
      state.isSubscribed = false
      state.isSubscribing = false
      state.unsubscribePromise = null
      fn().catch(() => {})
    } else if (state.unsubscribePromise) {
      state.unsubscribePromise
        .then((fn) => {
          state.isSubscribed = false
          state.isSubscribing = false
          state.unsubscribeFn = null
          state.unsubscribePromise = null
          if (fn) fn().catch(() => {})
        })
        .catch(() => {})
    }
  }

  /**
   * Adiciona um ouvinte para a coleção. Se for o primeiro, abre a subscrição única no PocketBase.
   * Retorna função de desinscrição.
   */
  subscribe<TRecord extends RecordModel = RecordModel>(
    collectionName: string,
    callback: ListenerCallback<TRecord>,
  ): () => void {
    const state = this.getState(collectionName)
    state.listeners.add(callback)

    if (!state.isSubscribed && !state.isSubscribing) {
      this.startSubscription(collectionName)
    }

    return () => {
      state.listeners.delete(callback)
      if (state.listeners.size === 0) {
        // Debounce de 300ms antes de fechar a subscrição, permitindo que trocas rápidas de tela ou
        // re-renderizações de abas reutilizem o mesmo canal aberto sem handshake repetitivo.
        if (state.debounceTimer) clearTimeout(state.debounceTimer)
        state.debounceTimer = setTimeout(() => {
          if (state.listeners.size === 0) {
            this.teardownSubscription(collectionName)
          }
        }, 300)
      }
    }
  }
}

export const CollectionHub = new CollectionHubManager()

/**
 * Hook para subscrições em tempo real reutilizando o CollectionHub centralizado.
 * Garante no máximo 1 subscrição PocketBase ativa por coleção em toda a aplicação.
 */
export function useRealtime<TRecord extends RecordModel = RecordModel>(
  collectionName: string,
  callback: (data: RecordSubscription<TRecord>) => void,
  enabled: boolean = true,
) {
  const callbackRef = useRef(callback)
  callbackRef.current = callback

  useEffect(() => {
    if (!enabled || !collectionName) return

    const unsubscribe = CollectionHub.subscribe<TRecord>(collectionName, (data) => {
      callbackRef.current(data)
    })

    return () => {
      unsubscribe()
    }
  }, [collectionName, enabled])
}

export default useRealtime
