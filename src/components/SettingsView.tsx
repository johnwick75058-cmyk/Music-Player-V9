import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Contrast,
  Disc,
  Disc3,
  Gauge,
  Hand,
  Heart,
  Image as ImageIcon,
  Info,
  Layers,
  Palette,
  RotateCcw,
  Sliders,
  Smartphone,
  Sparkles,
  Type,
  User,
  Vibrate,
  Zap,
} from 'lucide-react'
import {
  getAppIconOption,
  loadSelectedAppIconId,
  selectAppIcon,
  subscribeSelectedAppIcon,
} from '../services/appIconService.ts'
import { APP_ICON_CATALOG } from '../services/appIconService.ts'
import { APP_THEMES, getAppThemeDefinition } from '../services/appThemeService.ts'
import { triggerTestHaptic } from '../services/hapticsService.ts'
import { PHYSICS_PRESETS } from '../services/settingsStore.ts'
import type {
  AppThemeId,
  CarouselGestureMode,
  GlassSettings,
  HapticStrength,
  InterfaceMode,
  PhysicsPreset,
  SeekbarTheme,
} from '../types/music.ts'
import { LiquidScrubber } from './LiquidScrubber.tsx'
import { VanshBrandMark } from './VanshBrandMark.tsx'

interface SettingsViewProps {
  settings: GlassSettings
  onChange: (patch: Partial<GlassSettings>) => void
  onReset: () => void
}

type SettingsSection =
  | 'hub'
  | 'app-theme'
  | 'themes'
  | 'icons'
  | 'seekbar'
  | 'haptics'
  | 'animation'
  | 'about'
type SubSection = Exclude<SettingsSection, 'hub'>

const SUB_TABS: { id: SubSection; label: string }[] = [
  { id: 'app-theme', label: 'App Theme' },
  { id: 'themes', label: 'Player' },
  { id: 'icons', label: 'Icons' },
  { id: 'seekbar', label: 'Seekbar' },
  { id: 'haptics', label: 'Haptics' },
  { id: 'animation', label: 'Motion' },
  { id: 'about', label: 'About' },
]

const SEEKBAR_THEMES: {
  id: SeekbarTheme
  label: string
  tagline: string
  hint: string
}[] = [
  {
    id: 'liquid-droplet',
    label: 'Liquid Droplet',
    tagline: 'Refractive glass thumb',
    hint: 'Smooth capsule track with a magnifying glass droplet thumb while scrubbing.',
  },
  {
    id: 'apple-capsule',
    label: 'Apple Expand',
    tagline: 'Swells on touch',
    hint: 'Knobless Apple Music bar that thickens fluidly under your finger on drag.',
  },
  {
    id: 'vertical-needle',
    label: 'Precision Needle',
    tagline: 'Luminous vertical tick',
    hint: 'Laser hairline bar paired with a tall precision playhead needle marker.',
  },
  {
    id: 'waveform-bars',
    label: 'Audio Wave',
    tagline: 'Harmonic pulse bars',
    hint: '26 calibrated sound bars that illuminate progressively and pulse near the playhead.',
  },
  {
    id: 'neon-ribbon',
    label: 'Aurora Prism',
    tagline: 'Iridescent shimmer wave',
    hint: 'Multi-hue aurora gradient ribbon with traveling shimmer sheen and glowing orb.',
  },
  {
    id: 'segmented-ticks',
    label: 'Vinyl Ruler',
    tagline: 'Stepped console ticks',
    hint: '20 precision calibrated segments with illuminated active step notch.',
  },
  {
    id: 'minimal-line',
    label: 'Silk Thread',
    tagline: 'Ultra-thin pinpoint',
    hint: 'Clean whisper hairline paired with a minimal pinpoint light orb.',
  },
]

const THEME_OPTIONS: {
  id: InterfaceMode
  label: string
  tagline: string
  hint: string
  swatchBg: string
  Icon: typeof Sparkles
}[] = [
  {
    id: 'standard',
    label: 'Liquid Glass',
    tagline: 'Creamy Frosted',
    hint: 'Creamy frosted optical glass & 3-layer drifting ambient album art.',
    swatchBg: 'linear-gradient(135deg, rgba(56,189,248,0.45), rgba(139,92,246,0.45))',
    Icon: Sparkles,
  },
  {
    id: 'super-glass',
    label: 'Super Glass',
    tagline: 'Crystal Prism',
    hint: 'Extra-creamy high-saturation crystal refraction & luminous depth.',
    swatchBg: 'linear-gradient(135deg, rgba(244,114,182,0.55), rgba(56,189,248,0.65))',
    Icon: Zap,
  },
  {
    id: 'full-bleed',
    label: 'Hero Stage',
    tagline: 'Full Art Deck',
    hint: 'Edge-to-edge rounded hero artwork with dark #141416 Apple control deck.',
    swatchBg: 'linear-gradient(155deg, #ea580c 0%, #991b1b 55%, #141416 100%)',
    Icon: ImageIcon,
  },
  {
    id: 'coverflow-deck',
    label: 'Glass Deck',
    tagline: '5-Card Fanned Pill',
    hint: 'Fanned 5-card CoverFlow stack with 3-zone Apple Liquid Glass control pill.',
    swatchBg: 'linear-gradient(135deg, #dc2626 0%, #f59e0b 52%, #18181b 100%)',
    Icon: Layers,
  },
  {
    id: 'nebula-orb',
    label: 'Nebula Orb',
    tagline: 'Tactile Circles',
    hint: 'Full-bleed portrait poster with stacked right orbs, needle bar & 3 giant Liquid Glass transport circles.',
    swatchBg: 'linear-gradient(155deg, #f97316 0%, #c2410c 52%, #0c0a09 100%)',
    Icon: CircleDot,
  },
  {
    id: 'turntable-pro',
    label: 'Turntable Pro',
    tagline: 'Tonearm & Force Keys',
    hint: 'Analog vinyl platter with pivoting aluminum tonearm & Apple Lock-Screen Force-press hardware buttons.',
    swatchBg: 'linear-gradient(155deg, #786332 0%, #1c1917 58%, #09090b 100%)',
    Icon: Disc3,
  },
  {
    id: 'rotary-text',
    label: 'Rotary Text',
    tagline: 'Type Only Dial',
    hint: 'No graphics, zero blur—minimal curved editorial song wheel & scroll handle.',
    swatchBg: 'linear-gradient(135deg, #272b34, #14161b)',
    Icon: Type,
  },
  {
    id: 'performance',
    label: 'Pure Black',
    tagline: 'All-Black OLED',
    hint: 'All-black #000000 mode, zero glass blur—only song preview, controls & menu.',
    swatchBg: '#000000',
    Icon: Gauge,
  },
  {
    id: 'vinyl',
    label: 'Vinyl Studio',
    tagline: 'Spinning Disc',
    hint: 'Circular spinning vinyl record sleeves inside creamy dark glass.',
    swatchBg: 'radial-gradient(circle, #fbbf24 18%, #11131a 46%, #090a0f 100%)',
    Icon: Disc,
  },
  {
    id: 'noir',
    label: 'Noir Mono',
    tagline: 'Silver Gelatin',
    hint: 'High-contrast monochrome black-and-white album art & smoked glass.',
    swatchBg: 'linear-gradient(135deg, #d4d4d8, #18181b)',
    Icon: Contrast,
  },
]

const GESTURE_MODES: { id: CarouselGestureMode; label: string; desc: string }[] = [
  { id: 'swipe', label: 'Swipe', desc: 'Left / Right' },
  { id: 'scroll', label: 'Scroll', desc: 'Top / Bottom' },
  { id: 'both', label: 'Both', desc: 'Swipe & Wheel' },
]

// Preserve active Settings sub-page and scroll position across tab switches (matching iOS UITabBarController)
let rememberedSettingsSection: SettingsSection = 'hub'
const rememberedScrollBySection: Partial<Record<SettingsSection, number>> = {}
let rememberedSubTabsScrollLeft = 0
let rememberedMotionHint: { title: string; detail: string } | null = null

export function SettingsView({ settings, onChange, onReset }: SettingsViewProps) {
  const [section, setSection] = useState<SettingsSection>(() => rememberedSettingsSection)
  const [selectedIconId, setSelectedIconId] = useState(() => loadSelectedAppIconId())
  const [iconStatusText, setIconStatusText] = useState<string | null>(null)
  const [animPreviewPlaying, setAnimPreviewPlaying] = useState(true)
  const [animPreviewSwiped, setAnimPreviewSwiped] = useState(false)
  const [animPreviewPaletteIdx, setAnimPreviewPaletteIdx] = useState(0)
  const [activeMotionHint, setActiveMotionHint] = useState<{ title: string; detail: string } | null>(
    () => rememberedMotionHint,
  )
  const scrollRef = useRef<HTMLDivElement>(null)
  const subTabsRef = useRef<HTMLDivElement>(null)
  const sectionRef = useRef<SettingsSection>(section)
  sectionRef.current = section
  const isSectionTransitioningRef = useRef(false)
  const transitionTimerRef = useRef<number | null>(null)

  useEffect(() => subscribeSelectedAppIcon(setSelectedIconId), [])

  useEffect(() => {
    rememberedSettingsSection = section
  }, [section])

  useEffect(() => {
    rememberedMotionHint = activeMotionHint
  }, [activeMotionHint])

  useEffect(() => {
    return () => {
      if (transitionTimerRef.current !== null) {
        window.clearTimeout(transitionTimerRef.current)
        transitionTimerRef.current = null
      }
    }
  }, [])

  // Restore exact scroll offset when returning from Player/Files/Timer/Search back to Settings
  useLayoutEffect(() => {
    const savedTop = rememberedScrollBySection[sectionRef.current] ?? 0
    if (scrollRef.current) {
      scrollRef.current.scrollTop = savedTop
    }
    if (subTabsRef.current && rememberedSubTabsScrollLeft > 0) {
      subTabsRef.current.scrollLeft = rememberedSubTabsScrollLeft
    }
  }, [])

  const isPerformance = settings.interfaceMode === 'performance'
  const isRotaryText = settings.interfaceMode === 'rotary-text'
  const isFullBleed = settings.interfaceMode === 'full-bleed'
  const bypassesGlass = isPerformance || isRotaryText || isFullBleed
  const currentAppTheme = getAppThemeDefinition(settings.appTheme)
  const currentTheme = THEME_OPTIONS.find((m) => m.id === settings.interfaceMode) ?? THEME_OPTIONS[0]
  const activeIconOpt = getAppIconOption(selectedIconId)
  const activeIconPairedTheme = getAppThemeDefinition(activeIconOpt.appThemeId)

  const handleScroll = useCallback(() => {
    if (isSectionTransitioningRef.current || !scrollRef.current) return
    rememberedScrollBySection[sectionRef.current] = scrollRef.current.scrollTop
  }, [])

  const handleSectionSwapped = useCallback(() => {
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
      transitionTimerRef.current = null
    }
    window.requestAnimationFrame(() => {
      isSectionTransitioningRef.current = false
      if (scrollRef.current) {
        scrollRef.current.scrollTop = rememberedScrollBySection[sectionRef.current] ?? 0
      }
    })
  }, [])

  const navigateSection = (target: SettingsSection) => {
    if (target === section) {
      rememberedScrollBySection[target] = 0
      scrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (scrollRef.current) {
      rememberedScrollBySection[section] = scrollRef.current.scrollTop
    }
    if (target !== 'hub') {
      rememberedScrollBySection[target] = 0
    }
    isSectionTransitioningRef.current = true
    rememberedSettingsSection = target
    setSection(target)
    if (transitionTimerRef.current !== null) {
      window.clearTimeout(transitionTimerRef.current)
    }
    transitionTimerRef.current = window.setTimeout(() => {
      transitionTimerRef.current = null
      handleSectionSwapped()
    }, 220)
  }

  const handlePickIcon = (iconId: string, forceApplyTheme = false) => {
    const iconOpt = getAppIconOption(iconId)
    void selectAppIcon(iconId).then((res) => {
      setIconStatusText(res.message)
    })
    if (forceApplyTheme || settings.syncThemeWithIcon) {
      onChange({ appTheme: iconOpt.appThemeId })
    }
  }

  const handlePickAppTheme = (themeId: AppThemeId, alsoSwitchIcon = false) => {
    const def = getAppThemeDefinition(themeId)
    onChange({ appTheme: themeId })
    if (alsoSwitchIcon || settings.syncThemeWithIcon) {
      void selectAppIcon(def.pairedIconId).then((res) => {
        setIconStatusText(res.message)
      })
    }
  }

  const selectPreset = (preset: PhysicsPreset) => {
    if (preset === 'custom') {
      onChange({ physicsPreset: 'custom' })
      return
    }
    const cfg = PHYSICS_PRESETS[preset]
    onChange({
      physicsPreset: preset,
      springStiffness: cfg.stiffness,
      springDamping: cfg.damping,
    })
  }

  const currentSeekbarTheme =
    SEEKBAR_THEMES.find((t) => t.id === settings.seekbarTheme) ?? SEEKBAR_THEMES[0]

  const sectionTitle =
    section === 'app-theme'
      ? 'Overall App Theme'
      : section === 'themes'
        ? 'Player Themes'
        : section === 'icons'
          ? 'App Icons & Themes'
          : section === 'seekbar'
            ? 'Seekbar & Scrubbing'
            : section === 'haptics'
              ? 'Haptics'
              : section === 'animation'
                ? 'Animation'
                : section === 'about'
                  ? 'About'
                  : 'Settings'

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      data-settings-view="true"
      className="no-scrollbar relative z-10 h-full w-full overflow-y-auto"
      style={{
        paddingTop: 'max(18px, env(safe-area-inset-top))',
        paddingBottom: 'calc(var(--bottom-nav-clearance) + 12px)',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, var(--right-nav-clearance))',
      }}
    >
      <div className="mx-auto flex w-full max-w-[620px] flex-col gap-3.5">
        {/* Top Header */}
        <div className="flex items-center justify-between px-1">
          {section === 'hub' ? (
            <>
              <div>
                <h1 className="text-[22px] font-bold tracking-tight text-white">Settings</h1>
                <p className="text-xs text-white/65">
                  Themes, icons, haptics &amp; animations
                </p>
              </div>
              <button
                type="button"
                data-testid="reset-settings-btn"
                onClick={onReset}
                className="liquid-glass-nav-shell relative flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold text-white"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  data-testid="settings-back-btn"
                  aria-label="Back to Settings"
                  onClick={() => navigateSection('hub')}
                  className="liquid-glass-nav-shell relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full focus:outline-none"
                >
                  <span
                    aria-hidden="true"
                    className="liquid-glass-active-lens pointer-events-none absolute inset-[3.5px] rounded-full opacity-45"
                  />
                  <ChevronLeft className="relative z-10 h-5 w-5 text-white" strokeWidth={2.2} />
                </button>
                <div>
                  <h1 className="text-[20px] font-bold tracking-tight text-white">
                    {sectionTitle}
                  </h1>
                  <p className="text-[11px] text-white/58">Settings</p>
                </div>
              </div>

              {section !== 'about' && section !== 'icons' && (
                <button
                  type="button"
                  data-testid="reset-settings-btn"
                  onClick={onReset}
                  className="liquid-glass-nav-shell relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              )}
              {section === 'icons' && selectedIconId !== 'default' && (
                <button
                  type="button"
                  onClick={() => handlePickIcon('default')}
                  className="liquid-glass-nav-shell relative flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold text-white"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Default</span>
                </button>
              )}
            </>
          )}
        </div>

        {/* Quick Section Pill Bar inside Sub-Views */}
        {section !== 'hub' && (
          <div
            ref={subTabsRef}
            onScroll={() => {
              if (subTabsRef.current) {
                rememberedSubTabsScrollLeft = subTabsRef.current.scrollLeft
              }
            }}
            className="liquid-glass-nav-shell no-scrollbar flex items-center gap-1 overflow-x-auto rounded-full p-1"
          >
            {SUB_TABS.map((tab) => {
              const active = section === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`settings-subtab-${tab.id}`}
                  onClick={() => navigateSection(tab.id)}
                  className={`shrink-0 flex-1 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10.5px] font-semibold transition-colors ${
                    active
                      ? 'liquid-glass-active-lens text-white shadow-sm'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        )}

        <AnimatePresence mode="wait" initial={false} onExitComplete={handleSectionSwapped}>
          {section === 'hub' && (
            <motion.div
              key="settings-hub"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Categorized Preferences Card */}
              <div className="liquid-glass relative overflow-hidden rounded-[24px]">
                <div className="relative z-10 divide-y divide-white/[0.08]">
                  <HubRowButton
                    testId="settings-section-app-theme"
                    icon={<Sparkles className="h-4.5 w-4.5 text-white" />}
                    iconBg={`linear-gradient(135deg, ${currentAppTheme.accentHex}, ${currentAppTheme.secondaryHex})`}
                    title="Overall App Theme"
                    subtitle={`${currentAppTheme.label} · ${currentAppTheme.tagline}`}
                    onClick={() => navigateSection('app-theme')}
                  />

                  <HubRowButton
                    testId="settings-section-themes"
                    icon={<Palette className="h-4.5 w-4.5 text-white" />}
                    iconBg="linear-gradient(135deg, #8b5cf6, #ec4899)"
                    title="Player Layout Themes"
                    subtitle={`${currentTheme.label} · ${
                      isRotaryText
                        ? 'Rotary Wheel'
                        : GESTURE_MODES.find((g) => g.id === settings.carouselGesture)?.label ??
                          'Swipe'
                    } · ${settings.cornerFeather}% feather`}
                    onClick={() => navigateSection('themes')}
                  />

                  <HubRowButton
                    testId="settings-section-icons"
                    icon={
                      <img
                        src={activeIconOpt.previewUrl}
                        alt={activeIconOpt.label}
                        draggable={false}
                        className="h-full w-full rounded-[11px] object-cover"
                      />
                    }
                    iconBg="transparent"
                    title="App Icons & Themes"
                    subtitle={`${APP_ICON_CATALOG.length} iPhone icons · ${activeIconOpt.label} · ${
                      settings.syncThemeWithIcon ? 'Synced' : 'Tap to style'
                    }`}
                    onClick={() => navigateSection('icons')}
                  />

                  <HubRowButton
                    testId="settings-section-seekbar"
                    icon={<AudioLines className="h-4.5 w-4.5 text-white" />}
                    iconBg="linear-gradient(135deg, #06b6d4, #6366f1)"
                    title="Seekbar & Scrubbing"
                    subtitle={`${currentSeekbarTheme.label} · ${settings.seekbarHeight}px · ${
                      settings.seekbarGlow ? 'Glow' : 'Clean'
                    }`}
                    onClick={() => navigateSection('seekbar')}
                  />

                  <HubRowButton
                    testId="settings-section-haptics"
                    icon={<Vibrate className="h-4.5 w-4.5 text-white" />}
                    iconBg="linear-gradient(135deg, #f43f5e, #f97316)"
                    title="Haptics"
                    subtitle={
                      settings.hapticsEnabled
                        ? `Enabled · ${settings.hapticForceStrength} Force-Hold & track ticks`
                        : 'Disabled · Tap to turn on Taptic feedback'
                    }
                    onClick={() => navigateSection('haptics')}
                  />

                  <HubRowButton
                    testId="settings-section-animation"
                    icon={<Sliders className="h-4.5 w-4.5 text-white" />}
                    iconBg="linear-gradient(135deg, #f59e0b, #fb7185)"
                    title="Animation & Physics"
                    subtitle={`${
                      settings.physicsPreset.charAt(0).toUpperCase() +
                      settings.physicsPreset.slice(1)
                    } · ${settings.snapDurationMs}ms snap · ${settings.coverTiltDeg}° tilt`}
                    onClick={() => navigateSection('animation')}
                  />
                </div>
              </div>

              {/* Quick App-Wide Switches */}
              <div className="liquid-glass relative overflow-hidden rounded-[24px] px-4 py-1">
                <div className="relative z-10 divide-y divide-white/[0.08]">
                  <div className="py-3">
                    <ToggleRow
                      testId="toggle-lyrics-hub"
                      label="Live Lyrics"
                      subtitle="Enable synced Lyrics On / Off toggle across players"
                      checked={settings.lyricsEnabled}
                      onToggle={() => onChange({ lyricsEnabled: !settings.lyricsEnabled })}
                    />
                  </div>
                  <div className="py-3">
                    <ToggleRow
                      testId="toggle-no-glass-hub"
                      label="No Glass Mode"
                      subtitle="Turn off all blur & Liquid Glass effects app-wide"
                      checked={settings.noGlass}
                      onToggle={() => onChange({ noGlass: !settings.noGlass })}
                    />
                  </div>
                </div>
              </div>

              {/* About Card */}
              <div className="liquid-glass relative overflow-hidden rounded-[24px]">
                <div className="relative z-10">
                  <HubRowButton
                    testId="settings-section-about"
                    icon={<Info className="h-4.5 w-4.5 text-white" />}
                    iconBg="linear-gradient(135deg, #10b981, #06b6d4)"
                    title="About Music"
                    subtitle="Developer: Vansh · For My Lady Kumkum · v27.03.2006"
                    onClick={() => navigateSection('about')}
                  />
                </div>
              </div>

              <p className="pt-1 text-center text-[11px] font-medium text-white/45">
                Developed by Vansh · Built for My Lady Kumkum · Version 27.03.2006
              </p>
            </motion.div>
          )}

          {section === 'app-theme' && (
            <motion.div
              key="settings-app-theme"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Overall App Theme Showcase Card */}
              <section
                data-testid="app-theme-preview"
                className="liquid-glass relative overflow-hidden rounded-[24px] p-4"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-10 -top-10 h-36 w-36 rounded-full opacity-35 blur-2xl"
                  style={{
                    background: `radial-gradient(circle, ${currentAppTheme.accentHex}, ${currentAppTheme.secondaryHex})`,
                  }}
                />
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 shrink-0 rounded-full shadow"
                        style={{
                          background: `linear-gradient(135deg, ${currentAppTheme.accentHex}, ${currentAppTheme.secondaryHex})`,
                        }}
                      />
                      <h2 className="text-[15px] font-bold tracking-tight text-white">
                        {currentAppTheme.label}
                      </h2>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-white/65">
                      {currentAppTheme.description}
                    </p>
                  </div>

                  {currentAppTheme.pairedIconId !== selectedIconId && (
                    <button
                      type="button"
                      onClick={() => handlePickIcon(currentAppTheme.pairedIconId, false)}
                      className="liquid-glass-dark-capsule flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[10.5px] font-semibold text-white"
                    >
                      <img
                        src={getAppIconOption(currentAppTheme.pairedIconId).previewUrl}
                        alt=""
                        className="h-4 w-4 rounded-md object-cover"
                      />
                      <span>Pair Icon</span>
                    </button>
                  )}
                </div>

                <div className="relative z-10 mt-3.5 border-t border-white/10 pt-3">
                  <ToggleRow
                    testId="toggle-sync-theme-icon"
                    label="Sync App Theme &amp; Icon"
                    subtitle="Switching theme or icon automatically matches the other"
                    checked={settings.syncThemeWithIcon}
                    onToggle={() =>
                      onChange({ syncThemeWithIcon: !settings.syncThemeWithIcon })
                    }
                  />
                </div>
              </section>

              {/* 8 Overall App Themes Grid */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Overall App Color Themes
                    </h2>
                    <span className="text-[11px] font-medium text-white/60 tabular-nums">
                      {APP_THEMES.length} themes
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {APP_THEMES.map((themeDef) => {
                      const active = settings.appTheme === themeDef.id
                      return (
                        <button
                          key={themeDef.id}
                          type="button"
                          data-testid={`app-theme-${themeDef.id}`}
                          onClick={() => handlePickAppTheme(themeDef.id)}
                          className={`flex items-center gap-2.5 rounded-[22px] p-3 text-left transition-colors ${
                            active
                              ? 'liquid-glass-interactive liquid-glass-selected text-white'
                              : 'liquid-glass-dark-capsule text-white/78 hover:text-white'
                          }`}
                        >
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl shadow-md"
                            style={{
                              background: `linear-gradient(135deg, ${themeDef.accentHex} 0%, ${themeDef.secondaryHex} 65%, ${themeDef.bgBaseHex} 100%)`,
                            }}
                          >
                            {active && <Check className="h-4 w-4 text-white drop-shadow" strokeWidth={2.8} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[12px] font-semibold leading-tight text-white">
                              {themeDef.label}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-white/58">
                              {themeDef.tagline}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'icons' && (
            <motion.div
              key="settings-icons"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Active Icon Spotlight Card + Matching Theme Pairing */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex items-center gap-3.5">
                  <div className="h-16 w-16 shrink-0 overflow-hidden rounded-[20px] shadow-xl">
                    <img
                      src={activeIconOpt.previewUrl}
                      alt={activeIconOpt.label}
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="text-[15px] font-bold tracking-tight text-white">
                        {activeIconOpt.label}
                      </h2>
                      <span className="rounded-full bg-white/12 px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-sky-200">
                        Active
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-white/65">{activeIconOpt.subtitle}</p>
                    <p className="mt-1 text-[10.5px] leading-snug text-white/50">
                      {iconStatusText ??
                        `Tap any of the ${APP_ICON_CATALOG.length} icons below or pick a matching Icon + App Theme pack.`}
                    </p>
                  </div>
                </div>

                {settings.appTheme !== activeIconOpt.appThemeId && (
                  <button
                    type="button"
                    onClick={() => handlePickAppTheme(activeIconOpt.appThemeId)}
                    className="liquid-glass-interactive relative z-10 mt-3 flex w-full items-center justify-center gap-2 rounded-full py-2 text-xs font-semibold text-white"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: activeIconPairedTheme.accentHex }}
                    />
                    <span>Apply Matching &ldquo;{activeIconPairedTheme.label}&rdquo; App Theme</span>
                  </button>
                )}
              </section>

              {/* App Themes Inside Icons (Icon + Whole App Packs) */}
              <section
                data-testid="icon-themes-shelf"
                className="liquid-glass relative overflow-hidden rounded-[24px] p-4"
              >
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                        App Themes for Icons
                      </h2>
                      <p className="mt-0.5 text-[10.5px] text-white/55">
                        One-tap packs applying both Icon &amp; Overall App Theme
                      </p>
                    </div>
                    <span className="text-[11px] font-medium text-white/60 tabular-nums">
                      {APP_THEMES.length} packs
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {APP_THEMES.map((themeDef) => {
                      const packIcon = getAppIconOption(themeDef.pairedIconId)
                      const isPackActive =
                        settings.appTheme === themeDef.id && selectedIconId === packIcon.id
                      return (
                        <button
                          key={themeDef.id}
                          type="button"
                          data-testid={`icon-theme-pack-${themeDef.id}`}
                          onClick={() => handlePickIcon(packIcon.id, true)}
                          className={`flex items-center gap-2.5 rounded-[22px] p-2.5 text-left transition-colors ${
                            isPackActive
                              ? 'liquid-glass-interactive liquid-glass-selected text-white'
                              : 'liquid-glass-dark-capsule text-white/80 hover:text-white'
                          }`}
                        >
                          <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-[12px] shadow">
                            <img
                              src={packIcon.previewUrl}
                              alt={packIcon.label}
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute bottom-0.5 right-0.5 h-2.5 w-2.5 rounded-full ring-1 ring-black/40"
                              style={{ backgroundColor: themeDef.accentHex }}
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[11.5px] font-semibold leading-tight text-white">
                              {themeDef.label}
                            </p>
                            <p className="mt-0.5 truncate text-[9.5px] text-white/55">
                              Icon: {packIcon.label}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <div className="border-t border-white/10 pt-2.5">
                    <ToggleRow
                      testId="toggle-sync-icon-theme"
                      label="Auto-Apply Theme When Picking Icon"
                      subtitle="Match overall app colors whenever you tap any icon below"
                      checked={settings.syncThemeWithIcon}
                      onToggle={() =>
                        onChange({ syncThemeWithIcon: !settings.syncThemeWithIcon })
                      }
                    />
                  </div>
                </div>
              </section>

              {/* 20-Icon Grid Selector */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Choose iPhone App Icon
                    </h2>
                    <span className="text-[11px] font-medium text-white/60 tabular-nums">
                      {APP_ICON_CATALOG.length} styles
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    {APP_ICON_CATALOG.map((iconOpt) => {
                      const active = selectedIconId === iconOpt.id
                      const pairedTheme = getAppThemeDefinition(iconOpt.appThemeId)
                      return (
                        <button
                          key={iconOpt.id}
                          type="button"
                          data-testid={`app-icon-${iconOpt.id}`}
                          onClick={() => handlePickIcon(iconOpt.id)}
                          className={`group relative flex flex-col items-center rounded-[24px] p-2.5 text-center transition-colors ${
                            active
                              ? 'liquid-glass-interactive liquid-glass-selected'
                              : 'liquid-glass-dark-capsule hover:bg-white/[0.06]'
                          }`}
                        >
                          <div
                            className="relative h-14 w-14 overflow-hidden rounded-[18px] shadow-lg"
                            style={
                              active
                                ? { boxShadow: `0 8px 20px ${iconOpt.accentHex}44` }
                                : undefined
                            }
                          >
                            <img
                              src={iconOpt.previewUrl}
                              alt={iconOpt.label}
                              draggable={false}
                              className="h-full w-full object-cover"
                            />
                            {active && (
                              <span className="absolute bottom-1 right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-sky-500 text-white shadow">
                                <Check className="h-2.5 w-2.5" strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <p className="mt-2 w-full truncate text-[11px] font-semibold text-white">
                            {iconOpt.label}
                          </p>
                          <p className="w-full truncate text-[9.5px] text-white/52">
                            {iconOpt.subtitle}
                          </p>
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/[0.07] px-1.5 py-[1px] text-[8.5px] font-medium text-white/65">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: pairedTheme.accentHex }}
                            />
                            {pairedTheme.label.split(' ')[0]}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'themes' && (
            <motion.div
              key="settings-themes"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Player Themes Grid */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Player Themes
                    </h2>
                    <span className="liquid-glass-dark-capsule rounded-full px-3 py-1 text-[10px] font-semibold text-white/85">
                      {currentTheme.label}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {THEME_OPTIONS.map(({ id, label, tagline, swatchBg, Icon }) => {
                      const active = settings.interfaceMode === id
                      return (
                        <button
                          key={id}
                          type="button"
                          data-testid={`mode-${id}`}
                          onClick={() => onChange({ interfaceMode: id })}
                          className={`flex items-center gap-2.5 rounded-[24px] p-3 text-left transition-colors ${
                            active
                              ? 'liquid-glass-interactive liquid-glass-selected text-white'
                              : 'liquid-glass-dark-capsule text-white/75 hover:text-white'
                          }`}
                        >
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white shadow-md"
                            style={{ background: swatchBg }}
                          >
                            <Icon className="h-4 w-4 drop-shadow" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-semibold leading-tight text-white">
                              {label}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-white/58">{tagline}</p>
                          </div>
                        </button>
                      )
                    })}
                  </div>

                  <p className="text-[11px] leading-relaxed text-white/62">{currentTheme.hint}</p>
                </div>
              </section>

              {/* Gesture & Player Layout Options */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Navigation &amp; Layout
                    </h2>
                    <Hand className="h-3.5 w-3.5 text-white/55" />
                  </div>

                  <div className={isRotaryText ? 'pointer-events-none opacity-45' : ''}>
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-medium text-white/88">Track Change Gesture</span>
                      <span className="text-[11px] font-semibold text-sky-300">
                        {isRotaryText
                          ? 'Rotary Wheel'
                          : GESTURE_MODES.find((g) => g.id === settings.carouselGesture)?.desc}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {GESTURE_MODES.map((g) => {
                        const active = settings.carouselGesture === g.id
                        return (
                          <button
                            key={g.id}
                            type="button"
                            data-testid={`gesture-${g.id}`}
                            onClick={() => onChange({ carouselGesture: g.id })}
                            className={`rounded-full py-2 text-[11.5px] font-semibold transition-colors ${
                              active
                                ? 'liquid-glass-interactive liquid-glass-selected text-white'
                                : 'liquid-glass-dark-capsule text-white/75 hover:text-white'
                            }`}
                          >
                            {g.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
                    <ToggleRow
                      testId="toggle-oled-black"
                      label="OLED Pure Black Mode"
                      subtitle="Use true #000000 black backdrop canvas"
                      checked={settings.oledPureBlack || isPerformance || isFullBleed}
                      disabled={isPerformance || isRotaryText || isFullBleed}
                      onToggle={() => onChange({ oledPureBlack: !settings.oledPureBlack })}
                    />

                    <ToggleRow
                      testId="toggle-cover-glow"
                      label="Album Art Ambient Glow"
                      subtitle="Colored glow beneath active playing cover"
                      checked={
                        settings.showCoverGlow && !bypassesGlass && settings.interfaceMode !== 'noir'
                      }
                      disabled={bypassesGlass || settings.interfaceMode === 'noir'}
                      onToggle={() => onChange({ showCoverGlow: !settings.showCoverGlow })}
                    />

                    <ToggleRow
                      testId="toggle-lyrics-enabled"
                      label="Live Lyrics"
                      subtitle="Show Lyrics On / Off control & synced verses in player"
                      checked={settings.lyricsEnabled}
                      onToggle={() => onChange({ lyricsEnabled: !settings.lyricsEnabled })}
                    />

                    <ToggleRow
                      testId="toggle-mini-waveform"
                      label="Live Audio Waveform"
                      subtitle="Animated sound bars in player & library"
                      checked={settings.showMiniWaveform}
                      onToggle={() => onChange({ showMiniWaveform: !settings.showMiniWaveform })}
                    />

                    <ToggleRow
                      testId="toggle-compact-player"
                      label="Compact Player Layout"
                      subtitle="Tighter album art & floating controls spacing"
                      checked={settings.compactPlayer}
                      disabled={isRotaryText || isFullBleed}
                      onToggle={() => onChange({ compactPlayer: !settings.compactPlayer })}
                    />

                    <div className="border-t border-white/10 pt-2.5">
                      <SliderRow
                        testId="slider-corner-feather"
                        label="Corner Feather Softness"
                        description="Softens album cover edges so corners melt into the background."
                        valueLabel={`${settings.cornerFeather}%`}
                        min={0}
                        max={100}
                        step={1}
                        value={settings.cornerFeather}
                        onChange={(v) => onChange({ cornerFeather: v })}
                      />
                    </div>
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'seekbar' && (
            <motion.div
              key="settings-seekbar"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Live Interactive Seekbar Playground */}
              <section
                data-testid="seekbar-live-preview"
                className="liquid-glass relative overflow-hidden rounded-[24px] p-4"
              >
                <div className="relative z-10 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Interactive Preview
                    </h2>
                    <span className="liquid-glass-dark-capsule rounded-full px-3 py-1 text-[10px] font-semibold text-white/85">
                      {currentSeekbarTheme.label}
                    </span>
                  </div>

                  <div className="liquid-glass-dark-capsule rounded-[20px] px-4 py-3.5">
                    <LiquidScrubber
                      previewMode
                      fallbackDuration={218}
                      onSeek={() => {}}
                    />
                  </div>
                  <p className="text-[11px] text-white/60">{currentSeekbarTheme.hint}</p>
                </div>
              </section>

              {/* 7 Seekbar Visual Themes Grid */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Seekbar Themes
                    </h2>
                    <span className="text-[11px] font-medium text-white/60 tabular-nums">
                      {SEEKBAR_THEMES.length} styles
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    {SEEKBAR_THEMES.map((item) => {
                      const active = settings.seekbarTheme === item.id
                      return (
                        <button
                          key={item.id}
                          type="button"
                          data-testid={`seekbar-theme-${item.id}`}
                          onClick={() => onChange({ seekbarTheme: item.id })}
                          className={`flex flex-col items-start gap-2 rounded-[22px] p-3 text-left transition-colors ${
                            active
                              ? 'liquid-glass-interactive liquid-glass-selected text-white'
                              : 'liquid-glass-dark-capsule text-white/78 hover:text-white'
                          }`}
                        >
                          <SeekbarSwatchPreview theme={item.id} />
                          <div className="min-w-0 w-full">
                            <p className="truncate text-[12px] font-semibold leading-tight text-white">
                              {item.label}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-white/58">
                              {item.tagline}
                            </p>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </section>

              {/* Seekbar Effects & Scrubbing Animations */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                    Seekbar Effects &amp; Animations
                  </h2>

                  <SliderRow
                    testId="slider-seekbar-height"
                    label="Bar Thickness"
                    description="Adjusts the resting height & visual weight of the progress bar."
                    valueLabel={`${settings.seekbarHeight}px`}
                    min={3}
                    max={10}
                    step={0.5}
                    value={settings.seekbarHeight}
                    onChange={(v) => onChange({ seekbarHeight: v })}
                  />

                  <SliderRow
                    testId="slider-seekbar-scale"
                    label="Scrub Touch Magnification"
                    description="How much the seekbar thumb or track swells when dragging with your finger."
                    valueLabel={`${settings.seekbarScrubScale.toFixed(2)}x`}
                    min={1}
                    max={1.8}
                    step={0.05}
                    value={settings.seekbarScrubScale}
                    onChange={(v) => onChange({ seekbarScrubScale: v })}
                  />

                  <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
                    <ToggleRow
                      testId="toggle-seekbar-glow"
                      label="Ambient Trail Glow"
                      subtitle="Subtle colored halo along active progress fill"
                      checked={settings.seekbarGlow}
                      onToggle={() => onChange({ seekbarGlow: !settings.seekbarGlow })}
                    />

                    <ToggleRow
                      testId="toggle-seekbar-shimmer"
                      label="Playhead Shimmer &amp; Wave Pulse"
                      subtitle="Flowing highlight sweep &amp; live pulse while playing"
                      checked={settings.seekbarShimmer}
                      onToggle={() => onChange({ seekbarShimmer: !settings.seekbarShimmer })}
                    />

                    <ToggleRow
                      testId="toggle-seekbar-tooltip"
                      label="Floating Scrub Time Bubble"
                      subtitle="Shows exact timestamp pill while dragging seekbar"
                      checked={settings.seekbarShowTooltip}
                      onToggle={() =>
                        onChange({ seekbarShowTooltip: !settings.seekbarShowTooltip })
                      }
                    />
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'haptics' && (
            <motion.div
              key="settings-haptics"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Master System Haptics & Feedback Toggles */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-3.5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Taptic Engine &amp; Haptics
                    </h2>
                    <Smartphone className="h-3.5 w-3.5 text-white/55" />
                  </div>

                  <ToggleRow
                    testId="toggle-haptics-enabled"
                    label="Enable App Haptics"
                    subtitle="Turn tactile feedback on or off across Music"
                    checked={settings.hapticsEnabled}
                    onToggle={() => {
                      const next = !settings.hapticsEnabled
                      onChange({ hapticsEnabled: next })
                      if (next) {
                        window.setTimeout(() => triggerTestHaptic('tap'), 20)
                      }
                    }}
                  />

                  <div
                    className={`flex flex-col gap-3 border-t border-white/10 pt-3 ${
                      !settings.hapticsEnabled ? 'pointer-events-none opacity-45' : ''
                    }`}
                  >
                    <ToggleRow
                      testId="toggle-haptic-track"
                      label="Next, Prev &amp; Swipe Haptics"
                      subtitle="Tactile detent when skipping or scrolling songs"
                      checked={settings.hapticTrackSwitch}
                      disabled={!settings.hapticsEnabled}
                      onToggle={() => onChange({ hapticTrackSwitch: !settings.hapticTrackSwitch })}
                    />

                    <ToggleRow
                      testId="toggle-haptic-buttons"
                      label="Buttons &amp; Navigation Haptics"
                      subtitle="Light tap feel on Play/Pause, tabs &amp; controls"
                      checked={settings.hapticButtons}
                      disabled={!settings.hapticsEnabled}
                      onToggle={() => onChange({ hapticButtons: !settings.hapticButtons })}
                    />

                    {/* Turntable Notification-Center Force Hold Pop Strength */}
                    <div className="border-t border-white/10 pt-2.5">
                      <div className="mb-2 flex items-center justify-between text-xs">
                        <span className="font-medium text-white/88">
                          Force-Press Strength (Turntable Pro)
                        </span>
                        <span className="text-[11px] font-semibold capitalize text-rose-300">
                          {settings.hapticForceStrength}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['light', 'medium', 'heavy'] as HapticStrength[]).map((level) => {
                          const active = settings.hapticForceStrength === level
                          return (
                            <button
                              key={level}
                              type="button"
                              data-testid={`haptic-strength-${level}`}
                              onClick={() => {
                                onChange({ hapticForceStrength: level })
                                window.setTimeout(() => triggerTestHaptic('force'), 20)
                              }}
                              className={`rounded-full py-2 text-[11.5px] font-semibold capitalize transition-colors ${
                                active
                                  ? 'liquid-glass-interactive liquid-glass-selected text-white'
                                  : 'liquid-glass-dark-capsule text-white/75 hover:text-white'
                              }`}
                            >
                              {level}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Haptic Preview Deck */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-2.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                    Test Haptic Feel
                  </h2>
                  <p className="text-[11px] leading-relaxed text-white/60">
                    Uses native iOS Taptic Engine when built via Capacitor, or vibration haptics in
                    supported mobile browsers.
                  </p>
                  <div
                    className={`mt-1 grid grid-cols-3 gap-2 ${
                      !settings.hapticsEnabled ? 'pointer-events-none opacity-45' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => triggerTestHaptic('tap')}
                      className="liquid-glass-dark-capsule rounded-full py-2.5 text-[11px] font-semibold text-white/90 hover:text-white"
                    >
                      Button Tap
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerTestHaptic('track')}
                      className="liquid-glass-dark-capsule rounded-full py-2.5 text-[11px] font-semibold text-white/90 hover:text-white"
                    >
                      Next / Prev
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerTestHaptic('force')}
                      className="liquid-glass-interactive rounded-full py-2.5 text-[11px] font-semibold text-white"
                    >
                      Force Pop
                    </button>
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'animation' && (
            <motion.div
              key="settings-animation"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Interactive Live Motion & Physics Visualizer */}
              <section
                data-testid="animation-live-preview"
                className="liquid-glass relative overflow-hidden rounded-[24px] p-4"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    opacity: 0.36,
                    transition: `background ${settings.bgCrossfadeMs}ms ease`,
                    background:
                      animPreviewPaletteIdx === 0
                        ? 'radial-gradient(circle at 30% 25%, #38bdf866, transparent 60%), radial-gradient(circle at 80% 75%, #8b5cf655, transparent 60%)'
                        : animPreviewPaletteIdx === 1
                          ? 'radial-gradient(circle at 30% 25%, #fb718566, transparent 60%), radial-gradient(circle at 80% 75%, #f59e0b55, transparent 60%)'
                          : 'radial-gradient(circle at 30% 25%, #34d39966, transparent 60%), radial-gradient(circle at 80% 75%, #0ea5e955, transparent 60%)',
                  }}
                />
                <div className="relative z-10 flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="text-xs font-semibold uppercase tracking-wider text-white/75">
                        Live Effect Preview
                      </h2>
                      <p className="text-[11px] text-white/62">
                        {activeMotionHint
                          ? `${activeMotionHint.title}: ${activeMotionHint.detail}`
                          : 'Move any slider below to see what it changes here'}
                      </p>
                    </div>
                  </div>

                  {/* Mini Stage Demonstrating Tilt, Side Scale, Side Blur, Paused Zoom & Snap Speed */}
                  <div className="liquid-glass-dark-capsule relative flex h-32 items-center justify-center overflow-hidden rounded-[20px] px-4">
                    {/* Side Next Card Peek */}
                    <div
                      aria-hidden="true"
                      className="absolute h-18 w-18 rounded-[16px] bg-gradient-to-br from-fuchsia-400/75 to-indigo-600/75"
                      style={{
                        transform: `translate3d(${animPreviewSwiped ? '28px' : '74px'}, 0, 0) scale(${settings.sideCoverScale})`,
                        filter: `blur(${Math.round(settings.rackFocusSideBlur * 0.45)}px)`,
                        opacity: 0.72,
                        transition: `transform ${settings.snapDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1), filter 200ms ease`,
                      }}
                    />

                    {/* Main Active Cover Card */}
                    <div
                      className={`relative flex h-20 w-20 items-center justify-center rounded-[18px] bg-gradient-to-br from-sky-400 to-violet-500 shadow-lg ${
                        settings.nowPlayingFloat && animPreviewPlaying ? 'cover-float-active' : ''
                      }`}
                      style={{
                        transform: `translate3d(${animPreviewSwiped ? '-58px' : '0px'}, 0, 0) perspective(420px) rotateY(${
                          animPreviewSwiped ? -settings.coverTiltDeg : 0
                        }deg) scale(${animPreviewPlaying ? 1 : settings.pausedCoverScale})`,
                        transition: `transform ${settings.snapDurationMs}ms cubic-bezier(0.22, 1, 0.36, 1)`,
                      }}
                    >
                      <Disc3 className="h-8 w-8 text-white/90" />
                    </div>
                  </div>

                  {/* Quick Interactive Effect Test Pills */}
                  <div className="grid grid-cols-4 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setAnimPreviewPlaying((p) => !p)
                        setActiveMotionHint({
                          title: 'Paused Scale',
                          detail: `Cover ${animPreviewPlaying ? `shrinks to ${settings.pausedCoverScale.toFixed(2)}x` : 'expands to 1.00x'}`,
                        })
                      }}
                      className="liquid-glass-dark-capsule rounded-full py-1.5 text-[10.5px] font-semibold text-white/90"
                    >
                      {animPreviewPlaying ? 'Test Pause' : 'Test Play'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAnimPreviewSwiped((s) => !s)
                        setActiveMotionHint({
                          title: 'Swipe Physics',
                          detail: `${settings.snapDurationMs}ms snap · ${settings.coverTiltDeg}° tilt · ${settings.rackFocusSideBlur}px blur`,
                        })
                      }}
                      className="liquid-glass-dark-capsule rounded-full py-1.5 text-[10.5px] font-semibold text-white/90"
                    >
                      Test Swipe
                    </button>

                    <button
                      type="button"
                      data-allow-press="true"
                      onClick={() => {
                        setActiveMotionHint({
                          title: 'Press Bounce',
                          detail: `Hold button shrinks to ${settings.pressBounceScale.toFixed(2)}x scale`,
                        })
                      }}
                      className="liquid-glass-interactive press-spring rounded-full py-1.5 text-[10.5px] font-semibold text-white"
                    >
                      Hold Press
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setAnimPreviewPaletteIdx((i) => (i + 1) % 3)
                        setActiveMotionHint({
                          title: 'Crossfade Speed',
                          detail: `Background morphs over ${settings.bgCrossfadeMs}ms`,
                        })
                      }}
                      className="liquid-glass-dark-capsule rounded-full py-1.5 text-[10.5px] font-semibold text-white/90"
                    >
                      Test Fade
                    </button>
                  </div>
                </div>
              </section>

              <section className="liquid-glass relative overflow-hidden rounded-[24px] p-4">
                <div className="relative z-10 flex flex-col gap-4">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      Motion &amp; Spring Physics
                    </h2>
                    <Sliders className="h-3.5 w-3.5 text-white/55" />
                  </div>

                  <SliderRow
                    testId="slider-snap-speed"
                    label="Swipe / Scroll Snap Speed"
                    description="How fast covers settle into center after a swipe or scroll (lower = snappier)."
                    valueLabel={`${settings.snapDurationMs}ms`}
                    min={200}
                    max={700}
                    step={10}
                    value={settings.snapDurationMs}
                    onChange={(v) => {
                      setActiveMotionHint({
                        title: 'Snap Speed',
                        detail: `Covers glide into center in ${v}ms`,
                      })
                      onChange({ snapDurationMs: v })
                    }}
                  />

                  <SliderRow
                    testId="slider-cover-tilt"
                    label="3D Cover Drag Tilt"
                    description="3D perspective angle applied to album art as you drag left or right."
                    valueLabel={`${settings.coverTiltDeg}°`}
                    min={0}
                    max={18}
                    step={1}
                    value={settings.coverTiltDeg}
                    onChange={(v) => {
                      setAnimPreviewSwiped(true)
                      setActiveMotionHint({
                        title: '3D Cover Tilt',
                        detail: `Rotates card ${v}° during drag`,
                      })
                      onChange({ coverTiltDeg: v })
                    }}
                  />

                  <SliderRow
                    testId="slider-paused-scale"
                    label="Paused Cover Zoom Scale"
                    description="How much the active cover shrinks down when playback is paused vs 1.00× playing."
                    valueLabel={settings.pausedCoverScale.toFixed(2)}
                    min={0.78}
                    max={1}
                    step={0.01}
                    value={settings.pausedCoverScale}
                    onChange={(v) => {
                      setAnimPreviewPlaying(false)
                      setActiveMotionHint({
                        title: 'Paused Cover Size',
                        detail: `Shrinks active cover to ${v.toFixed(2)}× when paused`,
                      })
                      onChange({ pausedCoverScale: v })
                    }}
                  />

                  <SliderRow
                    testId="slider-press-bounce"
                    label="Button Press Bounce"
                    description="How deeply Play, Next, Prev, and tab buttons compress when touched."
                    valueLabel={settings.pressBounceScale.toFixed(2)}
                    min={0.84}
                    max={0.98}
                    step={0.01}
                    value={settings.pressBounceScale}
                    onChange={(v) => {
                      setActiveMotionHint({
                        title: 'Button Press Bounce',
                        detail: `Buttons compress to ${v.toFixed(2)}× when held`,
                      })
                      onChange({ pressBounceScale: v })
                    }}
                  />

                  <SliderRow
                    label="Rack-Focus Depth Blur"
                    description="Soft blur intensity on peeking previous/next album covers off-center."
                    valueLabel={`${settings.rackFocusSideBlur}px`}
                    min={4}
                    max={28}
                    step={1}
                    value={settings.rackFocusSideBlur}
                    onChange={(v) => {
                      setActiveMotionHint({
                        title: 'Side Blur Depth',
                        detail: `Off-center covers soften by ${v}px blur`,
                      })
                      onChange({ rackFocusSideBlur: v })
                    }}
                  />

                  <SliderRow
                    label="Side Cover Scale Depth"
                    description="Size of neighboring left/right song covers relative to the active song."
                    valueLabel={settings.sideCoverScale.toFixed(2)}
                    min={0.72}
                    max={0.95}
                    step={0.01}
                    value={settings.sideCoverScale}
                    onChange={(v) => {
                      setActiveMotionHint({
                        title: 'Side Cover Scale',
                        detail: `Side covers scale down to ${v.toFixed(2)}×`,
                      })
                      onChange({ sideCoverScale: v })
                    }}
                  />

                  <SliderRow
                    label="Background Crossfade Speed"
                    description="Time ambient glow colors take to blend smoothly when switching songs."
                    valueLabel={`${settings.bgCrossfadeMs}ms`}
                    min={200}
                    max={1200}
                    step={25}
                    value={settings.bgCrossfadeMs}
                    onChange={(v) => {
                      setActiveMotionHint({
                        title: 'Background Crossfade',
                        detail: `Colors blend smoothly over ${v}ms`,
                      })
                      onChange({ bgCrossfadeMs: v })
                    }}
                  />

                  {/* Dock Physics Preset */}
                  <div className="border-t border-white/10 pt-3">
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-white/88">Bottom Menu Dock Spring</span>
                      <span className="text-[11px] font-semibold capitalize text-sky-300">
                        {settings.physicsPreset}
                      </span>
                    </div>
                    <p className="mb-2 text-[10.5px] leading-snug text-white/55">
                      Feel of the glowing capsule gliding between Player, Files, Timer &amp; Settings.
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['silky', 'snappy', 'bouncy', 'custom'] as PhysicsPreset[]).map(
                        (preset) => {
                          const active = settings.physicsPreset === preset
                          return (
                            <button
                              key={preset}
                              type="button"
                              onClick={() => selectPreset(preset)}
                              className={`rounded-full py-2 text-[11px] font-semibold capitalize transition-colors ${
                                active
                                  ? 'liquid-glass-interactive liquid-glass-selected text-white'
                                  : 'liquid-glass-dark-capsule text-white/75 hover:text-white'
                              }`}
                            >
                              {preset}
                            </button>
                          )
                        },
                      )}
                    </div>

                    {settings.physicsPreset === 'custom' && (
                      <div className="mt-3 flex flex-col gap-3 rounded-2xl bg-black/20 p-3">
                        <SliderRow
                          label="Spring Stiffness"
                          description="Higher stiffness snaps the menu pill to the new tab faster."
                          valueLabel={`${settings.springStiffness}`}
                          min={120}
                          max={550}
                          step={5}
                          value={settings.springStiffness}
                          onChange={(v) => onChange({ springStiffness: v })}
                        />
                        <SliderRow
                          label="Spring Damping"
                          description="Higher damping removes overshoot bounce; lower adds springy wobble."
                          valueLabel={`${settings.springDamping}`}
                          min={14}
                          max={48}
                          step={1}
                          value={settings.springDamping}
                          onChange={(v) => onChange({ springDamping: v })}
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col gap-3 border-t border-white/10 pt-3">
                    <ToggleRow
                      label="Elastic Pill Stretch"
                      subtitle="Fluid liquid stretch on the nav pill while sliding between tabs"
                      checked={settings.elasticPillStretch}
                      onToggle={() =>
                        onChange({ elasticPillStretch: !settings.elasticPillStretch })
                      }
                    />

                    <ToggleRow
                      label="Now-Playing Cover Float"
                      subtitle="Slow gentle up/down hover motion on album covers while playing"
                      checked={settings.nowPlayingFloat}
                      onToggle={() => onChange({ nowPlayingFloat: !settings.nowPlayingFloat })}
                    />
                  </div>
                </div>
              </section>
            </motion.div>
          )}

          {section === 'about' && (
            <motion.div
              key="settings-about"
              initial={{ opacity: 0, x: 14 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 14 }}
              transition={{ duration: 0.16 }}
              className="flex flex-col gap-3.5"
            >
              {/* Brand Hero Card */}
              <section className="liquid-glass relative overflow-hidden rounded-[26px] px-5 py-6 text-center">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1/2 top-4 h-36 w-52 -translate-x-1/2 rounded-full blur-2xl"
                  style={{
                    background:
                      'radial-gradient(circle, rgba(56,189,248,0.28) 0%, rgba(168,85,247,0.2) 55%, transparent 100%)',
                  }}
                />
                <div className="relative z-10 flex flex-col items-center">
                  <div className="mb-3 h-16 w-16 overflow-hidden rounded-[22px] shadow-lg">
                    <img
                      src={activeIconOpt.previewUrl}
                      alt="Music app icon"
                      draggable={false}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <VanshBrandMark theme={settings.interfaceMode} className="text-[26px]" />

                  <p className="mt-1.5 text-sm font-semibold text-white">Music</p>
                  <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-white/65">
                    Built for My Lady Kumkum — an offline iPhone music player crafted with natural
                    glass &amp; silky motion physics.
                  </p>

                  <span
                    data-testid="about-version-badge"
                    className="liquid-glass-dark-capsule mt-3.5 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-[11px] font-semibold tracking-wide text-sky-200 tabular-nums"
                  >
                    <span>Version 27.03.2006</span>
                  </span>
                </div>
              </section>

              {/* Developer & App Credits Inset List */}
              <section className="liquid-glass relative overflow-hidden rounded-[24px]">
                <div className="relative z-10 divide-y divide-white/[0.08]">
                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8.5 w-8.5 items-center justify-center rounded-2xl bg-sky-500/20 text-sky-300">
                        <User className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-white/75">Developer</span>
                    </div>
                    <span
                      data-testid="about-developer-name"
                      className="text-xs font-semibold text-white"
                    >
                      Vansh
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8.5 w-8.5 items-center justify-center rounded-2xl bg-rose-500/20 text-rose-300">
                        <Heart className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-white/75">Built With Purpose</span>
                    </div>
                    <span className="text-xs font-semibold text-white">My Lady Kumkum</span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8.5 w-8.5 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
                        <Info className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-white/75">App Version</span>
                    </div>
                    <span className="text-xs font-semibold text-white tabular-nums">27.03.2006</span>
                  </div>

                  <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8.5 w-8.5 items-center justify-center rounded-2xl bg-emerald-500/20 text-emerald-300">
                        <Disc className="h-4 w-4" />
                      </div>
                      <span className="text-xs font-medium text-white/75">Storage Engine</span>
                    </div>
                    <span className="text-xs font-medium text-white/85">100% Offline IndexedDB</span>
                  </div>
                </div>
              </section>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

interface HubRowButtonProps {
  title: string
  subtitle: string
  icon: React.ReactNode
  iconBg: string
  testId?: string
  onClick: () => void
}

function HubRowButton({
  title,
  subtitle,
  icon,
  iconBg,
  testId,
  onClick,
}: HubRowButtonProps) {
  return (
    <button
      type="button"
      data-testid={testId}
      onClick={onClick}
      className="flex w-full items-center gap-3.5 px-4 py-3.5 text-left transition-colors hover:bg-white/[0.04]"
    >
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[14px] shadow-md"
        style={{ background: iconBg }}
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[14px] font-semibold tracking-tight text-white">{title}</p>
        <p className="mt-0.5 truncate text-[11.5px] text-white/58">{subtitle}</p>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-white/40" />
    </button>
  )
}

interface SliderRowProps {
  label: string
  description?: string
  valueLabel: string
  min: number
  max: number
  step: number
  value: number
  testId?: string
  onChange: (value: number) => void
}

function SliderRow({
  label,
  description,
  valueLabel,
  min,
  max,
  step,
  value,
  testId,
  onChange,
}: SliderRowProps) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-white/90">{label}</span>
        <span className="font-semibold text-white tabular-nums">{valueLabel}</span>
      </div>
      {description && (
        <p className="mt-0.5 text-[10.5px] leading-snug text-white/55">{description}</p>
      )}
      <input
        data-testid={testId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="glass-slider mt-0.5"
      />
    </div>
  )
}

interface ToggleRowProps {
  label: string
  subtitle: string
  checked: boolean
  disabled?: boolean
  testId?: string
  onToggle: () => void
}

function ToggleRow({
  label,
  subtitle,
  checked,
  disabled = false,
  testId,
  onToggle,
}: ToggleRowProps) {
  return (
    <div
      className={`flex items-center justify-between gap-3 ${
        disabled ? 'pointer-events-none opacity-50' : ''
      }`}
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold text-white">{label}</p>
        <p className="text-[11px] text-white/60">{subtitle}</p>
      </div>
      <button
        type="button"
        data-testid={testId}
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={onToggle}
        className={`soft-toggle-track relative h-7 w-12 shrink-0 rounded-full p-0.5 transition-colors ${
          checked ? 'bg-sky-400/60' : 'bg-white/[0.13]'
        }`}
      >
        <motion.span
          layout
          transition={{ type: 'spring', stiffness: 460, damping: 32 }}
          className={`block h-6 w-6 rounded-full bg-white shadow-[0_3px_10px_rgba(0,0,0,0.35)] ${
            checked ? 'ml-auto' : 'mr-auto'
          }`}
        />
      </button>
    </div>
  )
}

function SeekbarSwatchPreview({ theme }: { theme: SeekbarTheme }) {
  if (theme === 'waveform-bars') {
    const heights = [5, 8, 12, 7, 13, 10, 6, 11, 14, 8, 6, 9, 5]
    return (
      <div className="flex h-4 w-full items-center gap-[2px]">
        {heights.map((h, i) => (
          <span
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: h,
              background: i <= 6 ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.22)',
            }}
          />
        ))}
      </div>
    )
  }

  if (theme === 'segmented-ticks') {
    return (
      <div className="flex h-4 w-full items-center gap-[2.5px]">
        {Array.from({ length: 12 }, (_, i) => (
          <span
            key={i}
            className="flex-1 rounded-full"
            style={{
              height: i === 6 ? 10 : 6,
              background:
                i < 6
                  ? 'rgba(255,255,255,0.88)'
                  : i === 6
                    ? '#38bdf8'
                    : 'rgba(255,255,255,0.2)',
            }}
          />
        ))}
      </div>
    )
  }

  if (theme === 'vertical-needle') {
    return (
      <div className="relative flex h-4 w-full items-center">
        <div className="h-[2.5px] w-full rounded-full bg-white/18">
          <div className="h-full w-[58%] rounded-full bg-sky-400" />
        </div>
        <span className="absolute left-[58%] h-3.5 w-[3px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_8px_#38bdf8]" />
      </div>
    )
  }

  if (theme === 'neon-ribbon') {
    return (
      <div className="relative flex h-4 w-full items-center">
        <div className="h-[4px] w-full rounded-full bg-white/18">
          <div
            className="h-full w-[62%] rounded-full"
            style={{
              background: 'linear-gradient(90deg, #38bdf8, #a855f7, #ec4899, #fde047)',
            }}
          />
        </div>
        <span className="absolute left-[62%] h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-white shadow-[0_0_10px_#e879f9]" />
      </div>
    )
  }

  if (theme === 'apple-capsule') {
    return (
      <div className="relative flex h-4 w-full items-center">
        <div className="h-[5.5px] w-full overflow-hidden rounded-full bg-white/18">
          <div className="h-full w-[55%] rounded-full bg-white/90" />
        </div>
      </div>
    )
  }

  if (theme === 'minimal-line') {
    return (
      <div className="relative flex h-4 w-full items-center">
        <div className="h-[2px] w-full rounded-full bg-white/18">
          <div className="h-full w-[52%] rounded-full bg-white/90" />
        </div>
        <span className="absolute left-[52%] h-2 w-2 -translate-x-1/2 rounded-full bg-white shadow-[0_0_6px_rgba(255,255,255,0.6)]" />
      </div>
    )
  }

  // liquid-droplet default swatch
  return (
    <div className="relative flex h-4 w-full items-center">
      <div className="h-[4px] w-full rounded-full bg-white/18">
        <div
          className="h-full w-[58%] rounded-full"
          style={{ background: 'linear-gradient(90deg, #38bdf8, #ffffff)' }}
        />
      </div>
      <span className="absolute left-[58%] h-2.5 w-4 -translate-x-1/2 rounded-full bg-white/85 shadow-sm" />
    </div>
  )
}
