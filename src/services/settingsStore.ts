import type { GlassSettings, PhysicsPreset } from '../types/music.ts'
import { getAppThemeDefinition } from './appThemeService.ts'

const SETTINGS_STORAGE_KEY = 'glasswave.settings.v5'

export const PHYSICS_PRESETS: Record<
  Exclude<PhysicsPreset, 'custom'>,
  { label: string; stiffness: number; damping: number }
> = {
  silky: { label: 'Silky', stiffness: 220, damping: 28 },
  snappy: { label: 'Snappy', stiffness: 420, damping: 34 },
  bouncy: { label: 'Bouncy', stiffness: 340, damping: 17 },
}

export const DEFAULT_GLASS_SETTINGS: GlassSettings = {
  appTheme: 'adaptive',
  syncThemeWithIcon: false,
  interfaceMode: 'standard',
  carouselGesture: 'swipe',
  oledPureBlack: false,
  showCoverGlow: true,
  showMiniWaveform: true,
  compactPlayer: false,
  lyricsEnabled: true,
  noGlass: false,
  hapticsEnabled: true,
  hapticTrackSwitch: true,
  hapticButtons: true,
  hapticForceStrength: 'heavy',
  seekbarTheme: 'liquid-droplet',
  seekbarHeight: 4.5,
  seekbarGlow: true,
  seekbarShimmer: true,
  seekbarScrubScale: 1.25,
  seekbarShowTooltip: true,
  glassBlur: 36,
  glassTint: 9,
  glassBorderOpacity: 3,
  cornerFeather: 72,
  glassSaturation: 185,
  glassBrightness: 102,
  glassInnerGlow: 6,
  livingReflectionsEnabled: true,
  livingReflectionsIntensity: 85,
  ambientGlowBlur: 65,
  ambientGlowBrightness: 85,
  rackFocusSideBlur: 14,
  sideCoverScale: 0.86,
  snapDurationMs: 420,
  coverTiltDeg: 6,
  pausedCoverScale: 0.88,
  pressBounceScale: 0.93,
  ambientDriftSeconds: 18,
  physicsPreset: 'silky',
  springStiffness: 220,
  springDamping: 28,
  bgCrossfadeMs: 650,
  elasticPillStretch: true,
  nowPlayingFloat: false,
}

const STOP_FLOAT_MIGRATION_KEY = 'glasswave.fix.stopFloat.v1'

export function loadSettings(): GlassSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_GLASS_SETTINGS }
    const parsed = JSON.parse(raw) as Partial<GlassSettings>
    const merged: GlassSettings = {
      ...DEFAULT_GLASS_SETTINGS,
      ...parsed,
    }
    if (!localStorage.getItem(STOP_FLOAT_MIGRATION_KEY)) {
      merged.nowPlayingFloat = false
      localStorage.setItem(STOP_FLOAT_MIGRATION_KEY, '1')
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(merged))
    }
    return merged
  } catch {
    return { ...DEFAULT_GLASS_SETTINGS }
  }
}

export function saveSettings(settings: GlassSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
  } catch {
    // Ignore storage quota errors in private mode
  }
}

type SettingsListener = (settings: GlassSettings) => void
const settingsListeners = new Set<SettingsListener>()
let latestAppliedSettings: GlassSettings = { ...DEFAULT_GLASS_SETTINGS }

export function getLatestSettings(): GlassSettings {
  return latestAppliedSettings
}

export function subscribeSettings(listener: SettingsListener): () => void {
  settingsListeners.add(listener)
  return () => {
    settingsListeners.delete(listener)
  }
}

export function applySettingsToCssVars(settings: GlassSettings): void {
  latestAppliedSettings = settings
  for (const listener of settingsListeners) {
    listener(settings)
  }
  const docEl = document.documentElement
  const root = docEl.style

  const themeDef = getAppThemeDefinition(settings.appTheme)
  docEl.setAttribute('data-app-theme', themeDef.id)
  docEl.setAttribute('data-interface-mode', settings.interfaceMode)
  docEl.setAttribute('data-oled-black', settings.oledPureBlack ? 'true' : 'false')
  docEl.setAttribute('data-no-glass', settings.noGlass ? 'true' : 'false')

  root.setProperty('--app-accent-hex', themeDef.accentHex)
  root.setProperty('--app-accent-rgb', themeDef.accentRgb)
  root.setProperty('--app-secondary-rgb', themeDef.secondaryRgb)
  root.setProperty('--app-bg-base', themeDef.bgBaseHex)
  root.setProperty('--app-glass-tint', themeDef.glassTintRgba)

  root.setProperty('--glass-blur', '22px')
  root.setProperty('--glass-tint', '0.055')
  root.setProperty('--glass-border-alpha', '0.03')
  const feather = Math.max(0, Math.min(100, settings.cornerFeather))
  if (feather <= 4) {
    root.setProperty('--feather-size', '165%')
    root.setProperty('--feather-core', '100%')
    root.setProperty('--feather-mid', '100%')
    root.setProperty('--feather-edge-alpha', '1')
  } else {
    // Keep outer perimeter fade inside box edges & corners so no rectangular cutoff appears
    const edgeSize = (103 - feather * 0.08).toFixed(1)
    root.setProperty('--feather-size', `${edgeSize}%`)
    root.setProperty('--feather-core', `${Math.round(86 - feather * 0.34)}%`)
    root.setProperty('--feather-mid', `${Math.round(97 - feather * 0.17)}%`)
    root.setProperty('--feather-edge-alpha', '0')
  }
  root.setProperty('--glass-saturate', '145%')
  root.setProperty('--glass-brightness', '1.03')
  root.setProperty('--glass-inner-glow', '0.03')
  root.setProperty('--press-scale', settings.pressBounceScale.toFixed(2))
  root.setProperty('--ambient-drift-a', `${Math.max(8, settings.ambientDriftSeconds - 2)}s`)
  root.setProperty('--ambient-drift-b', `${settings.ambientDriftSeconds + 1}s`)
  root.setProperty('--ambient-drift-c', `${settings.ambientDriftSeconds + 4}s`)
  root.setProperty('--glass-reflection', '0')
  root.setProperty('--ambient-blur', `${settings.ambientGlowBlur}px`)
  root.setProperty('--ambient-brightness', (settings.ambientGlowBrightness / 100).toFixed(3))
  root.setProperty('--bg-crossfade-ms', `${settings.bgCrossfadeMs}ms`)
}

export function getSpringTransition(settings: GlassSettings) {
  const preset =
    settings.physicsPreset === 'custom'
      ? { stiffness: settings.springStiffness, damping: settings.springDamping }
      : PHYSICS_PRESETS[settings.physicsPreset]

  return {
    type: 'spring' as const,
    stiffness: preset.stiffness,
    damping: preset.damping,
    mass: 0.9,
  }
}
