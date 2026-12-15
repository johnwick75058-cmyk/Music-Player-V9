import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AmbientBackground } from './components/AmbientBackground.tsx'
import { FilesLibraryView } from './components/FilesLibraryView.tsx'
import { LiquidTabBar } from './components/LiquidTabBar.tsx'
import { MusicInfoModal } from './components/MusicInfoModal.tsx'
import { GlassDeckPlayer } from './components/GlassDeckPlayer.tsx'
import { HeroStagePlayer } from './components/HeroStagePlayer.tsx'
import { NebulaOrbPlayer } from './components/NebulaOrbPlayer.tsx'
import { PlayerCarousel } from './components/PlayerCarousel.tsx'
import { RotaryTextPlayer } from './components/RotaryTextPlayer.tsx'
import { SearchView } from './components/SearchView.tsx'
import { SettingsView } from './components/SettingsView.tsx'
import { SleepTimerView } from './components/SleepTimerView.tsx'
import { TurntableProPlayer } from './components/TurntableProPlayer.tsx'
import { audioEngine, type AudioSnapshot } from './services/audioEngine.ts'
import {
  deleteTrackById,
  getAllTracks,
  loadActiveTrackId,
  putTracks,
  saveActiveTrackId,
  updateTrackMetadata,
} from './services/db.ts'
import { createOfflineDemoTracks } from './services/demoTracks.ts'
import { generatePreblurredVariants, seedBlurCache } from './services/coverBlurCache.ts'
import { parseAudioFileToTrack } from './services/metadataParser.ts'
import {
  initNativeTabbar,
  isNativeCapacitorApp,
  syncNativeTabbarState,
} from './services/nativeTabbar.ts'
import { hexToRgbTriplet } from './utils/format.ts'
import { normalizeTrackMatchKey } from './utils/lyrics.ts'
import { useViewport } from './utils/useViewport.ts'
import {
  applySettingsToCssVars,
  DEFAULT_GLASS_SETTINGS,
  loadSettings,
  saveSettings,
} from './services/settingsStore.ts'
import {
  syncHapticConfig,
  triggerButtonHaptic,
  triggerTrackSwitchHaptic,
} from './services/hapticsService.ts'
import { initAppIconOnStartup } from './services/appIconService.ts'
import { getAppThemeDefinition } from './services/appThemeService.ts'
import type { AppTab, GlassSettings, SleepTimerState, TrackRecord } from './types/music.ts'

export function App() {
  useViewport()
  const [activeTab, setActiveTab] = useState<AppTab>('player')
  const [tracks, setTracks] = useState<TrackRecord[]>([])
  const [activeTrackId, setActiveTrackId] = useState<string | null>(() => loadActiveTrackId())
  const [likedOnlyMode, setLikedOnlyMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('glasswave.likedOnly.v1') === '1'
    } catch {
      return false
    }
  })
  const [isReady, setIsReady] = useState(false)

  const [settings, setSettings] = useState<GlassSettings>(() => {
    const initial = loadSettings()
    applySettingsToCssVars(initial)
    return initial
  })

  const [audioSnap, setAudioSnap] = useState<AudioSnapshot>(() => audioEngine.getSnapshot())
  const [shuffle, setShuffle] = useState(false)
  const [loop, setLoop] = useState(false)

  const [isImporting, setIsImporting] = useState(false)
  const [importProgressText, setImportProgressText] = useState<string | null>(null)
  const [toastMessage, setToastMessage] = useState<string | null>(null)
  const [infoModalTrack, setInfoModalTrack] = useState<TrackRecord | null>(null)
  const [lyricsOpen, setLyricsOpen] = useState(false)

  const [selectedTimerMinutes, setSelectedTimerMinutes] = useState(15)
  const [sleepEndChime, setSleepEndChime] = useState<boolean>(() => {
    try {
      return localStorage.getItem('glasswave.timerChime.v1') === '1'
    } catch {
      return false
    }
  })
  const [sleepTimer, setSleepTimer] = useState<SleepTimerState>(() => {
    let savedFade = 15
    try {
      const raw = Number(localStorage.getItem('glasswave.timerFadeSec.v1'))
      if (Number.isFinite(raw) && raw >= 5 && raw <= 60) savedFade = raw
    } catch {
      // Ignore storage read error
    }
    return {
      active: false,
      paused: false,
      mode: 'duration',
      totalSeconds: 15 * 60,
      remainingSeconds: 15 * 60,
      gentleFadeOut: true,
      fadeOutSeconds: savedFade,
    }
  })

  const fileInputRef = useRef<HTMLInputElement>(null)
  const toastTimerRef = useRef<number | null>(null)
  const isNativeApp = isNativeCapacitorApp()
  const [nativeNavReady, setNativeNavReady] = useState(false)
  const initialTabRef = useRef<AppTab>(activeTab)

  const nativeTimerBadge = sleepTimer.active
    ? sleepTimer.mode === 'end-of-track'
      ? 'End'
      : String(Math.max(1, Math.ceil(sleepTimer.remainingSeconds / 60)))
    : null

  // Initialize native iOS Liquid Glass bottom tabbar when running inside Capacitor
  useEffect(() => {
    if (!isNativeApp) return
    document.documentElement.setAttribute('data-native-app', 'true')
    let cancelled = false
    let cleanup = () => {}

    void initNativeTabbar(initialTabRef.current, (tab) => {
      setActiveTab(tab)
    }).then((dispose) => {
      if (cancelled) {
        dispose()
      } else {
        cleanup = dispose
        setNativeNavReady(true)
      }
    })

    return () => {
      cancelled = true
      cleanup()
    }
  }, [isNativeApp])

  // Sync active tab, sleep timer badge, and modal visibility to native iOS tabbar
  useEffect(() => {
    if (!isNativeApp || !nativeNavReady) return
    void syncNativeTabbarState(activeTab, nativeTimerBadge, infoModalTrack !== null)
  }, [isNativeApp, nativeNavReady, activeTab, nativeTimerBadge, infoModalTrack])

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg)
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current)
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null)
    }, 2600)
  }, [])

  // Subscribe to single-audio engine snapshots
  useEffect(() => {
    return audioEngine.subscribe(setAudioSnap)
  }, [])

  // Sync CSS variables, Haptics config & localStorage whenever settings change
  useEffect(() => {
    applySettingsToCssVars(settings)
    syncHapticConfig(settings)
    saveSettings(settings)
  }, [settings])

  // Apply saved iPhone / PWA icon metadata on startup
  useEffect(() => {
    initAppIconOnStartup()
  }, [])

  // Load persisted offline tracks from IndexedDB on startup
  useEffect(() => {
    let cancelled = false
    const boot = async () => {
      try {
        const stored = await getAllTracks()
        if (cancelled) return
        for (const t of stored) {
          if (t.blurredCoverDataUrl && t.ambientCoverDataUrl) {
            seedBlurCache(t.id, {
              blurredCoverDataUrl: t.blurredCoverDataUrl,
              ambientCoverDataUrl: t.ambientCoverDataUrl,
            })
          } else if (t.coverDataUrl) {
            void generatePreblurredVariants(t.id, t.coverDataUrl)
          }
        }
        setTracks(stored)
        const storedLiked = stored.filter((t) => Boolean(t.liked))
        const useLikedBoot = likedOnlyMode && storedLiked.length > 0
        if (likedOnlyMode && storedLiked.length === 0) {
          setLikedOnlyMode(false)
          try {
            localStorage.setItem('glasswave.likedOnly.v1', '0')
          } catch {
            // Ignore storage error
          }
        }
        const startList = useLikedBoot ? storedLiked : stored
        if (startList.length > 0) {
          const savedId = loadActiveTrackId()
          const found = savedId ? startList.find((t) => t.id === savedId) : undefined
          const startTrack = found ?? startList[0]
          setActiveTrackId(startTrack.id)
          saveActiveTrackId(startTrack.id)
          void audioEngine.loadTrack(startTrack, false)
        }
      } catch {
        // Ignore IDB boot error cleanly
      } finally {
        if (!cancelled) setIsReady(true)
      }
    }
    void boot()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const likedTracks = useMemo(() => tracks.filter((t) => Boolean(t.liked)), [tracks])
  const effectiveLikedOnly = likedOnlyMode && likedTracks.length > 0
  const playerTracks = useMemo(
    () => (effectiveLikedOnly ? likedTracks : tracks),
    [effectiveLikedOnly, likedTracks, tracks],
  )
  const activeIndex = useMemo(() => {
    if (playerTracks.length === 0) return 0
    const idx = activeTrackId ? playerTracks.findIndex((t) => t.id === activeTrackId) : -1
    return idx >= 0 ? idx : 0
  }, [playerTracks, activeTrackId])
  const activeTrack = playerTracks[activeIndex] ?? null

  // Sync accent color dynamically from selected Overall App Theme (or active song when Adaptive)
  useEffect(() => {
    const themeDef = getAppThemeDefinition(settings.appTheme)
    const rgb =
      themeDef.id !== 'adaptive'
        ? themeDef.accentRgb
        : hexToRgbTriplet(activeTrack?.accentColor ?? '#38bdf8')
    document.documentElement.style.setProperty('--track-accent-rgb', rgb)
  }, [activeTrack?.accentColor, settings.appTheme])

  useEffect(() => {
    if (!settings.lyricsEnabled) {
      setLyricsOpen(false)
    }
  }, [settings.lyricsEnabled])

  const setLikedOnlyPersisted = useCallback((next: boolean) => {
    setLikedOnlyMode(next)
    try {
      localStorage.setItem('glasswave.likedOnly.v1', next ? '1' : '0')
    } catch {
      // Ignore storage error
    }
  }, [])

  const selectTrackByIndex = useCallback(
    (index: number, autoplay: boolean | 'preserve' = 'preserve', withHaptic = true) => {
      if (playerTracks.length === 0) return
      const clamped = Math.max(0, Math.min(playerTracks.length - 1, index))
      if (withHaptic && clamped !== activeIndex) {
        triggerTrackSwitchHaptic()
      }
      const target = playerTracks[clamped]
      setActiveTrackId(target.id)
      saveActiveTrackId(target.id)
      void audioEngine.loadTrack(target, autoplay)
    },
    [playerTracks, activeIndex],
  )

  const handleNext = useCallback(
    (autoplay: boolean | 'preserve' = 'preserve') => {
      if (playerTracks.length === 0) return
      triggerTrackSwitchHaptic()
      if (shuffle && playerTracks.length > 1) {
        let nextIdx = activeIndex
        while (nextIdx === activeIndex) {
          nextIdx = Math.floor(Math.random() * playerTracks.length)
        }
        selectTrackByIndex(nextIdx, autoplay, false)
        return
      }
      const nextIdx = (activeIndex + 1) % playerTracks.length
      selectTrackByIndex(nextIdx, autoplay, false)
    },
    [playerTracks.length, shuffle, activeIndex, selectTrackByIndex],
  )

  const handlePrev = useCallback(
    (autoplay: boolean | 'preserve' = 'preserve') => {
      if (playerTracks.length === 0) return
      triggerTrackSwitchHaptic()
      if (audioEngine.getSnapshot().currentTime > 3) {
        audioEngine.seek(0)
        return
      }
      if (shuffle && playerTracks.length > 1) {
        let prevIdx = activeIndex
        while (prevIdx === activeIndex) {
          prevIdx = Math.floor(Math.random() * playerTracks.length)
        }
        selectTrackByIndex(prevIdx, autoplay, false)
        return
      }
      const prevIdx = (activeIndex - 1 + playerTracks.length) % playerTracks.length
      selectTrackByIndex(prevIdx, autoplay, false)
    },
    [playerTracks.length, shuffle, activeIndex, selectTrackByIndex],
  )

  const handleToggleLike = useCallback(
    (trackId: string) => {
      triggerButtonHaptic()
      const target = tracks.find((t) => t.id === trackId)
      if (!target) return
      const nextLiked = !target.liked
      const optimistic: TrackRecord = { ...target, liked: nextLiked }

      setTracks((prev) => prev.map((t) => (t.id === trackId ? optimistic : t)))
      setInfoModalTrack((prev) => (prev && prev.id === trackId ? optimistic : prev))
      if (activeTrackId === trackId) {
        audioEngine.updateTrackMetadataOnly(optimistic)
      }
      void updateTrackMetadata(trackId, { liked: nextLiked })

      if (effectiveLikedOnly && !nextLiked) {
        const remainingLiked = tracks.filter((t) => (t.id === trackId ? false : Boolean(t.liked)))
        if (remainingLiked.length === 0) {
          setLikedOnlyPersisted(false)
          showToast('No liked songs left · playing all tracks')
          return
        }
        if (activeTrackId === trackId) {
          const nextTrack = remainingLiked[Math.min(activeIndex, remainingLiked.length - 1)]
          setActiveTrackId(nextTrack.id)
          saveActiveTrackId(nextTrack.id)
          void audioEngine.loadTrack(nextTrack, 'preserve')
        }
      }
      showToast(nextLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs')
    },
    [tracks, activeTrackId, activeIndex, effectiveLikedOnly, setLikedOnlyPersisted, showToast],
  )

  const handleToggleLikedOnly = useCallback(() => {
    triggerButtonHaptic()
    if (!effectiveLikedOnly) {
      if (likedTracks.length === 0) {
        showToast('Tap the heart on any song first')
        return
      }
      setLikedOnlyPersisted(true)
      if (!activeTrack?.liked) {
        const firstLiked = likedTracks[0]
        setActiveTrackId(firstLiked.id)
        saveActiveTrackId(firstLiked.id)
        void audioEngine.loadTrack(firstLiked, 'preserve')
      }
      showToast(`Playing only Liked Songs (${likedTracks.length})`)
    } else {
      setLikedOnlyPersisted(false)
      showToast('Playing All Songs')
    }
  }, [effectiveLikedOnly, likedTracks, activeTrack, setLikedOnlyPersisted, showToast])

  const handlePlayTrackFromLibrary = useCallback(
    (track: TrackRecord, scope: 'all' | 'liked') => {
      triggerTrackSwitchHaptic()
      const useLiked = scope === 'liked'
      setLikedOnlyPersisted(useLiked)
      setActiveTrackId(track.id)
      saveActiveTrackId(track.id)
      void audioEngine.loadTrack(track, true)
      setActiveTab('player')
      if (useLiked) {
        showToast('Playing Liked Songs only')
      }
    },
    [setLikedOnlyPersisted, showToast],
  )

  const handlePlayLikedCollection = useCallback(
    (shuffleMode: boolean) => {
      if (likedTracks.length === 0) {
        showToast('No liked songs yet')
        return
      }
      triggerTrackSwitchHaptic()
      setLikedOnlyPersisted(true)
      setShuffle(shuffleMode)
      const startTrack = shuffleMode
        ? likedTracks[Math.floor(Math.random() * likedTracks.length)]
        : likedTracks[0]
      setActiveTrackId(startTrack.id)
      saveActiveTrackId(startTrack.id)
      void audioEngine.loadTrack(startTrack, true)
      setActiveTab('player')
      showToast(
        shuffleMode
          ? `Shuffling ${likedTracks.length} liked songs`
          : `Playing ${likedTracks.length} liked ${likedTracks.length === 1 ? 'song' : 'songs'} only`,
      )
    },
    [likedTracks, setLikedOnlyPersisted, showToast],
  )

  // Keep audio loop flag updated (override loop if end-of-track sleep timer is armed)
  useEffect(() => {
    const endOfTrackArmed =
      sleepTimer.active && !sleepTimer.paused && sleepTimer.mode === 'end-of-track'
    audioEngine.setLoop(loop && !endOfTrackArmed)
  }, [loop, sleepTimer.active, sleepTimer.paused, sleepTimer.mode])

  // Soft warm completion chime using Web Audio API (no external audio assets)
  const playSleepEndChime = useCallback(() => {
    if (!sleepEndChime) return
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!Ctx) return
      const ctx = new Ctx()
      const now = ctx.currentTime
      const notes = [528, 792]
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(freq, now + i * 0.12)
        gain.gain.setValueAtTime(0.0001, now + i * 0.12)
        gain.gain.exponentialRampToValueAtTime(0.14, now + i * 0.12 + 0.08)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 1.45)
        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + i * 0.12)
        osc.stop(now + i * 0.12 + 1.5)
      })
      window.setTimeout(() => {
        void ctx.close()
      }, 1900)
    } catch {
      // Ignore audio context errors
    }
  }, [sleepEndChime])

  // Register Media Session + Ended handlers
  useEffect(() => {
    audioEngine.setHandlers({
      onNext: () => handleNext(true),
      onPrev: () => handlePrev(true),
      onEnded: () => {
        if (sleepTimer.active && !sleepTimer.paused && sleepTimer.mode === 'end-of-track') {
          audioEngine.pause()
          audioEngine.restoreVolume()
          playSleepEndChime()
          setSleepTimer((prev) => ({
            ...prev,
            active: false,
            paused: false,
            remainingSeconds: selectedTimerMinutes * 60,
          }))
          showToast('Sleep timer finished')
          return
        }
        if (playerTracks.length > 1 || shuffle) {
          handleNext(true)
        }
      },
    })
  }, [
    handleNext,
    handlePrev,
    sleepTimer.active,
    sleepTimer.paused,
    sleepTimer.mode,
    selectedTimerMinutes,
    playerTracks.length,
    shuffle,
    showToast,
    playSleepEndChime,
  ])

  // Sleep Timer countdown & customizable Gentle Fade-Out for duration mode
  const lastTickRef = useRef<number>(0)
  useEffect(() => {
    if (!sleepTimer.active || sleepTimer.paused || sleepTimer.mode !== 'duration') {
      return
    }
    lastTickRef.current = performance.now()
    const id = window.setInterval(() => {
      const now = performance.now()
      const elapsedSec = (now - lastTickRef.current) / 1000
      lastTickRef.current = now

      setSleepTimer((prev) => {
        if (!prev.active || prev.paused || prev.mode !== 'duration') return prev
        const nextRemaining = Math.max(0, prev.remainingSeconds - elapsedSec)
        const fadeWindow = Math.max(5, prev.fadeOutSeconds || 15)

        if (prev.gentleFadeOut && nextRemaining <= fadeWindow && nextRemaining > 0) {
          audioEngine.setFadeMultiplier(nextRemaining / fadeWindow)
        }

        if (nextRemaining <= 0) {
          audioEngine.pause()
          audioEngine.restoreVolume()
          playSleepEndChime()
          return {
            ...prev,
            active: false,
            paused: false,
            remainingSeconds: selectedTimerMinutes * 60,
          }
        }

        return {
          ...prev,
          remainingSeconds: nextRemaining,
        }
      })
    }, 250)

    return () => window.clearInterval(id)
  }, [sleepTimer.active, sleepTimer.paused, sleepTimer.mode, selectedTimerMinutes, playSleepEndChime])

  // End-of-track Gentle Fade-Out monitor (subscribes directly to progress without re-rendering App)
  useEffect(() => {
    if (!sleepTimer.active || sleepTimer.paused || sleepTimer.mode !== 'end-of-track') {
      return
    }
    if (!sleepTimer.gentleFadeOut) {
      audioEngine.restoreVolume()
      return
    }
    const fadeWindow = Math.max(5, sleepTimer.fadeOutSeconds || 15)
    return audioEngine.subscribeProgress(({ currentTime, duration, isPlaying }) => {
      if (!isPlaying) return
      const remaining = Math.max(0, duration - currentTime)
      if (duration > fadeWindow + 3 && remaining <= fadeWindow) {
        audioEngine.setFadeMultiplier(Math.max(0, remaining / fadeWindow))
      } else {
        audioEngine.restoreVolume()
      }
    })
  }, [sleepTimer.active, sleepTimer.paused, sleepTimer.mode, sleepTimer.gentleFadeOut, sleepTimer.fadeOutSeconds])

  const triggerFilePicker = useCallback(() => {
    fileInputRef.current?.click()
  }, [])

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return
    const allFiles = Array.from(fileList)
    const lyricFiles = allFiles.filter((f) => /\.(lrc|txt)$/i.test(f.name))
    const audioFiles = allFiles.filter((f) => !/\.(lrc|txt)$/i.test(f.name))

    setIsImporting(true)
    try {
      const imported: TrackRecord[] = []
      for (let i = 0; i < audioFiles.length; i++) {
        setImportProgressText(`Importing ${i + 1} / ${audioFiles.length}...`)
        try {
          const record = await parseAudioFileToTrack(audioFiles[i], i)
          imported.push(record)
        } catch {
          // Skip unreadable file cleanly without aborting batch
        }
      }

      // Build map of selected .lrc / .txt files keyed by normalized stem filename
      const lrcByKey = new Map<string, string>()
      for (const lrcFile of lyricFiles) {
        try {
          const content = (await lrcFile.text()).trim()
          if (content) {
            lrcByKey.set(normalizeTrackMatchKey(lrcFile.name), content)
          }
        } catch {
          // Ignore unreadable lyric text file
        }
      }

      if (lrcByKey.size > 0) {
        for (const rec of imported) {
          const match = lrcByKey.get(normalizeTrackMatchKey(rec.fileName))
          if (match) rec.lyrics = match
        }
      }

      let combined = tracks
      if (imported.length > 0) {
        await putTracks(imported)
        const wasEmpty = tracks.length === 0
        combined = [...tracks, ...imported]
        setTracks(combined)
        if (wasEmpty) {
          setActiveTrackId(imported[0].id)
          saveActiveTrackId(imported[0].id)
          void audioEngine.loadTrack(imported[0], false)
        }
      }

      // Attach any imported .lrc files to matching tracks already in library
      let matchedExistingCount = 0
      if (lrcByKey.size > 0) {
        const updatedIds = new Map<string, TrackRecord>()
        for (const t of tracks) {
          const match =
            lrcByKey.get(normalizeTrackMatchKey(t.fileName)) ??
            lrcByKey.get(normalizeTrackMatchKey(t.title))
          if (match) {
            const upd = await updateTrackMetadata(t.id, { lyrics: match })
            if (upd) {
              updatedIds.set(upd.id, upd)
              matchedExistingCount++
            }
          }
        }
        if (updatedIds.size > 0) {
          setTracks((prev) => prev.map((t) => updatedIds.get(t.id) ?? t))
        }
      }

      if (imported.length > 0 && matchedExistingCount > 0) {
        showToast(`Saved ${imported.length} tracks & ${matchedExistingCount} synced lyrics`)
      } else if (imported.length > 0) {
        showToast(
          `Saved ${imported.length} ${imported.length === 1 ? 'track' : 'tracks'} offline`,
        )
      } else if (matchedExistingCount > 0) {
        showToast(
          `Attached lyrics to ${matchedExistingCount} ${matchedExistingCount === 1 ? 'track' : 'tracks'}`,
        )
      } else if (lyricFiles.length > 0) {
        showToast('No matching track found — open Lyrics > .LRC on a song')
      }
    } finally {
      setIsImporting(false)
      setImportProgressText(null)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleLoadDemoTracks = async () => {
    setIsImporting(true)
    setImportProgressText('Synthesizing offline tracks...')
    try {
      const existingIds = new Set(tracks.map((t) => t.id))
      const created = await createOfflineDemoTracks(existingIds)
      if (created.length === 0) {
        showToast('Demo tracks already loaded')
        return
      }
      await putTracks(created)
      const wasEmpty = tracks.length === 0
      const nextTracks = [...tracks, ...created]
      setTracks(nextTracks)
      if (wasEmpty) {
        setActiveTrackId(created[0].id)
        saveActiveTrackId(created[0].id)
        void audioEngine.loadTrack(created[0], false)
      }
      showToast(`Loaded ${created.length} offline demo tracks`)
    } finally {
      setIsImporting(false)
      setImportProgressText(null)
    }
  }

  const handleRenameTrack = async (
    trackId: string,
    newTitle: string,
    newArtist: string,
    newLyrics?: string | null,
  ) => {
    const patch: Partial<Pick<TrackRecord, 'title' | 'artist' | 'lyrics'>> = {
      title: newTitle,
      artist: newArtist,
    }
    if (newLyrics !== undefined) {
      patch.lyrics = newLyrics
    }
    const updated = await updateTrackMetadata(trackId, patch)
    if (!updated) return
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)))
    setInfoModalTrack((prev) => (prev && prev.id === trackId ? updated : prev))
    audioEngine.updateTrackMetadataOnly(updated)
    showToast('Track info updated')
  }

  const handleSaveLyrics = async (trackId: string, lyrics: string | null) => {
    const updated = await updateTrackMetadata(trackId, { lyrics })
    if (!updated) return
    setTracks((prev) => prev.map((t) => (t.id === trackId ? updated : t)))
    setInfoModalTrack((prev) => (prev && prev.id === trackId ? updated : prev))
    showToast(lyrics ? 'Saved lyrics offline' : 'Cleared lyrics')
  }

  const handleDeleteTrack = async (track: TrackRecord) => {
    await deleteTrackById(track.id)
    const deletedPlayerIdx = playerTracks.findIndex((t) => t.id === track.id)
    const remaining = tracks.filter((t) => t.id !== track.id)
    const remainingLiked = remaining.filter((t) => Boolean(t.liked))
    const nextUseLiked = effectiveLikedOnly && remainingLiked.length > 0
    if (effectiveLikedOnly && remainingLiked.length === 0) {
      setLikedOnlyPersisted(false)
    }

    setTracks(remaining)
    setInfoModalTrack((prev) => (prev?.id === track.id ? null : prev))

    const nextPool = nextUseLiked ? remainingLiked : remaining
    if (nextPool.length === 0) {
      setActiveTrackId(null)
      saveActiveTrackId(null)
      await audioEngine.loadTrack(null, false)
    } else if (track.id === activeTrackId) {
      const fallbackIdx = deletedPlayerIdx >= 0 ? Math.min(deletedPlayerIdx, nextPool.length - 1) : 0
      const nextTrack = nextPool[fallbackIdx]
      setActiveTrackId(nextTrack.id)
      saveActiveTrackId(nextTrack.id)
      await audioEngine.loadTrack(nextTrack, false)
    }

    showToast(`Deleted "${track.title}"`)
  }

  const handleUpdateSettings = (patch: Partial<GlassSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }))
  }

  const handleResetSettings = () => {
    setSettings({ ...DEFAULT_GLASS_SETTINGS })
    showToast('Reset Liquid Glass settings')
  }

  return (
    <main className="relative h-[100dvh] w-full overflow-hidden select-none">
      {/* Hidden native multi-file audio picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="audio/*,.mp3,.m4a,.wav,.flac,.aac,.ogg,.lrc,.txt"
        className="hidden"
        onChange={(e) => void handleFilesSelected(e.target.files)}
      />

      {/* Dynamic Ambient Album Art Backdrop */}
      <AmbientBackground track={activeTrack} settings={settings} />

      {/* Subtle Floating Toast Feedback */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            key="toast"
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            className="pointer-events-none fixed inset-x-0 z-50 flex justify-center px-4"
            style={{ top: 'max(14px, env(safe-area-inset-top))' }}
          >
            <div className="liquid-glass rounded-full px-4 py-1.5 text-xs font-medium text-white shadow-xl">
              {toastMessage}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Views */}
      {isReady && (
        <AnimatePresence mode="wait">
          {activeTab === 'player' && (
            <motion.div
              key="tab-player"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              {settings.interfaceMode === 'rotary-text' ? (
                <RotaryTextPlayer
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  snapDurationMs={settings.snapDurationMs}
                  shuffle={shuffle}
                  loop={loop}
                  lyricsEnabled={settings.lyricsEnabled}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => {
                    triggerButtonHaptic()
                    void audioEngine.togglePlay()
                  }}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleShuffle={() => {
                    triggerButtonHaptic()
                    setShuffle((s) => !s)
                  }}
                  onToggleLoop={() => {
                    triggerButtonHaptic()
                    setLoop((l) => !l)
                  }}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => {
                    triggerButtonHaptic()
                    setInfoModalTrack(track)
                  }}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              ) : settings.interfaceMode === 'full-bleed' ? (
                <HeroStagePlayer
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  shuffle={shuffle}
                  loop={loop}
                  settings={settings}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => {
                    triggerButtonHaptic()
                    void audioEngine.togglePlay()
                  }}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleShuffle={() => {
                    triggerButtonHaptic()
                    setShuffle((s) => !s)
                  }}
                  onToggleLoop={() => {
                    triggerButtonHaptic()
                    setLoop((l) => !l)
                  }}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => {
                    triggerButtonHaptic()
                    setInfoModalTrack(track)
                  }}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              ) : settings.interfaceMode === 'coverflow-deck' ? (
                <GlassDeckPlayer
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  shuffle={shuffle}
                  loop={loop}
                  settings={settings}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => {
                    triggerButtonHaptic()
                    void audioEngine.togglePlay()
                  }}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleShuffle={() => {
                    triggerButtonHaptic()
                    setShuffle((s) => !s)
                  }}
                  onToggleLoop={() => {
                    triggerButtonHaptic()
                    setLoop((l) => !l)
                  }}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => {
                    triggerButtonHaptic()
                    setInfoModalTrack(track)
                  }}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              ) : settings.interfaceMode === 'nebula-orb' ? (
                <NebulaOrbPlayer
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  shuffle={shuffle}
                  loop={loop}
                  settings={settings}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => {
                    triggerButtonHaptic()
                    void audioEngine.togglePlay()
                  }}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleShuffle={() => {
                    triggerButtonHaptic()
                    setShuffle((s) => !s)
                  }}
                  onToggleLoop={() => {
                    triggerButtonHaptic()
                    setLoop((l) => !l)
                  }}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => {
                    triggerButtonHaptic()
                    setInfoModalTrack(track)
                  }}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              ) : settings.interfaceMode === 'turntable-pro' ? (
                <TurntableProPlayer
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  settings={settings}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => void audioEngine.togglePlay()}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => setInfoModalTrack(track)}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              ) : (
                <PlayerCarousel
                  tracks={playerTracks}
                  activeIndex={activeIndex}
                  isPlaying={audioSnap.isPlaying}
                  duration={audioSnap.duration}
                  shuffle={shuffle}
                  loop={loop}
                  settings={settings}
                  lyricsOpen={settings.lyricsEnabled && lyricsOpen}
                  isImporting={isImporting}
                  likedOnlyMode={effectiveLikedOnly}
                  likedCount={likedTracks.length}
                  onSelectIndex={(idx) => selectTrackByIndex(idx, 'preserve')}
                  onTogglePlay={() => {
                    triggerButtonHaptic()
                    void audioEngine.togglePlay()
                  }}
                  onNext={() => handleNext(true)}
                  onPrev={() => handlePrev(true)}
                  onSeek={(sec) => audioEngine.seek(sec)}
                  onToggleShuffle={() => {
                    triggerButtonHaptic()
                    setShuffle((s) => !s)
                  }}
                  onToggleLoop={() => {
                    triggerButtonHaptic()
                    setLoop((l) => !l)
                  }}
                  onToggleLyrics={() => {
                    triggerButtonHaptic()
                    setLyricsOpen((v) => !v)
                  }}
                  onToggleLike={handleToggleLike}
                  onToggleLikedOnly={handleToggleLikedOnly}
                  onSaveLyrics={handleSaveLyrics}
                  onOpenInfo={(track) => {
                    triggerButtonHaptic()
                    setInfoModalTrack(track)
                  }}
                  onImportFiles={triggerFilePicker}
                  onLoadDemoTracks={() => void handleLoadDemoTracks()}
                />
              )}
            </motion.div>
          )}

          {activeTab === 'files' && (
            <motion.div
              key="tab-files"
              initial={{ opacity: 0, y: 10, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              <FilesLibraryView
                tracks={tracks}
                activeTrackId={activeTrack?.id ?? null}
                isPlaying={audioSnap.isPlaying}
                likedOnlyMode={effectiveLikedOnly}
                showMiniWaveform={settings.showMiniWaveform}
                isImporting={isImporting}
                importProgressText={importProgressText}
                onImportFiles={triggerFilePicker}
                onPlayTrack={handlePlayTrackFromLibrary}
                onPlayLikedCollection={handlePlayLikedCollection}
                onToggleLike={handleToggleLike}
                onOpenInfo={(track) => setInfoModalTrack(track)}
                onDeleteTrack={(track) => void handleDeleteTrack(track)}
              />
            </motion.div>
          )}

          {activeTab === 'timer' && (
            <motion.div
              key="tab-timer"
              initial={{ opacity: 0, y: 10, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              <SleepTimerView
                sleepTimer={sleepTimer}
                selectedMinutes={selectedTimerMinutes}
                trackDuration={audioSnap.duration || activeTrack?.duration || 0}
                endChimeEnabled={sleepEndChime}
                onSelectMinutes={setSelectedTimerMinutes}
                onStartDuration={(mins) => {
                  audioEngine.restoreVolume()
                  setSleepTimer((prev) => ({
                    ...prev,
                    active: true,
                    paused: false,
                    mode: 'duration',
                    totalSeconds: mins * 60,
                    remainingSeconds: mins * 60,
                  }))
                }}
                onStartEndOfTrack={() => {
                  audioEngine.restoreVolume()
                  setSleepTimer((prev) => ({
                    ...prev,
                    active: true,
                    paused: false,
                    mode: 'end-of-track',
                  }))
                }}
                onTogglePause={() => {
                  audioEngine.restoreVolume()
                  setSleepTimer((prev) => ({
                    ...prev,
                    paused: !prev.paused,
                  }))
                }}
                onAddFiveMinutes={() => {
                  audioEngine.restoreVolume()
                  setSleepTimer((prev) => ({
                    ...prev,
                    totalSeconds: prev.totalSeconds + 300,
                    remainingSeconds: prev.remainingSeconds + 300,
                  }))
                }}
                onCancel={() => {
                  audioEngine.restoreVolume()
                  setSleepTimer((prev) => ({
                    ...prev,
                    active: false,
                    paused: false,
                    remainingSeconds: selectedTimerMinutes * 60,
                  }))
                }}
                onToggleFadeOut={() => {
                  setSleepTimer((prev) => {
                    const next = !prev.gentleFadeOut
                    if (!next) audioEngine.restoreVolume()
                    return { ...prev, gentleFadeOut: next }
                  })
                }}
                onChangeFadeOutSeconds={(secs) => {
                  try {
                    localStorage.setItem('glasswave.timerFadeSec.v1', String(secs))
                  } catch {
                    // Ignore storage error
                  }
                  setSleepTimer((prev) => ({ ...prev, fadeOutSeconds: secs }))
                }}
                onToggleEndChime={() => {
                  setSleepEndChime((prev) => {
                    const next = !prev
                    try {
                      localStorage.setItem('glasswave.timerChime.v1', next ? '1' : '0')
                    } catch {
                      // Ignore storage error
                    }
                    return next
                  })
                }}
              />
            </motion.div>
          )}

          {activeTab === 'settings' && (
            <motion.div
              key="tab-settings"
              initial={{ opacity: 0, y: 10, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              <SettingsView
                settings={settings}
                onChange={handleUpdateSettings}
                onReset={handleResetSettings}
              />
            </motion.div>
          )}

          {activeTab === 'search' && (
            <motion.div
              key="tab-search"
              initial={{ opacity: 0, y: 10, scale: 0.992 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6, scale: 0.994 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              className="h-full w-full"
            >
              <SearchView
                tracks={tracks}
                activeTrackId={activeTrack?.id ?? null}
                isPlaying={audioSnap.isPlaying}
                showMiniWaveform={settings.showMiniWaveform}
                isImporting={isImporting}
                onPlayTrack={handlePlayTrackFromLibrary}
                onToggleLike={handleToggleLike}
                onOpenInfo={(track) => setInfoModalTrack(track)}
                onImportFiles={triggerFilePicker}
                onLoadDemoTracks={() => void handleLoadDemoTracks()}
              />
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* Floating Bottom Liquid Glass Pill Navigation (Web / Browser only) */}
      {!isNativeApp && (
        <LiquidTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          settings={settings}
          sleepTimer={sleepTimer}
        />
      )}

      {/* Music Information Modal Sheet */}
      <MusicInfoModal
        track={infoModalTrack}
        onClose={() => setInfoModalTrack(null)}
        onToggleLike={handleToggleLike}
        onRename={handleRenameTrack}
        onDelete={handleDeleteTrack}
      />
    </main>
  )
}

export default App
