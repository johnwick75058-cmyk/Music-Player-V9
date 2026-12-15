const FRAME_GATE_60HZ_MS = 13.0

let pacerInstalled = false

/**
 * Forces all JS animation frames (including Framer Motion springs, gesture carousels,
 * turntable sweep, and drum wheel physics) onto a steady 60Hz (<= 60fps) cadence across
 * both 60Hz and 120Hz ProMotion displays without skipping frames on 60Hz screens.
 */
export function installGlobal60HzPacer(): void {
  if (typeof window === 'undefined' || pacerInstalled) return
  pacerInstalled = true

  const nativeRaf = window.requestAnimationFrame.bind(window)
  const nativeCancelRaf = window.cancelAnimationFrame.bind(window)

  let nextId = 1
  let nativeId: number | null = null
  let lastDispatchTime = 0
  const pending = new Map<number, FrameRequestCallback>()

  const flush = (now: DOMHighResTimeStamp) => {
    nativeId = null
    if (pending.size === 0) return

    const elapsed = now - lastDispatchTime
    if (lastDispatchTime > 0 && elapsed >= 0 && elapsed < FRAME_GATE_60HZ_MS) {
      nativeId = nativeRaf(flush)
      return
    }

    lastDispatchTime = now
    const callbacks = Array.from(pending.values())
    pending.clear()

    for (let i = 0; i < callbacks.length; i++) {
      try {
        callbacks[i](now)
      } catch (err) {
        console.error(err)
      }
    }
  }

  window.requestAnimationFrame = (callback: FrameRequestCallback): number => {
    const id = nextId++
    pending.set(id, callback)
    if (nativeId === null) {
      nativeId = nativeRaf(flush)
    }
    return id
  }

  window.cancelAnimationFrame = (id: number): void => {
    pending.delete(id)
    if (pending.size === 0 && nativeId !== null) {
      nativeCancelRaf(nativeId)
      nativeId = null
    }
  }
}
