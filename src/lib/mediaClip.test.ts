import { describe, expect, it } from 'vitest'
import { formatClipClock, parseClipClock, parseClipSeconds, readClipWindow } from './mediaClip'

describe('clip clock', () => {
  it('reads hours, minutes, and seconds', () => {
    expect(parseClipClock('00:00:00')).toBe(0)
    expect(parseClipClock('00:01:30')).toBe(90)
    expect(parseClipClock('1:02:03')).toBe(3723)
    expect(parseClipClock('01:30')).toBe(90)
    expect(parseClipClock('90')).toBe(90)
  })

  it('waits while a clock is still being typed', () => {
    expect(parseClipClock('00:')).toBeNull()
    expect(parseClipClock('00:01:')).toBeNull()
    expect(parseClipClock('00:99:00')).toBeNull()
  })

  it('formats a saved second count as 00:00:00', () => {
    expect(formatClipClock(0)).toBe('00:00:00')
    expect(formatClipClock(90)).toBe('00:01:30')
    expect(formatClipClock(3723)).toBe('01:02:03')
  })

  it('keeps a clock string when reading a saved clip', () => {
    expect(parseClipSeconds('00:01:30')).toBe(90)
    expect(readClipWindow('00:00:15', '00:01:00')).toEqual({ startSeconds: 15, endSeconds: 60 })
  })
})
