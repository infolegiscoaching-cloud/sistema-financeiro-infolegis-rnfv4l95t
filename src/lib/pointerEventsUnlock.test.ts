import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { forcarDesbloqueioPointerEvents } from './pointerEventsUnlock'

describe('forcarDesbloqueioPointerEvents', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    document.body.style.pointerEvents = ''
    document.body.style.backgroundColor = 'rgb(255, 255, 255)'
  })

  afterEach(() => {
    vi.runOnlyPendingTimers()
    vi.useRealTimers()
    document.body.style.pointerEvents = ''
    document.body.style.backgroundColor = ''
  })

  it('limpa pointerEvents quando estiver "none" imediatamente', () => {
    document.body.style.pointerEvents = 'none'
    expect(document.body.style.pointerEvents).toBe('none')

    forcarDesbloqueioPointerEvents()
    expect(document.body.style.pointerEvents).toBe('')
  })

  it('não altera outros estilos do body', () => {
    document.body.style.pointerEvents = 'none'
    document.body.style.backgroundColor = 'rgb(255, 255, 255)'

    forcarDesbloqueioPointerEvents()
    expect(document.body.style.pointerEvents).toBe('')
    expect(document.body.style.backgroundColor).toBe('rgb(255, 255, 255)')
  })

  it('não altera pointerEvents se já não for "none" (ex: "auto")', () => {
    document.body.style.pointerEvents = 'auto'

    forcarDesbloqueioPointerEvents()
    expect(document.body.style.pointerEvents).toBe('auto')
  })

  it('continua limpando "none" nas etapas assíncronas (50ms e 150ms)', () => {
    forcarDesbloqueioPointerEvents()

    // Simula Radix recolocando "none" logo depois
    document.body.style.pointerEvents = 'none'

    vi.advanceTimersByTime(50)
    expect(document.body.style.pointerEvents).toBe('')

    // Simula Radix recolocando "none" novamente
    document.body.style.pointerEvents = 'none'

    vi.advanceTimersByTime(100) // total 150ms
    expect(document.body.style.pointerEvents).toBe('')
  })
})
