'use client'

import { formatCountdown, formatInstant, viewerTimeZone, zoneLabel } from '@/lib/wishSendTime'
import { cn } from '@/utils/cn'
import { CheckCircle2, Hourglass, Loader2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

type Props = {
  startsAt: string
  timezone?: string | null
  status: string
  sentAt?: string | null
  /** Called once when the send time arrives, so the list can refresh and show "Sent". */
  onDue?: () => void
  compact?: boolean
}

/**
 * Live send status on a wish card: "Sends in 5h 12m 03s" while waiting (with the US time and the
 * viewer's own time, so a wrong timezone is obvious), "Sending…" at the moment, then "Sent".
 */
export function WishSendCountdown({ startsAt, timezone, status, sentAt, onDue, compact = false }: Props) {
  const zone = timezone || 'America/New_York'
  const sendAt = useMemo(() => Date.parse(startsAt), [startsAt])
  const waiting = status === 'Scheduled' && !sentAt && Number.isFinite(sendAt)
  const [now, setNow] = useState(() => Date.now())
  const viewerZone = useMemo(() => viewerTimeZone(), [])
  const dueFired = useRef(false)

  useEffect(() => {
    if (!waiting) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [waiting])

  const remaining = sendAt - now
  useEffect(() => {
    if (!waiting || remaining > 0 || dueFired.current) return
    dueFired.current = true
    // Give the server a few seconds to send, then refresh so the card flips to "Sent".
    const timer = window.setTimeout(() => onDue?.(), 8000)
    return () => window.clearTimeout(timer)
  }, [waiting, remaining, onDue])

  if (status === 'Cancelled' || status === 'Completed') return null
  if (!Number.isFinite(sendAt)) return null

  const usTime = `${formatInstant(sendAt, zone)} ${zoneLabel(zone)}`
  const localTime = viewerZone !== zone ? `${formatInstant(sendAt)} your time (${zoneLabel(viewerZone)})` : ''

  if (sentAt) {
    return (
      <div
        className={cn(
          'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200',
          compact ? 'mt-1.5 px-2 py-1' : 'mt-3 px-3 py-2'
        )}
      >
        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <p className={cn('font-semibold', compact ? 'text-[10px]' : 'text-xs')}>
          Sent · {formatInstant(Date.parse(sentAt), zone)} {zoneLabel(zone)}
        </p>
      </div>
    )
  }

  if (remaining <= 0) {
    return (
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-900 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200',
          compact ? 'mt-1.5 px-2 py-1' : 'mt-3 px-3 py-2'
        )}
        aria-live="polite"
      >
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden />
        <p className={cn('font-semibold', compact ? 'text-[10px]' : 'text-xs')}>Sending now…</p>
      </div>
    )
  }

  return (
    <div
      className={cn(
        'rounded-xl border border-amber-200 bg-amber-50 text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100',
        compact ? 'mt-1.5 px-2 py-1' : 'mt-3 px-3 py-2'
      )}
    >
      <p className={cn('flex items-center gap-1.5 font-black tabular-nums', compact ? 'text-[10px]' : 'text-sm')}>
        <Hourglass className="h-3.5 w-3.5 shrink-0" aria-hidden />
        Waiting to send · sends in {formatCountdown(remaining)}
      </p>
      {!compact ? (
        <p className="mt-0.5 text-[11px] font-medium opacity-80">
          {usTime}
          {localTime ? ` · ${localTime}` : ''}
        </p>
      ) : null}
    </div>
  )
}
