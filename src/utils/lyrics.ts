export interface LyricLine {
  time: number
  text: string
}

export interface ParsedLyrics {
  isSynced: boolean
  isAutoTimed: boolean
  lines: LyricLine[]
}

const TIMESTAMP_TAG_RE = /\[(\d{1,2}:)?(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
const META_TAG_RE = /^\[(ti|ar|al|au|by|re|ve|length):.*\]$/i
const OFFSET_TAG_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i

/**
 * Parses synced LRC text (`[00:12.40] line`) or plain text lyrics into chronological cue lines.
 * Unsynced plain lyrics are gracefully timed across the track's duration so auto-scroll works.
 */
export function parseLyrics(rawLyrics: string | null | undefined, durationSeconds = 0): ParsedLyrics {
  const raw = rawLyrics?.trim()
  if (!raw) {
    return { isSynced: false, isAutoTimed: false, lines: [] }
  }

  const rows = raw.split(/\r?\n/)
  let offsetSec = 0
  const syncedLines: LyricLine[] = []
  const plainRows: string[] = []

  for (const rawRow of rows) {
    const trimmed = rawRow.trim()
    if (!trimmed) continue

    const offsetMatch = trimmed.match(OFFSET_TAG_RE)
    if (offsetMatch) {
      const ms = Number(offsetMatch[1])
      if (Number.isFinite(ms)) offsetSec = ms / 1000
      continue
    }

    if (META_TAG_RE.test(trimmed)) continue

    TIMESTAMP_TAG_RE.lastIndex = 0
    const timestamps: number[] = []
    let match: RegExpExecArray | null
    while ((match = TIMESTAMP_TAG_RE.exec(trimmed)) !== null) {
      const hours = match[1] ? Number(match[1].slice(0, -1)) : 0
      const mins = Number(match[2])
      const secs = Number(match[3])
      const fracRaw = match[4] ?? '0'
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 10
      const totalSec = Math.max(0, hours * 3600 + mins * 60 + secs + frac)
      timestamps.push(totalSec)
    }

    const cleanText = trimmed.replace(TIMESTAMP_TAG_RE, '').trim()
    if (timestamps.length > 0) {
      if (!cleanText) continue
      for (const t of timestamps) {
        syncedLines.push({
          time: Math.max(0, t + offsetSec),
          text: cleanText,
        })
      }
    } else if (cleanText) {
      plainRows.push(cleanText)
    }
  }

  if (syncedLines.length > 0) {
    syncedLines.sort((a, b) => a.time - b.time)
    return {
      isSynced: true,
      isAutoTimed: false,
      lines: syncedLines,
    }
  }

  if (plainRows.length === 0) {
    return { isSynced: false, isAutoTimed: false, lines: [] }
  }

  // Distribute plain unsynced lines cleanly across the song duration so Apple-style auto-scroll stays alive
  const span = durationSeconds > 4 ? durationSeconds * 0.9 : Math.max(24, plainRows.length * 3.5)
  const leadIn = durationSeconds > 8 ? durationSeconds * 0.04 : 0.4
  const step = span / Math.max(1, plainRows.length)

  return {
    isSynced: false,
    isAutoTimed: true,
    lines: plainRows.map((text, idx) => ({
      time: leadIn + idx * step,
      text,
    })),
  }
}

export function findActiveLyricIndex(lines: LyricLine[], currentTime: number): number {
  if (lines.length === 0) return -1
  let lo = 0
  let hi = lines.length - 1
  let active = -1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    if (lines[mid].time <= currentTime + 0.12) {
      active = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  return active
}

export function normalizeTrackMatchKey(fileName: string): string {
  return fileName
    .replace(/\.[^/.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}
