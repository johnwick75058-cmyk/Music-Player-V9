import type { AppThemeId } from '../types/music.ts'

export interface AppThemeDefinition {
  id: AppThemeId
  label: string
  tagline: string
  description: string
  accentHex: string
  accentRgb: string
  secondaryHex: string
  secondaryRgb: string
  bgBaseHex: string
  glassTintRgba: string
  pairedIconId: string
}

export const APP_THEMES: AppThemeDefinition[] = [
  {
    id: 'adaptive',
    label: 'Album Adaptive',
    tagline: 'Dynamic Song Color',
    description: 'Colors & atmosphere adapt dynamically to whichever track is playing.',
    accentHex: '#38bdf8',
    accentRgb: '56, 189, 248',
    secondaryHex: '#8b5cf6',
    secondaryRgb: '139, 92, 246',
    bgBaseHex: '#05070d',
    glassTintRgba: 'rgba(255, 255, 255, 0.055)',
    pairedIconId: 'default',
  },
  {
    id: 'rose-kumkum',
    label: 'Rose Kumkum',
    tagline: 'Vermilion & Lotus Silk',
    description: 'Warm kumkum crimson-rose glow with soft blossom highlights.',
    accentHex: '#fb7185',
    accentRgb: '251, 113, 133',
    secondaryHex: '#f43f5e',
    secondaryRgb: '244, 63, 94',
    bgBaseHex: '#12060b',
    glassTintRgba: 'rgba(251, 113, 133, 0.09)',
    pairedIconId: 'KumkumVermilion',
  },
  {
    id: 'crimson-velvet',
    label: 'Crimson Velvet',
    tagline: 'Deep Ruby Studio',
    description: 'Rich midnight burgundy slate & ruby wine highlights app-wide.',
    accentHex: '#f43f5e',
    accentRgb: '244, 63, 94',
    secondaryHex: '#be123c',
    secondaryRgb: '190, 18, 60',
    bgBaseHex: '#0e0408',
    glassTintRgba: 'rgba(244, 63, 94, 0.085)',
    pairedIconId: 'CrimsonVelvet',
  },
  {
    id: 'arctic-pearl',
    label: 'Frost Sky',
    tagline: 'Crystal Cyan Ice',
    description: 'Crisp glacier cobalt & clean cyan highlights over midnight navy.',
    accentHex: '#38bdf8',
    accentRgb: '56, 189, 248',
    secondaryHex: '#0ea5e9',
    secondaryRgb: '14, 165, 233',
    bgBaseHex: '#040a14',
    glassTintRgba: 'rgba(56, 189, 248, 0.085)',
    pairedIconId: 'ArcticCobalt',
  },
  {
    id: 'aurora-emerald',
    label: 'Aurora Emerald',
    tagline: 'Mint & Pine Forest',
    description: 'Calm northern jade & deep emerald forest atmosphere across every screen.',
    accentHex: '#34d399',
    accentRgb: '52, 211, 153',
    secondaryHex: '#10b981',
    secondaryRgb: '16, 185, 129',
    bgBaseHex: '#040e0a',
    glassTintRgba: 'rgba(52, 211, 153, 0.08)',
    pairedIconId: 'EmeraldForest',
  },
  {
    id: 'sunset-amber',
    label: 'Sunset Gold',
    tagline: 'Honeyed Amber Warmth',
    description: 'Golden hour mahogany warmth with sunlit amber & honeyed accents.',
    accentHex: '#fbbf24',
    accentRgb: '251, 191, 36',
    secondaryHex: '#f59e0b',
    secondaryRgb: '245, 158, 11',
    bgBaseHex: '#110a04',
    glassTintRgba: 'rgba(251, 191, 36, 0.08)',
    pairedIconId: 'RoyalHoney',
  },
  {
    id: 'royal-violet',
    label: 'Twilight Violet',
    tagline: 'Cosmic Iris Haze',
    description: 'Dreamy deep plum twilight paired with electric lavender highlights.',
    accentHex: '#c084fc',
    accentRgb: '192, 132, 252',
    secondaryHex: '#8b5cf6',
    secondaryRgb: '139, 92, 246',
    bgBaseHex: '#090614',
    glassTintRgba: 'rgba(192, 132, 252, 0.085)',
    pairedIconId: 'MidnightLavender',
  },
  {
    id: 'midnight-obsidian',
    label: 'Obsidian Slate',
    tagline: 'Minimal Monochrome',
    description: 'Refined dark steel monochrome with cool titanium mist.',
    accentHex: '#cbd5e1',
    accentRgb: '203, 213, 225',
    secondaryHex: '#64748b',
    secondaryRgb: '100, 116, 139',
    bgBaseHex: '#06070a',
    glassTintRgba: 'rgba(203, 213, 225, 0.075)',
    pairedIconId: 'ObsidianGlass',
  },
]

export function getAppThemeDefinition(id: AppThemeId | string | undefined): AppThemeDefinition {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0]
}
