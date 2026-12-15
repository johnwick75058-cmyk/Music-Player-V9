import { useEffect, useState } from 'react'

export interface ViewportMetrics {
  width: number
  height: number
  isLandscape: boolean
}

function measureViewport(): ViewportMetrics {
  if (typeof window === 'undefined') {
    return { width: 390, height: 844, isLandscape: false }
  }
  const vv = window.visualViewport
  const width = Math.round(vv?.width ?? window.innerWidth)
  const height = Math.round(vv?.height ?? window.innerHeight)
  const isLandscape = width > height && height <= 640
  return { width, height, isLandscape }
}

/**
 * Reliable portrait/landscape viewport hook for iOS Safari & Capacitor WKWebView.
 * Re-samples after orientationchange settles so returning from landscape -> portrait
 * never gets stuck with stale landscape dimensions or scaled icons.
 */
export function useViewport(): ViewportMetrics {
  const [metrics, setMetrics] = useState<ViewportMetrics>(measureViewport)

  useEffect(() => {
    let timer1: number | null = null
    let timer2: number | null = null
    let rafId = 0

    const sync = () => {
      const next = measureViewport()
      document.documentElement.setAttribute(
        'data-landscape',
        next.isLandscape ? 'true' : 'false',
      )
      setMetrics((prev) =>
        prev.width === next.width &&
        prev.height === next.height &&
        prev.isLandscape === next.isLandscape
          ? prev
          : next,
      )
    }

    const onResizeOrOrient = () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      rafId = window.requestAnimationFrame(() => {
        rafId = 0
        window.scrollTo(0, 0)
        sync()
      })
      if (timer1 !== null) window.clearTimeout(timer1)
      if (timer2 !== null) window.clearTimeout(timer2)
      // iPhone Safari updates innerWidth/visualViewport slightly after orientationchange fires
      timer1 = window.setTimeout(() => {
        window.scrollTo(0, 0)
        sync()
      }, 90)
      timer2 = window.setTimeout(() => {
        window.scrollTo(0, 0)
        sync()
      }, 260)
    }

    sync()
    window.addEventListener('resize', onResizeOrOrient, { passive: true })
    window.addEventListener('orientationchange', onResizeOrOrient)
    window.visualViewport?.addEventListener('resize', onResizeOrOrient, { passive: true })

    return () => {
      window.removeEventListener('resize', onResizeOrOrient)
      window.removeEventListener('orientationchange', onResizeOrOrient)
      window.visualViewport?.removeEventListener('resize', onResizeOrOrient)
      if (rafId) window.cancelAnimationFrame(rafId)
      if (timer1 !== null) window.clearTimeout(timer1)
      if (timer2 !== null) window.clearTimeout(timer2)
    }
  }, [])

  return metrics
}
