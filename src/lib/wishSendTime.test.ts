import { describe, expect, it } from 'vitest'
import {
  defaultScheduleSlot,
  formatCountdown,
  formatInstant,
  toDisplayTime,
  toTime24,
  todayInZone,
  zonedLocalToUtcMs,
} from './wishSendTime'

describe('wishSendTime', () => {
  it('converts a New York wall time to the same instant the server uses', () => {
    // 3:00 PM Eastern in winter = 20:00 UTC; in summer = 19:00 UTC.
    expect(new Date(zonedLocalToUtcMs('2026-12-07', '15:00', 'America/New_York')).toISOString()).toBe(
      '2026-12-07T20:00:00.000Z'
    )
    expect(new Date(zonedLocalToUtcMs('2026-07-07', '15:00', 'America/New_York')).toISOString()).toBe(
      '2026-07-07T19:00:00.000Z'
    )
    expect(zonedLocalToUtcMs('2026-12-07', '', 'America/New_York')).toBeNaN()
  })

  it('converts stored display times for the time picker and back', () => {
    expect(toTime24('10:00 AM')).toBe('10:00')
    expect(toTime24('3 PM')).toBe('15:00')
    expect(toTime24('12:00 AM')).toBe('00:00')
    expect(toTime24('14:30')).toBe('14:30')
    expect(toTime24('soon')).toBe('')
    expect(toDisplayTime('14:30')).toBe('2:30 PM')
    expect(toDisplayTime('00:05')).toBe('12:05 AM')
  })

  it('counts down in days, hours, minutes and seconds', () => {
    expect(formatCountdown(9_000)).toBe('9s')
    expect(formatCountdown(14 * 60_000 + 5_000)).toBe('14m 05s')
    expect(formatCountdown(3 * 3_600_000 + 4 * 60_000 + 9_000)).toBe('3h 04m 09s')
    expect(formatCountdown(2 * 86_400_000 + 3 * 3_600_000 + 14 * 60_000 + 5_000)).toBe('2d 03h 14m 05s')
    expect(formatCountdown(-5_000)).toBe('0s')
  })

  it('defaults to 15 minutes from now on a 5-minute mark, in the chosen zone', () => {
    const now = Date.parse('2026-12-06T14:02:00.000Z') // 9:02 AM Eastern
    expect(defaultScheduleSlot('America/New_York', now)).toEqual({ date: '2026-12-06', time: '09:20' })
    expect(todayInZone('America/New_York', now)).toBe('2026-12-06')
  })

  it('shows the instant in another zone for the "your time" line', () => {
    const ms = Date.parse('2026-12-07T20:00:00.000Z')
    expect(formatInstant(ms, 'America/New_York')).toBe('Mon, Dec 7, 3:00 PM')
    expect(formatInstant(ms, 'Asia/Dhaka')).toBe('Tue, Dec 8, 2:00 AM')
  })
})
