import { useEffect, useRef, useState } from 'react'
import {
  animate,
  motion,
  useMotionValue,
  useSpring,
  useTransform,
  useVelocity,
  type PanInfo,
} from 'framer-motion'
import {
  Disc3,
  FolderOpen,
  Moon,
  Search,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react'
import { triggerButtonHaptic } from '../services/hapticsService.ts'
import { getSpringTransition } from '../services/settingsStore.ts'
import type { AppTab, GlassSettings, SleepTimerState } from '../types/music.ts'
import { formatTime } from '../utils/format.ts'
import { useViewport } from '../utils/useViewport.ts'

interface LiquidTabBarProps {
  activeTab: AppTab
  onSelectTab: (tab: AppTab) => void
  settings: GlassSettings
  sleepTimer: SleepTimerState
}

type MainPillTab = Exclude<AppTab, 'search'>

const MAIN_TABS: { id: MainPillTab; label: string; Icon: LucideIcon }[] = [
  { id: 'player', label: 'Player', Icon: Disc3 },
  { id: 'files', label: 'Files', Icon: FolderOpen },
  { id: 'timer', label: 'Timer', Icon: Moon },
  { id: 'settings', label: 'Settings', Icon: SlidersHorizontal },
]

export function LiquidTabBar({
  activeTab,
  onSelectTab,
  settings,
  sleepTimer,
}: LiquidTabBarProps) {
  const { isLandscape } = useViewport()
  const trackRef = useRef<HTMLDivElement>(null)
  const [trackSpan, setTrackSpan] = useState(() => (isLandscape ? 224 : 288))
  const [isScrubbing, setIsScrubbing] = useState(false)
  const slotSpan = trackSpan / MAIN_TABS.length

  const mainTabIndex = MAIN_TABS.findIndex((t) => t.id === activeTab)
  const isMainTabActive = mainTabIndex >= 0
  const isSearchActive = activeTab === 'search'

  const pillPos = useMotionValue(Math.max(0, mainTabIndex) * slotSpan)
  const pillVelocity = useVelocity(pillPos)
  const suppressStretchRef = useRef(false)

  const stretchPrimary = useTransform(pillVelocity, (vel) => {
    if (!settings.elasticPillStretch || suppressStretchRef.current) return 1
    return 1 + Math.min(0.15, Math.abs(vel) / 4200)
  })
  const stretchCross = useTransform(pillVelocity, (vel) => {
    if (!settings.elasticPillStretch || suppressStretchRef.current) return 1
    return 1 - Math.min(0.07, Math.abs(vel) / 8400)
  })

  const springPrimary = useSpring(stretchPrimary, { stiffness: 420, damping: 28, mass: 0.45 })
  const springCross = useSpring(stretchCross, { stiffness: 420, damping: 28, mass: 0.45 })

  const animRef = useRef<ReturnType<typeof animate> | null>(null)
  const isScrubbingRef = useRef(false)
  const scrubStartPosRef = useRef(0)
  const wasSearchRef = useRef(isSearchActive)
  const prevSlotSpanRef = useRef(slotSpan)
  const prevLandscapeRef = useRef(isLandscape)
  const didPanRef = useRef(false)

  useEffect(() => {
    const el = trackRef.current
    if (!el) return
    const measure = () => {
      const span = isLandscape ? el.clientHeight : el.clientWidth
      if (span > 24) setTrackSpan(span)
    }
    measure()
    const raf = window.requestAnimationFrame(measure)
    const t1 = window.setTimeout(measure, 120)
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => {
      observer.disconnect()
      window.cancelAnimationFrame(raf)
      window.clearTimeout(t1)
    }
  }, [isLandscape])

  useEffect(() => {
    const spanChanged = Math.abs(prevSlotSpanRef.current - slotSpan) > 0.5
    const orientChanged = prevLandscapeRef.current !== isLandscape
    prevSlotSpanRef.current = slotSpan
    prevLandscapeRef.current = isLandscape

    if (isScrubbingRef.current) return

    if (isMainTabActive) {
      const targetPos = mainTabIndex * slotSpan
      animRef.current?.stop()
      if (wasSearchRef.current || spanChanged || orientChanged) {
        suppressStretchRef.current = true
        pillPos.set(targetPos)
        window.requestAnimationFrame(() => {
          suppressStretchRef.current = false
        })
      } else {
        const baseSpring = getSpringTransition(settings)
        animRef.current = animate(pillPos, targetPos, {
          type: 'spring',
          stiffness: baseSpring.stiffness * 1.15,
          damping: Math.max(18, baseSpring.damping * 0.96),
          mass: 0.72,
        })
      }
    }

    wasSearchRef.current = isSearchActive
  }, [
    activeTab,
    isLandscape,
    isMainTabActive,
    isSearchActive,
    mainTabIndex,
    slotSpan,
    settings,
    pillPos,
  ])

  const handlePanStart = () => {
    if (!isMainTabActive) return
    animRef.current?.stop()
    isScrubbingRef.current = true
    didPanRef.current = true
    setIsScrubbing(true)
    scrubStartPosRef.current = pillPos.get()
  }

  const handlePan = (_e: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
    if (!isScrubbingRef.current) return
    const maxPos = (MAIN_TABS.length - 1) * slotSpan
    const delta = isLandscape ? info.offset.y : info.offset.x
    const raw = scrubStartPosRef.current + delta
    pillPos.set(Math.max(0, Math.min(maxPos, raw)))
  }

  const handlePanEnd = (_e: PointerEvent | MouseEvent | TouchEvent, info: PanInfo) => {
    if (!isScrubbingRef.current) return
    isScrubbingRef.current = false
    setIsScrubbing(false)

    const vel = isLandscape ? info.velocity.y : info.velocity.x
    const projected = pillPos.get() + vel * 0.045
    const targetIdx = Math.max(
      0,
      Math.min(MAIN_TABS.length - 1, Math.round(projected / Math.max(1, slotSpan))),
    )
    const targetTab = MAIN_TABS[targetIdx].id

    if (targetTab !== activeTab) {
      triggerButtonHaptic()
      onSelectTab(targetTab)
    } else {
      const baseSpring = getSpringTransition(settings)
      animRef.current = animate(pillPos, targetIdx * slotSpan, {
        type: 'spring',
        stiffness: baseSpring.stiffness * 1.15,
        damping: Math.max(18, baseSpring.damping * 0.96),
        mass: 0.72,
      })
    }

    window.setTimeout(() => {
      didPanRef.current = false
    }, 45)
  }

  const timerBadge = sleepTimer.active
    ? sleepTimer.mode === 'end-of-track'
      ? 'End'
      : formatTime(sleepTimer.remainingSeconds)
    : null

  return (
    <nav
      aria-label="Primary Navigation"
      data-orientation={isLandscape ? 'landscape' : 'portrait'}
      className={
        isLandscape
          ? 'pointer-events-none fixed inset-y-0 right-0 z-40 flex flex-col items-center justify-center'
          : 'pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3'
      }
      style={
        isLandscape
          ? { right: 'max(10px, env(safe-area-inset-right))' }
          : { bottom: 'max(14px, env(safe-area-inset-bottom))' }
      }
    >
      <div
        className={
          isLandscape
            ? 'pointer-events-auto flex flex-col items-center gap-2'
            : 'pointer-events-auto flex w-full max-w-[382px] items-center gap-2.5'
        }
      >
        {/* Main 4-Tab Liquid Glass Capsule (Horizontal Bottom in Portrait, Vertical Right in Landscape) */}
        <motion.div
          className={`liquid-glass-nav-shell relative overflow-hidden rounded-full p-[4px] ${
            isLandscape ? 'w-[62px] shrink-0 touch-pan-x' : 'flex-1 touch-pan-y'
          }`}
          onPanStart={handlePanStart}
          onPan={handlePan}
          onPanEnd={handlePanEnd}
        >
          <div
            ref={trackRef}
            className={`relative z-10 grid items-center ${
              isLandscape ? 'h-[224px] w-full grid-rows-4' : 'h-[50px] w-full grid-cols-4'
            }`}
          >
            {/* Active Droplet Lens */}
            <motion.div
              aria-hidden="true"
              style={
                isLandscape
                  ? {
                      height: slotSpan,
                      y: pillPos,
                      scaleY: springPrimary,
                      scaleX: springCross,
                      transformOrigin: '50% 50%',
                    }
                  : {
                      width: slotSpan,
                      x: pillPos,
                      scaleX: springPrimary,
                      scaleY: springCross,
                      transformOrigin: '50% 50%',
                    }
              }
              className={`pointer-events-none absolute will-change-transform ${
                isLandscape ? 'inset-x-0 top-0' : 'inset-y-0 left-0'
              }`}
            >
              <motion.div
                initial={false}
                animate={{
                  opacity: isMainTabActive ? 1 : 0,
                  scale: !isMainTabActive ? 0.84 : isScrubbing ? 1.07 : 1,
                }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="liquid-glass-active-lens h-full w-full rounded-full"
              />
            </motion.div>

            {MAIN_TABS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`nav-tab-${id}`}
                  onClick={() => {
                    if (didPanRef.current) return
                    triggerButtonHaptic()
                    onSelectTab(id)
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className="relative z-10 flex h-full w-full shrink-0 flex-col items-center justify-center gap-[2px] rounded-full px-1 text-center focus:outline-none"
                >
                  <div className="relative flex shrink-0 items-center justify-center">
                    <Icon
                      className={`h-[19px] w-[19px] shrink-0 transition-all duration-200 ${
                        isActive
                          ? 'scale-[1.08] text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]'
                          : 'text-white/80'
                      }`}
                      strokeWidth={isActive ? 2.2 : 1.85}
                    />
                    {id === 'timer' && timerBadge && (
                      <span
                        data-testid="timer-pill-badge"
                        className="absolute -top-1.5 left-[58%] whitespace-nowrap rounded-full px-1.5 py-[1.5px] text-[8.5px] font-semibold leading-none text-white backdrop-blur-md tabular-nums"
                        style={{
                          background: 'rgba(var(--app-accent-rgb, 56, 189, 248), 0.72)',
                          boxShadow:
                            '0 2px 10px rgba(var(--app-accent-rgb, 56, 189, 248), 0.45), inset 0 1px 1px rgba(255,255,255,0.35)',
                        }}
                      >
                        {timerBadge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`shrink-0 leading-none tracking-tight transition-colors duration-200 ${
                      isLandscape ? 'text-[9.5px]' : 'text-[10.5px]'
                    } ${isActive ? 'font-semibold text-white' : 'font-medium text-white/76'}`}
                  >
                    {label}
                  </span>
                </button>
              )
            })}
          </div>
        </motion.div>

        {/* Detached Floating Circular Search Button */}
        <motion.button
          type="button"
          data-testid="nav-tab-search"
          aria-label="Search Music"
          aria-current={isSearchActive ? 'page' : undefined}
          whileTap={{ scale: 0.91 }}
          onClick={() => {
            triggerButtonHaptic()
            onSelectTab('search')
          }}
          className={`liquid-glass-nav-shell relative flex shrink-0 items-center justify-center rounded-full focus:outline-none ${
            isLandscape ? 'h-[52px] w-[52px]' : 'h-[58px] w-[58px]'
          }`}
        >
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={{
              opacity: isSearchActive ? 1 : 0,
              scale: isSearchActive ? 1 : 0.72,
            }}
            transition={{ type: 'spring', stiffness: 360, damping: 26 }}
            className="liquid-glass-active-lens pointer-events-none absolute inset-[4px] rounded-full"
          />

          <Search
            className={`relative z-10 shrink-0 transition-all duration-200 ${
              isLandscape ? 'h-[19px] w-[19px]' : 'h-[21px] w-[21px]'
            } ${
              isSearchActive
                ? 'scale-110 text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.55)]'
                : 'text-white/88'
            }`}
            strokeWidth={isSearchActive ? 2.35 : 2.0}
          />
        </motion.button>
      </div>
    </nav>
  )
}
