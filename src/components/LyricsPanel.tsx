import { useEffect, useMemo, useRef, useState } from 'react'
import { FileUp, MessageSquareQuote, Pencil, RotateCcw, Sparkles, X } from 'lucide-react'
import { audioEngine, type AudioProgressSnapshot } from '../services/audioEngine.ts'
import { getDemoLyricsById } from '../services/demoTracks.ts'
import { triggerButtonHaptic, triggerSelectionTickHaptic } from '../services/hapticsService.ts'
import type { TrackRecord } from '../types/music.ts'
import { findActiveLyricIndex, parseLyrics } from '../utils/lyrics.ts'

interface LyricsPanelProps {
  track: TrackRecord
  duration: number
  onSeek: (seconds: number) => void
  onSaveLyrics: (trackId: string, lyrics: string | null) => Promise<void>
  onClose: () => void
  variant?: 'glass' | 'matte'
  accentColor?: string
}

export function LyricsPanel({
  track,
  duration,
  onSeek,
  onSaveLyrics,
  onClose,
  variant = 'glass',
  accentColor,
}: LyricsPanelProps) {
  const effectiveLyrics = useMemo(() => {
    if (track.lyrics && track.lyrics.trim().length > 0) return track.lyrics
    return track.isDemo ? getDemoLyricsById(track.id) : null
  }, [track.id, track.isDemo, track.lyrics])

  const [progress, setProgress] = useState<AudioProgressSnapshot>(() =>
    audioEngine.getProgressSnapshot(),
  )
  const [isEditing, setIsEditing] = useState(false)
  const [draftText, setDraftText] = useState(effectiveLyrics ?? '')
  const [isSaving, setIsSaving] = useState(false)
  const [manualScrollPaused, setManualScrollPaused] = useState(false)

  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const lineRefsMap = useRef<Map<number, HTMLButtonElement>>(new Map())
  const manualScrollTimerRef = useRef<number | null>(null)
  const lrcInputRef = useRef<HTMLInputElement>(null)
  const lastScrolledIdxRef = useRef<number>(-1)

  useEffect(() => audioEngine.subscribeProgress(setProgress), [])

  useEffect(() => {
    setDraftText(effectiveLyrics ?? '')
    setIsEditing(false)
    setManualScrollPaused(false)
    lastScrolledIdxRef.current = -1
  }, [track.id, effectiveLyrics])

  const effDuration = progress.duration > 0 ? progress.duration : duration || track.duration
  const parsed = useMemo(
    () => parseLyrics(effectiveLyrics, effDuration),
    [effectiveLyrics, effDuration],
  )

  const activeIdx = useMemo(() => {
    if (parsed.lines.length === 0) return -1
    const found = findActiveLyricIndex(parsed.lines, progress.currentTime)
    return found >= 0 ? found : 0
  }, [parsed.lines, progress.currentTime])

  // Smooth Apple Music auto-centering on active lyric line
  useEffect(() => {
    if (isEditing || manualScrollPaused || activeIdx < 0) return
    if (lastScrolledIdxRef.current === activeIdx) return
    const container = scrollContainerRef.current
    const lineEl = lineRefsMap.current.get(activeIdx)
    if (!container || !lineEl) return

    lastScrolledIdxRef.current = activeIdx
    const targetTop =
      lineEl.offsetTop - container.clientHeight * 0.42 + lineEl.clientHeight * 0.5
    container.scrollTo({
      top: Math.max(0, targetTop),
      behavior: 'smooth',
    })
  }, [activeIdx, isEditing, manualScrollPaused])

  useEffect(() => {
    return () => {
      if (manualScrollTimerRef.current !== null) {
        window.clearTimeout(manualScrollTimerRef.current)
      }
    }
  }, [])

  const handleManualScroll = () => {
    if (isEditing || parsed.lines.length === 0) return
    setManualScrollPaused(true)
    if (manualScrollTimerRef.current !== null) {
      window.clearTimeout(manualScrollTimerRef.current)
    }
    manualScrollTimerRef.current = window.setTimeout(() => {
      manualScrollTimerRef.current = null
      lastScrolledIdxRef.current = -1
      setManualScrollPaused(false)
    }, 3600)
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const cleaned = draftText.trim()
      await onSaveLyrics(track.id, cleaned.length > 0 ? cleaned : null)
      setIsEditing(false)
    } finally {
      setIsSaving(false)
    }
  }

  const handleImportLrcFile = async (file: File | undefined) => {
    if (!file) return
    try {
      const text = await file.text()
      const cleaned = text.trim()
      if (!cleaned) return
      await onSaveLyrics(track.id, cleaned)
      setDraftText(cleaned)
      setIsEditing(false)
    } finally {
      if (lrcInputRef.current) {
        lrcInputRef.current.value = ''
      }
    }
  }

  const surfaceClass =
    variant === 'matte'
      ? 'rounded-[30px] bg-white/[0.045]'
      : 'liquid-glass rounded-[32px]'

  const pillBtnClass =
    variant === 'matte'
      ? 'soft-matte-btn rounded-full'
      : 'liquid-glass-dark-capsule press-spring rounded-full'

  return (
    <div
      data-testid="lyrics-panel"
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      className={`${surfaceClass} relative flex h-full w-full flex-col overflow-hidden`}
    >
      <input
        ref={lrcInputRef}
        type="file"
        accept=".lrc,.txt,text/plain"
        className="hidden"
        onChange={(e) => void handleImportLrcFile(e.target.files?.[0])}
      />

      {/* Minimal Header Toolbar */}
      <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 px-4 pt-3.5 pb-1">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className="h-2 w-2 shrink-0 rounded-full"
            style={{
              backgroundColor:
                parsed.lines.length > 0 ? (accentColor || track.accentColor || '#38bdf8') : 'rgba(255,255,255,0.35)',
              boxShadow:
                parsed.lines.length > 0
                  ? `0 0 10px ${accentColor || track.accentColor || '#38bdf8'}`
                  : undefined,
            }}
          />
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/75">
            {parsed.isSynced
              ? 'Synced Lyrics'
              : parsed.isAutoTimed
                ? 'Lyrics · Auto-Scroll'
                : 'Lyrics'}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => lrcInputRef.current?.click()}
            aria-label="Import .lrc lyrics file"
            className={`${pillBtnClass} flex h-7.5 items-center gap-1 px-2.5 text-[10.5px] font-semibold text-white/85 hover:text-white`}
          >
            <FileUp className="h-3 w-3" />
            <span>.LRC</span>
          </button>

          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            aria-label={isEditing ? 'Cancel lyrics edit' : 'Edit or paste lyrics'}
            className={`${pillBtnClass} flex h-7.5 w-7.5 items-center justify-center text-white/85 hover:text-white`}
          >
            <Pencil className="h-3 w-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              triggerButtonHaptic()
              onClose()
            }}
            aria-label="Hide lyrics"
            className={`${pillBtnClass} flex h-7.5 w-7.5 items-center justify-center text-white/85 hover:text-white`}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Body: Edit Form / Synced Scroll Stage / Clean Empty Prompt */}
      {isEditing ? (
        <div className="relative z-10 flex flex-1 flex-col gap-2.5 p-4 pt-2">
          <textarea
            data-testid="lyrics-editor-textarea"
            value={draftText}
            onChange={(e) => setDraftText(e.target.value)}
            placeholder={'[00:05.00] First synced line\n[00:10.50] Second synced line\n\nOr paste plain lyrics lines without timestamps...'}
            className="w-full flex-1 resize-none rounded-2xl bg-black/25 p-3 text-xs leading-relaxed text-white placeholder:text-white/40 focus:outline-none"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleSave()}
              className="liquid-glass-interactive press-spring flex flex-1 items-center justify-center rounded-full py-2.5 text-xs font-semibold text-white"
            >
              {isSaving ? 'Saving...' : 'Save Lyrics Offline'}
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftText(effectiveLyrics ?? '')
                setIsEditing(false)
              }}
              className={`${pillBtnClass} px-4 py-2.5 text-xs font-medium text-white/80`}
            >
              Cancel
            </button>
          </div>
        </div>
      ) : parsed.lines.length === 0 ? (
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-white/[0.08] text-white/70">
            <MessageSquareQuote className="h-5 w-5" />
          </div>
          <p className="text-sm font-semibold text-white">No Lyrics Found</p>
          <p className="mt-1 max-w-[230px] text-[11.5px] leading-relaxed text-white/60">
            Load an offline <span className="font-semibold text-white/80">.lrc</span> file or paste
            lyrics to view synced verses here.
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => lrcInputRef.current?.click()}
              className="liquid-glass-interactive press-spring flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold text-white"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Import .lrc</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(true)}
              className={`${pillBtnClass} flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white/90`}
            >
              <Sparkles className="h-3.5 w-3.5 text-sky-300" />
              <span>Paste Lyrics</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="relative flex-1 overflow-hidden">
          <div
            ref={scrollContainerRef}
            onScroll={handleManualScroll}
            onWheel={handleManualScroll}
            onTouchMove={handleManualScroll}
            className="no-scrollbar h-full w-full overflow-y-auto px-5"
            style={{
              WebkitMaskImage:
                'linear-gradient(180deg, transparent 0%, #000 15%, #000 83%, transparent 100%)',
              maskImage:
                'linear-gradient(180deg, transparent 0%, #000 15%, #000 83%, transparent 100%)',
            }}
          >
            <div className="flex flex-col gap-3.5 py-[38%]">
              {parsed.lines.map((line, i) => {
                const isActive = i === activeIdx
                const dist = Math.abs(i - activeIdx)
                const toneClass = isActive
                  ? 'text-white opacity-100 scale-100 font-bold'
                  : dist === 1
                    ? 'text-white/62 scale-[0.97] font-semibold'
                    : i < activeIdx
                      ? 'text-white/30 scale-[0.95] font-semibold'
                      : 'text-white/40 scale-[0.95] font-semibold'

                return (
                  <button
                    key={`${i}-${line.time}`}
                    ref={(el) => {
                      if (el) lineRefsMap.current.set(i, el)
                      else lineRefsMap.current.delete(i)
                    }}
                    type="button"
                    data-testid={`lyric-line-${i}`}
                    onClick={() => {
                      triggerSelectionTickHaptic()
                      setManualScrollPaused(false)
                      lastScrolledIdxRef.current = -1
                      onSeek(line.time)
                    }}
                    style={{
                      transformOrigin: '0% 50%',
                      ...(isActive
                        ? { textShadow: '0 2px 18px rgba(255,255,255,0.26)' }
                        : {}),
                    }}
                    className={`w-full cursor-pointer text-left text-[clamp(18px,4.8vw,23px)] leading-snug tracking-tight transition-[color,opacity,transform] duration-300 ease-out focus:outline-none ${toneClass}`}
                  >
                    {line.text}
                  </button>
                )
              })}
            </div>
          </div>

          {manualScrollPaused && (
            <button
              type="button"
              onClick={() => {
                setManualScrollPaused(false)
                lastScrolledIdxRef.current = -1
              }}
              className={`${pillBtnClass} absolute bottom-3 right-3 z-20 flex items-center gap-1 px-3 py-1.5 text-[10.5px] font-semibold text-white shadow-lg`}
            >
              <RotateCcw className="h-3 w-3" />
              <span>Sync</span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
