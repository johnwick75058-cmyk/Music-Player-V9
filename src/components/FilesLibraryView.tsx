import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Disc3, Heart, Info, Play, Plus, Search, Shuffle, Trash2, X } from 'lucide-react'
import type { TrackRecord } from '../types/music.ts'
import { formatFileSizeMb, formatTime, hexToRgbTriplet } from '../utils/format.ts'
import { LikeHeartButton } from './LikeHeartButton.tsx'
import { MiniWaveform } from './MiniWaveform.tsx'

type FilesSectionTab = 'all' | 'liked'
let rememberedFilesTab: FilesSectionTab = 'all'
const rememberedFilesScroll: Partial<Record<FilesSectionTab, number>> = {}

const SECTION_PANE_VARIANTS = {
  enter: (dir: number) => ({
    opacity: 0,
    x: dir * 16,
    y: 4,
  }),
  center: {
    opacity: 1,
    x: 0,
    y: 0,
  },
  exit: (dir: number) => ({
    opacity: 0,
    x: dir * -12,
    y: -2,
  }),
}

const APPLE_EASE = [0.22, 1, 0.36, 1] as const

interface FilesLibraryViewProps {
  tracks: TrackRecord[]
  activeTrackId: string | null
  isPlaying: boolean
  likedOnlyMode: boolean
  showMiniWaveform: boolean
  isImporting: boolean
  importProgressText: string | null
  onImportFiles: () => void
  onPlayTrack: (track: TrackRecord, scope: 'all' | 'liked') => void
  onPlayLikedCollection: (shuffleMode: boolean) => void
  onToggleLike: (trackId: string) => void
  onOpenInfo: (track: TrackRecord) => void
  onDeleteTrack: (track: TrackRecord) => void
}

export function FilesLibraryView({
  tracks,
  activeTrackId,
  isPlaying,
  likedOnlyMode,
  showMiniWaveform,
  isImporting,
  importProgressText,
  onImportFiles,
  onPlayTrack,
  onPlayLikedCollection,
  onToggleLike,
  onOpenInfo,
  onDeleteTrack,
}: FilesLibraryViewProps) {
  const [query, setQuery] = useState('')
  const [viewTab, setViewTab] = useState<FilesSectionTab>(() => rememberedFilesTab)
  const [tabDirection, setTabDirection] = useState<number>(1)
  const scrollRef = useRef<HTMLDivElement>(null)
  const isSwappingRef = useRef(false)

  const likedTracks = useMemo(() => tracks.filter((t) => Boolean(t.liked)), [tracks])
  const scopedTracks = useMemo(
    () => (viewTab === 'liked' ? likedTracks : tracks),
    [viewTab, likedTracks, tracks],
  )

  useLayoutEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = rememberedFilesScroll[viewTab] ?? 0
    }
  }, [viewTab])

  const selectViewTab = (next: FilesSectionTab) => {
    if (next === viewTab) return
    if (scrollRef.current) {
      rememberedFilesScroll[viewTab] = scrollRef.current.scrollTop
    }
    isSwappingRef.current = true
    setTabDirection(next === 'liked' ? 1 : -1)
    rememberedFilesTab = next
    setViewTab(next)
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return scopedTracks.map((track, index) => ({ track, index }))
    return scopedTracks
      .map((track, index) => ({ track, index }))
      .filter(
        ({ track }) =>
          track.title.toLowerCase().includes(q) ||
          track.artist.toLowerCase().includes(q) ||
          track.album.toLowerCase().includes(q) ||
          track.fileName.toLowerCase().includes(q),
      )
  }, [scopedTracks, query])

  const totals = useMemo(() => {
    let duration = 0
    let bytes = 0
    for (const t of scopedTracks) {
      duration += t.duration || 0
      bytes += t.fileSize || 0
    }
    return { duration, bytes }
  }, [scopedTracks])

  return (
    <div
      ref={scrollRef}
      onScroll={() => {
        if (!isSwappingRef.current && scrollRef.current) {
          rememberedFilesScroll[viewTab] = scrollRef.current.scrollTop
        }
      }}
      className="no-scrollbar relative z-10 h-full w-full overflow-y-auto"
      style={{
        paddingTop: 'max(18px, env(safe-area-inset-top))',
        paddingBottom: 'calc(var(--bottom-nav-clearance) + 12px)',
        paddingLeft: 'max(16px, env(safe-area-inset-left))',
        paddingRight: 'max(16px, var(--right-nav-clearance))',
      }}
    >
      <div className="mx-auto flex w-full max-w-[620px] flex-col gap-3.5">
        {/* Header with Apple Liquid Glass "+" Import Circle matching Bottom Nav Orb */}
        <div className="flex items-center justify-between px-1">
          <div>
            <h1 className="text-[22px] font-bold tracking-tight text-white">
              {viewTab === 'liked' ? 'Liked Songs' : 'Offline Files'}
            </h1>
            <p className="text-xs text-white/62 tabular-nums">
              {isImporting
                ? importProgressText || 'Importing audio files...'
                : `${scopedTracks.length} ${scopedTracks.length === 1 ? 'track' : 'tracks'}${
                    scopedTracks.length > 0
                      ? ` · ${formatTime(totals.duration)} · ${formatFileSizeMb(totals.bytes)}`
                      : ''
                  }`}
            </p>
          </div>

          <motion.button
            type="button"
            data-testid="import-files-btn"
            aria-label="Import songs from Files"
            disabled={isImporting}
            whileTap={{ scale: 0.91 }}
            onClick={onImportFiles}
            className="liquid-glass-nav-shell relative flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-full focus:outline-none disabled:opacity-60"
          >
            <span
              aria-hidden="true"
              className="liquid-glass-active-lens pointer-events-none absolute inset-[3.5px] rounded-full opacity-55"
            />
            <Plus
              className={`relative z-10 h-[21px] w-[21px] text-white drop-shadow-[0_0_8px_rgba(255,255,255,0.45)] transition-transform ${
                isImporting ? 'animate-spin' : ''
              }`}
              strokeWidth={2.2}
            />
          </motion.button>
        </div>

        {/* Liquid Glass Library Section Switcher: All Songs vs Liked Songs */}
        <div className="liquid-glass-nav-shell grid grid-cols-2 gap-1 rounded-full p-1">
          <button
            type="button"
            data-testid="files-tab-all"
            onClick={() => selectViewTab('all')}
            className={`press-spring relative flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-colors duration-200 ${
              viewTab === 'all' ? 'text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            {viewTab === 'all' && (
              <motion.span
                layoutId="files-segment-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                aria-hidden="true"
                className="liquid-glass-active-lens pointer-events-none absolute inset-0 rounded-full shadow-sm"
              />
            )}
            <span className="relative z-10">All Songs</span>
            <span className="relative z-10 rounded-full bg-white/10 px-1.5 py-[1px] text-[10px] tabular-nums text-white/75">
              {tracks.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="files-tab-liked"
            onClick={() => selectViewTab('liked')}
            className={`press-spring relative flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-colors duration-200 ${
              viewTab === 'liked' ? 'text-white' : 'text-white/65 hover:text-white'
            }`}
          >
            {viewTab === 'liked' && (
              <motion.span
                layoutId="files-segment-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                aria-hidden="true"
                className="liquid-glass-active-lens pointer-events-none absolute inset-0 rounded-full shadow-sm"
              />
            )}
            <Heart
              className={`relative z-10 h-3.5 w-3.5 transition-all duration-200 ${
                likedTracks.length > 0
                  ? 'fill-[#ff2d55] text-[#ff3b5c] drop-shadow-[0_0_8px_rgba(255,45,85,0.85)]'
                  : 'text-white/65'
              }`}
              strokeWidth={2.1}
            />
            <span className="relative z-10">Liked Songs</span>
            <span
              className={`relative z-10 rounded-full px-1.5 py-[1px] text-[10px] tabular-nums ${
                likedTracks.length > 0
                  ? 'bg-[#ff2d55]/25 text-rose-200'
                  : 'bg-white/10 text-white/70'
              }`}
            >
              {likedTracks.length}
            </span>
          </button>
        </div>

        <AnimatePresence
          mode="wait"
          initial={false}
          custom={tabDirection}
          onExitComplete={() => {
            isSwappingRef.current = false
            if (scrollRef.current) {
              scrollRef.current.scrollTop = rememberedFilesScroll[viewTab] ?? 0
            }
          }}
        >
          <motion.div
            key={viewTab}
            custom={tabDirection}
            variants={SECTION_PANE_VARIANTS}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ duration: 0.24, ease: APPLE_EASE }}
            onAnimationComplete={() => {
              isSwappingRef.current = false
            }}
            className="flex flex-col gap-3.5 will-change-[transform,opacity]"
          >
            {/* Liked Songs Playback Banner */}
            {viewTab === 'liked' && likedTracks.length > 0 && (
              <div
                className="liquid-glass relative overflow-hidden rounded-[22px] p-3.5"
                style={{
                  border: '1px solid rgba(255, 72, 108, 0.28)',
                  background:
                    'linear-gradient(135deg, rgba(255, 45, 85, 0.14) 0%, rgba(24, 14, 20, 0.45) 100%)',
                }}
              >
                <div className="relative z-10 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Heart className="heart-liked-icon h-4 w-4 shrink-0 fill-[#ff2d55] text-[#ff3b5c]" />
                      <p className="truncate text-xs font-semibold text-white">
                        {likedOnlyMode ? 'Playing Liked Songs Only' : 'Liked Collection'}
                      </p>
                    </div>
                    <p className="mt-0.5 text-[11px] text-white/65">
                      Tap any liked song below to play only liked songs.
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      data-testid="play-liked-btn"
                      onClick={() => onPlayLikedCollection(false)}
                      className="press-spring flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold text-white"
                      style={{
                        background:
                          'linear-gradient(135deg, rgba(255, 45, 85, 0.85) 0%, rgba(220, 20, 60, 0.72) 100%)',
                        boxShadow:
                          '0 0 18px rgba(255, 45, 85, 0.45), inset 0 1px 1px rgba(255,255,255,0.38)',
                      }}
                    >
                      <Play className="h-3 w-3 fill-white" />
                      <span>Play</span>
                    </button>
                    <button
                      type="button"
                      data-testid="shuffle-liked-btn"
                      onClick={() => onPlayLikedCollection(true)}
                      aria-label="Shuffle liked songs"
                      className="liquid-glass-dark-capsule press-spring flex h-8 w-8 items-center justify-center rounded-full text-white/88 hover:text-white"
                    >
                      <Shuffle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Search Input */}
            {scopedTracks.length > 0 && (
              <div className="liquid-glass relative flex items-center gap-2 overflow-hidden rounded-full px-3.5 py-2.5">
                <Search className="relative z-10 h-4 w-4 shrink-0 text-white/60" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter library by song, artist, file..."
                  className="relative z-10 w-full bg-transparent text-xs text-white placeholder:text-white/45 focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="press-spring relative z-10 rounded-full p-0.5 text-white/65 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {/* Premium Grouped Inset Library List */}
            {filtered.length === 0 ? (
              <div className="liquid-glass relative overflow-hidden rounded-[24px] px-4 py-8 text-center">
                {viewTab === 'liked' && tracks.length > 0 && !query.trim() ? (
                  <div className="relative z-10 flex flex-col items-center gap-2.5">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/55">
                      <Heart className="h-5 w-5" />
                    </div>
                    <p className="text-xs font-medium text-white/75">
                      No liked songs yet. Tap the heart on the Player or any track to build your Liked Songs queue.
                    </p>
                    <button
                      type="button"
                      onClick={() => selectViewTab('all')}
                      className="liquid-glass-interactive press-spring rounded-full px-4 py-1.5 text-[11px] font-semibold text-white"
                    >
                      Browse All Songs
                    </button>
                  </div>
                ) : (
                  <p className="relative z-10 text-xs text-white/65">
                    {tracks.length === 0
                      ? 'No local audio tracks yet. Tap the + button above to import songs from Files.'
                      : 'No tracks match your filter.'}
                  </p>
                )}
              </div>
            ) : (
              <div className="liquid-glass relative overflow-hidden rounded-[24px]">
                <div className="relative z-10 divide-y divide-white/[0.07]">
                  <AnimatePresence initial={false}>
                    {filtered.map(({ track, index }) => {
                      const isCurrent = track.id === activeTrackId
                      const accentRgb = hexToRgbTriplet(track.accentColor)
                      const formatBadge = track.formatLabel.split('·')[0].trim()

                      return (
                        <motion.div
                          key={track.id}
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, height: 0, paddingTop: 0, paddingBottom: 0 }}
                          transition={{ duration: 0.22, ease: APPLE_EASE }}
                          onClick={() => onPlayTrack(track, viewTab)}
                          className="group relative flex cursor-pointer items-center gap-2.5 overflow-hidden px-3 py-3 transition-colors active:bg-white/[0.06] hover:bg-white/[0.035]"
                      style={
                        isCurrent
                          ? {
                              background: `linear-gradient(90deg, rgba(${accentRgb}, 0.16) 0%, rgba(${accentRgb}, 0.04) 70%, transparent 100%)`,
                            }
                          : undefined
                      }
                    >
                      {/* Active accent edge indicator */}
                      {isCurrent && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 top-1/2 h-8 w-[3px] -translate-y-1/2 rounded-r-full"
                          style={{
                            backgroundColor: track.accentColor,
                            boxShadow: `0 0 10px rgba(${accentRgb}, 0.8)`,
                          }}
                        />
                      )}

                      {/* Crisp 52x52 Album Artwork Thumbnail */}
                      <div
                        className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[16px] bg-white/10"
                        style={{
                          boxShadow: isCurrent
                            ? `0 6px 18px rgba(${accentRgb}, 0.35)`
                            : '0 4px 12px rgba(0, 0, 0, 0.32)',
                        }}
                      >
                        {track.coverDataUrl ? (
                          <img
                            src={track.coverDataUrl}
                            alt={track.title}
                            draggable={false}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-white/10">
                            <Disc3 className="h-5 w-5 text-white/70" />
                          </div>
                        )}
                        {isCurrent && showMiniWaveform && (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                            <MiniWaveform isPlaying={isPlaying} />
                          </div>
                        )}
                      </div>

                      {/* Clean 2-Line Apple Editorial Metadata */}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p
                            className={`truncate text-[14.5px] font-semibold tracking-tight ${
                              isCurrent ? 'text-white' : 'text-white/95'
                            }`}
                          >
                            {track.title}
                          </p>
                          <span className="shrink-0 rounded-full bg-white/[0.08] px-2 py-[1.5px] text-[9px] font-semibold uppercase tracking-wider text-white/62">
                            {formatBadge}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[12px] font-medium text-white/65">
                          {track.artist}
                          <span className="mx-1 text-white/35">·</span>
                          <span className="text-white/48">{track.album}</span>
                        </p>
                      </div>

                      {/* Right Accessory Cluster: Duration + Like Heart + Info + Delete */}
                      <div className="flex shrink-0 items-center gap-1">
                        <span className="mr-0.5 hidden text-[11px] font-medium text-white/50 tabular-nums sm:inline">
                          {formatTime(track.duration)}
                        </span>

                        <LikeHeartButton
                          liked={Boolean(track.liked)}
                          size="sm"
                          surface="dark"
                          testId={`track-like-btn-${index}`}
                          ariaLabel={track.liked ? `Unlike ${track.title}` : `Like ${track.title}`}
                          onToggle={(e) => {
                            e.stopPropagation()
                            onToggleLike(track.id)
                          }}
                        />

                        <button
                          type="button"
                          data-testid={`track-info-btn-${index}`}
                          aria-label={`Track info for ${track.title}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onOpenInfo(track)
                          }}
                          className="liquid-glass-dark-capsule press-spring flex h-8.5 w-8.5 items-center justify-center rounded-full text-white/80 hover:text-white"
                        >
                          <Info className="h-3.5 w-3.5" />
                        </button>

                        <button
                          type="button"
                          data-testid={`track-delete-btn-${index}`}
                          aria-label={`Delete ${track.title}`}
                          onClick={(e) => {
                            e.stopPropagation()
                            onDeleteTrack(track)
                          }}
                          className="press-spring flex h-8 w-8 items-center justify-center rounded-full text-white/45 hover:bg-rose-500/22 hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </motion.div>
                  )
                })}
              </AnimatePresence>
            </div>
          </div>
        )}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  )
}
