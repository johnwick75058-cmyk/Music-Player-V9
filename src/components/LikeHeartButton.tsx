import type { MouseEvent } from 'react'
import { motion } from 'framer-motion'
import { Heart } from 'lucide-react'

interface LikeHeartButtonProps {
  liked: boolean
  onToggle: (e: MouseEvent<HTMLButtonElement>) => void
  size?: 'xs' | 'sm' | 'md' | 'lg'
  surface?: 'glass' | 'dark' | 'matte'
  testId?: string
  ariaLabel?: string
  className?: string
}

const SIZE_CLASSES: Record<NonNullable<LikeHeartButtonProps['size']>, string> = {
  xs: 'h-7 w-7',
  sm: 'h-8.5 w-8.5',
  md: 'h-9.5 w-9.5',
  lg: 'h-10.5 w-10.5',
}

const ICON_CLASSES: Record<NonNullable<LikeHeartButtonProps['size']>, string> = {
  xs: 'h-3.5 w-3.5',
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-4.5 w-4.5',
}

/**
 * Tactile Like (Heart) toggle button that glows vibrant crimson red when liked.
 */
export function LikeHeartButton({
  liked,
  onToggle,
  size = 'md',
  surface = 'dark',
  testId = 'player-like-btn',
  ariaLabel,
  className = '',
}: LikeHeartButtonProps) {
  const unlikedSurfaceClass =
    surface === 'glass'
      ? 'liquid-glass-nav-shell text-white/80 hover:text-white'
      : surface === 'matte'
        ? 'soft-matte-btn text-white/82 hover:text-white'
        : 'liquid-glass-dark-capsule text-white/78 hover:text-white'

  return (
    <motion.button
      type="button"
      data-testid={testId}
      aria-label={ariaLabel ?? (liked ? 'Unlike song' : 'Like song')}
      aria-pressed={liked}
      whileTap={{ scale: 0.8 }}
      animate={{ scale: liked ? 1.04 : 1 }}
      transition={{ type: 'spring', stiffness: 460, damping: 24 }}
      onClick={onToggle}
      className={`press-spring relative flex shrink-0 items-center justify-center rounded-full focus:outline-none ${SIZE_CLASSES[size]} ${
        liked ? 'text-[#ff2d55]' : unlikedSurfaceClass
      } ${className}`}
      style={
        liked
          ? {
              background:
                'radial-gradient(circle at 50% 42%, rgba(255, 45, 85, 0.36) 0%, rgba(239, 30, 66, 0.18) 70%, rgba(190, 14, 48, 0.12) 100%)',
              border: '1px solid rgba(255, 88, 120, 0.58)',
              boxShadow:
                '0 0 22px rgba(255, 45, 85, 0.62), 0 0 8px rgba(255, 45, 85, 0.42), inset 0 1px 1px rgba(255, 224, 232, 0.42)',
            }
          : undefined
      }
    >
      <Heart
        className={`${ICON_CLASSES[size]} transition-colors duration-200 ${
          liked ? 'heart-liked-icon fill-[#ff2d55] text-[#ff3b5c]' : ''
        }`}
        strokeWidth={liked ? 2 : 1.9}
      />
    </motion.button>
  )
}

interface LikedQueuePillProps {
  likedOnlyMode: boolean
  likedCount: number
  onToggle: () => void
  compact?: boolean
  surface?: 'glass' | 'matte'
}

/**
 * Compact header toggle letting the user lock Player playback exclusively to Liked Songs.
 */
export function LikedQueuePill({
  likedOnlyMode,
  likedCount,
  onToggle,
  compact = false,
  surface = 'glass',
}: LikedQueuePillProps) {
  if (likedCount === 0 && !likedOnlyMode) return null

  return (
    <motion.button
      type="button"
      data-testid="player-liked-only-btn"
      aria-label={likedOnlyMode ? 'Playing liked songs only — tap for all songs' : 'Play only liked songs'}
      aria-pressed={likedOnlyMode}
      whileTap={{ scale: 0.93 }}
      onClick={(e) => {
        e.stopPropagation()
        onToggle()
      }}
      className={`press-spring pointer-events-auto relative flex shrink-0 items-center gap-1 rounded-full font-semibold transition-all ${
        compact ? 'px-2.5 py-1 text-[10px]' : 'px-3 py-1 text-[10.5px]'
      } ${
        likedOnlyMode
          ? 'text-white'
          : surface === 'matte'
            ? 'soft-matte-btn text-white/82 hover:text-white'
            : 'liquid-glass-dark-capsule text-white/82 hover:text-white'
      }`}
      style={
        likedOnlyMode
          ? {
              background:
                'linear-gradient(135deg, rgba(255, 45, 85, 0.42) 0%, rgba(220, 24, 62, 0.24) 100%)',
              border: '1px solid rgba(255, 96, 128, 0.62)',
              boxShadow:
                '0 0 18px rgba(255, 45, 85, 0.5), inset 0 1px 1px rgba(255, 224, 232, 0.36)',
            }
          : undefined
      }
    >
      <Heart
        className={`h-3 w-3 ${
          likedOnlyMode ? 'heart-liked-icon fill-[#ff2d55] text-[#ff3b5c]' : 'text-[#ff5c7c]'
        }`}
        strokeWidth={2.2}
      />
      <span>{likedOnlyMode ? `Liked Only · ${likedCount}` : `Liked · ${likedCount}`}</span>
    </motion.button>
  )
}
