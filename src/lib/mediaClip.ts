/** Playback window in seconds. Start 0 means the beginning. A missing end means play through. */

/**
 * Accepts a number of seconds, or a clock string: `00:00:00` (hours:minutes:seconds)
 * or `00:00` (minutes:seconds). Incomplete text returns null so typing is not saved yet.
 */
export function parseClipClock(value: string): number | null {
  const trimmed = value.trim()
  if (!trimmed) return 0
  if (/^\d+$/.test(trimmed)) {
    const seconds = Number(trimmed)
    return Number.isFinite(seconds) && seconds >= 0 ? seconds : null
  }
  if (/^\d{1,3}:\d{1,2}$/.test(trimmed)) {
    const [minutes, seconds] = trimmed.split(':').map(Number)
    if (seconds >= 60) return null
    return minutes * 60 + seconds
  }
  if (/^\d{1,3}:\d{1,2}:\d{1,2}$/.test(trimmed)) {
    const [hours, minutes, seconds] = trimmed.split(':').map(Number)
    if (minutes >= 60 || seconds >= 60) return null
    return hours * 3600 + minutes * 60 + seconds
  }
  return null
}

export function parseClipSeconds(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : 0
  if (typeof value !== 'string') return 0
  const parsed = parseClipClock(value)
  return parsed != null && parsed > 0 ? parsed : 0
}

export function formatClipClock(seconds: number | null | undefined): string {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const secs = total % 60
  const pad = (part: number) => String(part).padStart(2, '0')
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)}`
}

export function readClipWindow(
  startRaw: unknown,
  endRaw: unknown
): { startSeconds: number; endSeconds: number | null } {
  const startSeconds = parseClipSeconds(startRaw)
  const end = parseClipSeconds(endRaw)
  return { startSeconds, endSeconds: end > startSeconds ? end : null }
}

export function clipInputValue(seconds: number | null | undefined): string {
  return formatClipClock(seconds)
}
