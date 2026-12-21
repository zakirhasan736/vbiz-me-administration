'use client'

import { formatCountdown, formatInstant, viewerTimeZone, zoneLabel } from '@/lib/wishSendTime'
import { cn } from '@/utils/cn'
import { Hourglass } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'

type Props = {
  /** ISO time (or epoch ms) the countdown runs to. */
  at: string | number | null | undefined
  /** Zone the time was set in; shown next to the viewer's own time when they differ. */
  timezone?: string | null
  /** "Starts in", "Publishes in", "Expires in"… */
  label?: string
  /** Shown once the time has passed. Omit to hide the countdown then. */
  pastLabel?: string
  compact?: boolean
  className?: string
}

/**
 * Live "Starts in 2d 03h 14m 05s" pill with the exact time in its own zone and in the viewer's,
 * so owners always see how long is left and which timezone a time belongs to.
 */
export function LiveCountdown({ at, timezone, label = 'Starts in', pastLabel, compact = false, className }: Props) {
  const target = useMemo(() => (typeof at === 'number' ? at : at ? Date.parse(at) : NaN), [at])
  const [now, setNow] = useState(() => Date.now())
  const viewerZone = useMemo(() => viewerTimeZone(), [])
  const future = Number.isFinite(target) && target > now

  useEffect(() => {
    if (!future) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [future])

  if (!Number.isFinite(target)) return null
  if (!future && !pastLabel) return null

  const zone = timezone || viewerZone
  const zoned = `${formatInstant(target, zone)} ${zoneLabel(zone)}`
  const local = viewerZone !== zone ? ` · ${formatInstant(target)} your time` : ''

  return (
    <div
      data-testid="live-countdown"
      className={cn(
        'inline-flex max-w-full flex-col rounded-xl border',
        future
          ? 'border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100'
          : 'border-slate-200 bg-slate-50 text-slate-600 dark:border-white/10 dark:bg-white/5 dark:text-slate-300',
        compact ? 'px-2 py-1' : 'px-3 py-1.5',
        className
      )}
    >
      <span className={cn('flex items-center gap-1.5 font-black tabular-nums', compact ? 'text-[10px]' : 'text-xs')}>
        <Hourglass className="h-3 w-3 shrink-0" aria-hidden />
        {future ? `${label} ${formatCountdown(target - now)}` : pastLabel}
      </span>
      {!compact ? (
        <span className="text-[10px] font-medium opacity-80">
          {zoned}
          {local}
        </span>
      ) : null}
    </div>
  )
}

/** Counts up from a past time: "Waiting 2h 05m 10s", so owners see how long a request has waited. */
export function LiveElapsed({
  since,
  label = 'Waiting',
  className,
}: {
  since: string | null | undefined
  label?: string
  className?: string
}) {
  const start = useMemo(() => (since ? Date.parse(since) : NaN), [since])
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!Number.isFinite(start)) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [start])
  if (!Number.isFinite(start)) return null
  return (
    <span
      data-testid="live-elapsed"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg bg-slate-500/10 px-2 py-0.5 text-[10px] font-black text-slate-700 tabular-nums dark:text-slate-200',
        className
      )}
    >
      <Hourglass className="h-3 w-3 shrink-0" aria-hidden />
      {label} {formatCountdown(Math.max(0, now - start))}
    </span>
  )
}
