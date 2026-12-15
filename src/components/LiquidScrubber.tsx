import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { audioEngine, type AudioProgressSnapshot } from '../services/audioEngine.ts'
import { getLatestSettings, subscribeSettings } from '../services/settingsStore.ts'
import type { GlassSettings, SeekbarTheme } from '../types/music.ts'
import { formatTime } from '../utils/format.ts'

interface LiquidScrubberProps {
  fallbackDuration: number
  performanceMode?: boolean
  accentColor?: string
  layout?: 'stacked' | 'inline' | 'minimal'
  themeOverride?: SeekbarTheme
  previewMode?: boolean
  onSeek: (seconds: number) => void
}

// Deterministic musical waveform bars for Audio Wave seekbar theme
const WAVE_PROFILE = [
  0.28, 0.45, 0.72, 0.56, 0.88, 0.96, 0.62, 0.4, 0.78, 0.92, 0.68, 0.48, 0.84, 1.0,
  0.74, 0.54, 0.88, 0.66, 0.42, 0.76, 0.94, 0.58, 0.46, 0.78, 0.52, 0.34,
]

const TICK_SEGMENTS = Array.from({ length: 20 }, (_, i) => i)

/**
 * Unified 60fps-isolated seekbar subscribing directly to audioEngine timeupdate ticks
 * and live Seekbar Settings (themes, thickness, glow, shimmer, scrub magnification).
 */
export function LiquidScrubber({
  fallbackDuration,
  performanceMode = false,
  accentColor,
  layout = 'stacked',
  themeOverride,
  previewMode = false,
  onSeek,
}: LiquidScrubberProps) {
  const trackRef = useRef<HTMLDivElement>(null)
  const [progress, setProgress] = useState<AudioProgressSnapshot>(() =>
    audioEngine.getProgressSnapshot(),
  )
  const [liveSettings, setLiveSettings] = useState<GlassSettings>(() => getLatestSettings())
  const [scrubTime, setScrubTime] = useState<number | null>(null)
  const [previewTime, setPreviewTime] = useState<number>(84)

  useEffect(() => audioEngine.subscribeProgress(setProgress), [])
  useEffect(() => subscribeSettings(setLiveSettings), [])

  const isPreviewActive = previewMode && progress.duration <= 0
  const safeDuration = isPreviewActive
    ? 218
    : progress.duration > 0
      ? progress.duration
      : Math.max(0, fallbackDuration)
  const rawTime = isPreviewActive ? previewTime : progress.currentTime
  const displayTime = scrubTime !== null ? scrubTime : rawTime
  const progressPct =
    safeDuration > 0 ? Math.max(0, Math.min(100, (displayTime / safeDuration) * 100)) : 0
  const ratio = progressPct / 100
  const isScrubbing = scrubTime !== null

  const theme: SeekbarTheme = themeOverride ?? liveSettings.seekbarTheme
  const baseHeight = Math.max(2.5, Math.min(10, liveSettings.seekbarHeight))
  const scrubScale = Math.max(1, Math.min(1.8, liveSettings.seekbarScrubScale))
  const useGlow = liveSettings.seekbarGlow && !performanceMode
  const useShimmer =
    liveSettings.seekbarShimmer && !performanceMode && (progress.isPlaying || previewMode)
  const showTooltip = liveSettings.seekbarShowTooltip && layout !== 'minimal'

  const timeFromClientX = (clientX: number): number => {
    const el = trackRef.current
    if (!el || safeDuration <= 0) return 0
    const rect = el.getBoundingClientRect()
    const nextRatio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)))
    return nextRatio * safeDuration
  }

  const commitSeek = (target: number) => {
    if (isPreviewActive) {
      setPreviewTime(target)
    }
    onSeek(target)
  }

  const fillBackground =
    theme === 'neon-ribbon'
      ? 'linear-gradient(90deg, #38bdf8 0%, #a855f7 38%, #ec4899 72%, #fde047 100%)'
      : accentColor
        ? `linear-gradient(90deg, ${accentColor} 0%, rgba(255,255,255,0.96) 100%)`
        : 'linear-gradient(90deg, rgba(var(--track-accent-rgb, 56, 189, 248), 0.9) 0%, rgba(255,255,255,0.96) 100%)'

  const glowColor =
    theme === 'neon-ribbon'
      ? 'rgba(168, 85, 247, 0.65)'
      : accentColor
        ? `${accentColor}99`
        : 'rgba(var(--track-accent-rgb, 56, 189, 248), 0.58)'

  const trackHeightIdle =
    theme === 'minimal-line'
      ? Math.max(2, baseHeight * 0.52)
      : theme === 'vertical-needle'
        ? Math.max(2.5, baseHeight * 0.68)
        : layout === 'minimal'
          ? Math.max(2.5, Math.min(4.5, baseHeight * 0.72))
          : baseHeight

  const trackHeightExpanded =
    theme === 'apple-capsule'
      ? Math.min(14, trackHeightIdle * (1.25 + (scrubScale - 1) * 1.1 + 0.55))
      : Math.min(12, trackHeightIdle * (1.1 + (scrubScale - 1) * 0.65))

  const renderTrackVisual = () => {
    if (theme === 'waveform-bars') {
      const waveMaxH = layout === 'minimal' ? 9 : Math.max(14, Math.round(baseHeight * 2.9))
      const activeFloat = ratio * WAVE_PROFILE.length
      return (
        <div
          className="relative flex w-full items-center justify-between gap-[2px]"
          style={{ height: waveMaxH }}
        >
          {WAVE_PROFILE.map((amp, idx) => {
            const passed = idx <= activeFloat
            const isHeadBand = Math.abs(idx - activeFloat) <= 2.2
            const barH = Math.max(3, Math.round(amp * waveMaxH * (isScrubbing ? 1.12 : 1)))
            return (
              <span
                key={idx}
                className={`flex-1 rounded-full transition-colors duration-150 ${
                  useShimmer && isHeadBand ? 'seekbar-wave-bar-live' : ''
                }`}
                style={{
                  height: barH,
                  animationDelay: useShimmer && isHeadBand ? `${(idx % 5) * 90}ms` : undefined,
                  background: passed
                    ? theme === 'waveform-bars' && accentColor
                      ? idx >= activeFloat - 2
                        ? accentColor
                        : 'rgba(255,255,255,0.92)'
                      : 'rgba(255,255,255,0.92)'
                    : 'rgba(255,255,255,0.22)',
                  boxShadow:
                    useGlow && passed && isHeadBand ? `0 0 8px ${glowColor}` : undefined,
                }}
              />
            )
          })}
        </div>
      )
    }

    if (theme === 'segmented-ticks') {
      const tickH = layout === 'minimal' ? 5 : Math.max(6, Math.round(baseHeight * 1.45))
      const activeIdx = Math.floor(ratio * TICK_SEGMENTS.length)
      return (
        <div className="relative flex w-full items-center gap-[3px]">
          {TICK_SEGMENTS.map((seg) => {
            const filled = seg < activeIdx || (seg === activeIdx && ratio > 0.01)
            const isLead = seg === activeIdx && ratio > 0.01
            return (
              <span
                key={seg}
                className="flex-1 rounded-full transition-all duration-150"
                style={{
                  height: isLead && isScrubbing ? tickH * 1.55 : isLead ? tickH * 1.25 : tickH,
                  background: filled
                    ? isLead && accentColor
                      ? accentColor
                      : 'rgba(255,255,255,0.94)'
                    : 'rgba(255,255,255,0.18)',
                  boxShadow: useGlow && isLead ? `0 0 10px ${glowColor}` : undefined,
                }}
              />
            )
          })}
        </div>
      )
    }

    // Channel bar themes: liquid-droplet, apple-capsule, vertical-needle, neon-ribbon, minimal-line
    return (
      <>
        <motion.div
          animate={{ height: isScrubbing ? trackHeightExpanded : trackHeightIdle }}
          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
          className="relative w-full overflow-hidden rounded-full bg-white/18"
          style={{
            boxShadow: 'inset 0 1px 1.5px rgba(0,0,0,0.34)',
          }}
        >
          <div
            className="relative h-full origin-left overflow-hidden rounded-full will-change-transform"
            style={{
              width: '100%',
              transform: `scaleX(${ratio.toFixed(4)})`,
              background: fillBackground,
              boxShadow: useGlow ? `0 0 12px ${glowColor}` : undefined,
            }}
          >
            {useShimmer && (
              <span
                aria-hidden="true"
                className="seekbar-shimmer-runner pointer-events-none absolute inset-y-0 left-0 w-1/2 opacity-65"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.85) 50%, transparent 100%)',
                }}
              />
            )}
          </div>
        </motion.div>

        {theme === 'vertical-needle' && (
          <motion.div
            animate={{
              height: isScrubbing ? 18 * Math.min(1.35, scrubScale) : 13,
              width: isScrubbing ? 4 : 2.75,
            }}
            transition={{ type: 'spring', stiffness: 480, damping: 30 }}
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{
              left: `${progressPct}%`,
              backgroundColor: accentColor || 'rgba(255,255,255,0.98)',
              boxShadow: useGlow ? `0 0 12px ${glowColor}` : '0 1px 4px rgba(0,0,0,0.5)',
            }}
          />
        )}

        {(theme === 'liquid-droplet' || theme === 'neon-ribbon' || theme === 'minimal-line' || theme === 'apple-capsule') &&
          layout !== 'minimal' && (
            <motion.div
              animate={
                theme === 'apple-capsule'
                  ? isScrubbing
                    ? { width: 16 * scrubScale, height: 16 * scrubScale, opacity: 1, scale: 1 }
                    : { width: 6, height: 6, opacity: 0, scale: 0.4 }
                  : isScrubbing
                    ? theme === 'liquid-droplet'
                      ? { width: 22 * scrubScale, height: 15 * scrubScale, opacity: 1, scale: 1 }
                      : { width: 14 * scrubScale, height: 14 * scrubScale, opacity: 1, scale: 1 }
                    : theme === 'minimal-line'
                      ? { width: 8.5, height: 8.5, opacity: 1, scale: 1 }
                      : { width: 11, height: 11, opacity: 1, scale: 1 }
              }
              transition={{ type: 'spring', stiffness: 520, damping: 30 }}
              className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${progressPct}%`,
                background:
                  theme === 'liquid-droplet' && isScrubbing
                    ? 'radial-gradient(circle at 32% 28%, rgba(255,255,255,0.52), rgba(var(--track-accent-rgb, 56, 189, 248), 0.28) 62%, rgba(255,255,255,0.2) 100%)'
                    : theme === 'neon-ribbon'
                      ? 'radial-gradient(circle at 35% 30%, #ffffff 0%, #e879f9 55%, #38bdf8 100%)'
                      : 'rgba(255,255,255,0.96)',
                backdropFilter:
                  theme === 'liquid-droplet' && isScrubbing && !performanceMode
                    ? 'blur(4px) saturate(210%) brightness(1.22)'
                    : undefined,
                WebkitBackdropFilter:
                  theme === 'liquid-droplet' && isScrubbing && !performanceMode
                    ? 'blur(4px) saturate(210%) brightness(1.22)'
                    : undefined,
                boxShadow: useGlow
                  ? `0 2px 12px ${glowColor}, 0 1px 4px rgba(0,0,0,0.42)`
                  : '0 1px 6px rgba(0,0,0,0.46)',
              }}
            />
          )}
      </>
    )
  }

  const sliderElement = (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label="Track progress"
      aria-valuemin={0}
      aria-valuemax={Math.round(safeDuration)}
      aria-valuenow={Math.round(displayTime)}
      className={`group relative flex w-full cursor-pointer touch-none items-center ${
        layout === 'minimal' ? 'h-4 pt-[2px]' : 'h-6 flex-1'
      }`}
      onPointerDown={(e) => {
        e.stopPropagation()
        e.currentTarget.setPointerCapture(e.pointerId)
        setScrubTime(timeFromClientX(e.clientX))
      }}
      onPointerMove={(e) => {
        if (scrubTime === null) return
        e.stopPropagation()
        setScrubTime(timeFromClientX(e.clientX))
      }}
      onPointerUp={(e) => {
        if (scrubTime === null) return
        e.stopPropagation()
        const target = timeFromClientX(e.clientX)
        setScrubTime(null)
        commitSeek(target)
      }}
      onPointerCancel={() => setScrubTime(null)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') {
          e.preventDefault()
          commitSeek(Math.min(safeDuration, rawTime + 5))
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault()
          commitSeek(Math.max(0, rawTime - 5))
        }
      }}
    >
      {renderTrackVisual()}

      <AnimatePresence>
        {isScrubbing && showTooltip && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.85 }}
            animate={{ opacity: 1, y: -22, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.85 }}
            transition={{ duration: 0.14 }}
            className="liquid-glass-interactive pointer-events-none absolute top-0 -translate-x-1/2 rounded-full px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums"
            style={{ left: `${Math.max(10, Math.min(90, progressPct))}%` }}
          >
            {formatTime(displayTime)}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )

  if (layout === 'minimal') {
    return <div className="mt-0.5 w-full select-none">{sliderElement}</div>
  }

  if (layout === 'inline') {
    return (
      <div className="flex w-full items-center gap-2.5 select-none">
        <span className="w-8 text-left text-[10.5px] font-medium text-white/62 tabular-nums">
          {formatTime(displayTime)}
        </span>
        {sliderElement}
        <span className="w-8 text-right text-[10.5px] font-medium text-white/62 tabular-nums">
          {formatTime(safeDuration)}
        </span>
      </div>
    )
  }

  return (
    <div className="w-full select-none">
      {sliderElement}
      <div className="mt-0.5 flex items-center justify-between text-[10.5px] font-medium tracking-wide text-white/68 tabular-nums">
        <span>{formatTime(displayTime)}</span>
        <span>{formatTime(safeDuration)}</span>
      </div>
    </div>
  )
}
