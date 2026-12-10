/**
 * Time helpers for scheduling a CRM wish: the composer picks a date + time in a USA timezone,
 * shows when that is in the viewer's own timezone, and counts down to it second by second.
 * The conversion matches the backend's (scheduleTimezone.ts), so the countdown hits zero at
 * the moment the server sends.
 */

type ZonedParts = { year: number; month: number; day: number; hour: number; minute: number; second: number }

function zonedParts(ms: number, timeZone: string): ZonedParts {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))
  const map: Record<string, string> = {}
  for (const part of parts) if (part.type !== 'literal') map[part.type] = part.value
  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: Number(map.hour),
    minute: Number(map.minute),
    second: Number(map.second),
  }
}

/** "14:30" → { hours: 14, minutes: 30 }; null if not a 24-hour HH:MM value. */
export function readTime24(value: string): { hours: number; minutes: number } | null {
  const match = (value || '').trim().match(/^(\d{1,2}):(\d{2})$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  return { hours, minutes }
}

/** "10:00 AM" / "3 PM" / "14:30" → "HH:MM" for an <input type="time">; "" when unreadable. */
export function toTime24(value: string | undefined | null): string {
  const trimmed = (value || '').trim()
  const ampm = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*([ap])\.?\s*m\.?$/i)
  if (ampm) {
    let hours = Number(ampm[1])
    const minutes = Number(ampm[2] || 0)
    if (hours < 1 || hours > 12 || minutes > 59) return ''
    const pm = ampm[3].toLowerCase() === 'p'
    if (pm && hours < 12) hours += 12
    if (!pm && hours === 12) hours = 0
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
  }
  const parsed = readTime24(trimmed)
  return parsed ? `${String(parsed.hours).padStart(2, '0')}:${String(parsed.minutes).padStart(2, '0')}` : ''
}

/** "14:30" → "2:30 PM" (the form stored and shown on wishes). */
export function toDisplayTime(time24: string): string {
  const parsed = readTime24(time24)
  if (!parsed) return time24
  const period = parsed.hours >= 12 ? 'PM' : 'AM'
  const h12 = parsed.hours % 12 === 0 ? 12 : parsed.hours % 12
  return `${h12}:${String(parsed.minutes).padStart(2, '0')} ${period}`
}

/** The UTC instant (ms) of a wall-clock date + "HH:MM" in an IANA zone; NaN when invalid. */
export function zonedLocalToUtcMs(dateYmd: string, time24: string, timeZone: string): number {
  const parsed = readTime24(time24)
  const [y, m, d] = (dateYmd || '').split('-').map(Number)
  if (!parsed || !y || !m || !d) return Number.NaN
  const wanted = Date.UTC(y, m - 1, d, parsed.hours, parsed.minutes, 0, 0)
  let utcMs = wanted
  for (let i = 0; i < 3; i += 1) {
    const p = zonedParts(utcMs, timeZone)
    const delta = wanted - Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
    if (delta === 0) break
    utcMs += delta
  }
  return utcMs
}

/** Today's date ("YYYY-MM-DD") and a sensible default send time in a zone: now + 15 min, on a 5-minute mark. */
export function defaultScheduleSlot(timeZone: string, now: number = Date.now()): { date: string; time: string } {
  const target = Math.ceil((now + 15 * 60_000) / (5 * 60_000)) * (5 * 60_000)
  const p = zonedParts(target, timeZone)
  return {
    date: `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`,
    time: `${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`,
  }
}

/** Today's date in a zone, for the date picker's minimum. */
export function todayInZone(timeZone: string, now: number = Date.now()): string {
  const p = zonedParts(now, timeZone)
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`
}

/** "2d 03h 14m 05s", "3h 04m 09s", "14m 05s", "9s". */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86_400)
  const hours = Math.floor((total % 86_400) / 3_600)
  const minutes = Math.floor((total % 3_600) / 60)
  const seconds = total % 60
  const pad = (n: number) => String(n).padStart(2, '0')
  if (days > 0) return `${days}d ${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`
  if (hours > 0) return `${hours}h ${pad(minutes)}m ${pad(seconds)}s`
  if (minutes > 0) return `${minutes}m ${pad(seconds)}s`
  return `${seconds}s`
}

/** "Mon, Dec 7, 3:00 PM" in a zone (defaults to the viewer's own). */
export function formatInstant(ms: number, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-US', {
    ...(timeZone ? { timeZone } : {}),
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(ms))
}

/** The viewer's IANA timezone, e.g. "Asia/Dhaka". */
export function viewerTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  } catch {
    return 'UTC'
  }
}

const US_ZONE_LABELS: Record<string, string> = {
  'America/New_York': 'Eastern',
  'America/Chicago': 'Central',
  'America/Denver': 'Mountain',
  'America/Los_Angeles': 'Pacific',
  'America/Phoenix': 'Arizona',
  'America/Anchorage': 'Alaska',
  'Pacific/Honolulu': 'Hawaii',
}

/** "Eastern" for America/New_York; otherwise the zone's city ("Dhaka"). */
export function zoneLabel(timeZone: string): string {
  return US_ZONE_LABELS[timeZone] || timeZone.split('/').pop()?.replace(/_/g, ' ') || timeZone
}
