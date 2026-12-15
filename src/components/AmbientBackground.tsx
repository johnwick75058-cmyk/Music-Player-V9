import { useEffect, useState } from 'react'
import { getAppThemeDefinition } from '../services/appThemeService.ts'
import { generatePreblurredVariants, getCachedBlurVariants } from '../services/coverBlurCache.ts'
import type { GlassSettings, TrackRecord } from '../types/music.ts'

interface AmbientBackgroundProps {
  track: TrackRecord | null
  settings: GlassSettings
}

interface AmbientSlideLayer {
  key: string
  imageUrl: string | null
  accentColor: string
}

export function AmbientBackground({ track, settings }: AmbientBackgroundProps) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(
    () =>
      track?.ambientCoverDataUrl ??
      (track ? getCachedBlurVariants(track.id)?.ambientCoverDataUrl : null) ??
      track?.coverDataUrl ??
      null,
  )

  useEffect(() => {
    if (!track) {
      setResolvedUrl(null)
      return
    }
    if (track.ambientCoverDataUrl) {
      setResolvedUrl(track.ambientCoverDataUrl)
      return
    }
    const cached = getCachedBlurVariants(track.id)
    if (cached?.ambientCoverDataUrl) {
      setResolvedUrl(cached.ambientCoverDataUrl)
      return
    }

    let cancelled = false
    setResolvedUrl(track.coverDataUrl ?? null)
    void generatePreblurredVariants(track.id, track.coverDataUrl).then((pair) => {
      if (!cancelled && pair?.ambientCoverDataUrl) {
        setResolvedUrl(pair.ambientCoverDataUrl)
      }
    })
    return () => {
      cancelled = true
    }
  }, [track])

  const nextKey = track ? `${track.id}:${resolvedUrl ?? track.accentColor}` : 'empty-ambient'
  const [layers, setLayers] = useState<{
    prev: AmbientSlideLayer | null
    current: AmbientSlideLayer
    fadingIn: boolean
  }>(() => ({
    prev: null,
    current: {
      key: nextKey,
      imageUrl: resolvedUrl,
      accentColor: track?.accentColor ?? '#38bdf8',
    },
    fadingIn: true,
  }))

  useEffect(() => {
    setLayers((state) => {
      if (state.current.key === nextKey) return state
      return {
        prev: state.current,
        current: {
          key: nextKey,
          imageUrl: resolvedUrl,
          accentColor: track?.accentColor ?? '#38bdf8',
        },
        fadingIn: false,
      }
    })

    const raf = window.requestAnimationFrame(() => {
      setLayers((state) => (state.fadingIn ? state : { ...state, fadingIn: true }))
    })

    const cleanupTimer = window.setTimeout(() => {
      setLayers((state) => (state.prev ? { ...state, prev: null } : state))
    }, Math.max(250, settings.bgCrossfadeMs + 80))

    return () => {
      window.cancelAnimationFrame(raf)
      window.clearTimeout(cleanupTimer)
    }
  }, [nextKey, resolvedUrl, track?.accentColor, settings.bgCrossfadeMs])

  const crossfadeDuration = `${settings.bgCrossfadeMs}ms`
  const isPerformance =
    settings.interfaceMode === 'performance' || settings.interfaceMode === 'full-bleed'
  const isRotaryText = settings.interfaceMode === 'rotary-text'
  const isNoir = settings.interfaceMode === 'noir'
  const isSuperGlass = settings.interfaceMode === 'super-glass'
  const rawBrightness = settings.ambientGlowBrightness / 100
  const layerBrightnessOpacity = Math.min(
    1,
    Math.max(0.32, isSuperGlass ? rawBrightness * 1.15 : rawBrightness),
  )
  const appThemeDef = getAppThemeDefinition(settings.appTheme)
  const hasFixedAppTheme = appThemeDef.id !== 'adaptive'

  if (isPerformance) {
    return (
      <div
        aria-hidden="true"
        data-testid="ambient-bg-performance"
        className="pointer-events-none fixed inset-0 z-0 bg-black"
      />
    )
  }

  if (isRotaryText) {
    return (
      <div
        aria-hidden="true"
        data-testid="ambient-bg-rotary"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            'radial-gradient(circle at 22% 45%, #272b34 0%, #1c1f27 56%, #13151b 100%)',
        }}
      />
    )
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      style={{
        backgroundColor: settings.oledPureBlack
          ? '#000000'
          : hasFixedAppTheme
            ? appThemeDef.bgBaseHex
            : '#05070d',
        ...(isNoir ? { filter: 'grayscale(1) contrast(1.08)' } : {}),
      }}
    >
      {/* Outgoing ambient track layer */}
      {layers.prev && (
        <div
          key={`prev-${layers.prev.key}`}
          className="absolute inset-0"
          style={{
            opacity: layers.fadingIn ? 0 : hasFixedAppTheme ? 0.55 : 1,
            transition: `opacity ${crossfadeDuration} cubic-bezier(0.22, 1, 0.36, 1)`,
          }}
        >
          <AmbientTextureTriad
            imageUrl={layers.prev.imageUrl}
            accentColor={hasFixedAppTheme ? appThemeDef.accentHex : layers.prev.accentColor}
            secondaryColor={hasFixedAppTheme ? appThemeDef.secondaryHex : '#8b5cf6'}
            brightnessOpacity={layerBrightnessOpacity}
          />
        </div>
      )}

      {/* Active static 3-layer pre-blurred album art atmosphere */}
      <div
        key={`cur-${layers.current.key}`}
        className="absolute inset-0"
        style={{
          opacity: layers.fadingIn ? (hasFixedAppTheme ? 0.55 : 1) : 0,
          transition: `opacity ${crossfadeDuration} cubic-bezier(0.22, 1, 0.36, 1)`,
        }}
      >
        <AmbientTextureTriad
          imageUrl={layers.current.imageUrl}
          accentColor={hasFixedAppTheme ? appThemeDef.accentHex : layers.current.accentColor}
          secondaryColor={hasFixedAppTheme ? appThemeDef.secondaryHex : '#8b5cf6'}
          brightnessOpacity={layerBrightnessOpacity}
        />
      </div>

      {/* Overall App Theme global ambient atmospheric wash */}
      {hasFixedAppTheme && !settings.oledPureBlack && (
        <div
          className="absolute inset-0 transition-all duration-500"
          style={{
            background: `radial-gradient(circle at 22% 18%, rgba(${appThemeDef.accentRgb}, 0.34) 0%, transparent 56%), radial-gradient(circle at 80% 78%, rgba(${appThemeDef.secondaryRgb}, 0.28) 0%, transparent 60%)`,
          }}
        />
      )}

      {/* Soft radial edge vignette preserving warm atmospheric glow behind controls */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(5, 8, 16, 0.08) 0%, rgba(5, 8, 16, 0.34) 72%, rgba(3, 5, 11, 0.62) 100%)',
        }}
      />
      <div
        className="absolute inset-x-0 bottom-0 h-28"
        style={{
          background: 'linear-gradient(180deg, rgba(3, 5, 11, 0) 0%, rgba(3, 5, 11, 0.34) 100%)',
        }}
      />
    </div>
  )
}

function AmbientTextureTriad({
  imageUrl,
  accentColor,
  secondaryColor = '#8b5cf6',
  brightnessOpacity,
}: {
  imageUrl: string | null
  accentColor: string
  secondaryColor?: string
  brightnessOpacity: number
}) {
  if (!imageUrl) {
    return (
      <div className="relative h-full w-full overflow-hidden" style={{ opacity: brightnessOpacity }}>
        <div
          className="absolute -inset-16 opacity-80"
          style={{
            background: `radial-gradient(circle at 30% 25%, ${accentColor}66, transparent 58%)`,
          }}
        />
        <div
          className="absolute -inset-16 opacity-75"
          style={{
            background: `radial-gradient(circle at 75% 70%, ${secondaryColor}66, transparent 60%)`,
          }}
        />
        <div
          className="absolute -inset-16 opacity-60"
          style={{
            background:
              'radial-gradient(circle at 50% 50%, rgba(56, 189, 248, 0.36), transparent 65%)',
          }}
        />
      </div>
    )
  }

  return (
    <div
      className="relative h-full w-full overflow-hidden"
      style={{ opacity: brightnessOpacity }}
    >
      {/* Static luminous primary color wash (only crossfades on track change) */}
      <img
        src={imageUrl}
        alt=""
        draggable={false}
        style={{ transform: 'translate3d(0, 0, 0) scale(1.36)' }}
        className="pointer-events-none absolute -inset-12 h-[calc(100%+6rem)] w-[calc(100%+6rem)] select-none object-cover opacity-85"
      />

      {/* Static secondary diagonal atmospheric color depth */}
      <img
        src={imageUrl}
        alt=""
        draggable={false}
        style={{ transform: 'translate3d(4%, 4%, 0) scale(1.48) rotate(12deg)' }}
        className="pointer-events-none absolute -inset-16 h-[calc(100%+8rem)] w-[calc(100%+8rem)] select-none object-cover object-right-bottom opacity-55 mix-blend-screen"
      />

      {/* Static counter-angled subtle tint wash */}
      <img
        src={imageUrl}
        alt=""
        draggable={false}
        style={{ transform: 'translate3d(-4%, -3%, 0) scale(1.52) rotate(-10deg)' }}
        className="pointer-events-none absolute -inset-16 h-[calc(100%+8rem)] w-[calc(100%+8rem)] select-none object-cover object-left-top opacity-42 mix-blend-lighten"
      />

      {/* Soft static accent core glow */}
      <div
        className="absolute inset-0 opacity-35"
        style={{
          background: `radial-gradient(circle at 50% 35%, ${accentColor}66 0%, transparent 64%)`,
        }}
      />
    </div>
  )
}
