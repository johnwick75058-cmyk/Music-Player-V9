import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  Disc3,
  FolderOpen,
  Info,
  MessageSquareQuote,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { audioEngine } from '../services/audioEngine.ts'
import { generatePreblurredVariants, getCachedBlurVariants } from '../services/coverBlurCache.ts'
import type { GlassSettings, TrackRecord } from '../types/music.ts'
import { hexToRgbTriplet } from '../utils/format.ts'
import { useViewport } from '../utils/useViewport.ts'
import { LiquidScrubber } from './LiquidScrubber.tsx'
import { LikeHeartButton, LikedQueuePill } from './LikeHeartButton.tsx'
import { LyricsPanel } from './LyricsPanel.tsx'
import { MarqueeText } from './MarqueeText.tsx'
import { MiniWaveform } from './MiniWaveform.tsx'
import { VanshBrandMark } from './VanshBrandMark.tsx'

interface NebulaOrbPlayerProps {
  tracks: TrackRecord[]
  activeIndex: number
  isPlaying: boolean
  duration: number
  shuffle: boolean
  loop: boolean
  settings: GlassSettings
  lyricsOpen: boolean
  isImporting: boolean
  likedOnlyMode: boolean
  likedCount: number
  onSelectIndex: (index: number) => void
  onTogglePlay: () => void
  onNext: () => void
  onPrev: () => void
  onSeek: (seconds: number) => void
  onToggleShuffle: () => void
  onToggleLoop: () => void
  onToggleLyrics: () => void
  onToggleLike: (trackId: string) => void
  onToggleLikedOnly: () => void
  onSaveLyrics: (trackId: string, lyrics: string | null) => Promise<void>
  onOpenInfo: (track: TrackRecord) => void
  onImportFiles: () => void
  onLoadDemoTracks: () => void
}

interface NebulaSlideRefs {
  rootEl: HTMLDivElement | null
  cardLayerEl: HTMLDivElement | null
  cloudLayerEl: HTMLDivElement | null
  blurEl: HTMLImageElement | null
}

function cubicBezierEaseOut(t: number): number {
  const x1 = 0.22
  const y1 = 1
  const x2 = 0.36
  const y2 = 1
  if (t <= 0) return 0
  if (t >= 1) return 1

  const sampleX = (u: number) => {
    const inv = 1 - u
    return 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u
  }
  const sampleY = (u: number) => {
    const inv = 1 - u
    return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u
  }

  let lo = 0
  let hi = 1
  let u = t
  for (let i = 0; i < 12; i++) {
    u = (lo + hi) * 0.5
    if (sampleX(u) < t) lo = u
    else hi = u
  }
  return sampleY(u)
}

function NebulaSlide({
  track,
  index,
  isActive,
  registerRefs,
  onTap,
}: {
  track: TrackRecord
  index: number
  isActive: boolean
  registerRefs: (idx: number, refs: NebulaSlideRefs | null) => void
  onTap: () => void
}) {
  const rootRef = useRef<HTMLDivElement>(null)
  const cardLayerRef = useRef<HTMLDivElement>(null)
  const cloudLayerRef = useRef<HTMLDivElement>(null)
  const blurRef = useRef<HTMLImageElement>(null)

  const cacheKey = `${track.id}:creamy-v2:${track.coverDataUrl?.length ?? 0}`
  const [blurPair, setBlurPair] = useState<{ blurred: string | null; ambient: string | null }>(() => {
    const hit = getCachedBlurVariants(cacheKey)
    return {
      blurred: hit?.blurredCoverDataUrl ?? track.blurredCoverDataUrl ?? null,
      ambient: hit?.ambientCoverDataUrl ?? track.ambientCoverDataUrl ?? null,
    }
  })

  useEffect(() => {
    if (!track.coverDataUrl) {
      setBlurPair({ blurred: null, ambient: null })
      return
    }
    const hit = getCachedBlurVariants(cacheKey)
    if (hit) {
      setBlurPair({
        blurred: hit.blurredCoverDataUrl,
        ambient: hit.ambientCoverDataUrl,
      })
      return
    }
    let cancelled = false
    void generatePreblurredVariants(cacheKey, track.coverDataUrl).then((pair) => {
      if (!cancelled && pair) {
        setBlurPair({
          blurred: pair.blurredCoverDataUrl,
          ambient: pair.ambientCoverDataUrl,
        })
      }
    })
    return () => {
      cancelled = true
    }
  }, [cacheKey, track.coverDataUrl])

  useLayoutEffect(() => {
    registerRefs(index, {
      rootEl: rootRef.current,
      cardLayerEl: cardLayerRef.current,
      cloudLayerEl: cloudLayerRef.current,
      blurEl: blurRef.current,
    })
    return () => registerRefs(index, null)
  }, [index, registerRefs])

  const blurredSrc = blurPair.blurred ?? track.coverDataUrl
  const cloudSrc = blurPair.ambient ?? blurPair.blurred ?? track.coverDataUrl

  return (
    <div
      ref={rootRef}
      data-testid={`nebula-slide-${index}`}
      onClick={onTap}
      style={{
        opacity: isActive ? 1 : 0,
        pointerEvents: isActive ? 'auto' : 'none',
      }}
      className="absolute inset-0 cursor-pointer select-none will-change-transform"
    >
      {/* Cornerless creamy preview cloud layer */}
      <div
        ref={cloudLayerRef}
        aria-hidden="true"
        className="preview-cloud-mask pointer-events-none absolute -inset-12 will-change-[opacity]"
        style={{ opacity: isActive ? 0 : 1 }}
      >
        {cloudSrc ? (
          <img
            src={cloudSrc}
            alt=""
            draggable={false}
            className="h-full w-full scale-[1.16] select-none object-cover opacity-92"
          />
        ) : (
          <div
            className="h-full w-full"
            style={{
              background: `radial-gradient(closest-side, ${track.accentColor}cc 0%, ${track.accentColor}44 58%, transparent 100%)`,
            }}
          />
        )}
      </div>

      {/* Crisp focused hero card with perimeter feather so swiping never flashes 90deg corners */}
      <div
        ref={cardLayerRef}
        className="cover-feather-mask relative h-full w-full overflow-hidden rounded-[34px] will-change-[opacity]"
        style={{ opacity: isActive ? 1 : 0 }}
      >
        {track.coverDataUrl ? (
          <img
            src={track.coverDataUrl}
            alt={`${track.title} hero cover`}
            draggable={false}
            className="pointer-events-none h-full w-full select-none object-cover"
          />
        ) : (
          <div
            className="flex h-full w-full items-center justify-center"
            style={{
              background: `linear-gradient(155deg, ${track.accentColor}e0 0%, #160a08 65%, #070709 100%)`,
            }}
          >
            <Disc3 className="h-24 w-24 text-white/75" strokeWidth={1.2} />
          </div>
        )}

        {blurredSrc && (
          <img
            ref={blurRef}
            src={blurredSrc}
            alt=""
            draggable={false}
            className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover will-change-[opacity]"
            style={{ opacity: isActive ? 0 : 1 }}
          />
        )}
      </div>
    </div>
  )
}

export function NebulaOrbPlayer({
  tracks,
  activeIndex,
  isPlaying,
  duration,
  shuffle,
  loop,
  settings,
  lyricsOpen,
  isImporting,
  likedOnlyMode,
  likedCount,
  onSelectIndex,
  onTogglePlay,
  onNext,
  onPrev,
  onSeek,
  onToggleShuffle,
  onToggleLoop,
  onToggleLyrics,
  onToggleLike,
  onToggleLikedOnly,
  onSaveLyrics,
  onOpenInfo,
  onImportFiles,
  onLoadDemoTracks,
}: NebulaOrbPlayerProps) {
  const { isLandscape } = useViewport()
  const stageRef = useRef<HTMLDivElement>(null)
  const [stageSize, setStageSize] = useState({ width: 370, height: 420 })
  const [isMuted, setIsMuted] = useState(() => audioEngine.getMuted())

  useEffect(() => {
    const el = stageRef.current
    if (!el) return
    const update = () => {
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize({ width: el.clientWidth, height: el.clientHeight })
      }
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const gestureMode = settings.carouselGesture
  const isVerticalAxis = gestureMode === 'scroll'
  const pitch = isVerticalAxis ? stageSize.height : stageSize.width

  const [windowCenter, setWindowCenter] = useState(activeIndex)
  const windowCenterRef = useRef(activeIndex)
  const trackCountRef = useRef(tracks.length)
  trackCountRef.current = tracks.length

  const slideRefsMap = useRef<Map<number, NebulaSlideRefs>>(new Map())
  const worldOffsetRef = useRef(-activeIndex * pitch)
  const snapRafRef = useRef<number | null>(null)
  const dragMoveRafRef = useRef<number | null>(null)
  const wheelRafRef = useRef<number | null>(null)
  const wheelIdleTimerRef = useRef<number | null>(null)

  const dragStateRef = useRef({
    active: false,
    didDrag: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startOffset: 0,
    samples: [] as { delta: number; t: number }[],
  })

  const activeIndexRef = useRef(activeIndex)
  activeIndexRef.current = activeIndex
  const pitchRef = useRef(pitch)
  pitchRef.current = pitch
  const isVerticalRef = useRef(isVerticalAxis)
  isVerticalRef.current = isVerticalAxis
  const snapDurationRef = useRef(settings.snapDurationMs)
  snapDurationRef.current = settings.snapDurationMs

  const syncWindowCenter = useCallback((worldOffset: number) => {
    const count = trackCountRef.current
    if (count <= 0) return
    const curPitch = Math.max(1, pitchRef.current)
    const liveIdx = Math.max(0, Math.min(count - 1, Math.round(-worldOffset / curPitch)))
    if (liveIdx !== windowCenterRef.current) {
      windowCenterRef.current = liveIdx
      setWindowCenter(liveIdx)
    }
  }, [])

  const applyVisualFrame = useCallback((worldOffset: number) => {
    const curPitch = Math.max(1, pitchRef.current)
    const vertical = isVerticalRef.current
    const curIdx = activeIndexRef.current
    const dragDelta = worldOffset + curIdx * curPitch
    const travel = Math.abs(dragDelta)
    const travelReveal = travel < 4 ? 0 : Math.min(1, (travel - 4) / Math.max(1, curPitch * 0.2))

    slideRefsMap.current.forEach((refs, idx) => {
      if (!refs.rootEl) return
      const dAxis = idx * curPitch + worldOffset
      const absDist = Math.abs(dAxis) / curPitch
      const absAxis = Math.abs(dAxis)
      const knee = curPitch * 0.68
      const visualAxis =
        absAxis <= knee ? dAxis : Math.sign(dAxis) * (knee + (absAxis - knee) * 0.65)
      const slideScale = Math.max(0.72, 1 - 0.12 * Math.min(1.8, absDist))
      const baseOpacity = absDist <= 2.5 ? Math.max(0, 1 - absDist * 0.38) : 0
      const matchesDirection = (idx - curIdx) * dragDelta < 0
      const effectiveReveal = matchesDirection ? travelReveal : 0
      const slideOpacity = idx === curIdx ? baseOpacity : baseOpacity * effectiveReveal

      refs.rootEl.style.transform = vertical
        ? `translate3d(0, ${visualAxis.toFixed(2)}px, 0) scale(${slideScale.toFixed(4)})`
        : `translate3d(${visualAxis.toFixed(2)}px, 0, 0) scale(${slideScale.toFixed(4)})`
      refs.rootEl.style.opacity = slideOpacity.toFixed(3)
      refs.rootEl.style.pointerEvents = idx === curIdx || effectiveReveal > 0.05 ? 'auto' : 'none'
      refs.rootEl.style.zIndex = String(Math.round(50 - absDist * 10))

      if (refs.cardLayerEl) {
        const t = Math.min(1, absDist / 0.30)
        refs.cardLayerEl.style.opacity = Math.pow(Math.max(0, 1 - t), 1.35).toFixed(3)
      }
      if (refs.cloudLayerEl) {
        refs.cloudLayerEl.style.opacity = Math.min(
          1,
          Math.pow(Math.min(1, absDist / 0.22), 0.65),
        ).toFixed(3)
      }
      if (refs.blurEl) {
        refs.blurEl.style.opacity = Math.min(1, Math.pow(Math.min(1, absDist / 0.28), 0.72)).toFixed(
          3,
        )
      }
    })
  }, [])

  const registerRefs = useCallback((idx: number, refs: NebulaSlideRefs | null) => {
    if (refs) slideRefsMap.current.set(idx, refs)
    else slideRefsMap.current.delete(idx)
  }, [])

  const cancelSnap = useCallback(() => {
    if (snapRafRef.current !== null) {
      window.cancelAnimationFrame(snapRafRef.current)
      snapRafRef.current = null
    }
  }, [])

  const animateToOffset = useCallback(
    (targetOffset: number, durationMs: number) => {
      cancelSnap()
      const startOffset = worldOffsetRef.current
      const delta = targetOffset - startOffset
      if (Math.abs(delta) < 0.5) {
        worldOffsetRef.current = targetOffset
        syncWindowCenter(targetOffset)
        applyVisualFrame(targetOffset)
        return
      }
      const startTime = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs)
        const nextOffset = startOffset + delta * cubicBezierEaseOut(t)
        worldOffsetRef.current = nextOffset
        syncWindowCenter(nextOffset)
        applyVisualFrame(nextOffset)
        if (t < 1) {
          snapRafRef.current = window.requestAnimationFrame(tick)
        } else {
          snapRafRef.current = null
          worldOffsetRef.current = targetOffset
          syncWindowCenter(targetOffset)
          applyVisualFrame(targetOffset)
        }
      }
      snapRafRef.current = window.requestAnimationFrame(tick)
    },
    [applyVisualFrame, cancelSnap, syncWindowCenter],
  )

  const trackIdsSig = useMemo(() => tracks.map((t) => t.id).join(','), [tracks])
  const prevIdxRef = useRef(activeIndex)
  const prevPitchRef = useRef(pitch)
  const prevAxisRef = useRef(isVerticalAxis)
  const prevIdsSigRef = useRef(trackIdsSig)

  useLayoutEffect(() => {
    const target = -activeIndex * pitch
    const prevIdx = prevIdxRef.current
    const indexChanged = prevIdx !== activeIndex
    const pitchChanged = prevPitchRef.current !== pitch
    const axisChanged = prevAxisRef.current !== isVerticalAxis
    const queueChanged = prevIdsSigRef.current !== trackIdsSig
    prevIdxRef.current = activeIndex
    prevPitchRef.current = pitch
    prevAxisRef.current = isVerticalAxis
    prevIdsSigRef.current = trackIdsSig

    if (dragStateRef.current.active) {
      applyVisualFrame(worldOffsetRef.current)
      return
    }
    if (axisChanged || queueChanged || (pitchChanged && !indexChanged)) {
      cancelSnap()
      worldOffsetRef.current = target
      syncWindowCenter(target)
      applyVisualFrame(target)
    } else if (indexChanged) {
      const distFromTarget = Math.abs(worldOffsetRef.current - target)
      if (Math.abs(activeIndex - prevIdx) > 5 && distFromTarget > pitch * 5.2) {
        const dir = Math.sign(activeIndex - prevIdx)
        worldOffsetRef.current = -(activeIndex - dir) * pitch
        syncWindowCenter(worldOffsetRef.current)
        applyVisualFrame(worldOffsetRef.current)
      }
      const extraMs = Math.min(260, Math.round(distFromTarget * 0.22))
      animateToOffset(target, Math.min(760, snapDurationRef.current + extraMs))
    } else {
      applyVisualFrame(worldOffsetRef.current)
    }
  }, [
    activeIndex,
    windowCenter,
    pitch,
    isVerticalAxis,
    trackIdsSig,
    applyVisualFrame,
    animateToOffset,
    cancelSnap,
    syncWindowCenter,
  ])

  useEffect(() => {
    return () => {
      cancelSnap()
      if (dragMoveRafRef.current !== null) window.cancelAnimationFrame(dragMoveRafRef.current)
      if (wheelRafRef.current !== null) window.cancelAnimationFrame(wheelRafRef.current)
      if (wheelIdleTimerRef.current !== null) window.clearTimeout(wheelIdleTimerRef.current)
    }
  }, [cancelSnap])

  const computeDragDelta = (dx: number, dy: number): number => {
    if (gestureMode === 'swipe') return dx
    if (gestureMode === 'scroll') return dy
    return Math.abs(dx) >= Math.abs(dy) ? dx : dy
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tracks.length === 0 || e.button !== 0) return
    cancelSnap()
    if (wheelIdleTimerRef.current !== null) {
      window.clearTimeout(wheelIdleTimerRef.current)
      wheelIdleTimerRef.current = null
    }
    dragStateRef.current = {
      active: true,
      didDrag: false,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startOffset: worldOffsetRef.current,
      samples: [{ delta: 0, t: performance.now() }],
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    const rawDelta = computeDragDelta(e.clientX - drag.startX, e.clientY - drag.startY)
    if (Math.abs(rawDelta) > 6) drag.didDrag = true

    drag.samples.push({ delta: rawDelta, t: performance.now() })
    if (drag.samples.length > 6) drag.samples.shift()

    const absRaw = Math.abs(rawDelta)
    const breakPoint = pitch * 0.85
    const gainedDelta =
      absRaw <= breakPoint
        ? rawDelta
        : Math.sign(rawDelta) * (breakPoint + (absRaw - breakPoint) * 1.85)

    let nextOffset = drag.startOffset + gainedDelta
    const minOffset = -(tracks.length - 1) * pitch
    if (nextOffset > 0) {
      nextOffset = (nextOffset * 0.25) / (1 + nextOffset / (pitch * 2.5))
    } else if (nextOffset < minOffset) {
      const over = nextOffset - minOffset
      nextOffset = minOffset + (over * 0.25) / (1 + Math.abs(over) / (pitch * 2.5))
    }
    worldOffsetRef.current = nextOffset
    syncWindowCenter(nextOffset)
    if (dragMoveRafRef.current === null) {
      dragMoveRafRef.current = window.requestAnimationFrame(() => {
        dragMoveRafRef.current = null
        applyVisualFrame(worldOffsetRef.current)
      })
    }
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    drag.active = false

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore release errors
    }

    if (dragMoveRafRef.current !== null) {
      window.cancelAnimationFrame(dragMoveRafRef.current)
      dragMoveRafRef.current = null
      applyVisualFrame(worldOffsetRef.current)
    }

    if (tracks.length === 0) return
    if (!drag.didDrag) {
      if (Math.abs(worldOffsetRef.current + activeIndex * pitch) > 0.5) {
        animateToOffset(-activeIndex * pitch, 180)
      }
      return
    }

    const samples = drag.samples
    const newest = samples[samples.length - 1]
    let oldest = samples[0]
    for (let i = samples.length - 2; i >= 0; i--) {
      if (newest.t - samples[i].t <= 90) oldest = samples[i]
      else break
    }
    const dt = Math.max(1, newest.t - oldest.t)
    const velocity = ((newest.delta - oldest.delta) / dt) * 1000
    const virtualIdx = -worldOffsetRef.current / Math.max(1, pitch)
    const rawBoost = -velocity / (Math.max(1, pitch) * 2.8)
    const boostMag = Math.abs(rawBoost)
    const scaledBoost = boostMag <= 0.54 ? boostMag : Math.min(3.8, 0.54 + (boostMag - 0.54) * 1.35)
    const targetIdx = Math.max(
      0,
      Math.min(tracks.length - 1, Math.round(virtualIdx + Math.sign(rawBoost) * scaledBoost)),
    )

    const jumpDistance = Math.abs(targetIdx - virtualIdx)
    const dur = Math.round(
      Math.max(
        220,
        Math.min(760, settings.snapDurationMs - Math.min(120, Math.abs(velocity) * 0.06) + jumpDistance * 40),
      ),
    )

    if (targetIdx !== activeIndex) {
      onSelectIndex(targetIdx)
      animateToOffset(-targetIdx * pitch, dur)
    } else {
      animateToOffset(-targetIdx * pitch, dur)
    }

    window.setTimeout(() => {
      dragStateRef.current.didDrag = false
    }, 60)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (gestureMode === 'swipe' || tracks.length <= 1) return
    const primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
    if (Math.abs(primary) < 1) return

    cancelSnap()
    const scrollGain = 1.45
    let nextOffset = worldOffsetRef.current - primary * scrollGain
    const maxOffset = pitch * 0.22
    const minOffset = -(tracks.length - 1) * pitch - pitch * 0.22
    if (nextOffset > 0) {
      nextOffset = Math.min(maxOffset, nextOffset * 0.35)
    } else if (nextOffset < -(tracks.length - 1) * pitch) {
      const bound = -(tracks.length - 1) * pitch
      const over = nextOffset - bound
      nextOffset = Math.max(minOffset, bound + over * 0.35)
    }

    worldOffsetRef.current = nextOffset
    syncWindowCenter(nextOffset)
    if (wheelRafRef.current === null) {
      wheelRafRef.current = window.requestAnimationFrame(() => {
        wheelRafRef.current = null
        applyVisualFrame(worldOffsetRef.current)
      })
    }

    if (wheelIdleTimerRef.current !== null) window.clearTimeout(wheelIdleTimerRef.current)
    wheelIdleTimerRef.current = window.setTimeout(() => {
      wheelIdleTimerRef.current = null
      const curIdx = activeIndexRef.current
      const curPitch = Math.max(1, pitchRef.current)
      const stepsFromActive = -(worldOffsetRef.current + curIdx * curPitch) / curPitch
      let targetIdx = curIdx
      if (Math.abs(stepsFromActive) >= 0.55) {
        targetIdx = Math.max(0, Math.min(tracks.length - 1, Math.round(-worldOffsetRef.current / curPitch)))
      } else if (Math.abs(stepsFromActive) >= 0.14) {
        targetIdx = Math.max(0, Math.min(tracks.length - 1, curIdx + Math.sign(stepsFromActive)))
      }

      if (targetIdx !== curIdx) onSelectIndex(targetIdx)
      animateToOffset(-targetIdx * curPitch, snapDurationRef.current)
    }, 150)
  }

  const visibleSlides = useMemo(() => {
    if (tracks.length === 0) return []
    const start = Math.max(0, windowCenter - 2)
    const end = Math.min(tracks.length - 1, windowCenter + 2)
    const items: { track: TrackRecord; index: number }[] = []
    for (let i = start; i <= end; i++) items.push({ track: tracks[i], index: i })
    return items
  }, [tracks, windowCenter])

  const activeTrack = tracks[activeIndex] ?? null

  if (tracks.length === 0) {
    return (
      <div
        className="relative z-10 flex h-full w-full flex-col items-center justify-center px-5"
        style={{
          paddingTop: 'max(18px, env(safe-area-inset-top))',
          paddingBottom: 'var(--bottom-nav-clearance)',
        }}
      >
        <div className="absolute left-5" style={{ top: 'max(16px, env(safe-area-inset-top))' }}>
          <VanshBrandMark theme="nebula-orb" />
        </div>
        <div className="liquid-glass relative w-full max-w-[332px] overflow-hidden rounded-[28px] p-6 text-center">
          <div className="relative z-10 flex flex-col items-center">
            <div className="liquid-glass-interactive mb-4 flex h-16 w-16 items-center justify-center rounded-full">
              <Disc3 className="h-8 w-8 text-white/90" strokeWidth={1.6} />
            </div>
            <h1 className="text-xl font-bold tracking-tight text-white">Nebula Orb</h1>
            <p className="mt-1.5 text-xs leading-relaxed text-white/70">
              Import your offline tracks or load the 4 demo synths to experience the tactile circle
              control deck.
            </p>
            <div className="mt-5 flex w-full flex-col gap-2.5">
              <button
                type="button"
                disabled={isImporting}
                onClick={onImportFiles}
                className="liquid-glass-interactive press-spring flex items-center justify-center gap-2 rounded-full py-3 text-sm font-semibold text-white"
              >
                <FolderOpen className="h-4 w-4" />
                <span>Import from Files</span>
              </button>
              <button
                type="button"
                disabled={isImporting}
                onClick={onLoadDemoTracks}
                className="liquid-glass-dark-capsule press-spring flex items-center justify-center gap-2 rounded-full py-2.5 text-xs font-medium text-white/90"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>Load 4 Offline Demo Tracks</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const accentHex = activeTrack?.accentColor || '#ff6b2c'
  const accentRgb = hexToRgbTriplet(accentHex)

  return (
    <div
      data-testid="nebula-orb-player"
      className={`relative z-10 flex h-full w-full ${
        isLandscape ? 'flex-row items-stretch gap-4 px-3' : 'flex-col justify-between px-3'
      }`}
      style={{
        paddingTop: isLandscape ? 'max(10px, env(safe-area-inset-top))' : 'max(10px, env(safe-area-inset-top))',
        paddingBottom: 'calc(var(--bottom-nav-clearance) + 8px)',
        paddingLeft: isLandscape ? 'max(14px, env(safe-area-inset-left))' : undefined,
        paddingRight: isLandscape ? 'calc(var(--right-nav-clearance) + 10px)' : undefined,
      }}
    >
      {/* Tall Feathered Full-Art Stage with Lower-Left Metadata & Vertical Right Glass Action Orbs */}
      <div
        ref={stageRef}
        data-testid="player-carousel-stage"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onWheel={handleWheel}
        className={`hero-feather-mask relative flex-1 overflow-hidden rounded-[34px] bg-black/55 ${
          isLandscape ? 'min-h-0' : 'min-h-[240px]'
        } ${gestureMode === 'swipe' ? 'touch-pan-y' : 'touch-none'}`}
      >
        {visibleSlides.map(({ track, index }) => (
          <NebulaSlide
            key={track.id}
            track={track}
            index={index}
            isActive={index === activeIndex}
            registerRefs={registerRefs}
            onTap={() => {
              if (dragStateRef.current.didDrag) return
              if (index === activeIndex) onTogglePlay()
              else onSelectIndex(index)
            }}
          />
        ))}

        {/* Soft Top & Deep Bottom Editorial Vignette */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-20 h-24 bg-gradient-to-b from-black/55 via-black/15 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 z-20 h-44 bg-gradient-to-t from-black via-black/55 to-transparent"
        />

        {/* Top Bar Overlay: Brand Signature Top-Left + Lyrics & Mute Glass Orbs Top-Right */}
        <div className="pointer-events-none absolute inset-x-4 top-3.5 z-30 flex items-center justify-between">
          <VanshBrandMark theme="nebula-orb" />

          <div className="pointer-events-auto flex items-center gap-1.5">
            {activeTrack && (
              <LikedQueuePill
                likedOnlyMode={likedOnlyMode}
                likedCount={likedCount}
                onToggle={onToggleLikedOnly}
                compact
              />
            )}

            {settings.lyricsEnabled && activeTrack && (
              <button
                type="button"
                data-testid="lyrics-toggle-btn"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleLyrics()
                }}
                aria-label={lyricsOpen ? 'Hide lyrics' : 'Show lyrics'}
                aria-pressed={lyricsOpen}
                className={`liquid-glass-nav-shell press-spring flex h-9 items-center gap-1.5 rounded-full px-3 text-[11px] font-semibold text-white ${
                  lyricsOpen ? 'liquid-glass-selected' : ''
                }`}
                style={lyricsOpen ? { color: accentHex } : undefined}
              >
                <MessageSquareQuote className="h-3.5 w-3.5" />
                <span>Lyrics</span>
              </button>
            )}

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setIsMuted(audioEngine.toggleMute())
              }}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="liquid-glass-nav-shell press-spring flex h-9 w-9 items-center justify-center rounded-full text-white"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4 text-rose-300" />
              ) : (
                <Volume2 className="h-4 w-4 text-white/90" />
              )}
            </button>
          </div>
        </div>

        {lyricsOpen && activeTrack && (
          <div
            className={`absolute inset-x-3 top-14 z-35 ${
              isLandscape ? 'bottom-3' : 'bottom-28'
            }`}
          >
            <LyricsPanel
              track={activeTrack}
              duration={duration}
              accentColor={accentHex}
              onSeek={onSeek}
              onSaveLyrics={onSaveLyrics}
              onClose={onToggleLyrics}
            />
          </div>
        )}

        {/* Lower Overlay: Song Title & Artist Left + Vertical Stacked Glass Orbs Right */}
        {activeTrack && (
          <div className="pointer-events-none absolute inset-x-4 bottom-3.5 z-30 flex items-end justify-between gap-3">
            {/* Title + Artist */}
            <div className="min-w-0 flex-1 pb-0.5">
              <div className="flex items-center gap-2">
                {settings.showMiniWaveform && (
                  <div className="shrink-0">
                    <MiniWaveform isPlaying={isPlaying} />
                  </div>
                )}
                <MarqueeText
                  text={activeTrack.title}
                  className="text-[25px] font-bold leading-tight tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.65)]"
                />
              </div>
              <MarqueeText
                text={activeTrack.artist}
                className="mt-0.5 text-[13px] font-medium text-white/78 drop-shadow-[0_1px_6px_rgba(0,0,0,0.55)]"
              />
            </div>

            {/* Vertical Glass Action Orb Stack on Lower-Right */}
            <div className="pointer-events-auto flex flex-col items-center gap-1.5">
              <LikeHeartButton
                liked={Boolean(activeTrack.liked)}
                size="md"
                surface="glass"
                onToggle={(e) => {
                  e.stopPropagation()
                  onToggleLike(activeTrack.id)
                }}
              />

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleShuffle()
                }}
                aria-label={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                aria-pressed={shuffle}
                className={`liquid-glass-nav-shell press-spring flex h-10 w-10 items-center justify-center rounded-full ${
                  shuffle ? 'liquid-glass-selected' : ''
                }`}
                style={shuffle ? { color: accentHex } : { color: 'rgba(255,255,255,0.85)' }}
              >
                <Shuffle className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onToggleLoop()
                }}
                aria-label={loop ? 'Disable repeat' : 'Enable repeat'}
                aria-pressed={loop}
                className={`liquid-glass-nav-shell press-spring flex h-10 w-10 items-center justify-center rounded-full ${
                  loop ? 'liquid-glass-selected' : ''
                }`}
                style={loop ? { color: accentHex } : { color: 'rgba(255,255,255,0.85)' }}
              >
                <Repeat className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation()
                  onOpenInfo(activeTrack)
                }}
                aria-label="Open track information"
                className="press-spring flex h-11 w-11 items-center justify-center rounded-full text-white"
                style={{
                  background: `radial-gradient(circle at 32% 28%, rgba(255,255,255,0.48), rgba(${accentRgb}, 0.94) 68%, rgba(${accentRgb}, 0.8) 100%)`,
                  boxShadow: `0 10px 26px rgba(${accentRgb}, 0.48), inset 0 2px 8px rgba(255,255,255,0.45), inset 0 -4px 10px rgba(0,0,0,0.22)`,
                }}
              >
                <Info className="h-4.5 w-4.5 text-white drop-shadow" strokeWidth={2.2} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Controls: Bottom Deck (Portrait) or Right Control Column (Landscape) */}
      {activeTrack && (
        <div
          data-testid="floating-info-card"
          className={
            isLandscape
              ? 'flex w-[43%] max-w-[300px] shrink-0 flex-col justify-center gap-4'
              : 'mx-auto mt-2.5 flex w-full max-w-[388px] shrink-0 flex-col gap-2.5'
          }
        >
          <LiquidScrubber
            layout="inline"
            performanceMode={settings.noGlass}
            fallbackDuration={duration || activeTrack.duration}
            accentColor={accentHex}
            onSeek={onSeek}
          />

          {/* 3 Giant Tactile Apple Liquid Glass Transport Circles */}
          <div className="grid grid-cols-3 gap-2.5 px-0.5">
            <button
              type="button"
              data-testid="prev-track-btn"
              onClick={onPrev}
              aria-label="Previous track"
              className={`liquid-glass press-spring relative flex items-center justify-center overflow-hidden rounded-full ${
                isLandscape ? 'h-[70px]' : 'h-[80px] sm:h-[88px]'
              }`}
              style={{ color: accentHex }}
            >
              <SkipBack className="relative z-10 h-6 w-6 fill-current drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
            </button>

            <button
              type="button"
              data-testid="play-pause-btn"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className={`liquid-glass-interactive press-spring relative flex items-center justify-center overflow-hidden rounded-full ${
                isLandscape ? 'h-[70px]' : 'h-[80px] sm:h-[88px]'
              }`}
              style={{
                color: accentHex,
                boxShadow: `0 14px 32px rgba(${accentRgb}, 0.24), inset 0 2px 14px rgba(255,255,255,0.22), inset 0 -4px 12px rgba(0,0,0,0.18)`,
              }}
            >
              {isPlaying ? (
                <Pause className="relative z-10 h-7 w-7 fill-current drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
              ) : (
                <Play className="relative z-10 ml-1 h-7 w-7 fill-current drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
              )}
            </button>

            <button
              type="button"
              data-testid="next-track-btn"
              onClick={onNext}
              aria-label="Next track"
              className={`liquid-glass press-spring relative flex items-center justify-center overflow-hidden rounded-full ${
                isLandscape ? 'h-[70px]' : 'h-[80px] sm:h-[88px]'
              }`}
              style={{ color: accentHex }}
            >
              <SkipForward className="relative z-10 h-6 w-6 fill-current drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
