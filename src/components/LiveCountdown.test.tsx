import { LiveCountdown, LiveElapsed } from '@/components/LiveCountdown'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mounted: Array<{ root: Root; host: HTMLElement }> = []
function render(node: React.ReactNode) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = createRoot(host)
  act(() => root.render(node))
  mounted.push({ root, host })
  return host
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
  vi.setSystemTime(new Date('2026-12-07T14:00:00.000Z'))
})
afterEach(() => {
  for (const { root, host } of mounted.splice(0)) {
    act(() => root.unmount())
    host.remove()
  }
  vi.useRealTimers()
})

describe('LiveCountdown', () => {
  it('ticks every second and shows the zone', () => {
    const host = render(<LiveCountdown at="2026-12-07T15:00:00.000Z" timezone="America/New_York" label="Meeting in" />)
    expect(host.textContent).toContain('Meeting in 1h 00m 00s')
    expect(host.textContent).toContain('Eastern')
    act(() => vi.advanceTimersByTime(3_000))
    expect(host.textContent).toContain('Meeting in 59m 57s')
  })
  it('shows the past label once the time passes, or nothing', () => {
    expect(render(<LiveCountdown at="2026-12-07T13:00:00.000Z" pastLabel="Started" />).textContent).toContain('Started')
    expect(render(<LiveCountdown at="2026-12-07T13:00:00.000Z" />).textContent).toBe('')
  })
  it('LiveElapsed counts up', () => {
    const host = render(<LiveElapsed since="2026-12-07T13:59:50.000Z" label="Waiting" />)
    expect(host.textContent).toContain('Waiting 10s')
    act(() => vi.advanceTimersByTime(5_000))
    expect(host.textContent).toContain('Waiting 15s')
  })
})
