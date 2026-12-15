import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  ChevronDown,
  ChevronUp,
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
} from 'lucide-react'
import type { TrackRecord } from '../types/music.ts'
import { formatTime } from '../utils/format.ts'
import { useViewport } from '../utils/useViewport.ts'
import { LiquidScrubber } from './LiquidScrubber.tsx'
import { LikeHeartButton, LikedQueuePill } from './LikeHeartButton.tsx'
import { LyricsPanel } from './LyricsPanel.tsx'
import { VanshBrandMark } from './VanshBrandMark.tsx'

interface RotaryTextPlayerProps {
  tracks: TrackRecord[]
  activeIndex: number
  isPlaying: boolean
  duration: number
  snapDurationMs: number
  shuffle: boolean
  loop: boolean
  lyricsEnabled: boolean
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

const STEP_DEG = 14.5
const PX_PER_STEP = 58
const THUMB_HEIGHT = 54

export function RotaryTextPlayer({
  tracks,
  activeIndex,
  isPlaying,
  duration,
  snapDurationMs,
  shuffle,
  loop,
  lyricsEnabled,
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
}: RotaryTextPlayerProps) {
  const viewport = useViewport()
  const isLandscape = viewport.isLandscape

  const railRef = useRef<HTMLDivElement>(null)
  const thumbRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Map<number, HTMLButtonElement>>(new Map())

  const virtualIndexRef = useRef(activeIndex)
  const snapRafRef = useRef<number | null>(null)
  const dragRafRef = useRef<number | null>(null)
  const wheelAccumRef = useRef(0)
  const wheelCooldownRef = useRef(0)

  const dragStateRef = useRef({
    active: false,
    didDrag: false,
    mode: 'wheel' as 'wheel' | 'thumb',
    pointerId: -1,
    startY: 0,
    startVirtualIdx: 0,
    samples: [] as { y: number; t: number }[],
  })

  const tracksLenRef = useRef(tracks.length)
  tracksLenRef.current = tracks.length

  // Wheel geometry matching the left-curved editorial arc
  const textAnchorX = Math.round(Math.max(104, Math.min(156, viewport.width * 0.34)))
  const pivotRadius = Math.round(Math.max(210, Math.min(265, viewport.width * 0.62)))
  const arcRadius = Math.round(pivotRadius - 18)
  const arcCenterLeft = textAnchorX - pivotRadius

  const applyWheelFrame = useCallback((vIdx: number) => {
    const count = tracksLenRef.current
    itemRefs.current.forEach((el, idx) => {
      const dist = idx - vIdx
      const absDist = Math.abs(dist)
      const angle = dist * STEP_DEG
      const scale = Math.max(0.7, 1.03 - absDist * 0.1)
      const opacity = Math.max(0, 1 - absDist * 0.24)
      el.style.transform = `translate3d(0, -50%, 0) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(4)})`
      el.style.opacity = opacity.toFixed(3)
      el.style.color = absDist < 0.42 ? '#ffffff' : 'rgba(255, 255, 255, 0.72)'
    })

    if (thumbRef.current && railRef.current) {
      const railHeight = railRef.current.clientHeight
      const travel = Math.max(0, railHeight - THUMB_HEIGHT)
      const ratio = count > 1 ? Math.max(0, Math.min(1, vIdx / (count - 1))) : 0
      const y = ratio * travel
      thumbRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`
    }
  }, [])

  const cancelSnap = useCallback(() => {
    if (snapRafRef.current !== null) {
      window.cancelAnimationFrame(snapRafRef.current)
      snapRafRef.current = null
    }
  }, [])

  const animateToIndex = useCallback(
    (targetIdx: number, durationMs = 400) => {
      cancelSnap()
      const startIdx = virtualIndexRef.current
      const delta = targetIdx - startIdx
      if (Math.abs(delta) < 0.002) {
        virtualIndexRef.current = targetIdx
        applyWheelFrame(targetIdx)
        return
      }
      const startTime = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs)
        const eased = cubicBezierEaseOut(t)
        const nextIdx = startIdx + delta * eased
        virtualIndexRef.current = nextIdx
        applyWheelFrame(nextIdx)
        if (t < 1) {
          snapRafRef.current = window.requestAnimationFrame(tick)
        } else {
          snapRafRef.current = null
          virtualIndexRef.current = targetIdx
          applyWheelFrame(targetIdx)
        }
      }
      snapRafRef.current = window.requestAnimationFrame(tick)
    },
    [applyWheelFrame, cancelSnap],
  )

  const trackIdsSig = useMemo(() => tracks.map((t) => t.id).join(','), [tracks])
  const prevActiveRef = useRef(activeIndex)
  const prevIdsSigRef = useRef(trackIdsSig)
  useLayoutEffect(() => {
    const prev = prevActiveRef.current
    const queueChanged = prevIdsSigRef.current !== trackIdsSig
    prevActiveRef.current = activeIndex
    prevIdsSigRef.current = trackIdsSig
    if (dragStateRef.current.active) {
      applyWheelFrame(virtualIndexRef.current)
      return
    }
    if (queueChanged) {
      cancelSnap()
      virtualIndexRef.current = activeIndex
      applyWheelFrame(activeIndex)
    } else if (prev !== activeIndex) {
      animateToIndex(activeIndex, snapDurationMs)
    } else {
      applyWheelFrame(virtualIndexRef.current)
    }
  }, [activeIndex, snapDurationMs, tracks.length, trackIdsSig, viewport.width, applyWheelFrame, animateToIndex, cancelSnap])

  useEffect(() => {
    return () => {
      cancelSnap()
      if (dragRafRef.current !== null) {
        window.cancelAnimationFrame(dragRafRef.current)
      }
    }
  }, [cancelSnap])

  useEffect(() => {
    if (tracks.length === 0) return
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return
      if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
        e.preventDefault()
        onNext()
      } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
        e.preventDefault()
        onPrev()
      } else if (e.key === ' ') {
        e.preventDefault()
        onTogglePlay()
      }
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [tracks.length, onNext, onPrev, onTogglePlay])

  const beginDrag = (e: React.PointerEvent<HTMLDivElement>, mode: 'wheel' | 'thumb') => {
    if (tracks.length === 0 || e.button !== 0) return
    e.stopPropagation()
    cancelSnap()
    const now = performance.now()
    dragStateRef.current = {
      active: true,
      didDrag: false,
      mode,
      pointerId: e.pointerId,
      startY: e.clientY,
      startVirtualIdx: virtualIndexRef.current,
      samples: [{ y: e.clientY, t: now }],
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    const dy = e.clientY - drag.startY
    if (Math.abs(dy) > 5) drag.didDrag = true

    const now = performance.now()
    drag.samples.push({ y: e.clientY, t: now })
    if (drag.samples.length > 6) drag.samples.shift()

    const maxIdx = Math.max(0, tracks.length - 1)
    let rawIdx = drag.startVirtualIdx

    if (drag.mode === 'thumb' && railRef.current) {
      const travel = Math.max(1, railRef.current.clientHeight - THUMB_HEIGHT)
      rawIdx = drag.startVirtualIdx + (dy / travel) * maxIdx
    } else {
      // Dragging finger UP (dy < 0) advances forward down the wheel (+idx)
      rawIdx = drag.startVirtualIdx - dy / PX_PER_STEP
    }

    if (rawIdx < 0) {
      rawIdx = rawIdx * 0.28
    } else if (rawIdx > maxIdx) {
      rawIdx = maxIdx + (rawIdx - maxIdx) * 0.28
    }

    virtualIndexRef.current = rawIdx
    if (dragRafRef.current === null) {
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null
        applyWheelFrame(virtualIndexRef.current)
      })
    }
  }

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    drag.active = false

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore
    }

    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current)
      dragRafRef.current = null
      applyWheelFrame(virtualIndexRef.current)
    }

    if (tracks.length === 0) return

    if (!drag.didDrag) {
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
    const vy = ((newest.y - oldest.y) / dt) * 1000
    const velBoost = drag.mode === 'thumb' ? 0 : Math.max(-1.1, Math.min(1.1, -vy / 580))

    const targetIdx = Math.max(
      0,
      Math.min(tracks.length - 1, Math.round(virtualIndexRef.current + velBoost)),
    )

    if (targetIdx !== activeIndex) {
      onSelectIndex(targetIdx)
      animateToIndex(targetIdx, snapDurationMs)
    } else {
      animateToIndex(targetIdx, Math.max(240, snapDurationMs - 40))
    }

    window.setTimeout(() => {
      dragStateRef.current.didDrag = false
    }, 55)
  }

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (tracks.length <= 1) return
    const primary = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
    if (Math.abs(primary) < 2) return

    const now = performance.now()
    if (now - wheelCooldownRef.current < 210) return

    wheelAccumRef.current += primary
    if (Math.abs(wheelAccumRef.current) >= 36) {
      const dir = wheelAccumRef.current > 0 ? 1 : -1
      wheelAccumRef.current = 0
      wheelCooldownRef.current = now
      const nextIdx = Math.max(0, Math.min(tracks.length - 1, activeIndex + dir))
      if (nextIdx !== activeIndex) {
        onSelectIndex(nextIdx)
      }
    }
  }

  const visibleTracks = useMemo(() => {
    if (tracks.length === 0) return []
    const start = Math.max(0, activeIndex - 5)
    const end = Math.min(tracks.length - 1, activeIndex + 5)
    const list: { track: TrackRecord; index: number }[] = []
    for (let i = start; i <= end; i++) {
      list.push({ track: tracks[i], index: i })
    }
    return list
  }, [tracks, activeIndex])

  const activeTrack = tracks[activeIndex] ?? null

  if (tracks.length === 0) {
    return (
      <div
        className="relative z-10 flex h-full w-full flex-col justify-center px-7"
        style={{
          paddingTop: 'max(22px, env(safe-area-inset-top))',
          paddingBottom: 'var(--bottom-nav-clearance)',
        }}
      >
        <div className="mb-3">
          <VanshBrandMark theme="rotary-text" />
        </div>
        <p className="text-xs font-medium text-white/50">Editorial Rotary Player</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight text-white">
          No tracks in your library
        </h1>
        <p className="mt-2 max-w-[280px] text-xs leading-relaxed text-white/55">
          Import local audio files or load the 4 demo synth tracks to browse your music along the
          rotary typography dial.
        </p>

        <div className="mt-6 flex flex-col gap-2.5 max-w-[270px]">
          <button
            type="button"
            disabled={isImporting}
            onClick={onImportFiles}
            className="press-spring flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-[#14161b]"
          >
            <FolderOpen className="h-4 w-4" />
            <span>{isImporting ? 'Importing...' : 'Import from Files'}</span>
          </button>

          <button
            type="button"
            disabled={isImporting}
            onClick={onLoadDemoTracks}
            className="press-spring flex items-center justify-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-5 py-2.5 text-xs font-medium text-white/90"
          >
            <Sparkles className="h-3.5 w-3.5 text-white/75" />
            <span>Load 4 Offline Demo Tracks</span>
          </button>
        </div>
      </div>
    )
  }

  return (
    <div
      data-testid="rotary-text-player"
      className={`relative z-10 flex h-full w-full overflow-hidden ${
        isLandscape ? 'flex-row items-stretch gap-4' : 'flex-col justify-between'
      }`}
      style={{
        paddingTop: isLandscape ? 'max(10px, env(safe-area-inset-top))' : 'max(18px, env(safe-area-inset-top))',
        paddingBottom: 'calc(var(--bottom-nav-clearance) + 4px)',
        paddingLeft: isLandscape ? 'max(14px, env(safe-area-inset-left))' : undefined,
        paddingRight: isLandscape ? 'calc(var(--right-nav-clearance) + 10px)' : undefined,
      }}
    >
      {/* Left / Main Area: Top Header + Curved Rotary Song Dial */}
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex items-start justify-between px-6 pt-1">
          <div className="min-w-0 pr-3">
            <div className="mb-1.5">
              <VanshBrandMark theme="rotary-text" />
            </div>
            <p className="text-[11.5px] font-medium tracking-wide text-white/50 tabular-nums">
              Now Playing · {activeIndex + 1} / {tracks.length}
            </p>
            <h1 className="mt-0.5 truncate text-[23px] font-bold leading-tight tracking-tight text-white/95">
              {activeTrack?.artist ?? 'Select a song'}
            </h1>
          </div>

          {activeTrack && (
            <div className="mt-1 flex shrink-0 items-center gap-1.5">
              <LikedQueuePill
                likedOnlyMode={likedOnlyMode}
                likedCount={likedCount}
                onToggle={onToggleLikedOnly}
                compact
                surface="matte"
              />

              <LikeHeartButton
                liked={Boolean(activeTrack.liked)}
                size="sm"
                surface="matte"
                onToggle={() => onToggleLike(activeTrack.id)}
              />

              {lyricsEnabled && (
                <button
                  type="button"
                  data-testid="lyrics-toggle-btn"
                  onClick={onToggleLyrics}
                  aria-label={lyricsOpen ? 'Hide lyrics' : 'Show lyrics'}
                  aria-pressed={lyricsOpen}
                  className={`press-spring flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold ${
                    lyricsOpen ? 'bg-white text-[#14161b] shadow-sm' : 'soft-matte-btn text-white/85'
                  }`}
                >
                  <MessageSquareQuote className="h-3.5 w-3.5" />
                  <span>Lyrics</span>
                </button>
              )}

              {!isLandscape && (
                <button
                  type="button"
                  onClick={() => onOpenInfo(activeTrack)}
                  aria-label="Open track information"
                  className="soft-matte-btn press-spring flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/80"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Center Curved Rotary Song Title Dial (or Synced Lyrics Stage) */}
        {lyricsOpen && activeTrack ? (
          <div className="relative my-1 min-h-0 flex-1 px-4 pb-1">
            <LyricsPanel
              track={activeTrack}
              duration={duration}
              variant="matte"
              onSeek={onSeek}
              onSaveLyrics={onSaveLyrics}
              onClose={onToggleLyrics}
            />
          </div>
        ) : (
        <div
          data-testid="rotary-wheel-stage"
          className="relative my-1 flex-1 touch-none select-none overflow-hidden"
          onPointerDown={(e) => beginDrag(e, 'wheel')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onWheel={handleWheel}
        >
        {/* Subtle Left Circular Dial Arc */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 -translate-y-1/2 rounded-full border border-white/20"
          style={{
            left: arcCenterLeft,
            width: arcRadius * 2,
            height: arcRadius * 2,
            WebkitMaskImage:
              'linear-gradient(180deg, transparent 8%, #000 32%, #000 68%, transparent 92%)',
            maskImage:
              'linear-gradient(180deg, transparent 8%, #000 32%, #000 68%, transparent 92%)',
          }}
        />

        {/* Radial Song Title Items */}
        {visibleTracks.map(({ track, index }) => (
          <button
            key={track.id}
            ref={(el) => {
              if (el) itemRefs.current.set(index, el)
              else itemRefs.current.delete(index)
            }}
            type="button"
            data-testid={`rotary-item-${index}`}
            onClick={(e) => {
              e.stopPropagation()
              if (dragStateRef.current.didDrag) return
              if (index === activeIndex) {
                onTogglePlay()
              } else {
                onSelectIndex(index)
              }
            }}
            style={{
              left: textAnchorX,
              top: '50%',
              transformOrigin: `${-pivotRadius}px 50%`,
              maxWidth: Math.max(150, viewport.width - textAnchorX - 48),
              fontFamily: '"New York", "Playfair Display", Georgia, "Times New Roman", serif',
            }}
            className="absolute truncate whitespace-nowrap text-left text-[clamp(22px,6.4vw,32px)] font-medium tracking-tight will-change-transform focus:outline-none"
          >
            {track.title}
          </button>
        ))}

        {/* Right Vertical Scroll Rail & Crisp White Capsule Handle */}
        <div
          ref={railRef}
          onPointerDown={(e) => beginDrag(e, 'thumb')}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          className="absolute bottom-6 right-3.5 top-6 flex w-7 cursor-ns-resize touch-none justify-center"
        >
          <div className="h-full w-[3px] rounded-full bg-white/14" />
          <div
            ref={thumbRef}
            aria-label="Scroll songs handle"
            className="press-spring absolute top-0 flex h-[54px] w-[22px] flex-col items-center justify-center rounded-full bg-white text-[#14161b] shadow-[0_6px_18px_rgba(0,0,0,0.45)] will-change-transform"
          >
            <ChevronUp className="h-3 w-3 stroke-[2.5]" />
            <span className="my-[1px] block h-[3px] w-2 border-y border-[#14161b]/65" />
            <ChevronDown className="h-3 w-3 stroke-[2.5]" />
          </div>
        </div>
        </div>
        )}
      </div>

      {/* Minimal Transport Strip (Bottom in Portrait, Right Column in Landscape) */}
      {activeTrack && (
        <div
          className={
            isLandscape
              ? 'flex w-[42%] max-w-[300px] shrink-0 flex-col justify-center gap-3 pr-2'
              : 'mx-auto flex w-full max-w-[360px] flex-col gap-2 px-6 pb-1'
          }
        >
          <div className="flex items-center justify-between text-[11px] font-medium text-white/50">
            <span className="truncate pr-2">{activeTrack.album}</span>
            <div className="flex shrink-0 items-center gap-2">
              <span className="tabular-nums">{formatTime(duration || activeTrack.duration)}</span>
              {isLandscape && (
                <button
                  type="button"
                  onClick={() => onOpenInfo(activeTrack)}
                  aria-label="Open track information"
                  className="soft-matte-btn press-spring flex h-8 w-8 items-center justify-center rounded-full text-white/85 hover:text-white"
                >
                  <Info className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <LiquidScrubber
            fallbackDuration={duration || activeTrack.duration}
            performanceMode
            onSeek={onSeek}
          />

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              onClick={onToggleShuffle}
              aria-label="Toggle shuffle"
              aria-pressed={shuffle}
              className={`press-spring flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                shuffle
                  ? 'bg-white text-[#14161b] shadow-[0_6px_16px_rgba(255,255,255,0.2)]'
                  : 'text-white/55 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Shuffle className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onPrev}
              aria-label="Previous track"
              className="soft-matte-btn press-spring flex h-10 w-10 items-center justify-center rounded-full text-white/90"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              data-testid="play-pause-btn"
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="press-spring flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full bg-white px-5 text-xs font-semibold text-[#14161b] shadow-[0_10px_24px_rgba(255,255,255,0.18),inset_0_-3px_8px_rgba(0,0,0,0.12)]"
            >
              {isPlaying ? (
                <>
                  <Pause className="h-3.5 w-3.5 fill-current" />
                  <span>Pause</span>
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5 fill-current" />
                  <span>Play</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onNext}
              aria-label="Next track"
              className="soft-matte-btn press-spring flex h-10 w-10 items-center justify-center rounded-full text-white/90"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>

            <button
              type="button"
              onClick={onToggleLoop}
              aria-label="Toggle repeat track"
              aria-pressed={loop}
              className={`press-spring flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                loop
                  ? 'bg-white text-[#14161b] shadow-[0_6px_16px_rgba(255,255,255,0.2)]'
                  : 'text-white/55 hover:bg-white/[0.08] hover:text-white'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
