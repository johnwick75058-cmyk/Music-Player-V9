import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { triggerSelectionTickHaptic } from '../services/hapticsService.ts'

export interface DrumColumnOption {
  value: number
  label: string
}

interface AppleDrumColumnProps {
  ariaLabel: string
  options: DrumColumnOption[]
  value: number
  unit?: string
  onChange: (value: number) => void
}

const ITEM_HEIGHT = 40
const VISIBLE_ROWS = 5
const WHEEL_HEIGHT = ITEM_HEIGHT * VISIBLE_ROWS

function cubicBezierEaseOut(t: number): number {
  const x1 = 0.22
  const y1 = 1
  const x2 = 0.36
  const y2 = 1
  if (t <= 0) return 0
  if (t >= 1) return 1

  const sampleX = (u: number) => {
    const inv = 1 - u
    return 3 * inv * inv * u * x1 + 3 * inv * u * u * x2 + u * u * u
  }
  const sampleY = (u: number) => {
    const inv = 1 - u
    return 3 * inv * inv * u * y1 + 3 * inv * u * u * y2 + u * u * u
  }

  let lo = 0
  let hi = 1
  let u = t
  for (let i = 0; i < 12; i++) {
    u = (lo + hi) * 0.5
    if (sampleX(u) < t) lo = u
    else hi = u
  }
  return sampleY(u)
}

function AppleDrumColumn({
  ariaLabel,
  options,
  value,
  unit,
  onChange,
}: AppleDrumColumnProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLDivElement | null)[]>([])

  const selectedIndex = Math.max(
    0,
    options.findIndex((o) => o.value === value),
  )

  const offsetPxRef = useRef(selectedIndex * ITEM_HEIGHT)
  const snapRafRef = useRef<number | null>(null)
  const dragRafRef = useRef<number | null>(null)
  const wheelRafRef = useRef<number | null>(null)
  const wheelIdleTimerRef = useRef<number | null>(null)
  const hasMountedRef = useRef(false)
  const lastEmittedIdxRef = useRef(selectedIndex)
  const lastTickIdxRef = useRef(selectedIndex)

  const dragRef = useRef({
    active: false,
    didDrag: false,
    pointerId: -1,
    startY: 0,
    startOffset: 0,
    samples: [] as { y: number; t: number }[],
  })

  const optionsRef = useRef(options)
  optionsRef.current = options
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange
  const selectedIndexRef = useRef(selectedIndex)
  selectedIndexRef.current = selectedIndex

  const applyDrumTransforms = useCallback((offsetPx: number) => {
    const centerIdx = offsetPx / ITEM_HEIGHT
    const list = optionsRef.current

    for (let i = 0; i < list.length; i++) {
      const el = itemRefs.current[i]
      if (!el) continue
      const diff = i - centerIdx
      const absD = Math.abs(diff)

      if (absD > 3.1) {
        el.style.opacity = '0'
        el.style.pointerEvents = 'none'
        continue
      }

      const clamped = Math.max(-2.6, Math.min(2.6, diff))
      const clampedAbs = Math.abs(clamped)
      const rotateX = -clamped * 22
      const scale = Math.max(0.72, 1 - clampedAbs * 0.1)
      const opacity = Math.max(0.16, 1 - clampedAbs * 0.34)
      const yPx = diff * ITEM_HEIGHT * 0.9

      el.style.transform = `perspective(520px) translate3d(0, ${yPx.toFixed(2)}px, 0) rotateX(${rotateX.toFixed(2)}deg) scale(${scale.toFixed(4)})`
      el.style.opacity = opacity.toFixed(3)
      el.style.color = clampedAbs < 0.45 ? 'rgba(255, 255, 255, 0.98)' : 'rgba(255, 255, 255, 0.65)'
      el.style.pointerEvents = 'auto'
    }
  }, [])

  const emitIndexIfChanged = useCallback((rawOffsetPx: number, withTick: boolean) => {
    const list = optionsRef.current
    if (list.length === 0) return
    const idx = Math.max(0, Math.min(list.length - 1, Math.round(rawOffsetPx / ITEM_HEIGHT)))
    if (withTick && idx !== lastTickIdxRef.current) {
      lastTickIdxRef.current = idx
      triggerSelectionTickHaptic()
    }
    if (idx !== lastEmittedIdxRef.current) {
      lastEmittedIdxRef.current = idx
      onChangeRef.current(list[idx].value)
    }
  }, [])

  const cancelSnap = useCallback(() => {
    if (snapRafRef.current !== null) {
      window.cancelAnimationFrame(snapRafRef.current)
      snapRafRef.current = null
    }
  }, [])

  const animateToIndex = useCallback(
    (targetIdx: number, durationMs = 280, withTicks = true) => {
      cancelSnap()
      const list = optionsRef.current
      const clampedIdx = Math.max(0, Math.min(list.length - 1, targetIdx))
      const targetOffset = clampedIdx * ITEM_HEIGHT
      const startOffset = offsetPxRef.current
      const delta = targetOffset - startOffset

      if (Math.abs(delta) < 0.5) {
        offsetPxRef.current = targetOffset
        applyDrumTransforms(targetOffset)
        emitIndexIfChanged(targetOffset, false)
        return
      }

      const startTime = performance.now()
      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / durationMs)
        const nextOffset = startOffset + delta * cubicBezierEaseOut(t)
        offsetPxRef.current = nextOffset
        applyDrumTransforms(nextOffset)
        if (withTicks) {
          emitIndexIfChanged(nextOffset, true)
        }
        if (t < 1) {
          snapRafRef.current = window.requestAnimationFrame(tick)
        } else {
          snapRafRef.current = null
          offsetPxRef.current = targetOffset
          applyDrumTransforms(targetOffset)
          emitIndexIfChanged(targetOffset, false)
          if (selectedIndexRef.current !== clampedIdx) {
            window.requestAnimationFrame(() => {
              if (!dragRef.current.active && snapRafRef.current === null) {
                animateToIndex(selectedIndexRef.current, 220, false)
              }
            })
          }
        }
      }
      snapRafRef.current = window.requestAnimationFrame(tick)
    },
    [applyDrumTransforms, cancelSnap, emitIndexIfChanged],
  )

  useLayoutEffect(() => {
    const targetOffset = selectedIndex * ITEM_HEIGHT
    if (!hasMountedRef.current) {
      hasMountedRef.current = true
      lastEmittedIdxRef.current = selectedIndex
      lastTickIdxRef.current = selectedIndex
      offsetPxRef.current = targetOffset
      applyDrumTransforms(targetOffset)
      return
    }
    if (dragRef.current.active || snapRafRef.current !== null) {
      return
    }
    if (Math.abs(offsetPxRef.current - targetOffset) > 1.5) {
      lastEmittedIdxRef.current = selectedIndex
      animateToIndex(selectedIndex, 280, false)
    } else {
      applyDrumTransforms(offsetPxRef.current)
    }
  }, [selectedIndex, value, applyDrumTransforms, animateToIndex])

  useEffect(() => {
    const el = stageRef.current
    if (!el) return

    const onWheel = (e: WheelEvent) => {
      const list = optionsRef.current
      if (list.length <= 1) return
      e.preventDefault()
      e.stopPropagation()
      cancelSnap()

      const deltaY = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
      if (Math.abs(deltaY) < 0.5) return

      const maxOffset = (list.length - 1) * ITEM_HEIGHT
      let next = offsetPxRef.current + deltaY * 0.48
      if (next < 0) next = next * 0.28
      else if (next > maxOffset) next = maxOffset + (next - maxOffset) * 0.28

      offsetPxRef.current = next
      emitIndexIfChanged(next, true)
      if (wheelRafRef.current === null) {
        wheelRafRef.current = window.requestAnimationFrame(() => {
          wheelRafRef.current = null
          applyDrumTransforms(offsetPxRef.current)
        })
      }

      if (wheelIdleTimerRef.current !== null) window.clearTimeout(wheelIdleTimerRef.current)
      wheelIdleTimerRef.current = window.setTimeout(() => {
        wheelIdleTimerRef.current = null
        const idx = Math.max(0, Math.min(list.length - 1, Math.round(offsetPxRef.current / ITEM_HEIGHT)))
        animateToIndex(idx, 200, false)
      }, 105)
    }

    const preventNativeTouchScroll = (e: TouchEvent) => {
      if (e.cancelable) e.preventDefault()
    }

    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', preventNativeTouchScroll, { passive: false })
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', preventNativeTouchScroll)
      cancelSnap()
      if (dragRafRef.current !== null) window.cancelAnimationFrame(dragRafRef.current)
      if (wheelRafRef.current !== null) window.cancelAnimationFrame(wheelRafRef.current)
      if (wheelIdleTimerRef.current !== null) window.clearTimeout(wheelIdleTimerRef.current)
    }
  }, [animateToIndex, applyDrumTransforms, cancelSnap, emitIndexIfChanged])

  const clampWithRubber = (rawOffset: number): number => {
    const maxOffset = Math.max(0, (optionsRef.current.length - 1) * ITEM_HEIGHT)
    if (rawOffset < 0) return rawOffset * 0.32
    if (rawOffset > maxOffset) return maxOffset + (rawOffset - maxOffset) * 0.32
    return rawOffset
  }

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    e.stopPropagation()
    cancelSnap()
    if (wheelIdleTimerRef.current !== null) {
      window.clearTimeout(wheelIdleTimerRef.current)
      wheelIdleTimerRef.current = null
    }
    dragRef.current = {
      active: true,
      didDrag: false,
      pointerId: e.pointerId,
      startY: e.clientY,
      startOffset: offsetPxRef.current,
      samples: [{ y: e.clientY, t: performance.now() }],
    }
    try {
      e.currentTarget.setPointerCapture(e.pointerId)
    } catch {
      // Ignore pointer capture restriction
    }
  }

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    e.stopPropagation()
    const dy = e.clientY - drag.startY
    if (Math.abs(dy) > 3.5) drag.didDrag = true

    drag.samples.push({ y: e.clientY, t: performance.now() })
    if (drag.samples.length > 6) drag.samples.shift()

    const nextOffset = clampWithRubber(drag.startOffset - dy)
    offsetPxRef.current = nextOffset
    emitIndexIfChanged(nextOffset, true)

    if (dragRafRef.current === null) {
      dragRafRef.current = window.requestAnimationFrame(() => {
        dragRafRef.current = null
        applyDrumTransforms(offsetPxRef.current)
      })
    }
  }

  const finishDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current
    if (!drag.active || e.pointerId !== drag.pointerId) return
    e.stopPropagation()
    drag.active = false

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore release errors
    }

    if (dragRafRef.current !== null) {
      window.cancelAnimationFrame(dragRafRef.current)
      dragRafRef.current = null
      applyDrumTransforms(offsetPxRef.current)
    }

    const list = optionsRef.current
    if (list.length === 0) return

    if (!drag.didDrag) {
      // Direct single-tap selection on visible upper/lower numbers
      const rect = e.currentTarget.getBoundingClientRect()
      const relY = e.clientY - rect.top - WHEEL_HEIGHT / 2
      const clickedIdx = Math.max(
        0,
        Math.min(list.length - 1, Math.round((offsetPxRef.current + relY) / ITEM_HEIGHT)),
      )
      animateToIndex(clickedIdx, 260, true)
      return
    }

    // Momentum projection like native iOS UIPickerView
    const samples = drag.samples
    const newest = samples[samples.length - 1]
    let oldest = samples[0]
    for (let i = samples.length - 2; i >= 0; i--) {
      if (newest.t - samples[i].t <= 85) oldest = samples[i]
      else break
    }
    const dt = Math.max(1, newest.t - oldest.t)
    const velocityY = ((newest.y - oldest.y) / dt) * 1000
    const projectedOffset = offsetPxRef.current - velocityY * 0.17
    const targetIdx = Math.max(
      0,
      Math.min(list.length - 1, Math.round(projectedOffset / ITEM_HEIGHT)),
    )
    const snapDuration = Math.min(480, Math.max(200, 220 + Math.abs(velocityY) * 0.08))
    animateToIndex(targetIdx, snapDuration, true)
  }

  return (
    <div className="relative flex flex-1 items-center justify-center">
      <div
        ref={stageRef}
        role="listbox"
        aria-label={ariaLabel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        style={{
          height: WHEEL_HEIGHT,
          touchAction: 'none',
          WebkitMaskImage:
            'linear-gradient(180deg, transparent 0%, #000 20%, #000 80%, transparent 100%)',
          maskImage:
            'linear-gradient(180deg, transparent 0%, #000 20%, #000 80%, transparent 100%)',
        }}
        className="relative z-10 w-full touch-none select-none overflow-hidden cursor-grab active:cursor-grabbing"
      >
        {options.map((opt, idx) => (
          <div
            key={opt.value}
            ref={(el) => {
              itemRefs.current[idx] = el
            }}
            role="option"
            aria-selected={opt.value === value}
            style={{
              height: ITEM_HEIGHT,
              marginTop: -ITEM_HEIGHT / 2,
            }}
            className="pointer-events-none absolute inset-x-0 top-1/2 flex items-center justify-center select-none text-[22px] font-semibold tracking-tight tabular-nums will-change-transform"
          >
            <span>{opt.label}</span>
          </div>
        ))}
      </div>

      {unit && (
        <span className="pointer-events-none relative z-10 -ml-2 mr-1 text-[13px] font-semibold text-white/72 select-none">
          {unit}
        </span>
      )}
    </div>
  )
}

interface AppleDurationWheelProps {
  totalMinutes: number
  onChangeMinutes: (minutes: number) => void
}

const HOUR_OPTIONS: DrumColumnOption[] = Array.from({ length: 5 }, (_, h) => ({
  value: h,
  label: String(h),
}))

const MINUTE_OPTIONS: DrumColumnOption[] = Array.from({ length: 60 }, (_, m) => ({
  value: m,
  label: String(m).padStart(2, '0'),
}))

export function AppleDurationWheel({
  totalMinutes,
  onChangeMinutes,
}: AppleDurationWheelProps) {
  const clamped = Math.max(1, Math.min(4 * 60 + 59, Math.round(totalMinutes)))
  const hours = Math.floor(clamped / 60)
  const mins = clamped % 60

  return (
    <div
      data-testid="apple-timer-wheel"
      style={{ height: WHEEL_HEIGHT, touchAction: 'none' }}
      className="relative flex w-full touch-none items-center justify-center px-3"
    >
      {/* Apple Liquid Glass Center Highlight Lens spanning both columns */}
      <div
        aria-hidden="true"
        className="liquid-glass-interactive pointer-events-none absolute inset-x-2 top-1/2 -translate-y-1/2 rounded-[14px]"
        style={{ height: ITEM_HEIGHT }}
      />

      <div className="relative z-10 flex w-full max-w-[270px] items-center justify-center gap-2">
        <AppleDrumColumn
          ariaLabel="Timer Hours"
          options={HOUR_OPTIONS}
          value={hours}
          unit={hours === 1 ? 'hour' : 'hours'}
          onChange={(nextHours) => {
            const combined = nextHours * 60 + mins
            onChangeMinutes(Math.max(1, combined))
          }}
        />
        <AppleDrumColumn
          ariaLabel="Timer Minutes"
          options={MINUTE_OPTIONS}
          value={mins}
          unit="min"
          onChange={(nextMins) => {
            const combined = hours * 60 + nextMins
            onChangeMinutes(Math.max(1, combined))
          }}
        />
      </div>
    </div>
  )
}
